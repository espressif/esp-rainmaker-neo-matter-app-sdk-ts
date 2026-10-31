/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ESPRMNeoUser,
  ESPSigV4APIManager,
  ESPRMNeoGroup,
} from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric } from "../../src/ESPRMNeoFabric";
import "../../src/methods/ESPRMNeoUser/GetGroups";

jest.mock("@espressif/rainmaker-neo-base-sdk", () => {
  const actual = jest.requireActual("@espressif/rainmaker-neo-base-sdk");
  return {
    ...actual,
    ESPRMNeoUser: class MockESPRMNeoUser {},
  };
});

describe("[Unit Test]: ESPRMNeoUser - getGroups()", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("should transform API groups into ESPRMNeoGroup and ESPRMNeoFabric", async () => {
    const apiInstance = {
      request: jest.fn().mockResolvedValue({
        groups: [
          {
            group_id: "g1",
            group_name: "Normal Group",
            node_ids: ["n1"],
            subgroups: [
              {
                subgroup_id: "sg1",
                subgroup_name: "Sub 1",
                node_ids: ["n1"],
              },
            ],
          },
          {
            group_id: "g2",
            group_name: "Matter Fabric",
            node_ids: ["n2"],
            subgroups: [],
            matter: {
              fabric_id: "fab-1",
              root_ca: "root",
              ipk: "ipk",
              group_cat_id_admin: "01",
              group_cat_id_operate: "02",
            },
          },
        ],
      }),
    };

    jest
      .spyOn(ESPSigV4APIManager, "getInstance")
      .mockReturnValue(apiInstance as any);

    const user = new (ESPRMNeoUser as any)();

    const groups = await (user as any).getGroups();

    expect(ESPSigV4APIManager.getInstance).toHaveBeenCalled();
    expect(apiInstance.request).toHaveBeenCalledWith(
      "GET",
      expect.stringContaining("/v1/groups")
    );

    expect(groups).toHaveLength(2);
    expect(groups[0]).toBeInstanceOf(ESPRMNeoGroup);
    expect(groups[0].groupId).toBe("g1");
    expect(groups[0].subgroups[0]).toBeInstanceOf(ESPRMNeoGroup);
    expect(groups[0].subgroups[0].parentId).toBe("g1");

    expect(groups[1]).toBeInstanceOf(ESPRMNeoFabric);
    expect(groups[1].groupId).toBe("g2");
    expect(groups[1].fabricDetails?.fabric_id).toBe("fab-1");
  });
});
