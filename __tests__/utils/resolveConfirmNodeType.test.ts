/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  reconcileNodeTypeWithCloud,
  resolveCloudNodeType,
  resolveConfirmNodeType,
} from "../../src/utils/helpers/commissioning";
import { isNodeConfigForbiddenError } from "../../src/services/ESPRMNeoMatterHelpers/nodeCapabilities";
import {
  ESPRMNeoMatterNodeType,
  MatterNodeTypes,
} from "../../src/utils/constants";

describe("[Unit Test]: resolveConfirmNodeType", () => {
  test("explicit pure_matter nodeType wins", () => {
    expect(
      resolveConfirmNodeType({ nodeType: MatterNodeTypes.PURE_MATTER })
    ).toBe(ESPRMNeoMatterNodeType.pureMatter);
  });

  test("explicit hybrid nodeType wins even with isRainmaker false", () => {
    expect(
      resolveConfirmNodeType({
        nodeType: MatterNodeTypes.RMNEO_MATTER,
        metadata: { Matter: { isRainmaker: false } },
      } as never)
    ).toBe(ESPRMNeoMatterNodeType.rmneoMatter);
  });

  test("falls back to metadata.Matter.isRainmaker when nodeType absent", () => {
    expect(
      resolveConfirmNodeType({ metadata: { Matter: { isRainmaker: true } } })
    ).toBe(ESPRMNeoMatterNodeType.rmneoMatter);
    expect(
      resolveConfirmNodeType({ metadata: { Matter: { isRainmaker: "true" } } })
    ).toBe(ESPRMNeoMatterNodeType.rmneoMatter);
    expect(
      resolveConfirmNodeType({ metadata: { Matter: { isRainmaker: false } } })
    ).toBe(ESPRMNeoMatterNodeType.pureMatter);
  });

  test("defaults to pure_matter with no signals", () => {
    expect(resolveConfirmNodeType({})).toBe(ESPRMNeoMatterNodeType.pureMatter);
  });
});

describe("[Unit Test]: reconcileNodeTypeWithCloud", () => {
  // Real ids from a matter_light mirror-firmware node: the cloud minted a
  // RainMaker UUID, so it is a hybrid even though EP0 exposes no RM cluster.
  const MIRROR_NEO_NODE_ID = "0ca7d8dc-b4c2-404e-be33-def7ab4a8b07";
  const MIRROR_MATTER_NODE_ID = "3063613764386463";

  test("demotes pure to hybrid when the cloud minted a distinct node id", () => {
    expect(
      reconcileNodeTypeWithCloud(
        ESPRMNeoMatterNodeType.pureMatter,
        MIRROR_NEO_NODE_ID,
        MIRROR_MATTER_NODE_ID
      )
    ).toBe(ESPRMNeoMatterNodeType.rmneoMatter);
  });

  test("keeps pure when node_id equals matter_node_id", () => {
    expect(
      reconcileNodeTypeWithCloud(
        ESPRMNeoMatterNodeType.pureMatter,
        MIRROR_MATTER_NODE_ID,
        MIRROR_MATTER_NODE_ID
      )
    ).toBe(ESPRMNeoMatterNodeType.pureMatter);
  });

  test("compares ids past 0x prefix and case", () => {
    expect(
      reconcileNodeTypeWithCloud(
        ESPRMNeoMatterNodeType.pureMatter,
        `0x${MIRROR_MATTER_NODE_ID}`,
        MIRROR_MATTER_NODE_ID.toUpperCase()
      )
    ).toBe(ESPRMNeoMatterNodeType.pureMatter);
  });

  test("keeps the probe verdict when either id is missing", () => {
    expect(
      reconcileNodeTypeWithCloud(ESPRMNeoMatterNodeType.pureMatter, "", "")
    ).toBe(ESPRMNeoMatterNodeType.pureMatter);
    expect(
      reconcileNodeTypeWithCloud(
        ESPRMNeoMatterNodeType.pureMatter,
        MIRROR_NEO_NODE_ID,
        undefined
      )
    ).toBe(ESPRMNeoMatterNodeType.pureMatter);
  });

  test("never promotes a probed hybrid to pure", () => {
    expect(
      reconcileNodeTypeWithCloud(
        ESPRMNeoMatterNodeType.rmneoMatter,
        MIRROR_MATTER_NODE_ID,
        MIRROR_MATTER_NODE_ID
      )
    ).toBe(ESPRMNeoMatterNodeType.rmneoMatter);
  });
});

describe("[Unit Test]: resolveCloudNodeType", () => {
  test("undefined when either id is missing", () => {
    expect(resolveCloudNodeType("abc", "")).toBeUndefined();
    expect(resolveCloudNodeType(undefined, "abc")).toBeUndefined();
  });
});

describe("[Unit Test]: isNodeConfigForbiddenError", () => {
  test("true on a 403 status", () => {
    expect(isNodeConfigForbiddenError({ status: 403 })).toBe(true);
  });

  test("true on the cloud's pure-Matter-only message", () => {
    expect(
      isNodeConfigForbiddenError({
        responseData: {
          message: "config write is only allowed for pure Matter nodes",
        },
      })
    ).toBe(true);
  });

  test("false for transient failures that should still be retried", () => {
    expect(isNodeConfigForbiddenError({ status: 500 })).toBe(false);
    expect(
      isNodeConfigForbiddenError(new Error("Network request failed"))
    ).toBe(false);
  });
});
