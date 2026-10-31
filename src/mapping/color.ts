/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * `hsv_xy` composite conversion: HSV chromaticity (hue 0-360, saturation 0-100)
 * <-> CIE 1931 xy in the Matter CurrentX/CurrentY encoding (x * 65536,
 * 0..0xFEFF).
 *
 * Port of the mapping repo's scripts/reference/color.py, itself a line-for-line
 * port of the firmware's rm_mirror_color.c: sRGB primaries (D65) including the
 * sRGB transfer function, in Q15 integer fixed point with LUT + linear
 * interpolation. Every consumer must reproduce these outputs bit-exactly; the
 * golden vectors pin them. Products here exceed 2^31, so `>> 15` is written as
 * a floor division rather than a JS (32-bit) shift.
 *
 * This is the conversion for mapping-bound (derived) params. Registry-compiled
 * XY-backed params use the float `hueSaturationToMatterXy` /
 * `matterXyToHueSaturation` in `src/utils/colorXy.ts`; the two must not be
 * mixed.
 */

import { cDiv, cMod, clamp } from "./transforms";

const Q15_ONE = 32768;
const XY_MAX = 0xfeff;

// prettier-ignore
/** sRGB EOTF (decode, gamma -> linear), 33 entries at u = i/32, Q15. */
const EOTF_LUT = [
  0, 79, 169, 298, 470, 690, 962, 1286, 1667, 2107, 2608, 3172, 3802, 4499, 5265,
  6103, 7014, 7999, 9061, 10201, 11420, 12720, 14103, 15570, 17122, 18761, 20488,
  22304, 24210, 26209, 28301, 30487, 32768,
];

// prettier-ignore
/** sRGB OETF (encode, linear -> gamma), 33 entries at v = i/32, Q15. */
const OETF_LUT = [
  0, 6355, 9087, 11091, 12733, 14149, 15408, 16550, 17600, 18576, 19490, 20353,
  21171, 21950, 22695, 23409, 24096, 24759, 25399, 26019, 26620, 27203, 27771,
  28324, 28863, 29389, 29903, 30405, 30897, 31379, 31851, 32314, 32768,
];

// prettier-ignore
/** Fine sub-LUT for the steep OETF start, over [0, 1024], 33 entries at v = i * 32, Q15. */
const OETF_LUT_DARK = [
  0, 413, 827, 1240, 1628, 1962, 2259, 2528, 2776, 3006, 3222, 3426, 3619, 3802,
  3978, 4147, 4309, 4465, 4616, 4763, 4904, 5042, 5176, 5307, 5434, 5558, 5679,
  5798, 5914, 6027, 6139, 6248, 6355,
];

/** sRGB (linear) -> XYZ, D65, rows X/Y/Z, Q15. */
const RGB_TO_XYZ = [
  [13515, 11717, 5913],
  [6969, 23434, 2365],
  [634, 3906, 31140],
];

/** XYZ -> sRGB (linear), rows R/G/B, Q15. */
const XYZ_TO_RGB = [
  [106183, -50369, -16336],
  [-31761, 61473, 1362],
  [1823, -6686, 34643],
];

/** D65 white point reported for black (no chromaticity). */
export const BLACK_FALLBACK_XY: readonly [number, number] = [20517, 21578];

/** Arithmetic right shift for values that may exceed 32 bits (floor division). */
function shr(val: number, bits: number): number {
  return Math.floor(val / 2 ** bits);
}

/** LUT + linear interpolation over [0, Q15_ONE] in 32 segments. */
function lutInterp(lut: number[], value: number): number {
  const val = clamp(value, 0, Q15_ONE);
  const idx = shr(val, 10);
  const frac = val % 1024;
  if (idx >= 32) return lut[32];
  return lut[idx] + shr((lut[idx + 1] - lut[idx]) * frac + 512, 10);
}

