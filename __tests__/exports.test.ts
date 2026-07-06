/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ESPRMNGFabric,
  ESPRMNGMatterBase,
  ESPRMNGMatterCommissioningRequest,
  ESPRMNGMatterDevice,
  ESPRMNGMatterDeviceParam,
  ESPRMNGMatterCommissioningError,
  ESPRMNGMatterFabricError,
  ESPRMNGMatterValidationError,
  ESPRMNGMatterNodeStorage,
  MATTER_NODES_STORAGE_KEY,
  MATTER_PARAM_VALUE_UNKNOWN,
  registerClusterConfig,
  ESPRMNGMatterNode,
  resolveRmngNodeCapabilityContext,
} from "../src";
import * as RootExports from "../src";

describe("[Unit Test]: RMNG Matter SDK Exports", () => {
  test("should export main classes", () => {
    expect(ESPRMNGFabric).toBeDefined();
    expect(ESPRMNGMatterBase).toBeDefined();
    expect(ESPRMNGMatterCommissioningRequest).toBeDefined();
  });

  test("should export error classes", () => {
    expect(ESPRMNGMatterValidationError).toBeDefined();
    expect(ESPRMNGMatterCommissioningError).toBeDefined();
    expect(ESPRMNGMatterFabricError).toBeDefined();

    const validationError = new ESPRMNGMatterValidationError(
      "MISSING_MATTER_VENDOR_ID"
    );
    const commissioningError = new ESPRMNGMatterCommissioningError(
      "INVALID_COMMISSIONING_STATE"
    );
    const fabricError = new ESPRMNGMatterFabricError("FABRIC_NOT_FOUND");

    expect(validationError).toBeInstanceOf(Error);
    expect(commissioningError).toBeInstanceOf(Error);
    expect(fabricError).toBeInstanceOf(Error);

    expect(validationError.message).toContain("Matter Vendor ID");
    expect(commissioningError.message).toContain("commissioning");
    expect(fabricError.message).toContain("fabric");

    expect(validationError.code).toBe("MISSING_MATTER_VENDOR_ID");
    expect(commissioningError.code).toBe("INVALID_COMMISSIONING_STATE");
    expect(fabricError.code).toBe("FABRIC_NOT_FOUND");
  });

  test("should export device/param classes and cluster registry", () => {
    expect(ESPRMNGMatterDevice).toBeDefined();
    expect(ESPRMNGMatterDeviceParam).toBeDefined();
    expect(ESPRMNGMatterNodeStorage).toBeDefined();
    expect(MATTER_NODES_STORAGE_KEY).toBe("espressif.matter.stored_nodes");
    expect(MATTER_PARAM_VALUE_UNKNOWN).toBe("unknown");
    expect(typeof registerClusterConfig).toBe("function");
  });

  test("ESPRMNGMatterBase has basic static API", () => {
    expect("matterVendorId" in ESPRMNGMatterBase).toBe(true);
    expect(typeof ESPRMNGMatterBase.configure).toBe("function");
    expect(typeof ESPRMNGMatterBase.setMatterCommissioningAdaptor).toBe("function");
    expect(typeof ESPRMNGMatterBase.buildESPRMNGMatterNode).toBe("function");
  });

  test("does not export internal transform/build helpers from the root barrel", () => {
    expect(ESPRMNGMatterNode).toBeDefined();
    expect(resolveRmngNodeCapabilityContext).toBeDefined();
    expect((RootExports as { buildNodeConfig?: unknown }).buildNodeConfig).toBeUndefined();
    expect((RootExports as { buildESPRMNGMatterNode?: unknown }).buildESPRMNGMatterNode).toBeUndefined();
    expect((RootExports as { transformGroupNodes?: unknown }).transformGroupNodes).toBeUndefined();
    expect((RootExports as { registerMatterNode?: unknown }).registerMatterNode).toBeUndefined();
  });
});
