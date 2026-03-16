/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGUser } from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../src/ESPRMNGFabric";
import "../../src/methods/ESPRMNGUser/GetFabricByName";

jest.mock("@espressif/rmng-base-sdk", () => {
  const actual = jest.requireActual("@espressif/rmng-base-sdk");
  return {
    ...actual,
    ESPRMNGUser: class MockESPRMNGUser {},
  };
});

describe("[Unit Test]: ESPRMNGUser - getFabricByName()", () => {
  test("should throw when name is empty", async () => {
    const user = new (ESPRMNGUser as any)();
    await expect((user as any).getFabricByName("")).rejects.toThrow(
      "name is required for getFabricByName"
    );
  });

  test("should return fabric when group with matching name exists", async () => {
    const user = new (ESPRMNGUser as any)();
    const fabric = new ESPRMNGFabric({
      groupId: "g1",
      groupName: "Fabric 1",
      nodeIds: [],
      subgroups: [],
    });

    (user as any).getGroups = jest.fn().mockResolvedValue([fabric]);

    const result = await (user as any).getFabricByName("Fabric 1");

    expect((user as any).getGroups).toHaveBeenCalled();
    expect(result).toBeInstanceOf(ESPRMNGFabric);
    expect(result.groupName).toBe("Fabric 1");
  });

  test("should return undefined when no matching fabric exists", async () => {
    const user = new (ESPRMNGUser as any)();
    (user as any).getGroups = jest.fn().mockResolvedValue([]);

    const result = await (user as any).getFabricByName("missing-name");
    expect(result).toBeUndefined();
  });
});

