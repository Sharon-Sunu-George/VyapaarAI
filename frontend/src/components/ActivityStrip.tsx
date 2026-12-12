"use client";

import {
  AlertCircle,
  BookOpen,
  Clock,
  Receipt,
  RotateCw,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useDashboardData } from "@/hooks/useDashboardData";
import { cn } from "@/lib/format";
import type { LedgerFilter, WorkspaceTab } from "@/types/vyapaar";

interface ActivityStripProps {
  refreshKey: number;
  onNavigate: (tab: WorkspaceTab, filter?: LedgerFilter) => void;
}

export function ActivityStrip({ refreshKey, onNavigate }: ActivityStripProps) {
  const dashboard = useDashboardData(refreshKey);

  const totalOrders = dashboard.insights?.total_orders ?? 0;
  const pendingUdhaar = dashboard.insights?.pending_payments ?? 0;
  const savedNicknames = dashboard.insights?.learned_aliases_count ?? 0;
  const showPlaceholder = dashboard.isLoading || dashboard.insights === null;

  return (
    <section aria-label="Shop summary" className="space-y-2">
      {dashboard.error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3.5 py-2 text-xs"
        >
          <span
            className="inline-flex items-center gap-1.5 text-muted-foreground"
            title={dashboard.error}
          >
            <AlertCircle
              className="h-3.5 w-3.5 shrink-0 text-warning"
              aria-hidden="true"
            />
            Couldn’t sync with the shop database. Saved counts may be out of
            date.
          </span>
          <button
            type="button"
            onClick={dashboard.retry}
            className="inline-flex h-11 items-center gap-1.5 rounded-md px-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-xl border border-border bg-card">
        <StatButton
          icon={Receipt}
          label="Confirmed orders"
          value={totalOrders}
          isLoading={showPlaceholder}
          onClick={() => onNavigate("orders", "all")}
        />
        <StatButton
          icon={Clock}
          label="Pending Udhaar"
          value={pendingUdhaar}
          isLoading={showPlaceholder}
          tone={pendingUdhaar > 0 ? "warning" : "default"}
          onClick={() => onNavigate("orders", "pending")}
        />
        <StatButton
          icon={BookOpen}
          label="Saved nicknames"
          value={savedNicknames}
          isLoading={showPlaceholder}
          onClick={() => onNavigate("memory")}
        />
      </div>
    </section>
  );
}

interface StatButtonProps {
  icon: LucideIcon;
  label: string;
  value: number;
  isLoading: boolean;
  tone?: "default" | "warning";
  onClick: () => void;
}

function StatButton({
  icon: Icon,
  label,
  value,
  isLoading,
  tone = "default",
  onClick,
}: StatButtonProps) {
  const isWarning = tone === "warning" && value > 0;

  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex min-w-0 items-center gap-2.5 px-3 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:gap-3 sm:px-4"
    >
      <span
        className={cn(
          "hidden h-8 w-8 shrink-0 place-items-center rounded-md sm:grid",
          isWarning
            ? "bg-warning-bg text-warning"
            : "bg-muted text-muted-foreground transition-colors group-hover:text-primary",
        )}
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span
          className={cn(
            "block text-lg font-semibold leading-none tabular-nums sm:text-xl",
            isWarning ? "text-warning" : "text-foreground",
          )}
        >
          {isLoading ? "—" : value}
        </span>
        <span className="mt-1 block text-[11px] leading-tight text-muted-foreground">
          {label}
        </span>
      </span>
    </button>
  );
}
