/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNGUser } from "@espressif/rmng-base-sdk";
import { ESPRMNGMatterEventType } from "../../../types/subscription";
import {
  ESPRMNGBaseUnsubscribeMethod,
  ESPRMNGUnsubscribeMethod,
  EventModelContext,
} from "./types";

export function createUnsubscribeHandler(
  user: ESPRMNGUser,
  originalUnsubscribe: ESPRMNGBaseUnsubscribeMethod | undefined,
  context: EventModelContext
): ESPRMNGUnsubscribeMethod {
  return (event, callback): void => {
    if (!context.isMatterDiscoveryEvent(event)) {
      if (typeof originalUnsubscribe === "function") {
        originalUnsubscribe.call(user, event);
        return;
      }
      if (callback) {
        context.removeCallback(user, event, callback);
      }
      return;
    }

    if (!callback) {
      return;
    }

    context.removeCallback(user, event, callback);

    const localDiscoveryCount = context.callbackCount(
      user,
      ESPRMNGMatterEventType.matterLocalDiscovery
    );
    const localDiscoveryLostCount = context.callbackCount(
      user,
      ESPRMNGMatterEventType.matterLocalDiscoveryLost
    );

    if (localDiscoveryLostCount === 0) {
      context.stopLostListener(user);
    }

    if (localDiscoveryCount === 0 && localDiscoveryLostCount === 0) {
      context.stopDiscovery(user);
    }
  };
}
