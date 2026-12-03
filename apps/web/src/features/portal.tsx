"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  BookOpen,
  Flame,
  LayoutGrid,
  MessageSquare,
  Settings,
  Sparkles,
  Terminal,
  Trophy,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  api,
  ApiError,
  dateLabel,
  send,
  verdictLabel,
  type Account,
  type Analytics,
  type Contest,
  type Post,
  type Ranking,
  type Submission,
} from "@/lib/api";
import { useNotice } from "@/components/providers";
import {
  SiteAvailability,
  useSiteStatus,
} from "@/components/site-availability";
import { PracticeRoundCard } from "@/features/practice-round";
import { isLanguage, languages } from "@/lib/languages";
import catalog from "@/lib/catalog.json";

export const portalPages = [
  "dashboard",
  "contests",
  "leaderboard",
  "ai",
  "roadmaps",
  "community",
  "submissions",
  "settings",
  "analytics",
  "achievements",
  "bookmarks",
  "notifications",
  "interviews",
  "admin",
] as const;
export type PortalPage = (typeof portalPages)[number];
const pageInfo = {
  dashboard: [
    "Dashboard",
    "Review your practice and choose what to solve next.",
    LayoutGrid,
  ],
  contests: [
    "Contests",
    "Enter programming rounds and follow official standings.",
    Trophy,
  ],
  leaderboard: [
    "Leaderboard",
    "Ranking is based on distinct problems solved.",
    Trophy,
  ],
  ai: [
    "ArenaAI",
    "Get progressive hints and feedback on your approach.",
    Sparkles,
  ],
  roadmaps: [
    "Learning roadmaps",
    "Work through an ordered path for each topic.",
    BookOpen,
  ],
  community: [
    "Community",
    "Share approaches and discuss original CodeArena problems.",
    MessageSquare,
  ],
  submissions: [
    "Submission history",
    "Review the verdicts and source code from your attempts.",
    Activity,
  ],
  settings: [
    "Account settings",
    "Manage your profile, sessions, and account.",
    Settings,
  ],
  analytics: [
    "Personal analytics",
    "Explore results from actual judged submissions.",
    Activity,
  ],
  achievements: [
    "Achievements",
    "Milestones earned through judged practice.",
    Trophy,
  ],
  bookmarks: ["Bookmarks", "Return to the problems you’ve saved.", BookOpen],
  notifications: [
    "Notifications",
    "View achievement and account updates.",
    Activity,
  ],
  interviews: [
    "Mock interviews",
    "Practice an explanation and a timed solution using the interview rubric.",
    Activity,
  ],
  admin: [
    "Administration",
    "Review judge operations, contests, and moderation.",
    Settings,
  ],
} as const;
const privatePages = new Set<PortalPage>([
  "dashboard",
  "ai",
  "submissions",
  "settings",
  "analytics",
  "achievements",
  "bookmarks",
  "notifications",
  "admin",
]);

