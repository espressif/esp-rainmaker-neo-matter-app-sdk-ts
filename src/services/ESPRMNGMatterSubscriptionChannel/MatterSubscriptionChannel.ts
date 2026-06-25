/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * @file MatterSubscriptionChannel.ts
 * Matter subscription channel service: real-time Matter attribute updates for nodes
 * via an adapter and fabric ID resolver.
 */

import {
  Logger,
  type ESPNodeUpdateData,
  type ESPSubscriptionChannelInterface,
} from "@espressif/rmng-base-sdk";
import type {
  MatterDeviceUpdate,
  FabricIdResolver,
} from "../../types/subscription";
import { MatterSubscriptionChannelIds } from "../../utils/constants";
import {
  transformMatterToRMNG,
  isMatterNode,
  buildNodeUpdateFromMatterUpdate,
  formatFabricIdResolveFailedError,
} from "../../utils/helpers/matterSubscription";

/** Platform adapter for Matter attribute subscriptions. */
export interface ESPRMNGMatterAdapter {
  subscribeToDevice(
    nodeId: string,
    fabricId: string,
    callback: (update: MatterDeviceUpdate) => void
  ): Promise<void>;
  unsubscribeFromDevice(nodeId: string, fabricId: string): Promise<void>;
  isDeviceReachable(nodeId: string, fabricId: string): Promise<boolean>;
  initialize(): Promise<void>;
  dispose(): Promise<void>;
}

/** @deprecated Use `ESPRMNGMatterAdapter`. */
export type ESPRMNGMatterSubscriptionAdapter = ESPRMNGMatterAdapter;

/** Re-export of Matter-to-RMNG param transform for consumers. */
export { transformMatterToRMNG };

/** Logger for Matter subscription channel operations. */
const logger = new Logger("MatterSubscriptionChannel");

/**
 * Matter subscription channel – provides real-time attribute updates for Matter nodes.
 * Implements ESPSubscriptionChannelInterface; uses an adapter for platform-specific subscriptions
 * and a fabric ID resolver to subscribe per node.
 */
export class MatterSubscriptionChannel implements ESPSubscriptionChannelInterface {
  readonly channelId = MatterSubscriptionChannelIds.MATTER;

  private nodeCallbacks = new Map<string, Set<(update: ESPNodeUpdateData) => void>>();
  private isInitialized = false;
  private fabricIdResolver?: FabricIdResolver;

  constructor(adapter: ESPRMNGMatterAdapter, fabricIdResolver?: FabricIdResolver) {
    this.adapter = adapter;
    this.fabricIdResolver = fabricIdResolver;
  }

  private readonly adapter: ESPRMNGMatterAdapter;

  /**
   * Sets or replaces the fabric ID resolver (late binding).
   *
   * @param resolver - Function that resolves fabric ID from node ID.
   */
  setFabricIdResolver(resolver: FabricIdResolver): void {
    this.fabricIdResolver = resolver;
  }

  private async resolveFabricId(nodeId: string): Promise<string> {
    if (!this.fabricIdResolver) {
      throw new Error(
        "Fabric ID resolver not configured. Please set the resolver using setFabricIdResolver()."
      );
    }
    const fabricId = await this.fabricIdResolver(nodeId);
    if (!fabricId) {
      throw new Error(formatFabricIdResolveFailedError(nodeId));
    }
    return fabricId;
  }

  /**
   * Initializes the Matter subscription channel and its adapter.
   * Idempotent: no-op if already initialized.
   *
   * @returns Promise that resolves when the channel is ready.
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) {
      return;
    }

    logger.debug("initialize called");
    await this.adapter.initialize();
    this.isInitialized = true;
    logger.debug("initialize completed");
  }

  /**
   * Returns whether the given node is a Matter-capable node.
   *
   * @param node - Node with optional type and metadata.
   * @returns true if the node supports Matter subscriptions.
   */
  supportsNode(node: { type?: string; metadata?: Record<string, unknown> }): boolean {
    return isMatterNode(node);
  }

