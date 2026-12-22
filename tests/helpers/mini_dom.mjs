/**
 * Minimal Zero-Dependency Headless DOM Harness for UI Smoke & Leak Tests.
 * Implements just enough of the browser DOM/Window surface used by Daily Thinking Studio
 * to mount Home, Modals, Session Shell, and all 16 games' renderRound() / renderWorkedExample(),
 * dispatch clicks/keys/pointer events, and assert zero leaked window/document listeners.
 */

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta',
  'param', 'source', 'track', 'wbr', 'path', 'circle', 'rect', 'line',
  'polygon', 'polyline', 'ellipse', 'stop', 'use',
]);

function camelCaseAttr(name) {
  return name.replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
}

function kebabCaseProp(name) {
  return name.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

function decodeEntities(str) {
  return String(str)
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');
}

class MiniEventTarget {
  constructor() {
    this._listeners = new Map();
  }

  addEventListener(type, fn, opts) {
    if (typeof fn !== 'function') return;
    const capture = typeof opts === 'boolean' ? opts : Boolean(opts?.capture);
    if (!this._listeners.has(type)) this._listeners.set(type, []);
    const list = this._listeners.get(type);
    if (!list.some((item) => item.fn === fn && item.capture === capture)) {
      list.push({ fn, capture, once: Boolean(opts && typeof opts === 'object' && opts.once) });
    }
  }

  removeEventListener(type, fn, opts) {
    const capture = typeof opts === 'boolean' ? opts : Boolean(opts?.capture);
    const list = this._listeners.get(type);
    if (!list) return;
    const next = list.filter((item) => !(item.fn === fn && item.capture === capture));
    if (next.length === 0) this._listeners.delete(type);
    else this._listeners.set(type, next);
  }

  listenerCount(type = null) {
    if (type) return (this._listeners.get(type) || []).length;
    let total = 0;
    for (const list of this._listeners.values()) total += list.length;
    return total;
  }

  listenerSummary() {
    const out = {};
    for (const [type, list] of this._listeners.entries()) {
      if (list.length > 0) out[type] = list.length;
    }
    return out;
  }

  dispatchEvent(event) {
    const ev = event && typeof event === 'object' ? event : { type: String(event) };
    if (!ev.target) ev.target = this;
    ev.currentTarget = this;
    if (typeof ev.preventDefault !== 'function') {
      ev.defaultPrevented = false;
      ev.preventDefault = () => { ev.defaultPrevented = true; };
    }
    if (typeof ev.stopPropagation !== 'function') {
      ev._stopped = false;
      ev.stopPropagation = () => { ev._stopped = true; };
    }
    if (typeof ev.stopImmediatePropagation !== 'function') {
      ev._immediateStopped = false;
      ev.stopImmediatePropagation = () => {
        ev._stopped = true;
        ev._immediateStopped = true;
      };
    }

    const list = [...(this._listeners.get(ev.type) || [])];
    for (const item of list) {
      if (ev._immediateStopped) break;
      if (item.once) this.removeEventListener(ev.type, item.fn, item.capture);
      item.fn.call(this, ev);
    }
    return !ev.defaultPrevented;
  }
}

class MiniTextNode {
  constructor(text) {
    this.nodeType = 3;
    this._text = String(text);
    this.parentNode = null;
  }

  get textContent() {
    return this._text;
  }

  set textContent(val) {
    this._text = String(val ?? '');
  }

  remove() {
    if (this.parentNode) this.parentNode.removeChild(this);
  }
}

class MiniClassList {
  constructor(el) {
    this._el = el;
  }

  _read() {
    const raw = this._el._attrs.get('class') || '';
    return raw.trim() ? raw.trim().split(/\s+/) : [];
  }

  _write(arr) {
    if (arr.length === 0) this._el._attrs.delete('class');
    else this._el._attrs.set('class', arr.join(' '));
  }

  add(...tokens) {
    const set = new Set(this._read());
    for (const t of tokens) if (t) set.add(t);
    this._write([...set]);
  }

  remove(...tokens) {
    const rm = new Set(tokens);
    this._write(this._read().filter((t) => !rm.has(t)));
  }

  toggle(token, force) {
    const set = new Set(this._read());
    const has = set.has(token);
    const shouldHave = force === undefined ? !has : Boolean(force);
    if (shouldHave) set.add(token);
    else set.delete(token);
    this._write([...set]);
    return shouldHave;
  }

  contains(token) {
    return this._read().includes(token);
  }
}

function createStyleProxy(el) {
  const map = new Map();
  const target = {
    setProperty(prop, val) {
      map.set(prop, String(val));
    },
    removeProperty(prop) {
      const prev = map.get(prop) || '';
      map.delete(prop);
      return prev;
    },
    getPropertyValue(prop) {
      return map.get(prop) || '';
    },
    get cssText() {
      return [...map.entries()].map(([k, v]) => `${k}:${v}`).join(';');
    },
    set cssText(val) {
      map.clear();
      for (const part of String(val || '').split(';')) {
        const idx = part.indexOf(':');
        if (idx > 0) {
          map.set(part.slice(0, idx).trim(), part.slice(idx + 1).trim());
        }
      }
    },
  };
  return new Proxy(target, {
    get(obj, prop) {
      if (prop in obj) return obj[prop];
      if (typeof prop === 'string') return map.get(kebabCaseProp(prop)) || '';
      return undefined;
    },
    set(obj, prop, val) {
      if (prop in obj) {
        obj[prop] = val;
        return true;
      }
      if (typeof prop === 'string') {
        const cssProp = kebabCaseProp(prop);
        if (val === '' || val === null || val === undefined) map.delete(cssProp);
        else map.set(cssProp, String(val));
        return true;
      }
      return false;
    },
  });
}

function createDatasetProxy(el) {
  return new Proxy(
    {},
    {
      get(_, prop) {
        if (typeof prop !== 'string') return undefined;
        return el._attrs.get(`data-${kebabCaseProp(prop)}`);
      },
      set(_, prop, val) {
        if (typeof prop === 'string') {
          el._attrs.set(`data-${kebabCaseProp(prop)}`, String(val));
          return true;
        }
        return false;
      },
      deleteProperty(_, prop) {
        if (typeof prop === 'string') {
          el._attrs.delete(`data-${kebabCaseProp(prop)}`);
          return true;
        }
        return false;
      },
      ownKeys() {
        return [...el._attrs.keys()]
          .filter((k) => k.startsWith('data-'))
          .map((k) => camelCaseAttr(k.slice(5)));
      },
      getOwnPropertyDescriptor(_, prop) {
        if (typeof prop === 'string' && el._attrs.has(`data-${kebabCaseProp(prop)}`)) {
          return { enumerable: true, configurable: true, value: el._attrs.get(`data-${kebabCaseProp(prop)}`) };
        }
        return undefined;
      },
    }
  );
}

function matchCompound(el, rawSel) {
  if (!el || el.nodeType !== 1) return false;
  let sel = rawSel.trim();
  if (!sel) return false;

  // Handle :not(...)
  const notRe = /:not\(([^)]+)\)/g;
  let m;
  while ((m = notRe.exec(sel)) !== null) {
    if (matchCompound(el, m[1])) return false;
  }
  sel = sel.replace(notRe, '');

  // Strip simple pseudo-classes we don't need to fail on
  const disabledCheck = sel.includes(':disabled');
  if (disabledCheck && !el.disabled) return false;
  sel = sel.replace(/:disabled/g, '');

  // Attribute selectors [name] or [name="val"]
  const attrRe = /\[\s*([^\s=~|^$*\]]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\s*\]/g;
  while ((m = attrRe.exec(sel)) !== null) {
    const attrName = m[1];
    const hasVal = m[2] !== undefined || m[3] !== undefined || m[4] !== undefined;
    const expected = m[2] ?? m[3] ?? m[4];
    if (!el._attrs.has(attrName)) return false;
    if (hasVal && el._attrs.get(attrName) !== expected) return false;
  }
  sel = sel.replace(attrRe, '');

  // ID selectors
  const idRe = /#([a-zA-Z0-9_-]+)/g;
  while ((m = idRe.exec(sel)) !== null) {
    if (el.id !== m[1]) return false;
  }
  sel = sel.replace(idRe, '');

  // Class selectors
  const clsRe = /\.([a-zA-Z0-9_-]+)/g;
  while ((m = clsRe.exec(sel)) !== null) {
    if (!el.classList.contains(m[1])) return false;
  }
  sel = sel.replace(clsRe, '');

  // Optional tag name remaining
  const tag = sel.trim();
  if (tag && tag !== '*' && el.tagName.toLowerCase() !== tag.toLowerCase()) {
    return false;
  }
  return true;
}

