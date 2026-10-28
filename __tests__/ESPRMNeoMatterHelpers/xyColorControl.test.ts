/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoMatterBase } from "../../src/ESPRMNeoMatterBase";
import { ESPRMNeoMatterNode } from "../../src/ESPRMNeoMatterNode";
import { MatterSubscriptionChannel } from "../../src/services/ESPRMNeoMatterSubscriptionChannel/MatterSubscriptionChannel";
import { matterLocalTransport } from "../../src/services/ESPRMNeoMatterTransport/MatterLocalTransport";
import { clearXyColorStateMemory } from "../../src/services/ESPRMNeoMatterHelpers/XyColorControl";
import { clearMatterNodeRegistry } from "../../src/services/ESPRMNeoMatterHelpers/MatterNodeRegistry";
import {
  hueSaturationToMatterXy,
  matterXyToHueSaturation,
  MATTER_XY_SCALE,
} from "../../src/utils/colorXy";
import {
  clearClusterConfig,
  setClusterConfig,
} from "../../src/config/clusterRegistry";
import type { ClusterConfigMap } from "../../src/config/cluster.types";
import type { MatterDeviceUpdate } from "../../src/types/subscription";
import type { ESPNodeUpdateData } from "@espressif/rainmaker-neo-base-sdk";

const NOOP_RESOLVER = {
  decodeOptions: () => [],
  decodeValue: (raw: unknown) => String(raw),
  encodeValue: () => null,
};

const REGISTRY: ClusterConfigMap = {
  "0x300": {
    clusterId: 768,
    name: "ColorControl",
    params: [
      {
        name: "Hue",
        type: "esp.param.hue",
        valueAttribute: 0,
        optionsAttribute: -1,
        uiType: "esp.ui.hue-slider",
        dataType: "int",
        matterCommandId: 0,
        xyColorComponent: "hue",
        resolver: NOOP_RESOLVER,
      },
      {
        name: "Saturation",
        type: "esp.param.saturation",
        valueAttribute: 1,
        optionsAttribute: -1,
        uiType: "esp.ui.slider",
        dataType: "int",
        matterCommandId: 3,
        xyColorComponent: "saturation",
        resolver: NOOP_RESOLVER,
      },
    ],
  },
};

/** Red primary on the Matter wire (sRGB red ≈ CIE xy 0.640/0.330). */
const RED = hueSaturationToMatterXy(0, 100);

/** XY-only light: ColorControl advertises the pair, neither HS attribute. */
function buildXyNode(): ESPRMNeoMatterNode {
  return ESPRMNeoMatterNode.fromNodeConfig(
    {
      data_model: "matter",
      endpoints: {
        "0x1": {
          dt: "0x010d",
          c: { s: { "0x300": { a: ["0x3", "0x4", "0x7"] } } },
        },
      },
    },
    { nodeId: "A1B2C3D4E5F60718", groupId: "grp-1", fabricId: "fab-1" }
  );
}

function param(node: ESPRMNeoMatterNode, id: string) {
  return node.devices[0].params.find((p) => p.id === id);
}

/** Unpacks (x, y) wire coords from a captured MoveToColor invoke payload. */
function invokedXy(payload: Record<string, unknown>): { x: number; y: number } {
  const fields = payload.value as Array<{ data: { value: number } }>;
  return { x: fields[0].data.value, y: fields[1].data.value };
}

