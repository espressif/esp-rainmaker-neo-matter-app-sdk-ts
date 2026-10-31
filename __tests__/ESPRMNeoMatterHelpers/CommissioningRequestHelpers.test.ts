/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  buildAddNodeToMatterFabricBody,
  buildConfirmUserNodeMappingBody,
  buildVerifyNodeAssociationBody,
} from "../../src/services/ESPRMNeoMatterHelpers/CommissioningRequestHelpers";
import { DEFAULT_CONFIRM_CAPABILITY } from "../../src/utils/constants";

describe("[Unit Test]: CommissioningRequestHelpers body builders", () => {
  test("buildConfirmUserNodeMappingBody sends empty object when capabilities omitted", () => {
    expect(buildConfirmUserNodeMappingBody({ requestId: "req-1" })).toEqual({});
    expect(
      buildConfirmUserNodeMappingBody({ requestId: "req-1", capabilities: [] })
    ).toEqual({});
  });

  test("buildConfirmUserNodeMappingBody forwards explicit capabilities", () => {
    expect(
      buildConfirmUserNodeMappingBody({
        requestId: "req-1",
        capabilities: [DEFAULT_CONFIRM_CAPABILITY],
      })
    ).toEqual({ capabilities: [DEFAULT_CONFIRM_CAPABILITY] });
  });

  test("buildVerifyNodeAssociationBody maps challenge_response fields", () => {
    expect(
      buildVerifyNodeAssociationBody({
        requestId: "req-1",
        challengeResponse: "30450221",
        nodeId: "node-1",
      })
    ).toEqual({
      challenge_response: "30450221",
      node_id: "node-1",
    });
  });

  test("buildAddNodeToMatterFabricBody maps nocsr_elements fields", () => {
    expect(
      buildAddNodeToMatterFabricBody({
        requestId: "req-1",
        nocsrElements: "nocsr",
        attestationChallenge: "challenge",
        attestationSignature: "signature",
        nodeId: "node-1",
      })
    ).toEqual({
      nocsr_elements: "nocsr",
      attestation_challenge: "challenge",
      attestation_signature: "signature",
      node_id: "node-1",
    });
  });
});
