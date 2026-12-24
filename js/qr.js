/**
 * Pure-JS ISO/IEC 18004 QR Code Encoder (Zero Dependencies)
 * - Byte mode (UTF-8) across Versions 1–30 at ECC Level L (up to 1,732 bytes) & M (up to 1,370 bytes)
 * - Exact GF(256) Reed-Solomon error correction, multi-block interleaving, alignment patterns,
 *   BCH format & version info, and 8-mask penalty evaluation
 * - Crisp single-path inline SVG renderer for instant mobile camera scanning
 */

// GF(256) lookup tables with primitive polynomial 0x11d (x^8 + x^4 + x^3 + x^2 + 1)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
}

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

const RS_GEN_CACHE = new Map();
function rsGeneratorPoly(degree) {
  if (RS_GEN_CACHE.has(degree)) return RS_GEN_CACHE.get(degree);
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  RS_GEN_CACHE.set(degree, poly);
  return poly;
}

function rsRemainder(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    for (let j = 0; j < ecCount - 1; j++) {
      rem[j] = rem[j + 1];
    }
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

// Exact ISO/IEC 18004 Table 9 RS block specs for Versions 1..30:
// [ecCodewordsPerBlock, group1Blocks, group1DataCW, group2Blocks, group2DataCW]
const RS_SPECS = {
  L: [
    null,
    [7, 1, 19, 0, 0],     // V1
    [10, 1, 34, 0, 0],    // V2
    [15, 1, 55, 0, 0],    // V3
    [20, 1, 80, 0, 0],    // V4
    [26, 1, 108, 0, 0],   // V5
    [18, 2, 68, 0, 0],    // V6
    [20, 2, 78, 0, 0],    // V7
    [24, 2, 97, 0, 0],    // V8
    [30, 2, 116, 0, 0],   // V9
    [18, 2, 68, 2, 69],   // V10
    [20, 4, 81, 0, 0],    // V11
    [24, 2, 92, 2, 93],   // V12
    [26, 4, 107, 0, 0],   // V13
    [30, 3, 115, 1, 116], // V14
    [22, 5, 87, 1, 88],   // V15
    [24, 5, 98, 1, 99],   // V16
    [28, 1, 107, 5, 108], // V17
    [30, 5, 120, 1, 121], // V18
    [28, 3, 113, 4, 114], // V19
    [28, 3, 107, 5, 108], // V20
    [28, 4, 116, 4, 117], // V21
    [28, 2, 111, 7, 112], // V22
    [30, 4, 121, 5, 122], // V23
    [30, 6, 117, 4, 118], // V24
    [26, 8, 106, 4, 107], // V25
    [28, 10, 114, 2, 115],// V26
    [30, 8, 122, 4, 123], // V27
    [30, 3, 117, 10, 118],// V28
    [30, 7, 116, 7, 117], // V29
    [30, 5, 115, 10, 116],// V30
  ],
  M: [
    null,
    [10, 1, 16, 0, 0],    // V1
    [16, 1, 28, 0, 0],    // V2
    [26, 1, 44, 0, 0],    // V3
    [18, 2, 32, 0, 0],    // V4
    [24, 2, 43, 0, 0],    // V5
    [16, 4, 27, 0, 0],    // V6
    [18, 4, 31, 0, 0],    // V7
    [22, 2, 38, 2, 39],   // V8
    [22, 3, 36, 2, 37],   // V9
    [26, 4, 43, 1, 44],   // V10
    [30, 1, 50, 4, 51],   // V11
    [22, 6, 36, 2, 37],   // V12
    [22, 8, 37, 1, 38],   // V13
    [24, 4, 40, 5, 41],   // V14
    [24, 5, 41, 5, 42],   // V15
    [28, 7, 45, 3, 46],   // V16
    [28, 10, 46, 1, 47],  // V17
    [26, 9, 43, 4, 44],   // V18
    [26, 3, 44, 11, 45],  // V19
    [26, 3, 41, 13, 42],  // V20
    [26, 17, 42, 0, 0],   // V21
    [28, 17, 46, 0, 0],   // V22
    [28, 4, 47, 14, 48],  // V23
    [28, 6, 45, 14, 46],  // V24
    [28, 8, 47, 13, 48],  // V25
    [28, 19, 46, 4, 47],  // V26
    [28, 22, 45, 3, 46],  // V27
    [28, 3, 45, 23, 46],  // V28
    [28, 21, 45, 7, 46],  // V29
    [28, 19, 47, 10, 48], // V30
  ],
};

// Format indicator bits: L = 01 (1), M = 00 (0)
const ECC_FORMAT_BITS = { L: 1, M: 0 };

// Exact ISO/IEC 18004 Table E.1 Alignment Pattern centers for Versions 1..30
const ALIGN_CENTERS = [
  null,
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
  [6, 30, 54],
  [6, 32, 58],
  [6, 34, 62],
  [6, 26, 46, 66],
  [6, 26, 48, 70],
  [6, 26, 50, 74],
  [6, 30, 54, 78],
  [6, 30, 56, 82],
  [6, 30, 58, 86],
  [6, 34, 62, 90],
  [6, 28, 50, 72, 94],
  [6, 26, 50, 74, 98],
  [6, 30, 54, 78, 102],
  [6, 28, 54, 80, 106],
  [6, 32, 58, 84, 110],
  [6, 30, 58, 86, 114],
  [6, 34, 62, 90, 118],
  [6, 26, 50, 74, 98, 122],
  [6, 30, 54, 78, 102, 126],
  [6, 26, 52, 78, 104, 130],
];

function dataCapacityBytes(version, ecc) {
  const spec = RS_SPECS[ecc][version];
  return spec[1] * spec[2] + spec[3] * spec[4];
}

function chooseVersion(byteLen, ecc) {
  for (let v = 1; v <= 30; v++) {
    const capBytes = dataCapacityBytes(v, ecc);
    const countBits = v <= 9 ? 8 : 16;
    const totalBitsNeeded = 4 + countBits + byteLen * 8;
    if (totalBitsNeeded <= capBytes * 8) return v;
  }
  return -1;
}

function buildCodewords(bytes, version, ecc) {
  const spec = RS_SPECS[ecc][version];
  const [ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data] = spec;
  const totalDataBytes = g1Blocks * g1Data + g2Blocks * g2Data;

  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };

  // Byte mode indicator (0100) + character count + raw UTF-8 bytes
  pushBits(0b0100, 4);
  pushBits(bytes.length, version <= 9 ? 8 : 16);
  for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

  // Terminator (up to 4 zero bits) + pad to byte boundary
  const maxBits = totalDataBytes * 8;
  const termLen = Math.min(4, maxBits - bits.length);
  for (let i = 0; i < termLen; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const data = new Uint8Array(totalDataBytes);
  let byteIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let k = 0; k < 8; k++) b = (b << 1) | bits[i + k];
    data[byteIdx++] = b;
  }

  // Pad codewords alternating 0xEC, 0x11
  const padBytes = [0xec, 0x11];
  let p = 0;
  while (byteIdx < totalDataBytes) {
    data[byteIdx++] = padBytes[p];
    p ^= 1;
  }

  // Split into RS blocks and compute EC bytes
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (let b = 0; b < g1Blocks; b++) {
    const blk = data.subarray(offset, offset + g1Data);
    offset += g1Data;
    dataBlocks.push(blk);
    ecBlocks.push(rsRemainder(blk, ecPerBlock));
  }
  for (let b = 0; b < g2Blocks; b++) {
    const blk = data.subarray(offset, offset + g2Data);
    offset += g2Data;
    dataBlocks.push(blk);
    ecBlocks.push(rsRemainder(blk, ecPerBlock));
  }

  // Interleave data codewords, then EC codewords
  const maxDataLen = Math.max(g1Data, g2Data);
  const out = [];
  for (let i = 0; i < maxDataLen; i++) {
    for (let b = 0; b < dataBlocks.length; b++) {
      if (i < dataBlocks[b].length) out.push(dataBlocks[b][i]);
    }
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (let b = 0; b < ecBlocks.length; b++) {
      out.push(ecBlocks[b][i]);
    }
  }
  return new Uint8Array(out);
}

