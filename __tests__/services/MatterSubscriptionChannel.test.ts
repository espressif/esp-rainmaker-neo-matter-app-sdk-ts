/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  ESPRMNGMatterSubscriptionAdapter,
  MatterDeviceUpdate,
  FabricIdResolver,
} from "../../src/types/subscription";
import { MatterClusterId, MatterAttributeId } from "../../src/utils/constants";
import {
  MatterSubscriptionChannel,
  transformMatterToRMNG,
} from "../../src/services/ESPRMNGMatterSubscriptionChannel/MatterSubscriptionChannel";

function createMockAdapter(): jest.Mocked<ESPRMNGMatterSubscriptionAdapter> {
  return {
    subscribeToDevice: jest.fn().mockResolvedValue(undefined),
    unsubscribeFromDevice: jest.fn().mockResolvedValue(undefined),
    isDeviceReachable: jest.fn().mockResolvedValue(true),
    initialize: jest.fn().mockResolvedValue(undefined),
    dispose: jest.fn().mockResolvedValue(undefined),
  };
}

describe("[Unit Test]: transformMatterToRMNG", () => {
  test("transforms ON_OFF cluster update to Power param", () => {
    const update: MatterDeviceUpdate = {
      endpointId: 1,
      clusterId: MatterClusterId.ON_OFF,
      attributeId: MatterAttributeId.ON_OFF,
      value: true,
    };
    expect(transformMatterToRMNG(update)).toEqual({ Light: { Power: true } });
  });

  test("transforms ON_OFF value 1 to Power true", () => {
    const update: MatterDeviceUpdate = {
      endpointId: 1,
      clusterId: MatterClusterId.ON_OFF,
      attributeId: MatterAttributeId.ON_OFF,
      value: 1,
    };
    expect(transformMatterToRMNG(update)).toEqual({ Light: { Power: true } });
  });

  test("transforms LEVEL_CONTROL to Brightness param", () => {
    const update: MatterDeviceUpdate = {
      endpointId: 1,
      clusterId: MatterClusterId.LEVEL_CONTROL,
      attributeId: MatterAttributeId.CURRENT_LEVEL,
      value: 127,
    };
    expect(transformMatterToRMNG(update)).toEqual({ Light: { Brightness: 127 } });
  });

  test("transforms COLOR_CONTROL hue attribute to Hue param", () => {
    const update: MatterDeviceUpdate = {
      endpointId: 1,
      clusterId: MatterClusterId.COLOR_CONTROL,
      attributeId: MatterAttributeId.CURRENT_HUE,
      value: 180,
    };
    expect(transformMatterToRMNG(update)).toEqual({ Light: { Hue: 180 } });
  });

  test("transforms COLOR_CONTROL saturation attribute to Saturation param", () => {
    const update: MatterDeviceUpdate = {
      endpointId: 1,
      clusterId: MatterClusterId.COLOR_CONTROL,
      attributeId: MatterAttributeId.CURRENT_SATURATION,
      value: 200,
    };
    expect(transformMatterToRMNG(update)).toEqual({ Light: { Saturation: 200 } });
  });

  test("transforms TEMPERATURE_MEASUREMENT to Temperature (divided by 100)", () => {
    const update: MatterDeviceUpdate = {
      endpointId: 1,
      clusterId: MatterClusterId.TEMPERATURE_MEASUREMENT,
      attributeId: MatterAttributeId.MEASURED_VALUE,
      value: 2350,
    };
    expect(transformMatterToRMNG(update)).toEqual({ Light: { Temperature: 23.5 } });
  });

  test("returns empty object for unknown cluster/attribute", () => {
    const update: MatterDeviceUpdate = {
      endpointId: 1,
      clusterId: 999,
      attributeId: 999,
      value: 42,
    };
    expect(transformMatterToRMNG(update)).toEqual({});
  });
});

describe("[Unit Test]: MatterSubscriptionChannel - supportsNode", () => {
  let adapter: jest.Mocked<ESPRMNGMatterSubscriptionAdapter>;
  let fabricIdResolver: jest.MockedFunction<FabricIdResolver>;

  beforeEach(() => {
    adapter = createMockAdapter();
    fabricIdResolver = jest.fn().mockResolvedValue("fabric-1");
  });

  test("returns true for pure_matter type", () => {
    const channel = new MatterSubscriptionChannel(adapter, fabricIdResolver);
    expect(channel.supportsNode({ type: "pure_matter" })).toBe(true);
  });

  test("returns true for rmng_matter type", () => {
    const channel = new MatterSubscriptionChannel(adapter, fabricIdResolver);
    expect(channel.supportsNode({ type: "rmng_matter" })).toBe(true);
  });

  test("returns true for node with matter_node_id in metadata", () => {
    const channel = new MatterSubscriptionChannel(adapter, fabricIdResolver);
    expect(channel.supportsNode({ metadata: { matter_node_id: "abc123" } })).toBe(true);
  });

  test("returns true for node with matterNodeId in metadata", () => {
    const channel = new MatterSubscriptionChannel(adapter, fabricIdResolver);
    expect(channel.supportsNode({ metadata: { matterNodeId: "xyz789" } })).toBe(true);
  });

  test("returns false for regular node without matter metadata", () => {
    const channel = new MatterSubscriptionChannel(adapter, fabricIdResolver);
    expect(channel.supportsNode({ type: "esp32", metadata: {} })).toBe(false);
  });
});

