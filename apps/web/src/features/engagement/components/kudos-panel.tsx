"use client";

// Send kudos and read the kudos received, through the API (E10). Nothing here decides a rule: the API checks the
// message, the category, the weekly limit, the cooldown and who may receive (only a user of the same type), and the panel
// shows the API's own message when it refuses. The sender only learns that the kudos was sent: whether the exchange is
// suspicious or the weekly cap cut the XP is not theirs to know, so this panel never says anything about XP.
//
// The picker lists the people the API offers (GET /directory/peers); the API checks the receiver again on sending.
//
// `refreshKey`: change it to make the panel read again.

import { useState } from "react";
import { Heart } from "lucide-react";
import { KUDOS_CATEGORIES, type KudosCategory } from "@bs23/contracts";
import { Button, Card, ErrorState, Field, Loading, Select, Textarea } from "@/components/ui/ui";
import { useToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/utils";
import { postKudos } from "../api";
import { useKudosLimits, useMyKudos, useMyUserId, usePeers } from "../hooks";

export type KudosPanelProps = { refreshKey?: number };

const CATEGORY_LABEL: Record<KudosCategory, string> = {
  HELPFUL: "Helpful",
  GREAT_EXPLANATION: "Great explanation",
  TEAMWORK: "Teamwork",
};

export function KudosPanel({ refreshKey }: KudosPanelProps) {
  const toast = useToast();
  const limits = useKudosLimits(refreshKey);
  const peers = usePeers(refreshKey);
  const kudos = useMyKudos(refreshKey);
  const me = useMyUserId();
  const [form, setForm] = useState<{ toUserId: string; category: KudosCategory; message: string }>({ toUserId: "", category: "HELPFUL", message: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const readError = limits.error ?? peers.error ?? kudos.error ?? me.error;
  const retry = () => {
    limits.reload();
    peers.reload();
    kudos.reload();
    me.reload();
  };
  // The list holds the kudos sent and received: the received ones are those addressed to the signed-in user.
  const received = me.data === undefined ? [] : (kudos.data ?? []).filter((k) => k.toUserId === me.data).slice(0, 5);

  async function submit() {
    if (!form.toUserId) return setError("Choose a person."); // quick feedback only: the API decides everything else
    setBusy(true);
    const result = await postKudos(form);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setError("");
    setForm({ ...form, toUserId: "", message: "" });
    toast("Kudos sent.");
    limits.reload(); // the weekly count changed
    kudos.reload();
  }

  const description = limits.data ? `${limits.data.sentThisWeek}/${limits.data.sendLimitPerWeek} sent this week · ${limits.data.cooldownDays}-day cooldown per person` : undefined;

  return (
    <Card title="Send kudos" description={description}>
      {limits.data === undefined || peers.data === undefined ? (
        readError ? <ErrorState message={readError} onRetry={retry} /> : <Loading />
      ) : (
        <div className="space-y-3">
          {readError && <ErrorState message={readError} onRetry={retry} />}
          {error && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {error}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="To" htmlFor="kt">
              <Select id="kt" value={form.toUserId} onChange={(e) => setForm({ ...form, toUserId: e.target.value })}>
                <option value="">Choose a person</option>
                {peers.data.map((p) => (
                  <option key={p.userId} value={p.userId}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Category" htmlFor="kc">
              <Select id="kc" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as KudosCategory })}>
                {KUDOS_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABEL[c]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Message" htmlFor="km">
            <Textarea id="km" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
          </Field>
          <Button loading={busy} onClick={submit}>
            <Heart className="h-4 w-4" /> Send kudos
          </Button>
          <div className="pt-2">
            <p className="mb-2 text-sm font-medium">Kudos received</p>
            {kudos.data === undefined || me.data === undefined ? (
              <p className="text-sm text-muted">{readError ? "Could not load your kudos." : "Loading…"}</p>
            ) : received.length === 0 ? (
              <p className="text-sm text-muted">No kudos received yet.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {received.map((k) => (
                  <li key={k.id} className="rounded-lg bg-slate-50 p-2">
                    <span className="font-medium">{k.fromName}</span> · {CATEGORY_LABEL[k.category]} · {formatDate(k.sentOn)}
                    <span className="block text-muted">{k.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