function calcFormatBits(ecc, mask) {
  const data = (ECC_FORMAT_BITS[ecc] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) {
    rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function calcVersionBits(version) {
  let rem = version;
  for (let i = 0; i < 12; i++) {
    rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  }
  return (version << 12) | rem;
}

function buildFunctionTemplate(version) {
  const size = version * 4 + 17;
  const modules = new Uint8Array(size * size);
  const isFunc = new Uint8Array(size * size);

  const setFunc = (r, c, dark) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    const idx = r * size + c;
    modules[idx] = dark ? 1 : 0;
    isFunc[idx] = 1;
  };

  // Timing patterns
  for (let i = 0; i < size; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // 3 Finder patterns + separators
  const drawFinder = (top, left) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
        const dark = dist !== 2 && dist !== 4;
        setFunc(r, c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns
  const centers = ALIGN_CENTERS[version];
  for (let i = 0; i < centers.length; i++) {
    for (let j = 0; j < centers.length; j++) {
      const cr = centers[i];
      const cc = centers[j];
      // Skip corners overlapping the 3 finder patterns
      const inTopLeft = i === 0 && j === 0;
      const inTopRight = i === 0 && j === centers.length - 1;
      const inBotLeft = i === centers.length - 1 && j === 0;
      if (inTopLeft || inTopRight || inBotLeft) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(cr + dr, cc + dc, dist !== 1);
        }
      }
    }
  }

  // Reserve format info strips (filled after choosing best mask)
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, size - 1 - i, false);
    setFunc(size - 1 - i, 8, false);
  }
  // Dark module
  setFunc(size - 8, 8, true);

  // Version info blocks for version >= 7
  if (version >= 7) {
    const vBits = calcVersionBits(version);
    for (let i = 0; i < 18; i++) {
      const bit = Boolean((vBits >>> i) & 1);
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }

  return { size, modules, isFunc };
}

