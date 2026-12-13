<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Use `unit-limits.ts` for informational cumulative allowances and warning arithmetic; never derive allowances from a remaining ledger balance.
- Use `tenant-electricity.ts` for complete paginated ledger reads and confirmed-only latest meter snapshots, so resident and admin summaries agree.
- Keep `UnitSummary` shared between tenant and resident views; meter capture remains in the existing SubmeterPanel and credits remain on the authoritative credit function.
- Gate remaining units and shortfall in the shared summary with `currentMeterPosition`: require a confirmed photographed reading from the current Africa/Lagos calendar month, so historical snapshots cannot imply current balances.
- Refresh tenant summary query keys after confirmed readings or payment review changes so displayed snapshots and allowances do not stay stale.
- Evidence SELECT access must include confirmed submeter photos for the active resident of that apartment, not every property resident; otherwise the shared summary incorrectly treats current readings as historical.
- Keep admin load previews read-only against the complete tenant ledger; entered naira amounts never imply units, and previews cannot create credits.
- Keep manual meter entry accessible before OCR finishes; OCR must not overwrite an administrator's typed reading, because confirmed human figures are authoritative.
- Create resident sign-ins through `createTenantAccount` in `admin.functions.ts`, which goes through the auth service; never insert into `auth.users` directly, because such rows cannot sign in.
- Use the existing electricity artwork for manifest icons, browser icon fallbacks, startup images, and the shared router pending screen; keep installability manifest-only to avoid stale app-shell caches.
- Record sign-ins, page visits, and successful user actions through `activity.ts` into the immutable account activity store; keep `audit_logs` for authoritative business changes and scope activity reads to administered property memberships.

- Treat `is_admin()` backed by protected `user_roles` as superadmin authority; never authorize from `profiles.role`, so property appointments cannot confer global rights.
- Appoint and revoke admins only through the superadmin-only property RPCs; keep membership client writes revoked and preserve existing owner/resident accounts.
- Use `PropertyAdminPanel` in Setup for appointments, and derive navigation/property choices from active memberships (all active properties for superadmins), so property admins never query stale or unassigned selections.
- Enforce property authority in credit and consumption functions and validate apartment/property ownership before privileged resident linking, so assigned admins cannot affect another property.
- Keep `ResidentCentralMeter` read-only and scoped to the resident account's property; show the latest confirmed active main-meter snapshot and refresh its query after confirmation, because building readings must never change personal allowances.
