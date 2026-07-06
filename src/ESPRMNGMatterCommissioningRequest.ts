/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNGMatterCommissioningRequestInterface } from "./types/fabric";

/**
 * Represents an RMNG Matter node-association request used for commissioning confirmation.
 * Returned from {@link ESPRMNGFabric.issueNodeNoC} after attestation verify succeeds.
 */
export class ESPRMNGMatterCommissioningRequest
  implements ESPRMNGMatterCommissioningRequestInterface
{
  requestId: string;
  groupId: string;
  status: string;
  description: string;
  certificates?: unknown[];

  constructor(data: ESPRMNGMatterCommissioningRequestInterface) {
    this.requestId = data.requestId;
    this.groupId = data.groupId;
    this.status = data.status;
    this.description = data.description;
    this.certificates = data.certificates;
  }
}
