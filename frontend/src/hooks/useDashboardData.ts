"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { DashboardInsights, ProductAlias } from "@/types/vyapaar";

export function useDashboardData(refreshKey: number) {
  const [insights, setInsights] = useState<DashboardInsights | null>(null);
  const [aliases, setAliases] = useState<ProductAlias[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError(null);

    Promise.allSettled([
      api.getInsights(controller.signal),
      api.getAliases(controller.signal),
    ])
      .then(([insightsResult, aliasesResult]) => {
        if (controller.signal.aborted) return;
        const errors: string[] = [];
        if (insightsResult.status === "fulfilled") {
          setInsights(insightsResult.value);
        } else {
          errors.push(
            insightsResult.reason instanceof Error
              ? insightsResult.reason.message
              : "Could not load dashboard insights.",
          );
        }
        if (aliasesResult.status === "fulfilled") {
          setAliases(aliasesResult.value);
        } else {
          errors.push(
            aliasesResult.reason instanceof Error
              ? aliasesResult.reason.message
              : "Could not load aliases.",
          );
        }
        const uniqueErrors = Array.from(new Set(errors));
        setError(uniqueErrors.length > 0 ? uniqueErrors.join(" ") : null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [refreshKey, retryTick]);

  return {
    insights,
    aliases,
    isLoading,
    error,
    retry: () => setRetryTick((t) => t + 1),
  };
}
