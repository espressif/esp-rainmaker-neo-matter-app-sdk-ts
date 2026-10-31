/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPSigV4APIManager } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric, ESPRMNeoMatterFabricError } from "../../src";
import "../../src/methods/ESPRMNeoFabric/GetFabricDetails";

describe("[Unit Test]: ESPRMNeoFabric - getFabricDetails()", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("should return inline fabricDetails when root_ca is present", async () => {
    const fabric = new ESPRMNeoFabric(
      { groupId: "g1", groupName: "Fabric" },
      { fabric_id: "fab-1", root_ca: "root-ca" }
    );

    await expect(fabric.getFabricDetails()).resolves.toEqual({
      fabric_id: "fab-1",
      root_ca: "root-ca",
    });
  });

  test("should fetch matter from GET /v1/groups when inline details are missing", async () => {
    const fabric = new ESPRMNeoFabric({
      groupId: "g1",
      groupName: "Fabric",
    });

    const apiInstance = {
      request: jest.fn().mockResolvedValue({
        groups: [
          {
            group_id: "g1",
            group_name: "Fabric",
            matter: { fabric_id: "fab-3", root_ca: "api-root" },
          },
        ],
      }),
    };
    jest
      .spyOn(ESPSigV4APIManager, "getInstance")
      .mockReturnValue(apiInstance as never);

    await expect(fabric.getFabricDetails()).resolves.toEqual({
      fabric_id: "fab-3",
      root_ca: "api-root",
    });
    expect(apiInstance.request).toHaveBeenCalledWith(
      "GET",
      expect.stringContaining("/v1/groups")
    );
  });

  test("should throw ESPRMNeoMatterFabricError when matter details cannot be resolved", async () => {
    const fabric = new ESPRMNeoFabric({
      groupId: "g-missing",
      groupName: "Fabric",
    });

    const apiInstance = {
      request: jest.fn().mockResolvedValue({ groups: [] }),
    };
    jest
      .spyOn(ESPSigV4APIManager, "getInstance")
      .mockReturnValue(apiInstance as never);

    await expect(fabric.getFabricDetails()).rejects.toThrow(
      ESPRMNeoMatterFabricError
    );
    await expect(fabric.getFabricDetails()).rejects.toMatchObject({
      code: "FABRIC_NOT_FOUND",
    });
  });
});
