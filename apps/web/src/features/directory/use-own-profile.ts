"use client";

import { useEffect, useState } from "react";
import { getMyPmProfile, getMyProfile } from "./api";

const CHANGED = "bs23:own-profile-changed";

/** Tells the top bar that the account's name or picture was saved, so it reads them again. */
export function announceOwnProfileChanged() {
  window.dispatchEvent(new Event(CHANGED));
}

export interface OwnProfileSummary {
  name: string;
  photoPath: string | null;
}

/**
 * The signed-in account's name and picture from the API, for the top bar: `GET /directory/pm-me` for a PM and `GET /directory/me` for a
 * user. `null` until the first answer, for no role, and when the call fails: the caller then shows what it already has.
 */
export function useOwnProfile(role: "PM" | "USER" | null): OwnProfileSummary | null {
  const [profile, setProfile] = useState<OwnProfileSummary | null>(null);

  useEffect(() => {
    if (!role) return;
    let outdated = false;
    const read = () => {
      void (role === "PM" ? getMyPmProfile() : getMyProfile()).then((r) => {
        if (!outdated && r.ok && r.data) setProfile({ name: r.data.name, photoPath: r.data.photoPath });
      });
    };
    read();
    window.addEventListener(CHANGED, read);
    return () => {
      outdated = true;
      window.removeEventListener(CHANGED, read);
    };
  }, [role]);

  return role ? profile : null;
}
