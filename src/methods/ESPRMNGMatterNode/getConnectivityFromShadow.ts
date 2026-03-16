/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { Logger } from "@espressif/rmng-base-sdk";
import type { ESPRMNGMatterConnectivity } from "../../types/ESPRMNGMatterNode";
import { MQTT_TRANSPORT_KEY } from "../../utils/constants";

const logger = new Logger("GetConnectivityFromShadow");

/**
 * Reads connectivity and transport from raw shadow (state.reported.online).
 * Only reflects MQTT; RMNG+Matter nodes add matter_local in buildESPRMNGMatterNode.
 *
 * @param rawShadow - Raw shadow object from device state.
 * @returns Connectivity status with transport order and available transports.
 */
export function getConnectivityFromShadow(rawShadow: unknown): ESPRMNGMatterConnectivity {
  logger.debug("getConnectivityFromShadow called");
  const shadow = rawShadow as { state?: { reported?: { online?: boolean } } } | null;
  const online =
    typeof rawShadow === "object" && rawShadow !== null && shadow?.state?.reported?.online === true;
  const transportOrder = online ? [MQTT_TRANSPORT_KEY] : [];
  const availableTransports: Record<string, { type: string; metadata?: Record<string, unknown> }> = {
    [MQTT_TRANSPORT_KEY]: { type: MQTT_TRANSPORT_KEY, metadata: {} },
  };
  logger.debug("getConnectivityFromShadow completed", { isConnected: online });
  return { isConnected: online, transportOrder, availableTransports };
}
