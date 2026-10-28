/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ESPRMNeoUser,
  ESPSigV4APIManager,
} from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric } from "../../src/ESPRMNeoFabric";
import "../../src/methods/ESPRMNeoUser/CreateNewFabric";

jest.mock("@espressif/rainmaker-neo-base-sdk", () => {
  const actual = jest.requireActual("@espressif/rainmaker-neo-base-sdk");
  return {
    ...actual,
    ESPRMNeoUser: class MockESPRMNeoUser {},
  };
});

describe("[Unit Test]: ESPRMNeoUser - createNewFabric()", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("should call POST /v1/groups with matter capability and return ESPRMNeoFabric", async () => {
    const apiInstance = {
      request: jest.fn().mockResolvedValue({
        group_id: "g-matter",
        matter: {
          fabric_id: "fab-1",
          root_ca: "root",
          ipk: "ipk",
          group_cat_id_admin: "01",
          group_cat_id_operate: "02",
        },
      }),
    };

    jest
      .spyOn(ESPSigV4APIManager, "getInstance")
      .mockReturnValue(apiInstance as any);

    const user = new (ESPRMNeoUser as any)();

    const fabric = await (user as any).createNewFabric("My Fabric");

    expect(ESPSigV4APIManager.getInstance).toHaveBeenCalled();
    expect(apiInstance.request).toHaveBeenCalledWith(
      "POST",
      expect.stringContaining("/v1/groups"),
      {
        group_name: "My Fabric",
        capabilities: ["matter"],
      }
    );

    expect(fabric).toBeInstanceOf(ESPRMNeoFabric);
    expect(fabric.groupId).toBe("g-matter");
    expect(fabric.groupName).toBe("My Fabric");
    expect(fabric.fabricDetails?.fabric_id).toBe("fab-1");
  });
});
