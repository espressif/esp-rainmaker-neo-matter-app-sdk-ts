/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGBase, Logger } from "@espressif/rmng-base-sdk";
import type {
  ESPRMNGMatterBaseConfig,
  ESPRMNGMatterAdapterInterface,
} from "./types/input";
import type { ESPRMNGMatterControlAdapterInterface } from "./services/ESPRMNGMatterTransport/ESPRMNGMatterControlAdapterInterface";
import { ESPRMNGMatterValidationError } from "./utils/error/ESPRMNGMatterValidationError";
import {
  MatterValidationErrorCodes,
  MatterAdapterError,
  MatterSubscriptionChannelIds,
  GLOBAL_CHANNEL_ORDER,
  MatterBaseErrorMessages,
} from "./utils/constants";
import { MatterSubscriptionChannel } from "./services/ESPRMNGMatterSubscriptionChannel";
import { buildESPRMNGMatterNode as buildESPRMNGMatterNodeImpl } from "./ESPRMNGMatterNode";
import type {
  ESPRMNGMatterNodeInput,
  ESPRMNGMatterNodeBuildOptions,
  ESPRMNGMatterNodePayload,
} from "./types/ESPRMNGMatterNode";
import { findFabricIdForNode } from "./utils/helpers/matterBase";

const logger = new Logger("ESPRMNGMatterBase");

/**
 * Matter-specific configuration for the ESP Rainmaker NG Matter SDK.
 * Same file structure and pattern as Rainmaker Matter SDK (ESPRMNGMatterBase):
 * adapters and config in types/input, control adapter in services/ESPRMNGMatterTransport.
 * Does not extend ESPRMNGBase (base has private constructor).
 */
export class ESPRMNGMatterBase {
  static ESPRMNGMatterAdapter: ESPRMNGMatterAdapterInterface | null | undefined;
  static ESPRMNGMatterControlAdapter: ESPRMNGMatterControlAdapterInterface | null | undefined;
  static matterVendorId: string;
  private static matterSubscriptionChannel?: MatterSubscriptionChannel;

  /** Transport key for Matter local control (for future transport order). */
  static readonly MATTER_LOCAL_TRANSPORT_KEY = "matter_local";
  /** Subscription key for Matter local attribute subscriptions. */
  static readonly MATTER_LOCAL_SUBSCRIPTION_KEY = "matter_local";
  /** Subscription channel ID for Matter attribute updates. */
  static readonly MATTER_SUBSCRIPTION_CHANNEL_ID = MatterSubscriptionChannelIds.MATTER;

  /**
   * Configures the Matter SDK with vendor ID, adapters, and optional subscription adapter.
   * Delegates base initialization to ESPRMNGBase.init().
   *
   * @param config - Matter base config (matterVendorId required; adapters optional).
   * @throws ESPRMNGMatterValidationError when matterVendorId is missing or empty.
   */
  public static configure(config: ESPRMNGMatterBaseConfig): void {
    logger.debug("configure called");
    if (!config.matterVendorId || config.matterVendorId.trim() === "") {
      throw new ESPRMNGMatterValidationError(
        MatterValidationErrorCodes.MISSING_MATTER_VENDOR_ID
      );
    }
    ESPRMNGMatterBase.matterVendorId = config.matterVendorId;

    if (config.matterAdapter !== undefined) {
      ESPRMNGMatterBase.ESPRMNGMatterAdapter = config.matterAdapter;
    }
    if (config.matterControlAdapter !== undefined) {
      ESPRMNGMatterBase.ESPRMNGMatterControlAdapter = config.matterControlAdapter;
    }
    if (config.matterSubscriptionAdapter !== undefined) {
      ESPRMNGMatterBase.matterSubscriptionChannel = new MatterSubscriptionChannel(
        config.matterSubscriptionAdapter,
        (nodeId) => ESPRMNGMatterBase.getFabricIdForNode(nodeId)
      );
    }

    ESPRMNGBase.init(config);
  }

  /**
   * Sets or clears the Matter adapter used for CSR generation and commissioning.
   *
   * @param adapter - Matter adapter instance, or null/undefined to clear.
   */
  public static setMatterAdapter(
    adapter: ESPRMNGMatterAdapterInterface | null | undefined
  ): void {
    ESPRMNGMatterBase.ESPRMNGMatterAdapter = adapter;
  }

  /**
   * Ensures the Matter adapter is configured and has generateCSR.
   * Call before commissioning operations that require the adapter.
   *
   * @throws Error when adapter is null/undefined or lacks generateCSR.
   */
  public static requireMatterAdapter(): void {
    if (
      ESPRMNGMatterBase.ESPRMNGMatterAdapter == null ||
      typeof ESPRMNGMatterBase.ESPRMNGMatterAdapter.generateCSR !== "function"
    ) {
      throw new Error(MatterAdapterError.NOT_CONFIGURED);
    }
  }

  /**
   * Initializes the Matter subscription channel and registers it with the base subscription manager.
   * Call after configure() when matterSubscriptionAdapter is provided.
   * No-op if no subscription channel was configured.
   *
   * @returns Promise that resolves when registration is complete (or immediately if not applicable).
   */
  public static async initializeMatterSubscription(): Promise<void> {
    if (!ESPRMNGMatterBase.matterSubscriptionChannel) return;
    const subscriptionManager = ESPRMNGBase.subscriptionManager;
    if (
      !subscriptionManager
        .getRegisteredChannels()
        .includes(ESPRMNGMatterBase.MATTER_SUBSCRIPTION_CHANNEL_ID)
    ) {
      await subscriptionManager.registerChannel(
        ESPRMNGMatterBase.matterSubscriptionChannel
      );
      subscriptionManager.setGlobalChannelOrder([...GLOBAL_CHANNEL_ORDER]);
    }
  }

  /**
   * Resolves the fabric ID for a node by finding the Matter fabric that contains it.
   * Searches user's fabrics (including subgroups) for the node.
   *
   * @param nodeId - Node ID to resolve.
   * @returns Promise resolving to the fabric_id of the fabric containing the node.
   * @throws Error when user is not logged in or node is not found in any fabric.
   */
  public static async getFabricIdForNode(nodeId: string): Promise<string> {
    const auth = ESPRMNGBase.getAuthInstance();
    const user = await auth.getLoggedInUser();
    if (!user) throw new Error(MatterBaseErrorMessages.USER_NOT_LOGGED_IN);
    const { fabrics } = await user.getGroupsAndFabrics();
    return findFabricIdForNode(fabrics, nodeId);
  }

  /**
   * Returns the configured Matter subscription channel, if any.
   *
   * @returns MatterSubscriptionChannel instance or undefined when not configured.
   */
  public static getMatterSubscriptionChannel(): MatterSubscriptionChannel | undefined {
    return ESPRMNGMatterBase.matterSubscriptionChannel;
  }

  /**
   * Builds an ESP RM Matter node payload from an RMNG node (endpoints or Matter metadata).
   * The app should attach node-level operations and then construct ESPCDFNode:
   * new ESPCDFNode({ ...payload, operations }).
   *
   * @param node - RMNG node input (endpoints or Matter metadata).
   * @param options - Build options (e.g. fabricId, transport).
   * @returns ESPRMNGMatterNodePayload for constructing ESPCDFNode.
   */
  public static buildESPRMNGMatterNode(
    node: ESPRMNGMatterNodeInput,
    options: ESPRMNGMatterNodeBuildOptions
  ): ESPRMNGMatterNodePayload {
    return buildESPRMNGMatterNodeImpl(node, options);
  }
}
