/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { Logger, type ESPRMNeoNode } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoMatterNode } from "../../ESPRMNeoMatterNode";
import {
  attachHybridMatterLocalControlFromDevice,
  clearHybridMatterLocalControlMemory,
  reattachHybridMatterLocalControl,
  type HybridControllableNode,
} from "./HybridMatterLocalControl";
import type { ESPRMNeoMatterLocalTransportMetadata } from "../../types/subscription";
import { clearXyColorStateMemory } from "./XyColorControl";
import { MATTER_LOCAL_TRANSPORT_KEY } from "../../utils/constants";
import { notifyMatterLocalTransportAvailable } from "../ESPRMNeoMatterSubscriptionChannel/attachRetryHooks";

const logger = new Logger("MatterNodeRegistry");

/**
 * Any node reachable over the Matter fabric: a pure {@link ESPRMNeoMatterNode},
 * or a hybrid RMNeo+Matter base node stamped with its operational id. Both
 * belong in the registry — LAN reachability is an identity question, not a
 * device-model one.
 */
export type MatterLinkedNode = ESPRMNeoNode & { matterNodeId?: string };

/**
 * Process-global registry of live Matter node instances, keyed by both the
 * RMNeo node id and the 16-hex Matter operational id. It is the join point
 * between mDNS discovery (which only knows Matter operational ids) and the
 * in-memory nodes whose `availableTransports` must reflect LAN reachability.
 */
const nodesByNodeId = new Map<string, WeakRef<MatterLinkedNode>>();
const nodeIdsByMatterNodeId = new Map<string, string>();

/**
 * Last-known LAN reachability per Matter operational id.
 *
 * Reachability is a property of the device, but `addTransport` writes it onto a
 * node *instance* — and a group sync replaces every instance. Without this the
 * `matter_local` entry vanishes on each `getNodes` and never returns, because
 * discovery only re-fires on a LOST→DISCOVERED edge; `delegatedTransportHandler`
 * skips any mode missing from `availableTransports`, so control silently falls
 * back to the cloud. It also lets a discovery hit that arrives *before* the node
 * is registered be applied when it shows up, instead of being dropped.
 */
const localTransportByMatterNodeId = new Map<
  string,
  ESPRMNeoMatterLocalTransportMetadata
>();

/** Writes the `matter_local` entry that makes the transport dispatchable. */
function applyLocalTransport(
  node: MatterLinkedNode,
  matterNodeId: string,
  metadata: ESPRMNeoMatterLocalTransportMetadata
): void {
  node.addTransport(MATTER_LOCAL_TRANSPORT_KEY, {
    type: MATTER_LOCAL_TRANSPORT_KEY,
    metadata: { ...metadata, matterNodeId },
  });
  // The LAN path is up: a Matter subscription whose handshake lost the
  // post-login race ("no active fabric", transport not attached) can re-arm.
  notifyMatterLocalTransportAvailable(node.nodeId);
}

export function registerMatterNode(node: MatterLinkedNode): void {
  // A pure Matter node rebuilt as a plain base node (the cloud holds no config
  // for it) must not take over the entry: `getMatterNodeByNodeId` type-checks
  // the instance, so replacing it would strip the Matter device model.
  const live = nodesByNodeId.get(node.nodeId)?.deref();
  if (
    live instanceof ESPRMNeoMatterNode &&
    !(node instanceof ESPRMNeoMatterNode)
  ) {
    return;
  }
  nodesByNodeId.set(node.nodeId, new WeakRef(node));
  if (!node.matterNodeId) {
    return;
  }
  const matterNodeId = node.matterNodeId.toUpperCase();
  nodeIdsByMatterNodeId.set(matterNodeId, node.nodeId);
  // Re-arm a node the caller just rebuilt: LAN reachability and the hybrid
  // control leg both lived on the instance that was just replaced.
  const known = localTransportByMatterNodeId.get(matterNodeId);
  if (known) {
    applyLocalTransport(node, node.matterNodeId, known);
  }
  reattachHybridMatterLocalControl(node as HybridControllableNode);
}

export function registerMatterNodes(
  nodes: Array<ESPRMNeoNode | ESPRMNeoMatterNode>
): void {
  for (const node of nodes) {
    if (node instanceof ESPRMNeoMatterNode) {
      registerMatterNode(node);
      continue;
    }
    // Hybrid: a base node carrying the operational id (stamped from the cloud
    // capability map by `getNodesWithDetails`). It keeps its RainMaker device
    // model, but mDNS still has to resolve to it.
    const linked = node as MatterLinkedNode;
    if (typeof linked.matterNodeId === "string" && linked.matterNodeId.trim()) {
      registerMatterNode(linked);
    }
  }
}

