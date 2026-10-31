/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPSigV4APIManager } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoMatterCommissioningRequest } from "../../src/ESPRMNeoMatterCommissioningRequest";
import { ESPRMNeoMatterBase } from "../../src/ESPRMNeoMatterBase";
import {
  DEFAULT_CONFIRM_CAPABILITY,
  MatterNodeTypes,
  MatterStatusTypes,
} from "../../src/utils/constants";
import "../../src/methods/export";

describe("[Unit Test]: ESPRMNeoMatterCommissioningRequest", () => {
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
    const request = new ESPRMNeoMatterCommissioningRequest(mockRequestData);
    expect(request.requestId).toBe("req-123");
    expect(request.groupId).toBe("group-456");
  });

  test("confirmMatterNodeCommissioning confirms pure Matter via RMNeo confirm API", async () => {
    const apiInstance = {
      request: jest.fn().mockResolvedValue({
        status: "success",
        description: "confirmed",
      }),
    };
    jest
      .spyOn(ESPSigV4APIManager, "getInstance")
      .mockReturnValue(apiInstance as any);

    const request = new ESPRMNeoMatterCommissioningRequest(mockRequestData);
    const result = await request.confirmMatterNodeCommissioning({
      nodeType: MatterNodeTypes.PURE_MATTER,
      status: MatterStatusTypes.SUCCESS,
    });

    expect(result.status).toBe("success");
    // Pure Matter must tag the node explicitly; an empty body would leave the
    // backend to classify via its node_id == matter_node_id heuristic.
    expect(apiInstance.request).toHaveBeenCalledWith(
      "POST",
      expect.stringContaining("/node-assoc-requests/req-123/confirm"),
      { capabilities: [DEFAULT_CONFIRM_CAPABILITY] }
    );
  });

  test("pure Matter confirm pushes node config when metadata and nodeId given", async () => {
    const apiInstance = {
      request: jest.fn().mockResolvedValue({ status: "success" }),
    };
    jest
      .spyOn(ESPSigV4APIManager, "getInstance")
      .mockReturnValue(apiInstance as any);

    const request = new ESPRMNeoMatterCommissioningRequest(mockRequestData);
    await request.confirmMatterNodeCommissioning({
      nodeType: MatterNodeTypes.PURE_MATTER,
      status: MatterStatusTypes.SUCCESS,
      nodeId: "A1B2C3D4E5F60718",
      metadata: {
        Matter: {
          deviceName: "Light",
          endpoints: {
            "0x1": { deviceType: 269, clusters: { servers: [6] } },
          },
        },
      },
    });

    expect(apiInstance.request).toHaveBeenCalledWith(
      "PUT",
      expect.stringContaining(
        "/groups/group-456/nodes/A1B2C3D4E5F60718/config"
      ),
      expect.objectContaining({
        data_model: "matter",
        endpoints: { "0x1": { dt: "0x010d", c: { s: { "0x6": {} } } } },
      })
    );
  });

  test("skips the config PUT when the cloud ids say the node is a hybrid", async () => {
    const apiInstance = {
      request: jest.fn().mockResolvedValue({ status: "success" }),
    };
    jest
      .spyOn(ESPSigV4APIManager, "getInstance")
      .mockReturnValue(apiInstance as any);

    // Mirror firmware: EP0 exposes no RainMaker cluster, so the probe calls it
    // pure, but the cloud minted a RainMaker node id and 403s the config write.
    const request = new ESPRMNeoMatterCommissioningRequest(mockRequestData);
    const result = await request.confirmMatterNodeCommissioning({
      nodeType: MatterNodeTypes.PURE_MATTER,
      status: MatterStatusTypes.SUCCESS,
      nodeId: "0ca7d8dc-b4c2-404e-be33-def7ab4a8b07",
      matterNodeId: "3063613764386463",
      metadata: { Matter: { deviceName: "Light", endpoints: {} } },
    });

    expect(result.status).toBe("success");
    expect(result.nodeConfigPushed).toBe(false);
    expect(apiInstance.request).not.toHaveBeenCalledWith(
      "PUT",
      expect.anything(),
      expect.anything()
    );
  });

  test("pure Matter confirm succeeds even when the config PUT keeps failing", async () => {
    const apiInstance = {
      request: jest.fn().mockImplementation((method: string) => {
        if (method === "PUT") {
          return Promise.reject(
            Object.assign(new Error("forbidden"), { status: 403 })
          );
        }
        return Promise.resolve({ status: "success" });
      }),
    };
    jest
      .spyOn(ESPSigV4APIManager, "getInstance")
      .mockReturnValue(apiInstance as any);

    const request = new ESPRMNeoMatterCommissioningRequest(mockRequestData);
    const result = await request.confirmMatterNodeCommissioning({
      nodeType: MatterNodeTypes.PURE_MATTER,
      status: MatterStatusTypes.SUCCESS,
      nodeId: "A1B2C3D4E5F60718",
      metadata: { Matter: { deviceName: "Light", endpoints: {} } },
    });

    expect(result.status).toBe("success");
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

    const request = new ESPRMNeoMatterCommissioningRequest(mockRequestData);
    const result = await request.confirmMatterNodeCommissioning({
      nodeType: MatterNodeTypes.RMNEO_MATTER,
      status: MatterStatusTypes.SUCCESS,
      rmneoNodeId: "client-node-id",
      matterNodeId: "matter-1",
      challengeResponse: "challenge-response",
    });

    expect(result).toEqual(
      expect.objectContaining({
        rmneoNodeId: "server-node-id",
      })
    );
  });

  test("confirmMatterNodeCommissioning verifies then confirms hybrid RMNeo Matter nodes", async () => {
    const apiInstance = {
      request: jest
        .fn()
        .mockResolvedValueOnce({ status: "success", description: "verified" })
        .mockResolvedValueOnce({ status: "success", description: "confirmed" }),
    };
    jest
      .spyOn(ESPSigV4APIManager, "getInstance")
      .mockReturnValue(apiInstance as any);

    const request = new ESPRMNeoMatterCommissioningRequest(mockRequestData);
    const result = await request.confirmMatterNodeCommissioning({
      nodeType: MatterNodeTypes.RMNEO_MATTER,
      status: MatterStatusTypes.SUCCESS,
      rmneoNodeId: "node-1",
      matterNodeId: "matter-1",
      challengeResponse: "challenge-response",
    });

    expect(result).toEqual(
      expect.objectContaining({
        status: "success",
        rmneoNodeId: "node-1",
        matterNodeId: "matter-1",
      })
    );
    expect(apiInstance.request).toHaveBeenCalledTimes(2);
  });

  test("confirmMatterNodeCommissioning rejects unsupported node type", async () => {
    const request = new ESPRMNeoMatterCommissioningRequest(mockRequestData);

    await expect(
      request.confirmMatterNodeCommissioning({
        nodeType: "unsupported" as typeof MatterNodeTypes.PURE_MATTER,
        status: MatterStatusTypes.SUCCESS,
      })
    ).rejects.toThrow("Unsupported Matter node type");
  });
});

describe("[Unit Test]: ESPRMNeoFabric.issueNodeNoC (RMNeo attestation facade)", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    ESPRMNeoMatterBase.ESPRMNeoMatterCommissioningAdaptor = undefined;
  });

  test("rejects RainMaker CSR-only requests", async () => {
    const { ESPRMNeoFabric } = await import("../../src/ESPRMNeoFabric");
    await import("../../src/methods/ESPRMNeoFabric/IssueNodeNoC");

    const fabric = new ESPRMNeoFabric({ groupId: "g1", groupName: "Fabric" });

    await expect(
      fabric.issueNodeNoC({ csr: "base64-csr" } as any)
    ).rejects.toThrow("Invalid commissioning state");
  });
});
