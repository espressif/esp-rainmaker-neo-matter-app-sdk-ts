/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPSigV4APIManager } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric } from "../../src/ESPRMNeoFabric";
import type { ESPRMNeoAddNodeToMatterFabricRequest } from "../../src/types/io/input";
import "../../src/methods/ESPRMNeoFabric/AddNodeToMatterFabric";

describe("[Unit Test]: ESPRMNeoFabric - addNodeToMatterFabric()", () => {
  test("should throw when groupId is missing", async () => {
    const fabric = new ESPRMNeoFabric({ groupId: "", groupName: "test" });
    const params: ESPRMNeoAddNodeToMatterFabricRequest = {
      requestId: "req-1",
      nocsrElements: "nocsr",
      attestationChallenge: "challenge",
      attestationSignature: "signature",
    };

    await expect(fabric.addNodeToMatterFabric(params)).rejects.toThrow(
      "groupId is required on ESPRMNeoFabric to add node to fabric"
    );
  });

  test("should throw when required params are missing", async () => {
    const fabric = new ESPRMNeoFabric({
      groupId: "group-1",
      groupName: "test",
    });

    await expect(fabric.addNodeToMatterFabric({} as any)).rejects.toThrow(
      "requestId, nocsrElements, attestationChallenge and attestationSignature are required"
    );
  });

  test("should call ESPSigV4APIManager.request with correct payload and path", async () => {
    const fabric = new ESPRMNeoFabric({
      groupId: "group-1",
      groupName: "test",
    });
    const params: ESPRMNeoAddNodeToMatterFabricRequest = {
      requestId: "req-1",
      nocsrElements: "nocsr",
      attestationChallenge: "challenge",
      attestationSignature: "signature",
      nodeId: "node-123",
    };

    const apiInstance = {
      request: jest.fn().mockResolvedValue({
        message: "success",
        noc: "noc-123",
        matter_node_id: "matter-node-abc",
        node_id: "node-123",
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
    expect(result.noc).toBe("noc-123");
    expect(result.matter_node_id).toBe("matter-node-abc");
    expect(result.node_id).toBe("node-123");
  });
});
