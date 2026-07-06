/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { Logger } from "@espressif/rmng-base-sdk";
import { ESPRMNGMatterNode } from "../../ESPRMNGMatterNode";
import type { ESPRMNGMatterMetadataInterface } from "../../types/node/api";
import { loadLocalMatterMetadataRecord } from "../../storage/ESPRMNGMatterLocalMetadataStorage";
import { matterDataToEspMetadata } from "../../utils/helpers/matterDataToMetadata";

const logger = new Logger("GetMatterMetadata");

declare module "../../ESPRMNGMatterNode" {
  interface ESPRMNGMatterNode {
    /**
     * Returns Matter metadata for this node.
     *
     * For API-backed nodes, returns the in-memory `metadata.Matter` payload.
     * For pure-Matter (or locally hydrated) nodes, falls back to persisted
     * `matter_data` from local storage (native readAttributes topology).
     *
     * @returns Matter metadata, or `undefined` when none is available.
     */
    getMatterMetadata(): Promise<ESPRMNGMatterMetadataInterface | undefined>;
  }
}

function resolveMetadataFallbacks(
  node: ESPRMNGMatterNode,
  localRecord: Record<string, unknown> | null,
  matterData: Record<string, unknown> | undefined
): { deviceName?: string; deviceType?: number } {
  const info = matterData?.info as { name?: string; type?: number } | undefined;
  return {
    deviceName:
      node.matterMetadata?.deviceName ??
      (localRecord?.deviceName as string | undefined) ??
      info?.name,
    deviceType:
      node.matterMetadata?.deviceType ??
      (localRecord?.deviceType as number | undefined) ??
      info?.type,
  };
}

ESPRMNGMatterNode.prototype.getMatterMetadata =
  async function (): Promise<ESPRMNGMatterMetadataInterface | undefined> {
    logger.debug("getMatterMetadata called", { nodeId: this.nodeId });

    const localRecord = this.nodeId
      ? await loadLocalMatterMetadataRecord(this.nodeId)
      : null;
    const matterData = localRecord?.matter_data as
      | Record<string, unknown>
      | undefined;

    if (matterData) {
      const fromLocal = matterDataToEspMetadata(
        matterData,
        resolveMetadataFallbacks(this, localRecord, matterData)
      );
      if (fromLocal) {
        logger.debug("getMatterMetadata completed from local matter_data");
        return {
          ...fromLocal,
          isRainmaker: this.matterMetadata?.isRainmaker ?? fromLocal.isRainmaker,
          group_id: this.matterMetadata?.group_id ?? fromLocal.group_id,
        };
      }
    }

    logger.debug("getMatterMetadata completed from node.matterMetadata");
    return this.matterMetadata;
  };