export function Status({ error }: { error: Error | null | undefined }) {
  if (!error) return <div className="skeleton" aria-label="Loading" />;
  if (error instanceof ApiError && error.status === 401)
    return (
      <div className="panel">
        Please{" "}
        <Link className="text-link" href="/login">
          log in
        </Link>{" "}
        to continue.
      </div>
    );
  return (
    <p className="error-box" role="alert">
      {error.message}
    </p>
  );
}
export function Portal({ page }: { page: PortalPage }) {
  const [title, description, Icon] = pageInfo[page];
  const account = useQuery({
    queryKey: ["me"],
    queryFn: () => api<Account>("/users/me"),
    enabled: privatePages.has(page),
  });
  const gated = privatePages.has(page) && !account.data;
  return (
    <main id="main" className="shell page">
      <div className="eyebrow">
        <Icon size={17} /> CODEARENA
      </div>
      <h1>
        {page === "dashboard" && account.data
          ? "Welcome, " + account.data.username
          : title}
      </h1>
      <p className="page-lead">{description}</p>
      {page === "ai" && <SiteAvailability />}
      {gated ? (
        <Status error={account.error} />
      ) : (
        <>
          {(page === "dashboard" ||
            page === "analytics" ||
            page === "achievements") && <Dashboard variant={page} />}
          {page === "contests" && <Contests />}
          {page === "leaderboard" && <Leaderboard />}
          {page === "ai" && <Mentor />}
          {page === "roadmaps" && <Roadmaps />}
          {page === "community" && <Community />}
          {page === "submissions" && <History />}
          {page === "settings" && account.data && (
            <SettingsForm user={account.data} />
          )}
          {page === "bookmarks" && <Bookmarks />}
          {page === "notifications" && <Notifications />}
          {page === "interviews" && <Interview />}
          {page === "admin" && <Admin />}
        </>
      )}
    </main>
  );
}
function Dashboard({
  variant,
}: {
  variant: "dashboard" | "analytics" | "achievements";
}) {
  const q = useQuery({
    queryKey: ["analytics"],
    queryFn: () => api<Analytics>("/analytics"),
  });
  const recent = useQuery({
    queryKey: ["latest-submissions"],
    queryFn: () => api<Submission[]>("/submissions?limit=4"),
    enabled: variant === "dashboard",
  });
  const draft = useQuery({
    queryKey: ["recent-draft"],
    queryFn: () =>
      api<
        Partial<{
          slug: string;
          title: string;
          language: string;
          updatedAt: string;
        }>
      >("/problems/drafts/recent"),
    enabled: variant === "dashboard",
    staleTime: 0,
  });
  if (!q.data) return <Status error={q.error} />;
  const stats = q.data;
  if (variant === "achievements")
    return (
      <div className="panel">
        {stats.achievements.length
          ? stats.achievements.map((name) => (
              <p key={name}>
                <Trophy size={16} className="inline" /> {name}
              </p>
            ))
          : "Earn a milestone by submitting a correct solution."}
      </div>
    );
  const counts = [
    ["Solved", stats.solved],
    ["Submissions", stats.submissions],
    ["Accepted attempts", stats.accepted],
    ["Current streak", stats.streak],
    ["Longest streak", stats.longestStreak],
  ];
  return (
    <>
      {variant === "dashboard" &&
        draft.data?.slug &&
        isLanguage(draft.data.language) && (
          <div className="resume-card">
            <div className="round-icon">
              <Terminal size={23} />
            </div>
            <div>
              <div className="eyebrow">LAST SAVED DRAFT</div>
              <h2>{draft.data.title}</h2>
              <p>
                {languages[draft.data.language]}
                {draft.data.updatedAt &&
                  " · " + dateLabel(draft.data.updatedAt)}
              </p>
            </div>
            <Link
              className="button primary"
              href={
                "/problems/" +
                draft.data.slug +
                "?language=" +
                draft.data.language
              }
            >
              Resume practice
            </Link>
          </div>
        )}
      {variant === "dashboard" && (
        <div className="cluster">
          <Link className="button primary" href="/daily">
            <Flame size={16} /> Daily challenge
          </Link>
          <Link className="button secondary" href="/problems">
            Practice problems
          </Link>
          <Link className="button secondary" href="/submissions">
            Submission history
          </Link>
          <Link className="button secondary" href="/bookmarks">
            Bookmarks
          </Link>
          <Link className="button secondary" href="/study-lists">
            Study lists
          </Link>
          <Link className="button secondary" href="/notifications">
            Notifications
          </Link>
          <Link className="button secondary" href="/settings">
            Settings
          </Link>
        </div>
      )}
      <div className="panel-grid metrics">
        {counts.map(([label, value]) => (
          <article key={label} className="panel">
            <h2>{label}</h2>
            <strong>
              {value}
              {String(label).toLowerCase().includes("streak") && (
                <small className="muted"> d</small>
              )}
            </strong>
          </article>
        ))}
      </div>
      <div className="panel">
        <h2>Weekly submission activity</h2>
        <div style={{ height: 215 }}>
          <ResponsiveContainer>
            <AreaChart data={stats.activity.slice(-7)}>
              <CartesianGrid stroke="var(--line)" strokeDasharray="4 4" />
              <XAxis dataKey="day" tickFormatter={(value) => value.slice(5)} />
              <YAxis allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  background: "var(--surface)",
                  borderColor: "var(--line)",
                }}
              />
              <Area
                dataKey="count"
                stroke="var(--accent)"
                fill="var(--accent)"
                fillOpacity={0.17}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <h2>Contribution heatmap</h2>
        <div className="heatmap" aria-label="Daily submission activity">
          {stats.activity.map((x) => (
            <span
              key={x.day}
              data-active={x.count > 0}
              title={x.day + ": " + x.count}
            />
          ))}
        </div>
      </div>
      <div className="panel-grid two-grid">
        <div className="panel">
          <h2>Difficulty progress</h2>
          {["Easy", "Medium", "Hard"].map((d) => (
            <p key={d}>
              {d} · {stats.difficulty.find((x) => x.name === d)?.count ?? 0}
            </p>
          ))}
        </div>
        <div className="panel">
          <h2>Topic progress</h2>
          {stats.topics.length ? (
            stats.topics.map((t) => (
              <p key={t.name}>
                {t.name} · {t.count}
              </p>
            ))
          ) : (
            <p className="muted">Solve a problem to start tracking topics.</p>
          )}
        </div>
      </div>
      <div className="panel-grid two-grid">
        <div className="panel">
          <h2>Suggested next</h2>
          {stats.recommendations.map((slug) => (
            <p key={slug}>
              <Link className="text-link" href={"/problems/" + slug}>
                {catalog.find((p) => p.slug === slug)?.title ?? slug}
              </Link>
            </p>
          ))}
        </div>
        <div className="panel">
          <h2>Achievements</h2>
          {stats.achievements.length ? (
            stats.achievements.map((label) => <p key={label}>{label}</p>)
          ) : (
            <p className="muted">No achievements earned yet.</p>
          )}
          <Link className="text-link" href="/achievements">
            View achievements
          </Link>
        </div>
      </div>
      {variant === "dashboard" && (
        <div className="panel">
          <h2>Recent submissions</h2>
          {recent.data?.length === 0 && (
            <p className="muted">Your submitted attempts will appear here.</p>
          )}
          {recent.data?.map((s) => (
            <SubmissionRow key={s.id} data={s} />
          ))}
        </div>
      )}
    </>
  );
}
function Contests() {
  const q = useQuery({
    queryKey: ["contests"],
    queryFn: () => api<Contest[]>("/contests"),
  });
  return (
    <div className="stack">
      <PracticeRoundCard />
      <h2>Scheduled rounds</h2>
      {!q.data ? (
        <Status error={q.error} />
      ) : q.data.length ? (
        q.data.map((c) => (
          <Link className="panel" key={c.id} href={"/contests/" + c.slug}>
            <div className="cluster">
              <h2>{c.title}</h2>
              <span className="badge">{c.rated ? "Rated" : "Unrated"}</span>
            </div>
            <p>{c.description}</p>
            <span className="muted">
              {dateLabel(c.startsAt)} · {c.problemCount} problems
            </span>
          </Link>
        ))
      ) : (
        <div className="panel">No contests have been scheduled.</div>
      )}
    </div>
  );
}
export function Rankings({ rows }: { rows: Ranking[] }) {
  return rows.length ? (
    <div className="panel">
      {rows.map((u, i) => (
        <div className="row-link" key={u.username}>
          <span>
            {i + 1}.{" "}
            <Link className="text-link" href={"/users/" + u.username}>
              {u.username}
            </Link>
          </span>
          <span>{u.solved} solved</span>
          {u.penalty != null && <span>{u.penalty} min</span>}
        </div>
      ))}
    </div>
  ) : (
    <div className="panel">No ranked results yet.</div>
  );
}
function Leaderboard() {
  const [period, setPeriod] = useState("all");
  const q = useQuery({
    queryKey: ["leaderboard", period],
    queryFn: () => api<Ranking[]>("/leaderboards?period=" + period),
    refetchInterval: 15000,
  });
  return (
    <>
      <div className="filters">
        <select
          aria-label="Ranking period"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
        >
          <option value="all">All time</option>
          <option value="week">Weekly</option>
          <option value="month">Monthly</option>
        </select>
      </div>
      {q.data ? <Rankings rows={q.data} /> : <Status error={q.error} />}
    </>
  );
}
function SubmissionRow({ data: s }: { data: Submission }) {
  return (
    <Link className="row-link" href={"/submissions/" + s.id}>
      <span>{s.title}</span>
      <span className={s.verdict === "ACCEPTED" ? "success" : "muted"}>
        {verdictLabel(s.verdict)}
      </span>
      <span>{dateLabel(s.createdAt)}</span>
    </Link>
  );
}
function History() {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const q = useQuery({
    queryKey: ["history", status, page],
    queryFn: () =>
      api<Submission[]>("/submissions?page=" + page + "&verdict=" + status),
  });
  return (
    <>
      <div className="filters">
        <select
          aria-label="Filter verdict"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(0);
          }}
        >
          <option value="">Any verdict</option>
          {[
            "QUEUED",
            "ACCEPTED",
            "WRONG_ANSWER",
            "COMPILATION_ERROR",
            "RUNTIME_ERROR",
            "TIME_LIMIT_EXCEEDED",
          ].map((s) => (
            <option value={s} key={s}>
              {verdictLabel(s)}
            </option>
          ))}
        </select>
      </div>
      {q.data ? (
        <div className="panel">
          {q.data.length
            ? q.data.map((s) => <SubmissionRow key={s.id} data={s} />)
            : "No submissions match."}
        </div>
      ) : (
        <Status error={q.error} />
      )}
      <div className="pagination">
        <button
          className="button secondary"
          disabled={!page}
          onClick={() => setPage(page - 1)}
        >
          Previous
        </button>
        <button
          className="button secondary"
          disabled={(q.data?.length ?? 0) < 30}
          onClick={() => setPage(page + 1)}
        >
          Next
        </button>
      </div>
    </>
  );
}
function Mentor() {
  const services = useSiteStatus();
  const [prompt, setPrompt] = useState("");
  const [level, setLevel] = useState(1);
  const mutation = useMutation({
    mutationFn: () =>
      send<{ answer: string; nextStep: string; complexityEstimate?: string }>(
        "/ai/hints",
        { prompt, level },
      ),
  });
  if (!services.data?.arenaAiEnabled)
    return (
      <div className="panel">
        <p>
          {services.isPending
            ? "Checking ArenaAI availability…"
            : "ArenaAI is offline. Each problem still includes hints you can use."}
        </p>
        <Link className="text-link" href="/problems">
          Browse problems with hints
        </Link>
      </div>
    );
  return (
    <div className="panel">
      <form
        className="form-stack"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
      >
        <label className="form-label">
          Hint level
          <select
            className="field"
            value={level}
            onChange={(e) => setLevel(Number(e.target.value))}
          >
            {[
              "Conceptual guidance",
              "Algorithmic direction",
              "Pseudocode guidance",
              "Detailed explanation",
            ].map((label, i) => (
              <option key={label} value={i + 1}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="form-label">
          What are you working on?
          <textarea
            className="field"
            value={prompt}
            maxLength={3000}
            required
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="I can find every pair by checking two loops. What should I look for to do less work?"
          />
        </label>
        <button
          className="button primary"
          disabled={mutation.isPending}
          type="submit"
        >
          <Sparkles size={17} />
          {mutation.isPending ? "Thinking…" : "Ask ArenaAI"}
        </button>
      </form>
      {mutation.error && <Status error={mutation.error} />}
      {mutation.data && (
        <article aria-live="polite">
          <h2>Guidance</h2>
          <p style={{ whiteSpace: "pre-wrap" }}>{mutation.data.answer}</p>
          <h2>Next step</h2>
          <p>{mutation.data.nextStep}</p>
          {mutation.data.complexityEstimate && (
            <p>
              <strong>Complexity estimate.</strong>{" "}
              {mutation.data.complexityEstimate}
            </p>
          )}
        </article>
      )}
    </div>
  );
}
const tracks = [
  [
    "DSA for beginners",
    ["signal-pair", "mirror-stamps", "control-tower", "threshold-dock"],
  ],
  [
    "Placement preparation",
    [
      "paired-receivers",
      "longest-frequency-window",
      "silent-panels",
      "rank-drift",
    ],
  ],
  [
    "Competitive programming",
    ["ledger-floor", "packing-lanes", "telemetry-inversions"],
  ],
  [
    "Graph algorithms",
    ["checkpoint-relay", "airlock-order", "operator-bridge", "tunnel-budget"],
  ],
  [
    "Dynamic programming",
    ["robot-rungs", "silent-panels", "matrix-packets", "weighted-checkpoints"],
  ],
  [
    "Advanced algorithms",
    [
      "tower-visibility",
      "replica-span",
      "corridor-sentries",
      "pressure-domain",
    ],
  ],
] as const;
function Roadmaps() {
  const q = useQuery({
    queryKey: ["solved"],
    queryFn: () => api<string[]>("/analytics/solved"),
  });
  return (
    <div className="panel-grid two-grid">
      {tracks.map(([title, slugs]) => (
        <article key={title} className="panel">
          <h2>{title}</h2>
          <ol className="list-decimal pl-5">
            {slugs.map((slug) => (
              <li key={slug}>
                <Link className="text-link" href={"/problems/" + slug}>
                  {catalog.find((p) => p.slug === slug)?.title}
                </Link>
                {q.data?.includes(slug) && (
                  <span className="success"> · Solved</span>
                )}
              </li>
            ))}
          </ol>
        </article>
      ))}
    </div>
  );
}
function Community() {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [spoiler, setSpoiler] = useState(false);
  const [problem, setProblem] = useState("");
  const [page, setPage] = useState(0);
  const q = useQuery({
    queryKey: ["discussions", problem, page],
    queryFn: () =>
      api<Post[]>(
        "/discussions?problem=" + encodeURIComponent(problem) + "&page=" + page,
      ),
  });
  const post = useMutation({
    mutationFn: () =>
      send<Post>("/discussions", {
        title,
        body,
        spoiler,
        problem: problem || undefined,
      }),
    onSuccess: () => {
      setTitle("");
      setBody("");
      void q.refetch();
    },
  });
  return (
    <div className="stack">
      <div className="filters">
        <select
          className="field"
          aria-label="Filter by problem"
          value={problem}
          onChange={(e) => {
            setProblem(e.target.value);
            setPage(0);
          }}
        >
          <option value="">All discussions</option>
          {catalog.map((p) => (
            <option key={p.slug} value={p.slug}>
              {p.title}
            </option>
          ))}
        </select>
      </div>
      <details className="panel">
        <summary>Start a discussion</summary>
        <form
          className="form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            post.mutate();
          }}
        >
          <label className="form-label">
            Title
            <input
              className="field"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              maxLength={120}
            />
          </label>
          <label className="form-label">
            Post
            <textarea
              className="field"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              required
              maxLength={8000}
            />
          </label>
          <label className="cluster">
            <input
              type="checkbox"
              checked={spoiler}
              onChange={(e) => setSpoiler(e.target.checked)}
            />{" "}
            Contains a solution spoiler
          </label>
          <button
            type="submit"
            className="button primary"
            disabled={post.isPending}
          >
            Publish discussion
          </button>
        </form>
        {post.error && <Status error={post.error} />}
      </details>
      {q.data ? (
        q.data.length ? (
          q.data.map((p) => (
            <Link className="panel" key={p.id} href={"/community/" + p.id}>
              <h2>
                {p.title} {p.spoiler && <span className="badge">Spoiler</span>}
              </h2>
              <span className="muted">
                {p.username} · {p.votes} votes · {p.comments} comments
              </span>
            </Link>
          ))
        ) : (
          <div className="panel">No discussions match.</div>
        )
      ) : (
        <Status error={q.error} />
      )}
      <div className="pagination">
        <button
          className="button secondary"
          disabled={!page}
          onClick={() => setPage(page - 1)}
        >
          Previous
        </button>
        <button
          className="button secondary"
          disabled={(q.data?.length ?? 0) < 20}
          onClick={() => setPage(page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
function SettingsForm({ user }: { user: Account }) {
  const client = useQueryClient(),
    router = useRouter(),
    show = useNotice((s) => s.show);
  const [bio, setBio] = useState(user.bio);
  const [visibility, setVisibility] = useState(user.publicProfile);
  const [practiceStats, setPracticeStats] = useState(user.publicPracticeStats);
  const [password, setPassword] = useState("");
  const sessions = useQuery({
    queryKey: ["sessions"],
    queryFn: () =>
      api<{ id: string; created_at: string; expires_at: string }[]>(
        "/users/me/sessions",
      ),
  });
  const save = useMutation({
    mutationFn: () =>
      send(
        "/users/me",
        {
          bio,
          publicProfile: visibility,
          publicPracticeStats: visibility && practiceStats,
        },
        "PATCH",
      ),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["me"] });
      show({ detail: "Account settings saved." });
    },
  });
  function leave() {
    client.clear();
    router.replace("/");
  }
  const logout = useMutation({
    mutationFn: () => send("/auth/logout"),
    onSuccess: leave,
  });
  const remove = useMutation({
    mutationFn: () =>
      send("/users/me", { email: user.email, password }, "DELETE"),
    onSuccess: leave,
  });
  const revoke = useMutation({
    mutationFn: (id: string) =>
      send("/users/me/sessions/" + id, undefined, "DELETE"),
    onSuccess: () => void sessions.refetch(),
  });
  return (
    <div className="stack">
      <form
        className="panel form-stack"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <h2>Profile</h2>
        {user.publicProfile && (
          <div className="cluster">
            <Link className="text-link" href={"/users/" + user.username}>
              @{user.username}
            </Link>
            <button
              type="button"
              className="button small secondary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    new URL("/users/" + user.username, location.origin).href,
                  );
                  show({ detail: "Profile link copied." });
                } catch {
                  show({
                    detail: "Open your public profile to copy its address.",
                    error: true,
                  });
                }
              }}
            >
              Copy public link
            </button>
          </div>
        )}
        <label className="form-label">
          Bio
          <textarea
            className="field"
            value={bio}
            maxLength={400}
            onChange={(e) => setBio(e.target.value)}
          />
        </label>
        <label className="cluster">
          <input
            type="checkbox"
            checked={visibility}
            onChange={(e) => setVisibility(e.target.checked)}
          />{" "}
          Share my practice profile publicly
        </label>
        {visibility && (
          <label className="cluster">
            <input
              type="checkbox"
              checked={practiceStats}
              onChange={(e) => setPracticeStats(e.target.checked)}
            />
            Include top topics and contest results
          </label>
        )}
        <div>
          <button
            className="button primary"
            type="submit"
            disabled={save.isPending}
          >
            Save profile
          </button>
        </div>
        {save.error && <Status error={save.error} />}
      </form>
      <div className="panel">
        <h2>Sessions</h2>
        {sessions.data?.map((s) => (
          <p className="cluster" key={s.id}>
            <span>
              Created {dateLabel(s.created_at)} · Expires{" "}
              {dateLabel(s.expires_at)}
            </span>
            <button
              className="button small secondary"
              onClick={() => revoke.mutate(s.id)}
              disabled={revoke.isPending}
            >
              Revoke
            </button>
          </p>
        ))}
        {sessions.error && <Status error={sessions.error} />}
        <button
          className="button secondary"
          onClick={() => logout.mutate()}
          disabled={logout.isPending}
        >
          Log out
        </button>
        {(revoke.error || logout.error) && (
          <Status error={revoke.error || logout.error} />
        )}
      </div>
      <form
        className="panel form-stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (confirm("Permanently delete your account and submissions?"))
            remove.mutate();
        }}
      >
        <h2>Delete account</h2>
        <label className="form-label">
          Confirm password
          <input
            type="password"
            className="field"
            required
            maxLength={72}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <div>
          <button
            className="button secondary error"
            type="submit"
            disabled={remove.isPending}
          >
            Delete account
          </button>
        </div>
        {remove.error && <Status error={remove.error} />}
      </form>
    </div>
  );
}
function Bookmarks() {
  const q = useQuery({
    queryKey: ["bookmarks"],
    queryFn: () => api<string[]>("/problems/bookmarks"),
  });
  return q.data ? (
    <div className="panel">
      {q.data.length ? (
        q.data.map((slug) => (
          <p key={slug}>
            <Link className="text-link" href={"/problems/" + slug}>
              {catalog.find((p) => p.slug === slug)?.title ?? slug}
            </Link>
          </p>
        ))
      ) : (
        <>
          No bookmarks.{" "}
          <Link className="text-link" href="/problems">
            Browse problems
          </Link>
          .
        </>
      )}
    </div>
  ) : (
    <Status error={q.error} />
  );
}
function Notifications() {
  const q = useQuery({
    queryKey: ["notifications"],
    queryFn: () =>
      api<{ id: string; body: string; created_at: string; read_at?: string }[]>(
        "/notifications",
      ),
  });
  const mark = useMutation({
    mutationFn: (id: string) =>
      send("/notifications/" + id, undefined, "PATCH"),
    onSuccess: () => void q.refetch(),
  });
  return q.data ? (
    <div className="panel">
      {q.data.length
        ? q.data.map((n) => (
            <p className="cluster" key={n.id}>
              {n.body} · {dateLabel(n.created_at)}{" "}
              {!n.read_at && (
                <button
                  className="button small secondary"
                  onClick={() => mark.mutate(n.id)}
                >
                  Mark read
                </button>
              )}
            </p>
          ))
        : "You’re all caught up."}
      {mark.error && <Status error={mark.error} />}
    </div>
  ) : (
    <Status error={q.error} />
  );
}
function Interview() {
  const [duration, setDuration] = useState(25);
  const [topic, setTopic] = useState("Arrays");
  const [deadline, setDeadline] = useState<number>();
  const [remaining, setRemaining] = useState(duration * 60);
  const choice =
    catalog.find((p) => p.tags.includes(topic) && p.difficulty === "Medium") ??
    catalog[0];
  function start() {
    const end = Date.now() + duration * 60000;
    setDeadline(end);
    setRemaining(duration * 60);
    const timer = setInterval(() => {
      const next = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setRemaining(next);
      if (!next) clearInterval(timer);
    }, 1000);
  }
  return (
    <div className="panel form-stack">
      {!deadline ? (
        <>
          <label className="form-label">
            Topic
            <select
              className="field"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            >
              {["Arrays", "Graphs", "Dynamic Programming", "Strings"].map(
                (t) => (
                  <option key={t}>{t}</option>
                ),
              )}
            </select>
          </label>
          <label className="form-label">
            Minutes
            <select
              className="field"
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
            >
              {[15, 25, 40].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <div>
            <button className="button primary" onClick={start}>
              Start practice timer
            </button>
          </div>
        </>
      ) : (
        <p role="timer">
          {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}{" "}
          ·{" "}
          <Link
            className="text-link"
            href={"/problems/" + choice.slug}
            target="_blank"
          >
            Open {choice.title} in a new tab
          </Link>
        </p>
      )}
      <h2>Self-review rubric</h2>
      {[
        "Explain the approach before coding.",
        "Check correctness and edge cases against the examples.",
        "State time and space complexity and explain one trade-off.",
        "Review naming, structure, and clarity.",
      ].map((n) => (
        <label className="cluster" key={n}>
          <input type="checkbox" /> {n}
        </label>
      ))}
    </div>
  );
}
function Admin() {
  const q = useQuery({
    queryKey: ["admin"],
    queryFn: () =>
      api<{
        queued: number;
        leased: number;
        problems: number;
        users: number;
        reports: number;
      }>("/admin/summary"),
  });
  return q.data ? (
    <>
      <div className="panel-grid metrics">
        {Object.entries(q.data).map(([key, value]) => (
          <div className="panel" key={key}>
            <h2>{key}</h2>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <AdminContest />
    </>
  ) : (
    <Status error={q.error} />
  );
}
function AdminContest() {
  const [message, setMessage] = useState("");
  const mutation = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      send("/admin/contests", data),
    onSuccess: () => setMessage("Contest created."),
  });
  return (
    <form
      className="panel form-stack"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setMessage("");
        mutation.mutate({
          title: f.get("title"),
          slug: f.get("slug"),
          description: f.get("description"),
          startsAt: new Date(String(f.get("start"))).toISOString(),
          endsAt: new Date(String(f.get("end"))).toISOString(),
          problems: String(f.get("problems"))
            .split(",")
            .map((x) => x.trim()),
        });
      }}
    >
      <h2>Schedule a contest</h2>
      <label className="form-label">
        Title
        <input className="field" name="title" required maxLength={100} />
      </label>
      <label className="form-label">
        URL slug
        <input className="field" name="slug" pattern="[a-z0-9-]+" required />
      </label>
      <label className="form-label">
        Description
        <textarea
          className="field"
          name="description"
          required
          maxLength={3000}
        />
      </label>
      <label className="form-label">
        Starts at
        <input className="field" name="start" type="datetime-local" required />
      </label>
      <label className="form-label">
        Ends at
        <input className="field" name="end" type="datetime-local" required />
      </label>
      <label className="form-label">
        Problem slugs, comma separated
        <input className="field" name="problems" required />
      </label>
      <div>
        <button
          className="button primary"
          type="submit"
          disabled={mutation.isPending}
        >
          Create contest
        </button>
      </div>
      {message && <p className="success">{message}</p>}
      {mutation.error && <Status error={mutation.error} />}
    </form>
  );
}
