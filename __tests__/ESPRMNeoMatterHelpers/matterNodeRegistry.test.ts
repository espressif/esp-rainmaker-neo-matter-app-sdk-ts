/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoMatterNode } from "../../src/ESPRMNeoMatterNode";
import {
  clearMatterNodeLocalTransport,
  clearMatterNodeRegistry,
  getMatterNodeByMatterNodeId,
  getMatterNodeByNodeId,
  hydrateHybridLocalControlFromDevice,
  registerMatterNodes,
  setMatterNodeLocalTransport,
} from "../../src/services/ESPRMNeoMatterHelpers/MatterNodeRegistry";
import { ESPRMNeoMatterBase } from "../../src/ESPRMNeoMatterBase";
import { clearHybridMatterLocalControlMemory } from "../../src/services/ESPRMNeoMatterHelpers/HybridMatterLocalControl";
import {
  clearClusterConfig,
  setClusterConfig,
} from "../../src/config/clusterRegistry";

const MATTER_HEX_ID = "A1B2C3D4E5F60718";
const HYBRID_HEX_ID = "1122334455667788";
const HYBRID_THING = "8b6c2a1e-0f5d-4c3b-9a87-6e5d4c3b2a19";

/** Stand-in for a hybrid: a base node, not an ESPRMNeoMatterNode. */
function buildHybridNode() {
  const transports: Record<string, unknown> = {};
  return {
    nodeId: HYBRID_THING,
    matterNodeId: HYBRID_HEX_ID,
    availableTransports: transports,
    addTransport: (mode: string, config: unknown) => {
      transports[mode] = config;
    },
    removeTransport: (mode: string) => {
      delete transports[mode];
    },
  };
}

function buildNode(): ESPRMNeoMatterNode {
  return ESPRMNeoMatterNode.fromMatterMetadata(
    {
      deviceName: "Lamp",
      endpoints: { "0x1": { deviceType: 269, clusters: { servers: [6] } } },
    },
    { nodeId: MATTER_HEX_ID, groupId: "grp-1" }
  );
}

