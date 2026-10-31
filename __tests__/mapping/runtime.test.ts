/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  MappingFormatError,
  RUNTIME_MAPPING_FORMAT,
  SUPPORTED_CONVERSIONS,
  SUPPORTED_TRANSFORMS,
  capabilityToMatter,
  capabilityToRmneo,
  checkRequires,
  compositeToMatter,
  compositeToRmneo,
  findCapability,
  findCapabilityByAttribute,
  findComposite,
  findDeviceType,
  getBundledRuntimeMapping,
  matchDeviceRule,
  parseRuntimeMapping,
} from "../../src/mapping";
import type { MappingComposite } from "../../src/mapping";
import { loadJson, loadVectors } from "./vectors";

interface MappingLibrary {
  mapping_version: string;
  capabilities: { capability: string }[];
  composites: { id: string }[];
  device_types: { device_type: string }[];
}

const mapping = getBundledRuntimeMapping();
const lib = loadJson<MappingLibrary>("lib/rmng_matter_mapping.json");

describe("[Unit Test]: bundled runtime mapping", () => {
  test("carries the runtime format tag and this build supports its primitives", () => {
    expect(mapping.format).toBe(RUNTIME_MAPPING_FORMAT);
    expect(checkRequires(mapping.requires)).toEqual({
      supported: true,
      missingTransforms: [],
      missingConversions: [],
    });
  });

  test("is generated from the committed library copy (profile all keeps everything)", () => {
    expect(mapping.mapping_version).toBe(lib.mapping_version);
    expect(loadVectors().mapping_version).toBe(lib.mapping_version);
    expect(mapping.capabilities.map((c) => c.capability).sort()).toEqual(
      lib.capabilities.map((c) => c.capability).sort()
    );
    expect(mapping.composites.map((c) => c.id)).toEqual(
      lib.composites.map((c) => c.id)
    );
    expect(mapping.device_types.map((d) => d.device_type)).toEqual(
      lib.device_types.map((d) => d.device_type)
    );
  });

  test("Matter ids are integers, notes are stripped", () => {
    for (const cap of mapping.capabilities) {
      expect(typeof cap.matter_match.cluster).toBe("number");
      expect(typeof cap.matter_match.attribute).toBe("number");
      expect(cap).not.toHaveProperty("note");
    }
  });
});

describe("[Unit Test]: parseRuntimeMapping", () => {
  test("rejects a foreign format tag", () => {
    expect(() =>
      parseRuntimeMapping({ ...mapping, format: "something/9" })
    ).toThrow(MappingFormatError);
  });

  test("rejects a mapping needing primitives this build lacks", () => {
    const needsMore = {
      ...mapping,
      requires: {
        transforms: [...mapping.requires.transforms, "frobnicate"],
        conversions: [...mapping.requires.conversions, "setpoint_mode_route"],
      },
    };
    expect(() => parseRuntimeMapping(needsMore)).toThrow(
      /frobnicate, setpoint_mode_route/
    );
    expect(checkRequires(needsMore.requires)).toEqual({
      supported: false,
      missingTransforms: ["frobnicate"],
      missingConversions: ["setpoint_mode_route"],
    });
  });

  test("rejects malformed documents", () => {
    expect(() => parseRuntimeMapping(null)).toThrow(MappingFormatError);
    expect(() =>
      parseRuntimeMapping({ format: RUNTIME_MAPPING_FORMAT })
    ).toThrow(/mapping_version/);
    expect(() =>
      parseRuntimeMapping({ ...mapping, requires: { transforms: "linear" } })
    ).toThrow(/requires/);
  });

  test("accepts the bundled document round-tripped through JSON", () => {
    const again = parseRuntimeMapping(JSON.parse(JSON.stringify(mapping)));
    expect(again.content_hash).toBe(mapping.content_hash);
  });

  test("supported primitive lists are what the vectors were generated for", () => {
    const v = loadVectors();
    for (const t of v.requires.transforms)
      expect(SUPPORTED_TRANSFORMS).toContain(t);
    for (const c of v.requires.conversions)
      expect(SUPPORTED_CONVERSIONS).toContain(c);
  });
});

