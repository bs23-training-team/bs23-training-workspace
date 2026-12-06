"use client";

import { useRef, useState, type DragEvent } from "react";
import { FileUp, X } from "lucide-react";
import type { PolicyDraftDetail } from "@bs23/contracts";
import { Alert, Button, ProgressBar } from "@/components/ui/ui";
import { cn } from "@/lib/utils";
import { errorText, uploadDraft } from "../api";

// Quick feedback only. The API checks the real bytes and the real limits and has the last word.
const MAX_BYTES = 10 * 1024 * 1024;

function check(file: File): string | null {
  if (!/\.pdf$/i.test(file.name) || (file.type !== "" && file.type !== "application/pdf")) return "Choose a PDF file.";
  if (file.size === 0) return "This file is empty.";
  if (file.size > MAX_BYTES) return `This file is larger than ${MAX_BYTES / 1024 / 1024} MB.`;
  return null;
}

export function PolicyUpload({ onUploaded }: { onUploaded: (draft: PolicyDraftDetail) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const cancel = useRef<(() => void) | null>(null);
  const [over, setOver] = useState(false);
  const [percent, setPercent] = useState<number | null>(null);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const uploading = percent !== null;

  async function start(file: File | undefined) {
    if (!file || uploading) return;
    const problem = check(file);
    setError(problem);
    if (problem) return;
    setFileName(file.name);
    setPercent(0);
    const upload = uploadDraft(file, setPercent);
    cancel.current = upload.cancel;
    try {
      onUploaded(await upload.promise);
    } catch (e) {
      // A cancelled upload is not an error to show.
      if (!(e instanceof Error && "code" in e && e.code === "CANCELLED")) setError(errorText(e));
    } finally {
      cancel.current = null;
      setPercent(null);
      if (input.current) input.current.value = "";
    }
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    void start(event.dataTransfer.files[0]);
  }

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className={cn(
          "flex flex-col items-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors",
          over ? "border-brand-500 bg-brand-50" : "border-line bg-white",
        )}
      >
        <FileUp className="h-8 w-8 text-slate-300" aria-hidden />
        <p className="mt-2 font-medium">Drag the policy PDF here</p>
        <p className="mt-1 text-sm text-muted">or choose a file. PDF only, up to {MAX_BYTES / 1024 / 1024} MB.</p>
        <input ref={input} type="file" accept=".pdf,application/pdf" className="sr-only" aria-label="Policy PDF file" tabIndex={-1} onChange={(e) => void start(e.target.files?.[0])} />
        <Button className="mt-4" variant="secondary" disabled={uploading} onClick={() => input.current?.click()}>
          Choose PDF
        </Button>

        {uploading && (
          <div className="mt-5 w-full max-w-sm text-left" aria-live="polite">
            <div className="mb-1 flex items-center justify-between gap-2 text-sm">
              <span className="truncate">{percent === 100 ? `Reading ${fileName}…` : `Uploading ${fileName}`}</span>
              <button type="button" onClick={() => cancel.current?.()} className="rounded p-1 text-muted hover:bg-slate-100" aria-label="Cancel upload">
                <X className="h-4 w-4" />
              </button>
            </div>
            <ProgressBar value={percent ?? 0} label="Upload progress" />
          </div>
        )}
      </div>

      {error && <Alert tone="red">{error}</Alert>}
      <Alert tone="amber" title="Check the result before publishing">
        The text is read from the PDF automatically. Tables, multi-column pages and images are not kept, and scanned PDFs cannot be read. You can fix the
        text in the next step.
      </Alert>
    </div>
  );
}
