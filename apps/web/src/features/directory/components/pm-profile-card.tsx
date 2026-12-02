"use client";

import { useEffect, useRef, useState } from "react";
import type { MyPmProfileResponse } from "@bs23/contracts";
import { getMyPmProfile, removeMyPmPhoto, saveMyPmPhoto, saveMyPmProfile } from "../api";
import { announcePmProfileChanged } from "../use-pm-profile";
import { Avatar, Button, Card, Field, Input, Textarea } from "@/components/ui/ui";
import { useToast } from "@/components/ui/toast";

const MAX_SIDE = 256;
const MAX_BYTES = 60 * 1024; // the API's limit (MAX_PHOTO_BYTES)

/** Draws the picture at most 256 px wide or high and returns it as a JPEG data URL under the API's size limit. */
async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.fillStyle = "#fff"; // a transparent PNG becomes white in a JPEG
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.85, 0.7, 0.5, 0.35]) {
    const url = canvas.toDataURL("image/jpeg", quality);
    if ((url.length - url.indexOf(",") - 1) * 0.75 <= MAX_BYTES) return url;
  }
  throw new Error("too big");
}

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
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let outdated = false; // leaving the page, or a newer read, wins over this answer
    getMyPmProfile().then((r) => {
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
      announcePmProfileChanged();
      toast("Profile saved.", "success");
    } else {
      toast(r.ok ? "Something went wrong. Try again." : r.error, "error");
    }
  }

  async function upload(file: File) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast("Choose a JPG, PNG or WebP image.", "error");
      return;
    }
    setPhotoBusy(true);
    try {
      const r = await saveMyPmPhoto(await shrink(file));
      if (r.ok && r.data) {
        setProfile(r.data);
        announcePmProfileChanged();
        toast("Photo saved.", "success");
      } else {
        toast(r.ok ? "Something went wrong. Try again." : r.error, "error");
      }
    } catch {
      toast("This image could not be read. Choose another one.", "error");
    } finally {
      setPhotoBusy(false);
    }
  }

  async function remove() {
    setPhotoBusy(true);
    const r = await removeMyPmPhoto();
    setPhotoBusy(false);
    if (r.ok && r.data) {
      setProfile(r.data);
      announcePmProfileChanged();
      toast("Photo removed.", "success");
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
          <div className="flex items-center gap-4">
            <Avatar name={profile.name} src={profile.photoPath ?? undefined} size={72} />
            <div className="space-y-1">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                aria-label="Upload profile picture"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void upload(file);
                }}
              />
              <div className="flex gap-2">
                <Button variant="secondary" disabled={photoBusy} onClick={() => fileRef.current?.click()}>
                  {photoBusy ? "Uploading…" : "Change photo"}
                </Button>
                {profile.photoPath && (
                  <Button variant="secondary" disabled={photoBusy} onClick={() => void remove()}>
                    Remove
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted">JPG, PNG or WebP. It is resized to fit.</p>
            </div>
          </div>
          <Field label="Display name" htmlFor="pm-name">
            <Input id="pm-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Bio" htmlFor="pm-bio">
            <Textarea id="pm-bio" rows={4} value={bio} maxLength={1000} onChange={(e) => setBio(e.target.value)} />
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
