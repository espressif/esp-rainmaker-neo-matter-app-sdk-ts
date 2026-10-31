/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ESPRMNeoBase,
  Logger,
  type ESPNodeUpdateData,
  type ESPSubscriptionChannelInterface,
  type NodeLike,
} from "@espressif/rainmaker-neo-base-sdk";
import type {
  ESPRMNeoMatterSubscriptionAdapterInterface,
  FabricIdResolver,
  MatterDeviceUpdate,
} from "../../types/subscription";
import type { ESPRMNeoMatterNode } from "../../ESPRMNeoMatterNode";
import type { ESPRMNeoMatterParamAddress } from "../../types/node";
import type { HybridControllableNode } from "../ESPRMNeoMatterHelpers/HybridMatterLocalControl";
import { formatHexId } from "../../utils/helpers/hexId";
import { applyXyColorReport } from "../ESPRMNeoMatterHelpers/XyColorControl";
import { attributeToParams } from "../../mapping/bindings";
import { onMatterLocalTransportAvailable } from "./attachRetryHooks";
import { reportDerivedParams } from "../ESPRMNeoMatterHelpers/DerivedShadowRelay";
import { setLiveParamValue } from "../../utils/helpers/liveParam";
import {
  attributeCacheKey,
  cachedSiblings,
} from "../ESPRMNeoMatterHelpers/DerivedNodeModel";

import {
  MATTER_SUBSCRIPTION_NODE_PARAMS_CHANGED_EVENT,
  MatterSubscriptionChannelIds,
  MatterSubscriptionErrorMessages,
  SHADOW_SUBSCRIPTION_CHANNEL_ID,
} from "../../utils/constants";

const logger = new Logger("MatterSubscriptionChannel");

/**
 * Structural check for a compiled Matter node (type-only import keeps this
 * module out of the Base → Channel → Node → Transport → Base import cycle).
 */
function isCompiledMatterNode(node: NodeLike): node is ESPRMNeoMatterNode {
  const candidate = node as Partial<ESPRMNeoMatterNode>;
  return (
    candidate.isMatter === true &&
    candidate.matterParamIndex !== undefined &&
    Array.isArray(candidate.devices)
  );
}

export type UpdateCallback = (update: ESPNodeUpdateData) => void;

interface NodeSubscription {
  callbacks: Set<UpdateCallback>;
  node: NodeLike;
  fabricId: string;
  /** True once the adapter handshake landed — gates the adapter unsubscribe. */
  attached: boolean;
  /** A handshake is in flight; a concurrent re-arm waits for its outcome. */
  attaching?: boolean;
  /** Failed handshakes so far; indexes the backoff schedule. */
  attempts?: number;
  retryTimer?: ReturnType<typeof setTimeout>;
}

/**
 * Backoff after a failed handshake. The first attempt routinely loses the
 * post-login race against fabric hydration and matter_local attachment; the
 * registry also re-arms explicitly when the transport arrives, so this only
 * has to cover nodes whose transport was already there.
 */
const ATTACH_RETRY_BACKOFF_MS: readonly number[] = [3_000, 8_000, 20_000];

/**
 * Whether the given node is Matter-capable. Strictly gated on the canonical
 * `isMatter` marker (or explicit Matter metadata markers on NodeLike proxies)
 * — never on cloud node types, and never true for plain RMNeo nodes, since
 * this channel outranks MQTT in the global order.
 *
 * A hybrid is excluded even though it carries a Matter operational id: its
 * state arrives on the MQTT shadow, and the subscription manager stops at the
 * first channel whose `subscribe` resolves — which this one does before its
 * adapter handshake — so claiming a hybrid costs it MQTT outright.
 */
export function isMatterLocalControlOnlyNode(node: NodeLike): boolean {
  return (
    (node as { matterLocalControlOnly?: boolean }).matterLocalControlOnly ===
    true
  );
}

/** A hybrid that got its Matter param index from `attachHybridMatterLocalControl`. */
function isIndexedHybridNode(node: NodeLike): node is HybridControllableNode & {
  matterParamIndex: Record<string, ESPRMNeoMatterParamAddress>;
} {
  return (
    isMatterLocalControlOnlyNode(node) &&
    (node as Partial<HybridControllableNode>).matterParamIndex !== undefined
  );
}

