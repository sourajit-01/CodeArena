import { CheckCircle2, CircleAlert, GitCompare, Timer } from "lucide-react";
import Link from "next/link";
import { activeVerdicts, verdictLabel, type Submission } from "@/lib/api";

function CompilerOutput({ output, cpp }: { output: string; cpp: boolean }) {
  const diagnostic = output.replace(/\/tmp\/[^\s:]+\/(?=[\w.-]+:)/g, "");
  const lines = diagnostic.trimEnd().split("\n");
  const namespaceHint = cpp && /(?:‘|')std::(?:cin|cout|string|endl)(?:’|')/.test(output);

  return (
    <>
      {namespaceHint && (
        <p className="judge-tip">
          Use <code>std::cin</code> and <code>std::cout</code> with <code>&lt;iostream&gt;</code>,
          and <code>std::string</code> with <code>&lt;string&gt;</code>. {" "}
          <Link className="text-link" href="/rulebook#languages">Language rules</Link>
        </p>
      )}
      <pre className="judge-diagnostic">{lines.slice(0, 8).join("\n")}</pre>
      {lines.length > 8 && (
        <details className="judge-case-detail">
          <summary>Show full compiler output</summary>
          <pre className="judge-diagnostic">{diagnostic}</pre>
        </details>
      )}
    </>
  );
}

function OutputComparison({ expected, actual }: { expected: string; actual: string | null }) {
  return (
    <div className="output-comparison">
      <div><h4>Expected output</h4><pre>{expected || "(empty)"}</pre></div>
      <div><h4>Actual output</h4><pre>{actual || "(empty)"}</pre></div>
    </div>
  );
}

export function WorkspaceResult({ result }: { result?: Submission }) {
  if (!result || activeVerdicts.includes(result.verdict)) {
    return (
      <p className="judge-result-wait" role="status">
        <Timer size={16} /> {result ? verdictLabel(result.verdict) : "Queued"}…
      </p>
    );
  }

  const { verdict, mode, passed, total, tested, output, expectedOutput, customInput, cases } = result;
  const compileError = verdict === "COMPILATION_ERROR";
  const infrastructureError = verdict === "INTERNAL_JUDGE_ERROR";
  const isRun = mode === "RUN";
  const accepted = verdict === "ACCEPTED";
  const compared = verdict === "WRONG_ANSWER" || accepted;
  const heading = infrastructureError
    ? "Judge temporarily unavailable"
    : isRun && accepted
      ? (expectedOutput == null ? "Run complete" : "Sample passed")
      : verdictLabel(verdict);
  const ResultIcon = accepted ? CheckCircle2 : CircleAlert;

  return (
    <section className="judge-result" aria-live="polite" aria-label={isRun ? "Run result" : "Submission result"}>
      <h3 data-result={accepted ? "pass" : "fail"}><ResultIcon size={18} /> {heading}</h3>
      {compileError ? (
        <>
          <p>Compilation stopped before any test cases ran.</p>
          {output && <CompilerOutput output={output} cpp={result.language === "cpp"} />}
        </>
      ) : infrastructureError ? (
        <p>Try running your code again in a moment.</p>
      ) : (
        <>
          {!isRun && total > 0 && (
            <p>
              <strong>{passed} / {total} cases passed.</strong>{" "}
              {tested != null && tested < total && <>The judge ran {tested} of {total} cases before stopping. </>}
              {result.runtimeMs != null && <>Runtime {result.runtimeMs} ms.</>}
            </p>
          )}
          {isRun && compared && (
            <>
              {customInput != null && <div><h4>Test input</h4><pre>{customInput || "(empty)"}</pre></div>}
              {expectedOutput != null ? (
                <OutputComparison expected={expectedOutput} actual={output} />
              ) : (
                <div><h4>Actual output</h4><pre>{output || "(empty)"}</pre></div>
              )}
            </>
          )}
          {!compared && output && <pre className="judge-diagnostic">{output}</pre>}
          {!isRun && cases?.map((test) => (
            <details className="judge-case-detail" key={test.index} open={test.verdict === "WRONG_ANSWER" ? true : undefined}>
              <summary>Case {test.index + 1} · {test.verdict === "ACCEPTED" ? "Passed" : verdictLabel(test.verdict)}</summary>
              <div><h4>Test input</h4><pre>{test.input || "(empty)"}</pre></div>
              <OutputComparison expected={test.expected} actual={test.output} />
            </details>
          ))}
        </>
      )}
      {!isRun && (
        <Link className="text-link cluster" href={"/submissions/" + result.id}>
          <GitCompare size={15} /> Submission details
        </Link>
      )}
    </section>
  );
}
