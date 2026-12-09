import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";

export default function useData(path, enabled = true) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState("");
  const pending = useRef(null);
  const reload = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setError("");
    if (!enabled) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const value = await api(path, { signal: controller.signal });
      if (!controller.signal.aborted) setData(value);
      return value;
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [path, enabled]);
  useEffect(() => {
    reload();
    return () => pending.current?.abort();
  }, [reload]);
  return { data, loading, error, reload };
}