export function isMatterSubscribableNode(node: NodeLike): boolean {
  // Hybrid: excluded here, see `supportsNode` for when the channel takes one.
  if (isMatterLocalControlOnlyNode(node)) {
    return false;
  }
  if ((node as { isMatter?: boolean }).isMatter === true) {
    return true;
  }
  const meta = node.metadata;
  return Boolean(meta?.matter_node_id ?? meta?.matterNodeId ?? meta?.Matter);
}

/**
 * Matter subscription channel — real-time attribute updates for Matter nodes,
 * registered on the base SDK's subscription manager as channel `"matter"`.
 *
 * Updates are mapped to `{ <deviceId>: { <paramId>: value } }` through the
 * node's compiled Matter param index (cluster registry), so every registered
 * cluster maps without any hardcoded cluster table; a hybrid's index is used
 * the same way. Unmatched attributes are emitted as raw
 * `cluster_<id>_attr_<id>` keys for app-side handling.
 */
export class MatterSubscriptionChannel implements ESPSubscriptionChannelInterface {
  readonly channelId: string = MatterSubscriptionChannelIds.MATTER;

  private readonly adapter: ESPRMNeoMatterSubscriptionAdapterInterface;
  private fabricIdResolver?: FabricIdResolver;
  private localReachabilityResolver?: (nodeId: string) => boolean;
  private subscriptions = new Map<string, NodeSubscription>();
  private isInitialized = false;
  /** Detaches this channel from the registry's transport-available hook. */
  private readonly stopTransportHook: () => void;

  constructor(
    adapter: ESPRMNeoMatterSubscriptionAdapterInterface,
    fabricIdResolver?: FabricIdResolver
  ) {
    this.stopTransportHook = onMatterLocalTransportAvailable((nodeId) =>
      this.retryAttach(nodeId)
    );
    this.adapter = adapter;
    this.fabricIdResolver = fabricIdResolver;
  }

  /** Sets or replaces the fabric ID resolver (late binding). */
  setFabricIdResolver(resolver: FabricIdResolver): void {
    this.fabricIdResolver = resolver;
  }

  /**
   * Sets or replaces the local reachability check (late binding).
   *
   * Only a hybrid depends on it, see {@link supportsNode}. Without one this
   * channel never takes a hybrid, which is the behaviour before this existed.
   */
  setLocalReachabilityResolver(resolver: (nodeId: string) => boolean): void {
    this.localReachabilityResolver = resolver;
  }

  async initialize(): Promise<void> {
    if (this.isInitialized) {
      return;
    }
    await this.adapter.initialize();
    this.isInitialized = true;
  }

  /**
   * Whether this channel should serve the node.
   *
   * A hybrid is the interesting case. Its state is meant to arrive on the MQTT
   * shadow, so it is excluded by {@link isMatterSubscribableNode} — but that is
   * only the better source while the shadow actually carries its params, and a
   * hybrid whose firmware reports nothing but `online` leaves the card with no
   * state at all. So take a hybrid while it is reachable on the fabric, where
   * its attributes are live, and leave it to MQTT the rest of the time.
   *
   * Reachability has to decide rather than the Matter id, which a hybrid keeps
   * off the LAN as well; claiming an unreachable one would cost it MQTT for
   * nothing, because this channel's `subscribe` resolves before its adapter
   * handshake and the manager stops at the first channel that resolves.
   */
  supportsNode(node: NodeLike): boolean {
    if (isMatterSubscribableNode(node)) {
      return true;
    }
    if (!isMatterLocalControlOnlyNode(node)) {
      return false;
    }
    const nodeId = node.nodeId ?? node.id;
    return Boolean(
      nodeId && (this.localReachabilityResolver?.(nodeId) ?? false)
    );
  }

