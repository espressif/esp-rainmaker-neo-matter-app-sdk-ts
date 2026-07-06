/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPSigV4APIManager } from "@espressif/rmng-base-sdk";
import { ESPRMNGMatterCommissioningRequest } from "../../src/ESPRMNGMatterCommissioningRequest";
import { ESPRMNGMatterBase } from "../../src/ESPRMNGMatterBase";
import {
  MatterNodeTypes,
  MatterStatusTypes,
} from "../../src/utils/constants";
import "../../src/methods/ESPRMNGMatterCommissioningRequest";

describe("[Unit Test]: ESPRMNGMatterCommissioningRequest", () => {
  const mockRequestData = {
    requestId: "req-123",
    groupId: "group-456",
    status: "pending",
    description: "Test commissioning request",
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("constructs with expected fields", () => {
    const request = new ESPRMNGMatterCommissioningRequest(mockRequestData);
    expect(request.requestId).toBe("req-123");
    expect(request.groupId).toBe("group-456");
  });

  test("confirmMatterNodeCommissioning confirms pure Matter via RMNG confirm API", async () => {
    const apiInstance = {
      request: jest.fn().mockResolvedValue({
        status: "success",
        description: "confirmed",
      }),
    };
    jest
      .spyOn(ESPSigV4APIManager, "getInstance")
      .mockReturnValue(apiInstance as any);

    const request = new ESPRMNGMatterCommissioningRequest(mockRequestData);
    const result = await request.confirmMatterNodeCommissioning({
      nodeType: MatterNodeTypes.PURE_MATTER,
      status: MatterStatusTypes.SUCCESS,
    });

    expect(result.status).toBe("success");
    expect(apiInstance.request).toHaveBeenCalledWith(
      "POST",
      expect.stringContaining("/node-assoc-requests/req-123/confirm"),
      expect.any(Object)
    );
  });

  test("confirmMatterNodeCommissioning uses server node_id from challenge verify", async () => {
    const apiInstance = {
      request: jest
        .fn()
        .mockResolvedValueOnce({
          message: "verified",
          node_id: "server-node-id",
        })
        .mockResolvedValueOnce({ status: "success", description: "confirmed" }),
    };
    jest
      .spyOn(ESPSigV4APIManager, "getInstance")
      .mockReturnValue(apiInstance as any);

    const request = new ESPRMNGMatterCommissioningRequest(mockRequestData);
    const result = await request.confirmMatterNodeCommissioning({
      nodeType: MatterNodeTypes.RMNG_MATTER,
      status: MatterStatusTypes.SUCCESS,
      rmngNodeId: "client-node-id",
      matterNodeId: "matter-1",
      challengeResponse: "challenge-response",
    });

    expect(result).toEqual(
      expect.objectContaining({
        rmngNodeId: "server-node-id",
      })
    );
  });

  test("confirmMatterNodeCommissioning verifies then confirms hybrid RMNG Matter nodes", async () => {
    const apiInstance = {
      request: jest
        .fn()
        .mockResolvedValueOnce({ status: "success", description: "verified" })
        .mockResolvedValueOnce({ status: "success", description: "confirmed" }),
    };
    jest
      .spyOn(ESPSigV4APIManager, "getInstance")
      .mockReturnValue(apiInstance as any);

    const request = new ESPRMNGMatterCommissioningRequest(mockRequestData);
    const result = await request.confirmMatterNodeCommissioning({
      nodeType: MatterNodeTypes.RMNG_MATTER,
      status: MatterStatusTypes.SUCCESS,
      rmngNodeId: "node-1",
      matterNodeId: "matter-1",
      challengeResponse: "challenge-response",
    });

    expect(result).toEqual(
      expect.objectContaining({
        status: "success",
        rmngNodeId: "node-1",
        matterNodeId: "matter-1",
      })
    );
    expect(apiInstance.request).toHaveBeenCalledTimes(2);
  });

  test("confirmMatterNodeCommissioning rejects unsupported node type", async () => {
    const request = new ESPRMNGMatterCommissioningRequest(mockRequestData);

    await expect(
      request.confirmMatterNodeCommissioning({
        nodeType: "unsupported" as typeof MatterNodeTypes.PURE_MATTER,
        status: MatterStatusTypes.SUCCESS,
      })
    ).rejects.toThrow("Unsupported Matter node type");
  });
});

describe("[Unit Test]: ESPRMNGFabric.issueNodeNoC (RMNG attestation facade)", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    ESPRMNGMatterBase.ESPRMNGMatterCommissioningAdaptor = undefined;
  });

  test("rejects RainMaker CSR-only requests", async () => {
    const { ESPRMNGFabric } = await import("../../src/ESPRMNGFabric");
    await import("../../src/methods/ESPRMNGFabric/IssueNodeNoC");

    const fabric = new ESPRMNGFabric({ groupId: "g1", groupName: "Fabric" });

    await expect(
      fabric.issueNodeNoC({ csr: "base64-csr" } as any)
    ).rejects.toThrow("Invalid commissioning state");
  });
});
