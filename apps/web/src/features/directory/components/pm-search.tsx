"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import type { UserSearchItem } from "@bs23/contracts";
import { Search } from "lucide-react";
import { searchUsers } from "../api";
import { Avatar } from "@/components/ui/ui";

/**
 * Header search for PMs: finds users (active and archived) by name or User ID. The API does the search (the email is
 * not searched) and returns at most a few people; this component only shows them.
 * `userId` (the signed-in PM) is kept as a prop because the shell passes it; the API knows the caller from the token.
 */
export function PmSearch({}: { userId?: string }) {
  const router = useRouter();
  const listId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState("");
  // The text that is sent to the API, after a short pause in typing.
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  // The last answer of the API; `key` is the text it answers.
  const [answer, setAnswer] = useState<{ key: string; items: UserSearchItem[]; error: string }>({ key: "", items: [], error: "" });

  useEffect(() => {
    const timer = setTimeout(() => setTerm(q.trim()), 250);
    return () => clearTimeout(timer);
  }, [q]);

  useEffect(() => {
    if (!term) return;
    let outdated = false; // a newer text, or leaving the page, wins over this answer
    void searchUsers(term).then((r) => {
      if (outdated) return;
      setAnswer({ key: term, items: r.ok ? r.data! : [], error: r.ok ? "" : r.error });
    });
    return () => {
      outdated = true;
    };
  }, [term]);

  const typed = q.trim();
  const waiting = !!typed && (typed !== term || answer.key !== term);
  const hits = typed && !waiting ? answer.items : [];
  const error = typed && !waiting ? answer.error : "";

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  const go = (id: string) => {
    setOpen(false);
    setQ("");
    setTerm("");
    router.push(`/pm/trainees/${id}`);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") setOpen(false);
    else if (e.key === "ArrowDown" && hits.length) {
      e.preventDefault();
      setActive((a) => (a + 1) % hits.length);
    } else if (e.key === "ArrowUp" && hits.length) {
      e.preventDefault();
      setActive((a) => (a - 1 + hits.length) % hits.length);
    } else if (e.key === "Enter" && hits[active]) {
      e.preventDefault();
      go(hits[active].userId);
    }
  };

  return (
    <div ref={ref} className="relative min-w-0 flex-1 sm:max-w-md" role="search">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
      <input
        type="search"
        role="combobox"
        aria-label="Search users"
        aria-expanded={open && !!typed}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && hits[active] ? `${listId}-${hits[active].userId}` : undefined}
        autoComplete="off"
        placeholder="Search users by name or ID…"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKey}
        className="h-10 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-sm text-ink placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
      />
      {open && typed && (
        <ul id={listId} role="listbox" aria-label="Search results" className="absolute left-0 right-0 z-50 mt-2 rounded-xl border border-line bg-white p-1 shadow-lg">
          {waiting ? (
            <li className="px-3 py-3 text-sm text-muted">Searching…</li>
          ) : error ? (
            <li className="px-3 py-3 text-sm text-red-700">{error}</li>
          ) : hits.length === 0 ? (
            <li className="px-3 py-3 text-sm text-muted">No user matches “{typed}”.</li>
          ) : (
            hits.map((u, i) => (
              <li key={u.userId} id={`${listId}-${u.userId}`} role="option" aria-selected={i === active}>
                <button type="button" onMouseEnter={() => setActive(i)} onClick={() => go(u.userId)} className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm ${i === active ? "bg-slate-50" : ""}`}>
                  <Avatar name={u.name} src={u.photoPath ?? undefined} size={28} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{u.name}</span>
                    <span className="block truncate text-xs text-muted">
                      {u.userId}
                      {u.archived ? " · Inactive" : ""}
                    </span>
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
