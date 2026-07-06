/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ESPRMNGMatterCommissioningError,
  ESPRMNGMatterFabricError,
  ESPRMNGMatterValidationError,
  MatterCommissioningErrorCodes,
  MatterFabricErrorCodes,
  MatterTransformErrorCodes,
  MatterValidationErrorCodes,
} from "../../src";
import {
  matterCommissioningErrorMessages,
  matterFabricErrorMessages,
  matterTransformErrorMessages,
  matterValidationErrorMessages,
} from "../../src/utils/error/errorMessages";

describe("[Unit Test]: error module inventory (RainMaker parity)", () => {
  test("exports three Matter error classes from package entry", () => {
    expect(ESPRMNGMatterValidationError).toBeDefined();
    expect(ESPRMNGMatterCommissioningError).toBeDefined();
    expect(ESPRMNGMatterFabricError).toBeDefined();
  });

  test("validation error messages cover all MatterValidationErrorCodes", () => {
    for (const code of Object.values(MatterValidationErrorCodes)) {
      expect(matterValidationErrorMessages[code]).toMatch(
        /^ESPRMNGMatterValidationError:/
      );
    }
  });

  test("commissioning and fabric error messages cover their code maps", () => {
    for (const code of Object.values(MatterCommissioningErrorCodes)) {
      expect(matterCommissioningErrorMessages[code]).toMatch(
        /^ESPRMNGMatterCommissioningError:/
      );
    }
    for (const code of Object.values(MatterFabricErrorCodes)) {
      expect(matterFabricErrorMessages[code]).toMatch(
        /^ESPRMNGMatterFabricError:/
      );
    }
  });

  test("transform error messages cover MatterTransformErrorCodes (warn-only, no class)", () => {
    for (const code of Object.values(MatterTransformErrorCodes)) {
      expect(matterTransformErrorMessages[code]).toMatch(
        /^ESPRMNGMatterTransformError:/
      );
    }
  });

  test("error classes extend Error and expose code + label", () => {
    const validationError = new ESPRMNGMatterValidationError("MISSING_CSR");
    const commissioningError = new ESPRMNGMatterCommissioningError(
      "COMMISSIONING_REQUEST_FAILED"
    );
    const fabricError = new ESPRMNGMatterFabricError("FABRIC_NOT_FOUND");

    expect(validationError).toBeInstanceOf(Error);
    expect(commissioningError).toBeInstanceOf(Error);
    expect(fabricError).toBeInstanceOf(Error);

    expect(validationError.code).toBe("MISSING_CSR");
    expect(commissioningError.code).toBe("COMMISSIONING_REQUEST_FAILED");
    expect(fabricError.code).toBe("FABRIC_NOT_FOUND");

    expect(validationError.label).toBe("ESPRMNGMatterValidationError");
    expect(commissioningError.label).toBe("ESPRMNGMatterCommissioningError");
    expect(fabricError.label).toBe("ESPRMNGMatterFabricError");
  });
});
