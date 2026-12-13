import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";

// Use a real resident session so these checks exercise RLS, not administrator access.
const url = process.env["SUPABASE_URL"];
const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
const token = process.env["TEST_RESIDENT_ACCESS_TOKEN"];
const meterId = process.env["TEST_CENTRAL_METER_ID"];
const readingId = process.env["TEST_CENTRAL_READING_ID"];
const evidenceId = process.env["TEST_CENTRAL_EVIDENCE_ID"];
const otherPropertyId = process.env["TEST_OTHER_PROPERTY_ID"];
const enabled = Boolean(url && key && token && meterId && readingId && evidenceId && otherPropertyId);

test("residents can view their property's confirmed central reading and photo", { skip: !enabled }, async () => {
  const resident = createClient(url!, key!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const reading = await resident.from("central_meter_readings")
    .select("id, reading_kwh, confirmed_at, evidence_files(id, storage_path)")
    .eq("meter_id", meterId!).not("confirmed_at", "is", null)
    .order("captured_at", { ascending: false }).order("id").limit(1).single();
  assert.equal(reading.error, null);
  assert.equal(reading.data?.id, readingId);
  assert.ok(reading.data?.confirmed_at);
  const evidence = await resident.from("evidence_files").select("id, storage_path")
    .eq("id", evidenceId!).single();
  assert.equal(evidence.error, null);
  assert.equal(evidence.data?.id, evidenceId);
  assert.ok(evidence.data?.storage_path);
  const signed = await resident.storage.from("electricity-evidence").createSignedUrl(evidence.data!.storage_path, 60);
  assert.equal(signed.error, null);
  const photo = await fetch(signed.data!.signedUrl);
  assert.equal(photo.status, 200);
  assert.ok((await photo.arrayBuffer()).byteLength > 0);
});

test("a resident has no central meter access to an unassigned property", { skip: !enabled }, async () => {
  const resident = createClient(url!, key!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const membership = await resident.rpc("is_property_resident", { p_property_id: otherPropertyId });
  assert.equal(membership.error, null);
  assert.equal(membership.data, false);
  const other = await resident.from("properties").select("id").eq("id", otherPropertyId!);
  assert.equal(other.error, null);
  assert.deepEqual(other.data, []);
});

test("central meter readings and photos remain private to signed-in property members", { skip: !enabled }, async () => {
  const guest = createClient(url!, key!, { auth: { persistSession: false, autoRefreshToken: false } });
  const reading = await guest.from("central_meter_readings").select("id").eq("id", readingId!);
  assert.ok(reading.error || reading.data?.length === 0);
  const evidence = await guest.from("evidence_files").select("id").eq("id", evidenceId!);
  assert.ok(evidence.error || evidence.data?.length === 0);
});