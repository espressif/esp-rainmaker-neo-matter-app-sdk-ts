/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { MatterBaseErrorMessages } from "../constants";

/** Fabric-like shape used for node-to-fabric lookup (nodeIds, subgroups, fabricDetails). */
export interface FabricForNodeLookup {
  nodeIds?: string[];
  subgroups?: { nodeIds?: string[] }[];
  fabricDetails?: { fabric_id?: string };
}

/**
 * Finds the fabric ID that contains the given node.
 * Searches fabric.nodeIds and fabric.subgroups[].nodeIds.
 *
 * @param fabrics - Array of fabric-like objects with nodeIds, subgroups, fabricDetails.
 * @param nodeId - Node ID to find.
 * @returns fabric_id of the fabric containing the node.
 * @throws Error when node is not found in any fabric.
 */
export function findFabricIdForNode(
  fabrics: FabricForNodeLookup[],
  nodeId: string
): string {
  for (const fabric of fabrics) {
    const nodeIds = [
      ...(fabric.nodeIds ?? []),
      ...(fabric.subgroups ?? []).flatMap((sg) => sg.nodeIds ?? []),
    ];
    if (nodeIds.includes(nodeId)) {
      const fabricId = fabric.fabricDetails?.fabric_id;
      if (fabricId) return fabricId;
    }
  }
  throw new Error(MatterBaseErrorMessages.NODE_NOT_FOUND_IN_FABRIC(nodeId));
}
