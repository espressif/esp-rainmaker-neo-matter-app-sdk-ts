/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { type SuccessResponse } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric } from "../../ESPRMNeoFabric";
import type { DerivedNodeConfig } from "../../mapping/raise";
import type {
  ESPRMNeoMatterNodeConfigPayload,
  ESPRMNeoNodeConfigWritePayload,
} from "../../types/io/input";
import {
  fetchNodeConfig,
  postSetNodeConfig,
} from "../../services/ESPRMNeoMatterHelpers/NodeConfigHelpers";

declare module "../../ESPRMNeoFabric" {
  interface ESPRMNeoFabric {
    /**
     * Writes the Matter node config (`PUT /v1/groups/{gid}/nodes/{nid}/config`)
     * — the RMNeo metadata channel for pure Matter nodes. The cloud rejects the
     * write with 403 unless the node is tagged pure Matter (capability
     * `["matter"]` without `rmng`), so this must run after a successful
     * confirm.
     *
     * @param nodeId - RMNeo cloud node id (equals the 16-hex matter node id
     * for pure Matter nodes).
     * @param payload - Compressed node config
     * (`{data_model:"matter", info, endpoints}`).
     */
    setNodeConfig(
      nodeId: string,
      payload: ESPRMNeoNodeConfigWritePayload
    ): Promise<SuccessResponse>;

    /**
     * Reads the Matter node config. Resolves `null` when the node has no
     * config yet (the cloud 500s until the first PUT) so display code can fall
     * back to commissioning metadata instead of failing.
     */
    getNodeConfig(
      nodeId: string
    ): Promise<ESPRMNeoMatterNodeConfigPayload | DerivedNodeConfig | null>;
  }
}

ESPRMNeoFabric.prototype.setNodeConfig = async function (
  nodeId: string,
  payload: ESPRMNeoNodeConfigWritePayload
): Promise<SuccessResponse> {
  return postSetNodeConfig(this, nodeId, payload);
};

ESPRMNeoFabric.prototype.getNodeConfig = async function (
  nodeId: string
): Promise<ESPRMNeoMatterNodeConfigPayload | DerivedNodeConfig | null> {
  return fetchNodeConfig(this, nodeId);
};
