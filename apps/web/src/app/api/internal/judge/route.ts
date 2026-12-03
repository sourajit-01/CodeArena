import { timingSafeEqual } from "node:crypto";
import { Sandbox } from "@vercel/sandbox";
import { z } from "zod";
import { executionScript } from "@/lib/server/judge-script";

export const runtime = "nodejs";
export const maxDuration = 45;

const filenames = { c: "main.c", cpp: "main.cpp", java: "Main.java", python: "main.py" };
const submission = z.object({
  language: z.enum(["c", "cpp", "java", "python"]),
  source: z.string().min(1).max(50_000),
  input: z.string().max(32_768),
  timeLimitMs: z.number().int().min(100).max(6000),
  memoryLimitKb: z.number().int().min(16_384).max(524_288),
});

function authorized(request: Request) {
  const expected = process.env.ARENA_JUDGE_KEY;
  if (!expected) return false;
  const candidate = Buffer.from(request.headers.get("X-Auth-Token") ?? "");
  const key = Buffer.from(expected);
  return candidate.length === key.length && timingSafeEqual(candidate, key);
}

export async function POST(request: Request) {
  if (!authorized(request)) return new Response(null, { status: 401 });
  const snapshotId = process.env.ARENA_JUDGE_SNAPSHOT;
  if (!snapshotId) return new Response(null, { status: 503 });
  const body = await request.json().catch(() => null);
  const parsed = submission.safeParse(body);
  if (!parsed.success) {
    console.warn("Judge request validation failed", parsed.error.issues.map(({ path, code }) => [path.join("."), code]));
    return new Response(null, { status: 400 });
  }
  const { language, source, input, timeLimitMs, memoryLimitKb } = parsed.data;
  const filename = filenames[language];
  let sandbox: Sandbox | undefined;

  try {
    sandbox = await Sandbox.create({
      source: { type: "snapshot", snapshotId },
      networkPolicy: "deny-all",
      persistent: false,
      timeout: 24_000,
      resources: { vcpus: 1 },
    });
    await sandbox.writeFiles([
      { path: filename, content: Buffer.from(source) },
      { path: "judge-input.txt", content: Buffer.from(input) },
    ]);
    const command = await sandbox.runCommand("/bin/bash", [
      "-c", executionScript, "judge", language, filename, String(timeLimitMs), String(memoryLimitKb),
    ]);
    const output = await command.stdout();
    const header = /^([0-9]+) ([0-9]+)\n/.exec(output);
    if (command.exitCode !== 0 || !header) {
      console.warn("Judge command did not produce a result", command.exitCode);
      return new Response(null, { status: 503 });
    }
    return Response.json({ statusId: Number(header[1]), runtimeMs: Number(header[2]), output: output.slice(header[0].length) });
  } catch (error) {
    console.warn("Judge sandbox request failed", error instanceof Error ? error.name : "UnknownError");
    return new Response(null, { status: 503 });
  } finally {
    await sandbox?.stop().catch(() => undefined);
  }
}
