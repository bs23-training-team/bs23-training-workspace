"use client";

import { useEffect, useState } from "react";
import type { MyPmProfileResponse } from "@bs23/contracts";
import { getMyPmProfile } from "./api";

const CHANGED = "bs23:pm-profile-changed";

/** Tells the top bar that the PM's name or picture was saved, so it reads them again. */
export function announcePmProfileChanged() {
  window.dispatchEvent(new Event(CHANGED));
}

/**
 * The signed-in PM's name and picture from the API (GET /directory/pm-me), for the top bar. `null` until the first answer, for a
 * user (`enabled` false) and when the call fails: the caller then shows what it already has.
 */
export function usePmProfile(enabled: boolean): MyPmProfileResponse | null {
  const [profile, setProfile] = useState<MyPmProfileResponse | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let outdated = false;
    const read = () => {
      void getMyPmProfile().then((r) => {
        if (!outdated && r.ok && r.data) setProfile(r.data);
      });
    };
    read();
    window.addEventListener(CHANGED, read);
    return () => {
      outdated = true;
      window.removeEventListener(CHANGED, read);
    };
  }, [enabled]);

  return enabled ? profile : null;
}
