/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoUser, ESPRMNeoGroup } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric } from "../../src/ESPRMNeoFabric";
import "../../src/methods/ESPRMNeoUser/GetFabricByName";

jest.mock("@espressif/rainmaker-neo-base-sdk", () => {
  const actual = jest.requireActual("@espressif/rainmaker-neo-base-sdk");
  return {
    ...actual,
    ESPRMNeoUser: class MockESPRMNeoUser {},
  };
});

describe("[Unit Test]: ESPRMNeoUser - getFabricByName()", () => {
  test("should throw when name is empty", async () => {
    const user = new (ESPRMNeoUser as any)();
    await expect((user as any).getFabricByName("")).rejects.toThrow(
      "name is required for getFabricByName"
    );
  });

  test("should return fabric when group with matching name exists", async () => {
    const user = new (ESPRMNeoUser as any)();
    const fabric = new ESPRMNeoFabric({
      groupId: "g1",
      groupName: "Fabric 1",
      nodeIds: [],
      subgroups: [],
    });

    (user as any).getGroups = jest.fn().mockResolvedValue([fabric]);

    const result = await (user as any).getFabricByName("Fabric 1");

    expect((user as any).getGroups).toHaveBeenCalled();
    expect(result).toBeInstanceOf(ESPRMNeoFabric);
    expect(result.groupName).toBe("Fabric 1");
  });

  test("should return undefined when no matching fabric exists", async () => {
    const user = new (ESPRMNeoUser as any)();
    (user as any).getGroups = jest.fn().mockResolvedValue([]);

    const result = await (user as any).getFabricByName("missing-name");
    expect(result).toBeUndefined();
  });

  test("should coerce a plain matching group into a fabric", async () => {
    const user = new (ESPRMNeoUser as any)();
    const group = new ESPRMNeoGroup({
      groupId: "g2",
      groupName: "Plain Group",
      nodeIds: [],
      subgroups: [],
    });

    (user as any).getGroups = jest.fn().mockResolvedValue([group]);

    const result = await (user as any).getFabricByName("Plain Group");

    expect(result).toBeInstanceOf(ESPRMNeoFabric);
    expect(result.groupId).toBe("g2");
    expect(result.groupName).toBe("Plain Group");
  });
});
