"use client";

// A user's gamification page: level, streak and rank on top; quests, XP breakdown and the hackathon place; badges,
// leaderboard and kudos; then the XP history. The rank, quests, leaderboard and kudos panels are engagement's.

import { useState } from "react";
import { HackathonComingSoon, MyBadges, MyStats, MyXpHistory, XpBreakdown } from "../components/my-growth";
import { useMyInsights } from "../hooks";
import { KudosPanel, LeaderboardPanel, QuestsPanel, RankCard } from "@/features/engagement";
import { PageHeader } from "@/components/ui/ui";

export default function TraineeGamificationPage() {
  const insights = useMyInsights();
  const [history, setHistory] = useState(false);
  const kudosXp = Object.fromEntries((insights.data?.kudosXp ?? []).map((k) => [k.kudosId, k.xp]));

  return (
    <div>
      <PageHeader title="Gamification" />
      <div className="space-y-4">
        <MyStats insights={insights} rank={<RankCard />} />
        <div className="grid gap-4 lg:grid-cols-3">
          <QuestsPanel variant="user" />
          <XpBreakdown insights={insights} />
          <HackathonComingSoon />
        </div>
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1.07fr_1fr]">
          <MyBadges />
          <LeaderboardPanel variant="user" />
          <KudosPanel xpByKudos={kudosXp} />
        </div>
        {/* Not part of the design, so it stays closed until asked for. */}
        <button type="button" aria-expanded={history} className="text-sm font-medium text-brand-700" onClick={() => setHistory(!history)}>
          {history ? "Hide my XP history" : "Show my XP history"}
        </button>
        {history && <MyXpHistory />}
      </div>
    </div>
  );
}