describe("[Unit Test]: MatterNodeRegistry", () => {
  afterEach(() => clearMatterNodeRegistry());

  test("discovery toggles the matter_local transport on the live node", () => {
    const node = buildNode();
    registerMatterNodes([node]);

    expect(getMatterNodeByMatterNodeId(MATTER_HEX_ID.toLowerCase())).toBe(node);
    expect(node.availableTransports.matter_local).toBeUndefined();

    expect(
      setMatterNodeLocalTransport(MATTER_HEX_ID, {
        host: "192.168.1.20",
        port: 5540,
      })
    ).toBe(true);
    expect(node.availableTransports.matter_local).toMatchObject({
      type: "matter_local",
      metadata: {
        host: "192.168.1.20",
        port: 5540,
        matterNodeId: MATTER_HEX_ID,
      },
    });

    expect(clearMatterNodeLocalTransport(MATTER_HEX_ID)).toBe(true);
    expect(node.availableTransports.matter_local).toBeUndefined();
  });

  test("a hybrid base node is LAN-discoverable but not a Matter node", () => {
    // A hybrid has no Matter device model, so `refreshMatterParams` callers must
    // never get it — but mDNS still has to resolve to it.
    const hybrid = buildHybridNode();
    registerMatterNodes([hybrid as never]);

    expect(getMatterNodeByNodeId(HYBRID_THING)).toBeUndefined();
    expect(getMatterNodeByMatterNodeId(HYBRID_HEX_ID)).toBeUndefined();

    expect(
      setMatterNodeLocalTransport(HYBRID_HEX_ID, {
        host: "192.168.1.31",
        port: 5540,
      })
    ).toBe(true);
    expect(hybrid.availableTransports.matter_local).toMatchObject({
      type: "matter_local",
      metadata: { host: "192.168.1.31", matterNodeId: HYBRID_HEX_ID },
    });

    expect(clearMatterNodeLocalTransport(HYBRID_HEX_ID)).toBe(true);
    expect(hybrid.availableTransports.matter_local).toBeUndefined();
  });

  test("a base node with no matter id is not registered at all", () => {
    registerMatterNodes([{ nodeId: "plain-rmneo-thing" } as never]);
    expect(getMatterNodeByNodeId("plain-rmneo-thing")).toBeUndefined();
  });

  test("reachability survives the node instance being rebuilt", () => {
    const first = buildHybridNode();
    registerMatterNodes([first as never]);
    setMatterNodeLocalTransport(HYBRID_HEX_ID, {
      host: "192.168.1.31",
      port: 5540,
    });
    expect(first.availableTransports.matter_local).toBeDefined();

    // What a group sync does: fresh objects for the same devices.
    const rebuilt = buildHybridNode();
    registerMatterNodes([rebuilt as never]);

    expect(rebuilt.availableTransports.matter_local).toMatchObject({
      type: "matter_local",
      metadata: { host: "192.168.1.31", matterNodeId: HYBRID_HEX_ID },
    });
  });

  test("a discovery hit before registration is applied once the node arrives", () => {
    expect(
      setMatterNodeLocalTransport(HYBRID_HEX_ID, {
        host: "192.168.1.32",
        port: 5540,
      })
    ).toBe(false);

    const late = buildHybridNode();
    registerMatterNodes([late as never]);

    expect(late.availableTransports.matter_local).toMatchObject({
      metadata: { host: "192.168.1.32" },
    });
  });

  test("a lost node stays lost across a rebuild", () => {
    const node = buildHybridNode();
    registerMatterNodes([node as never]);
    setMatterNodeLocalTransport(HYBRID_HEX_ID, {
      host: "192.168.1.33",
      port: 5540,
    });
    clearMatterNodeLocalTransport(HYBRID_HEX_ID);

    const rebuilt = buildHybridNode();
    registerMatterNodes([rebuilt as never]);
    expect(rebuilt.availableTransports.matter_local).toBeUndefined();
  });

  test("a base-node rebuild does not displace a live pure Matter node", () => {
    const pure = buildNode();
    registerMatterNodes([pure]);
    setMatterNodeLocalTransport(MATTER_HEX_ID, {
      host: "192.168.1.40",
      port: 5540,
    });

    // `getNodeDetails` has no cloud config for a pure node, so it rebuilds one
    // as a plain base node — which must not take the entry over, or the Matter
    // device model disappears from every caller that type-checks it.
    const asBaseNode = {
      nodeId: MATTER_HEX_ID,
      matterNodeId: MATTER_HEX_ID,
      availableTransports: {},
      addTransport: () => {},
      removeTransport: () => {},
    };
    registerMatterNodes([asBaseNode as never]);

    expect(getMatterNodeByNodeId(MATTER_HEX_ID)).toBe(pure);
    expect(pure.availableTransports.matter_local).toBeDefined();
    expect(asBaseNode.availableTransports).toEqual({});
  });

  test("unknown matter node ids are a safe no-op", () => {
    expect(setMatterNodeLocalTransport("FFFFFFFFFFFFFFFF", {})).toBe(false);
    expect(clearMatterNodeLocalTransport("FFFFFFFFFFFFFFFF")).toBe(false);
  });

  describe("hydrateHybridLocalControlFromDevice", () => {
    const adapter = {
      read: jest.fn(),
      write: jest.fn(),
      invoke: jest.fn(),
      subscribe: jest.fn(),
    };
    const DESCRIPTOR_ANSWERS: Record<string, unknown> = {
      "0/29/3": [1],
      "0/29/1": [29],
      "1/29/1": [6],
      "1/29/0": [{ "0": 269, "1": 4 }],
    };

    /** A hybrid rich enough for the control leg to actually attach. */
    function buildControllableHybrid() {
      return {
        ...buildHybridNode(),
        groupId: "grp-1",
        transportOrder: ["local", "mqtt"],
        addCustomTransportManager: jest.fn(),
        devices: [{ name: "Light", params: [{ id: "Power" }] }],
      };
    }

    beforeEach(() => {
      setClusterConfig({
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
                decodeValue: (raw: unknown) => String(raw),
                encodeValue: (ui: string) => Number(ui),
              },
            },
          ],
        },
      } as never);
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
      clearClusterConfig();
      clearHybridMatterLocalControlMemory();
    });

    test("rigs a registered hybrid and reports the id to cache it under", async () => {
      const hybrid = buildControllableHybrid();
      registerMatterNodes([hybrid as never]);

      const result = await hydrateHybridLocalControlFromDevice(HYBRID_HEX_ID);

      // The RMNeo id, not the Matter one: that is the key the app caches under.
      expect(result?.nodeId).toBe(HYBRID_THING);
      expect(result?.metadata).toHaveProperty("endpoints");
      expect(hybrid.transportOrder).toEqual(["matter_local", "local", "mqtt"]);
    });

    test("declines a pure Matter node — it has its own device model", async () => {
      registerMatterNodes([buildNode()]);

      expect(
        await hydrateHybridLocalControlFromDevice(MATTER_HEX_ID)
      ).toBeNull();
      expect(adapter.read).not.toHaveBeenCalled();
    });

    test("declines an id the registry has never seen", async () => {
      expect(
        await hydrateHybridLocalControlFromDevice("FFFFFFFFFFFFFFFF")
      ).toBeNull();
      expect(adapter.read).not.toHaveBeenCalled();
    });
  });
});
