"use client";

import { useQuery } from "@tanstack/react-query";
import { Cpu, Sparkles, UserRound } from "lucide-react";
import { api } from "@/lib/api";

type SiteStatus = {
  accountsEnabled?: boolean;
  judgeEnabled: boolean;
  arenaAiEnabled: boolean;
  liveUpdatesEnabled?: boolean;
};

export function useSiteStatus() {
  return useQuery({
    queryKey: ["site-status"],
    queryFn: () => api<SiteStatus>("/site-status"),
    staleTime: 60000,
  });
}

export function SiteAvailability() {
  const { data } = useSiteStatus();
  if (!data) return null;
  return (
    <div className="availability-strip" aria-label="Feature availability">
      {data.accountsEnabled === false && (
        <span data-enabled={false}>
          <UserRound size={15} /> Accounts offline
        </span>
      )}
      <span data-enabled={data.judgeEnabled}>
        <Cpu size={15} />{" "}
        {data.judgeEnabled ? "Code judge enabled" : "Code judge offline"}
      </span>
      <span data-enabled={data.arenaAiEnabled}>
        <Sparkles size={15} />{" "}
        {data.arenaAiEnabled ? "ArenaAI enabled" : "ArenaAI offline"}
      </span>
    </div>
  );
}
