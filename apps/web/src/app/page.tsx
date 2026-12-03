import Link from "next/link";
import {
  BookOpen,
  Braces,
  ChevronRight,
  Code2,
  Flame,
  Layers3,
  Sparkles,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import catalog from "@/lib/catalog.json";
import { Brand } from "@/components/site-header";
import { LiveDemo } from "@/components/live-demo";
import { SiteAvailability } from "@/components/site-availability";
import { languages } from "@/lib/languages";

const picks = [catalog[0], catalog[1], catalog[2], catalog[36]];
const features = [
  {
    name: "Contests",
    label: "Think under pressure",
    description:
      "Join a timed round and compare your score on the contest standings.",
    href: "/contests",
    icon: Trophy,
  },
  {
    name: "ArenaAI",
    label: "Get unstuck on your terms",
    description:
      "Ask for a conceptual hint, a review of your approach, or a complexity estimate.",
    href: "/ai",
    icon: Sparkles,
  },
  {
    name: "Roadmaps",
    label: "Know what to practice next",
    description:
      "Follow curated sequences across core data structures and algorithms.",
    href: "/roadmaps",
    icon: Layers3,
  },
  {
    name: "Community",
    label: "Compare approaches",
    description:
      "Discuss problem-solving techniques and share what you learned.",
    href: "/community",
    icon: Users,
  },
];
const questions = [
  [
    "Do I need an account to practice?",
    "You can browse the library, read full problems, and save editor drafts on your device. An account is required to submit to the judge, bookmark problems across devices, or enter a contest.",
  ],
  [
    "Which languages can I use?",
    "Write solutions in C, C++, Java, or Python. The code judge uses the runtimes configured for this deployment.",
  ],
  [
    "Will ArenaAI give me the answer?",
    "Its hint modes start with conceptual guidance. You can deliberately ask for more detail. ArenaAI is restricted during rated contest participation.",
  ],
  [
    "How are contest standings calculated?",
    "ICPC-style scoring sorts by problems solved, then elapsed minutes and penalties. The server records submission time.",
  ],
];
export default function Home() {
  return (
    <main id="main" className="home">
      <section className="hero">
        <div className="hero-scene" aria-hidden="true" />
        <div className="hero-grid" aria-hidden="true" />
        <div className="shell hero-inner">
          <div className="hero-copy">
            <div className="eyebrow">
              <span className="accent-dot" /> THE COMPETITIVE CODING ARENA
            </div>
            <h1>
              Code. Compete.
              <br />
              <span>Conquer.</span>
            </h1>
            <p>
              Sharpen your algorithms with {catalog.length} original coding
              problems. Start with a guided warm-up or take on a timed contest.
            </p>
            <div className="hero-actions">
              <Link
                className="button primary hero-button"
                href="/problems/signal-pair?sample=1"
              >
                <Code2 size={17} /> Try your first problem
              </Link>
              <Link className="button secondary hero-button" href="/problems">
                Explore problems <ChevronRight size={15} />
              </Link>
            </div>
            <SiteAvailability />
          </div>
          <LiveDemo />
        </div>
      </section>
      <div className="language-strip">
        <div className="shell language-inner">
          <span>LANGUAGES</span>
          {Object.entries(languages).map(([id, label]) => (
            <div className="language-pill" key={id}>
              <Code2 size={15} /> {label}
            </div>
          ))}
        </div>
      </div>
      <section className="shell practice-home" id="practice">
        <div className="section-heading">
          <div>
            <div className="eyebrow section-kicker">
              <Braces size={15} /> PRACTICE
            </div>
            <h2>Pick your next challenge.</h2>
            <p className="section-subtitle">
              Warm up with the basics, then move into harder patterns.
            </p>
          </div>
          <Link className="button secondary" href="/problems">
            View problem library
          </Link>
        </div>
        <div className="practice-grid">
          <div className="home-problems">
            <div className="problem-head">
              <span>PROBLEM</span>
              <span>DIFFICULTY</span>
              <span>TOPIC</span>
            </div>
            {picks.map((p) => (
              <Link
                key={p.slug}
                href={"/problems/" + p.slug}
                className="home-problem"
              >
                <span>{p.title}</span>
                <span className={"difficulty " + p.difficulty.toLowerCase()}>
                  <i />
                  {p.difficulty}
                </span>
                <span className="problem-topic">
                  {p.tags[0]} <ChevronRight size={15} aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
          <Link className="daily-card" href="/daily">
            <span className="daily-icon">
              <Flame size={21} />
            </span>
            <span className="eyebrow">DAILY CHALLENGE</span>
            <strong>One problem. Every day.</strong>
            <span>Build a streak one solution at a time.</span>
            <span className="daily-link">Open today’s problem</span>
          </Link>
        </div>
      </section>
      <section className="shell extras">
        <div className="section-heading">
          <div>
            <div className="eyebrow section-kicker">
              <Zap size={15} /> BEYOND THE EDITOR
            </div>
            <h2>Make practice count.</h2>
          </div>
        </div>
        <div className="feature-grid">
          {features.map(({ name, label, description, href, icon: Icon }) => (
            <Link className="feature-card" key={href} href={href}>
              <Icon size={23} />
              <span>{name}</span>
              <strong>{label}</strong>
              <p>{description}</p>
            </Link>
          ))}
        </div>
      </section>
      <section className="shell faq">
        <div className="section-heading">
          <div>
            <div className="eyebrow section-kicker">
              <BookOpen size={15} /> FAQ
            </div>
            <h2>Good to know.</h2>
          </div>
        </div>
        {questions.map(([question, answer]) => (
          <details key={question}>
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
      </section>
      <footer className="footer">
        <div className="shell">
          <Brand />
          <p>Code. Compete. Conquer.</p>
          <div>
            <Link href="/problems">Problems</Link>
            <Link href="/roadmaps">Roadmaps</Link>
            <Link href="/rulebook">Rulebook</Link>
            <Link href="/community">Community</Link>
            <Link href="/login">Log in</Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
