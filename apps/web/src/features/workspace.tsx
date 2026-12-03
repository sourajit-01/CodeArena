"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Braces,
  Expand,
  FlaskConical,
  Maximize,
  Play,
  RotateCcw,
  Send,
  Terminal,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  activeVerdicts,
  api,
  ApiError,
  dateLabel,
  send,
  type Account,
  type Problem,
  type Submission,
  verdictLabel,
} from "@/lib/api";
import { useNotice } from "@/components/providers";
import { useSiteStatus } from "@/components/site-availability";
import { countPairs } from "@/lib/demo";
import { languages, starters, type Language } from "@/lib/languages";
import { WorkspaceResult } from "@/features/workspace-result";

const Monaco = dynamic(() => import("@/features/monaco"), {
  ssr: false,
  loading: () => <div className="editor-loading">Loading editor…</div>,
});
type Tab = "Description" | "Hints" | "Editorial" | "Submissions";
type Mode = "RUN" | "SUBMIT";
type Job = { id: string; revision: number };
type TestInput = number | "custom";
const tabs: Tab[] = ["Description", "Hints", "Editorial", "Submissions"];
const panes = ["Problem", "Code", "Output"] as const;

function useSubmissionResult(job: Job | undefined) {
  return useQuery({
    queryKey: ["submission", job?.id],
    queryFn: () => api<Submission>("/submissions/" + job?.id),
    enabled: !!job,
    refetchInterval: (query) =>
      query.state.data && !activeVerdicts.includes(query.state.data.verdict) ? false : 1500,
  });
}

