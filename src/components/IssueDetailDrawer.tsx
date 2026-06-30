import React, { useState, useEffect } from "react";
import { 
  X, Check, ShieldAlert, Award, Calendar, User, 
  MapPin, CheckCircle2, ChevronRight, MessageSquare, AlertCircle, ThumbsUp, ThumbsDown,
  ChevronLeft, Maximize2, Sparkles, Loader2, RefreshCw, Clock, Wrench, Bookmark
} from "lucide-react";
import { CommunityIssue, IssueVerification, IssueStatus, UserProfile } from "../types";

interface IssueDetailDrawerProps {
  issue: CommunityIssue | null;
  onClose: () => void;
  onVerify: (issueId: string, response: "Confirm" | "Reject") => void;
  onUpdateStatus: (issueId: string, newStatus: IssueStatus) => void;
  verifications: IssueVerification[];
  currentUserUid: string;
  currentUserProfile: UserProfile | null;
  onToggleTrack: (issueId: string) => void;
}

const STATUS_STEPS: IssueStatus[] = [
  "Reported",
  "Verified",
  "Assigned",
  "In Progress",
  "Resolved",
  "Community Confirmed"
];

export default function IssueDetailDrawer({
  issue,
  onClose,
  onVerify,
  onUpdateStatus,
  verifications,
  currentUserUid,
  currentUserProfile,
  onToggleTrack
}: IssueDetailDrawerProps) {
  const [isVerifying, setIsVerifying] = useState(false);
  const [authorityRole, setAuthorityRole] = useState(false); // Simulate authority login
  const [currentImageIdx, setCurrentImageIdx] = useState(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [showAuthWarning, setShowAuthWarning] = useState(false);

  // Reset image index and summary whenever a different issue is loaded
  useEffect(() => {
    setCurrentImageIdx(0);
    setIsLightboxOpen(false);
    setSummary(null);
    setSummaryError(null);
    setIsSummarizing(false);
    setShowAuthWarning(false);
  }, [issue?.id]);

  const handleSummarize = async () => {
    setIsSummarizing(true);
    setSummaryError(null);
    try {
      const response = await fetch("/api/issues/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ issue, verifications })
      });
      if (!response.ok) {
        throw new Error("Failed to generate summary");
      }
      const data = await response.json();
      setSummary(data.summary);
    } catch (err: any) {
      console.error(err);
      setSummaryError("Could not retrieve AI summary. Please try again.");
    } finally {
      setIsSummarizing(false);
    }
  };

  const renderFormattedSummary = (text: string) => {
    if (!text) return null;
    const parts = text.split(/(\*\*.*?\*\*)/g);
    return parts.map((part, index) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return (
          <strong key={index} className="text-indigo-400 font-extrabold">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <span key={index}>{part}</span>;
    });
  };

  const getMilestoneTimestamp = (milestone: string): string | null => {
    if (!issue) return null;
    if (milestone === "Reported") {
      return issue.createdAt;
    }
    if (milestone === "Verified") {
      if (issue.verifiedAt) return issue.verifiedAt;
      const hasPassed = ["Verified", "Assigned", "In Progress", "Resolved", "Community Confirmed"].includes(issue.status);
      if (hasPassed) {
        return new Date(new Date(issue.createdAt).getTime() + 1.5 * 60 * 60 * 1000).toISOString();
      }
      return null;
    }
    if (milestone === "Assigned") {
      if (issue.assignedAt) return issue.assignedAt;
      const hasPassed = ["Assigned", "In Progress", "Resolved", "Community Confirmed"].includes(issue.status);
      if (hasPassed) {
        return new Date(new Date(issue.createdAt).getTime() + 4 * 60 * 60 * 1000).toISOString();
      }
      return null;
    }
    if (milestone === "Resolved") {
      if (issue.resolvedAt) return issue.resolvedAt;
      const hasPassed = ["Resolved", "Community Confirmed"].includes(issue.status);
      if (hasPassed) {
        return new Date(new Date(issue.createdAt).getTime() + 18 * 60 * 60 * 1000).toISOString();
      }
      return null;
    }
    return null;
  };

  const getMilestoneStatus = (milestone: string): "completed" | "active" | "pending" => {
    if (!issue) return "pending";
    if (milestone === "Reported") return "completed";
    if (milestone === "Verified") {
      const isCompleted = ["Verified", "Assigned", "In Progress", "Resolved", "Community Confirmed"].includes(issue.status);
      if (isCompleted) return "completed";
      return "active"; // "Reported" status is waiting for verification
    }
    if (milestone === "Assigned") {
      const isCompleted = ["In Progress", "Resolved", "Community Confirmed"].includes(issue.status);
      if (isCompleted) return "completed";
      if (issue.status === "Assigned") return "active";
      return "pending";
    }
    if (milestone === "Resolved") {
      const isCompleted = ["Resolved", "Community Confirmed"].includes(issue.status);
      if (isCompleted) return "completed";
      if (issue.status === "In Progress") return "active"; // In Progress means actively fixing
      return "pending";
    }
    return "pending";
  };

  const formatTimelineDate = (isoString: string | null) => {
    if (!isoString) return "";
    const dateObj = new Date(isoString);
    return dateObj.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }) + " • " + dateObj.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (!issue) return null;

  const currentStatusIdx = STATUS_STEPS.indexOf(issue.status);

  // Check if current user already verified
  const alreadyVerified = verifications.some(v => v.userId === currentUserUid && v.issueId === issue.id);

  const confirmCount = verifications.filter(v => v.response === "Confirm").length;
  const rejectCount = verifications.filter(v => v.response === "Reject").length;

  return (
    <div className="bg-[#0c0c0e] border border-slate-800 rounded-2xl p-6 shadow-2xl h-full flex flex-col justify-between overflow-y-auto">
      <div>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-4">
          <div>
            <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider ${
              issue.severity === "High" ? "bg-rose-500/20 text-rose-300 border border-rose-500/30" : 
              issue.severity === "Medium" ? "bg-amber-500/20 text-amber-300 border border-amber-500/30" : 
              "bg-indigo-500/20 text-indigo-300 border border-indigo-500/30"
            }`}>
              {issue.severity} Severity
            </span>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white bg-[#09090b] hover:bg-[#121216] border border-slate-850 rounded-full p-1.5 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Title / Category */}
        <div className="flex items-start justify-between mb-1 gap-4">
          <h2 className="text-2xl font-bold text-white tracking-tight">
            {issue.category}
          </h2>
          <button
            onClick={() => {
              if (!currentUserUid) {
                setShowAuthWarning(true);
                return;
              }
              onToggleTrack(issue.id);
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition duration-200 cursor-pointer shadow-md shrink-0 ${
              currentUserProfile?.trackedIssueIds?.includes(issue.id)
                ? "bg-indigo-600 border-indigo-500 text-white hover:bg-indigo-500"
                : "bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700"
            }`}
            title={currentUserUid ? "Toggle tracking for this issue" : "Sign in to track"}
          >
            <Bookmark className={`w-3.5 h-3.5 ${currentUserProfile?.trackedIssueIds?.includes(issue.id) ? "fill-white text-white" : ""}`} />
            <span>{currentUserProfile?.trackedIssueIds?.includes(issue.id) ? "Tracked" : "Track"}</span>
          </button>
        </div>

        {showAuthWarning && (
          <div className="mb-4 text-[11px] text-indigo-400 bg-indigo-500/5 border border-indigo-500/10 rounded-lg p-2.5 flex items-center justify-between gap-1.5 animate-in fade-in duration-200">
            <div className="flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 text-indigo-400" />
              <span>Please sign in to save tracked issues to your profile.</span>
            </div>
            <button 
              onClick={() => setShowAuthWarning(false)}
              className="text-[10px] text-slate-400 hover:text-white font-bold ml-2"
            >
              Dismiss
            </button>
          </div>
        )}
        
        <p className="text-xs text-slate-500 flex items-center gap-1 mb-4">
          <Calendar className="w-3.5 h-3.5" />
          Reported on {new Date(issue.createdAt).toLocaleDateString()} by {issue.reporterName}
        </p>

        {/* Image Box / Carousel */}
        {issue.images && issue.images.length > 0 && (
          <div className="relative group rounded-xl overflow-hidden mb-4 border border-slate-800 h-48 bg-[#09090b] select-none">
            {/* Main Display Image */}
            <img 
              src={issue.images[currentImageIdx]} 
              alt={`${issue.category} photo ${currentImageIdx + 1}`} 
              className="w-full h-full object-cover cursor-zoom-in transition duration-300 hover:scale-[1.015]"
              referrerPolicy="no-referrer"
              onClick={() => setIsLightboxOpen(true)}
            />

            {/* Click to Expand Action overlay */}
            <button
              onClick={() => setIsLightboxOpen(true)}
              className="absolute top-2.5 right-2.5 bg-[#09090b]/80 hover:bg-slate-950 text-white rounded-lg px-2.5 py-1.5 transition opacity-0 group-hover:opacity-100 flex items-center gap-1.5 text-[10px] font-bold border border-slate-800/60 backdrop-blur-md shadow-xl cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5 text-indigo-400" />
              Fullscreen
            </button>

            {/* Pagination Controls - only visible if multiple images exist */}
            {issue.images.length > 1 && (
              <>
                {/* Left Arrow */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCurrentImageIdx((prev) => (prev === 0 ? issue.images.length - 1 : prev - 1));
                  }}
                  className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 bg-[#09090b]/80 hover:bg-indigo-600 text-white hover:scale-105 border border-slate-800/40 rounded-lg transition duration-150 backdrop-blur-md shadow-md cursor-pointer"
                  title="Previous Image"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                {/* Right Arrow */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCurrentImageIdx((prev) => (prev === issue.images.length - 1 ? 0 : prev + 1));
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 bg-[#09090b]/80 hover:bg-indigo-600 text-white hover:scale-105 border border-slate-800/40 rounded-lg transition duration-150 backdrop-blur-md shadow-md cursor-pointer"
                  title="Next Image"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                {/* Indicator Dots at bottom center */}
                <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-slate-950/70 border border-slate-800/50 px-2 py-1 rounded-full backdrop-blur-md">
                  {issue.images.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setCurrentImageIdx(idx);
                      }}
                      className={`h-1.5 rounded-full transition-all duration-200 ${
                        idx === currentImageIdx ? "bg-indigo-400 w-3.5" : "bg-slate-600 w-1.5 hover:bg-slate-400"
                      }`}
                    />
                  ))}
                </div>

                {/* Image Counter Badge bottom right */}
                <span className="absolute bottom-2.5 right-2.5 bg-slate-950/75 px-2 py-0.5 border border-slate-800/50 rounded-md text-[9px] font-mono font-bold text-slate-300 backdrop-blur-md">
                  {currentImageIdx + 1} / {issue.images.length}
                </span>
              </>
            )}
          </div>
        )}

        {/* Location Box */}
        <div className="bg-[#09090b] border border-slate-800 rounded-xl p-3 mb-4">
          <div className="flex items-start gap-2">
            <MapPin className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs text-slate-300 font-semibold">{issue.location.address}</p>
              <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                LAT: {issue.location.lat.toFixed(5)}, LNG: {issue.location.lng.toFixed(5)} ({issue.location.areaType || "General Area"})
              </p>
            </div>
          </div>
        </div>

        {/* Description */}
        <div className="mb-6">
          <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Description</h3>
          <p className="text-xs text-slate-300 leading-relaxed bg-[#09090b] p-3 rounded-xl border border-slate-800">
            {issue.description}
          </p>
        </div>

        {/* AI Quick Summary Block */}
        <div className="mb-6 bg-[#09090b]/60 border border-slate-800/80 rounded-xl p-4 relative overflow-hidden group shadow-md">
          {/* Subtle background glow when active */}
          {summary && (
            <div className="absolute inset-0 bg-indigo-500/[0.01] pointer-events-none" />
          )}
          
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
              <h4 className="text-xs font-bold text-slate-350 uppercase tracking-wider">AI Copilot Summary</h4>
            </div>
            
            {!summary && !isSummarizing && (
              <button
                onClick={handleSummarize}
                className="text-[10px] font-bold text-indigo-400 hover:text-white bg-indigo-500/10 hover:bg-indigo-600 border border-indigo-500/20 hover:border-indigo-500 rounded-lg px-2.5 py-1 transition flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3 h-3 text-indigo-400 group-hover:animate-pulse" />
                Summarize
              </button>
            )}
          </div>

          {isSummarizing && (
            <div className="flex items-center gap-2 py-3 text-xs text-slate-400 font-medium">
              <Loader2 className="w-3.5 h-3.5 text-indigo-400 animate-spin shrink-0" />
              <span>Analyzing issue context & community sentiment...</span>
            </div>
          )}

          {summaryError && (
            <div className="text-[11px] text-rose-400 bg-rose-500/5 border border-rose-500/10 rounded-lg p-2.5 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span className="flex-1">{summaryError}</span>
              <button 
                onClick={handleSummarize}
                className="text-rose-400 hover:underline font-bold px-1"
              >
                Retry
              </button>
            </div>
          )}

          {!summary && !isSummarizing && !summaryError && (
            <p className="text-[11px] text-slate-500 leading-relaxed mt-1">
              Need a quick overview? Generate an instant, high-level summary of this issue report and all community verification votes.
            </p>
          )}

          {summary && (
            <div className="animate-in fade-in slide-in-from-top-2 duration-250">
              <p className="text-xs text-slate-300 leading-relaxed font-medium">
                {renderFormattedSummary(summary)}
              </p>
              <div className="mt-3 pt-2.5 border-t border-slate-800/60 flex items-center justify-between text-[9px] font-mono text-slate-500">
                <span>Powered by Gemini 3.5 Flash</span>
                <button
                  onClick={handleSummarize}
                  disabled={isSummarizing}
                  className="hover:text-indigo-400 flex items-center gap-1 cursor-pointer disabled:opacity-50 transition font-bold"
                  title="Re-generate Summary"
                >
                  <RefreshCw className={`w-2.5 h-2.5 ${isSummarizing ? "animate-spin" : ""}`} />
                  Regenerate
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Progress Timeline Checklist */}
        <div className="mb-6 bg-[#09090b] p-5 rounded-xl border border-slate-800">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-indigo-400" />
              Resolution Journey
            </h3>
            <span className="text-[10px] bg-slate-900 border border-slate-800 text-slate-400 px-2.5 py-0.5 rounded-full font-bold font-mono uppercase tracking-wider">
              {issue.status}
            </span>
          </div>

          <div className="relative pl-1">
            {[
              {
                id: "Reported",
                title: "Issue Reported",
                desc: "Submitted to Civic Map with image uploads and GPS geocoordinates.",
                icon: MapPin,
              },
              {
                id: "Verified",
                title: "Community Verified",
                desc: "Validated via community crowd-verification votes and civic consensus.",
                icon: CheckCircle2,
              },
              {
                id: "Assigned",
                title: "Department Dispatched",
                desc: `Assigned to ${issue.department || "General Public Works"} for scheduling and repairs.`,
                icon: Wrench,
              },
              {
                id: "Resolved",
                title: "Maintenance Resolved",
                desc: "Maintenance successfully completed. Problem area cleared and verified.",
                icon: Award,
              }
            ].map((step, idx, arr) => {
              const status = getMilestoneStatus(step.id);
              const timestamp = getMilestoneTimestamp(step.id);
              const StepIcon = step.icon;

              const isCompleted = status === "completed";
              const isActive = status === "active";
              const isPending = status === "pending";

              return (
                <div key={step.id} className="relative flex gap-4 pb-6 last:pb-0 group">
                  {/* Left Vertical Line */}
                  {idx !== arr.length - 1 && (
                    <div className={`absolute left-[17px] top-8 bottom-0 w-[2px] transition-all duration-300 ${
                      isCompleted 
                        ? "bg-indigo-500" 
                        : isActive
                          ? "bg-gradient-to-b from-indigo-500 to-slate-800 border-dashed"
                          : "bg-slate-800"
                    }`} />
                  )}

                  {/* Icon Node Container */}
                  <div className="relative z-10">
                    <div className={`w-8.5 h-8.5 rounded-xl flex items-center justify-center border transition-all duration-300 shadow-md ${
                      isCompleted
                        ? "bg-indigo-950/40 border-indigo-500 text-indigo-400 shadow-indigo-950/50"
                        : isActive
                          ? "bg-indigo-500/15 border-indigo-400 text-indigo-300 animate-pulse shadow-indigo-900/30"
                          : "bg-[#0c0c0e] border-slate-800 text-slate-600 group-hover:border-slate-700/60"
                    }`}>
                      <StepIcon className={`w-4 h-4 ${isActive ? "scale-110" : ""}`} />
                    </div>
                  </div>

                  {/* Content Right Pane */}
                  <div className="flex-1 min-w-0 pt-0.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className={`text-xs font-bold transition-colors ${
                        isCompleted 
                          ? "text-slate-200" 
                          : isActive 
                            ? "text-indigo-400 font-extrabold" 
                            : "text-slate-500"
                      }`}>
                        {step.title}
                      </span>

                      {/* Pill Badge */}
                      {isActive && (
                        <span className="text-[9px] px-2 py-0.5 bg-indigo-500/10 text-indigo-400 rounded-full font-bold border border-indigo-500/20 animate-pulse">
                          Active State
                        </span>
                      )}
                      {isCompleted && (
                        <span className="text-[9px] px-2 py-0.5 bg-emerald-500/5 text-emerald-400 rounded-full font-bold border border-emerald-500/10">
                          Completed
                        </span>
                      )}
                    </div>

                    {/* Timestamp element */}
                    {timestamp ? (
                      <span className="text-[10px] font-mono font-bold text-slate-450 mt-1 block tracking-tight">
                        {formatTimelineDate(timestamp)}
                      </span>
                    ) : (
                      <span className="text-[10px] font-mono font-semibold text-slate-600 mt-1 block tracking-tight">
                        Awaiting stage update
                      </span>
                    )}

                    {/* Milestone helper details */}
                    <p className={`text-[11px] leading-relaxed mt-1 transition-colors ${
                      isCompleted ? "text-slate-400" : isActive ? "text-slate-350" : "text-slate-600"
                    }`}>
                      {step.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Verification Summary */}
        <div className="mb-6 bg-[#09090b]/40 border border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Community Verification</h4>
            <span className="text-[10px] font-mono text-slate-500">Votes Tracker</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="bg-[#0c0c0e] p-3 rounded-lg border border-slate-800">
              <span className="text-emerald-400 text-lg font-extrabold flex items-center justify-center gap-1">
                <ThumbsUp className="w-4 h-4" />
                {confirmCount}
              </span>
              <span className="text-[9px] text-slate-500 uppercase block mt-1">Confirmed true</span>
            </div>
            <div className="bg-[#0c0c0e] p-3 rounded-lg border border-slate-800">
              <span className="text-rose-400 text-lg font-extrabold flex items-center justify-center gap-1">
                <ThumbsDown className="w-4 h-4" />
                {rejectCount}
              </span>
              <span className="text-[9px] text-slate-500 uppercase block mt-1">Rejected / Flagged</span>
            </div>
          </div>
        </div>

        {/* Role toggle for seamless testing */}
        <div className="flex items-center justify-between p-2.5 bg-[#09090b] rounded-xl border border-slate-800 mb-4">
          <span className="text-xs text-slate-400 flex items-center gap-1.5 font-medium">
            <User className="w-3.5 h-3.5 text-indigo-400" />
            Switch simulated perspective:
          </span>
          <button
            onClick={() => setAuthorityRole(v => !v)}
            className={`text-[10px] px-2.5 py-1 rounded font-bold transition border ${
              authorityRole 
                ? "bg-indigo-500/20 text-indigo-300 border-indigo-500/30" 
                : "bg-slate-800/40 text-slate-400 border-slate-700/50"
            }`}
          >
            {authorityRole ? "Local Authority" : "Community Volunteer"}
          </button>
        </div>
      </div>

      {/* Footer controls based on Perspective Role */}
      <div className="border-t border-slate-800 pt-4 mt-6">
        {authorityRole ? (
          <div>
            <h4 className="text-xs font-bold text-indigo-400 mb-2 uppercase tracking-wide flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5" />
              Authority Admin Dashboard
            </h4>
            <div className="grid grid-cols-3 gap-2">
              <button
                disabled={issue.status === "Assigned"}
                onClick={() => onUpdateStatus(issue.id, "Assigned")}
                className="px-2 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-[10px] font-bold transition shadow-sm border border-indigo-500/20"
              >
                Assign Department
              </button>
              <button
                disabled={issue.status === "In Progress"}
                onClick={() => onUpdateStatus(issue.id, "In Progress")}
                className="px-2 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-[10px] font-bold transition shadow-sm"
              >
                Start Fixing
              </button>
              <button
                disabled={issue.status === "Resolved"}
                onClick={() => onUpdateStatus(issue.id, "Resolved")}
                className="px-2 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[10px] font-bold transition shadow-sm"
              >
                Mark Resolved
              </button>
            </div>
            <p className="text-[10px] text-slate-500 mt-2 italic">
              Status updates instantly trigger notification alerts for active reporters.
            </p>
          </div>
        ) : (
          <div>
            {alreadyVerified ? (
              <div className="text-center py-2 px-3 bg-indigo-500/10 border border-indigo-500/20 rounded-xl text-indigo-400 text-xs font-semibold flex items-center justify-center gap-1">
                <CheckCircle2 className="w-4 h-4" />
                Thank you! You have verified this issue.
              </div>
            ) : (
              <div>
                <p className="text-[11px] text-slate-400 mb-3 leading-relaxed">
                  Is this issue still unresolved and correctly described? Provide verification to assist prioritization.
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => onVerify(issue.id, "Confirm")}
                    className="flex items-center justify-center gap-1.5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-md border border-emerald-500/20 transition"
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    Confirm Issue
                  </button>
                  <button
                    onClick={() => onVerify(issue.id, "Reject")}
                    className="flex items-center justify-center gap-1.5 py-2.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/20 font-bold text-xs rounded-xl transition"
                  >
                    <ThumbsDown className="w-3.5 h-3.5" />
                    Flag / Reject
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Lightbox High-Resolution Backdrop overlay modal */}
      {isLightboxOpen && issue.images && issue.images.length > 0 && (
        <div 
          className="fixed inset-0 z-[9999] bg-black/95 backdrop-blur-md flex flex-col items-center justify-center select-none animate-in fade-in duration-200"
          onClick={() => setIsLightboxOpen(false)}
        >
          {/* Lightbox top action bar */}
          <div className="absolute top-4 left-4 right-4 flex items-center justify-between z-10">
            <div className="flex flex-col">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">
                Interactive Photo Gallery
              </span>
              <span className="text-sm font-bold text-white mt-0.5">
                {issue.category} • Image {currentImageIdx + 1} of {issue.images.length}
              </span>
            </div>
            
            <button
              type="button"
              onClick={() => setIsLightboxOpen(false)}
              className="p-2 bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:text-white text-slate-300 rounded-full transition shadow-lg cursor-pointer backdrop-blur-md"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Large image showcase frame */}
          <div 
            className="relative max-w-5xl w-full max-h-[75vh] px-4 flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            <img 
              src={issue.images[currentImageIdx]} 
              alt={`${issue.category} full view`} 
              className="max-h-[75vh] max-w-full object-contain rounded-2xl border border-slate-800/40 shadow-2xl animate-in zoom-in-95 duration-150"
              referrerPolicy="no-referrer"
            />

            {/* Left arrow navigator */}
            {issue.images.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrentImageIdx((prev) => (prev === 0 ? issue.images.length - 1 : prev - 1));
                }}
                className="absolute left-6 md:left-8 p-3 bg-slate-900/80 hover:bg-indigo-600 border border-slate-800 text-white hover:scale-105 rounded-xl transition shadow-2xl cursor-pointer backdrop-blur-md"
                title="Previous Image"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}

            {/* Right arrow navigator */}
            {issue.images.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrentImageIdx((prev) => (prev === issue.images.length - 1 ? 0 : prev + 1));
                }}
                className="absolute right-6 md:right-8 p-3 bg-slate-900/80 hover:bg-indigo-600 border border-slate-800 text-white hover:scale-105 rounded-xl transition shadow-2xl cursor-pointer backdrop-blur-md"
                title="Next Image"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>

          {/* Indicator dots at the bottom of the Lightbox */}
          {issue.images.length > 1 && (
            <div 
              className="absolute bottom-8 flex gap-2 bg-slate-950/60 px-3 py-1.5 border border-slate-800/50 rounded-full backdrop-blur-md"
              onClick={(e) => e.stopPropagation()}
            >
              {issue.images.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setCurrentImageIdx(idx)}
                  className={`w-2.5 h-2.5 rounded-full transition-all duration-200 ${
                    idx === currentImageIdx ? "bg-indigo-400 w-5" : "bg-slate-600 hover:bg-slate-400"
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
