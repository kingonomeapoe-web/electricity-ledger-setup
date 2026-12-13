import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export function useSessionUser() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    // The authenticated route has already validated the user with getUser().
    // Reading the local session here avoids a second network request that can
    // leave every authenticated page (including Evidence & readings) spinning
    // while a preview/auth refresh is unavailable.
    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setUser(data.session?.user ?? null);
      })
      .catch(() => {
        if (!mounted) return;
        setUser(null);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return { user, loading };
}

export type Membership = {
  property_id: string;
  role: "owner_admin" | "admin" | "resident";
  apartment_id: string | null;
  property_name: string;
};

export function useCurrentProfile() {
  const { user, loading } = useSessionUser();

  const query = useQuery({
    queryKey: ["profile", user?.id],
    staleTime: 0,
    refetchInterval: 30_000,
    enabled: !!user,
    queryFn: async () => {
      const [{ data: profile, error }, { data: members, error: memberError }, { data: isSuperadmin, error: roleError }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user!.id).maybeSingle(),
        supabase
          .from("property_members")
          .select("property_id, role, apartment_id, active, properties(name)")
          .eq("user_id", user!.id)
          .eq("active", true),
        supabase.rpc("is_admin"),
      ]);
      if (error) throw error;
      if (memberError) throw memberError;
      if (roleError) throw roleError;

      let memberships: Membership[] = (members ?? []).map((m) => ({
        property_id: m.property_id,
        role: m.role,
        apartment_id: m.apartment_id,
        property_name:
          (m as unknown as { properties: { name: string } | null }).properties?.name ?? "Property",
      }));

      if (isSuperadmin) {
        const { data: properties, error: propertyError } = await supabase
          .from("properties").select("id, name").eq("active", true).order("created_at");
        if (propertyError) throw propertyError;
        const residents = memberships.filter((m) => m.role === "resident");
        memberships = [...residents, ...(properties ?? []).map((property): Membership => ({
          property_id: property.id, property_name: property.name, role: "owner_admin", apartment_id: null,
        }))];
      }
      return { profile, memberships, isSuperadmin: !!isSuperadmin };
    },
  });

  const memberships = query.data?.memberships ?? [];
  const adminMemberships = memberships.filter(
    (m) => m.role === "owner_admin" || m.role === "admin",
  );

  return {
    user,
    loading: loading || query.isLoading,
    profileError: query.error,
    profile: query.data?.profile ?? null,
    memberships,
    adminMemberships,
    residentMemberships: memberships.filter((m) => m.role === "resident"),
    isAdmin: query.data?.isSuperadmin ?? false,
    isSuperadmin: query.data?.isSuperadmin ?? false,
    refetch: query.refetch,
  };
}
