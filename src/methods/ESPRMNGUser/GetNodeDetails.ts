/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ESPRMNGUser,
  ESPRMNGGroup,
  ESPRMNGNode,
  Logger,
} from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../ESPRMNGFabric";
import { ESPRMNGMatterNode } from "../../ESPRMNGMatterNode";
import { registerMatterNode } from "../../services/ESPRMNGMatterHelpers/MatterNodeRegistry";
import {
  buildMatterNodeFromGroupContext,
  resolveRmngNodeCapabilityContext,
} from "../../services/ESPRMNGMatterHelpers/TransformMatterNodeDetails";
import { resolveFabricIdFromDetails } from "../../utils/helpers/commissioning";
import { UserValidationErrorMessages } from "../../utils/constants";

const logger = new Logger("GetNodeDetails");

declare module "@espressif/rmng-base-sdk" {
  interface ESPRMNGUser {
    /**
     * Loads a node from group membership and returns {@link ESPRMNGMatterNode}
     * when the node is Matter-capable; otherwise {@link ESPRMNGNode}.
     */
    getNodeDetails(nodeId: string): Promise<ESPRMNGNode | ESPRMNGMatterNode>;
  }
}

function flattenGroups(
  groups: (ESPRMNGGroup | ESPRMNGFabric)[]
): ESPRMNGGroup[] {
  const flattened: ESPRMNGGroup[] = [];
  for (const group of groups) {
    flattened.push(group);
    if (group.subgroups?.length) {
      flattened.push(...group.subgroups);
    }
  }
  return flattened;
}

async function resolveNodeFromGroup(
  group: ESPRMNGGroup,
  nodeId: string
): Promise<ESPRMNGNode | ESPRMNGMatterNode | undefined> {
  try {
    const rmngNode = await group.getNode(nodeId, true);
    const capabilityCtx = resolveRmngNodeCapabilityContext(
      group.nodeDetails?.[nodeId]
    );
    const fabricId =
      group instanceof ESPRMNGFabric
        ? resolveFabricIdFromDetails(group, group.fabricDetails)
        : undefined;

    const node = buildMatterNodeFromGroupContext(
      rmngNode,
      capabilityCtx,
      group.groupId,
      fabricId || undefined
    );

    if (node instanceof ESPRMNGMatterNode) {
      registerMatterNode(node);
    }

    return node;
  } catch {
    return undefined;
  }
}

(ESPRMNGUser.prototype as unknown as Record<string, unknown>).getNodeDetails =
  async function (
    nodeId: string
  ): Promise<ESPRMNGNode | ESPRMNGMatterNode> {
    if (!nodeId?.trim()) {
      throw new Error(UserValidationErrorMessages.NODE_ID_REQUIRED_GET_NODE_DETAILS);
    }

    logger.debug("getNodeDetails called", { nodeId });
    const groups = flattenGroups(
      await (this as unknown as ESPRMNGUser).getGroups()
    );

    for (const group of groups) {
      const node = await resolveNodeFromGroup(group, nodeId);
      if (node) {
        logger.debug("getNodeDetails completed", {
          nodeId,
          groupId: group.groupId,
          isMatterNode: node instanceof ESPRMNGMatterNode,
        });
        return node;
      }
    }

    throw new Error(`Node ${nodeId} not found in any group`);
  };
