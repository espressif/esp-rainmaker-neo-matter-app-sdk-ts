/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNGUser } from "@espressif/rmng-base-sdk";
import { Logger } from "@espressif/rmng-base-sdk";
import { ESPRMNGMatterBase } from "../ESPRMNGMatterBase";
import type { ESPRMNGMatterDiscoveryParamsInterface } from "../types/io/input";
import { ESPRMNGMatterEventType } from "../types/subscription";
import {
  updateMatterNodeFromDiscoveryPayload,
  updateMatterNodeFromLostPayload,
} from "../services/ESPRMNGMatterHelpers/MatterNodeRegistry";
import { MatterDiscoveryDefaults } from "./constants";
import {
  ESPRMNGUserWithMatterState,
  EventModelContext,
  ESPRMNGEventCallbackInput,
  ESPRMNGEventCallback,
  MatterDiscoveryState,
} from "../methods/ESPRMNGUser/EventSubscriptionModel/types";

const logger = new Logger("MatterDiscovery");

export function normalizeDiscoveryParams(
  params?: ESPRMNGMatterDiscoveryParamsInterface
): ESPRMNGMatterDiscoveryParamsInterface {
  return {
    serviceType: params?.serviceType ?? MatterDiscoveryDefaults.SERVICE_TYPE,
    domain: params?.domain ?? MatterDiscoveryDefaults.DOMAIN,
  };
}

function getMatterDiscoveryState(user: ESPRMNGUser): MatterDiscoveryState {
  const userWithState = user as ESPRMNGUserWithMatterState;
  if (!userWithState.__matterDiscoveryState) {
    userWithState.__matterDiscoveryState = {
      cleanupDiscovery: null,
      cleanupLostListener: null,
      pendingDiscoveryStart: null,
      discoveryParams: normalizeDiscoveryParams(),
    };
  }
  return userWithState.__matterDiscoveryState;
}

function isMatterDiscoveryEvent(event: string): boolean {
  return (
    event === ESPRMNGMatterEventType.matterLocalDiscovery ||
    event === ESPRMNGMatterEventType.matterLocalDiscoveryLost
  );
}

function normalizeCallbacks(
  input: ESPRMNGEventCallbackInput
): ESPRMNGEventCallback[] {
  return Array.isArray(input) ? input : [input];
}

/**
 * Single typed accessor for the user's event-callback registry. Localizes the
 * one cast that reaches into base ESPRMNGUser storage.
 */
function getEventCallbacks(
  user: ESPRMNGUser
): Record<string, ESPRMNGEventCallback[]> {
  return (
    user as ESPRMNGUser & {
      eventCallbacks: Record<string, ESPRMNGEventCallback[]>;
    }
  ).eventCallbacks;
}

function addEventCallbacks(
  user: ESPRMNGUser,
  event: string,
  callbackInput: ESPRMNGEventCallbackInput
): void {
  const eventCallbacks = getEventCallbacks(user);
  if (!eventCallbacks[event]) {
    eventCallbacks[event] = [];
  }
  eventCallbacks[event].push(...normalizeCallbacks(callbackInput));
}

function removeEventCallback(
  user: ESPRMNGUser,
  event: string,
  callback: ESPRMNGEventCallback
): void {
  const eventCallbacks = getEventCallbacks(user);
  if (!eventCallbacks[event]) {
    return;
  }
  eventCallbacks[event] = eventCallbacks[event].filter(
    (registeredCallback) => registeredCallback !== callback
  );
}

function getCallbackCount(user: ESPRMNGUser, event: string): number {
  return getEventCallbacks(user)[event]?.length ?? 0;
}

function dispatchEventCallbacks(
  user: ESPRMNGUser,
  event: string,
  arg: unknown
): void {
  getEventCallbacks(user)[event]?.forEach((callback) => callback(arg));
}

