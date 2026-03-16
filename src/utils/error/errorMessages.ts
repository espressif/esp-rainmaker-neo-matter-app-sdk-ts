/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { MatterValidationErrorCodes } from "../constants";

export const matterValidationErrorMessages: Record<
  keyof typeof MatterValidationErrorCodes,
  string
> = {
  MISSING_MATTER_VENDOR_ID:
    "ESPRMNGMatterValidationError: Matter Vendor ID is required and cannot be empty. Provide matterVendorId in ESPRMNGMatterBase.configure() (e.g. '0x131B').",
  MISSING_MATTER_ADAPTER:
    "ESPRMNGMatterValidationError: Matter adapter is not configured. Configure it using ESPRMNGMatterBase.configure() or setMatterAdapter() before starting commissioning.",
};
