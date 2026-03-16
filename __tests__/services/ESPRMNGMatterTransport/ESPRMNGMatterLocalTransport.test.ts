/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGMatterBase } from "../../../src/ESPRMNGMatterBase";
import { ESPRMNGMatterLocalTransport } from "../../../src/services/ESPRMNGMatterTransport/ESPRMNGMatterLocalTransport";

describe("[Unit Test]: ESPRMNGMatterLocalTransport", () => {
  const matterNodeId = "0102030405060708";

  afterEach(() => {
    ESPRMNGMatterBase.ESPRMNGMatterControlAdapter = undefined;
  });

  test("setDeviceParam returns failure when control adapter is not configured", async () => {
    const transport = new ESPRMNGMatterLocalTransport(matterNodeId, 1);

    const result = await transport.setDeviceParam({
      Light: { Power: true },
    });

    expect(result.status).toBe("failure");
    expect(result.description).toContain("Matter control adapter not configured");
  });

  test("setDeviceParam maps Power and Brightness to adapter calls", async () => {
    const turnOn = jest.fn().mockResolvedValue({ success: true });
    const setLevel = jest.fn().mockResolvedValue({ success: true });

    ESPRMNGMatterBase.ESPRMNGMatterControlAdapter = {
      turnOn,
      turnOff: jest.fn(),
      toggle: jest.fn(),
      getOnOffState: jest.fn(),
      setLevel,
      getLevel: jest.fn(),
      setHueSaturation: jest.fn(),
      setColorTemperature: jest.fn(),
      getColorState: jest.fn(),
      readAttribute: jest.fn(),
      writeAttribute: jest.fn(),
      invokeCommand: jest.fn(),
      isConnected: jest.fn(),
      connect: jest.fn(),
      subscribeToLightAttributes: jest.fn(),
      unsubscribeFromDevice: jest.fn(),
      onAttributeUpdate: jest.fn(),
    };

    const transport = new ESPRMNGMatterLocalTransport(matterNodeId, 1);

    const result = await transport.setDeviceParam({
      Light: { Power: true, Brightness: 50 },
    });

    expect(turnOn).toHaveBeenCalledWith(matterNodeId, 1);
    expect(setLevel).toHaveBeenCalled();
    expect(result.status).toBe("success");
  });

  test("getDeviceParams reads Power and Brightness when adapter supports them", async () => {
    ESPRMNGMatterBase.ESPRMNGMatterControlAdapter = {
      turnOn: jest.fn(),
      turnOff: jest.fn(),
      toggle: jest.fn(),
      getOnOffState: jest
        .fn()
        .mockResolvedValue({ success: true, value: true }),
      setLevel: jest.fn(),
      getLevel: jest.fn().mockResolvedValue({ success: true, value: 127 }),
      setHueSaturation: jest.fn(),
      setColorTemperature: jest.fn(),
      getColorState: jest.fn(),
      readAttribute: jest.fn(),
      writeAttribute: jest.fn(),
      invokeCommand: jest.fn(),
      isConnected: jest.fn(),
      connect: jest.fn(),
      subscribeToLightAttributes: jest.fn(),
      unsubscribeFromDevice: jest.fn(),
      onAttributeUpdate: jest.fn(),
    };

    const transport = new ESPRMNGMatterLocalTransport(matterNodeId, 1);

    const params = await transport.getDeviceParams({});

    expect(params.Power).toBe(true);
    expect(typeof params.Brightness).toBe("number");
  });
});