/** Registry entry of either kind — the LAN-transport join point. */
function getLinkedNodeByNodeId(nodeId: string): MatterLinkedNode | undefined {
  return nodesByNodeId.get(nodeId)?.deref();
}

function getLinkedNodeByMatterNodeId(
  matterNodeId: string
): MatterLinkedNode | undefined {
  const nodeId = nodeIdsByMatterNodeId.get(matterNodeId.toUpperCase());
  return nodeId ? getLinkedNodeByNodeId(nodeId) : undefined;
}

/**
 * The Matter node for an RMNeo node id. Narrow by design: a hybrid is in the
 * registry for transport purposes but has no Matter device model, so callers
 * reaching for `refreshMatterParams`/`getParamAddress` must not receive one.
 */
export function getMatterNodeByNodeId(
  nodeId: string
): ESPRMNeoMatterNode | undefined {
  const node = getLinkedNodeByNodeId(nodeId);
  return node instanceof ESPRMNeoMatterNode ? node : undefined;
}

export function getMatterNodeByMatterNodeId(
  matterNodeId: string
): ESPRMNeoMatterNode | undefined {
  const nodeId = nodeIdsByMatterNodeId.get(matterNodeId.toUpperCase());
  return nodeId ? getMatterNodeByNodeId(nodeId) : undefined;
}

/**
 * Marks a Matter node LAN-reachable: adds the `matter_local` transport with
 * the discovery metadata (host/port) so the transport dispatch can use it.
 * Remembered even when the node is not registered yet, so a discovery hit
 * that races ahead of the group sync is applied at registration.
 */
export function setMatterNodeLocalTransport(
  matterNodeId: string,
  metadata: ESPRMNeoMatterLocalTransportMetadata
): boolean {
  localTransportByMatterNodeId.set(matterNodeId.toUpperCase(), metadata);
  const node = getLinkedNodeByMatterNodeId(matterNodeId);
  if (!node) {
    // Kept above: `registerMatterNode` applies it once the node arrives.
    logger.debug("discovery hit for unregistered matter node", {
      matterNodeId,
    });
    return false;
  }
  applyLocalTransport(node, matterNodeId, metadata);
  return true;
}

/**
 * Recovers a reachable hybrid's local control leg by reading its topology off
 * the device — the path for a phone that did not commission it and so has no
 * stored topology of its own.
 *
 * Keyed by Matter operational id because mDNS discovery is the only caller
 * that knows a node is reachable, and that is all it knows. Call it on the
 * DISCOVERED edge, never speculatively: the reads ride a CASE session.
 * @param matterNodeId - Matter operational node id, as advertised over mDNS.
 * @returns The RMNeo node id and the topology just read, for the caller to
 * cache; null when nothing was read (unknown, pure Matter, already rigged, or
 * unreadable).
 */
export async function hydrateHybridLocalControlFromDevice(
  matterNodeId: string
): Promise<{ nodeId: string; metadata: Record<string, unknown> } | null> {
  const node = getLinkedNodeByMatterNodeId(matterNodeId);
  if (!node || node instanceof ESPRMNeoMatterNode) {
    // A pure Matter node builds its device model and transport from its own
    // config; only a hybrid has to borrow its addressing from Descriptor.
    return null;
  }
  const metadata = await attachHybridMatterLocalControlFromDevice(
    node as HybridControllableNode
  );
  return metadata ? { nodeId: node.nodeId, metadata } : null;
}

/** Marks a Matter node LAN-unreachable (mDNS lost): removes matter_local. */
export function clearMatterNodeLocalTransport(matterNodeId: string): boolean {
  localTransportByMatterNodeId.delete(matterNodeId.toUpperCase());
  const node = getLinkedNodeByMatterNodeId(matterNodeId);
  if (!node) {
    return false;
  }
  node.removeTransport(MATTER_LOCAL_TRANSPORT_KEY);
  return true;
}

/** Clears the registry (tests / logout). */
export function clearMatterNodeRegistry(): void {
  nodesByNodeId.clear();
  nodeIdsByMatterNodeId.clear();
  localTransportByMatterNodeId.clear();
  clearHybridMatterLocalControlMemory();
  clearXyColorStateMemory();
}
