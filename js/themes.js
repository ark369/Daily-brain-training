/**
 * Experimental Visual Themes Registry
 * Applies non-default structural & material themes via `html[data-theme="..."]`
 * while keeping the default Sunlit Studio look untouched when `theme === 'studio'`.
 */

export const DEFAULT_THEME_ID = 'studio';

export const THEMES = [
  {
    id: 'studio',
    name: 'Sunlit Studio',
    tagline: 'Original warm Montessori cards',
    themeColor: '#2E9690',
    preview: {
      bg: '#F8F3EA',
      surface: '#FFFDF9',
      ink: '#212836',
      accent: '#2D918A',
      accent2: '#E3643B',
      border: '#DED4C5',
      style: 'studio',
    },
  },
  {
    id: 'editorial',
    name: 'Open Paper',
    tagline: 'Zero nested cards · hairline rules & serif',
    themeColor: '#F9F7F2',
    preview: {
      bg: '#F9F7F2',
      surface: '#F9F7F2',
      ink: '#1A1D23',
      accent: '#1F7A74',
      accent2: '#C8522E',
      border: '#D5CEC0',
      style: 'editorial',
    },
  },
  {
    id: 'notebook',
    name: 'Field Notebook',
    tagline: 'Dot-grid pad · ink outlines & index tabs',
    themeColor: '#F7F3E8',
    preview: {
      bg: '#F7F3E8',
      surface: '#FFFDF7',
      ink: '#262B35',
      accent: '#257E78',
      accent2: '#D85A34',
      border: '#2C313A',
      style: 'notebook',
    },
  },
  {
    id: 'bauhaus',
    name: 'Printshop Blocks',
    tagline: 'Sharp geometry · shared-wall grid matrix',
    themeColor: '#F4F1EA',
    preview: {
      bg: '#F4F1EA',
      surface: '#FCFBF7',
      ink: '#161920',
      accent: '#0E7C7B',
      accent2: '#D64527',
      border: '#161920',
      style: 'bauhaus',
    },
  },
  {
    id: 'slate',
    name: 'Slate Desk',
    tagline: 'Calm dark matte chrome · warm puzzle sheet',
    themeColor: '#181D27',
    preview: {
      bg: '#181D27',
      surface: '#212836',
      ink: '#F1EDE4',
      accent: '#56C4BC',
      accent2: '#F0835D',
      border: '#343E52',
      style: 'slate',
    },
  },
];

const VALID_THEME_IDS = new Set(THEMES.map((t) => t.id));

export function isValidThemeId(id) {
  return typeof id === 'string' && VALID_THEME_IDS.has(id);
}

export function getThemeMeta(id) {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}

export function applyTheme(themeId) {
  const meta = getThemeMeta(themeId);
  if (typeof document === 'undefined' || !document.documentElement) return meta;
  const root = document.documentElement;
  const currentAttr = typeof root.getAttribute === 'function' ? root.getAttribute('data-theme') : root.dataset?.theme || null;
  const targetAttr = meta.id === DEFAULT_THEME_ID ? null : meta.id;
  if (currentAttr === targetAttr) return meta;

  if (targetAttr === null) {
    if (root.dataset) delete root.dataset.theme;
    if (typeof root.removeAttribute === 'function') {
      root.removeAttribute('data-theme');
    }
  } else {
    if (root.dataset) root.dataset.theme = meta.id;
    if (typeof root.setAttribute === 'function') {
      root.setAttribute('data-theme', meta.id);
    }
  }
  const themeColorMeta =
    typeof document.querySelector === 'function'
      ? document.querySelector('meta[name="theme-color"]')
      : null;
  if (themeColorMeta && typeof themeColorMeta.setAttribute === 'function') {
    themeColorMeta.setAttribute('content', meta.themeColor);
  }
  return meta;
}
