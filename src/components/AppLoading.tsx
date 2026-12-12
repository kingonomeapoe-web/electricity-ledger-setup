export function AppLoading() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background text-foreground" role="status" aria-live="polite">
      <img src="/pwa-icon-192.png" alt="Electricity Ledger icon" width={96} height={96} fetchPriority="high" className="rounded-2xl" />
      <p className="text-lg font-semibold">Electricity Ledger</p>
      <p className="text-sm text-muted-foreground">Loading your electricity ledger…</p>
    </main>
  );
}