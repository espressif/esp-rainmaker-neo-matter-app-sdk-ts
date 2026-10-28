/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { BLACK_FALLBACK_XY, hsToXy, xyToHs } from "../../src/mapping";
import { loadVectors } from "./vectors";

const vectors = loadVectors();
const hsvXy = vectors.composites.find((c) => c.conversion === "hsv_xy");

describe("[Unit Test]: hsv_xy conversion vs golden vectors", () => {
  test("vectors carry the hsv_xy composite", () => {
    expect(hsvXy).toBeDefined();
    expect(hsvXy?.params).toEqual(["esp.param.hue", "esp.param.saturation"]);
  });

  test("hs -> xy matches every vector", () => {
    for (const [[hue, sat], expected] of hsvXy?.to_matter ?? []) {
      expect(hsToXy(hue, sat)).toEqual(expected);
    }
  });

  test("xy -> hs matches every vector", () => {
    for (const [[x, y], expected] of hsvXy?.to_rmng ?? []) {
      expect(xyToHs(x, y)).toEqual(expected);
    }
  });

  test("anchors: sRGB red, D65 white for zero saturation, black fallback", () => {
    expect(hsToXy(0, 100)).toEqual([41941, 21627]);
    expect(hsToXy(120, 100)).toEqual([19661, 39321]);
    expect(hsToXy(0, 0)).toEqual([20495, 21563]);
    expect(
      xyToHs(BLACK_FALLBACK_XY[0], BLACK_FALLBACK_XY[1])[1]
    ).toBeLessThanOrEqual(2);
  });

  test("hue wraps and saturation clamps like the C code", () => {
    expect(hsToXy(360, 50)).toEqual(hsToXy(0, 50));
    expect(hsToXy(-30, 50)).toEqual(hsToXy(330, 50));
    expect(hsToXy(0, 250)).toEqual(hsToXy(0, 100));
    expect(hsToXy(0, -10)).toEqual(hsToXy(0, 0));
  });

  test("round trip stays within the firmware tolerance (|dHue| <= 2, |dSat| <= 2)", () => {
    for (let hue = 0; hue < 360; hue += 15) {
      for (const sat of [20, 50, 80, 100]) {
        const [x, y] = hsToXy(hue, sat);
        const [h2, s2] = xyToHs(x, y);
        const dh = Math.min(Math.abs(h2 - hue), 360 - Math.abs(h2 - hue));
        expect(dh).toBeLessThanOrEqual(2);
        expect(Math.abs(s2 - sat)).toBeLessThanOrEqual(2);
      }
    }
  });
});