  async subscribe(callback: UpdateCallback, node: NodeLike): Promise<void> {
    const nodeId = node.nodeId ?? node.id;
    if (!nodeId) {
      throw new Error("Matter subscribe requires a node id");
    }

    const existing = this.subscriptions.get(nodeId);
    if (existing && !existing.attached && !existing.attaching) {
      // Parked after a failed handshake: a fresh subscribe re-arms it.
      existing.callbacks.add(callback);
      void this.attachNode(nodeId, existing.node, existing, callback);
      return;
    }
    if (existing) {
      existing.callbacks.add(callback);
      return;
    }

    const subscription: NodeSubscription = {
      callbacks: new Set([callback]),
      node,
      fabricId: "",
      attached: false,
    };
    this.subscriptions.set(nodeId, subscription);
    void this.attachNode(nodeId, node, subscription, callback);
    this.mirrorToShadowChannel(node, callback);
  }

  /**
   * A derived pure Matter node's params also live in its AWS IoT shadow —
   * reported there by this phone or another one acting as the node's reporter
   * — so such a node listens on the MQTT channel as well: the shadow is what
   * a phone off the LAN sees, and it carries values written elsewhere (a
   * rename from another phone). The subscription manager stops at the first
   * channel that accepts a node, so the mirror is set up here.
   */
  private shadowChannelFor(node: NodeLike) {
    if (!(node as ESPRMNeoMatterNode).derivedConfig) {
      return undefined;
    }
    try {
      return ESPRMNeoBase.subscriptionManager
        .getAvailableChannelsForNode(node)
        .find((c) => c.channelId === SHADOW_SUBSCRIPTION_CHANNEL_ID);
    } catch {
      return undefined;
    }
  }

  private mirrorToShadowChannel(
    node: NodeLike,
    callback: UpdateCallback
  ): void {
    const shadow = this.shadowChannelFor(node);
    if (!shadow) {
      return;
    }
    void shadow.subscribe(callback, node).catch((error: unknown) => {
      logger.debug("shadow mirror subscribe failed", {
        nodeId: node.nodeId ?? node.id,
        error: error instanceof Error ? error.message : String(error),
      });
    });
  }

  private unmirrorFromShadowChannel(
    node: NodeLike,
    nodeId: string,
    callback?: UpdateCallback
  ): void {
    const shadow = this.shadowChannelFor(node);
    if (!shadow) {
      return;
    }
    void shadow.unsubscribe(nodeId, callback).catch(() => undefined);
  }

  /**
   * Resolves the fabric and performs the adapter handshake off the caller's
   * await chain.
   *
   * Deliberately detached: `subscribeToAllNodes` walks nodes serially, and a
   * node that is powered off costs ~11s in CHIP operational discovery before
   * it fails. Awaiting that here made one unreachable node starve every node
   * behind it in the list — they were unregistered by the pre-subscribe reset
   * and never re-registered, so their cards went stale with no way back.
   * On failure the entry stays parked with its callbacks and is re-armed by
   * the backoff, a later subscribe, or the transport-available hook.
   */
  private async attachNode(
    nodeId: string,
    node: NodeLike,
    subscription: NodeSubscription,
    callback: UpdateCallback
  ): Promise<void> {
    if (subscription.attaching) {
      return;
    }
    subscription.attaching = true;
    this.clearRetry(subscription);
    try {
      const fabricId = await this.resolveFabricId(node, nodeId);
      subscription.fabricId = fabricId;
      await this.adapter.subscribeToDevice(
        this.matterNodeIdFor(node, nodeId),
        fabricId,
        (update) => this.handleMatterUpdate(nodeId, update)
      );
      subscription.attached = true;
      subscription.attempts = 0;
    } catch (error) {
      // Keep the entry (and its callbacks) parked: the handshake usually fails
      // only because the fabric session or the LAN path is not up yet. It is
      // re-armed by the backoff below, by a later subscribe, or by the
      // registry when matter_local becomes available.
      const attempts = (subscription.attempts ?? 0) + 1;
      subscription.attempts = attempts;
      // Recoverable (re-armed below), so a warning rather than an error.
      logger.warn("matter subscribe failed; will re-arm", {
        nodeId,
        attempt: attempts,
        error: error instanceof Error ? error.message : String(error),
      });
      if (this.subscriptions.get(nodeId) === subscription) {
        this.scheduleRetry(nodeId, subscription, callback);
      }
    } finally {
      subscription.attaching = false;
    }
  }

