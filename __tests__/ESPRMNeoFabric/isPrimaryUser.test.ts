/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoFabric } from "../../src/ESPRMNeoFabric";
import type { GroupUserAccessType } from "@espressif/rainmaker-neo-base-sdk";

function fabricWithAccess(accessType?: GroupUserAccessType): ESPRMNeoFabric {
  return new ESPRMNeoFabric({
    groupId: "g1",
    groupName: "Fabric",
    accessType,
    nodeIds: [],
    subgroups: [],
  });
}

describe("[Unit Test]: ESPRMNeoFabric - isPrimaryUser", () => {
  test("is true for primary access", () => {
    expect(fabricWithAccess("primary").isPrimaryUser).toBe(true);
  });

  test("is false for secondary access (shared fabric)", () => {
    expect(fabricWithAccess("secondary").isPrimaryUser).toBe(false);
  });

  test("is false for subgroup access", () => {
    expect(fabricWithAccess("subgroup").isPrimaryUser).toBe(false);
  });

  test("defaults to true when accessType is absent (locally built fabrics)", () => {
    expect(fabricWithAccess(undefined).isPrimaryUser).toBe(true);
  });
});