function matchSingleSelector(el, selector) {
  const tokens = selector
    .trim()
    .replace(/\s*>\s*/g, ' > ')
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return false;

  let cur = el;
  let i = tokens.length - 1;
  if (!matchCompound(cur, tokens[i])) return false;
  i -= 1;

  while (i >= 0) {
    if (tokens[i] === '>') {
      i -= 1;
      cur = cur.parentElement;
      if (!cur || !matchCompound(cur, tokens[i])) return false;
      i -= 1;
    } else {
      let ancestor = cur.parentElement;
      let found = null;
      while (ancestor) {
        if (matchCompound(ancestor, tokens[i])) {
          found = ancestor;
          break;
        }
        ancestor = ancestor.parentElement;
      }
      if (!found) return false;
      cur = found;
      i -= 1;
    }
  }
  return true;
}

function matchesSelector(el, selectorList) {
  return selectorList
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .some((sel) => matchSingleSelector(el, sel));
}

function parseHtmlInto(parent, html, ownerDocument) {
  const src = String(html ?? '');
  const stack = [parent];
  const tokenRe = /<!--[\s\S]*?-->|<\/([a-zA-Z0-9:_-]+)\s*>|<([a-zA-Z0-9:_-]+)([^>]*?)(\/?)>|([^<]+)/g;
  let match;

  while ((match = tokenRe.exec(src)) !== null) {
    const cur = stack[stack.length - 1];
    if (match[1]) {
      // Closing tag
      const closeTag = match[1].toLowerCase();
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tagName.toLowerCase() === closeTag) {
          stack.length = i;
          break;
        }
      }
    } else if (match[2]) {
      // Opening tag
      const tagName = match[2];
      const attrStr = match[3] || '';
      const selfClosing = match[4] === '/' || VOID_TAGS.has(tagName.toLowerCase());
      const el = ownerDocument.createElement(tagName);
      const attrRe = /([a-zA-Z0-9:_-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
      let am;
      while ((am = attrRe.exec(attrStr)) !== null) {
        const name = am[1];
        const val = am[2] ?? am[3] ?? am[4] ?? '';
        el.setAttribute(name, decodeEntities(val));
      }
      cur.appendChild(el);
      if (!selfClosing) stack.push(el);
    } else if (match[5]) {
      cur.appendChild(new MiniTextNode(decodeEntities(match[5])));
    }
  }
}

