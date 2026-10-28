/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPBaseError } from "@espressif/rainmaker-neo-base-sdk";
import { MatterErrorLabels } from "../constants";
import { matterFabricErrorMessages } from "./errorMessages";

export class ESPRMNeoMatterFabricError extends ESPBaseError {
  constructor(code: keyof typeof matterFabricErrorMessages) {
    super(
      MatterErrorLabels.ESPRMNeoMatterFabricError,
      code,
      matterFabricErrorMessages,
      "Matter fabric error."
    );
  }
}
