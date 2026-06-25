/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNGUser } from "@espressif/rmng-base-sdk";
import type { ESPRMNGMatterDiscoveryParamsInterface } from "../../../types/io/input";
import { ESPRMNGMatterEventType } from "../../../types/subscription";

export type ESPRMNGEventCallback = (arg: unknown) => void;
export type ESPRMNGEventCallbackInput =
  | ESPRMNGEventCallback
  | ESPRMNGEventCallback[];

export type ESPRMNGSubscribeMethod = (
  event: ESPRMNGMatterEventType | string,
  callback: ESPRMNGEventCallbackInput,
  discoveryConfig?: ESPRMNGMatterDiscoveryParamsInterface
) => void;

export type ESPRMNGUnsubscribeMethod = (
  event: ESPRMNGMatterEventType | string,
  callback?: ESPRMNGEventCallback
) => void;

export type ESPRMNGBaseUnsubscribeMethod = (
  event: ESPRMNGMatterEventType | string
) => void;

export type ESPRMNGTriggerMethod = (
  event: ESPRMNGMatterEventType | string,
  arg: unknown
) => void;

export type ESPRMNGRemoveAllCallbacksMethod = (
  event?: ESPRMNGMatterEventType | string
) => void;

export interface OriginalEventMethods {
  subscribe: ESPRMNGSubscribeMethod | undefined;
  unsubscribe: ESPRMNGBaseUnsubscribeMethod | undefined;
  trigger: ESPRMNGTriggerMethod | undefined;
  removeAllCallbacks: ESPRMNGRemoveAllCallbacksMethod | undefined;
}

export interface MatterDiscoveryState {
  cleanupDiscovery: (() => void) | null;
  cleanupLostListener: (() => void) | null;
  pendingDiscoveryStart: Promise<void> | null;
  discoveryParams: ESPRMNGMatterDiscoveryParamsInterface;
}

export interface ESPRMNGUserWithMatterState extends ESPRMNGUser {
  __matterDiscoveryState?: MatterDiscoveryState;
}

export interface EventModelContext {
  isMatterDiscoveryEvent(event: string): boolean;
  addCallbacks(
    user: ESPRMNGUser,
    event: string,
    callbackInput: ESPRMNGEventCallbackInput
  ): void;
  removeCallback(
    user: ESPRMNGUser,
    event: string,
    callback: ESPRMNGEventCallback
  ): void;
  callbackCount(user: ESPRMNGUser, event: string): number;
  dispatchCallbacks(user: ESPRMNGUser, event: string, arg: unknown): void;
  setDiscoveryParams(
    user: ESPRMNGUser,
    discoveryConfig?: ESPRMNGMatterDiscoveryParamsInterface
  ): void;
  ensureDiscoveryStarted(user: ESPRMNGUser): void;
  ensureLostListener(user: ESPRMNGUser): void;
  stopDiscovery(user: ESPRMNGUser): void;
  stopLostListener(user: ESPRMNGUser): void;
}
