"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, Plus } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { api, ApiError, send, type Problem } from "@/lib/api";
import catalog from "@/lib/catalog.json";

type StudyList = { id: string; name: string; count: number };
type Item = {
  slug: string;
  title: string;
  difficulty: Problem["difficulty"];
  notes: string;
};

export function StudyLists() {
  const client = useQueryClient();
  const [name, setName] = useState("");
  const [selection, setSelection] = useState<string>();
  const lists = useQuery({
    queryKey: ["study-lists"],
    queryFn: () => api<StudyList[]>("/study-lists"),
  });
  const bookmarks = useQuery({
    queryKey: ["bookmarks"],
    queryFn: () => api<string[]>("/problems/bookmarks"),
    enabled: !!lists.data,
  });
  const selected =
    lists.data?.find((list) => list.id === selection) ?? lists.data?.[0];
  const create = useMutation({
    mutationFn: (value: string) =>
      send<StudyList>("/study-lists", { name: value }),
    onSuccess: async (list) => {
      setName("");
      setSelection(list.id);
      await client.invalidateQueries({ queryKey: ["study-lists"] });
    },
  });
  return (
    <main id="main" className="shell page">
      <div className="eyebrow">
        <Bookmark size={16} /> PERSONAL PRACTICE
      </div>
      <h1>Study lists</h1>
      <p className="page-lead">
        Group bookmarked problems and leave yourself a note for the next
        session.
      </p>
      {lists.isPending && (
        <div className="skeleton" aria-label="Loading study lists" />
      )}
      {lists.error instanceof ApiError && lists.error.status === 401 && (
        <p className="panel">
          <Link className="text-link" href="/login">
            Log in to create a study list.
          </Link>
        </p>
      )}
      {lists.error &&
        !(lists.error instanceof ApiError && lists.error.status === 401) && (
          <p role="alert" className="error-box">
            {lists.error.message}
          </p>
        )}
      {lists.data && (
        <div className="study-layout">
          <aside className="panel stack">
            <form
              className="form-stack"
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim()) create.mutate(name.trim());
              }}
            >
              <label className="form-label">
                List name
                <input
                  className="field"
                  value={name}
                  placeholder="Graph revision"
                  onChange={(e) => setName(e.target.value)}
                  maxLength={80}
                  required
                />
              </label>
              <button
                className="button primary"
                type="submit"
                disabled={create.isPending || !name.trim()}
              >
                <Plus size={15} /> Create list
              </button>
              {create.error && (
                <p role="alert" className="error-box">
                  {create.error.message}
                </p>
              )}
            </form>
            {lists.data.map((list) => (
              <button
                className="study-list-tab"
                key={list.id}
                aria-pressed={selected?.id === list.id}
                onClick={() => setSelection(list.id)}
              >
                <span>{list.name}</span>{" "}
                <span className="muted">{list.count}</span>
              </button>
            ))}
          </aside>
          {selected ? (
            <StudyListDetail
              key={selected.id}
              list={selected}
              bookmarks={bookmarks.data ?? []}
            />
          ) : (
            <section className="panel">
              <h2>Build your first list</h2>
              <p>Bookmark problems in the library, then add them here.</p>
              <Link className="text-link" href="/problems">
                Browse problems
              </Link>
            </section>
          )}
        </div>
      )}
    </main>
  );
}

function StudyListDetail({
  list,
  bookmarks,
}: {
  list: StudyList;
  bookmarks: string[];
}) {
  const client = useQueryClient();
  const path = "/study-lists/" + list.id;
  const [pick, setPick] = useState("");
  const queryKey = ["study-list-items", list.id];
  const items = useQuery({
    queryKey,
    queryFn: () => api<Item[]>(path + "/items"),
  });
  const available = bookmarks.filter(
    (slug) => !items.data?.some((item) => item.slug === slug),
  );
  async function refresh() {
    await Promise.all([
      client.invalidateQueries({ queryKey }),
      client.invalidateQueries({ queryKey: ["study-lists"] }),
    ]);
  }
  const update = useMutation({
    mutationFn: ({ slug, notes }: { slug: string; notes?: string }) =>
      send(
        path + "/items/" + encodeURIComponent(slug),
        notes === undefined ? undefined : { notes },
        notes === undefined ? "DELETE" : "PUT",
      ),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: () => send(path, undefined, "DELETE"),
    onSuccess: () => client.invalidateQueries({ queryKey: ["study-lists"] }),
  });
  function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (available.includes(pick))
      update.mutate(
        { slug: pick, notes: "" },
        { onSuccess: () => setPick("") },
      );
  }
  return (
    <section className="panel stack">
      <div className="split-heading">
        <h2>{list.name}</h2>
        <button
          className="button secondary small"
          disabled={remove.isPending}
          onClick={() => {
            if (confirm("Delete this study list and its notes?"))
              remove.mutate();
          }}
        >
          Delete list
        </button>
      </div>
      <form className="cluster" onSubmit={add}>
        <select
          className="field"
          aria-label="Bookmarked problem"
          value={available.includes(pick) ? pick : ""}
          onChange={(e) => setPick(e.target.value)}
        >
          <option value="">Choose a bookmarked problem</option>
          {available.map((slug) => (
            <option value={slug} key={slug}>
              {catalog.find((problem) => problem.slug === slug)?.title ?? slug}
            </option>
          ))}
        </select>
        <button
          className="button primary"
          type="submit"
          disabled={!available.includes(pick) || update.isPending}
        >
          Add problem
        </button>
      </form>
      {!items.error && items.data?.length === 0 && (
        <p>
          No problems in this list yet.{" "}
          <Link className="text-link" href="/problems">
            Find a problem to bookmark.
          </Link>
        </p>
      )}
      {items.data?.map((item) => (
        <StudyItem
          key={item.slug}
          item={item}
          busy={update.isPending}
          save={(notes) => update.mutate({ slug: item.slug, notes })}
          remove={() => update.mutate({ slug: item.slug })}
        />
      ))}
      {(items.error || update.error || remove.error) && (
        <p role="alert" className="error-box">
          {(items.error ?? update.error ?? remove.error)?.message}
        </p>
      )}
    </section>
  );
}

function StudyItem({
  item,
  busy,
  save,
  remove,
}: {
  item: Item;
  busy: boolean;
  save: (notes: string) => void;
  remove: () => void;
}) {
  const [notes, setNotes] = useState(item.notes);
  return (
    <article className="study-item">
      <div className="split-heading">
        <Link className="text-link" href={"/problems/" + item.slug}>
          {item.title}
        </Link>
        <span className={"difficulty " + item.difficulty.toLowerCase()}>
          {item.difficulty}
        </span>
      </div>
      <form
        className="form-stack"
        onSubmit={(e) => {
          e.preventDefault();
          save(notes);
        }}
      >
        <label className="form-label">
          Notes for {item.title}
          <textarea
            className="field"
            value={notes}
            maxLength={2000}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
        <div className="cluster">
          <button
            className="button primary small"
            type="submit"
            disabled={busy || notes.trim() === item.notes}
          >
            Save notes
          </button>
          <button
            className="button secondary small"
            type="button"
            onClick={remove}
            disabled={busy}
          >
            Remove from list
          </button>
        </div>
      </form>
    </article>
  );
}
