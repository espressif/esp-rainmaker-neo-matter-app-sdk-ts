/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * A pure Matter node has no firmware to report its params to the cloud, so the
 * app acts as its reporter: every param value the SDK learns over the fabric
 * (a write it made, a read, a subscription report) is relayed into the node's
 * AWS IoT shadow as `state.reported.params`, exactly where a native RainMaker
 * Neo node's firmware would put it. Other phones and the cloud then see the
 * node like any other. The SDK decides *when*; the app supplies *how*
 * (`ESPRMNeoMatterBaseConfig.shadowReporter`, publishing on its MQTT session).
 */

import { Logger } from "@espressif/rainmaker-neo-base-sdk";
import type { ESPRMNeoMatterNode } from "../../ESPRMNeoMatterNode";
import type { ESPRMNeoMatterBaseConfig } from "../../types/io/input";

const logger = new Logger("DerivedShadowRelay");

export type ShadowParams = Record<string, Record<string, unknown>>;
export type ShadowReporter = ESPRMNeoMatterBaseConfig["shadowReporter"];

// The reporter lives here rather than on ESPRMNeoMatterBase so this module
// (reached from the subscription channel) does not import Base back — Base
// imports the channel, and that made an import cycle.
let shadowReporter: ShadowReporter;

/** Install (or clear, with undefined) the app's shadow reporter. */
export function setShadowReporter(reporter: ShadowReporter): void {
  shadowReporter = reporter;
}

export function getShadowReporter(): ShadowReporter {
  return shadowReporter;
}

/** Relay `params` ({deviceId: {paramId: value}}) to the node's shadow. Fire-and-forget. */
export function reportDerivedParams(
  node: ESPRMNeoMatterNode,
  params: ShadowParams
): void {
  const reporter = shadowReporter;
  if (!node.derivedConfig || !reporter || Object.keys(params).length === 0) {
    return;
  }
  void reporter(node.nodeId, node.getShadowName(), params).catch(
    (error: unknown) => {
      logger.debug("shadow report failed", {
        nodeId: node.nodeId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  );
}
