/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ESPRMNGUser,
  ESPSigV4APIManager,
  ESPRMNGGroup,
  ESPRMNGStorage,
} from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../src/ESPRMNGFabric";
import "../../src/methods/ESPRMNGUser/GetGroups";

jest.mock("@espressif/rmng-base-sdk", () => {
  const actual = jest.requireActual("@espressif/rmng-base-sdk");
  return {
    ...actual,
    ESPRMNGUser: class MockESPRMNGUser {},
  };
});

describe("[Unit Test]: ESPRMNGUser - getGroups()", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("should transform API groups into ESPRMNGGroup and ESPRMNGFabric and save to storage", async () => {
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
    const saveSpy = jest
      .spyOn(ESPRMNGStorage, "saveNodeGroups")
      .mockResolvedValue(undefined as any);

    const user = new (ESPRMNGUser as any)();

    const groups = await (user as any).getGroups();

    expect(ESPSigV4APIManager.getInstance).toHaveBeenCalled();
    expect(apiInstance.request).toHaveBeenCalledWith(
      "GET",
      expect.stringContaining("/v1/groups")
    );
    expect(saveSpy).toHaveBeenCalled();

    expect(groups).toHaveLength(2);
    expect(groups[0]).toBeInstanceOf(ESPRMNGGroup);
    expect(groups[0].groupId).toBe("g1");
    expect(groups[0].subgroups[0]).toBeInstanceOf(ESPRMNGGroup);
    expect(groups[0].subgroups[0].parentId).toBe("g1");

    expect(groups[1]).toBeInstanceOf(ESPRMNGFabric);
    expect(groups[1].groupId).toBe("g2");
    expect(groups[1].fabricDetails?.fabric_id).toBe("fab-1");
  });
});

