import assert from "node:assert/strict";
import { test } from "node:test";

// Run against a real resident session, never an administrator/service-role token.
// Supply TEST_RESIDENT_ACCESS_TOKEN, TEST_OWN_METER_EVIDENCE_ID and
// TEST_OTHER_METER_EVIDENCE_ID alongside the Cloud URL and publishable key.
const token = process.env["TEST_RESIDENT_ACCESS_TOKEN"];
const ownId = process.env["TEST_OWN_METER_EVIDENCE_ID"];
const otherId = process.env["TEST_OTHER_METER_EVIDENCE_ID"];
const url = process.env["SUPABASE_URL"];
const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
const enabled = Boolean(token && ownId && otherId && url && key);

async function evidence(id: string) {
  const response = await fetch(
    `${url}/rest/v1/evidence_files?select=id,storage_path&id=eq.${id}`,
    { headers: { apikey: key!, Authorization: `Bearer ${token}` } },
  );
  assert.equal(response.status, 200);
  return await response.json() as { id: string; storage_path: string }[];
}

test("an active resident can read the photo attached to their confirmed submeter reading", { skip: !enabled }, async () => {
  const rows = await evidence(ownId!);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.id, ownId);
  assert.ok(rows[0]?.storage_path);
});

test("a resident cannot read another apartment's meter photo metadata", { skip: !enabled }, async () => {
  assert.deepEqual(await evidence(otherId!), []);
});