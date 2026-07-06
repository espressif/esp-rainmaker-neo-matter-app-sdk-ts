/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import "../../src";
import { ESPRMNGMatterBase } from "../../src/ESPRMNGMatterBase";
import { ESPRMNGMatterDeviceParam } from "../../src/ESPRMNGMatterDeviceParam";
import { ESPRMNGMatterNode } from "../../src/ESPRMNGMatterNode";

describe("[Unit Test]: ESPRMNGMatterDeviceParam", () => {
  const mockAdapter = {
    read: jest.fn().mockResolvedValue({ success: true, value: 1 }),
    write: jest.fn().mockResolvedValue({ success: true }),
    invoke: jest.fn().mockResolvedValue({ success: true }),
  };

  let originalControlAdapter: typeof ESPRMNGMatterBase.ESPRMNGMatterControlAdapter;

  beforeEach(() => {
    originalControlAdapter = ESPRMNGMatterBase.ESPRMNGMatterControlAdapter;
    ESPRMNGMatterBase.ESPRMNGMatterControlAdapter =
      mockAdapter as unknown as typeof ESPRMNGMatterBase.ESPRMNGMatterControlAdapter;
    jest.clearAllMocks();
  });

  afterEach(() => {
    ESPRMNGMatterBase.ESPRMNGMatterControlAdapter = originalControlAdapter;
  });

  function createParam() {
    const node = {
      nodeId: "node-1",
      matterNodeId: "abc123",
      params: { "0x1": {} },
    } as unknown as ESPRMNGMatterNode;
    const nodeRef = new WeakRef(node);
    return new ESPRMNGMatterDeviceParam(
      {
        id: "Power",
        type: "server:0x6",
        properties: ["read", "write"],
        dataType: "bool",
        deviceId: "0x1",
        clusterId: 6,
        endpointId: 1,
        matterAttributeId: 0,
      },
      nodeRef
    );
  }

  test("getValue reads attribute via control adapter", async () => {
    const param = createParam();
    await param.getValue();
    expect(mockAdapter.read).toHaveBeenCalledWith("abc123", 1, 6, 0);
    expect(param.value).toBe(1);
  });

  test("setValue writes attribute via control adapter", async () => {
    const param = createParam();
    const response = await param.setValue(true);
    expect(mockAdapter.write).toHaveBeenCalledWith("abc123", 1, 6, 0, true);
    expect(response.message).toBeDefined();
    expect(param.value).toBe(true);
  });
});