class MiniElement extends MiniEventTarget {
  constructor(tagName, ownerDocument) {
    super();
    this.nodeType = 1;
    this.tagName = String(tagName).toUpperCase();
    this.ownerDocument = ownerDocument;
    this._attrs = new Map();
    this.childNodes = [];
    this.parentNode = null;
    this.classList = new MiniClassList(this);
    this.style = createStyleProxy(this);
    this.dataset = createDatasetProxy(this);
    this._value = '';
    this.files = [];
  }

  get parentElement() {
    return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
  }

  get children() {
    return this.childNodes.filter((n) => n.nodeType === 1);
  }

  get childElementCount() {
    return this.children.length;
  }

  get firstElementChild() {
    return this.children[0] || null;
  }

  get id() {
    return this._attrs.get('id') || '';
  }

  set id(val) {
    if (val === '' || val == null) this._attrs.delete('id');
    else this._attrs.set('id', String(val));
  }

  get className() {
    return this._attrs.get('class') || '';
  }

  set className(val) {
    if (!val) this._attrs.delete('class');
    else this._attrs.set('class', String(val));
  }

  get type() {
    return this._attrs.get('type') || '';
  }

  set type(val) {
    this._attrs.set('type', String(val));
  }

  get title() {
    return this._attrs.get('title') || '';
  }

  set title(val) {
    this._attrs.set('title', String(val));
  }

  get hidden() {
    return this._attrs.has('hidden');
  }

  set hidden(val) {
    if (val) this._attrs.set('hidden', '');
    else this._attrs.delete('hidden');
  }

  get disabled() {
    return this._attrs.has('disabled');
  }

  set disabled(val) {
    if (val) this._attrs.set('disabled', '');
    else this._attrs.delete('disabled');
  }

  get value() {
    if (this._value !== '') return this._value;
    return this._attrs.get('value') || '';
  }

  set value(val) {
    this._value = String(val ?? '');
    this._attrs.set('value', this._value);
  }

  get href() {
    return this._attrs.get('href') || '';
  }