  /**
   * Subscribes to Matter attribute updates for a node.
   *
   * @param callback - Invoked with ESPNodeUpdateData when Matter attributes change.
   * @param nodeId - Node ID to subscribe to.
   * @returns Promise that resolves when subscription is active.
   * @throws Error when fabric ID cannot be resolved for the node.
   */
  async subscribe(
    callback: (update: ESPNodeUpdateData) => void,
    nodeId: string
  ): Promise<void> {
    logger.debug("subscribe called", { nodeId });

    const fabricId = await this.resolveFabricId(nodeId);

    await this.ensureNodeSubscription(nodeId, fabricId);
    this.addNodeCallback(nodeId, callback);
    logger.debug("subscribe completed", { nodeId });
  }

  /**
   * Unsubscribes callbacks for a node or for all nodes.
   *
   * @param nodeId - Optional. If provided, unsubscribes only this node; otherwise unsubscribes all.
   * @returns Promise that resolves when unsubscribe is complete.
   */
  async unsubscribe(nodeId?: string): Promise<void> {
    if (nodeId) {
      await this.unsubscribeNode(nodeId);
    } else {
      await this.unsubscribeAllNodes();
    }
  }

  /**
   * Disposes the channel: unsubscribes all nodes and disposes the adapter.
   *
   * @returns Promise that resolves when disposal is complete.
   */
  async dispose(): Promise<void> {
    logger.debug("dispose called");
    await this.unsubscribe();
    await this.adapter.dispose();
    this.isInitialized = false;
    logger.debug("dispose completed");
  }

  /**
   * Ensures an active adapter subscription for the node; registers callback set if first subscriber.
   *
   * @param nodeId - Node ID to subscribe to at the adapter.
   * @param fabricId - Fabric ID for the node (from fabricIdResolver).
   * @returns Promise that resolves when the adapter subscription is active.
   */
  private async ensureNodeSubscription(
    nodeId: string,
    fabricId: string
  ): Promise<void> {
    if (this.nodeCallbacks.has(nodeId)) {
      return;
    }

    this.nodeCallbacks.set(nodeId, new Set());
    await this.adapter.subscribeToDevice(
      nodeId,
      fabricId,
      (matterUpdate) => this.handleMatterUpdate(nodeId, matterUpdate)
    );
  }

  /**
   * Registers a callback for the node in the existing callback set.
   *
   * @param nodeId - Node ID whose callbacks to update.
   * @param callback - Callback to invoke on Matter attribute updates for this node.
   * @returns void
   */
  private addNodeCallback(
    nodeId: string,
    callback: (update: ESPNodeUpdateData) => void
  ): void {
    const callbacks = this.nodeCallbacks.get(nodeId);
    if (callbacks) {
      callbacks.add(callback);
    }
  }

  /**
   * Clears callbacks for the node and unsubscribes from the adapter when fabric is resolvable.
   *
   * @param nodeId - Node ID to unsubscribe.
   * @returns Promise that resolves when cleanup is done (adapter unsubscribe best-effort).
   */
  private async unsubscribeNode(nodeId: string): Promise<void> {
    const callbacks = this.nodeCallbacks.get(nodeId);
    if (!callbacks) {
      return;
    }

    callbacks.clear();
    this.nodeCallbacks.delete(nodeId);

    try {
      const fabricId = await this.resolveFabricId(nodeId);
      await this.adapter.unsubscribeFromDevice(nodeId, fabricId);
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.includes("Fabric ID resolver not configured")
      ) {
        return;
      }
      // Ignore if fabric resolution fails (e.g. user logged out)
    }
  }

  /**
   * Unsubscribes all nodes by delegating to unsubscribeNode for each.
   *
   * @returns Promise that resolves when all nodes are unsubscribed.
   */
  private async unsubscribeAllNodes(): Promise<void> {
    const nodeIds = Array.from(this.nodeCallbacks.keys());
    await Promise.all(nodeIds.map((nodeId) => this.unsubscribeNode(nodeId)));
  }

  /**
   * Handles a Matter attribute update: builds RMNG node update and invokes all callbacks for the node.
   *
   * @param nodeId - Node ID the update applies to.
   * @param matterUpdate - Raw Matter attribute update from the adapter.
   * @returns void (no-op if update does not map to RMNG params or node has no callbacks).
   */
  private handleMatterUpdate(nodeId: string, matterUpdate: MatterDeviceUpdate): void {
    const update = buildNodeUpdateFromMatterUpdate(nodeId, this.channelId, matterUpdate);
    if (!update) {
      return;
    }

    const callbacks = this.nodeCallbacks.get(nodeId);
    if (!callbacks) {
      return;
    }

    callbacks.forEach((callback) => callback(update));
  }
}
