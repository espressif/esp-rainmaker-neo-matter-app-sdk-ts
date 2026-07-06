/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGNode } from "@espressif/rmng-base-sdk";
import type { NodeConfig } from "@espressif/rmng-base-sdk";

/**
 * Builds a minimal RMNG node when cloud `/config` is unavailable (Matter-only path).
 */
export function createMinimalRmngNode(
  nodeId: string,
  groupId: string,
  subgroupId?: string
): ESPRMNGNode {
  const config = {
    node_id: nodeId,
    devices: [],
    services: [],
    config: {},
  } as NodeConfig;

  return subgroupId
    ? new ESPRMNGNode(config, groupId, subgroupId)
    : new ESPRMNGNode(config, groupId);
}
