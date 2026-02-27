/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPSigV4APIManager } from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../src/ESPRMNGFabric";
import {
  AddNodeToMatterFabricRequest,
} from "../../src/methods/ESPRMNGFabric/AddNodeToMatterFabric";
import "../../src/methods/ESPRMNGFabric/AddNodeToMatterFabric";

describe("[Unit Test]: ESPRMNGFabric - addNodeToMatterFabric()", () => {
  test("should throw when groupId is missing", async () => {
    const fabric = new ESPRMNGFabric({ groupId: "", groupName: "test" });
    const params: AddNodeToMatterFabricRequest = {
      requestId: "req-1",
      nocsrElements: "nocsr",
      attestationChallenge: "challenge",
      attestationSignature: "signature",
    };

    await expect(fabric.addNodeToMatterFabric(params)).rejects.toThrow(
      "groupId is required on ESPRMNGFabric to add node to fabric"
    );
  });

  test("should throw when required params are missing", async () => {
    const fabric = new ESPRMNGFabric({ groupId: "group-1", groupName: "test" });

    await expect(
      fabric.addNodeToMatterFabric({} as any)
    ).rejects.toThrow(
      "requestId, nocsrElements, attestationChallenge and attestationSignature are required"
    );
  });

  test("should call ESPSigV4APIManager.request with correct payload and path", async () => {
    const fabric = new ESPRMNGFabric({ groupId: "group-1", groupName: "test" });
    const params: AddNodeToMatterFabricRequest = {
      requestId: "req-1",
      nocsrElements: "nocsr",
      attestationChallenge: "challenge",
      attestationSignature: "signature",
      nodeId: "node-123",
    };

    const apiInstance = {
      request: jest.fn().mockResolvedValue({
        status: "success",
        description: "OK",
        noc: "noc-123",
        matter_node_id: "matter-node-abc",
      }),
    };

    jest
      .spyOn(ESPSigV4APIManager, "getInstance")
      .mockReturnValue(apiInstance as any);

    const result = await fabric.addNodeToMatterFabric(params);

    expect(ESPSigV4APIManager.getInstance).toHaveBeenCalled();
    expect(apiInstance.request).toHaveBeenCalledWith(
      "POST",
      expect.stringContaining(
        "/v1/groups/group-1/node-assoc-requests/req-1/verify"
      ),
      expect.objectContaining({
        nocsr_elements: "nocsr",
        attestation_challenge: "challenge",
        attestation_signature: "signature",
        node_id: "node-123",
      })
    );
    expect(result.status).toBe("success");
    expect(result.noc).toBe("noc-123");
    expect(result.matter_node_id).toBe("matter-node-abc");
  });
});

