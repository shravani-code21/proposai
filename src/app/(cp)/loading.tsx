import { Skeleton } from "@/components/ui/skeleton";

export default function CpLoading() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-9 w-48 rounded-lg" />
      <Skeleton className="h-4 w-72 max-w-full" />
      <Skeleton className="h-24 rounded-2xl border border-border bg-surface" />
      <Skeleton className="h-64 rounded-2xl border border-border bg-surface" />
    </div>
  );
}