  private scheduleRetry(
    nodeId: string,
    subscription: NodeSubscription,
    callback: UpdateCallback
  ): void {
    const delay = ATTACH_RETRY_BACKOFF_MS[(subscription.attempts ?? 1) - 1];
    if (delay === undefined) {
      return; // schedule exhausted; the transport-available hook can still re-arm
    }
    const timer = setTimeout(() => {
      subscription.retryTimer = undefined;
      if (
        this.subscriptions.get(nodeId) !== subscription ||
        subscription.attached
      ) {
        return;
      }
      void this.attachNode(nodeId, subscription.node, subscription, callback);
    }, delay);
    (timer as { unref?: () => void }).unref?.();
    subscription.retryTimer = timer;
  }

  private clearRetry(subscription: NodeSubscription): void {
    if (subscription.retryTimer) {
      clearTimeout(subscription.retryTimer);
      subscription.retryTimer = undefined;
    }
  }

  /**
   * Re-run the handshake for a node whose earlier attempt failed. No-op when
   * the node is not subscribed, already attached, or mid-handshake.
   */
  retryAttach(nodeId: string): void {
    const subscription = this.subscriptions.get(nodeId);
    if (!subscription || subscription.attached || subscription.attaching) {
      return;
    }
    const [callback] = subscription.callbacks;
    if (!callback) {
      return;
    }
    subscription.attempts = 0;
    void this.attachNode(nodeId, subscription.node, subscription, callback);
  }

  async unsubscribe(nodeId?: string, callback?: UpdateCallback): Promise<void> {
    if (!nodeId) {
      const ids = Array.from(this.subscriptions.keys());
      await Promise.all(ids.map((id) => this.detachNode(id)));
      return;
    }
    const subscription = this.subscriptions.get(nodeId);
    if (!subscription) {
      return;
    }
    this.unmirrorFromShadowChannel(subscription.node, nodeId, callback);
    if (callback) {
      subscription.callbacks.delete(callback);
      if (subscription.callbacks.size > 0) {
        return;
      }
    }
    await this.detachNode(nodeId);
  }

  async dispose(): Promise<void> {
    // configure() builds a fresh channel each time; without this, retired
    // channels kept listening and re-armed subscriptions nobody owns.
    this.stopTransportHook();
    await this.unsubscribe();
    await this.adapter.dispose();
    this.isInitialized = false;
  }

  private matterNodeIdFor(node: NodeLike, nodeId: string): string {
    return (
      (node as { matterNodeId?: string }).matterNodeId ??
      (typeof node.metadata?.matter_node_id === "string"
        ? node.metadata.matter_node_id
        : undefined) ??
      nodeId
    );
  }

  private async resolveFabricId(
    node: NodeLike,
    nodeId: string
  ): Promise<string> {
    const inline = (node as { fabricId?: string }).fabricId;
    if (inline) {
      return inline;
    }
    if (!this.fabricIdResolver) {
      throw new Error(
        "Fabric ID resolver not configured. Please set the resolver using setFabricIdResolver()."
      );
    }
    const fabricId = await this.fabricIdResolver(nodeId);
    if (!fabricId) {
      throw new Error(
        `${MatterSubscriptionErrorMessages.FABRIC_ID_RESOLVE_FAILED} ${nodeId}`
      );
    }
    return fabricId;
  }

  /**
   * Maps a raw attribute report to param payload through the node's Matter
   * param index (registry-compiled, or a hybrid's keyed by its cloud ids).
   * Falls back to a raw `cluster_<id>_attr_<id>` key so nothing is silently
   * dropped.
   */
  private mapUpdateToPayload(
    node: NodeLike,
    update: MatterDeviceUpdate
  ): Record<string, Record<string, unknown>> {
    if (isCompiledMatterNode(node)) {
      if (node.matterBindings) {
        return this.mapDerivedUpdate(node, update);
      }
      // XY-backed color params: a CurrentX/CurrentY report only becomes a
      // hue/sat update once its sibling coordinate is known — empty payloads
      // (incomplete pair) are dropped by handleMatterUpdate.
      const xyPayload = applyXyColorReport(node, update);
      if (xyPayload) {
        return xyPayload;
      }
    }
    // A hybrid never gets `isMatter`, but while the channel holds it on the
    // LAN its reports must still land on the cloud params the app shows.
    if (isCompiledMatterNode(node) || isIndexedHybridNode(node)) {
      const indexed = this.mapThroughParamIndex(node, update);
      if (indexed) {
        return indexed;
      }
    }
    return {
      [formatHexId(update.endpointId)]: {
        [`cluster_${update.clusterId}_attr_${update.attributeId}`]:
          update.value,
      },
    };
  }

