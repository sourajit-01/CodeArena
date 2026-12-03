"use client";
import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useState } from "react";
import {
  activeVerdicts,
  api,
  dateLabel,
  send,
  type Contest,
  type Ranking,
  type Post,
  type Submission,
  verdictLabel,
} from "@/lib/api";
import { Rankings, Status } from "@/features/portal";
import { isLanguage } from "@/lib/languages";
import { useSiteStatus } from "@/components/site-availability";

const CodeDiff = dynamic(
  () => import("@/features/monaco").then((module) => module.SubmissionDiff),
  {
    ssr: false,
    loading: () => (
      <div className="skeleton" aria-label="Loading code comparison" />
    ),
  },
);

export const detailPages = [
  "submissions",
  "contests",
  "community",
  "users",
] as const;
export type DetailPage = (typeof detailPages)[number];
export function Detail({ page, id }: { page: DetailPage; id: string }) {
  return (
    <main id="main" className="shell page">
      {page === "submissions" ? (
        <Attempt id={id} />
      ) : page === "contests" ? (
        <ContestDetail id={id} />
      ) : page === "community" ? (
        <Discussion id={id} />
      ) : (
        <Profile id={id} />
      )}
    </main>
  );
}
function Attempt({ id }: { id: string }) {
  const [compare, setCompare] = useState(false);
  const services = useSiteStatus();
  const q = useQuery({
    queryKey: ["submission", id],
    queryFn: () => api<Submission>("/submissions/" + encodeURIComponent(id)),
    refetchInterval: (query) =>
      query.state.data && activeVerdicts.includes(query.state.data.verdict)
        ? 1500
        : false,
  });
  const slug = q.data?.slug;
  const attempts = useQuery({
    queryKey: ["compare-submissions", slug],
    queryFn: () =>
      api<Submission[]>(
        "/submissions?problem=" +
          encodeURIComponent(slug!) +
          "&mode=SUBMIT&limit=2",
      ),
    enabled: !!slug && compare,
  });
  const firstId = attempts.data?.[0]?.id;
  const secondId = attempts.data?.[1]?.id;
  const first = useQuery({
    queryKey: ["submission", firstId],
    queryFn: () => api<Submission>("/submissions/" + firstId),
    enabled: !!firstId && !!secondId && compare,
  });
  const second = useQuery({
    queryKey: ["submission", secondId],
    queryFn: () => api<Submission>("/submissions/" + secondId),
    enabled: !!secondId && compare,
  });
  const resubmit = useMutation({
    mutationFn: (s: Submission) =>
      send<Submission>("/submissions", {
        slug: s.slug,
        mode: "SUBMIT",
        language: s.language,
        source: s.source,
        requestId: crypto.randomUUID(),
      }),
  });
  if (!q.data) return <Status error={q.error} />;
  const s = q.data;
  return (
    <>
      <Link className="text-link" href="/submissions">
        Submission history
      </Link>
      <h1>{s.title}</h1>
      <p className="page-lead">
        {verdictLabel(s.verdict)} · {s.language} · {dateLabel(s.createdAt)}
      </p>
      <div className="panel stack">
        <div className="cluster">
          <span>
            {s.passed} / {s.total} cases passed
          </span>
          {s.runtimeMs != null && <span>{s.runtimeMs} ms</span>}
          {s.memoryKb != null && <span>{s.memoryKb} KB</span>}
        </div>
        {s.output && <pre>{s.output}</pre>}
        {s.cases?.map((c) => (
          <details key={c.index}>
            <summary>
              Visible case {c.index + 1} · {verdictLabel(c.verdict)}
            </summary>
            <p>Input</p>
            <pre>{c.input}</pre>
            <div className="output-comparison">
              <div>
                <h3>Expected output</h3>
                <pre>{c.expected}</pre>
              </div>
              <div>
                <h3>Actual output</h3>
                <pre>{c.output?.trim() || "(empty)"}</pre>
              </div>
            </div>
          </details>
        ))}
        <h2>Submitted source</h2>
        <pre>{s.source}</pre>
        <div className="cluster">
          <Link className="button secondary" href={"/problems/" + s.slug}>
            Open problem
          </Link>
          <button
            type="button"
            className="button secondary"
            aria-expanded={compare}
            onClick={() => setCompare(!compare)}
          >
            {compare ? "Hide comparison" : "Compare last two submissions"}
          </button>
          {s.source && isLanguage(s.language) && (
            <button
              className="button primary"
              disabled={resubmit.isPending || !services.data?.judgeEnabled}
              onClick={() => resubmit.mutate(s)}
            >
              Submit again for practice
            </button>
          )}
        </div>
        {compare && (
          <section
            className="submission-comparison"
            aria-label="Submission comparison"
          >
            {(attempts.error || first.error || second.error) && (
              <p role="alert" className="error-box">
                {(attempts.error ?? first.error ?? second.error)?.message}
              </p>
            )}
            {attempts.data && attempts.data.length < 2 && (
              <p>Submit two solutions for this problem to compare them here.</p>
            )}
            {attempts.data &&
              attempts.data.length >= 2 &&
              first.data &&
              second.data && (
                <>
                  <p className="muted">
                    Previous: {verdictLabel(second.data.verdict)} ·{" "}
                    {second.data.language} added on{" "}
                    {dateLabel(second.data.createdAt)}
                    <br />
                    Latest: {verdictLabel(first.data.verdict)} ·{" "}
                    {first.data.language} added on{" "}
                    {dateLabel(first.data.createdAt)}
                  </p>
                  <CodeDiff
                    previous={second.data.source ?? ""}
                    current={first.data.source ?? ""}
                    language={
                      first.data.language === second.data.language
                        ? first.data.language
                        : "plaintext"
                    }
                  />
                </>
              )}
            {!attempts.error &&
              (attempts.isPending ||
                (secondId && (first.isPending || second.isPending))) && (
                <div className="skeleton" aria-label="Loading submissions" />
              )}
          </section>
        )}
        {resubmit.data && (
          <Link href={"/submissions/" + resubmit.data.id} className="text-link">
            Open the new submission
          </Link>
        )}
        {resubmit.error && <Status error={resubmit.error} />}
      </div>
    </>
  );
}
function ContestDetail({ id }: { id: string }) {
  const slug = encodeURIComponent(id);
  const q = useQuery({
    queryKey: ["contest", id],
    queryFn: () => api<Contest>("/contests/" + slug),
    refetchInterval: 15000,
  });
  const ranks = useQuery({
    queryKey: ["ranks", id],
    queryFn: () => api<Ranking[]>("/contests/" + slug + "/standings"),
    refetchInterval: 5000,
  });
  const signup = useMutation({
    mutationFn: () => send("/contests/" + slug + "/register"),
    onSuccess: () => void q.refetch(),
  });
  if (!q.data) return <Status error={q.error} />;
  const c = q.data;
  return (
    <>
      <Link className="text-link" href="/contests">
        All contests
      </Link>
      <h1>{c.title}</h1>
      <p className="page-lead">{c.description}</p>
      <p>
        {new Date(c.startsAt).toLocaleString()} –{" "}
        {new Date(c.endsAt).toLocaleString()}
      </p>
      <div className="cluster">
        <span className="badge">{c.rated ? "Rated" : "Unrated"}</span>
        {c.registered ? (
          <span className="success">Registered</span>
        ) : (
          c.phase !== "ended" && (
            <button
              className="button primary"
              disabled={signup.isPending}
              onClick={() => signup.mutate()}
            >
              Register
            </button>
          )
        )}
      </div>
      {signup.error && <Status error={signup.error} />}
      <div className="panel-grid two-grid">
        <div className="panel">
          <h2>Contest problems</h2>
          {c.problems.length ? (
            c.problems.map((p) => (
              <p key={p.slug}>
                <Link
                  className="text-link"
                  href={"/problems/" + p.slug + "?contest=" + slug}
                >
                  {p.title}
                </Link>
              </p>
            ))
          ) : (
            <p className="muted">
              Problems are released when the contest begins.
            </p>
          )}
        </div>
        <div className="panel">
          <h2>Scoring</h2>
          <p>
            Solve as many problems as you can. Ties are broken by the sum of
            elapsed minutes and penalties.
          </p>
          {c.freezeAt && (
            <p>
              Standings freeze at {new Date(c.freezeAt).toLocaleTimeString()}{" "}
              until the contest ends.
            </p>
          )}
        </div>
      </div>
      <h2>Standings</h2>
      {ranks.data ? (
        <Rankings rows={ranks.data} />
      ) : (
        <Status error={ranks.error} />
      )}
    </>
  );
}
function Discussion({ id }: { id: string }) {
  const [reveal, setReveal] = useState(false),
    [body, setBody] = useState(""),
    [reason, setReason] = useState("");
  const path = "/discussions/" + encodeURIComponent(id);
  const q = useQuery({
    queryKey: ["discussion", id],
    queryFn: () =>
      api<Post & { replies: { id: string; username: string; body: string }[] }>(
        path,
      ),
  });
  const reply = useMutation({
    mutationFn: () => send(path + "/comments", { body }),
    onSuccess: () => {
      setBody("");
      void q.refetch();
    },
  });
  const vote = useMutation({
    mutationFn: () => send(path + "/vote"),
    onSuccess: () => void q.refetch(),
  });
  const report = useMutation({
    mutationFn: () => send(path + "/report", { reason }),
    onSuccess: () => setReason(""),
  });
  if (!q.data) return <Status error={q.error} />;
  const item = q.data;
  return (
    <>
      <Link className="text-link" href="/community">
        Community
      </Link>
      <h1>{item.title}</h1>
      <p className="page-lead">
        {item.username} · {dateLabel(item.createdAt)}
      </p>
      <div className="panel">
        {item.spoiler && !reveal ? (
          <button className="button secondary" onClick={() => setReveal(true)}>
            Reveal solution spoiler
          </button>
        ) : (
          <p style={{ whiteSpace: "pre-wrap" }}>{item.body}</p>
        )}
        <p>
          <button
            className="button small secondary"
            onClick={() => vote.mutate()}
            disabled={vote.isPending}
          >
            Upvote · {item.votes}
          </button>
        </p>
        {vote.error && <Status error={vote.error} />}
        <details>
          <summary>Report this post</summary>
          <form
            className="form-stack"
            onSubmit={(e) => {
              e.preventDefault();
              report.mutate();
            }}
          >
            <label className="form-label">
              Reason
              <input
                className="field"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
                maxLength={400}
              />
            </label>
            <div>
              <button
                className="button secondary"
                type="submit"
                disabled={report.isPending}
              >
                Report
              </button>
            </div>
          </form>
          {report.error && <Status error={report.error} />}{" "}
          {report.isSuccess && <p className="success">Report submitted.</p>}
        </details>
      </div>
      <div className="panel stack" style={{ marginTop: 14 }}>
        <h2>Comments</h2>
        {(!item.spoiler || reveal) &&
          item.replies.map((r) => (
            <article key={r.id}>
              <strong>{r.username}</strong>
              <p style={{ whiteSpace: "pre-wrap" }}>{r.body}</p>
            </article>
          ))}
        <form
          className="form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            reply.mutate();
          }}
        >
          <label className="form-label">
            Reply
            <textarea
              className="field"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              required
              maxLength={3000}
            />
          </label>
          <div>
            <button
              className="button primary"
              type="submit"
              disabled={reply.isPending}
            >
              Post reply
            </button>
          </div>
        </form>
        {reply.error && <Status error={reply.error} />}
      </div>
    </>
  );
}
function Profile({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ["profile", id],
    queryFn: () =>
      api<{
        username: string;
        bio: string;
        solved: number;
        created_at: string;
        practiceStatsShared?: boolean;
        topics?: { name: string; solved: number }[];
        contests?: { slug: string; title: string; solved: number }[];
      }>("/users/public/" + encodeURIComponent(id)),
  });
  if (!q.data) return <Status error={q.error} />;
  const p = q.data;
  return (
    <>
      <div className="eyebrow">DEVELOPER PROFILE</div>
      <h1>@{p.username}</h1>
      <p className="page-lead">
        {p.bio || "CodeArena member"} · Joined {dateLabel(p.created_at)}
      </p>
      <div className="panel profile-score">
        <h2>Problems solved</h2>
        <strong>{p.solved}</strong>
      </div>
      {p.practiceStatsShared && (
        <div className="profile-grid">
          <section className="panel">
            <h2>Strongest topics</h2>
            {p.topics?.length ? (
              <ul className="profile-stat-list">
                {p.topics.map((topic) => (
                  <li key={topic.name}>
                    <span>{topic.name}</span>
                    <strong>{topic.solved} solved</strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">
                Topics appear after the first accepted solution.
              </p>
            )}
          </section>
          <section className="panel">
            <h2>Contest results</h2>
            {p.contests?.length ? (
              <ul className="profile-stat-list">
                {p.contests.map((contest) => (
                  <li key={contest.slug}>
                    <Link
                      className="text-link"
                      href={"/contests/" + contest.slug}
                    >
                      {contest.title}
                    </Link>
                    <strong>{contest.solved} solved</strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">Results appear after a contest ends.</p>
            )}
          </section>
        </div>
      )}
    </>
  );
}
