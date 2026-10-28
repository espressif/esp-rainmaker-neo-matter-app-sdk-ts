/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { MatterSubscriptionChannel } from "../../src/services/ESPRMNeoMatterSubscriptionChannel/MatterSubscriptionChannel";
import { ESPRMNeoMatterNode } from "../../src/ESPRMNeoMatterNode";
import {
  attachHybridMatterLocalControl,
  clearHybridMatterLocalControlMemory,
  type HybridControllableNode,
} from "../../src/services/ESPRMNeoMatterHelpers/HybridMatterLocalControl";
import {
  clearClusterConfig,
  setClusterConfig,
} from "../../src/config/clusterRegistry";
import type { MatterDeviceUpdate } from "../../src/types/subscription";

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
        resolver: {
          decodeOptions: () => [],
          decodeValue: (raw: unknown) => String(raw === 1 || raw === true),
          encodeValue: (ui: string) => (ui === "true" ? 1 : 0),
        },
      },
    ],
  },
};

function makeAdapter() {
  const callbacks = new Map<string, (u: MatterDeviceUpdate) => void>();
  return {
    callbacks,
    initialize: jest.fn().mockResolvedValue(undefined),
    dispose: jest.fn().mockResolvedValue(undefined),
    isDeviceReachable: jest.fn().mockResolvedValue(true),
    subscribeToDevice: jest
      .fn()
      .mockImplementation(async (matterNodeId: string, _fabricId, cb) => {
        callbacks.set(matterNodeId, cb);
      }),
    unsubscribeFromDevice: jest.fn().mockResolvedValue(undefined),
  };
}

/** Lets the detached adapter handshake in `subscribe` settle. */
function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function buildNode(): ESPRMNeoMatterNode {
  return ESPRMNeoMatterNode.fromMatterMetadata(
    {
      deviceName: "Lamp",
      endpoints: { "0x1": { deviceType: 269, clusters: { servers: [6] } } },
    },
    { nodeId: "A1B2C3D4E5F60718", groupId: "grp-1", fabricId: "fab-1" }
  );
}

/** Stand-in for a hybrid plug: RainMaker devices, its Matter id, and its index. */
function buildHybridPlug(): HybridControllableNode {
  const node = {
    nodeId: "0ca7d8dc-b4c2-404e-be33-def7ab4a8b07",
    groupId: "grp-1",
    matterNodeId: "3063613764386463",
    transportOrder: ["mqtt"],
    availableTransports: {},
    addCustomTransportManager: jest.fn(),
    devices: [{ name: "Plug", params: [{ id: "Power", value: "true" }] }],
  } as unknown as HybridControllableNode;
  attachHybridMatterLocalControl(node, {
    endpoints: { "0x1": { deviceType: [266], clusters: { servers: [6] } } },
  });
  return node;
}