  /**
   * Finds the param whose address matches the report, decodes the value, and
   * writes it onto the live param. Undefined when no address matches.
   */
  private mapThroughParamIndex(
    node: Pick<ESPRMNeoMatterNode, "devices" | "matterParamIndex">,
    update: MatterDeviceUpdate
  ): Record<string, Record<string, unknown>> | undefined {
    for (const address of Object.values(node.matterParamIndex)) {
      const attributeMatches =
        address.attributeId === update.attributeId ||
        address.valueAttribute === update.attributeId;
      if (
        address.endpointId === update.endpointId &&
        address.clusterId === update.clusterId &&
        attributeMatches
      ) {
        const decoded = address.resolver
          ? address.resolver.decodeValue(update.value, address.rawModes)
          : update.value;
        setLiveParamValue(node, address.deviceId, address.paramId, decoded);
        return { [address.deviceId]: { [address.paramId]: decoded } };
      }
    }
    return undefined;
  }

  /**
   * Derived node: translate the report through the mapping bindings. An
   * attribute nothing is bound to yields no payload (nothing renders it).
   */
  private mapDerivedUpdate(
    node: ESPRMNeoMatterNode,
    update: MatterDeviceUpdate
  ): Record<string, Record<string, unknown>> {
    node.matterAttributeCache[
      attributeCacheKey(update.endpointId, update.clusterId, update.attributeId)
    ] = update.value;
    const updates = attributeToParams(
      node.matterBindings ?? [],
      update.endpointId,
      update.clusterId,
      update.attributeId,
      update.value,
      cachedSiblings(
        node.matterAttributeCache,
        update.endpointId,
        update.clusterId
      )
    );
    const payload: Record<string, Record<string, unknown>> = {};
    for (const u of updates) {
      (payload[u.deviceId] ??= {})[u.paramId] = u.value;
      setLiveParamValue(node, u.deviceId, u.paramId, u.value);
    }
    reportDerivedParams(node, payload);
    return payload;
  }

  private handleMatterUpdate(
    nodeId: string,
    matterUpdate: MatterDeviceUpdate
  ): void {
    const subscription = this.subscriptions.get(nodeId);
    if (!subscription) {
      return;
    }
    const payload = this.mapUpdateToPayload(subscription.node, matterUpdate);
    if (Object.keys(payload).length === 0) {
      return;
    }
    const update: ESPNodeUpdateData = {
      nodeId,
      source: this.channelId,
      eventType: MATTER_SUBSCRIPTION_NODE_PARAMS_CHANGED_EVENT,
      payload,
      metadata: {
        endpointId: matterUpdate.endpointId,
        clusterId: matterUpdate.clusterId,
        attributeId: matterUpdate.attributeId,
      },
    };
    subscription.callbacks.forEach((callback) => {
      try {
        callback(update);
      } catch (error) {
        logger.warn("matter update callback threw", {
          nodeId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    });
  }

  private async detachNode(nodeId: string): Promise<void> {
    const subscription = this.subscriptions.get(nodeId);
    if (!subscription) {
      return;
    }
    subscription.callbacks.clear();
    this.clearRetry(subscription);
    this.subscriptions.delete(nodeId);
    if (!subscription.attached) {
      return;
    }
    try {
      await this.adapter.unsubscribeFromDevice(
        this.matterNodeIdFor(subscription.node, nodeId),
        subscription.fabricId
      );
    } catch (error) {
      logger.debug("adapter unsubscribe failed (ignored)", {
        nodeId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
