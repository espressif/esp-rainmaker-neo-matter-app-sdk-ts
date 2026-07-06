/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

describe("[Unit Test]: ESPRMNGUser - EventSubscriptionModel", () => {
  function setupPatchedUser() {
    jest.resetModules();

    const { ESPRMNGUser } = require("@espressif/rmng-base-sdk");
    const parentSubscribe = jest.fn();
    const parentUnsubscribe = jest.fn();
    const parentTrigger = jest.fn();
    const parentRemoveAllCallbacks = jest.fn();

    ESPRMNGUser.prototype.subscribe = parentSubscribe;
    ESPRMNGUser.prototype.unsubscribe = parentUnsubscribe;
    ESPRMNGUser.prototype.trigger = parentTrigger;
    ESPRMNGUser.prototype.removeAllCallbacks = parentRemoveAllCallbacks;

    const { ESPRMNGMatterBase } = require("../../src/ESPRMNGMatterBase");
    const { ESPRMNGMatterEventType } = require("../../src/types/subscription");

    const discoveryCleanup = jest.fn();
    const lostCleanup = jest.fn();

    const adapter = {
      startDiscovery: jest.fn().mockResolvedValue(discoveryCleanup),
      addLostListener: jest.fn().mockResolvedValue(lostCleanup),
      stopDiscoveryForType: jest.fn().mockResolvedValue(undefined),
      stopDiscovery: jest.fn().mockResolvedValue(undefined),
    };

    ESPRMNGMatterBase.ESPRMNGMatterLocalDiscoveryAdapter = adapter;

    require("../../src/methods/ESPRMNGUser/EventSubscriptionModel");

    const user = Object.create(ESPRMNGUser.prototype) as {
      eventCallbacks: Record<string, unknown>;
      subscribe: Function;
      unsubscribe: Function;
      removeAllCallbacks: Function;
    };
    user.eventCallbacks = {};

    return {
      user,
      adapter,
      parentSubscribe,
      parentUnsubscribe,
      parentTrigger,
      parentRemoveAllCallbacks,
      ESPRMNGMatterEventType,
      discoveryCleanup,
      lostCleanup,
    };
  }

  test("forwards non-Matter subscribe to parent method", () => {
    const { user, parentSubscribe } = setupPatchedUser();
    const cb = jest.fn();

    user.subscribe("com.example.custom", cb);

    expect(parentSubscribe).toHaveBeenCalledTimes(1);
    expect(parentSubscribe).toHaveBeenCalledWith("com.example.custom", cb, undefined);
  });

  test("starts discovery once for repeated localDiscovery subscribe", async () => {
    const { user, adapter, ESPRMNGMatterEventType } = setupPatchedUser();
    const cb1 = jest.fn();
    const cb2 = jest.fn();

    user.subscribe(ESPRMNGMatterEventType.matterLocalDiscovery, cb1);
    user.subscribe(ESPRMNGMatterEventType.matterLocalDiscovery, cb2);

    expect(adapter.startDiscovery).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    expect(adapter.startDiscovery).toHaveBeenCalledTimes(1);
  });

  test("stops discovery when all Matter callbacks are removed", async () => {
    const { user, adapter, ESPRMNGMatterEventType } = setupPatchedUser();
    const cb = jest.fn();

    user.subscribe(ESPRMNGMatterEventType.matterLocalDiscovery, cb);
    await Promise.resolve();

    user.unsubscribe(ESPRMNGMatterEventType.matterLocalDiscovery, cb);

    expect(adapter.stopDiscoveryForType).toHaveBeenCalledWith("_matter._tcp.");
  });
});