function setUserDiscoveryParams(
  user: ESPRMNGUser,
  discoveryConfig?: ESPRMNGMatterDiscoveryParamsInterface
): void {
  if (!discoveryConfig) {
    return;
  }
  const state = getMatterDiscoveryState(user);
  state.discoveryParams = normalizeDiscoveryParams(discoveryConfig);
}

function ensureUserDiscoveryStarted(user: ESPRMNGUser): void {
  const adapter = ESPRMNGMatterBase.ESPRMNGMatterLocalDiscoveryAdapter;
  if (!adapter) {
    return;
  }
  const state = getMatterDiscoveryState(user);
  if (state.cleanupDiscovery || state.pendingDiscoveryStart) {
    return;
  }

  state.pendingDiscoveryStart = Promise.resolve(
    adapter.startDiscovery(
      (rawData: Record<string, unknown>) => {
        user.trigger(
          ESPRMNGMatterEventType.matterLocalDiscovery,
          updateMatterNodeFromDiscoveryPayload(rawData)
        );
      },
      state.discoveryParams
    )
  )
    .then((cleanup) => {
      state.cleanupDiscovery = typeof cleanup === "function" ? cleanup : null;
      state.pendingDiscoveryStart = null;
    })
    .catch((error) => {
      state.cleanupDiscovery = null;
      state.pendingDiscoveryStart = null;
      logger.error("Failed to start discovery:", error);
    });
}

function ensureUserLostListener(user: ESPRMNGUser): void {
  const adapter = ESPRMNGMatterBase.ESPRMNGMatterLocalDiscoveryAdapter;
  if (!adapter?.addLostListener) {
    return;
  }
  const state = getMatterDiscoveryState(user);
  if (state.cleanupLostListener) {
    return;
  }

  void Promise.resolve(
    adapter.addLostListener(
      (rawData: Record<string, unknown>) => {
        user.trigger(
          ESPRMNGMatterEventType.matterLocalDiscoveryLost,
          updateMatterNodeFromLostPayload(rawData)
        );
      },
      state.discoveryParams
    )
  )
    .then((cleanup) => {
      state.cleanupLostListener = typeof cleanup === "function" ? cleanup : null;
    })
    .catch((error) => {
      logger.error("Failed to register lost listener:", error);
    });
}

function stopUserLostListener(user: ESPRMNGUser): void {
  const state = getMatterDiscoveryState(user);
  state.cleanupLostListener?.();
  state.cleanupLostListener = null;
}

function stopUserDiscovery(user: ESPRMNGUser): void {
  const state = getMatterDiscoveryState(user);
  const adapter = ESPRMNGMatterBase.ESPRMNGMatterLocalDiscoveryAdapter;
  const { serviceType } = state.discoveryParams;

  state.cleanupDiscovery?.();
  state.cleanupLostListener?.();
  state.cleanupDiscovery = null;
  state.cleanupLostListener = null;
  state.pendingDiscoveryStart = null;

  if (!adapter) {
    return;
  }
  if (adapter.stopDiscoveryForType) {
    void Promise.resolve(adapter.stopDiscoveryForType(serviceType)).catch((error) => {
      logger.error("Failed to stop discovery type:", error);
    });
    return;
  }
  if (adapter.stopDiscovery) {
    void Promise.resolve(adapter.stopDiscovery()).catch((error) => {
      logger.error("Failed to stop discovery:", error);
    });
  }
}

export function createEventModelContext(): EventModelContext {
  return {
    isMatterDiscoveryEvent,
    addCallbacks: addEventCallbacks,
    removeCallback: removeEventCallback,
    callbackCount: getCallbackCount,
    dispatchCallbacks: dispatchEventCallbacks,
    setDiscoveryParams: setUserDiscoveryParams,
    ensureDiscoveryStarted: ensureUserDiscoveryStarted,
    ensureLostListener: ensureUserLostListener,
    stopLostListener: stopUserLostListener,
    stopDiscovery: stopUserDiscovery,
  };
}