describe("[Unit Test]: mapping lookups and value translation", () => {
  test("finds capabilities by param type and by cluster/attribute", () => {
    const brightness = findCapability(mapping, "esp.param.brightness");
    expect(brightness?.matter_match).toMatchObject({
      cluster: 8,
      attribute: 0,
    });
    expect(findCapabilityByAttribute(mapping, 8, 0)?.capability).toBe(
      "esp.param.brightness"
    );
    expect(findCapabilityByAttribute(mapping, 768, 7)?.capability).toBe(
      "esp.param.cct"
    );
    expect(findCapability(mapping, "esp.param.nope")).toBeUndefined();
  });

  test("translates scalar capability values both ways", () => {
    const brightness = findCapability(mapping, "esp.param.brightness")!;
    expect(capabilityToMatter(brightness, 100)).toBe(254);
    expect(capabilityToMatter(brightness, 0)).toBe(1);
    expect(capabilityToRmneo(brightness, 254)).toBe(100);
    const cct = findCapability(mapping, "esp.param.cct")!;
    expect(capabilityToMatter(cct, 4000)).toBe(250);
    expect(capabilityToRmneo(cct, 250)).toBe(4000);
    const mode = findCapability(mapping, "esp.param.light-mode")!;
    expect(capabilityToMatter(mode, 1)).toBe(0); // HSV -> CurrentHueAndCurrentSaturation
    expect(capabilityToRmneo(mode, 1)).toBe(1); // XY mode folds to HSV via alias
    expect(capabilityToRmneo(mode, 2)).toBe(2); // CCT
  });

  test("refuses to treat the string transform as a number", () => {
    const name = findCapability(mapping, "esp.param.name")!;
    expect(() => capabilityToMatter(name, 1)).toThrow(MappingFormatError);
  });

  test("dispatches composites by conversion kind", () => {
    const xy = findComposite(mapping, "xy_from_hs")!;
    expect(xy.matter_match.attributes).toEqual([3, 4]);
    expect(compositeToMatter(xy, [0, 100])).toEqual([41941, 21627]);
    expect(compositeToRmneo(xy, [41941, 21627])).toEqual([0, 100]);
    // A conversion this build does not implement can only arrive through a
    // mapping that skipped parseRuntimeMapping; the dispatch still refuses it.
    const alien = {
      ...xy,
      conversion: { type: "setpoint_mode_route" },
    } as unknown as MappingComposite;
    expect(() => compositeToMatter(alien, [1, 2])).toThrow(MappingFormatError);
  });

  test("matches device-type rules most specific first", () => {
    const bulb = findDeviceType(mapping, "esp.device.lightbulb")!;
    const color = [
      "esp.param.power",
      "esp.param.brightness",
      "esp.param.hue",
      "esp.param.saturation",
      "esp.param.cct",
      "esp.param.name",
    ];
    expect(matchDeviceRule(bulb, color)?.matter_device_type).toBe(0x010d);
    expect(
      matchDeviceRule(bulb, [
        "esp.param.power",
        "esp.param.brightness",
        "esp.param.cct",
      ])?.matter_device_type
    ).toBe(0x010c);
    expect(
      matchDeviceRule(bulb, ["esp.param.power", "esp.param.brightness"])
        ?.matter_device_type
    ).toBe(0x0101);
    expect(matchDeviceRule(bulb, ["esp.param.power"])?.matter_device_type).toBe(
      0x0100
    );
    // HS without CCT deliberately falls through to dimmable (no HS-only light device type).
    expect(
      matchDeviceRule(bulb, [
        "esp.param.power",
        "esp.param.brightness",
        "esp.param.hue",
        "esp.param.saturation",
      ])?.matter_device_type
    ).toBe(0x0101);
    expect(matchDeviceRule(bulb, ["esp.param.name"])).toBeUndefined();
  });
});
