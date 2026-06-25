/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNGUser } from "@espressif/rmng-base-sdk";
import { ESPRMNGMatterEventType } from "../../../types/subscription";
import { ESPRMNGRemoveAllCallbacksMethod, EventModelContext } from "./types";

export function createRemoveAllCallbacksHandler(
  user: ESPRMNGUser,
  originalRemoveAllCallbacks: ESPRMNGRemoveAllCallbacksMethod | undefined,
  context: EventModelContext
): ESPRMNGRemoveAllCallbacksMethod {
  return (event): void => {
    if (event && !context.isMatterDiscoveryEvent(event)) {
      if (typeof originalRemoveAllCallbacks === "function") {
        originalRemoveAllCallbacks.call(user, event);
        return;
      }
      delete (user as ESPRMNGUser & { eventCallbacks: Record<string, unknown[]> })
        .eventCallbacks[event];
      return;
    }

    if (!event) {
      context.stopDiscovery(user);
      if (typeof originalRemoveAllCallbacks === "function") {
        originalRemoveAllCallbacks.call(user);
        return;
      }
      (user as ESPRMNGUser & { eventCallbacks: Record<string, unknown[]> }).eventCallbacks =
        {};
      return;
    }

    delete (user as ESPRMNGUser & { eventCallbacks: Record<string, unknown[]> })
      .eventCallbacks[event];

    if (
      context.callbackCount(user, ESPRMNGMatterEventType.matterLocalDiscovery) === 0 &&
      context.callbackCount(user, ESPRMNGMatterEventType.matterLocalDiscoveryLost) === 0
    ) {
      context.stopDiscovery(user);
      return;
    }

    if (
      event === ESPRMNGMatterEventType.matterLocalDiscoveryLost &&
      context.callbackCount(user, ESPRMNGMatterEventType.matterLocalDiscoveryLost) === 0
    ) {
      context.stopLostListener(user);
    }
  };
}
