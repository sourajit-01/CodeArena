"use client";
import Editor, { DiffEditor, loader } from "@monaco-editor/react";
import { editorLanguage } from "@/lib/languages";
// Monaco assets are hosted with the app. No code is sent to a CDN.
loader.config({ paths: { vs: "/monaco/vs" } });
export default function CodeEditor({
  language,
  value,
  draftKey,
  change,
  font,
}: {
  language: string;
  value: string;
  draftKey: string;
  change: (value: string) => void;
  font: number;
}) {
  return (
    <Editor
      height="365px"
      language={editorLanguage(language)}
      value={localStorage.getItem(draftKey) ?? value}
      onChange={(next) => change(next ?? "")}
      theme="vs-dark"
      options={{
        automaticLayout: true,
        ariaLabel: "Source code",
        fontSize: font,
        minimap: { enabled: false },
        fontFamily: "JetBrains Mono, monospace",
        scrollBeyondLastLine: false,
        padding: { top: 12 },
        tabSize: 4,
      }}
    />
  );
}

export function SubmissionDiff({
  previous,
  current,
  language,
}: {
  previous: string;
  current: string;
  language: string;
}) {
  return (
    <DiffEditor
      height="420px"
      original={previous}
      modified={current}
      language={editorLanguage(language)}
      theme="vs-dark"
      options={{
        readOnly: true,
        originalEditable: false,
        automaticLayout: true,
        minimap: { enabled: false },
      }}
    />
  );
}
