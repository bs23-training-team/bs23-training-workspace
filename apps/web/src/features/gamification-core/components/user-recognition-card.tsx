"use client";

// A user's recognition on a PM screen, such as the profile: awarded XP, level, streak and held badges, read through
// the API. Another module places it with only the user's id:
//
//   <UserRecognitionCard userId={profile.userId} />
//
// For a PM only: the API refuses a user's sign-in.

import { usePmUserGrowth } from "../hooks";
import { Answer } from "./shared";
import { Badge, Card } from "@/components/ui/ui";

export type UserRecognitionCardProps = { userId: string };

function Recognition({ userId }: UserRecognitionCardProps) {
  const growth = usePmUserGrowth(userId);

  return (
    <Card title="Recognition">
      <p className="text-sm text-muted">Engagement only — not a performance rating.</p>
      <Answer read={growth}>
        {(g) => (
          <>
            <p className="mt-3 text-2xl font-semibold">{g.awardedXp} XP</p>
            <p className="text-sm">
              Level {g.level ?? "—"} · streak {g.streak.current} {g.streak.current === 1 ? "day" : "days"}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {g.badges.length ? (
                g.badges.map((b) => (
                  <Badge key={b.badgeId} tone="purple">
                    {b.icon} {b.name}
                  </Badge>
                ))
              ) : (
                <span className="text-sm text-muted">No badges yet.</span>
              )}
            </div>
          </>
        )}
      </Answer>
    </Card>
  );
}

export function UserRecognitionCard({ userId }: UserRecognitionCardProps) {
  // A new card for each user: the last user's numbers are never shown under another one.
  return <Recognition key={userId} userId={userId} />;
}
