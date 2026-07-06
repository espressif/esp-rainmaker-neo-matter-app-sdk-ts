/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  isMatterNode,
  parseMatterNodeType,
} from "../../src/utils/matterNodeUtils";
import { ESPRMNGMatterNodeType } from "../../src/utils/constants";
import { nodeMatterOnOffDeviceNodeDetails } from "../fixtures/nodeMatterOnOffDevice";

describe("[Unit Test]: matterNodeUtils", () => {
  test("isMatterNode accepts RainMaker-compatible API details", () => {
    expect(isMatterNode(nodeMatterOnOffDeviceNodeDetails)).toBe(true);
  });

  test("parseMatterNodeType returns pureMatter for pure_matter nodes", () => {
    expect(
      parseMatterNodeType(
        "pure_matter",
        nodeMatterOnOffDeviceNodeDetails.metadata.Matter
      )
    ).toBe(ESPRMNGMatterNodeType.pureMatter);
  });
});