  set href(val) {
    this._attrs.set('href', String(val));
  }

  get download() {
    return this._attrs.get('download') || '';
  }

  set download(val) {
    this._attrs.set('download', String(val));
  }

  setAttribute(name, val) {
    const key = String(name);
    if (key === 'style') {
      this.style.cssText = String(val ?? '');
    }
    this._attrs.set(key, String(val ?? ''));
    if (key === 'value') this._value = String(val ?? '');
  }

  getAttribute(name) {
    const key = String(name);
    return this._attrs.has(key) ? this._attrs.get(key) : null;
  }

  removeAttribute(name) {
    this._attrs.delete(String(name));
  }

  hasAttribute(name) {
    return this._attrs.has(String(name));
  }

  appendChild(node) {
    if (!node) return node;
    if (node.parentNode) node.parentNode.removeChild(node);
    node.parentNode = this;
    this.childNodes.push(node);
    return node;
  }

  insertBefore(node, ref) {
    if (!ref) return this.appendChild(node);
    if (node.parentNode) node.parentNode.removeChild(node);
    const idx = this.childNodes.indexOf(ref);
    node.parentNode = this;
    if (idx === -1) this.childNodes.push(node);
    else this.childNodes.splice(idx, 0, node);
    return node;
  }

  removeChild(node) {
    const idx = this.childNodes.indexOf(node);
    if (idx !== -1) {
      this.childNodes.splice(idx, 1);
      node.parentNode = null;
    }
    return node;
  }

  remove() {
    if (this.parentNode) this.parentNode.removeChild(this);
  }

  replaceChildren(...nodes) {
    for (const c of this.childNodes) c.parentNode = null;
    this.childNodes = [];
    for (const n of nodes) {
      this.appendChild(typeof n === 'string' ? new MiniTextNode(n) : n);
    }
  }