export function Workspace({
  slug,
  original,
  contest,
  initialLanguage = "python",
  prefillSample = false,
}: {
  slug: string;
  original?: Problem;
  contest?: string;
  initialLanguage?: Language;
  prefillSample?: boolean;
}) {
  const [language, setLanguage] = useState<Language>(initialLanguage);
  const [source, setSource] = useState(starters[initialLanguage]);
  const [selectedCase, setSelectedCase] = useState<TestInput>(0);
  const [customInput, setCustomInput] = useState<string>();
  const [pane, setPane] = useState<(typeof panes)[number]>("Problem");
  const [sampleOutput, setSampleOutput] = useState<string>();
  const [tab, setTab] = useState<Tab>("Description");
  const [hint, setHint] = useState(0);
  const [ratio, setRatio] = useState(46);
  const [font, setFont] = useState(14);
  const [full, setFull] = useState(false);
  const [sampleJob, setSampleJob] = useState<Job>();
  const [submitJob, setSubmitJob] = useState<Job>();
  const [mode, setMode] = useState<Mode>("RUN");
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState<string>();
  const [runBeforeSubmit, setRunBeforeSubmit] = useState(false);
  const [dirty, setDirty] = useState(false);
  const show = useNotice((s) => s.show);
  const cache = useQueryClient();
  const services = useSiteStatus();
  const judgeEnabled = services.data?.judgeEnabled === true;
  const problem = useQuery({
    queryKey: ["problem", slug],
    queryFn: () => api<Problem>("/problems/" + slug),
  });
  const p = problem.data ?? original;
  const selectedSample = selectedCase === "custom" ? undefined : p?.examples[selectedCase];
  const currentInput = selectedSample?.input ?? customInput ?? p?.examples[0]?.input ?? "";
  const user = useQuery({
    queryKey: ["me"],
    queryFn: () => api<Account>("/users/me"),
  });
  const connecting = services.isPending || user.isPending;
  const draft = useQuery({
    queryKey: ["draft", slug, language],
    queryFn: () =>
      api<{ source?: string }>("/problems/" + slug + "/drafts/" + language),
    enabled: !!user.data && !contest,
  });
  const history = useQuery({
    queryKey: ["submissions", slug],
    queryFn: () =>
      api<Submission[]>("/submissions?problem=" + encodeURIComponent(slug)),
    enabled: tab === "Submissions" && !!user.data && !contest,
  });
  const sampleResult = useSubmissionResult(sampleJob);
  const submitResult = useSubmissionResult(submitJob);
  const job = (mode === "RUN" ? sampleJob : submitJob)?.id;
  const result = mode === "RUN" ? sampleResult : submitResult;
  const refreshResult = result.refetch;
  const launch = useMutation({
    mutationFn: ({ mode, code }: { mode: Mode; code: string; revision: number }) =>
      send<Submission>("/submissions", {
        slug,
        language,
        source: code,
        mode,
        contest,
        customInput: mode === "RUN" ? currentInput : undefined,
        requestId: crypto.randomUUID(),
      }),
    onSuccess: (submission, request) => {
      const next = { id: submission.id, revision: request.revision };
      cache.setQueryData(["submission", submission.id], submission);
      if (request.mode === "RUN") setSampleJob(next);
      else setSubmitJob(next);
      setMode(request.mode);
      setError(undefined);
    },
    onError: (e) => setError(e.message),
  });
  const busy =
    launch.isPending ||
    (!!job &&
      ((!result.data && !result.error) ||
        (!!result.data && activeVerdicts.includes(result.data.verdict))));
  const currentRun = sampleJob?.revision === revision ? sampleResult.data : undefined;
  const ranCurrentCode = currentRun?.verdict === "ACCEPTED" || currentRun?.verdict === "WRONG_ANSWER";
  const storageKey =
    "arena-draft:" + (contest ?? "practice") + ":" + slug + ":";
  const editorValue = dirty
    ? source
    : (draft.data?.source ?? starters[language]);
  const openOutput = useCallback(() => {
    setPane("Output");
    requestAnimationFrame(() => {
      document.getElementById("judge-output")?.scrollIntoView({ block: "nearest" });
    });
  }, []);
  const run = useCallback(
    (action: Mode) => {
      if (busy || connecting) return;
      openOutput();
      if (!judgeEnabled) {
        setError("The code judge is unavailable. Try again shortly.");
        return;
      }
      if (!user.data) {
        setError("Log in to send code to the judge.");
        return;
      }
      const code = localStorage.getItem(storageKey + language) ?? editorValue;
      if (!code.trim()) {
        setError("Write or paste some code before running it.");
        return;
      }
      setError(undefined);
      const needsRun = action === "SUBMIT" && !ranCurrentCode;
      setRunBeforeSubmit(needsRun);
      if (needsRun && currentRun?.verdict === "COMPILATION_ERROR") {
        setMode("RUN");
        setError("Fix the compilation error below, then run your code again before submitting.");
        return;
      }
      launch.mutate({ mode: needsRun ? "RUN" : action, code, revision });
    },
    [busy, connecting, openOutput, launch, user.data, editorValue, storageKey, language, judgeEnabled, ranCurrentCode, currentRun, revision],
  );
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        run(event.shiftKey ? "SUBMIT" : "RUN");
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [run]);
  useEffect(() => {
    if (!job || !user.data || services.data?.liveUpdatesEnabled === false) return;
    const socket = new WebSocket(
      (location.protocol === "https:" ? "wss://" : "ws://") +
        location.host +
        "/api/v1/live",
    );
    socket.onmessage = (event) => {
      try {
        if (JSON.parse(event.data).submissionId === job) void refreshResult();
      } catch {}
    };
    return () => socket.close();
  }, [job, user.data, refreshResult, services.data?.liveUpdatesEnabled]);
  useEffect(() => {
    if (!dirty || !user.data || contest) return;
    const timer = setTimeout(
      () =>
        void send(
          "/problems/" + slug + "/drafts",
          { source, language },
          "PUT",
        ).catch(() => undefined),
      1300,
    );
    return () => clearTimeout(timer);
  }, [dirty, user.data, slug, source, language, contest]);
  function change(value: string) {
    setRevision((previous) => previous + 1);
    setSource(value);
    setDirty(true);
    setRunBeforeSubmit(false);
    localStorage.setItem(storageKey + language, value);
  }
  function selectLanguage(next: Language) {
    if (dirty && user.data && !contest) {
      void send(
        "/problems/" + slug + "/drafts",
        { source, language },
        "PUT",
      ).catch(() => undefined);
    }
    setRevision((previous) => previous + 1);
    setRunBeforeSubmit(false);
    setLanguage(next);
    setDirty(false);
    setSource(localStorage.getItem(storageKey + next) ?? starters[next]);
  }
  function runExample() {
    openOutput();
    try {
      setSampleOutput(String(countPairs(currentInput)));
      setError(undefined);
    } catch (cause) {
      setSampleOutput(undefined);
      setError((cause as Error).message);
    }
  }

  if (!p)
    return (
      <main id="main" className="shell page">
        {problem.isPending ? (
          <div className="skeleton" />
        ) : (
          <>
            <h1>Problem unavailable</h1>
            <p className="page-lead">
              {(problem.error as ApiError | undefined)?.message}
            </p>
            <Link className="button primary" href="/problems">
              Browse problems
            </Link>
          </>
        )}
      </main>
    );

  return (
    <main id="main" className="shell editor-page">
      <div className="editor-title">
        <div className="cluster">
          <Link
            className="text-link"
            href={contest ? "/contests/" + contest : "/problems"}
          >
            {contest ? "Contest" : "Problems"}
          </Link>
          <span className="muted">/</span>
          <h1>{p.title}</h1>
          <span className={"difficulty " + p.difficulty.toLowerCase()}>
            <i />
            {p.difficulty}
          </span>
        </div>
        <span className="muted">
          {dirty ? "Draft saved on this device" : ""}
        </span>
      </div>
      {!judgeEnabled && !services.isPending && (
        <div className="workspace-notice" role="status">
          <Terminal size={16} />{" "}
          {services.data
            ? "Code judge offline. You can still write code, read hints, and save drafts."
            : "The judge status is unavailable. You can still practice in the editor."}
        </div>
      )}
      <div className="mobile-workspace-tabs" aria-label="Workspace view">
        {panes.map((name) => (
          <button
            type="button"
            key={name}
            aria-pressed={pane === name}
            onClick={() => {
              setPane(name);
              setFull(false);
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div
        className={"workspace " + (full ? "full" : "")}
        data-pane={pane.toLowerCase()}
        style={
          {
            "--split": ratio + "fr",
            "--rest": 100 - ratio + "fr",
          } as React.CSSProperties
        }
      >
        <article>
          <div className="tabs" role="tablist" aria-label="Problem material">
            {(contest ? tabs.slice(0, 1) : tabs).map((item) => (
              <button
                type="button"
                role="tab"
                aria-selected={tab === item}
                key={item}
                onClick={() => setTab(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <div className="statement" role="tabpanel" aria-label={tab}>
            {tab === "Description" && (
              <>
                <div>
                  {p.tags.map((tag) => (
                    <span key={tag} className="tag">
                      {tag}
                    </span>
                  ))}
                </div>
                <p>{p.statement}</p>
                <h2>Input format</h2>
                <p>{p.inputFormat}</p>
                <h2>Output format</h2>
                <p>{p.outputFormat}</p>
                <h2>Constraints</h2>
                <p>{p.constraints}</p>
                {p.examples.map((example, index) => (
                  <div key={example.input}>
                    <h2>Example {index + 1}</h2>
                    <p>Input</p>
                    <pre>{example.input}</pre>
                    <p>Output</p>
                    <pre>{example.output}</pre>
                    <button
                      className="button small secondary"
                      onClick={() => {
                        setSelectedCase(index);
                        openOutput();
                      }}
                    >
                      Open in test cases
                    </button>
                  </div>
                ))}
              </>
            )}
            {tab === "Hints" && (
              <>
                <h2>Progressive hints</h2>
                {p.hints.slice(0, hint).map((text, i) => (
                  <p key={text}>
                    <strong>Hint {i + 1}.</strong> {text}
                  </p>
                ))}
                {hint < p.hints.length && (
                  <button
                    className="button secondary"
                    onClick={() => setHint(hint + 1)}
                  >
                    Reveal hint {hint + 1}
                  </button>
                )}
              </>
            )}
            {tab === "Editorial" && (
              <>
                <h2>Approach</h2>
                <p>{p.editorial}</p>
                <Link className="text-link" href={"/community?problem=" + slug}>
                  Read problem discussions
                </Link>
              </>
            )}
            {tab === "Submissions" &&
              (user.data ? (
                <>
                  {history.data?.map((s) => (
                    <Link
                      className="row-link"
                      key={s.id}
                      href={"/submissions/" + s.id}
                    >
                      <span>{verdictLabel(s.verdict)}</span>
                      <span>{s.language}</span>
                      <span>{dateLabel(s.createdAt)}</span>
                    </Link>
                  ))}
                  {history.data?.length === 0 && <p>No submissions yet.</p>}
                </>
              ) : (
                <Link className="text-link" href="/login">
                  Log in to view past submissions.
                </Link>
              ))}
          </div>
        </article>
        <div
          className="drag"
          role="separator"
          aria-label="Resize workspace"
          aria-orientation="vertical"
          aria-valuenow={ratio}
          aria-valuemin={25}
          aria-valuemax={70}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
              e.preventDefault();
              setRatio(
                Math.max(
                  25,
                  Math.min(70, ratio + (e.key === "ArrowLeft" ? -2 : 2)),
                ),
              );
            }
          }}
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerUp={(e) =>
            e.currentTarget.releasePointerCapture(e.pointerId)
          }
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const bounds =
              e.currentTarget.parentElement!.getBoundingClientRect();
            setRatio(
              Math.max(
                25,
                Math.min(
                  70,
                  Math.round((100 * (e.clientX - bounds.left)) / bounds.width),
                ),
              ),
            );
          }}
        />
        <section className="editor-side" aria-label="Code editor">
          <div className="workspace-code">
            <div className="workspace-toolbar">
              <Braces size={17} />
              <select
                className="field small"
                aria-label="Programming language"
                value={language}
                onChange={(e) => selectLanguage(e.target.value as Language)}
              >
                {Object.entries(languages).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                className="field small"
                aria-label="Editor font size"
                value={font}
                onChange={(e) => setFont(Number(e.target.value))}
              >
                {[12, 14, 16, 18, 20].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
              <button
                className="icon-button push"
                aria-label="Reset code"
                title="Reset code"
                onClick={() => {
                  if (confirm("Reset this draft to the starter code?")) {
                    change(starters[language]);
                    show({ detail: "Starter code restored." });
                  }
                }}
              >
                <RotateCcw size={16} />
              </button>
              <button
                className="icon-button"
                aria-label="Toggle full width editor"
                aria-pressed={full}
                onClick={() => setFull(!full)}
              >
                {full ? <Maximize size={16} /> : <Expand size={16} />}
              </button>
            </div>
            <Monaco
              key={storageKey + language}
              language={language}
              value={editorValue}
              draftKey={storageKey + language}
              change={change}
              font={font}
            />
          </div>
          <div className="editor-actions">
            {connecting ? (
              <span role="status" className="muted">Connecting to the judge…</span>
            ) : (
              <Link href="/rulebook#judging" className="text-link">Judging rules</Link>
            )}
            <span className="spacer" />
            <button type="button" className="button secondary" onClick={() => run("RUN")} disabled={busy || connecting}>
              <Play size={16} /> Run code
            </button>
            <button type="button" className="button primary" onClick={() => run("SUBMIT")} disabled={busy || connecting}>
              <Send size={16} /> Submit
            </button>
          </div>
          <div className="console">
            <section className="test-case-panel" aria-labelledby="test-case-title">
              <h2 id="test-case-title"><FlaskConical size={16} /> Test cases</h2>
              <div className="test-case-controls" role="group" aria-label="Test case input">
                {p.examples.map(({ input }, index) => (
                  <button key={input} type="button" aria-pressed={selectedCase === index} onClick={() => setSelectedCase(index)}>
                    Case {index + 1}
                  </button>
                ))}
                <button type="button" aria-pressed={selectedCase === "custom"} onClick={() => setSelectedCase("custom")}>
                  Custom
                </button>
              </div>
              <div className={selectedSample ? "output-comparison" : undefined}>
                <label className="form-label">
                  {selectedSample ? "Sample input" : "Custom input"}
                  <textarea
                    className="field"
                    aria-label="Custom input"
                    placeholder="Leave blank to use the first sample"
                    value={currentInput}
                    maxLength={32768}
                    onChange={(e) => {
                      setCustomInput(e.target.value);
                      setSelectedCase("custom");
                    }}
                  />
                </label>
                {selectedSample && (
                  <div className="test-case-expected">
                    <span>Sample expected output</span>
                    <pre>{selectedSample.output || "(empty)"}</pre>
                  </div>
                )}
              </div>
            </section>
            {prefillSample && slug === "signal-pair" && !contest && (
              <div className="sample-run stack">
                <p className="muted">
                  Run the built-in Signal Pair example with this input.
                </p>
                <button
                  type="button"
                  className="button secondary small"
                  onClick={runExample}
                >
                  <Play size={14} /> Run sample demo
                </button>
                {sampleOutput !== undefined && (
                  <div role="status">
                    <span className="muted">Sample output</span>
                    <pre>{sampleOutput}</pre>
                  </div>
                )}
              </div>
            )}
            <div id="judge-output" className="judge-output">
              {(error || result.error) && (
                <p role="alert" className="error">
                  {error ?? result.error?.message}{" "}
                  {!user.data && <Link className="text-link" href="/login">Log in</Link>}
                </p>
              )}
              {runBeforeSubmit && !error && !launch.isPending && (busy || ranCurrentCode) && (
                <p role="status" className="workspace-run-note">
                  {ranCurrentCode ? "Run finished. Click Submit again to judge all test cases." : "Running your code first. You can submit once the run finishes."}
                </p>
              )}
              {launch.isPending ? (
                <p role="status">
                  {runBeforeSubmit ? "Running your code before submission…" : launch.variables.mode === "RUN" ? "Running code…" : "Judging submission…"}
                </p>
              ) : job && !result.error ? (
                <WorkspaceResult result={result.data} />
              ) : null}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
