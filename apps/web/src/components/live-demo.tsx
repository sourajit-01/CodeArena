"use client";

import { Braces, Check, ChevronRight, Play, Terminal } from "lucide-react";
import { useState } from "react";
import { countPairs } from "@/lib/demo";

const lines = [
  <>
    <em>def</em> <strong>count_pairs</strong>(readings, target):
  </>,
  <> seen = {"{}"}</>,
  <>
    {" "}
    pairs = <b>0</b>
  </>,
  <></>,
  <>
    {" "}
    <em>for</em> value <em>in</em> readings:
  </>,
  <>
    {" "}
    pairs += seen.get(target - value, <b>0</b>)
  </>,
  <>
    {" "}
    seen[value] = seen.get(value, <b>0</b>) + <b>1</b>
  </>,
  <></>,
  <>
    {" "}
    <em>return</em> pairs
  </>,
];
export function LiveDemo() {
  const [input, setInput] = useState("5 6 1 5 3 3 7");
  const [output, setOutput] = useState<{ value: string; error?: boolean }>({
    value: "2 matching pairs",
  });
  return (
    <div className="demo-wrap">
      <div className="demo-window">
        <div className="demo-title">
          <div className="traffic">
            <i />
            <i />
            <i />
          </div>
          <span>
            <Terminal size={13} /> CodeArena workspace
          </span>
          <span className="demo-label">LIVE DEMO</span>
        </div>
        <div className="demo-tab">
          <div>
            <Braces size={15} /> signal_pair.py
          </div>
          <span>Python</span>
        </div>
        <div className="demo-code" aria-label="Signal Pair reference algorithm">
          {lines.map((line, index) => (
            <div key={index}>
              <span>{index + 1}</span>
              <code>{line}</code>
            </div>
          ))}
        </div>
        <form
          className="demo-console"
          onSubmit={(event) => {
            event.preventDefault();
            try {
              const result = countPairs(input);
              setOutput({
                value:
                  result +
                  (result === 1 ? " matching pair" : " matching pairs"),
              });
            } catch (e) {
              setOutput({ value: (e as Error).message, error: true });
            }
          }}
        >
          <div className="demo-console-row">
            <label htmlFor="demo-input">
              <ChevronRight size={14} /> Input
            </label>
            <input
              id="demo-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={1800}
              spellCheck={false}
            />
            <button className="demo-run" type="submit">
              <Play size={12} fill="currentColor" /> Run demo
            </button>
          </div>
          <div
            className={output.error ? "demo-result error" : "demo-result"}
            role="status"
          >
            {!output.error && <Check size={13} />}
            {output.value}
          </div>
        </form>
      </div>
      <div className="demo-caption">
        <span /> Try a different input to run the sample algorithm.
      </div>
    </div>
  );
}
