/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoMatterBase } from "../../src/ESPRMNeoMatterBase";
import { ESPRMNeoMatterNode } from "../../src/ESPRMNeoMatterNode";
import { MatterSubscriptionChannel } from "../../src/services/ESPRMNeoMatterSubscriptionChannel/MatterSubscriptionChannel";
import {
  commandInvokePayload,
  matterLocalTransport,
} from "../../src/services/ESPRMNeoMatterTransport/MatterLocalTransport";
import { isDerivedNodeConfig } from "../../src/services/ESPRMNeoMatterHelpers/DerivedNodeModel";
import { buildDerivedNodeConfigPayload } from "../../src/services/ESPRMNeoMatterHelpers/BuildNodeConfigPayload";
import {
  hsToXy,
  type DerivedNodeConfig,
  type RaisingInput,
} from "../../src/mapping";
import type { MatterDeviceUpdate } from "../../src/types/subscription";

/** The config the raising engine stored for the Launchpad color bulb (cloud record, 2026-08-27). */
const STORED: DerivedNodeConfig = {
  data_model: "default",
  origin: { type: "derived", source: "matter", mapping_version: "1.0" },
  info: {
    name: "Light",
    fw_version: "1.0",
    type: "pure_matter",
    model: "Matter",
  },
  devices: [
    {
      id: "Light-EP1",
      type: "esp.device.lightbulb",
      primary: "Power",
      params: [
        {
          id: "Power",
          type: "esp.param.power",
          data_type: "bool",
          properties: ["read", "write"],
          ui_type: "esp.ui.toggle",
        },
        {
          id: "Brightness",
          type: "esp.param.brightness",
          data_type: "int",
          properties: ["read", "write"],
          ui_type: "esp.ui.slider",
          bounds: { min: 0, max: 100, step: 1 },
        },
        {
          id: "CCT",
          type: "esp.param.cct",
          data_type: "int",
          properties: ["read", "write"],
          ui_type: "esp.ui.slider",
          bounds: { min: 2700, max: 6500, step: 100 },
        },
        {
          id: "Light Mode",
          type: "esp.param.light-mode",
          data_type: "int",
          properties: ["read", "write"],
          ui_type: "esp.ui.dropdown",
          bounds: { min: 1, max: 2, step: 1 },
        },
        {
          id: "Hue",
          type: "esp.param.hue",
          data_type: "int",
          properties: ["read", "write"],
          ui_type: "esp.ui.hue-slider",
          bounds: { min: 0, max: 360, step: 1 },
        },
        {
          id: "Saturation",
          type: "esp.param.saturation",
          data_type: "int",
          properties: ["read", "write"],
          ui_type: "esp.ui.slider",
          bounds: { min: 0, max: 100, step: 1 },
        },
        {
          id: "Name",
          type: "esp.param.name",
          data_type: "string",
          properties: ["read", "write"],
        },
      ],
    },
  ],
  services: [],
};

const NODE_ID = "B0E86C7BE25B786B";
const CTX = {
  nodeId: NODE_ID,
  groupId: "q76kqx",
  fabricId: "7137366B71780000",
};

/** What the bulb actually is: XY + CT color light, no HS. */
const XY_ONLY_TREE: RaisingInput = {
  endpoints: [
    { endpointId: 0, deviceTypes: [], servers: { 0x1d: {}, 0x28: {} } },
    {
      endpointId: 1,
      deviceTypes: [0x010d],
      servers: { 6: {}, 8: {}, 0x300: { featureMap: (1 << 3) | (1 << 4) } },
    },
  ],
};

const adapter = {
  read: jest.fn(),
  write: jest.fn(),
  invoke: jest.fn(),
  subscribe: jest.fn(),
};

