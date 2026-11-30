"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import type { PolicyVersionSummary } from "@bs23/contracts";
import { Button, EmptyState, ErrorState, Loading, StatusBadge, Table, Td } from "@/components/ui/ui";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { activateVersion, downloadOriginal, errorText, listVersions } from "../api";
import { useLoad } from "../hooks";

const size = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "–");

export function VersionHistory({ refreshKey, onReview, onChanged }: { refreshKey: number; onReview: (draftId: string) => void; onChanged: () => void }) {
  const toast = useToast();
  const versions = useLoad(listVersions, refreshKey);
  const [target, setTarget] = useState<PolicyVersionSummary | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  if (versions.loading && versions.data === undefined) return <Loading label="Loading the history…" />;
  if (versions.data === undefined) return <ErrorState message={versions.error ?? "The history could not be loaded."} onRetry={versions.reload} />;
  if (versions.data.length === 0) return <EmptyState title="No versions yet" description="Upload a policy PDF to create the first draft." />;

  const active = versions.data.find((v) => v.status === "ACTIVE") ?? null;

  async function download(v: PolicyVersionSummary) {
    setBusy(v.id);
    try {
      await downloadOriginal(v.id, v.originalFileName);
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusy(null);
    }
  }

  async function activate(v: PolicyVersionSummary) {
    try {
      await activateVersion(v.id);
      toast(`Version ${v.version} is the published policy again.`);
      onChanged();
      versions.reload();
    } catch (e) {
      toast(errorText(e), "error");
    }
  }

  return (
    <>
      {versions.error && <ErrorState message={`Could not refresh: ${versions.error}`} onRetry={versions.reload} />}
      <Table head={["Version", "Title", "Status", "File", "Published", ""]}>
        {versions.data.map((v) => (
          <tr key={v.id}>
            <Td className="font-medium">{v.version}</Td>
            <Td className="max-w-xs truncate" >{v.title}</Td>
            <Td>
              <StatusBadge status={v.status === "ACTIVE" ? "Published" : v.status === "DRAFT" ? "Pending draft" : "Archived"} />
            </Td>
            <Td className="text-muted">
              {v.originalFileName}
              <span className="block text-xs">
                {v.pageCount} {v.pageCount === 1 ? "page" : "pages"} · {size(v.sizeBytes)}
              </span>
            </Td>
            <Td className="text-muted">{date(v.publishedAt)}</Td>
            <Td>
              <div className="flex flex-wrap justify-end gap-2">
                {v.status === "DRAFT" && (
                  <Button size="sm" variant="secondary" onClick={() => onReview(v.id)}>
                    Review draft
                  </Button>
                )}
                {v.status === "ARCHIVED" && (
                  <Button size="sm" variant="secondary" onClick={() => setTarget(v)}>
                    Activate
                  </Button>
                )}
                <Button size="sm" variant="ghost" loading={busy === v.id} onClick={() => void download(v)} aria-label={`Download the original PDF of version ${v.version}`}>
                  <Download className="h-4 w-4" aria-hidden /> Original PDF
                </Button>
              </div>
            </Td>
          </tr>
        ))}
      </Table>

      <ConfirmDialog
        open={target !== null}
        title={`Activate version ${target?.version}?`}
        message={
          active
            ? `Version ${target?.version} will replace version ${active.version} as the policy every user reads. Version ${active.version} stays in the history.`
            : `Version ${target?.version} will become the published policy that every user reads.`
        }
        confirmLabel={`Activate version ${target?.version}`}
        onConfirm={() => target && void activate(target)}
        onClose={() => setTarget(null)}
      />
    </>
  );
}
