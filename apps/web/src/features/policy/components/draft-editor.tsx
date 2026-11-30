"use client";

import { useCallback, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import type { PolicyBlock, PolicyContent, PolicyDraftDetail, PolicySection } from "@bs23/contracts";
import { Badge, Button, Card, ErrorState, Field, Input, Loading, Tabs, Textarea } from "@/components/ui/ui";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { errorText, getDraft, publishDraft, updateDraft } from "../api";
import { itemsToText, move, removeAt, replaceAt, textToItems, tidy } from "../content-edit";
import { useLoad } from "../hooks";
import { PolicyReader } from "./policy-reader";

type Props = {
  draftId: string;
  /** The version users read now, so the confirm dialog can say what it replaces. */
  activeVersion: number | null;
  onPublished: () => void;
  onClose: () => void;
};

const blockLabel = { paragraph: "Paragraph", subheading: "Subheading", list: "List (one item per line)" } as const;

function BlockEditor({ block, onChange, onDelete }: { block: PolicyBlock; onChange: (block: PolicyBlock) => void; onDelete: () => void }) {
  return (
    <div className="rounded-lg border border-line bg-slate-50 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wide text-muted">{blockLabel[block.type]}</span>
        <button type="button" onClick={onDelete} aria-label={`Delete this ${block.type}`} className="rounded p-1 text-muted hover:bg-white hover:text-red-600">
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      {block.type === "subheading" ? (
        <Input aria-label="Subheading" value={block.text} onChange={(e) => onChange({ type: "subheading", text: e.target.value })} />
      ) : block.type === "list" ? (
        <Textarea
          aria-label="List items, one per line"
          rows={Math.max(3, block.items.length + 1)}
          value={itemsToText(block.items)}
          onChange={(e) => onChange({ type: "list", items: textToItems(e.target.value) })}
        />
      ) : (
        <Textarea aria-label="Paragraph" rows={Math.min(12, Math.max(3, Math.ceil(block.text.length / 90)))} value={block.text} onChange={(e) => onChange({ type: "paragraph", text: e.target.value })} />
      )}
    </div>
  );
}

function SectionEditor({
  section,
  index,
  count,
  onChange,
  onMove,
  onDelete,
}: {
  section: PolicySection;
  index: number;
  count: number;
  onChange: (section: PolicySection) => void;
  onMove: (by: -1 | 1) => void;
  onDelete: () => void;
}) {
  return (
    <Card
      title={`Section ${index + 1}`}
      action={
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" disabled={index === 0} onClick={() => onMove(-1)} aria-label={`Move section ${index + 1} up`}>
            <ArrowUp className="h-4 w-4" />
          </Button>
          <Button size="sm" variant="ghost" disabled={index === count - 1} onClick={() => onMove(1)} aria-label={`Move section ${index + 1} down`}>
            <ArrowDown className="h-4 w-4" />
          </Button>
          <Button size="sm" variant="ghost" onClick={onDelete} aria-label={`Delete section ${index + 1}`}>
            <Trash2 className="h-4 w-4 text-red-600" />
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="Heading" htmlFor={`heading-${section.id}`} hint="Leave empty for text that belongs under no heading.">
          <Input id={`heading-${section.id}`} value={section.heading ?? ""} onChange={(e) => onChange({ ...section, heading: e.target.value })} />
        </Field>
        {section.blocks.map((block, i) => (
          <BlockEditor
            key={i}
            block={block}
            onChange={(next) => onChange({ ...section, blocks: replaceAt(section.blocks, i, next) })}
            onDelete={() => onChange({ ...section, blocks: removeAt(section.blocks, i) })}
          />
        ))}
      </div>
    </Card>
  );
}

function DraftForm({ draft, activeVersion, onPublished, onClose }: { draft: PolicyDraftDetail } & Omit<Props, "draftId">) {
  const toast = useToast();
  const [saved, setSaved] = useState({ title: draft.title, content: draft.content });
  const [title, setTitle] = useState(draft.title);
  const [content, setContent] = useState<PolicyContent>(draft.content);
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirty = useMemo(() => title !== saved.title || JSON.stringify(content) !== JSON.stringify(saved.content), [title, content, saved]);
  const setSections = (sections: PolicySection[]) => setContent({ ...content, sections });

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const next = await updateDraft(draft.id, { title, content: tidy(content) });
      setSaved({ title: next.title, content: next.content });
      setTitle(next.title);
      setContent(next.content);
      toast("Draft saved.");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSaving(false);
    }
  }

  async function publish() {
    setPublishing(true);
    setError(null);
    try {
      await publishDraft(draft.id);
      toast(`Version ${draft.version} is now the published policy.`);
      onPublished();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Badge tone="amber">Draft</Badge>
          <span className="text-sm text-muted">
            Version {draft.version} · from {draft.originalFileName}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={onClose}>
            Close draft
          </Button>
          <Button variant="secondary" disabled={!dirty} loading={saving} onClick={() => void save()}>
            Save changes
          </Button>
          <Button disabled={dirty || saving} loading={publishing} onClick={() => setConfirm(true)} title={dirty ? "Save your changes first" : undefined}>
            Publish
          </Button>
        </div>
      </div>
      {dirty && <p className="text-sm text-amber-800">You have unsaved changes. Save them before publishing.</p>}
      {error && <ErrorState message={error} />}

      <Tabs
        label="Draft view"
        value={mode}
        onChange={setMode}
        tabs={[
          { id: "edit", label: "Edit" },
          { id: "preview", label: "Preview as users see it" },
        ]}
      />

      {mode === "edit" ? (
        <div className="space-y-4">
          <Card>
            <Field label="Title" htmlFor="policy-title">
              <Input id="policy-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
            </Field>
          </Card>
          {content.sections.map((section, i) => (
            <SectionEditor
              key={section.id}
              section={section}
              index={i}
              count={content.sections.length}
              onChange={(next) => setSections(replaceAt(content.sections, i, next))}
              onMove={(by) => setSections(move(content.sections, i, by))}
              onDelete={() => setSections(removeAt(content.sections, i))}
            />
          ))}
          {content.sections.length === 0 && <p className="text-sm text-muted">Every section was deleted. A policy needs at least one section.</p>}
        </div>
      ) : (
        <div className="rounded-xl border border-line bg-white p-5 sm:p-8">
          <PolicyReader title={title} version={draft.version} publishedAt={null} content={tidy(content)} badge={<Badge tone="amber">Preview</Badge>} />
        </div>
      )}

      <ConfirmDialog
        open={confirm}
        title={`Publish version ${draft.version}?`}
        message={
          activeVersion === null
            ? `Version ${draft.version} will become the published policy that every user reads.`
            : `Version ${draft.version} will replace version ${activeVersion} as the policy every user reads. Version ${activeVersion} is kept in the history and you can bring it back.`
        }
        confirmLabel={`Publish version ${draft.version}`}
        onConfirm={() => void publish()}
        onClose={() => setConfirm(false)}
      />
    </div>
  );
}

export function DraftEditor({ draftId, activeVersion, onPublished, onClose }: Props) {
  const read = useCallback(() => getDraft(draftId), [draftId]);
  const draft = useLoad(read);
  if (draft.loading && draft.data === undefined) return <Loading label="Loading the draft…" />;
  if (draft.data === undefined) return <ErrorState message={draft.error ?? "The draft could not be loaded."} onRetry={draft.reload} />;
  return <DraftForm key={draft.data.id} draft={draft.data} activeVersion={activeVersion} onPublished={onPublished} onClose={onClose} />;
}
