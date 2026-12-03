import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, ChevronDown, CodeXml, FlaskConical, Play, Send, Trophy } from "lucide-react";
import "./rulebook.css";

export const metadata: Metadata = {
  title: "Rulebook",
  description: "Learn how CodeArena runs your code, judges submissions, and scores contests.",
};

const steps = [
  { icon: CodeXml, title: "Write your solution", description: "Read the input from stdin and print the answer in the format shown in the problem." },
  { icon: Play, title: "Run a test case", description: "Choose a sample or enter custom input. A sample run compares your output with the expected answer." },
  { icon: Send, title: "Submit for a verdict", description: "Run the current version of your code first. Submit then checks both the visible and hidden tests." },
];

const verdicts = [
  { label: "Accepted", tone: "good", description: "Your submission matched the expected output on every test case." },
  { label: "Wrong Answer", tone: "bad", description: "The program ran and produced a different result. Compare expected and actual output on any visible case that failed." },
  { label: "Compilation Error", tone: "bad", description: "The compiler or syntax check found an error before any test cases ran. Start with the first file and line shown." },
  { label: "Runtime Error", tone: "bad", description: "The program stopped with an error while executing. Check the input format, array bounds, and how you handle edge cases." },
  { label: "Time or Memory Limit Exceeded", tone: "warn", description: "The program used more time or memory than the problem allows. Review the input bounds and your solution’s complexity." },
];

export default function RulebookPage() {
  return (
    <main id="main" className="shell page rulebook-page">
      <header className="rulebook-hero">
        <div>
          <h1>Rulebook</h1>
          <p className="page-lead">From your first sample run to the contest leaderboard, here’s how CodeArena judges your code.</p>
          <Link className="button primary" href="/problems">Browse problems <ArrowRight size={16} /></Link>
        </div>
        <BookOpen className="rulebook-hero-icon" size={120} strokeWidth={1.1} aria-hidden="true" />
      </header>

      <nav className="rulebook-nav" aria-label="Rulebook sections">
        <a href="#judging"><FlaskConical size={16} /> Judging</a>
        <a href="#languages"><CodeXml size={16} /> Languages</a>
        <a href="#contests"><Trophy size={16} /> Contests</a>
      </nav>

      <section id="judging" className="rulebook-section" aria-labelledby="judging-title">
        <h2 id="judging-title">Runs, submissions, and verdicts</h2>
        <ol className="rulebook-steps">
          {steps.map(({ icon: Icon, title, description }) => (
            <li key={title}>
              <Icon size={23} aria-hidden="true" />
              <h3>{title}</h3>
              <p>{description}</p>
            </li>
          ))}
        </ol>
        <p className="rulebook-note">Custom runs show what your program prints. Use a sample case to compare against an official expected answer.</p>
        <div className="rulebook-verdicts">
          {verdicts.map(({ label, tone, description }) => (
            <details key={label} className="rulebook-verdict">
              <summary><span className="rulebook-dot" data-tone={tone} /><strong>{label}</strong><ChevronDown className="rulebook-chevron" size={18} aria-hidden="true" /></summary>
              <p>{description}</p>
            </details>
          ))}
        </div>
      </section>

      <section id="languages" className="rulebook-section" aria-labelledby="languages-title">
        <h2 id="languages-title">Language rules</h2>
        <dl className="rulebook-languages">
          <div><dt>C</dt><dd>Use <code>main</code> and include <code>&lt;stdio.h&gt;</code> for <code>scanf</code> and <code>printf</code>.</dd></div>
          <div><dt>C++</dt><dd>Use <code>std::cin</code> and <code>std::cout</code> with <code>&lt;iostream&gt;</code>. Include <code>&lt;string&gt;</code> for <code>std::string</code>.</dd></div>
          <div><dt>Java</dt><dd>Name the main class <code>Main</code> and read from <code>System.in</code>.</dd></div>
          <div><dt>Python</dt><dd>Use <code>input()</code> or <code>sys.stdin</code> to read input and <code>print()</code> for the answer.</dd></div>
        </dl>
      </section>

      <section id="contests" className="rulebook-section" aria-labelledby="contests-title">
        <h2 id="contests-title">Contest scoring</h2>
        <ul>
          <li>Register before submitting in an active contest.</li>
          <li>Standings rank competitors by problems solved, then by lower total penalty time.</li>
          <li>Failed attempts before an accepted solution can add penalty time under the contest’s rules.</li>
        </ul>
        <Link href="/contests" className="text-link cluster">View contests <ArrowRight size={15} /></Link>
      </section>
    </main>
  );
}
