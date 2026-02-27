/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGUser } from "@espressif/rmng-base-sdk";
import "../../src/methods/ESPRMNGUser/PrepareFabricForMatterCommissioning";

jest.mock("@espressif/rmng-base-sdk", () => {
  const actual = jest.requireActual("@espressif/rmng-base-sdk");
  return {
    ...actual,
    ESPRMNGUser: class MockESPRMNGUser {},
  };
});

describe("[Unit Test]: ESPRMNGUser - prepareFabricForMatterCommissioning()", () => {
  test("should throw when groupId is missing or empty", async () => {
    const user = new (ESPRMNGUser as any)();

    await expect(
      (user as any).prepareFabricForMatterCommissioning("")
    ).rejects.toThrow("groupId is required for prepareFabricForMatterCommissioning");
  });

  test("should delegate to getFabricById with provided groupId", async () => {
    const user = new (ESPRMNGUser as any)();
    const mockFabric = { id: "group-123", name: "Test Fabric" };
    (user as any).getFabricById = jest.fn().mockResolvedValue(mockFabric);

    const result = await (user as any).prepareFabricForMatterCommissioning(
      "group-123"
    );

    expect((user as any).getFabricById).toHaveBeenCalledWith("group-123");
    expect(result).toBe(mockFabric);
  });
});

