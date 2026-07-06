/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGFabric } from "../../src/ESPRMNGFabric";
import { ESPRMNGMatterBase } from "../../src/ESPRMNGMatterBase";
import { ESPRMNGMatterCommissioningRequest } from "../../src/ESPRMNGMatterCommissioningRequest";
import { MatterPostMessageTypes } from "../../src/utils/constants";
import "../../src/methods/ESPRMNGFabric";

describe("[Unit Test]: ESPRMNGFabric - issueNodeNoC()", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    ESPRMNGMatterBase.ESPRMNGMatterCommissioningAdaptor = undefined;
  });

  test("delegates attestation verify to addNodeToMatterFabric and posts native response", async () => {
    const fabric = new ESPRMNGFabric({ groupId: "g1", groupName: "Home" });
    const postMessage = jest.fn().mockResolvedValue(undefined);

    ESPRMNGMatterBase.ESPRMNGMatterCommissioningAdaptor = {
      generateCSR: jest.fn(),
      startEcosystemCommissioning: jest.fn(),
      postMessage,
    };

    jest.spyOn(fabric, "getFabricDetails").mockResolvedValue({
      root_ca: "root-ca",
      ipk: "ipk-value",
      fabric_id: "fabric-1",
    });
    jest.spyOn(fabric, "addNodeToMatterFabric").mockResolvedValue({
      noc: "device-noc",
      matter_node_id: "matter-node-1",
      node_id: "node-1",
      message: "verified",
    });

    const result = await fabric.issueNodeNoC({
      requestId: "req-1",
      nocsrElements: "nocsr",
      attestationChallenge: "challenge",
      attestationSignature: "signature",
      deviceId: "device-1",
    });

    expect(result).toBeInstanceOf(ESPRMNGMatterCommissioningRequest);
    expect(result.requestId).toBe("req-1");
    expect(result.groupId).toBe("g1");
    expect(fabric.addNodeToMatterFabric).toHaveBeenCalledWith({
      requestId: "req-1",
      nocsrElements: "nocsr",
      attestationChallenge: "challenge",
      attestationSignature: "signature",
      nodeId: undefined,
    });
    expect(postMessage).toHaveBeenCalledWith({
      type: MatterPostMessageTypes.ISSUE_NODE_NOC_RESPONSE,
      data: expect.objectContaining({
        requestId: "req-1",
        deviceId: "device-1",
        operationalCert: "device-noc",
        matterNodeId: "matter-node-1",
        rootCert: "root-ca",
        ipk: "ipk-value",
        status: "success",
      }),
    });
  });

  test("falls back to verify node_id when deviceId is omitted", async () => {
    const fabric = new ESPRMNGFabric({ groupId: "g1", groupName: "Home" });
    const postMessage = jest.fn().mockResolvedValue(undefined);

    ESPRMNGMatterBase.ESPRMNGMatterCommissioningAdaptor = {
      generateCSR: jest.fn(),
      startEcosystemCommissioning: jest.fn(),
      postMessage,
    };

    jest.spyOn(fabric, "getFabricDetails").mockResolvedValue({
      root_ca: "root-ca",
      ipk: "ipk-value",
    });
    jest.spyOn(fabric, "addNodeToMatterFabric").mockResolvedValue({
      noc: "device-noc",
      matter_node_id: "matter-node-1",
      node_id: "cloud-node-1",
    });

    await fabric.issueNodeNoC({
      requestId: "req-1",
      nocsrElements: "nocsr",
      attestationChallenge: "challenge",
      attestationSignature: "signature",
    });

    expect(postMessage).toHaveBeenCalledWith({
      type: MatterPostMessageTypes.ISSUE_NODE_NOC_RESPONSE,
      data: expect.objectContaining({
        deviceId: "cloud-node-1",
      }),
    });
  });
});