function writeFormatInfo(modules, size, ecc, mask) {
  const bits = calcFormatBits(ecc, mask);
  const set = (r, c, val) => {
    modules[r * size + c] = val ? 1 : 0;
  };

  // First copy around top-left finder
  for (let i = 0; i <= 5; i++) set(i, 8, (bits >>> i) & 1);
  set(7, 8, (bits >>> 6) & 1);
  set(8, 8, (bits >>> 7) & 1);
  set(8, 7, (bits >>> 8) & 1);
  for (let i = 9; i < 15; i++) set(8, 14 - i, (bits >>> i) & 1);

  // Second copy split across bottom-left and top-right finders
  for (let i = 0; i < 8; i++) set(8, size - 1 - i, (bits >>> i) & 1);
  for (let i = 8; i < 15; i++) set(size - 15 + i, 8, (bits >>> i) & 1);
  set(size - 8, 8, 1);
}

function placeDataBits(modules, isFunc, size, codewords) {
  let bitIndex = 0;
  const totalBits = codewords.length * 8;
  let upward = true;

  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5; // skip vertical timing column
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        const idx = r * size + c;
        if (isFunc[idx]) continue;
        let dark = 0;
        if (bitIndex < totalBits) {
          dark = (codewords[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1;
          bitIndex++;
        }
        modules[idx] = dark;
      }
    }
    upward = !upward;
  }
}

