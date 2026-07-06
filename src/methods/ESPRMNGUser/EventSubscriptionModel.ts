/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGUser } from "@espressif/rmng-base-sdk";
import type { ESPRMNGMatterDiscoveryParamsInterface } from "../../types/io/input";
import { ESPRMNGMatterEventType } from "../../types/subscription";
import { createSubscribeHandler } from "./EventSubscriptionModel/subscribeHandler";
import { createUnsubscribeHandler } from "./EventSubscriptionModel/unsubscribeHandler";
import { createTriggerHandler } from "./EventSubscriptionModel/triggerHandler";
import { createRemoveAllCallbacksHandler } from "./EventSubscriptionModel/removeAllCallbacksHandler";
import {
  ESPRMNGEventCallback,
  ESPRMNGEventCallbackInput,
  OriginalEventMethods,
  ESPRMNGSubscribeMethod,
  ESPRMNGUnsubscribeMethod,
  ESPRMNGTriggerMethod,
  ESPRMNGRemoveAllCallbacksMethod,
} from "./EventSubscriptionModel/types";
import { createEventModelContext } from "../../utils/EventSubscriptionModel";

declare module "@espressif/rmng-base-sdk" {
  interface ESPRMNGUser {
    subscribe(
      event: ESPRMNGMatterEventType | string,
      callback: ESPRMNGEventCallbackInput,
      discoveryConfig?: ESPRMNGMatterDiscoveryParamsInterface
    ): void;

    unsubscribe(
      event: ESPRMNGMatterEventType | string,
      callback?: ESPRMNGEventCallback
    ): void;

    trigger(event: ESPRMNGMatterEventType | string, arg: unknown): void;

    removeAllCallbacks(event?: ESPRMNGMatterEventType | string): void;
  }
}

function installMatterEventSubscriptionModel(): void {
  const context = createEventModelContext();
  const proto = ESPRMNGUser.prototype as ESPRMNGUser & {
    subscribe?: ESPRMNGSubscribeMethod;
    unsubscribe?: ESPRMNGUnsubscribeMethod;
    trigger?: ESPRMNGTriggerMethod;
    removeAllCallbacks?: ESPRMNGRemoveAllCallbacksMethod;
  };

  const originalMethods: OriginalEventMethods = {
    subscribe: proto.subscribe,
    unsubscribe: proto.unsubscribe,
    trigger: proto.trigger,
    removeAllCallbacks: proto.removeAllCallbacks,
  };

  proto.subscribe = function (
    this: ESPRMNGUser,
    event: ESPRMNGMatterEventType | string,
    callback: ESPRMNGEventCallbackInput,
    discoveryConfig?: ESPRMNGMatterDiscoveryParamsInterface
  ): void {
    return createSubscribeHandler(this, originalMethods.subscribe, context)(
      event,
      callback,
      discoveryConfig
    );
  };

  proto.unsubscribe = function (
    this: ESPRMNGUser,
    event: ESPRMNGMatterEventType | string,
    callback?: ESPRMNGEventCallback
  ): void {
    return createUnsubscribeHandler(this, originalMethods.unsubscribe, context)(
      event,
      callback
    );
  };

  proto.trigger = function (
    this: ESPRMNGUser,
    event: ESPRMNGMatterEventType | string,
    arg: unknown
  ): void {
    return createTriggerHandler(this, originalMethods.trigger, context)(
      event,
      arg
    );
  };

  proto.removeAllCallbacks = function (
    this: ESPRMNGUser,
    event?: ESPRMNGMatterEventType | string
  ): void {
    return createRemoveAllCallbacksHandler(
      this,
      originalMethods.removeAllCallbacks,
      context
    )(event);
  };
}

installMatterEventSubscriptionModel();
