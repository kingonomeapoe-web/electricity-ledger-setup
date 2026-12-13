import { createFileRoute, Link } from "@tanstack/react-router";
import { Loader2, Building2, ClipboardList, Receipt, ShieldCheck } from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { useCurrentProfile } from "@/hooks/useAuth";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Electricity Ledger" },
      { name: "description", content: "Your electricity ledger home: receipts, meters and evidence." },
      { property: "og:title", content: "Dashboard — Electricity Ledger" },
      { property: "og:description", content: "Your electricity ledger home: receipts, meters and evidence." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { loading, profile, isAdmin, adminMemberships, residentMemberships } =
    useCurrentProfile();
  if (loading) {
    return (
      <AppShell title="Dashboard">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </AppShell>
    );
  }

  return (
    <AppShell
      title={`Hello, ${profile?.full_name ?? "there"}`}
      subtitle={isAdmin ? "Superadmin" : adminMemberships.length > 0 ? "Property administrator" : "Resident"}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {residentMemberships.length > 0 ? (
          <Card
            icon={Receipt}
            title="My electricity"
            body="Upload a payment receipt and follow its review status."
            to="/resident"
          />
        ) : null}
        {adminMemberships.length > 0 ? (
          <>
            <Card
              icon={ClipboardList}
              title="Review & reconciliation"
              body="Approve payments, confirm readings, classify variances and audit every action."
              to="/review"
            />
            <Card
              icon={ShieldCheck}
              title="Tenant status"
              body="See unit limits, latest readings, remaining units and shortfalls."
              to="/admin"
            />

            <Card
              icon={Building2}
              title="Property setup"
              body="Manage apartments, meters, submeters and resident access."
              to="/setup"
            />
          </>
        ) : null}
        {isAdmin && adminMemberships.length === 0 ? (
          <Card
            icon={Building2}
            title="Create your first property"
            body="Set up a building, its main prepaid meter and apartments."
            to="/setup"
          />
        ) : null}
      </div>

      {!isAdmin && adminMemberships.length === 0 && residentMemberships.length === 0 ? (
        <div className="mt-6 rounded-xl border border-border bg-card p-5">
          <p className="text-sm font-medium">You are not linked to an apartment yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Ask your building administrator to link {profile?.email ?? "your email"} to your unit.
          </p>

        </div>
      ) : null}
    </AppShell>
  );
}

function Card({
  icon: Icon,
  title,
  body,
  to,
}: {
  icon: typeof Receipt;
  title: string;
  body: string;
  to: string;
}) {
  return (
    <Link
      to={to}
      className="rounded-xl border border-border bg-card p-5 transition-colors hover:bg-accent"
    >
      <Icon className="h-5 w-5 text-primary" />
      <p className="mt-3 text-sm font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{body}</p>
    </Link>
  );
}
