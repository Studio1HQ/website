"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * A long directory sends only its first rows in the page, so the HTML stays
 * small (Google reads the first 2 MB), and loads the rest from the public JSON
 * file once the page is idle. `load` must be a stable function.
 */
export function useFullList<T>(initial: T[], load?: () => Promise<T[]>) {
  const [items, setItems] = useState(initial);
  const [status, setStatus] = useState<"partial" | "full" | "failed">(
    load ? "partial" : "full",
  );
  const request = useRef<Promise<T[]> | null>(null);

  /** The whole list, fetched once however many times it is asked for. */
  const loadAll = useCallback(() => {
    if (!load) return Promise.resolve(initial);
    request.current ??= load().then(
      (all) => {
        setItems(all);
        setStatus("full");
        return all;
      },
      () => {
        // Let the next ask try again.
        request.current = null;
        setStatus("failed");
        return initial;
      },
    );
    return request.current;
  }, [initial, load]);

  useEffect(() => {
    if (!load) return;
    // Safari has no requestIdleCallback.
    if (typeof window.requestIdleCallback !== "function") {
      const timer = window.setTimeout(loadAll, 600);
      return () => window.clearTimeout(timer);
    }
    const idle = window.requestIdleCallback(() => void loadAll(), {
      timeout: 2000,
    });
    return () => window.cancelIdleCallback(idle);
  }, [load, loadAll]);

  return { items, status, loadAll };
}
