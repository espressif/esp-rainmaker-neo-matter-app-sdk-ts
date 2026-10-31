/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { isAlreadyConfirmedError } from "../../src/utils/helpers/commissioning";

describe("[Unit Test]: isAlreadyConfirmedError", () => {
  describe("treated as already confirmed", () => {
    test("spec-documented 400 'Invalid request ID'", () => {
      expect(
        isAlreadyConfirmedError(
          Object.assign(new Error("Invalid request ID"), { status: 400 })
        )
      ).toBe(true);
    });

    test("message arriving under responseData", () => {
      expect(
        isAlreadyConfirmedError({
          status: 400,
          responseData: { message: "Invalid request ID" },
        })
      ).toBe(true);
    });

    test.each(["already confirmed", "already mapped", "request not found"])(
      "message %p",
      (message) => {
        expect(isAlreadyConfirmedError(new Error(message))).toBe(true);
      }
    );

    // Undeclared by the spec, kept as defence: this deployment returns codes the
    // spec omits (getNodeConfig maps an undeclared 404 alongside the documented 500).
    test.each([404, 409])("undeclared status %p", (status) => {
      expect(isAlreadyConfirmedError({ status })).toBe(true);
    });
  });

  describe("genuine failures still propagate", () => {
    test.each([
      "Group ID mismatch",
      "Request not in verified status",
      "User ID mismatch",
    ])("message %p", (message) => {
      expect(
        isAlreadyConfirmedError(
          Object.assign(new Error(message), { status: 400 })
        )
      ).toBe(false);
    });

    test("server error", () => {
      expect(
        isAlreadyConfirmedError(
          Object.assign(new Error("Failed to confirm node association"), {
            status: 500,
          })
        )
      ).toBe(false);
    });

    test.each([undefined, null])("%p", (error) => {
      expect(isAlreadyConfirmedError(error)).toBe(false);
    });
  });
});
