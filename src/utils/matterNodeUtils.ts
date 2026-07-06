/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNGMatterMetadataInterface } from "../types/node/api";
import { ESPRMNGMatterNodeType } from "./constants";

/**
 * Extracts `metadata.Matter` (or `metadata.matter`) from API node details.
 */
function extractMatterMetadata(
  nodeDetails: Record<string, unknown>
): ESPRMNGMatterMetadataInterface | undefined {
  const metadata = nodeDetails.metadata as Record<string, unknown> | undefined;
  const matter = metadata?.Matter ?? metadata?.matter;
  return matter && typeof matter === "object"
    ? (matter as ESPRMNGMatterMetadataInterface)
    : undefined;
}

/**
 * Derives {@link ESPRMNGMatterNodeType} from API node fields.
 */
function parseMatterNodeType(
  nodeType?: string,
  matterMeta?: ESPRMNGMatterMetadataInterface
): ESPRMNGMatterNodeType {
  if (nodeType === ESPRMNGMatterNodeType.pureMatter) {
    return ESPRMNGMatterNodeType.pureMatter;
  }

  if (matterMeta?.isRainmaker === false) {
    return ESPRMNGMatterNodeType.pureMatter;
  }

  return ESPRMNGMatterNodeType.rmngMatter;
}

/**
 * Returns whether API node details represent a Matter node.
 */
function isMatterNode(nodeDetails: Record<string, unknown>): boolean {
  if (nodeDetails.is_matter === true) {
    return true;
  }

  const matterMeta = extractMatterMetadata(nodeDetails);
  if (
    matterMeta?.endpoints &&
    typeof matterMeta.endpoints === "object" &&
    Object.keys(matterMeta.endpoints).length > 0
  ) {
    return true;
  }

  const matterNodeId = nodeDetails.matter_node_id;
  return typeof matterNodeId === "string" && matterNodeId.trim().length > 0;
}

export {
  extractMatterMetadata,
  isMatterNode,
  parseMatterNodeType,
};
