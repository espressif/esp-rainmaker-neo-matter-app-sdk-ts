/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  attachHybridMatterLocalControl,
  attachHybridMatterLocalControlFromDevice,
  buildHybridMatterParamIndex,
  clearHybridMatterLocalControlMemory,
  reattachHybridMatterLocalControl,
  type HybridControllableNode,
} from "../../src/services/ESPRMNeoMatterHelpers/HybridMatterLocalControl";
import { ESPRMNeoMatterBase } from "../../src/ESPRMNeoMatterBase";
import {
  clearClusterConfig,
  setClusterConfig,
} from "../../src/config/clusterRegistry";

const resolver = {
  decodeOptions: () => [],
  decodeValue: (raw: unknown) => String(raw),
  encodeValue: (ui: string) => Number(ui),
};

const REGISTRY = {
  "0x6": {
    clusterId: 6,
    name: "OnOff",
    params: [
      {
        name: "Power",
        type: "esp.param.power",
        valueAttribute: 0,
        optionsAttribute: -1,
        uiType: "esp.ui.toggle",
        dataType: "bool",
        writeAsCommand: true,
        resolver,
      },
    ],
  },
  "0x8": {
    clusterId: 8,
    name: "LevelControl",
    params: [
      {
        name: "Brightness",
        type: "esp.param.brightness",
        valueAttribute: 0,
        optionsAttribute: -1,
        uiType: "esp.ui.slider",
        dataType: "int",
        resolver,
      },
    ],
  },
};

/** Endpoint topology as native reports it after commissioning. */
const METADATA = {
  endpoints: {
    "0x0": { deviceType: [22], clusters: { servers: [29] } },
    "0x1": { deviceType: [269], clusters: { servers: [6, 8] } },
  },
};

/** Stand-in for a hybrid: RainMaker device model, plus its Matter id. */
function buildHybrid(
  deviceNames: string[] = ["Light"]
): HybridControllableNode & { addCustomTransportManager: jest.Mock } {
  const addCustomTransportManager = jest.fn();
  return {
    nodeId: "0ca7d8dc-b4c2-404e-be33-def7ab4a8b07",
    groupId: "cn5sg2",
    matterNodeId: "3063613764386463",
    transportOrder: ["local", "mqtt"],
    availableTransports: {},
    addCustomTransportManager,
    devices: deviceNames.map((name) => ({
      name,
      params: [{ id: "Power" }, { id: "Brightness" }, { id: "Identify" }],
    })),
  } as unknown as HybridControllableNode & {
    addCustomTransportManager: jest.Mock;
  };
}

