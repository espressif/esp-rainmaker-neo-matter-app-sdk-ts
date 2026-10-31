/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPBaseError } from "@espressif/rainmaker-neo-base-sdk";
import { MatterErrorLabels } from "../constants";
import { matterValidationErrorMessages } from "./errorMessages";

/**
 * Validation error for Matter-specific operations (config, commissioning).
 */
export class ESPRMNeoMatterValidationError extends ESPBaseError {
  constructor(code: keyof typeof matterValidationErrorMessages) {
    super(
      MatterErrorLabels.ESPRMNeoMatterValidationError,
      code,
      matterValidationErrorMessages,
      "Matter validation error."
    );
  }
}
