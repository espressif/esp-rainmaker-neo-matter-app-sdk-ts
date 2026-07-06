/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

export {
  MatterSubscriptionChannel,
  transformMatterToRMNG,
} from "./MatterSubscriptionChannel";
export type {
  ESPRMNGMatterAdapter,
  ESPRMNGMatterSubscriptionAdapter,
} from "./MatterSubscriptionChannel";
export type { MatterDeviceUpdate, FabricIdResolver } from "../../types/subscription";
