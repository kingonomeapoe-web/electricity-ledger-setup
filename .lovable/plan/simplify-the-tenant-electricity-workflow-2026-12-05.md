# Simplify the tenant electricity workflow

## What will change
- Give residents a simpler electricity view: cumulative unit limit, latest confirmed meter reading, remaining units or shortfall, a red low-units warning, the latest meter photo, and receipt submission/status.
- Make the admin Evidence & readings page a tenant master sheet with the same figures for every active apartment, plus a quick way to record a tenant meter photo and reading.
- Reduce the everyday admin path to tenant status and submitted receipts; retain the existing detailed review tools for exceptional cases and keep the current approval and credit checks.

## Technical approach
- Use the existing ledger, receipt, evidence, and submeter-reading tables and their current access rules; no schema or RLS changes.
- Calculate each cumulative limit from recorded opening units and credited units (plus signed ledger corrections), not from the remaining ledger balance. Compare it with the latest confirmed submeter reading; never write a resident balance from the screen.
- Keep receipt approvals and credits on the existing authoritative database function. Keep meter snapshots evidenced and confirmed through the current reading workflow; do not create a new credit route.
- Start with a 20 kWh low-units warning threshold; adjust it if the open question receives a different answer.
- Add focused arithmetic tests using the user-provided examples, then verify the resident and admin pages in the running preview.
