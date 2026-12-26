export default function AdminLoading() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="h-9 w-56 rounded-lg bg-bg-elevated" />
      <div className="h-4 w-96 max-w-full rounded bg-bg-elevated" />
      <div className="h-24 rounded-2xl border border-border bg-surface" />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-56 rounded-2xl border border-border bg-surface" />
        <div className="h-56 rounded-2xl border border-border bg-surface" />
      </div>
    </div>
  );
}