describe("[Unit Test]: hybrid matter_local control", () => {
  beforeEach(() => setClusterConfig(REGISTRY as never));
  afterEach(() => {
    clearClusterConfig();
    clearHybridMatterLocalControlMemory();
  });

  test("maps cloud params onto Matter addresses by registry name", () => {
    const index = buildHybridMatterParamIndex(buildHybrid(), METADATA);

    // Keyed by the CLOUD ids the base SDK dispatches with, not `0x1::Power`.
    expect(Object.keys(index).sort()).toEqual([
      "Light::Brightness",
      "Light::Power",
    ]);
    expect(index["Light::Power"]).toMatchObject({
      deviceId: "Light",
      paramId: "Power",
      endpointId: 1,
      clusterId: 6,
      writeAsCommand: true,
    });
    expect(index["Light::Brightness"]).toMatchObject({
      endpointId: 1,
      clusterId: 8,
      valueAttribute: 0,
    });
    // A cloud param with no registry counterpart stays cloud-only.
    expect(index["Light::Identify"]).toBeUndefined();
  });

  test("attaches matter_local ahead of the cloud legs", () => {
    const node = buildHybrid();
    expect(attachHybridMatterLocalControl(node, METADATA)).toBe(true);

    expect(node.transportOrder).toEqual(["matter_local", "local", "mqtt"]);
    expect(node.addCustomTransportManager).toHaveBeenCalledWith(
      "matter_local",
      expect.anything()
    );
    expect(node.getParamAddress?.("Light", "Power")).toMatchObject({
      clusterId: 6,
    });
    // Never `isMatter`: that would hand the node to the Matter subscription
    // channel, which outranks MQTT and would displace its shadow updates.
    expect((node as { isMatter?: boolean }).isMatter).toBeUndefined();
    // Writes only — a Matter read would return a subset of the node's params.
    expect(
      (node as { matterLocalControlOnly?: boolean }).matterLocalControlOnly
    ).toBe(true);
  });

  test("refuses an ambiguous device/endpoint pairing", () => {
    const node = buildHybrid(["Light 1", "Light 2"]);
    expect(attachHybridMatterLocalControl(node, METADATA)).toBe(false);
    expect(node.transportOrder).toEqual(["local", "mqtt"]);
    expect(node.addCustomTransportManager).not.toHaveBeenCalled();
  });

  test("declines without a matterNodeId or endpoint metadata", () => {
    const bare = buildHybrid();
    delete (bare as { matterNodeId?: string }).matterNodeId;
    expect(attachHybridMatterLocalControl(bare, METADATA)).toBe(false);

    const node = buildHybrid();
    expect(attachHybridMatterLocalControl(node, {})).toBe(false);
    expect(node.transportOrder).toEqual(["local", "mqtt"]);
  });

  test("re-rigs an instance the caller just rebuilt", () => {
    // The topology is captured once at commissioning; every later `getNode` or
    // group sync mints a fresh instance that has to regain the same leg.
    expect(attachHybridMatterLocalControl(buildHybrid(), METADATA)).toBe(true);

    const rebuilt = buildHybrid();
    expect(reattachHybridMatterLocalControl(rebuilt)).toBe(true);
    expect(rebuilt.transportOrder).toEqual(["matter_local", "local", "mqtt"]);
    expect(rebuilt.getParamAddress?.("Light", "Power")).toMatchObject({
      clusterId: 6,
    });
  });

  describe("recovered from the device", () => {
    /** Descriptor answers for the same two-endpoint light as METADATA. */
    const adapter = {
      read: jest.fn(),
      write: jest.fn(),
      invoke: jest.fn(),
      subscribe: jest.fn(),
    };
    const DESCRIPTOR_ANSWERS: Record<string, unknown> = {
      "0/29/3": [1],
      "0/29/1": [29],
      "1/29/1": [6, 8],
      "1/29/0": [{ "0": 269, "1": 4 }],
    };

    beforeEach(() => {
      adapter.read
        .mockReset()
        .mockImplementation(
          async (
            _nodeId: string,
            endpoint: number,
            clusterId: number,
            attributeId: number
          ) => {
            const value =
              DESCRIPTOR_ANSWERS[`${endpoint}/${clusterId}/${attributeId}`];
            return value === undefined
              ? { success: false }
              : { success: true, value };
          }
        );
      ESPRMNeoMatterBase.ESPRMNeoMatterControlAdapter = adapter as never;
    });

    afterEach(() => {
      ESPRMNeoMatterBase.ESPRMNeoMatterControlAdapter = undefined;
    });

    test("attaches from a live Descriptor read and hands back the topology", async () => {
      const node = buildHybrid();

      // A hybrid commissioned on another phone has no stored topology here.
      const topology = await attachHybridMatterLocalControlFromDevice(node);

      expect(topology).toEqual({
        endpoints: {
          "0x0": { clusters: { servers: { "0x1d": {} } } },
          "0x1": {
            deviceType: 269,
            clusters: { servers: { "0x6": {}, "0x8": {} } },
          },
        },
      });
      expect(node.transportOrder).toEqual(["matter_local", "local", "mqtt"]);
      expect(node.getParamAddress?.("Light", "Power")).toMatchObject({
        endpointId: 1,
        clusterId: 6,
      });
    });

    test("reads once, then re-rigs later instances from memory", async () => {
      expect(
        await attachHybridMatterLocalControlFromDevice(buildHybrid())
      ).not.toBeNull();
      adapter.read.mockClear();

      const rebuilt = buildHybrid();
      // Null: nothing new to cache. The leg is still attached.
      expect(
        await attachHybridMatterLocalControlFromDevice(rebuilt)
      ).toBeNull();
      expect(adapter.read).not.toHaveBeenCalled();
      expect(rebuilt.transportOrder).toEqual(["matter_local", "local", "mqtt"]);
    });

    test("leaves an already-indexed node alone", async () => {
      const node = buildHybrid();
      attachHybridMatterLocalControl(node, METADATA);
      adapter.read.mockClear();

      expect(await attachHybridMatterLocalControlFromDevice(node)).toBeNull();
      expect(adapter.read).not.toHaveBeenCalled();
    });

    test("stays cloud-only when the device does not answer", async () => {
      adapter.read.mockResolvedValue({ success: false, error: "Timeout" });
      const node = buildHybrid();

      expect(await attachHybridMatterLocalControlFromDevice(node)).toBeNull();
      expect(node.transportOrder).toEqual(["local", "mqtt"]);
      expect(node.addCustomTransportManager).not.toHaveBeenCalled();
    });
  });

  test("re-rigging is a no-op when unknown or already rigged", () => {
    const unknown = buildHybrid();
    expect(reattachHybridMatterLocalControl(unknown)).toBe(false);
    expect(unknown.transportOrder).toEqual(["local", "mqtt"]);

    const node = buildHybrid();
    attachHybridMatterLocalControl(node, METADATA);
    node.addCustomTransportManager.mockClear();
    expect(reattachHybridMatterLocalControl(node)).toBe(false);
    expect(node.addCustomTransportManager).not.toHaveBeenCalled();
  });
});