beforeEach(() => {
  adapter.read.mockReset().mockResolvedValue({ success: false });
  adapter.write.mockReset().mockResolvedValue({ success: true });
  adapter.invoke.mockReset().mockResolvedValue({ success: true });
  ESPRMNeoMatterBase.ESPRMNeoMatterControlAdapter = adapter as never;
});
afterEach(() => {
  ESPRMNeoMatterBase.ESPRMNeoMatterControlAdapter = undefined;
});

const param = (node: ESPRMNeoMatterNode, id: string) =>
  node.devices[0].params.find((p) => p.id === id)!;

describe("[Unit Test]: ESPRMNeoMatterNode.fromDerivedNodeConfig", () => {
  test("recognises the stored derived config and nothing else", () => {
    expect(isDerivedNodeConfig(STORED)).toBe(true);
    expect(isDerivedNodeConfig({ data_model: "matter", endpoints: {} })).toBe(
      false
    );
    expect(isDerivedNodeConfig({ data_model: "default", devices: [] })).toBe(
      false
    ); // native, no origin
    expect(isDerivedNodeConfig(null)).toBe(false);
  });

  test("builds RainMaker-shaped devices tied to Matter attributes", () => {
    const node = ESPRMNeoMatterNode.fromDerivedNodeConfig(STORED, CTX);
    expect(node.isMatter).toBe(true);
    expect(node.matterNodeId).toBe(NODE_ID);
    expect(node.derivedConfig).toBe(STORED);
    // in-memory marker keeps the base SDK from opening an MQTT shadow;
    // the stored config stays "default"
    expect(node.config.data_model).toBe("matter");
    expect(node.derivedConfig?.data_model).toBe("default");
    expect(node.transportOrder).toEqual(["matter_local"]);

    const device = node.devices[0];
    expect(device.name).toBe("Light-EP1");
    expect(device.type).toBe("esp.device.lightbulb");
    expect(device.displayName).toBe("Light");
    expect((device as { endpointId?: number }).endpointId).toBe(1);
    expect(device.primaryParam?.id).toBe("Power");
    expect(device.params.map((p) => [p.id, p.type, p.uiType])).toEqual([
      ["Power", "esp.param.power", "esp.ui.toggle"],
      ["Brightness", "esp.param.brightness", "esp.ui.slider"],
      ["CCT", "esp.param.cct", "esp.ui.slider"],
      ["Light Mode", "esp.param.light-mode", "esp.ui.dropdown"],
      ["Hue", "esp.param.hue", "esp.ui.hue-slider"],
      ["Saturation", "esp.param.saturation", "esp.ui.slider"],
      ["Name", "esp.param.name", undefined],
    ]);
    expect(param(node, "Brightness").bounds).toEqual({
      min: 0,
      max: 100,
      step: 1,
    });

    expect(Object.keys(node.matterParamIndex).sort()).toEqual(
      ["Brightness", "CCT", "Hue", "Light Mode", "Name", "Power", "Saturation"]
        .map((id) => `Light-EP1::${id}`)
        .sort()
    );
    expect(node.getParamAddress("Light-EP1", "CCT")).toMatchObject({
      endpointId: 1,
      clusterId: 0x300,
      attributeId: 7,
      valueAttribute: 7,
      writeAsCommand: true,
      dataType: "int",
    });
    expect(node.getParamAddress("Light-EP1", "Name")).toMatchObject({
      endpointId: 0,
      clusterId: 0x28,
    });
    // endpoints keep the device type so the app can rebuild metadata for renames
    expect(node.endpoints).toEqual([
      {
        endpointId: 0,
        serverClusters: [0x28],
        clientClusters: [],
        serverClusterAttributes: { 0x28: [5] },
      },
      {
        endpointId: 1,
        deviceType: 269,
        serverClusters: [6, 8, 0x300],
        clientClusters: [],
        serverClusterAttributes: { 6: [0], 8: [0], 0x300: [0, 1, 7, 8] },
      },
    ]);
  });

  test("a rename re-raise from the node's endpoints reproduces the stored params", () => {
    // Mirrors the app: metadata.Matter is rebuilt from node.endpoints and the
    // flag-aware builder raises it again with the new name.
    for (const tree of [undefined, XY_ONLY_TREE]) {
      const node = ESPRMNeoMatterNode.fromDerivedNodeConfig(STORED, CTX, tree);
      const endpoints: Record<string, unknown> = {};
      for (const ep of node.endpoints) {
        const servers: Record<string, unknown> = {};
        for (const c of ep.serverClusters) {
          servers[`0x${c.toString(16)}`] = {
            attributes: (ep.serverClusterAttributes?.[c] ?? []).map(
              (a) => `0x${a.toString(16)}`
            ),
          };
        }
        endpoints[`0x${ep.endpointId.toString(16)}`] = {
          ...(ep.deviceType !== undefined ? { deviceType: ep.deviceType } : {}),
          clusters: { servers, clients: {} },
        };
      }
      const again = buildDerivedNodeConfigPayload({
        endpoints,
        deviceName: "Renamed",
      });
      expect(again.info.name).toBe("Renamed");
      expect(again.devices[0].id).toBe("Light-EP1");
      expect(again.devices[0].params.map((p) => p.id).sort()).toEqual(
        STORED.devices[0].params.map((p) => p.id).sort()
      );
      expect(
        again.devices[0].params.find((p) => p.id === "CCT")?.bounds
      ).toEqual(STORED.devices[0].params.find((p) => p.id === "CCT")?.bounds);
    }
  });

  test("rebindFromTopology switches hue/saturation to the XY composite for an XY-only bulb", () => {
    const node = ESPRMNeoMatterNode.fromDerivedNodeConfig(STORED, CTX);
    expect(
      node.getParamAddress("Light-EP1", "Hue")?.binding?.attributes
    ).toEqual([0]);
    node.rebindFromTopology(XY_ONLY_TREE);
    expect(
      node.getParamAddress("Light-EP1", "Hue")?.binding?.composite?.id
    ).toBe("xy_from_hs");
    expect(
      node.getParamAddress("Light-EP1", "Hue")?.binding?.attributes
    ).toEqual([3, 4]);
    expect(
      node.getParamAddress("Light-EP1", "Power")?.binding?.attributes
    ).toEqual([0]);
    expect(node.devices[0].params.map((p) => p.id)).toContain("Hue"); // devices untouched
  });
});

