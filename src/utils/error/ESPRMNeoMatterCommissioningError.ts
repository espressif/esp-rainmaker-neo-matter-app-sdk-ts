/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPBaseError } from "@espressif/rainmaker-neo-base-sdk";
import { MatterErrorLabels } from "../constants";
import { matterCommissioningErrorMessages } from "./errorMessages";

export class ESPRMNeoMatterCommissioningError extends ESPBaseError {
  constructor(code: keyof typeof matterCommissioningErrorMessages) {
    super(
      MatterErrorLabels.ESPRMNeoMatterCommissioningError,
      code,
      matterCommissioningErrorMessages,
      "Matter commissioning error."
    );
  }
}
