/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collectMatterHexOwners,
  isMatterHexAliasOfRainmakerThing,
  isMatterOperationalHexNodeId,
  isRainmakerThingNodeId,
  isRmneoHybridMatterCapability,
  isRmneoPureMatterCapability,
  resolveRmneoNodeCapabilityContext,
} from "../../src/services/ESPRMNeoMatterHelpers/nodeCapabilities";

const MATTER_HEX_ID = "064E38478154D66B";
const THING_NAME = "8b6c2a1e-0f5d-4c3b-9a87-6e5d4c3b2a19";

describe("[Unit Test]: nodeCapabilities", () => {
  test("parses real wire shape: capabilities array + capability_details sibling", () => {
    const ctx = resolveRmneoNodeCapabilityContext({
      capabilities: ["matter"],
      capability_details: { matter: { matter_node_id: MATTER_HEX_ID } },
    } as never);

    expect(ctx.hasMatter).toBe(true);
    expect(ctx.hasRmneo).toBe(false);
    expect(ctx.isRainmakerMatter).toBe(false);
    expect(ctx.matterNodeId).toBe(MATTER_HEX_ID);
    expect(isRmneoPureMatterCapability(ctx, MATTER_HEX_ID)).toBe(true);
    expect(isRmneoHybridMatterCapability(ctx, MATTER_HEX_ID)).toBe(false);
  });

  test("parses legacy keyed-object capabilities shape", () => {
    const ctx = resolveRmneoNodeCapabilityContext({
      capabilities: { matter: { matter_node_id: MATTER_HEX_ID } },
    } as never);

    expect(ctx.hasMatter).toBe(true);
    expect(ctx.matterNodeId).toBe(MATTER_HEX_ID);
    expect(isRmneoPureMatterCapability(ctx, MATTER_HEX_ID)).toBe(true);
  });

  test("hybrid: rmng + matter capabilities is not pure", () => {
    const ctx = resolveRmneoNodeCapabilityContext({
      capabilities: ["rmng", "matter"],
      capability_details: { matter: { matter_node_id: MATTER_HEX_ID } },
    } as never);

    expect(ctx.hasRmneo).toBe(true);
    expect(isRmneoHybridMatterCapability(ctx, THING_NAME)).toBe(true);
    expect(isRmneoPureMatterCapability(ctx, THING_NAME)).toBe(false);
  });

  test("rmng-only node is neither pure nor hybrid matter", () => {
    const ctx = resolveRmneoNodeCapabilityContext({
      capabilities: ["rmng"],
      capability_details: { rmng: {} },
    } as never);

    expect(ctx.hasMatter).toBe(false);
    expect(isRmneoPureMatterCapability(ctx, THING_NAME)).toBe(false);
    expect(isRmneoHybridMatterCapability(ctx, THING_NAME)).toBe(false);
  });

  test("missing node_details entry yields inert context", () => {
    const ctx = resolveRmneoNodeCapabilityContext(undefined);
    expect(ctx.hasMatter).toBe(false);
    expect(ctx.hasRmneo).toBe(false);
    expect(isRmneoPureMatterCapability(ctx)).toBe(false);
  });

  test("is_rainmaker flag marks hybrid even without rmng capability", () => {
    const ctx = resolveRmneoNodeCapabilityContext({
      capabilities: ["matter"],
      capability_details: {
        matter: { matter_node_id: MATTER_HEX_ID, is_rainmaker: true },
      },
    } as never);

    expect(ctx.isRainmakerMatter).toBe(true);
    expect(isRmneoHybridMatterCapability(ctx, MATTER_HEX_ID)).toBe(true);
    expect(isRmneoPureMatterCapability(ctx, MATTER_HEX_ID)).toBe(false);
  });

  test("node id format helpers distinguish thing UUID vs matter hex", () => {
    expect(isMatterOperationalHexNodeId(MATTER_HEX_ID)).toBe(true);
    expect(isMatterOperationalHexNodeId(THING_NAME)).toBe(false);
    expect(isRainmakerThingNodeId(THING_NAME)).toBe(true);
    expect(isRainmakerThingNodeId(MATTER_HEX_ID)).toBe(false);
  });

  test("matter hex alias of a hybrid thing is detected via owners map", () => {
    const owners = collectMatterHexOwners({
      [THING_NAME]: {
        capabilities: ["rmng", "matter"],
        capability_details: { matter: { matter_node_id: MATTER_HEX_ID } },
      },
    } as never);

    expect(owners.get(MATTER_HEX_ID)).toBe(THING_NAME);
    expect(isMatterHexAliasOfRainmakerThing(MATTER_HEX_ID, owners)).toBe(true);
    // A pure node owning its own id is not an alias.
    const selfOwned = collectMatterHexOwners({
      [MATTER_HEX_ID]: {
        capabilities: ["matter"],
        capability_details: { matter: { matter_node_id: MATTER_HEX_ID } },
      },
    } as never);
    expect(isMatterHexAliasOfRainmakerThing(MATTER_HEX_ID, selfOwned)).toBe(
      false
    );
  });
});
