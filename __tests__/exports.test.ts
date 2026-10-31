/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ESPRMNeoFabric,
  ESPRMNeoMatterBase,
  ESPRMNeoMatterCommissioningRequest,
  ESPRMNeoMatterCommissioningError,
  ESPRMNeoMatterFabricError,
  ESPRMNeoMatterValidationError,
  MatterValidationErrorCodes,
  MatterCommissioningErrorCodes,
  MatterFabricErrorCodes,
} from "../src";
import * as RootExports from "../src";

describe("[Unit Test]: RMNeo Matter SDK Exports", () => {
  test("should export main classes", () => {
    expect(ESPRMNeoFabric).toBeDefined();
    expect(ESPRMNeoMatterBase).toBeDefined();
    expect(ESPRMNeoMatterCommissioningRequest).toBeDefined();
  });

  test("should export error classes", () => {
    expect(ESPRMNeoMatterValidationError).toBeDefined();
    expect(ESPRMNeoMatterCommissioningError).toBeDefined();
    expect(ESPRMNeoMatterFabricError).toBeDefined();

    const validationError = new ESPRMNeoMatterValidationError(
      "MISSING_MATTER_VENDOR_ID"
    );
    const commissioningError = new ESPRMNeoMatterCommissioningError(
      "INVALID_COMMISSIONING_STATE"
    );
    const fabricError = new ESPRMNeoMatterFabricError("FABRIC_NOT_FOUND");

    expect(validationError).toBeInstanceOf(Error);
    expect(commissioningError).toBeInstanceOf(Error);
    expect(fabricError).toBeInstanceOf(Error);

    expect(validationError.code).toBe("MISSING_MATTER_VENDOR_ID");
    expect(commissioningError.code).toBe("INVALID_COMMISSIONING_STATE");
    expect(fabricError.code).toBe("FABRIC_NOT_FOUND");
  });

  test("should export error code maps", () => {
    expect(MatterValidationErrorCodes).toBeDefined();
    expect(MatterCommissioningErrorCodes).toBeDefined();
    expect(MatterFabricErrorCodes).toBeDefined();
  });

  test("ESPRMNeoMatterBase has basic static API", () => {
    expect(typeof ESPRMNeoMatterBase.configure).toBe("function");
    expect(typeof ESPRMNeoMatterBase.setMatterCommissioningAdaptor).toBe(
      "function"
    );
    expect(typeof ESPRMNeoMatterBase.requireMatterCommissioningAdaptor).toBe(
      "function"
    );
    expect(typeof ESPRMNeoMatterBase.initializeMatterSubscription).toBe(
      "function"
    );
    expect(typeof ESPRMNeoMatterBase.getMatterSubscriptionChannel).toBe(
      "function"
    );
    expect(ESPRMNeoMatterBase.MATTER_SUBSCRIPTION_CHANNEL_ID).toBe("matter");
  });

  test("exports the pure-Matter node surface", () => {
    const exports = RootExports as Record<string, unknown>;
    for (const name of [
      "ESPRMNeoMatterNode",
      "MatterSubscriptionChannel",
      "MatterLocalTransport",
      "isMatterSubscribableNode",
      "registerClusterConfig",
      "setClusterConfig",
      "getClusterConfig",
      "clearClusterConfig",
      "getClusterRegistryEntry",
      "encodeClusterParamValue",
      "MATTER_PARAM_VALUE_UNKNOWN",
      "resolveRmneoNodeCapabilityContext",
      "isRmneoPureMatterCapability",
      "isRmneoHybridMatterCapability",
      "isMatterOperationalHexNodeId",
      "buildMatterNodeConfigPayload",
      "resolveConfirmNodeType",
      "registerMatterNodes",
      "setMatterNodeLocalTransport",
      "clearMatterNodeLocalTransport",
      "hydrateHybridLocalControlFromDevice",
      "attachHybridMatterLocalControlFromDevice",
      "readMatterEndpointTopology",
      "ESPRMNeoMatterNodeType",
      "MATTER_LOCAL_TRANSPORT_KEY",
      "MATTER_CROSS_CLUSTER_INVOKE_MARKER",
      "ESPRMNeoMatterEventType",
    ]) {
      expect(exports[name]).toBeDefined();
    }
  });

  test("fabric prototype carries the pure-Matter methods", () => {
    const proto = ESPRMNeoFabric.prototype as unknown as Record<
      string,
      unknown
    >;
    expect(typeof proto.setNodeConfig).toBe("function");
    expect(typeof proto.getNodeConfig).toBe("function");
    expect(typeof proto.getNodesWithDetails).toBe("function");
    expect(typeof proto.getNodeDetails).toBe("function");
    expect(typeof proto.confirmUserNodeMappingWithRetry).toBe("function");
  });

  test("does not export internal transform/build helpers from the root barrel", () => {
    expect(
      (RootExports as { buildNodeConfig?: unknown }).buildNodeConfig
    ).toBeUndefined();
    expect(
      (RootExports as { transformGroupNodes?: unknown }).transformGroupNodes
    ).toBeUndefined();
    expect(
      (RootExports as { registerMatterNode?: unknown }).registerMatterNode
    ).toBeUndefined();
  });
});
