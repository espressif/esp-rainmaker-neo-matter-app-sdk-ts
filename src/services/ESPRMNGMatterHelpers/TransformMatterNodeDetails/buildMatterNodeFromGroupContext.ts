/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGNode } from "@espressif/rmng-base-sdk";
import { ESPRMNGMatterNode } from "../../../ESPRMNGMatterNode";
import type { ESPRMNGMatterNodeBuildOptions } from "../../../types/node";
import { RMNG_MATTER_SDK_NODE_IDENTIFIER } from "../../../utils/constants";
import {
  isRmngHybridMatterCapability,
  isRmngPureMatterCapability,
  resolveRmngNodeCapabilityContext,
  type RmngNodeCapabilityContext,
} from "./nodeCapabilities";

/** Loosely-typed view of the base node's config internals probed for Matter detection. */
interface RmngNodeConfigView {
  config?: RmngNodeConfigView;
  data_model?: string;
  devices?: unknown[];
  endpoints?: Record<string, unknown>;
  matter_node_id?: string;
  matterNodeId?: string;
}

/** Single typed accessor for the base node's config internals (replaces ad-hoc `as unknown as Record` casts). */
function getConfigView(node: ESPRMNGNode): RmngNodeConfigView | undefined {
  const config = node.config as unknown as RmngNodeConfigView | undefined;
  return config && typeof config === "object" ? config : undefined;
}

function readInnerConfig(node: ESPRMNGNode): RmngNodeConfigView | undefined {
  const config = getConfigView(node);
  const inner = config?.config ?? config;
  return inner && typeof inner === "object" ? inner : undefined;
}

function isRmngHybridFromConfig(node: ESPRMNGNode): boolean {
  const config = getConfigView(node);
  const inner = readInnerConfig(node);
  const dataModel = config?.data_model ?? inner?.data_model;
  const devices = config?.devices ?? inner?.devices;
  const endpoints = inner?.endpoints;
  return (
    Array.isArray(devices) &&
    devices.length > 0 &&
    (dataModel === "matter" ||
      (endpoints != null && Object.keys(endpoints).length > 0))
  );
}

function isRmngPureFromConfig(node: ESPRMNGNode): boolean {
  if (isRmngHybridFromConfig(node)) {
    return false;
  }
  const config = getConfigView(node);
  const inner = readInnerConfig(node);
  const devices = config?.devices ?? inner?.devices;
  return !Array.isArray(devices) || devices.length === 0;
}

export function resolveMatterBuildContext(
  node: ESPRMNGNode,
  capabilityCtx: RmngNodeCapabilityContext
): {
  isMatter: boolean;
  isPureMatter: boolean;
  matterNodeId?: string;
} {
  const fromConfigPure = isRmngPureFromConfig(node);
  const fromConfigHybrid = isRmngHybridFromConfig(node);
  const fromCapPure = isRmngPureMatterCapability(capabilityCtx);
  const fromCapHybrid = isRmngHybridMatterCapability(capabilityCtx);

  const inner = readInnerConfig(node);
  const config = getConfigView(node);
  const matterNodeId =
    capabilityCtx.matterNodeId ??
    inner?.matter_node_id ??
    inner?.matterNodeId ??
    config?.matter_node_id;

  const isPureMatter =
    fromCapPure || (fromConfigPure && !fromCapHybrid && !fromConfigHybrid);
  const isHybrid = fromCapHybrid || fromConfigHybrid;
  const isMatter = isPureMatter || isHybrid || Boolean(matterNodeId);

  return { isMatter, isPureMatter, matterNodeId };
}

export function buildMatterNodeFromGroupContext(
  rmngNode: ESPRMNGNode,
  capabilityCtx: RmngNodeCapabilityContext,
  groupId: string,
  fabricId?: string
): ESPRMNGMatterNode | ESPRMNGNode {
  const matterCtx = resolveMatterBuildContext(rmngNode, capabilityCtx);
  if (!matterCtx.isMatter) {
    return rmngNode;
  }

  const options: ESPRMNGMatterNodeBuildOptions = {
    identifier: RMNG_MATTER_SDK_NODE_IDENTIFIER,
    groupId,
    matterNodeId: matterCtx.matterNodeId,
    isMatterOnlyFallback: matterCtx.isPureMatter,
    matterMetadata: matterCtx.isPureMatter
      ? { deviceName: rmngNode.nodeId }
      : undefined,
  };

  const matterNode = ESPRMNGMatterNode.buildFrom(rmngNode, options);
  if (fabricId) {
    matterNode.fabricId = fabricId;
  }
  return matterNode;
}

export { resolveRmngNodeCapabilityContext };
