"use client";
import { useQuery } from "@tanstack/react-query";
import { Flame } from "lucide-react";
import Link from "next/link";
import { api, type Problem } from "@/lib/api";
export function Daily({ fallback }: { fallback: Problem }) {
  const query = useQuery({
    queryKey: ["daily"],
    queryFn: () => api<Problem>("/problems/daily"),
  });
  const today = query.data ?? fallback;
  return (
    <main id="main" className="shell page">
      <div className="eyebrow">
        <Flame size={17} /> DAILY CHALLENGE
      </div>
      <h1>{today.title}</h1>
      <p className="page-lead">{today.summary}</p>
      <div className="cluster">
        <span className={"difficulty " + today.difficulty.toLowerCase()}>
          <i />
          {today.difficulty}
        </span>
        {today.tags.map((tag) => (
          <span className="tag" key={tag}>
            {tag}
          </span>
        ))}
      </div>
      <br />
      <Link className="button primary" href={"/problems/" + today.slug}>
        Open workspace
      </Link>
    </main>
  );
}
