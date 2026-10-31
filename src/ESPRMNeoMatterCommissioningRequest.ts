/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNeoMatterCommissioningRequestInterface } from "./types/fabric";

/**
 * Represents an RMNeo Matter node-association request used for commissioning confirmation.
 * Returned from {@link ESPRMNeoFabric!ESPRMNeoFabric.issueNodeNoC} after attestation verify succeeds.
 */
export class ESPRMNeoMatterCommissioningRequest implements ESPRMNeoMatterCommissioningRequestInterface {
  requestId: string;
  groupId: string;
  status: string;
  description: string;
  certificates?: unknown[];

  constructor(data: ESPRMNeoMatterCommissioningRequestInterface) {
    this.requestId = data.requestId;
    this.groupId = data.groupId;
    this.status = data.status;
    this.description = data.description;
    this.certificates = data.certificates;
  }
}
