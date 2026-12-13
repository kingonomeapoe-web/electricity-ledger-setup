import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, RefreshCw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { describeDevice } from "@/lib/activity";
import { formatDateTime } from "@/lib/audit";

type ActivityRow = {
  id: string;
  user_id: string;
  full_name: string | null;
  email: string | null;
  event_type: string;
  action_name: string | null;
  page_path: string | null;
  user_agent: string | null;
  occurred_at: string;
};

type ActivityFilter = "all" | "access" | "page_view" | "action";

function eventLabel(row: ActivityRow): string {
  if (row.event_type === "sign_in") return "Signed in";
  if (row.event_type === "sign_out") return "Signed out";
  if (row.event_type === "page_view") return "Page visit";
  return "Completed action";
}

function eventDetails(row: ActivityRow): string {
  if (row.event_type === "sign_in" || row.event_type === "sign_out") {
    return describeDevice(row.user_agent);
  }
  if (row.event_type === "page_view") return row.page_path ?? "Page not recorded";
  const action = row.action_name?.replace(/_/g, " ") ?? "Action not recorded";
  return row.page_path ? `${action} · ${row.page_path}` : action;
}

export function UserActivityPanel({ propertyId }: { propertyId: string }) {
  const [filter, setFilter] = useState<ActivityFilter>("all");

  const query = useQuery({
    queryKey: ["review-user-activity", propertyId],
    enabled: !!propertyId,
    queryFn: async () => {
      const { data: members, error: memberError } = await supabase
        .from("property_members")
        .select("user_id")
        .eq("property_id", propertyId)
        .eq("active", true)
        .limit(1000);
      if (memberError) throw memberError;
      const userIds = (members ?? []).map((member) => member.user_id);
      if (userIds.length === 0) return [] as ActivityRow[];

      const { data, error } = await supabase
        .from("account_access_events")
        .select(
          "id, user_id, full_name, email, event_type, action_name, page_path, user_agent, occurred_at",
        )
        .in("user_id", userIds)
        .order("occurred_at", { ascending: false })
        .limit(300);
      if (error) throw error;
      return data as ActivityRow[];
    },
  });

  const rows = (query.data ?? []).filter((row) => {
    if (filter === "all") return true;
    if (filter === "access") return row.event_type === "sign_in" || row.event_type === "sign_out";
    return row.event_type === filter;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">User activity</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Sign-ins, page visits and completed actions for accounts linked to this property.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={filter} onValueChange={(value) => setFilter(value as ActivityFilter)}>
            <SelectTrigger className="w-[190px]" aria-label="Filter user activity">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All activity</SelectItem>
              <SelectItem value="access">Sign-ins &amp; sign-outs</SelectItem>
              <SelectItem value="page_view">Page visits</SelectItem>
              <SelectItem value="action">Completed actions</SelectItem>
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Refresh user activity"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            <RefreshCw className={query.isFetching ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
          </Button>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Entries are immutable and begin when this feature is enabled. Closing a browser without
        signing out does not create a sign-out entry.
      </p>

      {query.isLoading ? (
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      ) : query.isError ? (
        <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
          <p className="font-medium text-destructive">User activity could not be loaded.</p>
          <p className="mt-1 text-muted-foreground">Check your connection and try again.</p>
        </div>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No matching user activity has been recorded yet.</p>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-xl border border-border md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>Activity</TableHead>
                  <TableHead>Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="whitespace-nowrap text-xs">
                      {formatDateTime(row.occurred_at)}
                    </TableCell>
                    <TableCell>
                      <span className="block text-sm">{row.full_name ?? "Unknown user"}</span>
                      <span className="block text-xs text-muted-foreground">{row.email ?? "—"}</span>
                    </TableCell>
                    <TableCell>
                      <Badge variant={row.event_type === "action" ? "secondary" : "outline"}>
                        {eventLabel(row)}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-[360px] text-xs text-muted-foreground">
                      {eventDetails(row)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="space-y-3 md:hidden">
            {rows.map((row) => (
              <div key={row.id} className="rounded-xl border border-border bg-card p-4 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <Badge variant={row.event_type === "action" ? "secondary" : "outline"}>
                    {eventLabel(row)}
                  </Badge>
                  <span className="text-right text-xs text-muted-foreground">
                    {formatDateTime(row.occurred_at)}
                  </span>
                </div>
                <p className="mt-2 font-medium">{row.full_name ?? "Unknown user"}</p>
                <p className="text-xs text-muted-foreground">{row.email ?? "—"}</p>
                <p className="mt-2 text-xs text-muted-foreground">{eventDetails(row)}</p>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
