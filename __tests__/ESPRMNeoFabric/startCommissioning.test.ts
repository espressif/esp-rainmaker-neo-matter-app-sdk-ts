/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoFabric } from "../../src/ESPRMNeoFabric";
import { ESPRMNeoMatterBase } from "../../src/ESPRMNeoMatterBase";
import {
  ESPCommissioningResponseStatus,
  type ESPRMNeoMatterCommissioningAdaptorInterface,
} from "../../src/types/io/input";
import {
  ESPCommissioningProgressMessages,
  MatterPostMessageTypes,
  MatterStatusTypes,
} from "../../src/utils/constants";
import "../../src/methods/ESPRMNeoFabric/StartCommissioning";
import "../../src/methods/ESPRMNeoFabric/GetCSRNonce";
import "../../src/methods/ESPRMNeoFabric/GetFabricDetails";
import "../../src/methods/ESPRMNeoFabric/AddNodeToMatterFabric";
import "../../src/methods/ESPRMNeoFabric/ConfirmUserNodeMapping";
import "../../src/methods/ESPRMNeoFabric/ConfirmUserNodeMappingWithRetry";

describe("[Unit Test]: ESPRMNeoFabric - startCommissioning()", () => {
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
    const fabric = new ESPRMNeoFabric(
      { groupId: "g1", groupName: "Home", nodeIds: [], subgroups: [] },
      fabricDetails
    );
    ESPRMNeoMatterBase.setMatterCommissioningAdaptor({
      generateCSR: jest.fn(),
      startEcosystemCommissioning: jest.fn(),
      postMessage: jest.fn(),
    });

    await expect(fabric.startCommissioning("", jest.fn())).rejects.toThrow(
      /QR code or onboarding payload is required/
    );
  });

  test("should throw when commissioning adaptor is missing", async () => {
    const fabric = new ESPRMNeoFabric(
      { groupId: "g1", groupName: "Home", nodeIds: [], subgroups: [] },
      fabricDetails
    );
    ESPRMNeoMatterBase.setMatterCommissioningAdaptor(null);

    await expect(
      fabric.startCommissioning(mockQRCode, jest.fn())
    ).rejects.toThrow(/Matter commissioning adaptor is not configured/);
  });

  test("should initiate association and start ecosystem commissioning", async () => {
    const fabric = new ESPRMNeoFabric(
      { groupId: "g1", groupName: "Home", nodeIds: [], subgroups: [] },
      fabricDetails
    );

    const onProgress = jest.fn();
    const startEcosystemCommissioning = jest
      .fn()
      .mockResolvedValue(mockCleanup);

    const adapter: ESPRMNeoMatterCommissioningAdaptorInterface = {
      generateCSR: jest.fn(),
      startEcosystemCommissioning,
      postMessage: jest.fn().mockResolvedValue(undefined),
    };
    ESPRMNeoMatterBase.setMatterCommissioningAdaptor(adapter);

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

  test("should call addNodeToMatterFabric on RMNeo attestation data event", async () => {
    const fabric = new ESPRMNeoFabric(
      { groupId: "g1", groupName: "Home", nodeIds: [], subgroups: [] },
      fabricDetails
    );

    let eventHandler: (
      eventType: string,
      data: Record<string, unknown>
    ) => void = () => undefined;

    const adapter: ESPRMNeoMatterCommissioningAdaptorInterface = {
      generateCSR: jest.fn(),
      startEcosystemCommissioning: jest.fn(async (_qr, _fabric, onEvent) => {
        eventHandler = onEvent as unknown as typeof eventHandler;
        return mockCleanup;
      }),
      postMessage: jest.fn().mockResolvedValue(undefined),
    };
    ESPRMNeoMatterBase.setMatterCommissioningAdaptor(adapter);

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

    eventHandler(MatterPostMessageTypes.RMNEO_MATTER_ATTESTATION_DATA, {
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
  test("should emit a terminal success when HeadlessJS already confirmed the node", async () => {
    const fabric = new ESPRMNeoFabric(
      { groupId: "g1", groupName: "Home", nodeIds: [], subgroups: [] },
      fabricDetails
    );

    let eventHandler: (
      eventType: string,
      data: Record<string, unknown>
    ) => void = () => undefined;

    const adapter: ESPRMNeoMatterCommissioningAdaptorInterface = {
      generateCSR: jest.fn(),
      startEcosystemCommissioning: jest.fn(async (_qr, _fabric, onEvent) => {
        eventHandler = onEvent as unknown as typeof eventHandler;
        return mockCleanup;
      }),
      postMessage: jest.fn().mockResolvedValue(undefined),
    };
    ESPRMNeoMatterBase.setMatterCommissioningAdaptor(adapter);

    jest.spyOn(fabric, "getFabricDetails").mockResolvedValue(fabricDetails);
    jest.spyOn(fabric, "initiateNodeAssociation").mockResolvedValue({
      request_id: "req-1",
      challenge: "challenge-hex",
    });
    const confirmSpy = jest.spyOn(fabric, "confirmUserNodeMappingWithRetry");

    const onProgress = jest.fn();
    await fabric.startCommissioning(mockQRCode, onProgress);

    // Native owns the run, so this holds until the terminal event lands.
    expect(onProgress).toHaveBeenLastCalledWith({
      status: ESPCommissioningResponseStatus.ON_PROGRESS,
      description: ESPCommissioningProgressMessages.COMMISSIONING_IN_PROGRESS,
    });

    eventHandler(MatterPostMessageTypes.COMMISSIONING_COMPLETE, {
      source: "HEADLESS_JS",
      status: MatterStatusTypes.SUCCESS,
      requestId: "req-1",
    });

    await new Promise((resolve) => setImmediate(resolve));

    expect(onProgress).toHaveBeenLastCalledWith({
      status: ESPCommissioningResponseStatus.SUCCESS,
      description: ESPCommissioningProgressMessages.NODE_CONFIRMED,
    });
    expect(confirmSpy).not.toHaveBeenCalled();
  });
  // The endpoint-0 probe calls mirror firmware pure because it exposes no
  // RainMaker cluster, so the confirmation response must carry the verdict
  // reconciled against the cloud's ids instead. iOS has no other source.
  describe("pure-vs-hybrid verdict on the confirmation response", () => {
    const startWithVerifyIds = async (
      neoNodeId: string,
      matterNodeId: string
    ) => {
      const fabric = new ESPRMNeoFabric(
        { groupId: "g1", groupName: "Home", nodeIds: [], subgroups: [] },
        fabricDetails
      );

      let eventHandler: (
        eventType: string,
        data: Record<string, unknown>
      ) => void = () => undefined;

      const adapter: ESPRMNeoMatterCommissioningAdaptorInterface = {
        generateCSR: jest.fn(),
        startEcosystemCommissioning: jest.fn(async (_qr, _fabric, onEvent) => {
          eventHandler = onEvent as unknown as typeof eventHandler;
          return mockCleanup;
        }),
        postMessage: jest.fn().mockResolvedValue(undefined),
      };
      ESPRMNeoMatterBase.setMatterCommissioningAdaptor(adapter);

      jest.spyOn(fabric, "getFabricDetails").mockResolvedValue(fabricDetails);
      jest.spyOn(fabric, "initiateNodeAssociation").mockResolvedValue({
        request_id: "req-1",
        challenge: "challenge-hex",
      });
      jest.spyOn(fabric, "addNodeToMatterFabric").mockResolvedValue({
        node_id: neoNodeId,
        matter_node_id: matterNodeId,
        noc: "device-noc",
      });

      await fabric.startCommissioning(mockQRCode, jest.fn());

      // Carries the /verify ids into commissioning state.
      eventHandler(MatterPostMessageTypes.RMNEO_MATTER_ATTESTATION_DATA, {
        requestId: "req-1",
        nocsrElements: "nocsr",
        attestationChallenge: "challenge-hex",
        attestationSignature: "signature",
      });
      await new Promise((resolve) => setImmediate(resolve));

      // Mirror firmware: metadata carries no `isRainmaker`, so the probe alone
      // would call this pure whichever kind of node it really is.
      eventHandler(MatterPostMessageTypes.COMMISSIONING_CONFIRMATION_REQUEST, {
        metadata: { Matter: { deviceName: "Light" } },
      });
      await new Promise((resolve) => setImmediate(resolve));

      return adapter;
    };

    test("reports a hybrid when the cloud minted a distinct RainMaker id", async () => {
      const adapter = await startWithVerifyIds("node-1", "matter-1");

      expect(adapter.postMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          type: MatterPostMessageTypes.COMMISSIONING_CONFIRMATION_RESPONSE,
          data: expect.objectContaining({
            isRainmakerNode: true,
            neoNodeId: "node-1",
          }),
        })
      );
    });

    test("reports pure Matter when both ids are the same node", async () => {
      const adapter = await startWithVerifyIds("matter-1", "matter-1");

      expect(adapter.postMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          type: MatterPostMessageTypes.COMMISSIONING_CONFIRMATION_RESPONSE,
          data: expect.objectContaining({
            isRainmakerNode: false,
            neoNodeId: "matter-1",
          }),
        })
      );
    });
  });
});
