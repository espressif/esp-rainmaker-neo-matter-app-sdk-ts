/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGNode } from "@espressif/rmng-base-sdk";
import type { NodeConfig } from "@espressif/rmng-base-sdk";
import { extractMatterMetadata } from "../../../utils/matterNodeUtils";
import type { ESPRMNGMatterNodeConfigShape } from "./ProcessMatter";

export type MatterNodeApiDetails = Record<string, unknown>;

function mapRmngNodeData(nodeDetails: MatterNodeApiDetails) {
  const nodeId = (nodeDetails.node_id ?? nodeDetails.id) as string;
  const matterMeta = extractMatterMetadata(nodeDetails);

  return {
    id: nodeId,
    node_id: nodeId,
    node_type: nodeDetails.node_type as string | undefined,
    is_matter: nodeDetails.is_matter as boolean | undefined,
    matter_node_id: nodeDetails.matter_node_id as string | undefined,
    metadata: nodeDetails.metadata,
    status: nodeDetails.status as
      | { connectivity?: { connected?: boolean } }
      | undefined,
    group_id: matterMeta?.group_id,
  };
}

function toRmngNode(
  nodeDetails: MatterNodeApiDetails,
  nodeConfig?: ESPRMNGMatterNodeConfigShape,
  groupId?: string
): ESPRMNGNode {
  const nodeData = mapRmngNodeData(nodeDetails);
  const gid =
    groupId ??
    nodeData.group_id ??
    extractMatterMetadata(nodeDetails)?.group_id ??
    "";
  const matterMeta = extractMatterMetadata(nodeDetails);

  const config = {
    node_id: nodeData.node_id,
    devices: nodeConfig?.devices ?? [],
    services: nodeConfig?.services ?? [],
    config: nodeConfig
      ? {
          configVersion: nodeConfig.configVersion,
          info: nodeConfig.info,
          endpoints: matterMeta?.endpoints,
        }
      : matterMeta?.endpoints
        ? { endpoints: matterMeta.endpoints }
        : {},
  } as NodeConfig;

  return new ESPRMNGNode(config, gid);
}

export { mapRmngNodeData, toRmngNode };
