"use client";

import { useEffect, useState } from "react";
import { PROFILE_BIO_MAX, PROFILE_NAME_MAX, type MyPmProfileResponse } from "@bs23/contracts";
import { getMyPmProfile, removeMyPmPhoto, saveMyPmPhoto, saveMyPmProfile } from "../api";
import { announceOwnProfileChanged } from "../use-own-profile";
import { PhotoPicker } from "./photo-picker";
import { Button, Card, Field, Input, Textarea } from "@/components/ui/ui";
import { useToast } from "@/components/ui/toast";

/**
 * Settings > Account > Profile of a PM: the display name, the bio and the picture, read and saved through the API
 * (GET and PUT /directory/pm-me, PUT and DELETE /directory/pm-me/photo). The email is read only.
 */
export function PmProfileCard() {
  const toast = useToast();
  const [profile, setProfile] = useState<MyPmProfileResponse | null>(null);
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let outdated = false; // leaving the page, or a newer read, wins over this answer
    void getMyPmProfile().then((r) => {
      if (outdated) return;
      if (r.ok && r.data) {
        setProfile(r.data);
        setName(r.data.name);
        setBio(r.data.bio ?? "");
        setError("");
      } else {
        setError(r.ok ? "Something went wrong. Try again." : r.error);
      }
    });
    return () => {
      outdated = true;
    };
  }, [reloadKey]);

  async function save() {
    setSaving(true);
    const r = await saveMyPmProfile(name, bio);
    setSaving(false);
    if (r.ok && r.data) {
      setProfile(r.data);
      setName(r.data.name);
      setBio(r.data.bio ?? "");
      announceOwnProfileChanged();
      toast("Profile saved.", "success");
    } else {
      toast(r.ok ? "Something went wrong. Try again." : r.error, "error");
    }
  }

  return (
    <Card title="Profile">
      {error ? (
        <div className="space-y-3 py-2">
          <p role="alert" className="text-sm text-red-700">{error}</p>
          <Button variant="secondary" onClick={() => setReloadKey((k) => k + 1)}>Try again</Button>
        </div>
      ) : !profile ? (
        <p className="py-4 text-sm text-muted">Loading your profile…</p>
      ) : (
        <div className="space-y-4">
          <PhotoPicker
            name={profile.name}
            src={profile.photoPath}
            save={saveMyPmPhoto}
            remove={removeMyPmPhoto}
            onChanged={(p) => {
              setProfile(p);
              announceOwnProfileChanged();
            }}
          />
          <Field label="Display name" htmlFor="pm-name">
            <Input id="pm-name" value={name} maxLength={PROFILE_NAME_MAX} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Bio" htmlFor="pm-bio">
            <Textarea id="pm-bio" rows={4} value={bio} maxLength={PROFILE_BIO_MAX} onChange={(e) => setBio(e.target.value)} />
          </Field>
          <p className="text-sm text-muted">Email: {profile.email}</p>
          <Button disabled={saving || !name.trim()} onClick={() => void save()}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      )}
    </Card>
  );
}
