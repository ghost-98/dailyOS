"use client";

import { useCallback, useEffect, useState } from "react";
import { checkinTable, saveCheckin } from "@/features/data/checkins/api";
import type { DailyCheckinRecord } from "@/types/domain";

let cache: DailyCheckinRecord[] | null = null;
let pending: Promise<DailyCheckinRecord[]> | null = null;

export function loadCheckins(force = false) {
  if (cache && !force) return Promise.resolve(cache);
  if (!pending || force) {
    pending = checkinTable.list().then((rows) => {
      cache = rows;
      pending = null;
      return rows;
    }).catch((error) => {
      pending = null;
      throw error;
    });
  }
  return pending;
}

export function useCheckins() {
  const [checkins, setCheckins] = useState<DailyCheckinRecord[]>(cache ?? []);
  const [isLoading, setIsLoading] = useState(!cache);

  useEffect(() => {
    let alive = true;
    loadCheckins()
      .then((rows) => { if (alive) setCheckins(rows); })
      .catch((error) => console.error("Failed to load check-ins", error))
      .finally(() => { if (alive) setIsLoading(false); });
    return () => { alive = false; };
  }, []);

  const save = useCallback(async (record: DailyCheckinRecord) => {
    const saved = await saveCheckin(record);
    if (!saved) return null;
    setCheckins((current) => {
      const next = [saved, ...current.filter((item) => item.date !== saved.date)].sort((a, b) => b.date.localeCompare(a.date));
      cache = next;
      return next;
    });
    return saved;
  }, []);

  return { checkins, isLoading, save };
}