describe("[Unit Test]: derived node control over matter_local", () => {
  test("Power/Brightness/CCT go out as the mapping's write_as commands", async () => {
    const node = ESPRMNeoMatterNode.fromDerivedNodeConfig(STORED, CTX);
    await matterLocalTransport.setParam(
      { payload: { "Light-EP1": { Power: true } } },
      node
    );
    expect(adapter.invoke).toHaveBeenLastCalledWith(
      NODE_ID,
      1,
      6,
      1,
      undefined
    );
    await matterLocalTransport.setParam(
      { payload: { "Light-EP1": { Power: false } } },
      node
    );
    expect(adapter.invoke).toHaveBeenLastCalledWith(
      NODE_ID,
      1,
      6,
      0,
      undefined
    );

    await matterLocalTransport.setParam(
      { payload: { "Light-EP1": { Brightness: 50 } } },
      node
    );
    expect(adapter.invoke).toHaveBeenLastCalledWith(NODE_ID, 1, 8, 4, {
      type: "Structure",
      value: [
        { contextTag: 0, data: { type: "UnsignedInteger", value: 128 } },
        { contextTag: 1, data: { type: "UnsignedInteger", value: 0 } },
        { contextTag: 2, data: { type: "UnsignedInteger", value: 0 } },
        { contextTag: 3, data: { type: "UnsignedInteger", value: 0 } },
      ],
    });
    await matterLocalTransport.setParam(
      { payload: { "Light-EP1": { CCT: 4000 } } },
      node
    );
    expect(adapter.invoke).toHaveBeenLastCalledWith(
      NODE_ID,
      1,
      0x300,
      10,
      expect.objectContaining({
        value: expect.arrayContaining([
          { contextTag: 0, data: { type: "UnsignedInteger", value: 250 } },
        ]),
      })
    );
    // the write is reflected on the live param and the raw value cached
    expect(param(node, "CCT").value).toBe(4000);
    expect(node.matterAttributeCache["1/768/7"]).toBe(250);
    expect(adapter.write).not.toHaveBeenCalled();
  });

  test("attribute-only params write the transformed value; Name truncates", async () => {
    const node = ESPRMNeoMatterNode.fromDerivedNodeConfig(STORED, CTX);
    await matterLocalTransport.setParam(
      { payload: { "Light-EP1": { "Light Mode": 2 } } },
      node
    );
    expect(adapter.write).toHaveBeenLastCalledWith(NODE_ID, 1, 0x300, 8, 2);
    await matterLocalTransport.setParam(
      { payload: { "Light-EP1": { Name: "x".repeat(40) } } },
      node
    );
    expect(adapter.write).toHaveBeenLastCalledWith(
      NODE_ID,
      0,
      0x28,
      5,
      "x".repeat(32)
    );
  });

  test("XY-only bulb: a hue write invokes MoveToColor from hue + current saturation", async () => {
    const node = ESPRMNeoMatterNode.fromDerivedNodeConfig(
      STORED,
      CTX,
      XY_ONLY_TREE
    );
    param(node, "Saturation").value = 100;
    await matterLocalTransport.setParam(
      { payload: { "Light-EP1": { Hue: 120 } } },
      node
    );
    const [x, y] = hsToXy(120, 100);
    // CurrentX/CurrentY are read-only: the color goes out as a command
    expect(adapter.write).not.toHaveBeenCalled();
    expect(adapter.invoke).toHaveBeenLastCalledWith(NODE_ID, 1, 0x300, 7, {
      type: "Structure",
      value: [
        { contextTag: 0, data: { type: "UnsignedInteger", value: x } },
        { contextTag: 1, data: { type: "UnsignedInteger", value: y } },
        { contextTag: 2, data: { type: "UnsignedInteger", value: 0 } },
        { contextTag: 3, data: { type: "UnsignedInteger", value: 0 } },
        { contextTag: 4, data: { type: "UnsignedInteger", value: 0 } },
      ],
    });
    // the produced attribute values are cached for later composite reads
    expect(node.matterAttributeCache["1/768/3"]).toBe(x);
    expect(node.matterAttributeCache["1/768/4"]).toBe(y);
  });

  test("unknown params and adapter failures surface as errors", async () => {
    const node = ESPRMNeoMatterNode.fromDerivedNodeConfig(STORED, CTX);
    await expect(
      matterLocalTransport.setParam(
        { payload: { "Light-EP1": { Nope: 1 } } },
        node
      )
    ).rejects.toThrow(/Unknown Matter param/);
    adapter.invoke.mockResolvedValue({ success: false, error: "unreachable" });
    await expect(
      matterLocalTransport.setParam(
        { payload: { "Light-EP1": { Power: true } } },
        node
      )
    ).rejects.toThrow("unreachable");
  });

  test("getParams reads every bound attribute and translates to RainMaker values", async () => {
    const node = ESPRMNeoMatterNode.fromDerivedNodeConfig(
      STORED,
      CTX,
      XY_ONLY_TREE
    );
    const [x, y] = hsToXy(240, 100);
    const values: Record<string, unknown> = {
      "1/6/0": true,
      "1/8/0": 254,
      "1/768/7": 370,
      "1/768/8": 1,
      "1/768/3": x,
      "1/768/4": y,
      "0/40/5": "Kitchen",
    };
    adapter.read.mockImplementation(
      async (_n: string, ep: number, cl: number, at: number) => {
        const v = values[`${ep}/${cl}/${at}`];
        return v === undefined
          ? { success: false }
          : { success: true, value: v };
      }
    );
    const params = await node.refreshMatterParams();
    expect(params).toEqual({
      "Light-EP1": {
        Power: true,
        Brightness: 100,
        CCT: 2703,
        "Light Mode": 1,
        Hue: 240,
        Saturation: 100,
        Name: "Kitchen",
      },
    });
    expect(param(node, "Brightness").value).toBe(100);
    expect(adapter.read).toHaveBeenCalledTimes(7);
  });
});

