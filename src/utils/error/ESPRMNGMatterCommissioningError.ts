/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPBaseError } from "@espressif/rmng-base-sdk";
import { MatterErrorLabels } from "../constants";
import { matterCommissioningErrorMessages } from "./errorMessages";

export class ESPRMNGMatterCommissioningError extends ESPBaseError {
  constructor(code: keyof typeof matterCommissioningErrorMessages) {
    super(
      MatterErrorLabels.ESPRMNGMatterCommissioningError,
      code,
      matterCommissioningErrorMessages,
      "Matter commissioning error."
    );
  }
}