function maskBit(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function penaltyScore(modules, size) {
  let score = 0;

  // Rule 1: 5+ consecutive same-color modules in rows & cols
  for (let r = 0; r < size; r++) {
    let runColor = modules[r * size];
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      const v = modules[r * size + c];
      if (v === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runColor = v;
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }
  for (let c = 0; c < size; c++) {
    let runColor = modules[c];
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      const v = modules[r * size + c];
      if (v === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runColor = v;
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 same-color blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = modules[r * size + c];
      if (
        v === modules[r * size + c + 1] &&
        v === modules[(r + 1) * size + c] &&
        v === modules[(r + 1) * size + c + 1]
      ) {
        score += 3;
      }
    }
  }

  // Rule 3: Finder-like 1:1:3:1:1 patterns with 4 light modules on either side
  const isPatA = (arr, start, step) =>
    arr[start] === 1 &&
    arr[start + step] === 0 &&
    arr[start + 2 * step] === 1 &&
    arr[start + 3 * step] === 1 &&
    arr[start + 4 * step] === 1 &&
    arr[start + 5 * step] === 0 &&
    arr[start + 6 * step] === 1 &&
    arr[start + 7 * step] === 0 &&
    arr[start + 8 * step] === 0 &&
    arr[start + 9 * step] === 0 &&
    arr[start + 10 * step] === 0;
  const isPatB = (arr, start, step) =>
    arr[start] === 0 &&
    arr[start + step] === 0 &&
    arr[start + 2 * step] === 0 &&
    arr[start + 3 * step] === 0 &&
    arr[start + 4 * step] === 1 &&
    arr[start + 5 * step] === 0 &&
    arr[start + 6 * step] === 1 &&
    arr[start + 7 * step] === 1 &&
    arr[start + 8 * step] === 1 &&
    arr[start + 9 * step] === 0 &&
    arr[start + 10 * step] === 1;

  for (let r = 0; r < size; r++) {
    const rowOff = r * size;
    for (let c = 0; c <= size - 11; c++) {
      if (isPatA(modules, rowOff + c, 1) || isPatB(modules, rowOff + c, 1)) score += 40;
    }
  }
  for (let c = 0; c < size; c++) {
    for (let r = 0; r <= size - 11; r++) {
      if (isPatA(modules, r * size + c, size) || isPatB(modules, r * size + c, size)) score += 40;
    }
  }

  // Rule 4: Dark/light balance around 50%
  let darkCount = 0;
  for (let i = 0; i < modules.length; i++) darkCount += modules[i];
  const pct = (darkCount * 100) / modules.length;
  const k = Math.floor(Math.abs(pct - 50) / 5);
  score += k * 10;

  return score;
}

export const MAX_QR_BYTES_L = 1732; // Version 30-L byte mode capacity (1735 - 3 bytes header)

export function encodeQrMatrix(text, ecc = 'L') {
  const level = ecc === 'M' ? 'M' : 'L';
  const bytes = new TextEncoder().encode(String(text || ''));
  const version = chooseVersion(bytes.length, level);
  if (version < 1) {
    throw new Error(`QR payload too large (${bytes.length} bytes)`);
  }

  const codewords = buildCodewords(bytes, version, level);
  const { size, modules: base, isFunc } = buildFunctionTemplate(version);
  placeDataBits(base, isFunc, size, codewords);

  let bestMask = 0;
  let bestScore = Infinity;
  let trial = new Uint8Array(size * size);
  let bestModules = new Uint8Array(size * size);

  for (let mask = 0; mask < 8; mask++) {
    trial.set(base);
    for (let r = 0; r < size; r++) {
      const rowOff = r * size;
      for (let c = 0; c < size; c++) {
        const idx = rowOff + c;
        if (!isFunc[idx] && maskBit(mask, r, c)) {
          trial[idx] ^= 1;
        }
      }
    }
    writeFormatInfo(trial, size, level, mask);
    const sc = penaltyScore(trial, size);
    if (sc < bestScore) {
      bestScore = sc;
      bestMask = mask;
      const tmp = bestModules;
      bestModules = trial;
      trial = tmp;
    }
  }

  return { version, size, mask: bestMask, modules: bestModules };
}

export function renderQrSvg(
  text,
  { ecc = 'L', margin = 4, dark = '#1E2430', light = '#FFFFFF', label = 'Sync QR code' } = {}
) {
  const { version, size, modules } = encodeQrMatrix(text, ecc);
  const full = size + margin * 2;
  const parts = [];

  // Run-length horizontal spans per row keep SVG super compact & crisp without subpixel hairlines
  for (let r = 0; r < size; r++) {
    let c = 0;
    while (c < size) {
      if (!modules[r * size + c]) {
        c++;
        continue;
      }
      const start = c;
      while (c < size && modules[r * size + c]) c++;
      const w = c - start;
      parts.push(`M${start + margin},${r + margin}h${w}v1h-${w}z`);
    }
  }

  const safeLabel = String(label).replace(/["<>]/g, '');
  return {
    version,
    size,
    svg: `<svg class="sync-qr-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" shape-rendering="crispEdges" role="img" aria-label="${safeLabel}"><rect width="${full}" height="${full}" fill="${light}"/><path d="${parts.join('')}" fill="${dark}"/></svg>`,
  };
}