describe("[Unit Test]: MatterSubscriptionChannel - initialize", () => {
  let adapter: jest.Mocked<ESPRMNGMatterSubscriptionAdapter>;
  let fabricIdResolver: jest.MockedFunction<FabricIdResolver>;

  beforeEach(() => {
    adapter = createMockAdapter();
    fabricIdResolver = jest.fn().mockResolvedValue("fabric-1");
  });

  test("calls adapter.initialize", async () => {
    const channel = new MatterSubscriptionChannel(adapter, fabricIdResolver);
    await channel.initialize();
    expect(adapter.initialize).toHaveBeenCalledTimes(1);
  });

  test("only initializes once", async () => {
    const channel = new MatterSubscriptionChannel(adapter, fabricIdResolver);
    await channel.initialize();
    await channel.initialize();
    await channel.initialize();
    expect(adapter.initialize).toHaveBeenCalledTimes(1);
  });
});

describe("[Unit Test]: MatterSubscriptionChannel - subscribe", () => {
  let adapter: jest.Mocked<ESPRMNGMatterSubscriptionAdapter>;
  let fabricIdResolver: jest.MockedFunction<FabricIdResolver>;

  beforeEach(() => {
    adapter = createMockAdapter();
    fabricIdResolver = jest.fn().mockResolvedValue("fabric-1");
  });

  test("calls fabricIdResolver and adapter.subscribeToDevice", async () => {
    const channel = new MatterSubscriptionChannel(adapter, fabricIdResolver);
    await channel.initialize();
    const callback = jest.fn();

    await channel.subscribe(callback, "node-1");

    expect(fabricIdResolver).toHaveBeenCalledWith("node-1");
    expect(adapter.subscribeToDevice).toHaveBeenCalledWith(
      "node-1",
      "fabric-1",
      expect.any(Function)
    );
  });

  test("throws if fabricIdResolver returns falsy", async () => {
    fabricIdResolver.mockResolvedValue("");
    const channel = new MatterSubscriptionChannel(adapter, fabricIdResolver);
    await channel.initialize();
    const callback = jest.fn();

    await expect(channel.subscribe(callback, "node-1")).rejects.toThrow(
      "Could not resolve fabric ID for node node-1"
    );
    expect(adapter.subscribeToDevice).not.toHaveBeenCalled();
  });

  test("throws if fabricIdResolver returns undefined", async () => {
    fabricIdResolver.mockResolvedValue(undefined as unknown as string);
    const channel = new MatterSubscriptionChannel(adapter, fabricIdResolver);
    await channel.initialize();
    const callback = jest.fn();

    await expect(channel.subscribe(callback, "node-1")).rejects.toThrow(
      "Could not resolve fabric ID for node node-1"
    );
  });

  test("setFabricIdResolver allows late binding", async () => {
    const channel = new MatterSubscriptionChannel(adapter);
    const lateResolver = jest.fn().mockResolvedValue("fabric-late");
    channel.setFabricIdResolver(lateResolver);
    await channel.initialize();
    const callback = jest.fn();

    await channel.subscribe(callback, "node-2");

    expect(lateResolver).toHaveBeenCalledWith("node-2");
    expect(adapter.subscribeToDevice).toHaveBeenCalledWith(
      "node-2",
      "fabric-late",
      expect.any(Function)
    );
  });

  test("throws when resolver is missing and setFabricIdResolver was not called", async () => {
    const channel = new MatterSubscriptionChannel(adapter);
    await channel.initialize();
    const callback = jest.fn();

    await expect(channel.subscribe(callback, "node-1")).rejects.toThrow(
      "Fabric ID resolver not configured"
    );
  });
});

describe("[Unit Test]: MatterSubscriptionChannel - unsubscribe", () => {
  let adapter: jest.Mocked<ESPRMNGMatterSubscriptionAdapter>;
  let fabricIdResolver: jest.MockedFunction<FabricIdResolver>;

  beforeEach(() => {
    adapter = createMockAdapter();
    fabricIdResolver = jest.fn().mockResolvedValue("fabric-1");
  });

  test("unsubscribes specific node", async () => {
    const channel = new MatterSubscriptionChannel(adapter, fabricIdResolver);
    await channel.initialize();
    await channel.subscribe(jest.fn(), "node-1");
    await channel.subscribe(jest.fn(), "node-2");

    await channel.unsubscribe("node-1");

    expect(adapter.unsubscribeFromDevice).toHaveBeenCalledWith("node-1", "fabric-1");
    expect(adapter.unsubscribeFromDevice).toHaveBeenCalledTimes(1);
  });

  test("unsubscribes all nodes when called without nodeId", async () => {
    const channel = new MatterSubscriptionChannel(adapter, fabricIdResolver);
    await channel.initialize();
    await channel.subscribe(jest.fn(), "node-1");
    await channel.subscribe(jest.fn(), "node-2");

    await channel.unsubscribe();

    expect(adapter.unsubscribeFromDevice).toHaveBeenCalledWith("node-1", "fabric-1");
    expect(adapter.unsubscribeFromDevice).toHaveBeenCalledWith("node-2", "fabric-1");
    expect(adapter.unsubscribeFromDevice).toHaveBeenCalledTimes(2);
  });
});

describe("[Unit Test]: MatterSubscriptionChannel - dispose", () => {
  let adapter: jest.Mocked<ESPRMNGMatterSubscriptionAdapter>;
  let fabricIdResolver: jest.MockedFunction<FabricIdResolver>;

  beforeEach(() => {
    adapter = createMockAdapter();
    fabricIdResolver = jest.fn().mockResolvedValue("fabric-1");
  });

  test("calls unsubscribe and adapter.dispose", async () => {
    const channel = new MatterSubscriptionChannel(adapter, fabricIdResolver);
    await channel.initialize();
    await channel.subscribe(jest.fn(), "node-1");

    await channel.dispose();

    expect(adapter.unsubscribeFromDevice).toHaveBeenCalledWith("node-1", "fabric-1");
    expect(adapter.dispose).toHaveBeenCalledTimes(1);
  });
});
