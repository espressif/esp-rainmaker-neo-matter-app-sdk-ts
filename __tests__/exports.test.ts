/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ESPRMNGFabric,
  ESPRMNGMatterBase,
  ESPRMNGMatterValidationError,
} from "../src";

describe("[Unit Test]: RMNG Matter SDK Exports", () => {
  test("should export main classes", () => {
    expect(ESPRMNGFabric).toBeDefined();
    expect(ESPRMNGMatterBase).toBeDefined();
  });

  test("should export error classes", () => {
    expect(ESPRMNGMatterValidationError).toBeDefined();
    const err = new ESPRMNGMatterValidationError("MISSING_MATTER_VENDOR_ID");
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toContain("Matter Vendor ID");
  });

  test("ESPRMNGMatterBase has basic static API", () => {
    expect("matterVendorId" in ESPRMNGMatterBase).toBe(true);
    expect(typeof ESPRMNGMatterBase.configure).toBe("function");
    expect(typeof ESPRMNGMatterBase.setMatterAdapter).toBe("function");
  });
});

