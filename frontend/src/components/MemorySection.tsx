"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  PlusCircle,
  RotateCw,
  Search,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { useDashboardData } from "@/hooks/useDashboardData";
import { formatRelativeTime } from "@/lib/format";
import type { WorkspaceTab } from "@/types/vyapaar";

interface MemorySectionProps {
  refreshKey: number;
  onNavigate: (tab: WorkspaceTab) => void;
}

export function MemorySection({ refreshKey, onNavigate }: MemorySectionProps) {
  const [search, setSearch] = useState("");
  const dashboard = useDashboardData(refreshKey);

  const total = dashboard.aliases?.length ?? 0;

  const filteredAliases = useMemo(() => {
    const aliases = dashboard.aliases ?? [];
    const query = search.trim().toLowerCase();
    if (!query) return aliases;
    return aliases.filter(
      (alias) =>
        alias.alias_term.toLowerCase().includes(query) ||
        alias.canonical_name.toLowerCase().includes(query),
    );
  }, [dashboard.aliases, search]);

  const isSearching = search.trim() !== "";

  return (
    <section aria-labelledby="memory-title" className="space-y-5">
      <PageHeader
        id="memory-title"
        title="Memory"
        description="VyapaarAI remembers the product names you use in your shop."
      />

      <div className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs font-medium text-muted-foreground">
            {dashboard.isLoading
              ? "Loading saved nicknames…"
              : dashboard.error
                ? "Saved nicknames"
                : total === 0
                  ? "No nicknames saved yet"
                  : `${total} ${total === 1 ? "nickname" : "nicknames"} saved`}
          </p>

          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <label htmlFor="alias-search" className="sr-only">
              Search saved nicknames
            </label>
            <input
              id="alias-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search nicknames…"
              className="h-11 w-full rounded-lg border border-border bg-card pl-10 pr-12 text-[16px] text-foreground placeholder:text-muted-foreground/70 transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-0 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          {dashboard.error ? (
            <ErrorState message={dashboard.error} onRetry={dashboard.retry} />
          ) : dashboard.isLoading ? (
            <LoadingRows />
          ) : filteredAliases.length === 0 ? (
            <EmptyState
              isSearching={isSearching}
              onClear={() => setSearch("")}
              onReview={() => onNavigate("new-order")}
            />
          ) : (
            <>
              <div className="hidden items-center justify-between border-b border-border bg-muted/40 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:flex">
                <span>Written as → Saved as</span>
                <span>Usage</span>
              </div>
              <ul className="divide-y divide-border">
                {filteredAliases.map((alias) => (
                  <li
                    key={alias.id}
                    className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                      <span className="text-muted-foreground">
                        <span className="sr-only">Written as </span>“
                        {alias.alias_term}”
                      </span>
                      <ArrowRight
                        className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70"
                        aria-hidden="true"
                      />
                      <span className="font-medium text-foreground">
                        <span className="sr-only">Saved as </span>
                        {alias.canonical_name}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground sm:text-xs">
                      <span className="tabular-nums">
                        Used {alias.usage_count}×
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeTime(alias.updated_at)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function LoadingRows() {
  return (
    <div role="status" aria-label="Loading saved nicknames">
      <div aria-hidden="true" className="divide-y divide-border">
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="h-14 animate-pulse bg-muted/40" />
        ))}
      </div>
    </div>
  );
}

function EmptyState({
  isSearching,
  onClear,
  onReview,
}: {
  isSearching: boolean;
  onClear: () => void;
  onReview: () => void;
}) {
  return (
    <div className="px-6 py-12 text-center">
      <BookOpen
        className="mx-auto h-5 w-5 text-muted-foreground"
        aria-hidden="true"
      />
      <p className="mt-3 text-sm font-semibold text-foreground">
        {isSearching ? "No matching nickname" : "No saved nicknames yet."}
      </p>
      <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">
        {isSearching
          ? "Try a different word, or clear the search to see everything."
          : "When you correct a product name while reviewing an order, VyapaarAI can remember it for next time."}
      </p>
      <button
        type="button"
        onClick={isSearching ? onClear : onReview}
        className="mt-4 inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {isSearching ? (
          <X className="h-4 w-4" aria-hidden="true" />
        ) : (
          <PlusCircle className="h-4 w-4" aria-hidden="true" />
        )}
        {isSearching ? "Clear search" : "Review an order"}
      </button>
    </div>
  );
}

function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div role="alert" className="px-6 py-12 text-center">
      <AlertCircle
        className="mx-auto h-5 w-5 text-warning"
        aria-hidden="true"
      />
      <p className="mt-2 text-sm font-semibold text-foreground">
        Couldn’t load saved nicknames
      </p>
      <p
        className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground"
        title={message}
      >
        Check the shop database connection, then try again.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <RotateCw className="h-4 w-4" aria-hidden="true" />
        Try again
      </button>
    </div>
  );
}