/** HSV (V=1) -> gamma-encoded RGB, channels Q15. */
function hsvToRgb(hueDeg: number, satPct: number): [number, number, number] {
  const hue = cMod(cMod(hueDeg, 360) + 360, 360);
  const s = cDiv(clamp(satPct, 0, 100) * Q15_ONE, 100);
  const sector = cDiv(hue, 60);
  const frac = cDiv((hue - sector * 60) * Q15_ONE, 60);
  const p = Q15_ONE - s;
  const q = Q15_ONE - shr(s * frac, 15);
  const t = Q15_ONE - shr(s * (Q15_ONE - frac), 15);
  switch (sector) {
    case 0:
      return [Q15_ONE, t, p];
    case 1:
      return [q, Q15_ONE, p];
    case 2:
      return [p, Q15_ONE, t];
    case 3:
      return [p, q, Q15_ONE];
    case 4:
      return [t, p, Q15_ONE];
    default:
      return [Q15_ONE, p, q];
  }
}

/** Gamma-encoded RGB (Q15) -> [hue 0-360, saturation 0-100], V dropped. */
function rgbToHsv(rgb: [number, number, number]): [number, number] {
  const mx = Math.max(rgb[0], rgb[1], rgb[2]);
  const mn = Math.min(rgb[0], rgb[1], rgb[2]);
  const delta = mx - mn;
  if (mx <= 0 || delta === 0) return [0, 0];
  const sat = cDiv(delta * 100 + cDiv(mx, 2), mx);
  let h: number;
  if (mx === rgb[0]) h = cDiv(60 * (rgb[1] - rgb[2]), delta);
  else if (mx === rgb[1]) h = 120 + cDiv(60 * (rgb[2] - rgb[0]), delta);
  else h = 240 + cDiv(60 * (rgb[0] - rgb[1]), delta);
  if (h < 0) h += 360;
  return [cMod(h, 360), sat];
}

/** Hue (degrees) and saturation (percent) -> Matter [CurrentX, CurrentY]. */
export function hsToXy(hueDeg: number, satPct: number): [number, number] {
  const rgb = hsvToRgb(hueDeg, satPct);
  const lin = rgb.map((c) => lutInterp(EOTF_LUT, c));
  const xyz = RGB_TO_XYZ.map((row) =>
    shr(row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2], 15)
  );
  const total = xyz[0] + xyz[1] + xyz[2];
  if (total <= 0) return [BLACK_FALLBACK_XY[0], BLACK_FALLBACK_XY[1]];
  const x = clamp(cDiv(xyz[0] * 65536 + cDiv(total, 2), total), 0, XY_MAX);
  const y = clamp(cDiv(xyz[1] * 65536 + cDiv(total, 2), total), 0, XY_MAX);
  return [x, y];
}

/**
 * Matter [CurrentX, CurrentY] -> [hue, saturation]; out-of-gamut xy clips to the
 * nearest sRGB-edge color.
 */
export function xyToHs(xIn: number, yIn: number): [number, number] {
  const x = clamp(xIn, 0, XY_MAX);
  const y = clamp(yIn, 0, XY_MAX);
  const xyz = [x, y, Math.max(65536 - x - y, 0)];
  const lin: number[] = [];
  let mx = 0;
  for (const row of XYZ_TO_RGB) {
    let v = shr(row[0] * xyz[0] + row[1] * xyz[1] + row[2] * xyz[2], 15);
    if (v < 0) v = 0;
    lin.push(v);
    if (v > mx) mx = v;
  }
  if (mx === 0) return [0, 0];
  const rgb = lin.map((l) => {
    const norm = cDiv(l * Q15_ONE + cDiv(mx, 2), mx);
    if (norm < 1024) {
      const idx = shr(norm, 5);
      const frac = norm % 32;
      return (
        OETF_LUT_DARK[idx] +
        shr((OETF_LUT_DARK[idx + 1] - OETF_LUT_DARK[idx]) * frac + 16, 5)
      );
    }
    return lutInterp(OETF_LUT, norm);
  }) as [number, number, number];
  return rgbToHsv(rgb);
}
