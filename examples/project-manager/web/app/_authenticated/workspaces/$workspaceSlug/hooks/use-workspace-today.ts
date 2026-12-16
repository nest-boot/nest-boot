import { useEffect, useState } from "react";

import { workspaceToday } from "@/lib/workspace-date";

import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";

export function useWorkspaceToday() {
  const { timezone } = useSelectedWorkspaceContext();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = window.setInterval(tick, 30_000);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, []);
  return workspaceToday(timezone, now);
}
