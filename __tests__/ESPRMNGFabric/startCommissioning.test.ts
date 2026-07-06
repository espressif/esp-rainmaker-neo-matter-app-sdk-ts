/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGFabric } from "../../src/ESPRMNGFabric";
import { ESPRMNGMatterBase } from "../../src/ESPRMNGMatterBase";
import {
  ESPCommissioningResponseStatus,
  type ESPRMNGMatterCommissioningAdaptorInterface,
} from "../../src/types/io/input";
import { MatterPostMessageTypes } from "../../src/utils/constants";
import "../../src/methods/ESPRMNGFabric/StartCommissioning";
import "../../src/methods/ESPRMNGFabric/GetCSRNonce";
import "../../src/methods/ESPRMNGFabric/GetFabricDetails";
import "../../src/methods/ESPRMNGFabric/AddNodeToMatterFabric";
import "../../src/methods/ESPRMNGFabric/ConfirmUserNodeMapping";

describe("[Unit Test]: ESPRMNGFabric - startCommissioning()", () => {
  const mockQRCode = "MT:Y.K90SO527JA0648G00";
  let mockCleanup: jest.Mock;

  const fabricDetails = {
    root_ca: "root-ca",
    ipk: "ipk-value",
    fabric_id: "fabric-1",
  };

  beforeEach(() => {
    mockCleanup = jest.fn();
    jest.restoreAllMocks();
  });

  test("should throw when QR data is empty", async () => {
    const fabric = new ESPRMNGFabric(
      { groupId: "g1", groupName: "Home", nodeIds: [], subgroups: [] },
      fabricDetails
    );
    ESPRMNGMatterBase.setMatterCommissioningAdaptor({
      generateCSR: jest.fn(),
      startEcosystemCommissioning: jest.fn(),
      postMessage: jest.fn(),
    });

    await expect(
      fabric.startCommissioning("", jest.fn())
    ).rejects.toThrow(/QR code or onboarding payload is required/);
  });

  test("should throw when commissioning adaptor is missing", async () => {
    const fabric = new ESPRMNGFabric(
      { groupId: "g1", groupName: "Home", nodeIds: [], subgroups: [] },
      fabricDetails
    );
    ESPRMNGMatterBase.setMatterCommissioningAdaptor(null);

    await expect(
      fabric.startCommissioning(mockQRCode, jest.fn())
    ).rejects.toThrow(/Matter commissioning adaptor is not configured/);
  });

  test("should initiate association and start ecosystem commissioning", async () => {
    const fabric = new ESPRMNGFabric(
      { groupId: "g1", groupName: "Home", nodeIds: [], subgroups: [] },
      fabricDetails
    );

    const onProgress = jest.fn();
    const startEcosystemCommissioning = jest
      .fn()
      .mockResolvedValue(mockCleanup);

    const adapter: ESPRMNGMatterCommissioningAdaptorInterface = {
      generateCSR: jest.fn(),
      startEcosystemCommissioning,
      postMessage: jest.fn().mockResolvedValue(undefined),
    };
    ESPRMNGMatterBase.setMatterCommissioningAdaptor(adapter);

    jest.spyOn(fabric, "getFabricDetails").mockResolvedValue(fabricDetails);
    jest.spyOn(fabric, "initiateNodeAssociation").mockResolvedValue({
      request_id: "req-1",
      challenge: "challenge-hex",
    });

    const cleanup = await fabric.startCommissioning(mockQRCode, onProgress);

    expect(onProgress).toHaveBeenCalledWith(
      expect.objectContaining({
        status: ESPCommissioningResponseStatus.ON_PROGRESS,
      })
    );
    expect(startEcosystemCommissioning).toHaveBeenCalledWith(
      mockQRCode,
      {
        id: "g1",
        groupId: "g1",
        name: "Home",
        fabricId: "fabric-1",
        csrNonce: "challenge-hex",
        requestId: "req-1",
        fabricDetails,
      },
      expect.any(Function)
    );
    expect(cleanup).toBe(mockCleanup);
  });

  test("should call addNodeToMatterFabric on RMNG attestation data event", async () => {
    const fabric = new ESPRMNGFabric(
      { groupId: "g1", groupName: "Home", nodeIds: [], subgroups: [] },
      fabricDetails
    );

    let eventHandler: (
      eventType: string,
      data: Record<string, unknown>
    ) => void = () => undefined;

    const adapter: ESPRMNGMatterCommissioningAdaptorInterface = {
      generateCSR: jest.fn(),
      startEcosystemCommissioning: jest.fn(
        async (_qr, _fabric, onEvent) => {
          eventHandler = onEvent as unknown as typeof eventHandler;
          return mockCleanup;
        }
      ),
      postMessage: jest.fn().mockResolvedValue(undefined),
    };
    ESPRMNGMatterBase.setMatterCommissioningAdaptor(adapter);

    jest.spyOn(fabric, "getFabricDetails").mockResolvedValue(fabricDetails);
    jest.spyOn(fabric, "initiateNodeAssociation").mockResolvedValue({
      request_id: "req-1",
      challenge: "challenge-hex",
    });
    jest.spyOn(fabric, "addNodeToMatterFabric").mockResolvedValue({
      node_id: "node-1",
      matter_node_id: "matter-1",
      noc: "device-noc",
    });

    await fabric.startCommissioning(mockQRCode, jest.fn());

    eventHandler(MatterPostMessageTypes.RMNG_MATTER_ATTESTATION_DATA, {
      requestId: "req-1",
      nocsrElements: "nocsr",
      attestationChallenge: "challenge-hex",
      attestationSignature: "signature",
    });

    await new Promise((resolve) => setImmediate(resolve));

    expect(fabric.addNodeToMatterFabric).toHaveBeenCalledWith({
      requestId: "req-1",
      nocsrElements: "nocsr",
      attestationChallenge: "challenge-hex",
      attestationSignature: "signature",
    });
    expect(adapter.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: MatterPostMessageTypes.ISSUE_NODE_NOC_RESPONSE,
      })
    );
  });
});
