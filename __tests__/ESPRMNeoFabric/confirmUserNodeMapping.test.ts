/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPSigV4APIManager } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric } from "../../src/ESPRMNeoFabric";
import type { ESPRMNeoConfirmUserNodeMappingRequest } from "../../src/types/io/input";
import "../../src/methods/ESPRMNeoFabric/ConfirmUserNodeMapping";

describe("[Unit Test]: ESPRMNeoFabric - confirmUserNodeMapping()", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("should throw when groupId is missing", async () => {
    const fabric = new ESPRMNeoFabric({
      groupId: "",
      groupName: "Fabric",
      nodeIds: [],
      subgroups: [],
    });

    const params: ESPRMNeoConfirmUserNodeMappingRequest = {
      requestId: "req-1",
    };

    await expect(fabric.confirmUserNodeMapping(params)).rejects.toThrow(
      "groupId is required on ESPRMNeoFabric to confirm user-node mapping"
    );
  });

  test("should throw when requestId is missing", async () => {
    const fabric = new ESPRMNeoFabric({
      groupId: "g1",
      groupName: "Fabric",
      nodeIds: [],
      subgroups: [],
    });

    await expect(fabric.confirmUserNodeMapping({} as any)).rejects.toThrow(
      "requestId is required for confirmUserNodeMapping"
    );
  });

  test("should call ESPSigV4APIManager.request with correct URL and method", async () => {
    const fabric = new ESPRMNeoFabric({
      groupId: "g1",
      groupName: "Fabric",
      nodeIds: [],
      subgroups: [],
    });

    const params: ESPRMNeoConfirmUserNodeMappingRequest = {
      requestId: "req-1",
    };

    const apiInstance = {
      request: jest.fn().mockResolvedValue({
        message: "confirmed",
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
      {}
    );
    expect(result.message).toBe("confirmed");
  });
});