describe("[Unit Test]: derived node self-verifies its bindings against the device", () => {
  /** Descriptor reads of the XY-only bulb: PartsList, ServerList, DeviceTypeList, ColorControl AttributeList. */
  function mockDescriptor() {
    adapter.read.mockImplementation(
      async (_n: string, ep: number, cl: number, at: number) => {
        if (cl === 0x1d && ep === 0 && at === 3)
          return { success: true, value: [1] };
        if (cl === 0x1d && at === 1) {
          return {
            success: true,
            value: ep === 0 ? [0x1d, 0x28] : [3, 4, 6, 8, 0x300],
          };
        }
        if (cl === 0x1d && at === 0)
          return { success: true, value: [{ "0": 0x010d, "1": 4 }] };
        if (cl === 0x300 && at === 0xfffb) {
          return {
            success: true,
            value: [3, 4, 7, 8, 0x400a, 0x400b, 0x400c, 0x4001],
          };
        }
        return { success: false };
      }
    );
  }

  test("first write walks the topology once and switches hue to the XY composite", async () => {
    mockDescriptor();
    const node = ESPRMNeoMatterNode.fromDerivedNodeConfig(STORED, CTX); // no tree
    expect(node.derivedBindingsVerified).toBe(false);
    param(node, "Saturation").value = 100;
    await matterLocalTransport.setParam(
      { payload: { "Light-EP1": { Hue: 120 } } },
      node
    );
    expect(node.derivedBindingsVerified).toBe(true);
    const [x, y] = hsToXy(120, 100);
    // MoveToColor (7), not MoveToHue (0), on an XY-only bulb
    expect(adapter.invoke).toHaveBeenLastCalledWith(
      NODE_ID,
      1,
      0x300,
      7,
      expect.objectContaining({
        value: expect.arrayContaining([
          { contextTag: 0, data: { type: "UnsignedInteger", value: x } },
          { contextTag: 1, data: { type: "UnsignedInteger", value: y } },
        ]),
      })
    );
    expect(adapter.write).not.toHaveBeenCalled();
    const reads = adapter.read.mock.calls.length;
    await matterLocalTransport.setParam(
      { payload: { "Light-EP1": { Power: true } } },
      node
    );
    expect(adapter.read.mock.calls.length).toBe(reads); // walked once
  });

  test("an unreachable device keeps the config-only bindings for a later attempt", async () => {
    adapter.read.mockResolvedValue({ success: false });
    const node = ESPRMNeoMatterNode.fromDerivedNodeConfig(STORED, CTX);
    await matterLocalTransport.setParam(
      { payload: { "Light-EP1": { Power: true } } },
      node
    );
    expect(node.derivedBindingsVerified).toBe(false);
    expect(
      node.getParamAddress("Light-EP1", "Hue")?.binding?.attributes
    ).toEqual([0]);
    expect(adapter.invoke).toHaveBeenLastCalledWith(
      NODE_ID,
      1,
      6,
      1,
      undefined
    );
  });
});

