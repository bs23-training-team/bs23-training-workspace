"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { useDB } from "@/lib/mock/store";
import { awaitsDecision, hiddenFromBell, markRead, unreadCount } from "../mock-api";
import { RetakeDecisionDialog } from "@/features/assessment";
import { assessmentNotices, type AssessmentNotice } from "@/features/assessment/api";
import { cn, timeAgo } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";

function storedNoticeIds(key: string): string[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    if (Array.isArray(value)) return value.filter((id): id is string => typeof id === "string");
  } catch {
    // Browsers can disable storage.
  }
  return [];
}

export function NotificationBell({ userId, showAssessment = false }: { userId: string; showAssessment?: boolean }) {
  const db = useDB();
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const [retakeId, setRetakeId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [assessmentItems, setAssessmentItems] = useState<AssessmentNotice[]>([]);
  const [seen, setSeen] = useState<string[]>([]);
  const storageKey = `bs23:assessment-notices:read:${userId}`;
  const [assessmentError, setAssessmentError] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const items = db.notifications.filter((n) => n.recipientId === userId && !hiddenFromBell(db, n)).slice(0, 30);
  const unreadAssessment = assessmentItems.filter(item => item.awaitsDecision || !seen.includes(item.id));
  const clearableAssessment = unreadAssessment.filter(item => !item.awaitsDecision);
  const unread = unreadCount(db, userId) + unreadAssessment.length;
  const clearable = clearableAssessment.length > 0 || items.some((n) => !n.readAt && !awaitsDecision(db, n));

  function markAssessmentRead(ids: string[]) {
    const next = [...new Set([...storedNoticeIds(storageKey), ...seen, ...ids])];
    try { window.localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Keep the in-memory state. */ }
    setSeen(next);
  }

  useEffect(() => {
    let active = true;
    const load = () => {
      if (document.hidden) return;
      void assessmentNotices().then((notices) => {
        if (active) {
          const stored = storedNoticeIds(storageKey);
          setSeen(ids => [...new Set([...ids, ...stored])]);
          setAssessmentItems(notices);
          setAssessmentError(false);
        }
      }).catch(() => { if (active) setAssessmentError(true); });
    };
    const syncSeen = (event: StorageEvent) => {
      if (event.key === storageKey) setSeen(storedNoticeIds(storageKey));
    };
    load();
    const interval = window.setInterval(load, 20_000);
    window.addEventListener("focus", load);
    document.addEventListener("visibilitychange", load);
    window.addEventListener("storage", syncSeen);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", load);
      document.removeEventListener("visibilitychange", load);
      window.removeEventListener("storage", syncSeen);
    };
  }, [open, pathname, storageKey]);

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", h);
    document.addEventListener("keydown", k);
    return () => {
      document.removeEventListener("mousedown", h);
      document.removeEventListener("keydown", k);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="relative rounded-lg p-2 hover:bg-slate-100" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} aria-expanded={open}>
        <Bell className="h-5 w-5" />
        {unread > 0 && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white" aria-hidden />}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] rounded-xl border border-line bg-white shadow-lg">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold">Notifications</p>
            {clearable && (
              <button className="text-xs font-medium text-brand-600 hover:underline" onClick={() => {
                markRead(userId);
                markAssessmentRead(clearableAssessment.map(item => item.id));
              }} title="Retake requests stay unread until you decide them">
                Mark all read
              </button>
            )}
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {showAssessment && <li className="border-b border-line px-4 py-3">
              <button className="text-sm font-medium text-brand-700 hover:underline" onClick={() => { setOpen(false); router.push("/pm/assessment"); }}>
                Assessment inbox
              </button>
              {assessmentError && <p className="text-xs text-muted">Assessment notifications could not be loaded.</p>}
            </li>}
            {assessmentItems.map(notice => <li key={notice.id}>
              <button className={cn("w-full px-4 py-3 text-left hover:bg-slate-50",
                (notice.awaitsDecision || !seen.includes(notice.id)) && "bg-brand-50/50")} onClick={() => {
                setOpen(false);
                if (!notice.awaitsDecision) markAssessmentRead([notice.id]);
                router.push(notice.link);
              }}>
                <span className="block text-sm font-medium">{notice.title}</span>
                <span className="block text-sm text-muted">{notice.message}</span>
                <span className="block text-xs text-slate-400">{timeAgo(notice.createdAt)}</span>
              </button>
            </li>)}
            {items.length === 0 && assessmentItems.length === 0 && <li className="px-4 py-8 text-center text-sm text-muted">You&apos;re all caught up.</li>}
            {items.map((n) => (
              <li key={n.id}>
                <button
                  className={cn("flex w-full gap-3 px-4 py-3 text-left hover:bg-slate-50", !n.readAt && "bg-brand-50/50")}
                  onClick={() => {
                    setOpen(false);
                    // A retake request stays unread until the PM decides it in the pop-up.
                    if (n.requestId) return setRetakeId(n.requestId);
                    markRead(userId, n.id);
                    if (n.link) router.push(n.link);
                  }}
                >
                  <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.readAt ? "bg-transparent" : "bg-brand-500")} aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{n.title}</span>
                    <span className="block text-sm text-muted">{n.message}</span>
                    <span className="block text-xs text-slate-400">{timeAgo(n.createdAt)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {retakeId && <RetakeDecisionDialog db={db} pmId={userId} requestId={retakeId} onClose={() => setRetakeId(null)} onDone={(m, ok) => toast(m, ok ? "success" : "error")} />}
    </div>
  );
}
