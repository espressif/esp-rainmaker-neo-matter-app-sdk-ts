/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  cDiv,
  cMod,
  isScalarTransform,
  kelvinMireds,
  linearMap,
  log10ScaleToRmneo,
  lroundf,
  scaleToMatterF,
  scaleToRmneoF,
  strEnumToMatter,
  strEnumToRmneo,
  stringToMatter,
  toInt32,
  toMatter,
  toRmneo,
  toRmneoFloat,
} from "../../src/mapping/transforms";
import { loadVectors } from "./vectors";

const vectors = loadVectors();

describe("[Unit Test]: mapping transforms vs golden vectors", () => {
  test("vectors cover every transform kind the runtime interprets", () => {
    const kinds = new Set(vectors.transforms.map((t) => t.transform.type));
    for (const t of vectors.requires.transforms) {
      // string carries text verbatim; device_enum's value map lives on the device.
      if (t !== "string" && t !== "device_enum") {
        expect(kinds.has(t as never)).toBe(true);
      }
    }
  });

  for (const entry of vectors.transforms) {
    const spec = entry.transform;
    if (isScalarTransform(spec)) {
      test(`${entry.capability} (${spec.type}) to Matter`, () => {
        for (const [input, expected] of entry.to_matter ?? []) {
          expect(toMatter(spec, input as number)).toBe(expected);
        }
      });
      test(`${entry.capability} (${spec.type}) to RainMaker Neo`, () => {
        for (const [input, expected] of entry.to_rmng ?? []) {
          expect(toRmneo(spec, input)).toBe(expected);
        }
      });
    } else if (spec.type === "string_enum_map") {
      test(`${entry.capability} (string_enum_map) both ways`, () => {
        for (const [input, expected] of entry.to_matter ?? []) {
          // null = a refused write (an unmapped mode string).
          expect(strEnumToMatter(String(input), spec.map)).toBe(
            expected === null ? undefined : expected
          );
        }
        for (const [input, expected] of entry.to_rmng ?? []) {
          expect(
            strEnumToRmneo(input, spec.map, spec.matter_aliases, spec.fallback)
          ).toBe(expected);
        }
      });
    } else if (spec.type === "log10_scale") {
      test(`${entry.capability} (log10_scale) float read path`, () => {
        for (const [input, expected] of entry.to_rmng_float ?? []) {
          expect(toRmneoFloat(spec, input)).toBe(expected);
          expect(log10ScaleToRmneo(input, spec.scale, spec.offset)).toBe(expected);
        }
      });
    }
  }
});

describe("[Unit Test]: C integer semantics", () => {
  test("cDiv truncates toward zero", () => {
    expect(cDiv(7, 2)).toBe(3);
    expect(cDiv(-7, 2)).toBe(-3);
    expect(cDiv(7, -2)).toBe(-3);
    expect(cDiv(-7, -2)).toBe(3);
    // Products beyond 2^32 (the color path) stay exact.
    expect(cDiv(106183 * 65279, 32768)).toBe(211533);
  });

  test("cMod follows the dividend's sign", () => {
    expect(cMod(-30, 360)).toBe(-30);
    expect(cMod(390, 360)).toBe(30);
  });

  test("toInt32 wraps like an (int32_t) cast", () => {
    expect(toInt32(2 ** 31)).toBe(-(2 ** 31));
    expect(toInt32(2 ** 32 + 5)).toBe(5);
  });

  test("lroundf rounds half away from zero", () => {
    expect(lroundf(2.5)).toBe(3);
    expect(lroundf(-2.5)).toBe(-3);
    expect(lroundf(2.4)).toBe(2);
  });

  test("linearMap: degenerate input range and clamping", () => {
    expect(linearMap(50, 10, 10, 1, 254)).toBe(1);
    expect(linearMap(-5, 0, 100, 1, 254)).toBe(1);
    expect(linearMap(500, 0, 100, 1, 254)).toBe(254);
  });

  test("kelvinMireds is self-inverse around common CCTs and 0 for non-positive", () => {
    expect(kelvinMireds(0)).toBe(0);
    expect(kelvinMireds(-1)).toBe(0);
    expect(kelvinMireds(4000)).toBe(250);
    expect(kelvinMireds(250)).toBe(4000);
  });

  test("scale float path: scale then lroundf", () => {
    expect(scaleToMatterF(5.25, 1000)).toBe(5250);
    expect(scaleToMatterF(0.0005, 1000)).toBe(1);
    expect(scaleToRmneoF(5250, 1000)).toBe(5.25);
  });

  test("stringToMatter truncates on a UTF-8 character boundary", () => {
    expect(stringToMatter("Living Room", 32)).toBe("Living Room");
    expect(stringToMatter("abcdef", 3)).toBe("abc");
    expect(stringToMatter("abé", 3)).toBe("ab"); // é is 2 bytes; never split it
  });
});
