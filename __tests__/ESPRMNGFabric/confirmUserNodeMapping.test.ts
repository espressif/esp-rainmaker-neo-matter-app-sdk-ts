/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPSigV4APIManager } from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../src/ESPRMNGFabric";
import {
  ConfirmUserNodeMappingRequest,
} from "../../src/methods/ESPRMNGFabric/ConfirmUserNodeMapping";
import "../../src/methods/ESPRMNGFabric/ConfirmUserNodeMapping";

describe("[Unit Test]: ESPRMNGFabric - confirmUserNodeMapping()", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("should throw when groupId is missing", async () => {
    const fabric = new ESPRMNGFabric({
      groupId: "",
      groupName: "Fabric",
      nodeIds: [],
      subgroups: [],
    });

    const params: ConfirmUserNodeMappingRequest = {
      requestId: "req-1",
    };

    await expect(fabric.confirmUserNodeMapping(params)).rejects.toThrow(
      "groupId is required on ESPRMNGFabric to confirm user-node mapping"
    );
  });

  test("should throw when requestId is missing", async () => {
    const fabric = new ESPRMNGFabric({
      groupId: "g1",
      groupName: "Fabric",
      nodeIds: [],
      subgroups: [],
    });

    await expect(
      fabric.confirmUserNodeMapping({} as any)
    ).rejects.toThrow("requestId is required for confirmUserNodeMapping");
  });

  test("should call ESPSigV4APIManager.request with correct URL and method", async () => {
    const fabric = new ESPRMNGFabric({
      groupId: "g1",
      groupName: "Fabric",
      nodeIds: [],
      subgroups: [],
    });

    const params: ConfirmUserNodeMappingRequest = {
      requestId: "req-1",
    };

    const apiInstance = {
      request: jest.fn().mockResolvedValue({
        status: "success",
        description: "confirmed",
      }),
    };

    jest
      .spyOn(ESPSigV4APIManager, "getInstance")
      .mockReturnValue(apiInstance as any);

    const result = await fabric.confirmUserNodeMapping(params);

    expect(ESPSigV4APIManager.getInstance).toHaveBeenCalled();
    expect(apiInstance.request).toHaveBeenCalledWith(
      "POST",
      expect.stringContaining(
        "/v1/groups/g1/node-assoc-requests/req-1/confirm"
      ),
      { capabilities: ["acc"] }
    );
    expect(result.status).toBe("success");
  });
});

