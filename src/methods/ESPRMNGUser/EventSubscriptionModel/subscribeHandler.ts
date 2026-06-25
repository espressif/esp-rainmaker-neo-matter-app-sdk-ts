/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNGUser } from "@espressif/rmng-base-sdk";
import type { ESPRMNGMatterDiscoveryParamsInterface } from "../../../types/io/input";
import { ESPRMNGMatterEventType } from "../../../types/subscription";
import {
  ESPRMNGEventCallbackInput,
  ESPRMNGSubscribeMethod,
  EventModelContext,
} from "./types";

export function createSubscribeHandler(
  user: ESPRMNGUser,
  originalSubscribe: ESPRMNGSubscribeMethod | undefined,
  context: EventModelContext
): ESPRMNGSubscribeMethod {
  return (
    event: ESPRMNGMatterEventType | string,
    callback: ESPRMNGEventCallbackInput,
    discoveryConfig?: ESPRMNGMatterDiscoveryParamsInterface
  ): void => {
    if (!context.isMatterDiscoveryEvent(event)) {
      if (typeof originalSubscribe === "function") {
        originalSubscribe.call(user, event, callback, discoveryConfig);
        return;
      }
      context.addCallbacks(user, event, callback);
      return;
    }

    context.setDiscoveryParams(user, discoveryConfig);
    context.addCallbacks(user, event, callback);
    context.ensureDiscoveryStarted(user);

    if (event === ESPRMNGMatterEventType.matterLocalDiscoveryLost) {
      context.ensureLostListener(user);
    }
  };
}
