/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoBase, Logger } from "@espressif/rainmaker-neo-base-sdk";
import type {
  ESPRMNeoMatterBaseConfig,
  ESPRMNeoMatterCommissioningAdaptorInterface,
  ESPRMNeoMatterLocalDiscoveryAdapterInterface,
} from "./types/io/input";
import type { ESPRMNeoMatterControlAdapterInterface } from "./services/ESPRMNeoMatterTransport/ESPRMNeoMatterControlAdapterInterface";
import type { ESPRMNeoMatterSubscriptionAdapterInterface } from "./types/subscription";
import { MatterSubscriptionChannel } from "./services/ESPRMNeoMatterSubscriptionChannel/MatterSubscriptionChannel";
import { ESPRMNeoMatterValidationError } from "./utils/error/ESPRMNeoMatterValidationError";
import { registerClusterConfig } from "./config/clusterRegistry";
import {
  getShadowReporter,
  setShadowReporter,
} from "./services/ESPRMNeoMatterHelpers/DerivedShadowRelay";
import {
  MATTER_NODE_CONFIG_DATA_MODEL,
  MatterAdapterError,
  MatterSubscriptionChannelIds,
  MatterValidationErrorCodes,
} from "./utils/constants";

const logger = new Logger("ESPRMNeoMatterBase");

/**
 * Configuration surface for the Matter SDK.
 *
 * Holds the vendor ID and the native adapters (commissioning, control,
 * subscription, discovery) plus the app-supplied cluster registry — and
 * nothing else: no node construction, no network calls, no subscription or
 * transport lifecycle. Those belong to the layers that own them, and mixing
 * them in here is what made the previous implementation reach half the SDK
 * from one class.
 */
export class ESPRMNeoMatterBase extends ESPRMNeoBase {
  static ESPRMNeoMatterCommissioningAdaptor:
    | ESPRMNeoMatterCommissioningAdaptorInterface
    | null
    | undefined;
  /** Native CHIP control bridge (read/write/invoke/subscribe). */
  static ESPRMNeoMatterControlAdapter:
    | ESPRMNeoMatterControlAdapterInterface
    | null
    | undefined;
  /** mDNS discovery bridge for matter_local reachability. */
  static ESPRMNeoMatterLocalDiscoveryAdapter:
    | ESPRMNeoMatterLocalDiscoveryAdapterInterface
    | null
    | undefined;
  /** Platform bridge for Matter attribute subscriptions. */
  static ESPRMNeoMatterSubscriptionAdapter:
    | ESPRMNeoMatterSubscriptionAdapterInterface
    | null
    | undefined;
  static matterVendorId: string;

  /** Pure Matter nodes get a derived RainMaker Neo config instead of the Matter pass-through. */
  static derivedNodeConfig = false;
  /** Derived configs carry the Identify param when the cluster exists. */
  static includeIdentify = false;
  /** Publishes reported params on a node's shadow on behalf of a derived pure Matter node. */
  static get shadowReporter(): ESPRMNeoMatterBaseConfig["shadowReporter"] {
    return getShadowReporter();
  }
  static set shadowReporter(
    reporter: ESPRMNeoMatterBaseConfig["shadowReporter"]
  ) {
    setShadowReporter(reporter);
  }

  /** Channel id the Matter subscription channel registers under. */
  static readonly MATTER_SUBSCRIPTION_CHANNEL_ID: string =
    MatterSubscriptionChannelIds.MATTER;

  private static matterSubscriptionChannel:
    | MatterSubscriptionChannel
    | undefined;

