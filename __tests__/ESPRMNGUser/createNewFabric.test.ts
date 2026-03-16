/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ESPRMNGUser,
  ESPSigV4APIManager,
  ESPRMNGStorage,
} from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../src/ESPRMNGFabric";
import "../../src/methods/ESPRMNGUser/CreateNewFabric";

jest.mock("@espressif/rmng-base-sdk", () => {
  const actual = jest.requireActual("@espressif/rmng-base-sdk");
  return {
    ...actual,
    ESPRMNGUser: class MockESPRMNGUser {},
  };
});

describe("[Unit Test]: ESPRMNGUser - createNewFabric()", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("should call POST /v1/groups with matter capability and return ESPRMNGFabric", async () => {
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
    jest.spyOn(ESPRMNGStorage, "setItem").mockResolvedValue(undefined as any);

    const user = new (ESPRMNGUser as any)();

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

    expect(fabric).toBeInstanceOf(ESPRMNGFabric);
    expect(fabric.groupId).toBe("g-matter");
    expect(fabric.groupName).toBe("My Fabric");
    expect(fabric.fabricDetails?.fabric_id).toBe("fab-1");
  });
});

