/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoMatterBase } from "../../src/ESPRMNeoMatterBase";
import { ESPRMNeoMatterNode } from "../../src/ESPRMNeoMatterNode";
import {
  MATTER_CROSS_CLUSTER_INVOKE_MARKER,
  matterLocalTransport,
} from "../../src/services/ESPRMNeoMatterTransport/MatterLocalTransport";
import {
  clearClusterConfig,
  setClusterConfig,
} from "../../src/config/clusterRegistry";
import type { ClusterConfigMap } from "../../src/config/cluster.types";

const REGISTRY: ClusterConfigMap = {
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
        resolver: {
          decodeOptions: () => [],
          decodeValue: (raw) => String(raw),
          encodeValue: (ui) => (ui === "true" ? 1 : 0),
        },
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
        matterCommandId: 4,
        resolver: {
          decodeOptions: () => [],
          decodeValue: (raw) => String(raw),
          encodeValue: (ui) => ({ level: Number(ui) }),
        },
      },
    ],
  },
  "0x61": {
    clusterId: 97,
    name: "RvcOperationalState",
    params: [
      {
        name: "Control",
        type: "esp.param.rvc-control",
        valueAttribute: 4,
        optionsAttribute: -1,
        uiType: "esp.ui.control-board",
        dataType: "string",
        writeAsCommand: true,
        resolver: {
          decodeOptions: () => [],
          decodeValue: (raw) => String(raw),
          encodeValue: (ui) =>
            ui === "start"
              ? ({
                  [MATTER_CROSS_CLUSTER_INVOKE_MARKER]: true,
                  clusterId: 0x54,
                  commandId: 0,
                  payload: { NewMode: 1 },
                } as never)
              : 3,
        },
      },
    ],
  },
};

function buildNode(): ESPRMNeoMatterNode {
  return ESPRMNeoMatterNode.fromMatterMetadata(
    {
      deviceName: "Vac",
      endpoints: {
        "0x1": { deviceType: 116, clusters: { servers: [6, 8, 97] } },
      },
    },
    { nodeId: "A1B2C3D4E5F60718", groupId: "grp-1" }
  );
}

describe("[Unit Test]: MatterLocalTransport", () => {
  const adapter = {
    read: jest.fn(),
    write: jest.fn(),
    invoke: jest.fn(),
    subscribe: jest.fn(),
  };

  beforeEach(() => {
    setClusterConfig(REGISTRY);
    adapter.read.mockReset().mockResolvedValue({ success: true, value: 1 });
    adapter.write.mockReset().mockResolvedValue({ success: true });
    adapter.invoke.mockReset().mockResolvedValue({ success: true });
    ESPRMNeoMatterBase.ESPRMNeoMatterControlAdapter = adapter as never;
  });

  afterEach(() => {
    clearClusterConfig();
    ESPRMNeoMatterBase.ESPRMNeoMatterControlAdapter = undefined;
  });

  test("reflects an acknowledged write onto the live param", async () => {
    const node = buildNode();

    await matterLocalTransport.setParam(
      { payload: { "0x1": { Power: true } } },
      node as never
    );

    // Nothing echoes a write back except an inbound update, and a hybrid's
    // rides the MQTT shadow — so without this the node keeps serving the
    // pre-write value to everything that rebuilds from it.
    const device = node.devices.find((entry) => entry.name === "0x1");
    expect(device?.params.find((entry) => entry.id === "Power")?.value).toBe(
      true
    );
  });

  test("writeAsCommand param invokes with numeric encode as command id", async () => {
    const node = buildNode();
    await matterLocalTransport.setParam(
      { node_id: node.nodeId, payload: { "0x1": { Power: true } } },
      node
    );
    expect(adapter.invoke).toHaveBeenCalledWith(
      "A1B2C3D4E5F60718",
      1,
      6,
      1,
      undefined
    );
  });

  test("matterCommandId param invokes with object encode as payload", async () => {
    const node = buildNode();
    await matterLocalTransport.setParam(
      { node_id: node.nodeId, payload: { "0x1": { Brightness: 60 } } },
      node
    );
    expect(adapter.invoke).toHaveBeenCalledWith("A1B2C3D4E5F60718", 1, 8, 4, {
      level: 60,
    });
  });

  test("cross-cluster marker reroutes the invoke to the marker cluster", async () => {
    const node = buildNode();
    await matterLocalTransport.setParam(
      { node_id: node.nodeId, payload: { "0x1": { Control: "start" } } },
      node
    );
    expect(adapter.invoke).toHaveBeenCalledWith(
      "A1B2C3D4E5F60718",
      1,
      0x54,
      0,
      { NewMode: 1 }
    );
  });

  test("adapter failure rejects setParam", async () => {
    adapter.invoke.mockResolvedValue({ success: false, error: "unreachable" });
    const node = buildNode();
    await expect(
      matterLocalTransport.setParam(
        { node_id: node.nodeId, payload: { "0x1": { Power: false } } },
        node
      )
    ).rejects.toThrow("unreachable");
  });

  test("getParams reads and decodes registry params, updating instances", async () => {
    const node = buildNode();
    const params = await matterLocalTransport.getParams(
      { node_id: node.nodeId },
      node
    );
    expect(params["0x1"]).toMatchObject({ Power: "1" });
    const power = node.devices[0].params.find((p) => p.id === "Power");
    expect(power?.value).toBe("1");
  });

  test("base param.setValue dispatches through the matter_local transport", async () => {
    const node = buildNode();
    node.addTransport("matter_local", {
      type: "matter_local",
      metadata: { host: "192.168.1.10", port: 5540 },
    });
    const power = node.devices[0].params.find((p) => p.id === "Power");
    await power!.setValue(true);
    expect(adapter.invoke).toHaveBeenCalledWith(
      "A1B2C3D4E5F60718",
      1,
      6,
      1,
      undefined
    );
  });
});
