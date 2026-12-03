export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

let refreshing: Promise<Response> | undefined;

export async function api<T>(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("X-CodeArena", "web");
  if (options.body) headers.set("Content-Type", "application/json");
  const response = await fetch("/api/v1" + path, {
    ...options,
    headers,
    credentials: "same-origin",
    cache: "no-store",
  });
  if (response.status === 401 && retry && !path.startsWith("/auth/")) {
    refreshing ??= fetch("/api/v1/auth/refresh", {
      method: "POST",
      headers,
      credentials: "same-origin",
    }).finally(() => {
      refreshing = undefined;
    });
    if ((await refreshing).ok) return api<T>(path, options, false);
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new ApiError(
      response.status,
      body.detail ||
        body.message ||
        (response.status >= 500
          ? "The service is unavailable."
          : "The request could not be completed."),
    );
  }
  return response.status === 204
    ? (undefined as T)
    : (response.json() as Promise<T>);
}

export function send<T>(path: string, body?: unknown, method = "POST") {
  return api<T>(path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export type Account = {
  id: string;
  username: string;
  email: string;
  role: string;
  bio: string;
  publicProfile: boolean;
  publicPracticeStats: boolean;
};
export type Problem = {
  id: number;
  slug: string;
  title: string;
  difficulty: "Easy" | "Medium" | "Hard";
  tags: string[];
  summary: string;
  statement: string;
  inputFormat: string;
  outputFormat: string;
  constraints: string;
  hints: string[];
  editorial: string;
  examples: { input: string; output: string }[];
};
export type Submission = {
  id: string;
  slug: string;
  title: string;
  language: string;
  mode: "RUN" | "SUBMIT";
  verdict: string;
  createdAt: string;
  passed: number;
  total: number;
  tested?: number;
  runtimeMs: number | null;
  memoryKb: number | null;
  output: string | null;
  customInput?: string | null;
  expectedOutput?: string | null;
  source?: string;
  cases?: {
    index: number;
    verdict: string;
    input: string;
    expected: string;
    output: string | null;
  }[];
};
export type Contest = {
  id: string;
  slug: string;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string;
  freezeAt: string | null;
  rated: boolean;
  phase: "upcoming" | "live" | "ended";
  problemCount: number;
  registered: boolean;
  problems: { slug: string; title: string }[];
};
export type Ranking = { username: string; solved: number; penalty?: number };
export type Post = {
  id: string;
  title: string;
  body: string;
  username: string;
  createdAt: string;
  votes: number;
  comments: number;
  spoiler: boolean;
};
export type Analytics = {
  solved: number;
  accepted: number;
  submissions: number;
  streak: number;
  longestStreak: number;
  activity: { day: string; count: number }[];
  difficulty: { name: string; count: number }[];
  topics: { name: string; count: number }[];
  recommendations: string[];
  achievements: string[];
};
export const activeVerdicts = ["QUEUED", "COMPILING", "RUNNING"];
export const verdictLabel = (value: string) =>
  value
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
export const dateLabel = (value: string) =>
  new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