describe("[Unit Test]: derived node subscription updates", () => {
  function makeAdapter() {
    const callbacks = new Map<string, (u: MatterDeviceUpdate) => void>();
    return {
      callbacks,
      initialize: jest.fn().mockResolvedValue(undefined),
      dispose: jest.fn().mockResolvedValue(undefined),
      isDeviceReachable: jest.fn().mockResolvedValue(true),
      subscribeToDevice: jest
        .fn()
        .mockImplementation(async (id: string, _f: string, cb) => {
          callbacks.set(id, cb);
        }),
      unsubscribeFromDevice: jest.fn().mockResolvedValue(undefined),
    };
  }
  const flush = () => new Promise((r) => setTimeout(r, 0));

  test("reports translate through the mapping and land under the RainMaker ids", async () => {
    const sub = makeAdapter();
    const channel = new MatterSubscriptionChannel(sub as never);
    const node = ESPRMNeoMatterNode.fromDerivedNodeConfig(
      STORED,
      CTX,
      XY_ONLY_TREE
    );
    const received: unknown[] = [];
    await channel.subscribe((u) => received.push(u), node as never);
    await flush();
    const fire = sub.callbacks.get(NODE_ID)!;

    fire({ endpointId: 1, clusterId: 8, attributeId: 0, value: 127 });
    expect(received.at(-1)).toMatchObject({
      nodeId: NODE_ID,
      source: "matter",
      payload: { "Light-EP1": { Brightness: 50 } },
    });
    expect(param(node, "Brightness").value).toBe(50);

    fire({ endpointId: 1, clusterId: 6, attributeId: 0, value: false });
    expect(received.at(-1)).toMatchObject({
      payload: { "Light-EP1": { Power: false } },
    });

    // XY arrives as two reports; hue/saturation resolve once both are known
    const [x, y] = hsToXy(120, 100);
    const before = received.length;
    fire({ endpointId: 1, clusterId: 0x300, attributeId: 3, value: x });
    fire({ endpointId: 1, clusterId: 0x300, attributeId: 4, value: y });
    expect(received.length).toBe(before + 2);
    expect(received.at(-1)).toMatchObject({
      payload: { "Light-EP1": { Hue: 120, Saturation: 100 } },
    });

    // an attribute no param is bound to is dropped, not mis-keyed
    fire({ endpointId: 1, clusterId: 0x300, attributeId: 0x4001, value: 2 });
    expect(received.length).toBe(before + 2);
  });
});