  /**
   * Configures the Matter SDK with the vendor ID and native adapters.
   * All adapters are optional — a commissioning-only consumer configures
   * exactly as before this SDK gained node/control support.
   *
   * @param config - Matter base config; matterVendorId required.
   * @throws ESPRMNeoMatterValidationError when matterVendorId is missing or empty.
   */
  public static configure(config: ESPRMNeoMatterBaseConfig): void {
    logger.debug("configure called");
    super.init(config);

    // A pure Matter node lives only on the Matter fabric, so the cloud holds no
    // AWS IoT shadow for it. Tell the base SDK before any node is built.
    ESPRMNeoBase.registerShadowlessDataModel(MATTER_NODE_CONFIG_DATA_MODEL);

    if (!config.matterVendorId || config.matterVendorId.trim() === "") {
      throw new ESPRMNeoMatterValidationError(
        MatterValidationErrorCodes.MISSING_MATTER_VENDOR_ID
      );
    }
    ESPRMNeoMatterBase.matterVendorId = config.matterVendorId;
    ESPRMNeoMatterBase.derivedNodeConfig = config.derivedNodeConfig === true;
    ESPRMNeoMatterBase.includeIdentify = config.includeIdentify === true;
    ESPRMNeoMatterBase.shadowReporter = config.shadowReporter;

    const commissioningAdaptor =
      config.matterCommissioningAdaptor ?? config.matterAdapter;
    if (commissioningAdaptor !== undefined) {
      ESPRMNeoMatterBase.ESPRMNeoMatterCommissioningAdaptor =
        commissioningAdaptor;
    }
    if (config.matterControlAdapter !== undefined) {
      ESPRMNeoMatterBase.ESPRMNeoMatterControlAdapter =
        config.matterControlAdapter;
    }
    if (config.matterLocalDiscoveryAdapter !== undefined) {
      ESPRMNeoMatterBase.ESPRMNeoMatterLocalDiscoveryAdapter =
        config.matterLocalDiscoveryAdapter;
    }
    if (config.matterSubscriptionAdapter !== undefined) {
      ESPRMNeoMatterBase.ESPRMNeoMatterSubscriptionAdapter =
        config.matterSubscriptionAdapter;
      // Retire the previous channel first, or it keeps listening on the
      // registry hook and re-arms subscriptions nobody owns.
      const previous = ESPRMNeoMatterBase.matterSubscriptionChannel;
      if (previous) {
        void previous.dispose().catch((error: unknown) => {
          logger.debug("previous matter subscription channel dispose failed", {
            error: error instanceof Error ? error.message : String(error),
          });
        });
      }
      ESPRMNeoMatterBase.matterSubscriptionChannel =
        new MatterSubscriptionChannel(config.matterSubscriptionAdapter);
    }
    if (config.clusterConfig) {
      registerClusterConfig(config.clusterConfig);
    }
  }

  /**
   * Registers the Matter subscription channel with the base subscription
   * manager. Requires a `matterSubscriptionAdapter` in the config; idempotent
   * when the channel is already registered.
   */
  public static async initializeMatterSubscription(): Promise<void> {
    const channel = ESPRMNeoMatterBase.matterSubscriptionChannel;
    if (!channel) {
      throw new Error(MatterAdapterError.SUBSCRIPTION_NOT_CONFIGURED);
    }
    const manager = ESPRMNeoBase.subscriptionManager;
    try {
      await manager.registerChannel(channel);
    } catch (error) {
      // Tolerate double-registration so headless / multi-init contexts can
      // call configure + initialize without coordinating.
      const message = error instanceof Error ? error.message : String(error);
      if (!message.toLowerCase().includes("already")) {
        throw error;
      }
      logger.debug("matter channel already registered", { message });
    }
  }

  /** The Matter subscription channel, once configured. */
  public static getMatterSubscriptionChannel():
    | MatterSubscriptionChannel
    | undefined {
    return ESPRMNeoMatterBase.matterSubscriptionChannel;
  }

  /**
   * Sets or clears the Matter commissioning adaptor used for CSR generation and commissioning.
   *
   * @param adapter - Matter commissioning adaptor instance, or null/undefined to clear.
   */
  public static setMatterCommissioningAdaptor(
    adapter: ESPRMNeoMatterCommissioningAdaptorInterface | null | undefined
  ): void {
    ESPRMNeoMatterBase.ESPRMNeoMatterCommissioningAdaptor = adapter;
  }

  /**
   * Ensures the Matter commissioning adaptor is configured and has generateCSR.
   * Call before commissioning operations that require the adaptor.
   *
   * @throws Error when adaptor is null/undefined or lacks generateCSR.
   */
  public static requireMatterCommissioningAdaptor(): void {
    if (
      ESPRMNeoMatterBase.ESPRMNeoMatterCommissioningAdaptor == null ||
      typeof ESPRMNeoMatterBase.ESPRMNeoMatterCommissioningAdaptor
        .generateCSR !== "function"
    ) {
      throw new Error(MatterAdapterError.NOT_CONFIGURED);
    }
  }
}
