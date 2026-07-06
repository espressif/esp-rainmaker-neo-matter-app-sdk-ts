/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ESPSigV4APIManager,
  ESPRMNGStorage,
} from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric, ESPRMNGMatterFabricError } from "../../src";
import "../../src/methods/ESPRMNGFabric/GetFabricDetails";

describe("[Unit Test]: ESPRMNGFabric - getFabricDetails()", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("should return inline fabricDetails when root_ca is present", async () => {
    const fabric = new ESPRMNGFabric(
      { groupId: "g1", groupName: "Fabric" },
      { fabric_id: "fab-1", root_ca: "root-ca" },
    );

    await expect(fabric.getFabricDetails()).resolves.toEqual({
      fabric_id: "fab-1",
      root_ca: "root-ca",
    });
  });

  test("should load persisted fabric details when inline details are missing", async () => {
    const fabric = new ESPRMNGFabric({
      groupId: "g1",
      groupName: "Fabric",
    });

    jest.spyOn(ESPRMNGStorage, "getItem").mockResolvedValue(
      JSON.stringify({ fabric_id: "fab-2", root_ca: "stored-root" }),
    );

    await expect(fabric.getFabricDetails()).resolves.toEqual({
      fabric_id: "fab-2",
      root_ca: "stored-root",
    });
  });

  test("should fetch matter from GET /v1/groups when storage is empty", async () => {
    const fabric = new ESPRMNGFabric({
      groupId: "g1",
      groupName: "Fabric",
    });

    jest.spyOn(ESPRMNGStorage, "getItem").mockResolvedValue(null);
    jest.spyOn(ESPRMNGStorage, "setItem").mockResolvedValue(undefined);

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
      expect.stringContaining("/v1/groups"),
    );
  });

  test("should throw ESPRMNGMatterFabricError when matter details cannot be resolved", async () => {
    const fabric = new ESPRMNGFabric({
      groupId: "g-missing",
      groupName: "Fabric",
    });

    jest.spyOn(ESPRMNGStorage, "getItem").mockResolvedValue(null);

    const apiInstance = {
      request: jest.fn().mockResolvedValue({ groups: [] }),
    };
    jest
      .spyOn(ESPSigV4APIManager, "getInstance")
      .mockReturnValue(apiInstance as never);

    await expect(fabric.getFabricDetails()).rejects.toThrow(
      ESPRMNGMatterFabricError
    );
    await expect(fabric.getFabricDetails()).rejects.toMatchObject({
      code: "FABRIC_NOT_FOUND",
    });
  });
});