  contains(other) {
    let cur = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentNode;
    }
    return false;
  }

  get textContent() {
    return this.childNodes.map((n) => n.textContent).join('');
  }

  set textContent(val) {
    for (const c of this.childNodes) c.parentNode = null;
    this.childNodes = [];
    if (val !== '' && val !== null && val !== undefined) {
      this.appendChild(new MiniTextNode(String(val)));
    }
  }

  get innerHTML() {
    return this.childNodes
      .map((n) => {
        if (n.nodeType === 3) return n._text;
        const attrs = [...n._attrs.entries()]
          .map(([k, v]) => (v === '' ? ` ${k}` : ` ${k}="${v}"`))
          .join('');
        const tag = n.tagName.toLowerCase();
        if (VOID_TAGS.has(tag)) return `<${tag}${attrs} />`;
        return `<${tag}${attrs}>${n.innerHTML}</${tag}>`;
      })
      .join('');
  }

  set innerHTML(html) {
    for (const c of this.childNodes) c.parentNode = null;
    this.childNodes = [];
    if (html) parseHtmlInto(this, html, this.ownerDocument);
  }

  matches(sel) {
    return matchesSelector(this, sel);
  }

  closest(sel) {
    let cur = this;
    while (cur && cur.nodeType === 1) {
      if (cur.matches(sel)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  querySelectorAll(sel) {
    const out = [];
    const walk = (node) => {
      for (const child of node.childNodes) {
        if (child.nodeType === 1) {
          if (child.matches(sel)) out.push(child);
          walk(child);
        }
      }
    };
    walk(this);
    return out;
  }

  querySelector(sel) {
    return this.querySelectorAll(sel)[0] || null;
  }

  dispatchEvent(event) {
    const ev = event && typeof event === 'object' ? event : { type: String(event) };
    if (!ev.target) ev.target = this;
    if (typeof ev.preventDefault !== 'function') {
      ev.defaultPrevented = false;
      ev.preventDefault = () => { ev.defaultPrevented = true; };
    }
    if (typeof ev.stopPropagation !== 'function') {
      ev._stopped = false;
      ev.stopPropagation = () => { ev._stopped = true; };
    }
    if (typeof ev.stopImmediatePropagation !== 'function') {
      ev._immediateStopped = false;
      ev.stopImmediatePropagation = () => {
        ev._stopped = true;
        ev._immediateStopped = true;
      };
    }

    // Capture phase: run capture listeners top-down on ancestors before target
    const ancestors = [];
    let p = this.parentNode;
    while (p && p.nodeType === 1) {
      ancestors.push(p);
      p = p.parentNode;
    }
    ancestors.reverse();
    for (const anc of ancestors) {
      if (ev._stopped) break;
      const capList = (anc._listeners.get(ev.type) || []).filter((item) => item.capture);
      for (const item of capList) {
        if (ev._immediateStopped) break;
        ev.currentTarget = anc;
        if (item.once) anc.removeEventListener(ev.type, item.fn, item.capture);
        item.fn.call(anc, ev);
      }
    }
    if (ev._stopped) return !ev.defaultPrevented;
    return super.dispatchEvent(ev);
  }

  click() {
    if (this.disabled) return;
    this.dispatchEvent({ type: 'click', bubbles: true, target: this });
  }

  focus() {
    if (this.ownerDocument) this.ownerDocument.activeElement = this;
  }

  select() {}
  scrollIntoView() {}
  setPointerCapture() {}
  releasePointerCapture() {}

  getBoundingClientRect() {
    return {
      left: 0,
      top: 0,
      right: 320,
      bottom: 320,
      width: 320,
      height: 320,
      x: 0,
      y: 0,
    };
  }

  get offsetWidth() {
    return 320;
  }

  get offsetHeight() {
    return 320;
  }
}

class MiniDocument extends MiniEventTarget {
  constructor() {
    super();
    this.nodeType = 9;
    this.documentElement = new MiniElement('html', this);
    this.head = new MiniElement('head', this);
    this.body = new MiniElement('body', this);
    this.documentElement.appendChild(this.head);
    this.documentElement.appendChild(this.body);
    this.activeElement = this.body;
  }

  createElement(tag) {
    return new MiniElement(tag, this);
  }

  createElementNS(_ns, tag) {
    return new MiniElement(tag, this);
  }

  createTextNode(text) {
    return new MiniTextNode(text);
  }

  getElementById(id) {
    const walk = (node) => {
      for (const child of node.childNodes) {
        if (child.nodeType === 1) {
          if (child.id === id) return child;
          const found = walk(child);
          if (found) return found;
        }
      }
      return null;
    };
    return walk(this.documentElement);
  }

  querySelector(sel) {
    return this.documentElement.querySelector(sel);
  }

  querySelectorAll(sel) {
    return this.documentElement.querySelectorAll(sel);
  }

  elementFromPoint() {
    return null;
  }

  execCommand() {
    return true;
  }
}

class MiniWindow extends MiniEventTarget {
  constructor(doc) {
    super();
    this.document = doc;
    this._store = new Map();
    this.localStorage = {
      getItem: (k) => (this._store.has(String(k)) ? this._store.get(String(k)) : null),
      setItem: (k, v) => { this._store.set(String(k), String(v)); },
      removeItem: (k) => { this._store.delete(String(k)); },
      clear: () => { this._store.clear(); },
    };
    this.location = {
      href: 'https://example.test/daily-thinking-studio/',
      origin: 'https://example.test',
      protocol: 'https:',
      hostname: 'example.test',
      pathname: '/daily-thinking-studio/',
      search: '',
      hash: '',
    };
    this.history = {
      replaceState: (_s, _t, url) => {
        if (typeof url === 'string') this.location.hash = '';
      },
    };
    this.scrollTo = () => {};
    this.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
    this.requestAnimationFrame = (fn) => setTimeout(() => fn(Date.now()), 0);
    this.cancelAnimationFrame = (id) => clearTimeout(id);
  }
}

export function installMiniDom() {
  const document = new MiniDocument();
  const window = new MiniWindow(document);

  globalThis.window = window;
  globalThis.document = document;
  globalThis.localStorage = window.localStorage;
  globalThis.HTMLElement = MiniElement;
  globalThis.Element = MiniElement;
  if (!globalThis.navigator) {
    Object.defineProperty(globalThis, 'navigator', {
      value: {},
      configurable: true,
      writable: true,
    });
  }
  if (!globalThis.URL.createObjectURL) {
    globalThis.URL.createObjectURL = () => 'blob:mini-dom-test';
    globalThis.URL.revokeObjectURL = () => {};
  }

  const mainEl = document.createElement('main');
  mainEl.id = 'app-main';
  const modalRoot = document.createElement('div');
  modalRoot.id = 'modal-root';
  document.body.appendChild(mainEl);
  document.body.appendChild(modalRoot);

  return { window, document, mainEl, modalRoot };
}
