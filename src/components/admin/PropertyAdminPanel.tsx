import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { recordUserAction } from "@/lib/activity";

export function PropertyAdminPanel({ propertyId }: { propertyId: string }) {
  const [email, setEmail] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["property-admins", propertyId],
    queryFn: async () => {
      const { data, error } = await supabase.from("property_members")
        .select("id, user_id, profiles(full_name, email)")
        .eq("property_id", propertyId).eq("role", "admin").eq("active", true)
        .order("created_at");
      if (error) throw error;
      return data;
    },
  });

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["property-admins", propertyId] }),
      queryClient.invalidateQueries({ queryKey: ["profile"] }),
      queryClient.invalidateQueries({ queryKey: ["review-audit", propertyId] }),
      queryClient.invalidateQueries({ queryKey: ["review-user-activity", propertyId] }),
    ]);
  }

  const appoint = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("appoint_property_admin", {
        p_property_id: propertyId, p_email: email.trim(),
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      setEmail("");
      toast.success("Administrator appointed for this property only.");
      await recordUserAction("property_admin_appointed", { propertyId });
      await refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const remove = useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.rpc("remove_property_admin", {
        p_property_id: propertyId, p_user_id: userId,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      setRemoving(null);
      toast.success("Administrator access removed from this property.");
      await recordUserAction("property_admin_removed", { propertyId });
      await refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <section className="rounded-xl border border-border bg-card p-5" aria-labelledby="property-admin-title">
      <h2 id="property-admin-title" className="flex items-center gap-2 text-sm font-semibold">
        <ShieldCheck className="h-4 w-4 text-primary" /> Property administrators
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Only you, the superadmin, can appoint or remove admins. Each appointment grants access
        to this property only—not other properties or admin appointments. Your superadmin access stays unchanged.
      </p>
      <form className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={(event) => {
        event.preventDefault();
        appoint.mutate();
      }}>
        <div className="min-w-0 flex-1 space-y-1.5">
          <Label htmlFor="property-admin-email">Admin account email</Label>
          <Input id="property-admin-email" type="email" autoComplete="email" required
            value={email} onChange={(event) => setEmail(event.target.value)} />
        </div>
        <Button type="submit" disabled={!email.trim() || appoint.isPending || remove.isPending}>
          {appoint.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Appoint admin
        </Button>
      </form>
      <p className="mt-2 text-xs text-muted-foreground">
        They must already have a signed-up account. Use a separate admin account rather than replacing a resident’s access.
      </p>
      <div className="mt-4 border-t border-border pt-4">
        {query.isLoading ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          : query.isError ? <p role="alert" className="text-sm text-destructive">Unable to load property admins. <button type="button" className="underline" onClick={() => void query.refetch()}>Try again</button></p>
          : !query.data?.length ? <p className="text-sm text-muted-foreground">No appointed admins for this property yet.</p>
          : <ul className="divide-y divide-border">
            {query.data.map((member) => (
              <li key={member.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{member.profiles?.full_name ?? "Administrator"}</p>
                  <p className="break-all text-xs text-muted-foreground">{member.profiles?.email}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Assigned property only</p>
                </div>
                {removing === member.user_id ? <div className="flex flex-col gap-2">
                  <Button type="button" size="sm" variant="destructive" disabled={remove.isPending}
                    onClick={() => remove.mutate(member.user_id)}>Confirm removal</Button>
                  <Button type="button" size="sm" variant="ghost" disabled={remove.isPending}
                    onClick={() => setRemoving(null)}>Cancel</Button>
                </div> : <Button type="button" size="sm" variant="outline"
                  disabled={appoint.isPending || remove.isPending}
                  aria-label={`Remove admin ${member.profiles?.full_name ?? "Administrator"}`}
                  onClick={() => setRemoving(member.user_id)}>Remove access</Button>}
              </li>
            ))}
          </ul>}
      </div>
    </section>
  );
}