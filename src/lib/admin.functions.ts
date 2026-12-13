import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function getAdminClient() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

type AdminClient = Awaited<ReturnType<typeof getAdminClient>>;

/**
 * Attaches a profile to an apartment as a resident and makes sure it has a ledger
 * account. Shared by the link and create flows so both leave the same records.
 */
async function attachResidentAccount(
  admin: AdminClient,
  propertyId: string,
  apartmentId: string,
  userId: string,
) {
  const { data: apartment, error: apartmentError } = await admin.from("apartments")
    .select("id").eq("id", apartmentId).eq("property_id", propertyId).eq("active", true).maybeSingle();
  if (apartmentError) throw new Error(apartmentError.message);
  if (!apartment) throw new Error("The apartment does not belong to this property.");
  const { data: roles, error: rolesError } = await admin.from("user_roles")
    .select("role").eq("user_id", userId).eq("role", "admin");
  if (rolesError) throw new Error(rolesError.message);
  const { data: membership, error: membershipError } = await admin.from("property_members")
    .select("role").eq("property_id", propertyId).eq("user_id", userId).maybeSingle();
  if (membershipError) throw new Error(membershipError.message);
  if (roles?.length || (membership && membership.role !== "resident")) {
    throw new Error("An administrator account cannot be reassigned as a resident.");
  }
  const { data: residence, error: residenceError } = await admin.from("resident_accounts")
    .select("property_id, active").eq("resident_id", userId).maybeSingle();
  if (residenceError) throw new Error(residenceError.message);
  if (residence?.active && residence.property_id !== propertyId) {
    throw new Error("This resident already belongs to another property. Their existing access cannot be moved here.");
  }
  const { error: memberError } = await admin.from("property_members").upsert(
    {
      property_id: propertyId,
      user_id: userId,
      role: "resident",
      apartment_id: apartmentId,
      active: true,
    },
    { onConflict: "property_id,user_id" },
  );
  if (memberError) throw new Error(memberError.message);

  const { data: account, error: accountError } = await admin
    .from("resident_accounts")
    .upsert(
      {
        resident_id: userId,
        property_id: propertyId,
        apartment_id: apartmentId,
        active: true,
      },
      { onConflict: "resident_id" },
    )
    .select("id")
    .single();
  if (accountError) throw new Error(accountError.message);

  const { data: ledger } = await admin
    .from("ledger_accounts")
    .select("id")
    .eq("resident_account_id", account.id)
    .maybeSingle();
  if (!ledger) {
    const { error: ledgerError } = await admin
      .from("ledger_accounts")
      .insert({ resident_account_id: account.id });
    if (ledgerError) throw new Error(ledgerError.message);
  }
}

const createPropertyInput = z.object({
  name: z.string().min(2).max(120),
  address: z.string().max(300).optional().nullable(),
});

/** Creates a property and makes the caller its owner-admin member. */
export const createProperty = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => createPropertyInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: isAdmin, error: roleError } = await context.supabase.rpc("is_admin");
    if (roleError) throw new Error(roleError.message);
    if (!isAdmin) throw new Error("Only the superadmin can create a property.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: property, error } = await supabaseAdmin
      .from("properties")
      .insert({
        name: data.name,
        address: data.address ?? null,
        created_by: context.userId,
        activated_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (error) throw new Error(error.message);

    const { error: memberError } = await supabaseAdmin.from("property_members").insert({
      property_id: property.id,
      user_id: context.userId,
      role: "owner_admin",
    });
    if (memberError) throw new Error(memberError.message);

    return property;
  });

const linkResidentInput = z.object({
  propertyId: z.string().uuid(),
  apartmentId: z.string().uuid(),
  email: z.string().email(),
});

/** Links an existing signed-up user to an apartment as a resident. */
export const linkResident = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => linkResidentInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: isPropertyAdmin, error: roleError } = await context.supabase.rpc(
      "is_property_admin",
      { p_property_id: data.propertyId },
    );
    if (roleError) throw new Error(roleError.message);
    if (!isPropertyAdmin) throw new Error("You do not administer this property.");

    const admin = await getAdminClient();
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id")
      .eq("email", data.email.toLowerCase())
      .maybeSingle();
    if (profileError) throw new Error(profileError.message);
    if (!profile) throw new Error("No account found with that email. Ask them to sign up first.");

    await attachResidentAccount(admin, data.propertyId, data.apartmentId, profile.id);
    return { ok: true };
  });

const createTenantInput = z.object({
  propertyId: z.string().uuid(),
  apartmentId: z.string().uuid(),
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(72),
});

/**
 * Creates a resident sign-in and attaches them to an apartment in one step, so an
 * administrator can onboard a tenant who has not registered yet. The account is
 * created through the auth service so the tenant can sign in immediately.
 */
export const createTenantAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => createTenantInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: isPropertyAdmin, error: roleError } = await context.supabase.rpc(
      "is_property_admin",
      { p_property_id: data.propertyId },
    );
    if (roleError) throw new Error(roleError.message);
    if (!isPropertyAdmin) throw new Error("You do not administer this property.");

    const admin = await getAdminClient();
    const { data: apartment, error: apartmentError } = await context.supabase.from("apartments")
      .select("id").eq("id", data.apartmentId).eq("property_id", data.propertyId).eq("active", true).maybeSingle();
    if (apartmentError) throw new Error(apartmentError.message);
    if (!apartment) throw new Error("The apartment does not belong to this property.");
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email: data.email.toLowerCase(),
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.fullName },
    });
    if (createError) throw new Error(createError.message);

    const userId = created.user?.id;
    if (!userId) throw new Error("The account could not be created.");

    await attachResidentAccount(admin, data.propertyId, data.apartmentId, userId);
    return { ok: true, userId };
  });
