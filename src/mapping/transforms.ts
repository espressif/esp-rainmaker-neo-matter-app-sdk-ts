/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Scalar transforms between the RainMaker Neo domain and the Matter domain.
 *
 * Port of the mapping repo's Python reference (scripts/reference/transforms.py),
 * itself a line-for-line mirror of the firmware's rm_mirror_transform.c. The
 * arithmetic is integer with C semantics: division truncates toward zero,
 * lroundf rounds half away from zero, results wrap to int32 where the C code
 * casts. JS bitwise operators are 32-bit, so wide products are divided with
 * Math.floor / Math.trunc instead of shifted. The golden vectors in
 * mapping/vectors/ pin every output; a change here must keep them passing.
 */

import type {
  EnumPair,
  MappingTransform,
  ScalarTransform,
  StrEnumPair,
} from "./types";

/** C integer division: truncation toward zero (exact for safe integers). */
export function cDiv(num: number, den: number): number {
  const an = Math.abs(num);
  const ad = Math.abs(den);
  let q = Math.floor(an / ad);
  // Guard against float rounding in the quotient for large operands.
  if (q * ad > an) q -= 1;
  else if ((q + 1) * ad <= an) q += 1;
  return num >= 0 === den >= 0 ? q : -q;
}

/** C remainder: sign follows the dividend. */
export function cMod(a: number, b: number): number {
  return a - cDiv(a, b) * b;
}

/** Wrap to int32 like a (int32_t) cast of an int64 value. */
export function toInt32(val: number): number {
  return val | 0;
}

/** C lroundf: round half away from zero. */
export function lroundf(val: number): number {
  return Math.floor(Math.abs(val) + 0.5) * (val >= 0 ? 1 : -1);
}

export function clamp(val: number, lo: number, hi: number): number {
  return val < lo ? lo : val > hi ? hi : val;
}

// linear ---------------------------------------------------------------------

/** Linear range remap with round-half-up, clamped to the output range. */
export function linearMap(
  val: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number
): number {
  if (inMax === inMin) return outMin;
  const v = clamp(val, inMin, inMax);
  const num = (v - inMin) * (outMax - outMin);
  const den = inMax - inMin;
  const mapped = toInt32(outMin + cDiv(num + cDiv(den, 2), den));
  return clamp(mapped, outMin, outMax);
}

function linearToMatter(
  rmneoVal: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number
): number {
  return linearMap(rmneoVal, inMin, inMax, outMin, outMax);
}

function linearToRmneo(
  matterVal: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number
): number {
  return linearMap(matterVal, outMin, outMax, inMin, inMax);
}

// kelvin <-> mireds ----------------------------------------------------------

/** 1e6 / x with round-half-up; self-inverse; 0 for non-positive input. */
export function kelvinMireds(val: number): number {
  if (val <= 0) return 0;
  return toInt32(cDiv(1000000 + cDiv(val, 2), val));
}

// enum_map -------------------------------------------------------------------

function enumMapToMatter(rmneoVal: number, pairs: EnumPair[]): number {
  for (const p of pairs) if (p.rmng === rmneoVal) return p.matter;
  return rmneoVal; // unmapped member: pass through (defensive)
}

function enumMapToRmneo(
  matterVal: number,
  pairs: EnumPair[],
  aliases: EnumPair[] = []
): number {
  for (const p of pairs) if (p.matter === matterVal) return p.rmng;
  for (const p of aliases) if (p.matter === matterVal) return p.rmng; // many-to-one foldings
  return matterVal;
}

// scale ----------------------------------------------------------------------

function scaleFactor(factor: number): number {
  return factor !== 0 ? factor : 1;
}

function scaleToMatter(rmneoVal: number, factor: number): number {
  return toInt32(rmneoVal * scaleFactor(factor));
}

function scaleToRmneo(matterVal: number, factor: number): number {
  return cDiv(matterVal, scaleFactor(factor));
}

/** Float param path: scale first, then lroundf (5.25 W -> 5250 mW). */
export function scaleToMatterF(rmneoVal: number, factor: number): number {
  return toInt32(lroundf(rmneoVal * scaleFactor(factor)));
}

export function scaleToRmneoF(matterVal: number, factor: number): number {
  return matterVal / scaleFactor(factor);
}

// string ---------------------------------------------------------------------

/**
 * The `string` transform carries text verbatim, truncated to `max_len` UTF-8
 * bytes on the way to Matter (the firmware copies into a fixed buffer; a
 * multi-byte character straddling the limit is dropped whole).
 */
