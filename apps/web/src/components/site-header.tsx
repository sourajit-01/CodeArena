"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CodeXml, Command, Menu, Search, X } from "lucide-react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, type Account } from "@/lib/api";

const links = [
  ["Problems", "/problems"],
  ["Contests", "/contests"],
  ["Leaderboard", "/leaderboard"],
  ["Rulebook", "/rulebook"],
  ["ArenaAI", "/ai"],
];
const commands = [
  ...links,
  ["Dashboard", "/dashboard"],
  ["Study lists", "/study-lists"],
  ["Signal Sprint", "/practice-round"],
  ["Learning roadmaps", "/roadmaps"],
  ["Community", "/community"],
  ["Submission history", "/submissions"],
  ["Account settings", "/settings"],
];
export function Brand() {
  const reduceMotion = useReducedMotion();
  return (
    <Link className="brand" href="/" aria-label="CodeArena home">
      <motion.span
        className="brand-icon"
        initial={false}
        whileHover={reduceMotion ? undefined : { rotate: -8 }}
      >
        <CodeXml size={20} strokeWidth={2.3} />
      </motion.span>
      <span>
        Code<span className="brand-accent">Arena</span>
      </span>
    </Link>
  );
}
export function SiteHeader() {
  const [menu, setMenu] = useState(false);
  const [filter, setFilter] = useState("");
  const palette = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const client = useQueryClient();
  const { data: user } = useQuery({
    queryKey: ["me"],
    queryFn: () => api<Account>("/users/me"),
  });
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        if (palette.current?.open) palette.current.close();
        else palette.current?.showModal();
      }
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, []);
  const matching = commands.filter(([name]) =>
    name.toLowerCase().includes(filter.toLowerCase()),
  );
  return (
    <header className="site-header">
      <div className="header-inner">
        <Brand />
        <nav
          className={menu ? "main-nav open" : "main-nav"}
          aria-label="Main navigation"
        >
          {links.map(([label, href]) => (
            <Link
              key={href}
              href={href}
              className={pathname.startsWith(href) ? "selected" : ""}
              onClick={() => setMenu(false)}
            >
              {label}
            </Link>
          ))}
          {!user && (
            <Link
              className="mobile-login"
              href="/login"
              onClick={() => setMenu(false)}
            >
              Log in
            </Link>
          )}
        </nav>
        <div className="header-actions">
          <button
            className="shortcut"
            aria-label="Open command palette"
            onClick={() => palette.current?.showModal()}
          >
            <Search size={15} />
            <kbd>
              <Command size={11} /> K
            </kbd>
          </button>
          {user ? (
            <Link className="button small primary" href="/dashboard">
              {user.username}
            </Link>
          ) : (
            <>
              <Link className="header-login" href="/login">
                Log in
              </Link>
              <Link className="button small primary" href="/register">
                Get started
              </Link>
            </>
          )}
          <button
            className="icon-button mobile-menu"
            aria-expanded={menu}
            aria-label="Toggle navigation"
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
      <dialog ref={palette} className="palette" onClose={() => setFilter("")}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            palette.current?.close();
            if (matching.length) router.push(matching[0][1]);
            else router.push("/problems?q=" + encodeURIComponent(filter));
          }}
        >
          <div className="palette-search">
            <Search size={19} />
            <input
              autoFocus
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Search pages or problems…"
              aria-label="Search pages or problems"
            />
            <button
              type="button"
              className="icon-button"
              aria-label="Close command palette"
              onClick={() => palette.current?.close()}
            >
              <X size={18} />
            </button>
          </div>
          <div className="palette-list">
            {matching.map(([label, href]) => (
              <Link
                key={href}
                href={href}
                onClick={() => {
                  palette.current?.close();
                  void client.invalidateQueries({ queryKey: ["me"] });
                }}
              >
                {label}
              </Link>
            ))}
            {!matching.length && (
              <button type="submit" className="palette-result">
                Search problems for “{filter}”
              </button>
            )}
          </div>
        </form>
      </dialog>
    </header>
  );
}
