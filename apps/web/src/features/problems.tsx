"use client";
import { useQuery } from "@tanstack/react-query";
import { Bookmark, Braces, Search } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { api, send, type Account, type Problem } from "@/lib/api";
import data from "@/lib/catalog.json";
import { useNotice } from "@/components/providers";

const original = data as Problem[];
const topics = [...new Set(original.flatMap((problem) => problem.tags))].sort();
const perPage = 12;
export function Problems() {
  const params = useSearchParams();
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [difficulty, setDifficulty] = useState("");
  const [topic, setTopic] = useState("");
  const [status, setStatus] = useState(params.get("saved") ? "saved" : "");
  const [page, setPage] = useState(0);
  const account = useQuery({
    queryKey: ["me"],
    queryFn: () => api<Account>("/users/me"),
    retry: false,
  });
  const saved = useQuery({
    queryKey: ["bookmarks"],
    queryFn: () => api<string[]>("/problems/bookmarks"),
    enabled: !!account.data,
  });
  const submissions = useQuery({
    queryKey: ["solved"],
    queryFn: () => api<string[]>("/analytics/solved"),
    enabled: !!account.data && status === "solved",
  });
  const remote = useQuery({
    queryKey: ["catalog"],
    queryFn: () => api<Problem[]>("/problems?size=100"),
  });
  const show = useNotice((s) => s.show);
  const list = (remote.data ?? original).filter(
    (p) =>
      (!difficulty || p.difficulty === difficulty) &&
      (!topic || p.tags.includes(topic)) &&
      (!search ||
        search
          .trim()
          .toLowerCase()
          .split(/\s+/)
          .every((word) =>
            [p.title, p.statement, ...p.tags]
              .join(" ")
              .toLowerCase()
              .includes(word),
          )) &&
      (!status ||
        (status === "saved"
          ? saved.data?.includes(p.slug)
          : submissions.data?.includes(p.slug))),
  );
  const total = Math.max(1, Math.ceil(list.length / perPage));
  const current = Math.min(page, total - 1);
  async function bookmark(slug: string) {
    if (!account.data) {
      show({ detail: "Log in to sync your bookmarks.", error: true });
      return;
    }
    const exists = saved.data?.includes(slug);
    try {
      await send(
        "/problems/" + slug + "/bookmark",
        undefined,
        exists ? "DELETE" : "PUT",
      );
      await saved.refetch();
      show({ detail: exists ? "Bookmark removed." : "Problem bookmarked." });
    } catch (e) {
      show({ detail: (e as Error).message, error: true });
    }
  }
  return (
    <main id="main" className="shell page">
      <div className="eyebrow">
        <Braces size={17} /> PRACTICE
      </div>
      <h1>Problem library</h1>
      <p className="page-lead">
        Explore {(remote.data ?? original).length} original challenges across
        algorithms and data structures.
      </p>
      <div
        className="catalog-difficulties"
        aria-label="Quick difficulty filters"
      >
        {(["Easy", "Medium", "Hard"] as const).map((level) => (
          <button
            type="button"
            key={level}
            aria-pressed={difficulty === level}
            onClick={() => {
              setDifficulty(difficulty === level ? "" : level);
              setPage(0);
            }}
          >
            <span className={"difficulty " + level.toLowerCase()}>
              <i />
              {level}
            </span>
            <strong>
              {
                (remote.data ?? original).filter(
                  (problem) => problem.difficulty === level,
                ).length
              }
            </strong>
          </button>
        ))}
      </div>
      <div className="filters" id="practice">
        <label className="search-field">
          <Search size={18} />
          <input
            aria-label="Search problems"
            placeholder="Search problems…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
          />
        </label>
        <select
          aria-label="Difficulty"
          value={difficulty}
          onChange={(e) => {
            setDifficulty(e.target.value);
            setPage(0);
          }}
        >
          <option value="">All difficulties</option>
          {["Easy", "Medium", "Hard"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select
          aria-label="Topic"
          value={topic}
          onChange={(e) => {
            setTopic(e.target.value);
            setPage(0);
          }}
        >
          <option value="">All topics</option>
          {topics.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select
          aria-label="Progress filter"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(0);
          }}
        >
          <option value="">All problems</option>
          <option value="saved">Bookmarked</option>
          <option value="solved">Solved</option>
        </select>
      </div>
      {status && !account.data && (
        <p className="muted">
          <Link className="text-link" href="/login">
            Log in
          </Link>{" "}
          to view your {status === "saved" ? "bookmarks" : "progress"}.
        </p>
      )}
      <div className="catalog-table">
        <div className="catalog-label">
          <span>#</span>
          <span>PROBLEM</span>
          <span>DIFFICULTY</span>
          <span>TOPICS</span>
          <span />
        </div>
        {list.slice(current * perPage, (current + 1) * perPage).map((p) => (
          <div className="catalog-row" key={p.slug}>
            <span className="muted">{p.id}</span>
            <Link href={"/problems/" + p.slug}>{p.title}</Link>
            <span className={"difficulty " + p.difficulty.toLowerCase()}>
              <i />
              {p.difficulty}
            </span>
            <div>
              {p.tags.map((t) => (
                <button
                  className={"tag " + (topic === t ? "active" : "")}
                  key={t}
                  onClick={() => {
                    setTopic(topic === t ? "" : t);
                    setPage(0);
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
            <button
              className="icon-button"
              aria-label={"Bookmark " + p.title}
              aria-pressed={saved.data?.includes(p.slug) ?? false}
              onClick={() => void bookmark(p.slug)}
            >
              <Bookmark
                size={15}
                fill={saved.data?.includes(p.slug) ? "currentColor" : "none"}
              />
            </button>
          </div>
        ))}
        {!list.length && (
          <div className="empty">No problems match these filters.</div>
        )}
      </div>
      <div className="pagination">
        <span>
          {list.length} problems · Page {current + 1} of {total}
        </span>
        <button
          className="button small secondary"
          disabled={current === 0}
          onClick={() => setPage(current - 1)}
        >
          Previous
        </button>
        <button
          className="button small secondary"
          disabled={current + 1 === total}
          onClick={() => setPage(current + 1)}
        >
          Next
        </button>
      </div>
    </main>
  );
}
