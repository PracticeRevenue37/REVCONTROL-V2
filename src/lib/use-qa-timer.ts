import { useEffect, useRef, useState } from "react";
import { rpc } from "@/lib/api";
import { activeSeconds } from "./qa-quality";
export function useQaTimer(encounterId: string | undefined) {
  const session = useRef<string | null>(null),
    pending = useRef(0),
    last = useRef(0),
    visible = useRef(true),
    chain = useRef(Promise.resolve());
  const [error, setError] = useState("");
  const collect = () => {
    const now = performance.now();
    pending.current += activeSeconds(now - last.current, visible.current);
    last.current = now;
    visible.current = document.visibilityState === "visible";
  };
  const flush = async (finish = false) => {
    collect();
    const id = session.current;
    const seconds = Math.min(60, pending.current);
    pending.current -= seconds;
    chain.current = chain.current.then(async () => {
      if (!id) return;
      try {
        await rpc("qa_session_tick", { p_session: id, p_seconds: seconds, p_finish: finish });
      } catch {
        pending.current += seconds;
        setError("Review time could not be saved.");
      }
    });
    await chain.current;
  };
  useEffect(() => {
    let cancelled = false;
    session.current = null;
    pending.current = 0;
    last.current = performance.now();
    visible.current = document.visibilityState === "visible";
    if (encounterId)
      rpc<string>("qa_session_start", { p_encounter: encounterId })
        .then((id) => {
          if (!cancelled) session.current = id;
        })
        .catch(() => setError("Review timing unavailable."));
    const tick = setInterval(() => void flush(), 15000);
    const change = () => {
      void flush();
    };
    document.addEventListener("visibilitychange", change);
    return () => {
      cancelled = true;
      clearInterval(tick);
      document.removeEventListener("visibilitychange", change);
      void flush(true);
    };
  }, [encounterId]);
  return { flush, error };
}
