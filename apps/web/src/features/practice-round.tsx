"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, ChevronRight, Gauge, Trophy } from "lucide-react";
import Link from "next/link";
import { api, type Account } from "@/lib/api";
import data from "@/lib/catalog.json";

const slugs = ["signal-pair", "clear-frequency", "monsoon-gauge"];
const round = slugs.map((slug) => data.find((item) => item.slug === slug)!);

export function PracticeRoundCard() {
  return (
    <Link className="round-banner" href="/practice-round">
      <span className="round-icon">
        <Gauge size={25} />
      </span>
      <div>
        <span className="eyebrow">OPEN PRACTICE</span>
        <h2>Signal Sprint</h2>
        <p>Three problems from Easy to Hard. Start whenever you’re ready.</p>
      </div>
      <ChevronRight className="round-chevron" size={20} aria-hidden="true" />
    </Link>
  );
}

export function PracticeRound() {
  const account = useQuery({
    queryKey: ["me"],
    queryFn: () => api<Account>("/users/me"),
  });
  const solved = useQuery({
    queryKey: ["solved"],
    queryFn: () => api<string[]>("/analytics/solved"),
    enabled: !!account.data,
  });
  const done = solved.data
    ? round.filter((problem) => solved.data.includes(problem.slug)).length
    : undefined;
  return (
    <main id="main" className="shell page">
      <Link className="text-link" href="/contests">
        All contests
      </Link>
      <div className="eyebrow practice-kicker">
        <Trophy size={17} /> OPEN PRACTICE
      </div>
      <h1>Signal Sprint</h1>
      <p className="page-lead">
        Work through three problems at your own pace, starting with a warm-up
        and ending with a two-pointer challenge.
      </p>
      {done !== undefined ? (
        <div className="round-progress">
          <label htmlFor="round-progress">
            {done} of {round.length} solved
          </label>
          <progress id="round-progress" value={done} max={round.length} />
        </div>
      ) : (
        !account.data &&
        !account.isPending && (
          <p className="muted">
            <Link className="text-link" href="/login">
              Log in
            </Link>{" "}
            to track accepted solutions.
          </p>
        )
      )}
      <div className="stack">
        {round.map((problem, index) => (
          <Link
            className="panel round-problem"
            key={problem.slug}
            href={
              "/problems/" + problem.slug + (index === 0 ? "?sample=1" : "")
            }
          >
            <div>
              <h2>{problem.title}</h2>
              <p>{problem.summary}</p>
            </div>
            <span className={"difficulty " + problem.difficulty.toLowerCase()}>
              {solved.data?.includes(problem.slug) && (
                <Check size={16} aria-label="Solved" />
              )}
              {problem.difficulty}
            </span>
          </Link>
        ))}
      </div>
    </main>
  );
}
