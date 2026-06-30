import React from "react";
import { Award, Trophy, Star, Shield, HelpCircle, CheckCircle2 } from "lucide-react";
import { LeaderboardEntry, UserProfile } from "../types";

interface LeaderboardProps {
  entries: LeaderboardEntry[];
  currentUserProfile: UserProfile | null;
}

export default function Leaderboard({ entries, currentUserProfile }: LeaderboardProps) {
  // Sort entries descending
  const sortedEntries = [...entries].sort((a, b) => b.points - a.points);

  return (
    <div className="bg-[#0c0c0e] border border-slate-800 rounded-2xl p-6 shadow-xl h-full flex flex-col justify-between">
      <div>
        {/* User Profile Summary Header */}
        {currentUserProfile && (
          <div className="bg-gradient-to-r from-[#09090b] to-[#0c0c0e] border border-slate-800 rounded-2xl p-5 mb-6">
            <div className="flex items-center gap-4">
              <div className="relative">
                <div className="w-14 h-14 rounded-full bg-indigo-500/20 border-2 border-indigo-500 flex items-center justify-center text-indigo-300 font-extrabold text-xl shadow-md">
                  {currentUserProfile.name.charAt(0).toUpperCase()}
                </div>
                <div className="absolute -bottom-1 -right-1 bg-amber-500 text-slate-950 p-1 rounded-full border border-slate-900 shadow">
                  <Trophy className="w-3.5 h-3.5 stroke-[2.5]" />
                </div>
              </div>
              <div className="text-left">
                <h3 className="text-base font-bold text-white tracking-tight">{currentUserProfile.name}</h3>
                <p className="text-xs text-slate-400 font-medium">{currentUserProfile.email}</p>
                <div className="flex items-center gap-1.5 mt-1.5">
                  <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                  <span className="text-xs font-bold text-amber-400">{currentUserProfile.points} points</span>
                </div>
              </div>
            </div>

            {/* Badges Earned Container */}
            <div className="mt-4 border-t border-slate-800 pt-3">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
                My Earned Badges
              </span>
              <div className="flex flex-wrap gap-2">
                {currentUserProfile.badges.length > 0 ? (
                  currentUserProfile.badges.map((badge, idx) => {
                    const isHero = badge.includes("Hero");
                    const isVerifier = badge.includes("Verifier");
                    return (
                      <span
                        key={idx}
                        className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full border ${
                          isHero
                            ? "bg-amber-500/10 text-amber-300 border-amber-500/30"
                            : isVerifier
                            ? "bg-sky-500/10 text-sky-300 border-sky-500/30"
                            : "bg-indigo-500/10 text-indigo-300 border-indigo-500/30"
                        }`}
                      >
                        <Award className="w-3.5 h-3.5 shrink-0" />
                        {badge}
                      </span>
                    );
                  })
                ) : (
                  <span className="text-[11px] text-slate-500 italic">No badges unlocked yet. Start reporting to unlock!</span>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-400" />
            Community Leaderboard
          </h2>
          <span className="text-[10px] font-mono text-slate-500 bg-[#09090b] px-2 py-0.5 rounded">
            LIVE RANKS
          </span>
        </div>

        {/* Leaderboard Table */}
        <div className="space-y-2.5">
          {sortedEntries.map((entry, index) => {
            const rank = index + 1;
            const isTop3 = rank <= 3;
            const isCurrentUser = entry.userId === currentUserProfile?.id;

            return (
              <div
                key={entry.userId}
                className={`flex items-center justify-between p-3 rounded-xl border transition ${
                  isCurrentUser
                    ? "bg-indigo-500/10 border-indigo-500/30 shadow-md"
                    : "bg-[#09090b] border-slate-800 hover:border-slate-700/60"
                }`}
              >
                <div className="flex items-center gap-3">
                  {/* Rank Badge */}
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center font-mono text-xs font-bold ${
                    rank === 1 ? "bg-amber-500 text-slate-950 shadow-md" :
                    rank === 2 ? "bg-slate-300 text-slate-950" :
                    rank === 3 ? "bg-amber-700 text-white" :
                    "bg-slate-800 text-slate-400"
                  }`}>
                    {rank}
                  </div>
                  {/* Avatar / Name */}
                  <div className="text-left">
                    <p className={`text-xs font-bold flex items-center gap-1.5 ${isCurrentUser ? "text-indigo-300" : "text-slate-200"}`}>
                      {entry.userName}
                      {isCurrentUser && (
                        <span className="text-[9px] px-1.5 py-0.2 bg-indigo-500/20 text-indigo-300 rounded font-semibold border border-indigo-500/10">
                          Me
                        </span>
                      )}
                    </p>
                    <p className="text-[9px] text-slate-500 font-mono">
                      Rank #{rank} Champion
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                  <span className="text-xs font-mono font-bold text-slate-200">{entry.points} pts</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Reward Points Guideline Cards */}
      <div className="mt-6 border-t border-slate-800 pt-4 text-left">
        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wide mb-2 flex items-center gap-1">
          <HelpCircle className="w-3.5 h-3.5" />
          How to Earn Points & Badges
        </h4>
        <div className="space-y-2 text-[11px] text-slate-400 leading-relaxed bg-[#09090b]/50 p-3 rounded-xl border border-slate-800">
          <p className="flex items-start gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
            <span><strong className="text-slate-300">File a Report:</strong> Get 20 points upon Gemini AI verification of an uploaded issue.</span>
          </p>
          <p className="flex items-start gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
            <span><strong className="text-slate-300">Verify/Vote:</strong> Get 5 points for confirming or rejecting a nearby issue.</span>
          </p>
          <p className="flex items-start gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
            <span><strong className="text-slate-300">Milestone badges:</strong> Unlock badges for hitting 5 reports, 10 verifications, or having issues successfully resolved by local authorities!</span>
          </p>
        </div>
      </div>
    </div>
  );
}
