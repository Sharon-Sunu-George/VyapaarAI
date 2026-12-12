"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { OrderResponse } from "@/types/vyapaar";

export function useOrderHistory(search: string, refreshKey: number) {
  const [orders, setOrders] = useState<OrderResponse[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      setIsLoading(true);
      setError(null);
      api
        .getOrders(search, controller.signal)
        .then(setOrders)
        .catch((requestError: unknown) => {
          if (!controller.signal.aborted) {
            setError(
              requestError instanceof Error
                ? requestError.message
                : "Could not load order history.",
            );
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setIsLoading(false);
        });
    }, 300);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [search, refreshKey, retryTick]);

  return {
    orders,
    isLoading,
    error,
    retry: () => setRetryTick((tick) => tick + 1),
  };
}
