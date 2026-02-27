/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGUser } from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../src/ESPRMNGFabric";
import "../../src/methods/ESPRMNGUser/GetFabricById";

jest.mock("@espressif/rmng-base-sdk", () => {
  const actual = jest.requireActual("@espressif/rmng-base-sdk");
  return {
    ...actual,
    ESPRMNGUser: class MockESPRMNGUser {},
  };
});

describe("[Unit Test]: ESPRMNGUser - getFabricById()", () => {
  test("should throw when groupId is empty", async () => {
    const user = new (ESPRMNGUser as any)();
    await expect((user as any).getFabricById("")).rejects.toThrow(
      "groupId is required for getFabricById"
    );
  });

  test("should return fabric when group with matching id exists", async () => {
    const user = new (ESPRMNGUser as any)();
    const fabric = new ESPRMNGFabric({
      groupId: "g1",
      groupName: "Fabric 1",
      nodeIds: [],
      subgroups: [],
    });

    (user as any).getGroups = jest.fn().mockResolvedValue([fabric]);

    const result = await (user as any).getFabricById("g1");

    expect((user as any).getGroups).toHaveBeenCalled();
    expect(result).toBeInstanceOf(ESPRMNGFabric);
    expect(result.groupId).toBe("g1");
  });

  test("should return lightweight fabric when no matching group exists", async () => {
    const user = new (ESPRMNGUser as any)();
    (user as any).getGroups = jest.fn().mockResolvedValue([]);

    const result = await (user as any).getFabricById("missing-id");
    expect(result).toBeInstanceOf(ESPRMNGFabric);
    expect(result.groupId).toBe("missing-id");
    expect(result.groupName).toBe("");
  });
});

