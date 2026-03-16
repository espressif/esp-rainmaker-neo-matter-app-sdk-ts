/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPBaseError } from "@espressif/rmng-base-sdk";
import { matterValidationErrorMessages } from "./errorMessages";

const LABEL = "ESPRMNGMatterValidationError";
const DEFAULT_MESSAGE = "Matter validation error.";

/**
 * Validation error for Matter-specific operations (config, commissioning).
 * Same pattern as Rainmaker Matter SDK's validation error.
 */
export class ESPRMNGMatterValidationError extends ESPBaseError {
  constructor(code: keyof typeof matterValidationErrorMessages) {
    super(
      LABEL,
      code,
      matterValidationErrorMessages,
      DEFAULT_MESSAGE
    );
  }
}
