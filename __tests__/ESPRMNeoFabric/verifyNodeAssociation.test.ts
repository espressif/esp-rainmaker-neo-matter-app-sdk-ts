/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPSigV4APIManager } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric } from "../../src/ESPRMNeoFabric";
import type { ESPRMNeoVerifyNodeAssociationRequest } from "../../src/types/io/input";
import "../../src/methods/ESPRMNeoFabric/VerifyNodeAssociation";

describe("[Unit Test]: ESPRMNeoFabric - verifyNodeAssociation()", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("should throw when groupId is missing", async () => {
    const fabric = new ESPRMNeoFabric({ groupId: "", groupName: "Fabric" });
    const params: ESPRMNeoVerifyNodeAssociationRequest = {
      requestId: "req-1",
      challengeResponse: "sig",
      nodeId: "node-1",
    };

    await expect(fabric.verifyNodeAssociation(params)).rejects.toThrow(
      "groupId is required on ESPRMNeoFabric to add node to fabric"
    );
  });

  test("should throw when required params are missing", async () => {
    const fabric = new ESPRMNeoFabric({ groupId: "g1", groupName: "Fabric" });

    await expect(fabric.verifyNodeAssociation({} as any)).rejects.toThrow(
      "requestId, challengeResponse and nodeId are required for verifyNodeAssociation"
    );
  });

  test("should call ESPSigV4APIManager.request with challenge_response body", async () => {
    const fabric = new ESPRMNeoFabric({
      groupId: "g1",
      groupName: "Fabric",
      nodeIds: [],
      subgroups: [],
    });

    const params: ESPRMNeoVerifyNodeAssociationRequest = {
      requestId: "req-1",
      challengeResponse: "30450221",
      nodeId: "MySmartLight01",
    };

    const apiInstance = {
      request: jest.fn().mockResolvedValue({
        message: "success",
        node_id: "MySmartLight01",
      }),
    };

    jest
      .spyOn(ESPSigV4APIManager, "getInstance")
      .mockReturnValue(apiInstance as any);

    const result = await fabric.verifyNodeAssociation(params);

    expect(apiInstance.request).toHaveBeenCalledWith(
      "POST",
      "/v1/groups/g1/node-assoc-requests/req-1/verify",
      {
        challenge_response: "30450221",
        node_id: "MySmartLight01",
      }
    );
    expect(result).toEqual({
      message: "success",
      node_id: "MySmartLight01",
    });
  });
});
