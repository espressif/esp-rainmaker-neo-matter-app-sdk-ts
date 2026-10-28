/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoMatterBase } from "../../src/ESPRMNeoMatterBase";
import {
  buildDerivedNodeConfigPayload,
  buildMatterNodeConfigPayload,
  buildNodeConfigPayload,
} from "../../src/services/ESPRMNeoMatterHelpers/BuildNodeConfigPayload";

/** Native confirm metadata for a CCT bulb (iOS/Android shape: attribute lists per server). */
const cctBulbMeta = {
  deviceName: "Kitchen Bulb",
  softwareVersionString: "1.2.3",
  endpoints: {
    "0x0": { clusters: { servers: { "0x1d": {}, "0x28": {} } } },
    "0x1": {
      deviceType: [0x010c, 0x0011],
      clusters: {
        servers: {
          "0x3": {},
          "0x4": {},
          "0x6": { attributes: ["0x0", "0x4003"] },
          "0x8": { attributes: ["0x0", "0x1", "0x4000"] },
          "0x300": { attributes: ["0x7", "0x8", "0x400a", "0x400b", "0x400c"] },
        },
        clients: {},
      },
    },
  },
};

describe("[Unit Test]: buildDerivedNodeConfigPayload", () => {
  test("raises a RainMaker Neo config with derived provenance from native metadata", () => {
    const config = buildDerivedNodeConfigPayload(cctBulbMeta);
    expect(config.data_model).toBe("default");
    expect(config.origin).toEqual({
      type: "derived",
      source: "matter",
      mapping_version: "1.2",
    });
    expect(config.info).toEqual({
      name: "Kitchen Bulb",
      fw_version: "1.2.3",
      type: "pure_matter",
      model: "Matter",
    });
    expect(config.devices).toHaveLength(1);
    expect(config.devices[0].id).toBe("Light-EP1");
    expect(config.devices[0].type).toBe("esp.device.lightbulb");
    expect(config.devices[0].primary).toBe("Power");
    expect(config.devices[0].params.map((p) => [p.id, p.type])).toEqual([
      ["Power", "esp.param.power"],
      ["Brightness", "esp.param.brightness"],
      ["CCT", "esp.param.cct"],
      ["Name", "esp.param.name"],
    ]);
    expect(config.services).toEqual([]);
  });

  test("info overrides win over metadata", () => {
    const config = buildDerivedNodeConfigPayload(cctBulbMeta, {
      name: "Renamed",
      model: "ACME-1",
    });
    expect(config.info).toEqual({
      name: "Renamed",
      fw_version: "1.2.3",
      model: "ACME-1",
      type: "pure_matter",
    });
  });
});

describe("[Unit Test]: buildNodeConfigPayload honours ESPRMNeoMatterBase.derivedNodeConfig", () => {
  const previous = ESPRMNeoMatterBase.derivedNodeConfig;
  afterEach(() => {
    ESPRMNeoMatterBase.derivedNodeConfig = previous;
  });

  test("off (default): Matter pass-through", () => {
    ESPRMNeoMatterBase.derivedNodeConfig = false;
    expect(buildNodeConfigPayload(cctBulbMeta)).toEqual(
      buildMatterNodeConfigPayload(cctBulbMeta)
    );
    expect(buildNodeConfigPayload(cctBulbMeta).data_model).toBe("matter");
  });

  test("on: derived RainMaker Neo config", () => {
    ESPRMNeoMatterBase.derivedNodeConfig = true;
    expect(buildNodeConfigPayload(cctBulbMeta)).toEqual(
      buildDerivedNodeConfigPayload(cctBulbMeta)
    );
  });
});

describe("[Unit Test]: buildDerivedNodeConfigPayload honours ESPRMNeoMatterBase.includeIdentify", () => {
  const identifyLightMeta = {
    endpoints: {
      "0x1": {
        deviceType: [0x100],
        clusters: {
          servers: {
            "0x3": { attributes: ["0x0"] },
            "0x6": { attributes: ["0x0"] },
          },
        },
      },
    },
  };
  const previous = ESPRMNeoMatterBase.includeIdentify;
  afterEach(() => {
    ESPRMNeoMatterBase.includeIdentify = previous;
  });

  test("off (default): no Identify param", () => {
    ESPRMNeoMatterBase.includeIdentify = false;
    const params = buildDerivedNodeConfigPayload(identifyLightMeta).devices[0].params;
    expect(params.find((p) => p.id === "Identify")).toBeUndefined();
  });

  test("on: write-only Identify param is raised", () => {
    ESPRMNeoMatterBase.includeIdentify = true;
    const params = buildDerivedNodeConfigPayload(identifyLightMeta).devices[0].params;
    expect(params.find((p) => p.id === "Identify")).toEqual({
      id: "Identify",
      type: "esp.param.identify",
      data_type: "int",
      properties: ["write"],
    });
  });
});
