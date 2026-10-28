/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ESPRMNeoMatterCommissioningError,
  ESPRMNeoMatterFabricError,
  ESPRMNeoMatterValidationError,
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
    expect(ESPRMNeoMatterValidationError).toBeDefined();
    expect(ESPRMNeoMatterCommissioningError).toBeDefined();
    expect(ESPRMNeoMatterFabricError).toBeDefined();
  });

  test("validation error messages cover all MatterValidationErrorCodes", () => {
    for (const code of Object.values(MatterValidationErrorCodes)) {
      expect(matterValidationErrorMessages[code]).toMatch(
        /^ESPRMNeoMatterValidationError:/
      );
    }
  });

  test("commissioning and fabric error messages cover their code maps", () => {
    for (const code of Object.values(MatterCommissioningErrorCodes)) {
      expect(matterCommissioningErrorMessages[code]).toMatch(
        /^ESPRMNeoMatterCommissioningError:/
      );
    }
    for (const code of Object.values(MatterFabricErrorCodes)) {
      expect(matterFabricErrorMessages[code]).toMatch(
        /^ESPRMNeoMatterFabricError:/
      );
    }
  });

  test("transform error messages cover MatterTransformErrorCodes (warn-only, no class)", () => {
    for (const code of Object.values(MatterTransformErrorCodes)) {
      expect(matterTransformErrorMessages[code]).toMatch(
        /^ESPRMNeoMatterTransformError:/
      );
    }
  });

  test("error classes extend Error and expose code + label", () => {
    const validationError = new ESPRMNeoMatterValidationError("MISSING_CSR");
    const commissioningError = new ESPRMNeoMatterCommissioningError(
      "COMMISSIONING_REQUEST_FAILED"
    );
    const fabricError = new ESPRMNeoMatterFabricError("FABRIC_NOT_FOUND");

    expect(validationError).toBeInstanceOf(Error);
    expect(commissioningError).toBeInstanceOf(Error);
    expect(fabricError).toBeInstanceOf(Error);

    expect(validationError.code).toBe("MISSING_CSR");
    expect(commissioningError.code).toBe("COMMISSIONING_REQUEST_FAILED");
    expect(fabricError.code).toBe("FABRIC_NOT_FOUND");

    expect(validationError.label).toBe("ESPRMNeoMatterValidationError");
    expect(commissioningError.label).toBe("ESPRMNeoMatterCommissioningError");
    expect(fabricError.label).toBe("ESPRMNeoMatterFabricError");
  });
});
