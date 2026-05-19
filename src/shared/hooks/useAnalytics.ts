"use client";

import { useState, useEffect, useCallback } from "react";
import { fetchAnalytics, type Timeframe, type AnalyticsResult } from "@/shared/api/analyticsApi";

export function useAnalytics() {
  const [timeframe, setTimeframe] = useState<Timeframe>("30d");
  const [data, setData] = useState<AnalyticsResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchAnalytics(timeframe);
      setData(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  }, [timeframe]);

  useEffect(() => {
    void load();
  }, [load]);

  return { data, loading, error, timeframe, setTimeframe, reload: load };
}
