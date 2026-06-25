/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { parseEndpointsFromConfig } from "../../src/services/ESPRMNGMatterHelpers/BuildMatterNode/ParseEndpointsFromConfig";
import { buildDevicesFromEndpoints } from "../../src/services/ESPRMNGMatterHelpers/BuildMatterNode/BuildDevicesFromEndpoints";
import { MatterClusterId } from "../../src/utils/constants";

const swaggerEndpoints = {
  "0x0": {
    dt: "0x0016",
    c: {
      s: {
        "0x1d": { a: ["0x0"] },
      },
    },
  },
  "0x1": {
    dt: "0x0100",
    c: {
      s: {
        "0x6": { a: ["0x0"], c: ["0x1"] },
        "0x8": { a: ["0x0"] },
      },
      c: {
        "0x3": { c: ["0x0"] },
      },
    },
  },
};

const legacyEndpoints = {
  "0x1": {
    clusters: {
      servers: {
        "0x6": { attributes: ["0x0"] },
        "0x8": { attributes: ["0x0"] },
      },
      clients: {
        "0x3": { attributes: ["0x0"] },
      },
    },
  },
};

describe("[Unit Test]: Matter endpoint config parsing (swagger c.s)", () => {
  test("parseEndpointsFromConfig reads swagger-compressed endpoints", () => {
    const endpoints = parseEndpointsFromConfig({
      config: {
        data_model: "matter",
        endpoints: swaggerEndpoints,
      },
    });

    expect(endpoints.map((ep) => ep.endpointId).sort((a, b) => a - b)).toEqual([
      0, 1,
    ]);

    const endpoint1 = endpoints.find((ep) => ep.endpointId === 1)!;
    expect(endpoint1.serverClusters).toEqual(
      expect.arrayContaining([MatterClusterId.ON_OFF, MatterClusterId.LEVEL_CONTROL])
    );
    expect(endpoint1.clientClusters).toEqual(expect.arrayContaining([3]));
    expect(endpoint1.deviceType).toBe(0x0100);
  });

  test("parseEndpointsFromConfig still reads legacy clusters.servers shape", () => {
    const endpoints = parseEndpointsFromConfig({
      config: {
        data_model: "matter",
        endpoints: legacyEndpoints,
      },
    });

    const endpoint1 = endpoints.find((ep) => ep.endpointId === 1)!;
    expect(endpoint1.serverClusters).toEqual(
      expect.arrayContaining([MatterClusterId.ON_OFF, MatterClusterId.LEVEL_CONTROL])
    );
    expect(endpoint1.clientClusters).toEqual(expect.arrayContaining([3]));
  });

  test("buildDevicesFromEndpoints builds devices from swagger c.s endpoints", () => {
    const setValueFactory = () => async () => undefined;
    const devices = buildDevicesFromEndpoints(
      swaggerEndpoints,
      { name: "Light" },
      "node-1",
      "group-1",
      setValueFactory
    );

    expect(devices).toHaveLength(1);
    expect(devices[0].name).toBe("Light");
    expect(devices[0].params?.map((p) => p.name)).toEqual(
      expect.arrayContaining(["Power", "Brightness"])
    );
  });
});
