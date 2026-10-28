/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoUser } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric } from "../../src/ESPRMNeoFabric";
import "../../src/methods/ESPRMNeoUser/GetFabricById";

jest.mock("@espressif/rainmaker-neo-base-sdk", () => {
  const actual = jest.requireActual("@espressif/rainmaker-neo-base-sdk");
  return {
    ...actual,
    ESPRMNeoUser: class MockESPRMNeoUser {},
  };
});

describe("[Unit Test]: ESPRMNeoUser - getFabricById()", () => {
  test("should throw when groupId is empty", async () => {
    const user = new (ESPRMNeoUser as any)();
    await expect((user as any).getFabricById("")).rejects.toThrow(
      "groupId is required for getFabricById"
    );
  });

  test("should return fabric when group with matching id exists", async () => {
    const user = new (ESPRMNeoUser as any)();
    const fabric = new ESPRMNeoFabric({
      groupId: "g1",
      groupName: "Fabric 1",
      nodeIds: [],
      subgroups: [],
    });

    (user as any).getGroups = jest.fn().mockResolvedValue([fabric]);

    const result = await (user as any).getFabricById("g1");

    expect((user as any).getGroups).toHaveBeenCalled();
    expect(result).toBeInstanceOf(ESPRMNeoFabric);
    expect(result.groupId).toBe("g1");
  });

  test("should return lightweight fabric when no matching group exists", async () => {
    const user = new (ESPRMNeoUser as any)();
    (user as any).getGroups = jest.fn().mockResolvedValue([]);

    const result = await (user as any).getFabricById("missing-id");
    expect(result).toBeInstanceOf(ESPRMNeoFabric);
    expect(result.groupId).toBe("missing-id");
    expect(result.groupName).toBe("");
  });
});