export function stringToMatter(value: string, maxLen: number): string {
  const bytes = new TextEncoder().encode(value);
  if (bytes.length <= maxLen) return value;
  let end = maxLen;
  while (end > 0 && (bytes[end] & 0xc0) === 0x80) end -= 1; // back off to a char boundary
  return new TextDecoder().decode(bytes.subarray(0, end));
}

// string_enum_map --------------------------------------------------------------

/**
 * Matter enum member -> mode string. An unmapped member reports the declared
 * fallback, else the first map member — a device state must still be
 * representable, unlike a write.
 */
export function strEnumToRmneo(
  matterVal: number,
  pairs: StrEnumPair[],
  aliases: StrEnumPair[] = [],
  fallback?: string
): string | undefined {
  for (const p of pairs) if (p.matter === matterVal) return p.rmng;
  for (const p of aliases) if (p.matter === matterVal) return p.rmng;
  return fallback ?? pairs[0]?.rmng;
}

/**
 * Mode string -> Matter enum member. An unmapped string is a refused write
 * (undefined): there is nothing defensible to send.
 */
export function strEnumToMatter(
  rmngVal: string,
  pairs: StrEnumPair[]
): number | undefined {
  for (const p of pairs) if (p.rmng === rmngVal) return p.matter;
  return undefined;
}

// log10_scale ------------------------------------------------------------------

/**
 * MeasuredValue -> physical value: 10^((matter - offset) / scale), rounded to
 * 2 decimals so the golden vectors stay stable across math libraries.
 * Read-only (illuminance).
 */
export function log10ScaleToRmneo(
  matterVal: number,
  scale: number,
  offset: number
): number {
  const value = Math.pow(10, (matterVal - offset) / scale);
  return lroundf(value * 100) / 100;
}

// dispatch over a JSON transform spec ----------------------------------------

export function isScalarTransform(
  spec: MappingTransform
): spec is ScalarTransform {
  return (
    spec.type === "identity" ||
    spec.type === "linear" ||
    spec.type === "kelvin_mireds" ||
    spec.type === "enum_map" ||
    spec.type === "scale"
  );
}

/** Whether the param value is a float in the RainMaker domain. */
export function isFloatTransform(spec: MappingTransform): boolean {
  return spec.type === "scale" || spec.type === "log10_scale";
}

/** Whether the param value is a mode string derived from a numeric attribute. */
export function isStringModeTransform(spec: MappingTransform): boolean {
  return spec.type === "string_enum_map" || spec.type === "device_enum";
}

/** Apply a capability's `transform` object, RainMaker Neo -> Matter. */
export function toMatter(spec: ScalarTransform, rmneoVal: number): number {
  switch (spec.type) {
    case "identity":
      return rmneoVal;
    case "linear":
      return linearToMatter(
        rmneoVal,
        spec.in_min,
        spec.in_max,
        spec.out_min,
        spec.out_max
      );
    case "kelvin_mireds":
      return kelvinMireds(rmneoVal);
    case "enum_map":
      return enumMapToMatter(rmneoVal, spec.map);
    case "scale":
      return scaleToMatter(rmneoVal, spec.factor);
  }
}

/** Apply a capability's `transform` object, Matter -> RainMaker Neo. */
export function toRmneo(spec: ScalarTransform, matterVal: number): number {
  switch (spec.type) {
    case "identity":
      return matterVal;
    case "linear":
      return linearToRmneo(
        matterVal,
        spec.in_min,
        spec.in_max,
        spec.out_min,
        spec.out_max
      );
    case "kelvin_mireds":
      return kelvinMireds(matterVal);
    case "enum_map":
      return enumMapToRmneo(matterVal, spec.map, spec.matter_aliases ?? []);
    case "scale":
      return scaleToRmneo(matterVal, spec.factor);
  }
}

/** Matter value -> a float param value (scale, log10_scale). */
export function toRmneoFloat(
  spec: MappingTransform,
  matterVal: number
): number {
  if (spec.type === "scale") return scaleToRmneoF(matterVal, spec.factor);
  if (spec.type === "log10_scale") {
    return log10ScaleToRmneo(matterVal, spec.scale, spec.offset);
  }
  return isScalarTransform(spec) ? toRmneo(spec, matterVal) : matterVal;
}

/** A float param value -> the Matter value (scale; log10_scale is read-only). */
export function toMatterFromFloat(
  spec: MappingTransform,
  rmneoVal: number
): number {
  if (spec.type === "scale") return scaleToMatterF(rmneoVal, spec.factor);
  return isScalarTransform(spec)
    ? toMatter(spec, lroundf(rmneoVal))
    : lroundf(rmneoVal);
}
