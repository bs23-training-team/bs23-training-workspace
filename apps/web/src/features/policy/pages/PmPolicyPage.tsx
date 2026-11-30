"use client";

import { useCallback, useState } from "react";
import { PageHeader, Tabs } from "@/components/ui/ui";
import { listVersions } from "../api";
import { useLoad } from "../hooks";
import { DraftEditor } from "../components/draft-editor";
import { PolicyUpload } from "../components/policy-upload";
import { PublishedPolicy } from "../components/published-policy";
import { VersionHistory } from "../components/version-history";

type Tab = "published" | "draft" | "history";

/**
 * /pm/policy: the published policy as users see it, plus the PM-only tools. Hiding the tools is only for
 * convenience: the API refuses every PM route for a user (403).
 */
export default function PmPolicyPage() {
  const [tab, setTab] = useState<Tab>("published");
  const [draftId, setDraftId] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const read = useCallback(() => listVersions(), []);
  const versions = useLoad(read, refresh);
  const activeVersion = versions.data?.find((v) => v.status === "ACTIVE")?.version ?? null;

  return (
    <div>
      <PageHeader title="Policy" description="The company policy every user reads. Upload a PDF, check the text, then publish." />
      <Tabs
        label="Policy sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "published", label: "Published policy" },
          { id: "draft", label: draftId ? "Review draft" : "Upload a new version" },
          { id: "history", label: "Version history" },
        ]}
      />

      {tab === "published" && <PublishedPolicy refreshKey={refresh} />}

      {tab === "draft" &&
        (draftId ? (
          <DraftEditor
            draftId={draftId}
            activeVersion={activeVersion}
            onPublished={() => {
              setDraftId(null);
              setRefresh((n) => n + 1);
              setTab("published");
            }}
            onClose={() => {
              setDraftId(null);
              setRefresh((n) => n + 1);
            }}
          />
        ) : (
          <PolicyUpload
            onUploaded={(draft) => {
              setDraftId(draft.id);
              setRefresh((n) => n + 1);
            }}
          />
        ))}

      {tab === "history" && (
        <VersionHistory
          refreshKey={refresh}
          onReview={(id) => {
            setDraftId(id);
            setTab("draft");
          }}
          onChanged={() => setRefresh((n) => n + 1)}
        />
      )}
    </div>
  );
}
