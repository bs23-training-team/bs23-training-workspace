"use client";

// A user's gamification page: their own level, XP, streak, badges and XP history, with engagement's quests,
// leaderboard and kudos panels.

import { MyBadges, MyStats, MyXpHistory } from "../components/my-growth";
import { KudosPanel, LeaderboardPanel, QuestsPanel } from "@/features/engagement";
import { PageHeader } from "@/components/ui/ui";

export default function TraineeGamificationPage() {
  return (
    <div>
      <PageHeader title="Gamification" description="XP is an engagement signal only. It is never shown or used as a performance rating." />
      <MyStats />
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <QuestsPanel variant="user" />
        <MyBadges />
        <LeaderboardPanel variant="user" />
        <KudosPanel />
        <div className="min-w-0 lg:col-span-2">
          <MyXpHistory />
        </div>
      </div>
    </div>
  );
}
