/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGBase, Logger } from "@espressif/rmng-base-sdk";
import type {
  ESPRMNGMatterBaseConfig,
  ESPRMNGMatterCommissioningAdaptorInterface,
  ESPRMNGMatterLocalDiscoveryAdapterInterface,
} from "./types/io/input";
import type { ESPRMNGMatterControlAdapterInterface } from "./services/ESPRMNGMatterTransport/ESPRMNGMatterControlAdapterInterface";
import { ESPRMNGMatterValidationError } from "./utils/error/ESPRMNGMatterValidationError";
import {
  MatterValidationErrorCodes,
  MatterAdapterError,
  MatterSubscriptionChannelIds,
  GLOBAL_CHANNEL_ORDER,
  MatterBaseErrorMessages,
} from "./utils/constants";
import {
  MatterSubscriptionChannel,
  type ESPRMNGMatterAdapter as ESPRMNGMatterSubscriptionAdapter,
} from "./services/ESPRMNGMatterSubscriptionChannel";
import { buildESPRMNGMatterNode as buildESPRMNGMatterNodeImpl } from "./services/ESPRMNGMatterHelpers/BuildMatterNode";
import type {
  ESPRMNGMatterNodeInput,
  ESPRMNGMatterNodeBuildOptions,
  ESPRMNGMatterNodePayload,
} from "./types/node";
import { registerClusterConfig } from "./config/clusterRegistry";
import { findFabricIdForNode } from "./utils/helpers/matterBase";

const logger = new Logger("ESPRMNGMatterBase");

/**
 * Extended base class for configuring and managing the ESP Rainmaker NG Matter SDK.
 * Extends {@link ESPRMNGBase} with Matter-specific adapter support.
 */
export class ESPRMNGMatterBase extends ESPRMNGBase {
  static ESPRMNGMatterCommissioningAdaptor:
    | ESPRMNGMatterCommissioningAdaptorInterface
    | null
    | undefined;
  static ESPRMNGMatterControlAdapter: ESPRMNGMatterControlAdapterInterface | null | undefined;
  static ESPRMNGMatterSubscriptionAdapter?: ESPRMNGMatterSubscriptionAdapter;
  static ESPRMNGMatterLocalDiscoveryAdapter?: ESPRMNGMatterLocalDiscoveryAdapterInterface;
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
   * Extends the base SDK configuration with Matter-specific adapters.
   *
   * @param config - Matter base config (matterVendorId required; adapters optional).
   * @throws ESPRMNGMatterValidationError when matterVendorId is missing or empty.
   */
  public static configure(config: ESPRMNGMatterBaseConfig): void {
    logger.debug("configure called");
    super.init(config);

    if (!config.matterVendorId || config.matterVendorId.trim() === "") {
      throw new ESPRMNGMatterValidationError(
        MatterValidationErrorCodes.MISSING_MATTER_VENDOR_ID
      );
    }
    ESPRMNGMatterBase.matterVendorId = config.matterVendorId;

    const commissioningAdaptor =
      config.matterCommissioningAdaptor ?? config.matterAdapter;
    if (commissioningAdaptor !== undefined) {
      ESPRMNGMatterBase.ESPRMNGMatterCommissioningAdaptor = commissioningAdaptor;
    }
    if (config.matterControlAdapter !== undefined) {
      ESPRMNGMatterBase.ESPRMNGMatterControlAdapter = config.matterControlAdapter;
    }
    if (config.matterSubscriptionAdapter !== undefined) {
      ESPRMNGMatterBase.ESPRMNGMatterSubscriptionAdapter = config.matterSubscriptionAdapter;
      ESPRMNGMatterBase.matterSubscriptionChannel = new MatterSubscriptionChannel(
        config.matterSubscriptionAdapter,
        (nodeId) => ESPRMNGMatterBase.getFabricIdForNode(nodeId)
      );
    }
    if (config.matterLocalDiscoveryAdapter !== undefined) {
      ESPRMNGMatterBase.ESPRMNGMatterLocalDiscoveryAdapter =
        config.matterLocalDiscoveryAdapter;
    }

    if (config.clusterConfig) {
      registerClusterConfig(config.clusterConfig);
    }
  }

  /**
   * Sets or clears the Matter commissioning adaptor used for CSR generation and commissioning.
   *
   * @param adapter - Matter commissioning adaptor instance, or null/undefined to clear.
   */
  public static setMatterCommissioningAdaptor(
    adapter: ESPRMNGMatterCommissioningAdaptorInterface | null | undefined
  ): void {
    ESPRMNGMatterBase.ESPRMNGMatterCommissioningAdaptor = adapter;
  }

  /**
   * Ensures the Matter commissioning adaptor is configured and has generateCSR.
   * Call before commissioning operations that require the adaptor.
   *
   * @throws Error when adaptor is null/undefined or lacks generateCSR.
   */
  public static requireMatterCommissioningAdaptor(): void {
    if (
      ESPRMNGMatterBase.ESPRMNGMatterCommissioningAdaptor == null ||
      typeof ESPRMNGMatterBase.ESPRMNGMatterCommissioningAdaptor.generateCSR !==
        "function"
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
    const subscriptionManager = ESPRMNGMatterBase.subscriptionManager;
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
    const auth = ESPRMNGMatterBase.getAuthInstance();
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
