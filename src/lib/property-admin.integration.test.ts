import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";

// Run with disposable fixtures, never with a real tenant's account or property.
// The browser check appoints TEST_PROPERTY_ADMIN_USER_ID to TEST_ASSIGNED_PROPERTY_ID.
const url = process.env["SUPABASE_URL"];
const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
const token = process.env["TEST_PROPERTY_ADMIN_TOKEN"];
const ownerToken = process.env["TEST_SUPERADMIN_TOKEN"];
const assigned = process.env["TEST_ASSIGNED_PROPERTY_ID"];
const unassigned = process.env["TEST_UNASSIGNED_PROPERTY_ID"];
const userId = process.env["TEST_PROPERTY_ADMIN_USER_ID"];
const email = process.env["TEST_PROPERTY_ADMIN_EMAIL"];
const enabled = Boolean(url && key && token && ownerToken && assigned && unassigned && userId && email);

function client(accessToken: string) {
  return createClient(url!, key!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

test("property admin permissions with isolated fixtures", { skip: !enabled }, async (suite) => {
  const admin = client(token!);
  const owner = client(ownerToken!);

  await suite.test("only the superadmin can appoint an existing account", async () => {
    const result = await owner.rpc("appoint_property_admin", { p_property_id: assigned, p_email: email });
    assert.equal(result.error, null);
    assert.ok(result.data);
  });

  await suite.test("an appointment grants administration only for the assigned property", async () => {
    const allowed = await admin.rpc("is_property_admin", { p_property_id: assigned });
    const denied = await admin.rpc("is_property_admin", { p_property_id: unassigned });
    assert.equal(allowed.error, null);
    assert.equal(allowed.data, true);
    assert.equal(denied.error, null);
    assert.equal(denied.data, false);
  });

  await suite.test("an appointed admin can read and edit only assigned property apartments", async () => {
    const own = await admin.from("apartments").select("id").eq("property_id", assigned);
    assert.equal(own.error, null);
    assert.equal(own.data?.length, 1);
    const other = await admin.from("apartments").select("id").eq("property_id", unassigned);
    assert.deepEqual(other.data, []);
    const ownUpdate = await admin.from("apartments").update({ description: "Verified assigned access" })
      .eq("property_id", assigned).select("id");
    assert.equal(ownUpdate.error, null);
    assert.equal(ownUpdate.data?.length, 1);
    const otherUpdate = await admin.from("apartments").update({ description: "Must not be written" })
      .eq("property_id", unassigned).select("id");
    assert.equal(otherUpdate.error, null);
    assert.deepEqual(otherUpdate.data, []);
    const verify = await owner.from("apartments").select("description").eq("property_id", unassigned);
    assert.equal(verify.data?.[0]?.description, null);
  });

  await suite.test("appointed admins cannot appoint or remove admins, even on their assigned property", async () => {
    const appointment = await admin.rpc("appoint_property_admin", { p_property_id: assigned, p_email: email });
    assert.match(appointment.error?.message ?? "", /Only the superadmin/);
    const removal = await admin.rpc("remove_property_admin", { p_property_id: assigned, p_user_id: userId });
    assert.match(removal.error?.message ?? "", /Only the superadmin/);
  });

  await suite.test("appointed admins cannot grant themselves global or extra-property authority", async () => {
    assert.equal((await admin.rpc("is_admin")).data, false);
    const role = await admin.from("user_roles").insert({ user_id: userId, role: "admin" });
    assert.ok(role.error);
    const member = await admin.from("property_members").insert({ property_id: unassigned, user_id: userId, role: "admin" });
    assert.ok(member.error);
    const profile = await admin.from("profiles").update({ role: "admin" }).eq("id", userId).select("id");
    assert.deepEqual(profile.data, []);
    assert.equal((await admin.rpc("is_admin")).data, false);
  });

  await suite.test("cross-property business audit writes are denied", async () => {
    const result = await admin.rpc("log_admin_audit", {
      p_property_id: unassigned, p_event_type: "PERMISSION_CHECK", p_entity_type: "property",
    });
    assert.match(result.error?.message ?? "", /Only an administrator of this property/);
  });

  await suite.test("activity history cannot reveal actions from an unassigned property", async () => {
    const own = await admin.rpc("can_view_property_activity", {
      p_target_user_id: userId, p_metadata: { propertyId: assigned },
    });
    const other = await admin.rpc("can_view_property_activity", {
      p_target_user_id: userId, p_metadata: { propertyId: unassigned },
    });
    assert.equal(own.error, null);
    assert.equal(own.data, true);
    assert.equal(other.error, null);
    assert.equal(other.data, false);
  });

  await suite.test("superadmin authority remains global and cannot be removed by appointment controls", async () => {
    assert.equal((await owner.rpc("is_admin")).data, true);
    assert.equal((await owner.rpc("is_property_admin", { p_property_id: unassigned })).data, true);
    const user = await owner.auth.getUser(ownerToken!);
    assert.ok(user.data.user?.id);
    const result = await owner.rpc("remove_property_admin", {
      p_property_id: assigned, p_user_id: user.data.user!.id,
    });
    assert.match(result.error?.message ?? "", /Superadmin access cannot be removed/);
  });

  await suite.test("the superadmin can revoke an appointment and access ends for the same session", async () => {
    const result = await owner.rpc("remove_property_admin", { p_property_id: assigned, p_user_id: userId });
    assert.equal(result.error, null);
    assert.equal((await admin.rpc("is_property_admin", { p_property_id: assigned })).data, false);
    const rows = await admin.from("properties").select("id").eq("id", assigned);
    assert.equal(rows.error, null);
    assert.deepEqual(rows.data, []);
    const audits = await owner.from("audit_logs").select("event_type").eq("property_id", assigned);
    assert.ok(audits.data?.some((row) => row.event_type === "PROPERTY_ADMIN_APPOINTED"));
    assert.ok(audits.data?.some((row) => row.event_type === "PROPERTY_ADMIN_REMOVED"));
  });
});