describe("[Unit Test]: MatterSubscriptionChannel", () => {
  beforeEach(() => setClusterConfig(REGISTRY as never));
  afterEach(() => clearClusterConfig());

  test("supportsNode gates strictly on the Matter marker", () => {
    const channel = new MatterSubscriptionChannel(makeAdapter());
    expect(channel.supportsNode(buildNode())).toBe(true);
    // Plain RMNeo node shapes must NOT be claimed by the matter channel.
    expect(channel.supportsNode({ nodeId: "thing-1" })).toBe(false);
    expect(channel.supportsNode({ nodeId: "thing-1", metadata: {} })).toBe(
      false
    );
    expect(
      channel.supportsNode({
        nodeId: "n",
        metadata: { matter_node_id: "A1B2C3D4E5F60718" },
      })
    ).toBe(true);
  });

  test("declines a hybrid, whose state arrives on the MQTT shadow", () => {
    const channel = new MatterSubscriptionChannel(makeAdapter());
    // Same Matter id marker as the proxy above, but writes-only: claiming it
    // would strip the node of MQTT, since subscribe() resolves before the
    // adapter handshake and the manager stops at the first channel that does.
    expect(
      channel.supportsNode({
        nodeId: "0ca7d8dc-b4c2-404e-be33-def7ab4a8b07",
        matterNodeId: "3063613764386463",
        matterLocalControlOnly: true,
        metadata: { matter_node_id: "3063613764386463" },
      } as never)
    ).toBe(false);
  });

  test("maps attribute reports through the node's param index", async () => {
    const adapter = makeAdapter();
    const channel = new MatterSubscriptionChannel(adapter);
    const node = buildNode();
    const received: unknown[] = [];

    await channel.subscribe((u) => received.push(u), node);
    await flush();
    expect(adapter.subscribeToDevice).toHaveBeenCalledWith(
      "A1B2C3D4E5F60718",
      "fab-1",
      expect.any(Function)
    );

    adapter.callbacks.get("A1B2C3D4E5F60718")!({
      endpointId: 1,
      clusterId: 6,
      attributeId: 0,
      value: 1,
    });

    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({
      nodeId: "A1B2C3D4E5F60718",
      source: "matter",
      payload: { "0x1": { Power: "true" } },
    });
    // Live param instance updated too.
    const power = node.devices[0].params.find((p) => p.id === "Power");
    expect(power?.value).toBe("true");
  });

  test("unmatched attributes fall back to raw cluster keys", async () => {
    const adapter = makeAdapter();
    const channel = new MatterSubscriptionChannel(adapter);
    const node = buildNode();
    const received: Array<{ payload: Record<string, unknown> }> = [];

    await channel.subscribe((u) => received.push(u), node);
    await flush();
    adapter.callbacks.get("A1B2C3D4E5F60718")!({
      endpointId: 1,
      clusterId: 1026,
      attributeId: 0,
      value: 2450,
    });

    expect(received[0].payload).toEqual({
      "0x1": { cluster_1026_attr_0: 2450 },
    });
  });

  test("maps a hybrid's reports through its cloud-keyed param index", async () => {
    const adapter = makeAdapter();
    const channel = new MatterSubscriptionChannel(adapter, async () => "fab-1");
    channel.setLocalReachabilityResolver(() => true);
    const node = buildHybridPlug();
    const received: Array<{ payload: Record<string, unknown> }> = [];
    expect(channel.supportsNode(node)).toBe(true);

    await channel.subscribe((u) => received.push(u), node);
    await flush();
    const fire = adapter.callbacks.get("3063613764386463")!;
    // e.g. a schedule turned the plug off on the board
    fire({ endpointId: 1, clusterId: 6, attributeId: 0, value: false });
    // nothing in the index for this attribute: still emitted raw
    fire({ endpointId: 1, clusterId: 1026, attributeId: 0, value: 2450 });

    expect(received[0].payload).toEqual({ Plug: { Power: "false" } });
    expect(node.devices[0].params[0].value).toBe("false");
    expect(received[1].payload).toEqual({
      "0x1": { cluster_1026_attr_0: 2450 },
    });
    // still a hybrid: never marked as a Matter node
    expect((node as { isMatter?: boolean }).isMatter).toBeUndefined();
    clearHybridMatterLocalControlMemory();
  });

  test("fabric resolver used when node carries no fabricId; missing resolver throws", async () => {
    const adapter = makeAdapter();
    const resolver = jest.fn().mockResolvedValue("fab-9");
    const channel = new MatterSubscriptionChannel(adapter, resolver);
    await channel.subscribe(() => {}, {
      nodeId: "n1",
      metadata: { matter_node_id: "AAAA111122223333" },
    });
    await flush();
    expect(resolver).toHaveBeenCalledWith("n1");
    expect(adapter.subscribeToDevice).toHaveBeenCalledWith(
      "AAAA111122223333",
      "fab-9",
      expect.any(Function)
    );
  });

  test("a failed handshake resolves, parks the entry, and a later subscribe re-arms it", async () => {
    const bareAdapter = makeAdapter();
    const bare = new MatterSubscriptionChannel(bareAdapter);
    const node = { nodeId: "n2", metadata: { Matter: {} } };

    // No fabric resolver configured: the handshake fails, but subscribe must
    // not reject — the manager treats a rejection as "try the next channel".
    await expect(bare.subscribe(() => {}, node)).resolves.toBeUndefined();
    await flush();
    expect(bareAdapter.subscribeToDevice).not.toHaveBeenCalled();
    // Entry parked (not attached), so a later subscribe re-attempts instead of no-oping.
    bare.setFabricIdResolver(async () => "fab-2");
    await bare.subscribe(() => {}, node);
    await flush();
    expect(bareAdapter.subscribeToDevice).toHaveBeenCalledTimes(1);
  });

  test("an unreachable node does not block the next node's subscribe", async () => {
    const adapter = makeAdapter();
    // Mimics CHIP operational discovery on a powered-off node: never settles.
    adapter.subscribeToDevice.mockImplementationOnce(
      () => new Promise<void>(() => {})
    );
    const channel = new MatterSubscriptionChannel(adapter, async () => "fab-1");
    const offline = { nodeId: "offline-1", metadata: { Matter: {} } };
    const reachable = buildNode();
    const received: unknown[] = [];

    await channel.subscribe(() => {}, offline);
    await channel.subscribe((u) => received.push(u), reachable);
    await flush();

    // Second node's handshake landed even though the first never settled.
    expect(adapter.callbacks.get("A1B2C3D4E5F60718")).toBeDefined();
    adapter.callbacks.get("A1B2C3D4E5F60718")!({
      endpointId: 1,
      clusterId: 6,
      attributeId: 0,
      value: 1,
    });
    expect(received).toHaveLength(1);
  });

  test("callback-specific unsubscribe keeps other subscribers attached", async () => {
    const adapter = makeAdapter();
    const channel = new MatterSubscriptionChannel(adapter);
    const node = buildNode();
    const a = jest.fn();
    const b = jest.fn();

    await channel.subscribe(a, node);
    await channel.subscribe(b, node);
    await flush();
    expect(adapter.subscribeToDevice).toHaveBeenCalledTimes(1);

    await channel.unsubscribe(node.nodeId, a);
    expect(adapter.unsubscribeFromDevice).not.toHaveBeenCalled();

    await channel.unsubscribe(node.nodeId, b);
    expect(adapter.unsubscribeFromDevice).toHaveBeenCalledTimes(1);
  });
});

