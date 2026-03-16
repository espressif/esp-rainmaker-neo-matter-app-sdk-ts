/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGUser, ESPRMNGGroup } from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../src/ESPRMNGFabric";
import "../../src/methods/ESPRMNGUser/GetGroupsAndFabrics";

jest.mock("@espressif/rmng-base-sdk", () => {
  const actual = jest.requireActual("@espressif/rmng-base-sdk");
  return {
    ...actual,
    ESPRMNGUser: class MockESPRMNGUser {},
  };
});

describe("[Unit Test]: ESPRMNGUser - getGroupsAndFabrics()", () => {
  test("should separate plain groups from fabric instances", async () => {
    const plainGroup = new ESPRMNGGroup({ groupId: "g1", groupName: "Group 1" });
    const fabric = new ESPRMNGFabric({ groupId: "g2", groupName: "Fabric 1" });

    const user = new (ESPRMNGUser as any)();
    (user as any).getGroups = jest.fn().mockResolvedValue([plainGroup, fabric]);

    const result = await (user as any).getGroupsAndFabrics();

    expect((user as any).getGroups).toHaveBeenCalledTimes(1);
    expect(result).toBeDefined();
    expect(Array.isArray(result.groups)).toBe(true);
    expect(Array.isArray(result.fabrics)).toBe(true);
    expect(result.groups).toHaveLength(1);
    expect(result.groups[0].groupId).toBe("g1");
    expect(result.fabrics).toHaveLength(1);
    expect(result.fabrics[0].groupId).toBe("g2");
  });
});

