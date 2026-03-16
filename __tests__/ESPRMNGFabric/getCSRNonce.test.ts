/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPSigV4APIManager } from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../src/ESPRMNGFabric";
import "../../src/methods/ESPRMNGFabric/GetCSRNonce";

describe("[Unit Test]: ESPRMNGFabric - getCSRNonce()", () => {
  test("should throw if groupId is missing", async () => {
    const fabric = new ESPRMNGFabric({ groupId: "", groupName: "test" });

    await expect(fabric.getCSRNonce()).rejects.toThrow(
      "groupId is required on ESPRMNGFabric to get CSR nonce"
    );
  });

  test("should call ESPSigV4APIManager.request with correct path and method", async () => {
    const fabric = new ESPRMNGFabric({ groupId: "group-1", groupName: "test" });

    const apiInstance = {
      request: jest.fn().mockResolvedValue({
        status: "success",
        description: "OK",
        request_id: "req-1",
        challenge: "challenge-123",
      }),
    };

    jest
      .spyOn(ESPSigV4APIManager, "getInstance")
      .mockReturnValue(apiInstance as any);

    const result = await fabric.getCSRNonce();

    expect(ESPSigV4APIManager.getInstance).toHaveBeenCalled();
    expect(apiInstance.request).toHaveBeenCalledWith(
      "POST",
      expect.stringContaining("/v1/groups/group-1/node-assoc-requests"),
      {}
    );
    expect(result.request_id).toBe("req-1");
    expect(result.challenge).toBe("challenge-123");
  });
});