describe("[Unit Test]: commandInvokePayload", () => {
  test("maps mapping arg types onto native data-value types", () => {
    expect(
      commandInvokePayload({
        endpointId: 1,
        cluster: 1,
        command: 1,
        name: "X",
        args: [
          { field: 0, name: "a", type: "u8", value: 1 },
          { field: 1, name: "b", type: "i16", value: -2 },
          { field: 2, name: "c", type: "bool", value: true },
          { field: 3, name: "d", type: "string", value: "s" },
        ],
      })
    ).toEqual({
      type: "Structure",
      value: [
        { contextTag: 0, data: { type: "UnsignedInteger", value: 1 } },
        { contextTag: 1, data: { type: "SignedInteger", value: -2 } },
        { contextTag: 2, data: { type: "Boolean", value: true } },
        { contextTag: 3, data: { type: "UTF8String", value: "s" } },
      ],
    });
    expect(
      commandInvokePayload({
        endpointId: 1,
        cluster: 6,
        command: 1,
        name: "On",
        args: [],
      })
    ).toBeUndefined();
  });
});

describe("[Unit Test]: derived node acts as the node's reporter", () => {
  const reporter = jest.fn().mockResolvedValue(undefined);
  beforeEach(() => {
    reporter.mockClear();
    ESPRMNeoMatterBase.shadowReporter = reporter;
  });
  afterEach(() => {
    ESPRMNeoMatterBase.shadowReporter = undefined;
  });

  test("a successful local write is reported to the shadow as the RainMaker value", async () => {
    const node = ESPRMNeoMatterNode.fromDerivedNodeConfig(
      STORED,
      CTX,
      XY_ONLY_TREE
    );
    await matterLocalTransport.setParam(
      { payload: { "Light-EP1": { Brightness: 50 } } },
      node
    );
    expect(reporter).toHaveBeenCalledWith(NODE_ID, "params-q76kqx", {
      "Light-EP1": { Brightness: 50 },
    });
    await matterLocalTransport.setParam(
      { payload: { "Light-EP1": { Name: "Kitchen" } } },
      node
    );
    expect(reporter).toHaveBeenLastCalledWith(NODE_ID, "params-q76kqx", {
      "Light-EP1": { Name: "Kitchen" },
    });
  });

  test("a rejected write is not reported", async () => {
    adapter.invoke.mockResolvedValue({ success: false, error: "unreachable" });
    const node = ESPRMNeoMatterNode.fromDerivedNodeConfig(
      STORED,
      CTX,
      XY_ONLY_TREE
    );
    await expect(
      matterLocalTransport.setParam(
        { payload: { "Light-EP1": { Power: true } } },
        node
      )
    ).rejects.toThrow("unreachable");
    expect(reporter).not.toHaveBeenCalled();
  });

  test("a local read reports the full translated state", async () => {
    const node = ESPRMNeoMatterNode.fromDerivedNodeConfig(
      STORED,
      CTX,
      XY_ONLY_TREE
    );
    adapter.read.mockImplementation(
      async (_n: string, ep: number, cl: number, at: number) =>
        ep === 1 && cl === 6 && at === 0
          ? { success: true, value: true }
          : { success: false }
    );
    await node.refreshMatterParams();
    expect(reporter).toHaveBeenCalledWith(NODE_ID, "params-q76kqx", {
      "Light-EP1": { Power: true },
    });
  });

  test("a Matter report is relayed, and the derived node also listens on the shadow channel", async () => {
    const { ESPRMNeoBase } = jest.requireActual(
      "@espressif/rainmaker-neo-base-sdk"
    );
    const shadowChannel = {
      channelId: "mqtt",
      supportsNode: () => true,
      initialize: jest.fn().mockResolvedValue(undefined),
      subscribe: jest.fn().mockResolvedValue(undefined),
      unsubscribe: jest.fn().mockResolvedValue(undefined),
      dispose: jest.fn().mockResolvedValue(undefined),
    };
    // The manager needs an initialized SDK; stand in for its channel lookup.
    const managerSpy = jest
      .spyOn(ESPRMNeoBase, "subscriptionManager", "get")
      .mockReturnValue({
        getAvailableChannelsForNode: () => [shadowChannel],
      } as never);
    try {
      const sub = {
        callbacks: new Map<string, (u: MatterDeviceUpdate) => void>(),
        initialize: jest.fn().mockResolvedValue(undefined),
        dispose: jest.fn().mockResolvedValue(undefined),
        isDeviceReachable: jest.fn().mockResolvedValue(true),
        subscribeToDevice: jest
          .fn()
          .mockImplementation(async (id: string, _f: string, cb) => {
            sub.callbacks.set(id, cb);
          }),
        unsubscribeFromDevice: jest.fn().mockResolvedValue(undefined),
      };
      const channel = new MatterSubscriptionChannel(sub as never);
      const node = ESPRMNeoMatterNode.fromDerivedNodeConfig(
        STORED,
        CTX,
        XY_ONLY_TREE
      );
      const cb = () => {};
      await channel.subscribe(cb, node as never);
      await new Promise((r) => setTimeout(r, 0));
      // mirrored onto the shadow channel with the same callback
      expect(shadowChannel.subscribe).toHaveBeenCalledWith(cb, node);
      sub.callbacks.get(NODE_ID)!({
        endpointId: 1,
        clusterId: 8,
        attributeId: 0,
        value: 127,
      });
      expect(reporter).toHaveBeenCalledWith(NODE_ID, "params-q76kqx", {
        "Light-EP1": { Brightness: 50 },
      });
      await channel.unsubscribe(node.nodeId, cb);
      expect(shadowChannel.unsubscribe).toHaveBeenCalledWith(node.nodeId, cb);
    } finally {
      managerSpy.mockRestore();
    }
  });
});
