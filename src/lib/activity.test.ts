import assert from "node:assert/strict";
import { test } from "node:test";

import {
  authEventToAccountAccess,
  describeDevice,
  normaliseActionName,
} from "@/lib/activity";

test("only a fresh authentication event creates a sign-in audit entry", () => {
  assert.equal(authEventToAccountAccess("SIGNED_IN"), "sign_in");
  assert.equal(authEventToAccountAccess("SIGNED_OUT"), "sign_out");
  for (const event of ["INITIAL_SESSION", "TOKEN_REFRESHED", "USER_UPDATED", "PASSWORD_RECOVERY"]) {
    assert.equal(authEventToAccountAccess(event), null);
  }
});

test("completed workflow events become safe readable activity action names", () => {
  assert.equal(normaliseActionName("RECEIPT_UPLOADED"), "receipt_uploaded");
  assert.equal(normaliseActionName("CENTRAL_READING_CONFIRMED"), "central_reading_confirmed");
  assert.equal(normaliseActionName("not valid!"), "not_valid");
});

test("sign-in device details are understandable without exposing the raw browser string", () => {
  assert.equal(
    describeDevice(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1",
    ),
    "iPhone · Safari",
  );
  assert.equal(
    describeDevice("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36"),
    "Windows computer · Chrome",
  );
  assert.equal(describeDevice(null), "Device not recorded");
});
