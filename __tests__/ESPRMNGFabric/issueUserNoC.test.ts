/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPSigV4APIManager } from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../src/ESPRMNGFabric";
import "../../src/methods/ESPRMNGFabric/IssueUserNoC";

describe("[Unit Test]: ESPRMNGFabric - issueUserNoC()", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("should throw when csr is missing", async () => {
    const fabric = new ESPRMNGFabric({
      groupId: "g1",
      groupName: "Fabric",
      nodeIds: [],
      subgroups: [],
    });

    await expect(
      fabric.issueUserNoC({} as any)
    ).rejects.toThrow("csr is required for issueUserNoC");
  });

  test("should call ESPSigV4APIManager.request with correct URL and body", async () => {
    const fabric = new ESPRMNGFabric({
      groupId: "g1",
      groupName: "Fabric",
      nodeIds: [],
      subgroups: [],
    });

    const apiInstance = {
      request: jest.fn().mockResolvedValue({
        status: "success",
        description: "ok",
        noc: "user-noc-123",
        matter_user_id: "user-1",
      }),
    };

    jest
      .spyOn(ESPSigV4APIManager, "getInstance")
      .mockReturnValue(apiInstance as any);

    const result = await fabric.issueUserNoC("csr-data");

    expect(ESPSigV4APIManager.getInstance).toHaveBeenCalled();
    expect(apiInstance.request).toHaveBeenCalledWith(
      "POST",
      "/v1/groups/g1/matter-noc",
      { csr: "csr-data" }
    );
    expect(result.status).toBe("success");
    expect(result.noc).toBe("user-noc-123");
    expect(result.matter_user_id).toBe("user-1");
  });
});

