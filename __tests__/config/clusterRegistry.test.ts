/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  clearClusterConfig,
  encodeClusterParamValue,
  getClusterConfig,
  getClusterRegistryEntry,
  registerClusterConfig,
  setClusterConfig,
} from "../../src/config/clusterRegistry";
import type { ClusterConfigMap } from "../../src/config/cluster.types";

const ON_OFF_CLUSTER_ID = 6;

function buildOnOffRegistry(): ClusterConfigMap {
  return {
    "0x6": {
      clusterId: ON_OFF_CLUSTER_ID,
      name: "OnOff",
      params: [
        {
          name: "Power",
          type: "server:0x6",
          valueAttribute: 0,
          optionsAttribute: 0,
          uiType: "toggle",
          dataType: "bool",
          resolver: {
            decodeOptions: () => [],
            decodeValue: (raw) => String(raw),
            encodeValue: (uiValue) => (uiValue === "on" ? 1 : 0),
          },
        },
      ],
    },
  };
}

describe("[Unit Test]: clusterRegistry", () => {
  afterEach(() => {
    clearClusterConfig();
  });

  test("registerClusterConfig merges entries", () => {
    registerClusterConfig(buildOnOffRegistry());
    registerClusterConfig({
      "0x8": {
        clusterId: 8,
        name: "LevelControl",
        params: [],
      },
    });

    const config = getClusterConfig();
    expect(config["0x6"]).toBeDefined();
    expect(config["0x8"]).toBeDefined();
  });

  test("setClusterConfig replaces the registry", () => {
    registerClusterConfig(buildOnOffRegistry());
    setClusterConfig({
      "0x8": {
        clusterId: 8,
        name: "LevelControl",
        params: [],
      },
    });

    const config = getClusterConfig();
    expect(config["0x6"]).toBeUndefined();
    expect(config["0x8"]).toBeDefined();
  });

  test("getClusterRegistryEntry looks up by numeric cluster id", () => {
    setClusterConfig(buildOnOffRegistry());

    const entry = getClusterRegistryEntry(ON_OFF_CLUSTER_ID);
    expect(entry?.name).toBe("OnOff");
    expect(entry?.params[0].name).toBe("Power");
  });

  test("encodeClusterParamValue uses resolver encodeValue", () => {
    setClusterConfig(buildOnOffRegistry());

    expect(encodeClusterParamValue(ON_OFF_CLUSTER_ID, "Power", "on")).toBe(1);
    expect(encodeClusterParamValue(ON_OFF_CLUSTER_ID, "Power", "off")).toBe(0);
    expect(encodeClusterParamValue(ON_OFF_CLUSTER_ID, "Missing", "on")).toBe("on");
  });

  test("clearClusterConfig removes all entries", () => {
    setClusterConfig(buildOnOffRegistry());
    clearClusterConfig();
    expect(getClusterConfig()).toEqual({});
  });
});
