/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNGUser } from "@espressif/rmng-base-sdk";
import { ESPRMNGTriggerMethod, EventModelContext } from "./types";

export function createTriggerHandler(
  user: ESPRMNGUser,
  originalTrigger: ESPRMNGTriggerMethod | undefined,
  context: EventModelContext
): ESPRMNGTriggerMethod {
  return (event, arg): void => {
    if (
      !context.isMatterDiscoveryEvent(event) &&
      typeof originalTrigger === "function"
    ) {
      originalTrigger.call(user, event, arg);
      return;
    }

    context.dispatchCallbacks(user, event, arg);
  };
}