describe("[Unit Test]: XY-compound color backing", () => {
  const adapter = {
    read: jest.fn(),
    write: jest.fn(),
    invoke: jest.fn(),
    subscribe: jest.fn(),
  };

  beforeEach(() => {
    setClusterConfig(REGISTRY);
    clearXyColorStateMemory();
    adapter.read.mockReset().mockResolvedValue({ success: true, value: 0 });
    adapter.write.mockReset().mockResolvedValue({ success: true });
    adapter.invoke.mockReset().mockResolvedValue({ success: true });
    ESPRMNeoMatterBase.ESPRMNeoMatterControlAdapter = adapter as never;
  });

  afterEach(() => {
    clearClusterConfig();
    clearXyColorStateMemory();
    ESPRMNeoMatterBase.ESPRMNeoMatterControlAdapter = undefined;
  });

  describe("colorXy math", () => {
    test("hits the sRGB primaries' reference chromaticities", () => {
      const cases: Array<[number, number, number, number]> = [
        [0, 100, 0.64, 0.33], // red
        [120, 100, 0.3, 0.6], // green
        [240, 100, 0.15, 0.06], // blue
        [0, 0, 0.3127, 0.329], // white → D65
      ];
      for (const [hue, sat, cieX, cieY] of cases) {
        const { x, y } = hueSaturationToMatterXy(hue, sat);
        expect(Math.abs(x / MATTER_XY_SCALE - cieX)).toBeLessThan(0.002);
        expect(Math.abs(y / MATTER_XY_SCALE - cieY)).toBeLessThan(0.002);
      }
    });

    test("round-trips hue/saturation through the wire coords", () => {
      for (const hue of [0, 60, 120, 180, 240, 300]) {
        for (const sat of [100, 50]) {
          const { x, y } = hueSaturationToMatterXy(hue, sat);
          const back = matterXyToHueSaturation(x, y);
          expect(Math.abs(back.hue - hue)).toBeLessThanOrEqual(1);
          expect(Math.abs(back.saturation - sat)).toBeLessThanOrEqual(1);
        }
      }
      expect(matterXyToHueSaturation(0, 0)).toEqual({ hue: 0, saturation: 0 });
    });
  });

  describe("subscription pairing", () => {
    test("pairs CurrentX/CurrentY reports into one hue+saturation update", async () => {
      const callbacks = new Map<string, (u: MatterDeviceUpdate) => void>();
      const subAdapter = {
        initialize: jest.fn().mockResolvedValue(undefined),
        dispose: jest.fn().mockResolvedValue(undefined),
        isDeviceReachable: jest.fn().mockResolvedValue(true),
        subscribeToDevice: jest
          .fn()
          .mockImplementation(async (matterNodeId: string, _fabric, cb) => {
            callbacks.set(matterNodeId, cb);
          }),
        unsubscribeFromDevice: jest.fn().mockResolvedValue(undefined),
      };
      const channel = new MatterSubscriptionChannel(subAdapter);
      const node = buildXyNode();
      const received: ESPNodeUpdateData[] = [];
      await channel.subscribe((u) => received.push(u), node);
      await new Promise((resolve) => setTimeout(resolve, 0));

      const report = callbacks.get("A1B2C3D4E5F60718")!;
      // First coordinate alone: pair incomplete, nothing emitted.
      report({ endpointId: 1, clusterId: 768, attributeId: 3, value: RED.x });
      expect(received).toHaveLength(0);
      // Sibling arrives: both components resolve in one payload.
      report({ endpointId: 1, clusterId: 768, attributeId: 4, value: RED.y });
      expect(received).toHaveLength(1);
      expect(received[0].payload).toEqual({
        "0x1": { Hue: "0", Saturation: "100" },
      });
      expect(param(node, "Hue")?.value).toBe("0");
      expect(param(node, "Saturation")?.value).toBe("100");
    });
  });

  describe("matter_local transport", () => {
    test("getParams reads the pair once per endpoint and decodes both params", async () => {
      adapter.read.mockImplementation(
        async (_n: string, _e: number, _c: number, attributeId: number) => ({
          success: true,
          value: attributeId === 3 ? RED.x : RED.y,
        })
      );
      const node = buildXyNode();
      const params = await matterLocalTransport.getParams(
        { node_id: node.nodeId },
        node
      );
      expect(params["0x1"]).toMatchObject({ Hue: "0", Saturation: "100" });
      // CurrentX + CurrentY, nothing per-param (CCT is not in this registry).
      expect(adapter.read).toHaveBeenCalledTimes(2);
      expect(param(node, "Hue")?.value).toBe("0");
    });

    test("hue write invokes MoveToColor with the cached saturation", async () => {
      adapter.read.mockImplementation(
        async (_n: string, _e: number, _c: number, attributeId: number) => ({
          success: true,
          value: attributeId === 3 ? RED.x : RED.y,
        })
      );
      const node = buildXyNode();
      await matterLocalTransport.getParams({ node_id: node.nodeId }, node);

      await matterLocalTransport.setParam(
        { node_id: node.nodeId, payload: { "0x1": { Hue: 120 } } },
        node
      );
      expect(adapter.invoke).toHaveBeenCalledTimes(1);
      const [nodeId, endpointId, clusterId, commandId, payload] =
        adapter.invoke.mock.calls[0];
      expect([nodeId, endpointId, clusterId, commandId]).toEqual([
        "A1B2C3D4E5F60718",
        1,
        768,
        7,
      ]);
      // Hue 120 at the cached 100% saturation is the green primary.
      const { x, y } = invokedXy(payload);
      expect(Math.abs(x / MATTER_XY_SCALE - 0.3)).toBeLessThan(0.005);
      expect(Math.abs(y / MATTER_XY_SCALE - 0.6)).toBeLessThan(0.005);
      // Both components reflected without waiting for the device report.
      expect(param(node, "Hue")?.value).toBe(120);
      expect(param(node, "Saturation")?.value).toBe("100");
    });

    test("write with no known state falls back to the default saturation", async () => {
      const node = buildXyNode();
      await matterLocalTransport.setParam(
        { node_id: node.nodeId, payload: { "0x1": { Hue: 240 } } },
        node
      );
      // Hue 240 at the default 100% saturation is the blue primary.
      const { x, y } = invokedXy(adapter.invoke.mock.calls[0][4]);
      expect(Math.abs(x / MATTER_XY_SCALE - 0.15)).toBeLessThan(0.005);
      expect(Math.abs(y / MATTER_XY_SCALE - 0.06)).toBeLessThan(0.005);
    });

    test("failed MoveToColor rejects and leaves params untouched", async () => {
      adapter.invoke.mockResolvedValue({ success: false, error: "timeout" });
      const node = buildXyNode();
      await expect(
        matterLocalTransport.setParam(
          { node_id: node.nodeId, payload: { "0x1": { Saturation: 40 } } },
          node
        )
      ).rejects.toThrow("timeout");
      expect(param(node, "Saturation")?.value).toBeUndefined();
    });

    test("clearMatterNodeRegistry drops the cached pair", async () => {
      // Prime the cache at 50% saturation…
      const primed = hueSaturationToMatterXy(0, 50);
      adapter.read.mockImplementation(
        async (_n: string, _e: number, _c: number, attributeId: number) => ({
          success: true,
          value: attributeId === 3 ? primed.x : primed.y,
        })
      );
      await matterLocalTransport.getParams(
        { node_id: "A1B2C3D4E5F60718" },
        buildXyNode()
      );
      clearMatterNodeRegistry();
      // …then a hue write on a fresh node uses the default, not the stale 50%.
      const node = buildXyNode();
      await matterLocalTransport.setParam(
        { node_id: node.nodeId, payload: { "0x1": { Hue: 0 } } },
        node
      );
      const { x, y } = invokedXy(adapter.invoke.mock.calls[0][4]);
      expect(Math.abs(x / MATTER_XY_SCALE - 0.64)).toBeLessThan(0.005);
      expect(Math.abs(y / MATTER_XY_SCALE - 0.33)).toBeLessThan(0.005);
    });
  });
});