describe("[Unit Test]: MatterSubscriptionChannel re-arms a failed handshake", () => {
  const {
    notifyMatterLocalTransportAvailable,
  } = require("../../src/services/ESPRMNeoMatterSubscriptionChannel/attachRetryHooks");

  beforeEach(() => setClusterConfig(REGISTRY as never));
  afterEach(() => {
    clearClusterConfig();
    jest.useRealTimers();
  });

  test("keeps the subscription parked and re-attaches when matter_local arrives", async () => {
    const adapter = makeAdapter();
    adapter.subscribeToDevice
      .mockRejectedValueOnce(new Error("No active fabric for Matter control"))
      .mockImplementation(async (matterNodeId: string, _f: string, cb) => {
        adapter.callbacks.set(matterNodeId, cb);
      });
    const channel = new MatterSubscriptionChannel(adapter as never);
    const node = buildNode();
    const received: unknown[] = [];
    await channel.subscribe((u) => received.push(u), node as never);
    await flush();
    expect(adapter.subscribeToDevice).toHaveBeenCalledTimes(1);
    expect(adapter.callbacks.size).toBe(0);

    // the registry adds the LAN transport → the channel re-arms this node
    notifyMatterLocalTransportAvailable(node.nodeId);
    await flush();
    expect(adapter.subscribeToDevice).toHaveBeenCalledTimes(2);
    const fire = adapter.callbacks.get("A1B2C3D4E5F60718")!;
    expect(fire).toBeDefined();
    fire({ endpointId: 1, clusterId: 6, attributeId: 0, value: true });
    expect(received).toHaveLength(1);
  });

  test("retries on a backoff when no transport event comes", async () => {
    jest.useFakeTimers();
    const adapter = makeAdapter();
    adapter.subscribeToDevice
      .mockRejectedValueOnce(new Error("No active fabric for Matter control"))
      .mockRejectedValueOnce(new Error("still not"))
      .mockImplementation(async (matterNodeId: string, _f: string, cb) => {
        adapter.callbacks.set(matterNodeId, cb);
      });
    const channel = new MatterSubscriptionChannel(adapter as never);
    const node = buildNode();
    await channel.subscribe(() => {}, node as never);
    await Promise.resolve();
    await Promise.resolve();
    expect(adapter.subscribeToDevice).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(3_000);
    expect(adapter.subscribeToDevice).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(8_000);
    expect(adapter.subscribeToDevice).toHaveBeenCalledTimes(3);
    expect(adapter.callbacks.size).toBe(1);
    // attached: no further attempts
    await jest.advanceTimersByTimeAsync(60_000);
    expect(adapter.subscribeToDevice).toHaveBeenCalledTimes(3);
  });

  test("dispose releases the transport-available hook", async () => {
    const adapter = makeAdapter();
    const channel = new MatterSubscriptionChannel(adapter as never);
    const retry = jest.spyOn(channel, "retryAttach");
    notifyMatterLocalTransportAvailable("n1");
    expect(retry).toHaveBeenCalledTimes(1);

    await channel.dispose();
    // A retired channel (configure() builds a new one each call) must stop
    // listening, or every disposed instance keeps re-arming on each event.
    notifyMatterLocalTransportAvailable("n1");
    expect(retry).toHaveBeenCalledTimes(1);
  });

  test("unsubscribe while parked cancels the retry", async () => {
    jest.useFakeTimers();
    const adapter = makeAdapter();
    adapter.subscribeToDevice.mockRejectedValue(
      new Error("No active fabric for Matter control")
    );
    const channel = new MatterSubscriptionChannel(adapter as never);
    const node = buildNode();
    await channel.subscribe(() => {}, node as never);
    await Promise.resolve();
    await Promise.resolve();
    await channel.unsubscribe(node.nodeId);
    await jest.advanceTimersByTimeAsync(60_000);
    expect(adapter.subscribeToDevice).toHaveBeenCalledTimes(1);
    expect(adapter.unsubscribeFromDevice).not.toHaveBeenCalled(); // never attached
  });
});
