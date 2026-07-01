import React, { useState, useEffect, useMemo, useRef } from "react";
import { 
  onSnapshot, collection, doc, setDoc, updateDoc, query, orderBy, getDocs, getDoc
} from "firebase/firestore";
import { onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signOut, signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile } from "firebase/auth";
import { 
  Shield, Award, Flame, Navigation, Plus, MessageSquare, 
  Map, Trophy, Activity, RefreshCw, Layers, Compass, Sparkles, LogIn,
  User, Mail, Lock, X, AlertCircle, MapPin, Bookmark
} from "lucide-react";

import { db, auth, handleFirestoreError, OperationType } from "./firebase";
import { CommunityIssue, UserProfile, LeaderboardEntry, IssueVerification, IssueStatus } from "./types";
import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/react';

// Import custom sub-components
import InteractiveMap from "./components/InteractiveMap";
import ReportIssueForm from "./components/ReportIssueForm";
import IssueDetailDrawer from "./components/IssueDetailDrawer";
import Leaderboard from "./components/Leaderboard";
import CivicAssistant from "./components/CivicAssistant";
import Celebration from "./components/Celebration";

// Helper to calculate Haversine distance in kilometers
function getHaversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth's radius in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) *
      Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Seed data to automatically populate the map if database is fresh
const SAMPLE_ISSUES: CommunityIssue[] = [
  {
    id: "sample-pothole",
    category: "Pothole",
    severity: "High",
    description: "Deep tire-popping pothole on Grand Avenue near the main crosswalk. Cars are forced to swerve dangerously into oncoming lanes.",
    location: {
      lat: 37.7785,
      lng: -122.4145,
      address: "142 Grand Avenue",
      areaType: "Main Highway"
    },
    images: [
      "https://images.unsplash.com/photo-1515162305285-0293e4767cc2?auto=format&fit=crop&q=80&w=400",
      "https://images.unsplash.com/photo-1599740831144-53a41224f2c0?auto=format&fit=crop&q=80&w=400",
      "https://images.unsplash.com/photo-1621284446314-60a58ac0deb9?auto=format&fit=crop&q=80&w=400"
    ],
    status: "Verified",
    priorityScore: 88,
    createdAt: new Date(Date.now() - 48 * 3600000).toISOString(),
    reporterId: "authority-system",
    reporterName: "Civic Watcher",
    department: "Road Maintenance",
    publicRisk: 5
  },
  {
    id: "sample-leak",
    category: "Water Leakage",
    severity: "High",
    description: "Water pipe pressure burst spraying clean drinking water onto the pedestrian walkway, causing slippery mud and local street flooding.",
    location: {
      lat: 37.7725,
      lng: -122.4225,
      address: "804 Park Road",
      areaType: "Residential Street"
    },
    images: [
      "https://images.unsplash.com/photo-1542013936693-8848e5744430?auto=format&fit=crop&q=80&w=400",
      "https://images.unsplash.com/photo-1504328345606-18bbc8c9d7d1?auto=format&fit=crop&q=80&w=400"
    ],
    status: "In Progress",
    priorityScore: 75,
    createdAt: new Date(Date.now() - 24 * 3600000).toISOString(),
    reporterId: "authority-system",
    reporterName: "Eco Citizen",
    department: "Water Department",
    publicRisk: 4
  },
  {
    id: "sample-streetlight",
    category: "Damaged Streetlight",
    severity: "Medium",
    description: "Multiple overhead streetlight poles are fully blacked out and flickering, making this school walkway unsafe for children at sunset.",
    location: {
      lat: 37.7712,
      lng: -122.4180,
      address: "310 5th Avenue",
      areaType: "School Zone"
    },
    images: ["https://images.unsplash.com/photo-1509024644558-2f56ce76c490?auto=format&fit=crop&q=80&w=400"],
    status: "Reported",
    priorityScore: 52,
    createdAt: new Date(Date.now() - 6 * 3600000).toISOString(),
    reporterId: "authority-system",
    reporterName: "Parent Safety Group",
    department: "Traffic Controls",
    publicRisk: 3
  },
  {
    id: "sample-garbage",
    category: "Garbage Accumulation",
    severity: "Low",
    description: "Illegal commercial waste and plastic rubbish dumped on the green sidewalk near City Park. Needs pickup before pests gather.",
    location: {
      lat: 37.7760,
      lng: -122.4210,
      address: "650 Grand Avenue",
      areaType: "Public Park"
    },
    images: ["https://images.unsplash.com/photo-1611284446314-60a58ac0deb9?auto=format&fit=crop&q=80&w=400"],
    status: "Resolved",
    priorityScore: 32,
    createdAt: new Date(Date.now() - 72 * 3600000).toISOString(),
    reporterId: "authority-system",
    reporterName: "Nature Lover",
    department: "Environmental Services",
    publicRisk: 2
  }
];

export default function App() {
  const [issues, setIssues] = useState<CommunityIssue[]>([]);
  const [verifications, setVerifications] = useState<IssueVerification[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [currentUserProfile, setCurrentUserProfile] = useState<UserProfile | null>(null);
  const [currentUserUid, setCurrentUserUid] = useState<string>("");
  const [authLoading, setAuthLoading] = useState<boolean>(true);

  // Auth Modal States
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authFormLoading, setAuthFormLoading] = useState(false);

  // Navigation & Toggle States
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [reportingLocation, setReportingLocation] = useState<{ lat: number; lng: number; address: string } | null>(null);
  const [isPinningMode, setIsPinningMode] = useState(false);
  const [isReportingFormOpen, setIsReportingFormOpen] = useState(false);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"map" | "leaderboard" | "analytics">("map");

  // Filter States
  const [filterCategory, setFilterCategory] = useState<string>("All");
  const [filterStatus, setFilterStatus] = useState<string>("All");
  const [filterNearby, setFilterNearby] = useState<boolean>(false);
  const [filterTrackedOnly, setFilterTrackedOnly] = useState<boolean>(false);
  const [nearbyRadius, setNearbyRadius] = useState<number>(5); // 5km default
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  const handleNearbyToggle = (checked: boolean) => {
    if (checked) {
      setIsLocating(true);
      setLocationError(null);
      if (!navigator.geolocation) {
        setLocationError("Geolocation is not supported by your browser");
        setIsLocating(false);
        setFilterNearby(false);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setUserLocation({
            lat: position.coords.latitude,
            lng: position.coords.longitude
          });
          setIsLocating(false);
          setFilterNearby(true);
        },
        (error) => {
          console.error("Geolocation error:", error);
          let msg = "Could not retrieve your location. Check browser permissions.";
          if (error.code === error.PERMISSION_DENIED) {
            msg = "Location access denied. Please enable location permissions in your browser.";
          } else if (error.code === error.POSITION_UNAVAILABLE) {
            msg = "Location information is currently unavailable.";
          } else if (error.code === error.TIMEOUT) {
            msg = "Location request timed out.";
          }
          setLocationError(msg);
          setIsLocating(false);
          setFilterNearby(false);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    } else {
      setFilterNearby(false);
    }
  };

  // Celebration modal trigger states
  const [celebrationData, setCelebrationData] = useState<{
    isOpen: boolean;
    type: "badge" | "milestone";
    title: string;
    subtitle: string;
    description: string;
  } | null>(null);

  // Refs for checking diffs on points/badges/ranks
  const prevProfileRef = useRef<UserProfile | null>(null);
  const prevRankRef = useRef<number | null>(null);

  // Authentication Handlers
  const handleGoogleSignIn = async () => {
    const provider = new GoogleAuthProvider();
    setAuthError("");
    try {
      await signInWithPopup(auth, provider);
      setIsAuthModalOpen(false);
    } catch (error: any) {
      console.error("Google sign in failed:", error);
      setAuthError(error.message || "Google sign in failed. Popups might be blocked.");
    }
  };

  const handleEmailSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthFormLoading(true);
    try {
      if (!authName.trim()) {
        throw new Error("Name is required");
      }
      const userCredential = await createUserWithEmailAndPassword(auth, authEmail, authPassword);
      await updateProfile(userCredential.user, { displayName: authName });
      
      // Seed user profile
      const userRef = doc(db, "users", userCredential.user.uid);
      const initialProfile: UserProfile = {
        id: userCredential.user.uid,
        name: authName,
        email: authEmail,
        points: 20, // Welcome points
        badges: ["Citizen Reporter"]
      };
      await setDoc(userRef, initialProfile);

      setIsAuthModalOpen(false);
      setAuthName("");
      setAuthEmail("");
      setAuthPassword("");
    } catch (err: any) {
      console.error(err);
      setAuthError(err.message || "Failed to sign up");
    } finally {
      setAuthFormLoading(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthFormLoading(true);
    try {
      await signInWithEmailAndPassword(auth, authEmail, authPassword);
      setIsAuthModalOpen(false);
      setAuthName("");
      setAuthEmail("");
      setAuthPassword("");
    } catch (err: any) {
      console.error(err);
      setAuthError(err.message || "Failed to sign in. Please check your credentials.");
    } finally {
      setAuthFormLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Sign out failed:", error);
    }
  };

  // 1. Authenticate user & manage real-time updates safely
  useEffect(() => {
    let unsubscribeUser: (() => void) | null = null;

    // A. Root-level issues subscription (unauthenticated reads allowed)
    const unsubscribeIssues = onSnapshot(collection(db, "issues"), async (snap) => {
      try {
        if (snap.empty) {
          if (auth.currentUser) {
            console.log("Seeding Firestore with community samples...");
            for (const sample of SAMPLE_ISSUES) {
              await setDoc(doc(db, "issues", sample.id), sample);
            }
          }
        } else {
          const list: CommunityIssue[] = [];
          snap.forEach(docSnap => {
            list.push(docSnap.data() as CommunityIssue);
          });
          list.sort((a, b) => b.priorityScore - a.priorityScore);
          setIssues(list);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, "issues");
      }
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, "issues");
    });

    // B. Root-level leaderboard subscription (unauthenticated reads allowed)
    const unsubscribeLeaderboard = onSnapshot(collection(db, "leaderboard"), async (snap) => {
      try {
        if (snap.empty) {
          if (auth.currentUser) {
            const mocks = [
              { userId: "lead-1", userName: "Aisha Vance", points: 280, rank: 1 },
              { userId: "lead-2", userName: "Marcus Chen", points: 195, rank: 2 },
              { userId: "lead-3", userName: "Liam Fletcher", points: 140, rank: 3 },
              { userId: "lead-4", userName: "Elena Rostova", points: 95, rank: 4 }
            ];
            for (const mock of mocks) {
              await setDoc(doc(db, "leaderboard", mock.userId), mock);
            }
          }
        } else {
          const list: LeaderboardEntry[] = [];
          snap.forEach(docSnap => {
            list.push(docSnap.data() as LeaderboardEntry);
          });
          setLeaderboard(list);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, "leaderboard");
      }
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, "leaderboard");
    });

    // C. Authentication listener
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubscribeUser) { unsubscribeUser(); unsubscribeUser = null; }

      if (user) {
        setCurrentUserUid(user.uid);
        
        const defaultName = user.displayName || user.email?.split("@")[0] || "Daksh Gupta";
        const defaultEmail = user.email || "dakshofficial0823@gmail.com";

        const userRef = doc(db, "users", user.uid);
        unsubscribeUser = onSnapshot(userRef, async (snap) => {
          try {
            if (!snap.exists()) {
              const initialProfile: UserProfile = {
                id: user.uid,
                name: defaultName,
                email: defaultEmail,
                points: 20, // Welcome points
                badges: ["Citizen Reporter"]
              };
              await setDoc(userRef, initialProfile);
            } else {
              setCurrentUserProfile(snap.data() as UserProfile);
            }
          } catch (err) {
            handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
          }
        }, (err) => {
          handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
        });

      } else {
        setCurrentUserUid("");
        setCurrentUserProfile(null);
      }
      setAuthLoading(false);
    });

    return () => {
      unsubscribeAuth();
      unsubscribeIssues();
      unsubscribeLeaderboard();
      if (unsubscribeUser) unsubscribeUser();
    };
  }, []);

  // Sync verifications for selected issue
  useEffect(() => {
    if (!selectedIssueId || !currentUserUid) return;

    const unsub = onSnapshot(collection(db, `issues/${selectedIssueId}/verifications`), (snap) => {
      const list: IssueVerification[] = [];
      snap.forEach(d => {
        list.push(d.data() as IssueVerification);
      });
      setVerifications(list);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, `issues/${selectedIssueId}/verifications`);
    });

    return () => unsub();
  }, [selectedIssueId, currentUserUid]);

  // Monitor Profile & Leaderboard changes to trigger celebrations
  useEffect(() => {
    if (!currentUserProfile) {
      prevProfileRef.current = null;
      return;
    }

    const prevProfile = prevProfileRef.current;
    
    // Only compare if we have a previous profile of the SAME user (prevents triggering on login/switch user)
    if (prevProfile && prevProfile.id === currentUserProfile.id) {
      // 1. Check for newly unlocked badges
      const newBadges = currentUserProfile.badges.filter(b => !prevProfile.badges.includes(b));
      if (newBadges.length > 0) {
        const earnedBadge = newBadges[0];
        let description = "Thank you for your active participation in keeping our city clean and safe!";
        if (earnedBadge === "Super Reporter") {
          description = "You've unlocked this badge for active and high-quality reporting with multiple verified community issues!";
        } else if (earnedBadge === "Certified Verifier") {
          description = "You've unlocked this badge for assisting our community in validating and confirming local reports!";
        } else if (earnedBadge === "Community Hero") {
          description = "You are a true community pillar! Unlocked for outstanding commitment and exceptional civic engagement.";
        }
        
        setCelebrationData({
          isOpen: true,
          type: "badge",
          title: "Badge Unlocked!",
          subtitle: `Earned: "${earnedBadge}"`,
          description
        });
      }
      
      // 2. Check for points milestone if no new badge was earned
      else if (currentUserProfile.points !== prevProfile.points) {
        const milestones = [30, 40, 50, 75, 100, 150, 200, 300];
        const reachedMilestone = milestones.find(m => currentUserProfile.points >= m && prevProfile.points < m);
        if (reachedMilestone) {
          setCelebrationData({
            isOpen: true,
            type: "milestone",
            title: "Points Milestone!",
            subtitle: `Reached ${reachedMilestone} Points!`,
            description: "Your tireless devotion and civic contributions have elevated your citizen status. Excellent work!"
          });
        }
      }
    }

    prevProfileRef.current = currentUserProfile;
  }, [currentUserProfile]);

  // Monitor leaderboard rank changes
  useEffect(() => {
    if (!currentUserProfile || leaderboard.length === 0) {
      prevRankRef.current = null;
      return;
    }

    const sorted = [...leaderboard].sort((a, b) => b.points - a.points);
    const currentRank = sorted.findIndex(e => e.userId === currentUserProfile.id) + 1;

    if (currentRank > 0) {
      const prevRank = prevRankRef.current;
      // Only compare if we had a previous valid rank for the current user
      if (prevRank !== null && prevRank !== currentRank) {
        // Did we climb into top 3?
        if (currentRank <= 3 && prevRank > 3) {
          setCelebrationData({
            isOpen: true,
            type: "milestone",
            title: "Leaderboard Milestone!",
            subtitle: `Entered the Top 3! (Rank #${currentRank})`,
            description: "You have officially climbed into the supreme tier of community guardians. Your civic actions shine bright!"
          });
        }
        // Did we take the #1 spot?
        else if (currentRank === 1 && prevRank > 1) {
          setCelebrationData({
            isOpen: true,
            type: "milestone",
            title: "Leaderboard Milestone!",
            subtitle: "Achieved the #1 Spot!",
            description: "Incredible accomplishment! You are now the leading champion and prime protector of the neighborhood."
          });
        }
      }
      prevRankRef.current = currentRank;
    }
  }, [leaderboard, currentUserProfile]);

  // Handle New Issue Creation
  const handleCreateIssue = async (newIssueData: Omit<CommunityIssue, "id" | "createdAt" | "reporterId" | "reporterName">) => {
    if (!currentUserUid || !currentUserProfile) return;

    const issueId = `issue-${Math.random().toString(36).substring(2, 9)}`;
    const fullIssue: CommunityIssue = {
      ...newIssueData,
      id: issueId,
      createdAt: new Date().toISOString(),
      reporterId: currentUserUid,
      reporterName: currentUserProfile.name
    };

    try {
      // 1. Write issue to Firestore
      try {
        await setDoc(doc(db, "issues", issueId), fullIssue);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `issues/${issueId}`);
      }

      // 2. Increment user points by 20 for reporting
      const newPoints = currentUserProfile.points + 20;
      let newBadges = [...currentUserProfile.badges];
      if (newPoints >= 40 && !newBadges.includes("Super Reporter")) {
        newBadges.push("Super Reporter");
      }

      try {
        await updateDoc(doc(db, "users", currentUserUid), {
          points: newPoints,
          badges: newBadges
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${currentUserUid}`);
      }

      // Update user leaderboard entry
      try {
        await setDoc(doc(db, "leaderboard", currentUserUid), {
          userId: currentUserUid,
          userName: currentUserProfile.name,
          points: newPoints,
          rank: 5 // Default ranking tier
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `leaderboard/${currentUserUid}`);
      }

      setReportingLocation(null);
      setIsReportingFormOpen(false);
      setSelectedIssueId(issueId);

    } catch (e) {
      console.error("Error creating issue:", e);
    }
  };

  // Handle Verification vote (Confirm/Reject)
  const handleVerifyIssue = async (issueId: string, response: "Confirm" | "Reject") => {
    if (!currentUserUid || !currentUserProfile) {
      setAuthMode("signin");
      setAuthError("");
      setIsAuthModalOpen(true);
      return;
    }

    const verificationId = `vote-${Math.random().toString(36).substring(2, 9)}`;
    const vote: IssueVerification = {
      id: verificationId,
      issueId,
      userId: currentUserUid,
      userName: currentUserProfile.name,
      response,
      createdAt: new Date().toISOString()
    };

    try {
      // 1. Save to subcollection
      try {
        await setDoc(doc(db, `issues/${issueId}/verifications`, verificationId), vote);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `issues/${issueId}/verifications/${verificationId}`);
      }

      // 2. Award 5 points to the volunteer
      const newPoints = currentUserProfile.points + 5;
      let newBadges = [...currentUserProfile.badges];
      if (newPoints >= 25 && !newBadges.includes("Certified Verifier")) {
        newBadges.push("Certified Verifier");
      }
      if (newPoints >= 60 && !newBadges.includes("Community Hero")) {
        newBadges.push("Community Hero");
      }

      try {
        await updateDoc(doc(db, "users", currentUserUid), {
          points: newPoints,
          badges: newBadges
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${currentUserUid}`);
      }

      // Update leaderboard points
      try {
        await setDoc(doc(db, "leaderboard", currentUserUid), {
          userId: currentUserUid,
          userName: currentUserProfile.name,
          points: newPoints,
          rank: 4
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `leaderboard/${currentUserUid}`);
      }

      // 3. Recalculate priority score on server using new confirmations
      const targetIssue = issues.find(i => i.id === issueId);
      if (targetIssue) {
        const confirmCount = verifications.length + 1; // including current vote
        const prRes = await fetch("/api/issues/calculate-priority", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            severity: targetIssue.severity,
            confirmationsCount: confirmCount,
            publicRisk: targetIssue.publicRisk || 3,
            locationImportance: targetIssue.location.areaType || "Residential Street"
          })
        });
        const pData = await prRes.json();

        // Update issue status to Verified if confirmed multiple times
        let finalStatus = targetIssue.status;
        const updateFields: any = {
          priorityScore: pData.score
        };

        if (targetIssue.status === "Reported" && confirmCount >= 2) {
          finalStatus = "Verified";
          updateFields.status = "Verified";
          updateFields.verifiedAt = new Date().toISOString();
        }

        try {
          await updateDoc(doc(db, "issues", issueId), updateFields);
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `issues/${issueId}`);
        }
      }

    } catch (e) {
      console.error(e);
    }
  };

  // Handle local authority status progress
  const handleUpdateStatus = async (issueId: string, newStatus: IssueStatus) => {
    if (!currentUserUid) {
      setAuthMode("signin");
      setAuthError("");
      setIsAuthModalOpen(true);
      return;
    }
    try {
      try {
        const updateFields: any = { status: newStatus };
        const nowStr = new Date().toISOString();
        if (newStatus === "Verified") {
          updateFields.verifiedAt = nowStr;
        } else if (newStatus === "Assigned") {
          updateFields.assignedAt = nowStr;
        } else if (newStatus === "In Progress") {
          updateFields.inProgressAt = nowStr;
        } else if (newStatus === "Resolved") {
          updateFields.resolvedAt = nowStr;
        }
        await updateDoc(doc(db, "issues", issueId), updateFields);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `issues/${issueId}`);
      }
      
      // If authority marks resolved, give the reporter additional 15 points!
      const targetIssue = issues.find(i => i.id === issueId);
      if (newStatus === "Resolved" && targetIssue) {
        const repRef = doc(db, "users", targetIssue.reporterId);
        try {
          const repSnap = await getDoc(repRef);
          if (repSnap.exists()) {
            const currentPoints = repSnap.data().points || 0;
            await updateDoc(repRef, { points: currentPoints + 15 });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${targetIssue.reporterId}`);
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Toggle tracking an issue
  const handleToggleTrack = async (issueId: string) => {
    if (!currentUserUid || !currentUserProfile) return;
    
    const currentlyTracked = currentUserProfile.trackedIssueIds || [];
    const isAlreadyTracked = currentlyTracked.includes(issueId);
    
    let newTracked: string[];
    if (isAlreadyTracked) {
      newTracked = currentlyTracked.filter(id => id !== issueId);
    } else {
      newTracked = [...currentlyTracked, issueId];
    }
    
    try {
      const userRef = doc(db, "users", currentUserUid);
      await updateDoc(userRef, {
        trackedIssueIds: newTracked
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${currentUserUid}`);
    }
  };

  // Location selector from interactive map clicking
  const handleSelectReportingLocation = (loc: { lat: number; lng: number; address: string }) => {
    setReportingLocation(loc);
    setIsPinningMode(false);
    setIsReportingFormOpen(true);
  };

  // Filtered Issues list
  const filteredIssues = useMemo(() => {
    return issues.filter(issue => {
      const matchCat = filterCategory === "All" || issue.category === filterCategory;
      const matchStatus = filterStatus === "All" || 
        (filterStatus === "Open" && (issue.status === "Reported" || issue.status === "Verified")) ||
        (filterStatus === "In Progress" && (issue.status === "Assigned" || issue.status === "In Progress")) ||
        (filterStatus === "Resolved" && (issue.status === "Resolved" || issue.status === "Community Confirmed"));
      
      if (!matchCat || !matchStatus) return false;

      // Filter by tracked issues if enabled
      if (filterTrackedOnly) {
        const trackedIds = currentUserProfile?.trackedIssueIds || [];
        if (!trackedIds.includes(issue.id)) return false;
      }

      if (filterNearby && userLocation) {
        const distance = getHaversineDistance(
          userLocation.lat,
          userLocation.lng,
          issue.location.lat,
          issue.location.lng
        );
        return distance <= nearbyRadius;
      }

      return true;
    });
  }, [issues, filterCategory, filterStatus, filterNearby, filterTrackedOnly, currentUserProfile, userLocation, nearbyRadius]);

  // Analytics Metrics (Calculated dynamically)
  const analyticsMetrics = useMemo(() => {
    const total = issues.length;
    const resolved = issues.filter(i => i.status === "Resolved" || i.status === "Community Confirmed").length;
    const inProgress = issues.filter(i => i.status === "Assigned" || i.status === "In Progress").length;
    const reported = total - resolved - inProgress;
    const highSeverity = issues.filter(i => i.severity === "High").length;
    const averagePriority = total > 0 ? Math.round(issues.reduce((acc, i) => acc + i.priorityScore, 0) / total) : 0;

    return { total, resolved, inProgress, reported, highSeverity, averagePriority };
  }, [issues]);

  const selectedIssue = issues.find(i => i.id === selectedIssueId) || null;

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#09090b] flex flex-col items-center justify-center text-slate-100 antialiased font-sans">
        <div className="flex flex-col items-center gap-4">
          <div className="relative flex items-center justify-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-500"></div>
            <Shield className="w-5 h-5 text-indigo-400 absolute" />
          </div>
          <p className="text-sm font-semibold text-slate-400 tracking-wider animate-pulse">Syncing Secure Environment...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#09090b] font-sans text-slate-100 antialiased selection:bg-indigo-500 selection:text-white">
      <Analytics />
      <SpeedInsights />
      
      {/* Top Beautiful Glass Header Banner */}
      <header className="sticky top-0 z-30 w-full border-b border-slate-900 bg-[#09090b]/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl h-16 items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-500 to-purple-600 text-white font-extrabold shadow-lg shadow-indigo-500/10">
              <Shield className="w-5.5 h-5.5 text-white" />
            </div>
            <div className="text-left">
              <h1 className="text-base font-extrabold text-white leading-none tracking-tight">Community Hero</h1>
              <p className="text-[10px] text-indigo-400 font-semibold tracking-wider uppercase mt-1">AI Civic Co-Pilot</p>
            </div>
          </div>

          {/* Center Tabs */}
          <nav className="flex items-center gap-1 bg-[#0c0c0e]/60 border border-slate-800 p-1 rounded-xl">
            <button
              onClick={() => { setActiveTab("map"); setSelectedIssueId(null); }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                activeTab === "map" 
                  ? "bg-indigo-600 text-white shadow shadow-indigo-500/20 border border-indigo-500/30" 
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Map className="w-3.5 h-3.5" />
              Live City Map
            </button>
            <button
              onClick={() => setActiveTab("leaderboard")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                activeTab === "leaderboard" 
                  ? "bg-indigo-600 text-white shadow shadow-indigo-500/20 border border-indigo-500/30" 
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              Champions
            </button>
            <button
              onClick={() => setActiveTab("analytics")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                activeTab === "analytics" 
                  ? "bg-indigo-600 text-white shadow shadow-indigo-500/20 border border-indigo-500/30" 
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              Impact Analytics
            </button>
          </nav>

          {/* Top Right User Quick-metrics */}
          {currentUserProfile ? (
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-3 bg-[#0c0c0e]/40 border border-slate-800/80 px-3.5 py-1.5 rounded-xl">
                <div className="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-300 font-bold text-xs flex items-center justify-center border border-indigo-500/40">
                  {currentUserProfile.name.charAt(0).toUpperCase()}
                </div>
                <div className="text-left leading-none">
                  <p className="text-[10px] text-slate-400 font-medium">Citizen Score</p>
                  <p className="text-xs font-extrabold text-indigo-400 mt-0.5">{currentUserProfile.points} pts</p>
                </div>
              </div>
              <button
                onClick={handleSignOut}
                className="text-xs text-slate-400 hover:text-rose-400 px-3 py-1.5 rounded-lg border border-slate-800 hover:border-rose-500/20 hover:bg-rose-500/5 transition cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <button
              onClick={() => { setAuthMode("signin"); setAuthError(""); setIsAuthModalOpen(true); }}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs px-4 py-2 rounded-xl transition shadow-lg shadow-indigo-500/15 active:scale-98 cursor-pointer border border-indigo-500/30"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign In
            </button>
          )}
        </div>
      </header>

      {/* Main Container Layout */}
      <main className="mx-auto max-w-7xl px-6 py-8">
        {activeTab === "map" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            
            {/* LEFT / CENTER: Interactive Map Arena & Filters (8 Columns) */}
            <div className="lg:col-span-8 space-y-6">
              
              {/* Filter Panel Bar */}
              <div className="bg-[#0c0c0e] border border-slate-850 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 shadow-xl">
                <div className="flex items-center gap-3.5 flex-wrap">
                  <div>
                    <span className="text-[9px] font-bold text-slate-500 uppercase block mb-1">Issue Category</span>
                    <select
                      value={filterCategory}
                      onChange={(e) => setFilterCategory(e.target.value)}
                      className="bg-[#09090b] text-xs text-slate-300 border border-slate-800 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-indigo-500 transition"
                    >
                      <option value="All">All Categories</option>
                      <option value="Pothole">Potholes</option>
                      <option value="Water Leakage">Water Leakages</option>
                      <option value="Damaged Streetlight">Damaged Streetlights</option>
                      <option value="Garbage Accumulation">Garbage Accumulation</option>
                      <option value="Road Infrastructure Damage">Road Damage</option>
                    </select>
                  </div>

                  <div>
                    <span className="text-[9px] font-bold text-slate-500 uppercase block mb-1">Progress State</span>
                    <select
                      value={filterStatus}
                      onChange={(e) => setFilterStatus(e.target.value)}
                      className="bg-[#09090b] text-xs text-slate-300 border border-slate-800 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-indigo-500 transition"
                    >
                      <option value="All">All Statuses</option>
                      <option value="Open">Open Issues</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Resolved">Resolved</option>
                    </select>
                  </div>

                  <div>
                    <span className="text-[9px] font-bold text-slate-500 uppercase block mb-1">Location Filtering</span>
                    <div className="flex items-center gap-2 bg-[#09090b] border border-slate-800 rounded-lg px-2.5 py-1.5 h-[34px] select-none transition">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id="nearby-filter-toggle"
                          checked={filterNearby}
                          onChange={(e) => handleNearbyToggle(e.target.checked)}
                          disabled={isLocating}
                          className="rounded border-slate-800 bg-slate-950 text-indigo-600 focus:ring-indigo-500/30 w-3.5 h-3.5 cursor-pointer disabled:opacity-50"
                        />
                        <label 
                          htmlFor="nearby-filter-toggle" 
                          className={`text-xs font-semibold cursor-pointer flex items-center gap-1.5 transition ${
                            filterNearby ? "text-indigo-400" : "text-slate-400 hover:text-slate-300"
                          }`}
                        >
                          {isLocating ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-400" />
                          ) : (
                            <Navigation className={`w-3.5 h-3.5 ${filterNearby ? "text-indigo-400 fill-indigo-400/10" : ""}`} />
                          )}
                          <span>Show nearby</span>
                        </label>
                      </div>

                      {filterNearby && userLocation && (
                        <div className="flex items-center gap-1 border-l border-slate-800 pl-2 ml-1 animate-in fade-in zoom-in-95 duration-150">
                          <select
                            value={nearbyRadius}
                            onChange={(e) => setNearbyRadius(Number(e.target.value))}
                            className="bg-transparent text-xs font-bold text-slate-350 focus:outline-none cursor-pointer pr-1 border-0"
                          >
                            <option value="1">Within 1 km</option>
                            <option value="5">Within 5 km</option>
                            <option value="15">Within 15 km</option>
                            <option value="50">Within 50 km</option>
                          </select>
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <span className="text-[9px] font-bold text-slate-500 uppercase block mb-1">Saved Items</span>
                    <div className="flex items-center gap-2 bg-[#09090b] border border-slate-800 rounded-lg px-2.5 py-1.5 h-[34px] select-none transition">
                      <input
                        type="checkbox"
                        id="tracked-filter-toggle"
                        checked={filterTrackedOnly}
                        onChange={(e) => {
                          if (!currentUserUid && e.target.checked) {
                            setAuthMode("signin");
                            setAuthError("");
                            setIsAuthModalOpen(true);
                            return;
                          }
                          setFilterTrackedOnly(e.target.checked);
                        }}
                        className="rounded border-slate-800 bg-slate-950 text-indigo-600 focus:ring-indigo-500/30 w-3.5 h-3.5 cursor-pointer"
                      />
                      <label 
                        htmlFor="tracked-filter-toggle" 
                        className={`text-xs font-semibold cursor-pointer flex items-center gap-1.5 transition ${
                          filterTrackedOnly ? "text-indigo-400" : "text-slate-400 hover:text-slate-300"
                        }`}
                      >
                        <Bookmark className={`w-3.5 h-3.5 ${filterTrackedOnly ? "text-indigo-400 fill-indigo-400/10" : ""}`} />
                        <span>Tracked only</span>
                      </label>
                    </div>
                  </div>
                </div>

                <div className="flex gap-2.5">
                  <button
                    onClick={() => {
                      if (!currentUserUid) {
                        setAuthMode("signin");
                        setAuthError("");
                        setIsAuthModalOpen(true);
                      } else {
                        setIsPinningMode(true);
                        setIsReportingFormOpen(true);
                      }
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs rounded-xl shadow-lg border border-indigo-500/20 shadow-indigo-950/40 transition"
                  >
                    <Plus className="w-4 h-4" />
                    Report New Issue
                  </button>
                </div>
              </div>

              {locationError && (
                <div className="bg-rose-500/10 border border-rose-500/20 text-rose-300 px-4 py-2.5 rounded-xl text-xs flex items-center gap-2 animate-in slide-in-from-top-2 duration-200">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span className="font-medium">{locationError}</span>
                  <button 
                    onClick={() => setLocationError(null)}
                    className="ml-auto text-rose-400 hover:text-rose-350 font-bold px-1 cursor-pointer transition"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Main Interactive Map Block */}
              <InteractiveMap
                issues={filteredIssues}
                selectedIssueId={selectedIssueId}
                onSelectIssue={(id) => {
                  setSelectedIssueId(id);
                  setIsReportingFormOpen(false);
                }}
                reportingLocation={reportingLocation}
                onSelectReportingLocation={handleSelectReportingLocation}
                isPinningMode={isPinningMode}
              />

              {/* Active list grid of reported issues */}
              <div className="text-left">
                {filterNearby && userLocation && (
                  (() => {
                    const criticalCount = filteredIssues.filter(issue => 
                      getHaversineDistance(
                        userLocation.lat,
                        userLocation.lng,
                        issue.location.lat,
                        issue.location.lng
                      ) <= 0.5
                    ).length;

                    if (criticalCount > 0) {
                      return (
                        <div className="mb-5 bg-rose-500/5 border border-rose-500/20 rounded-2xl p-4 flex items-center gap-3.5 shadow-[0_0_20px_rgba(239,68,68,0.03)] animate-in fade-in slide-in-from-top-3 duration-300">
                          <div className="relative flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400">
                            <Flame className="w-4.5 h-4.5 animate-pulse" />
                            <span className="absolute -top-0.5 -right-0.5 flex h-2 w-2">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
                            </span>
                          </div>
                          <div className="flex-1">
                            <h4 className="text-xs font-black text-rose-350 tracking-wide uppercase">Immediate Local Alert</h4>
                            <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed font-medium">
                              {criticalCount} {criticalCount === 1 ? "issue is" : "issues are"} within walking distance (<strong className="text-white">500m</strong>) of your coordinates. Exercise vigilance or assist by verifying!
                            </p>
                          </div>
                        </div>
                      );
                    }
                    return null;
                  })()
                )}

                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider">
                    Report Feed ({filteredIssues.length})
                  </h3>
                  <span className="text-[10px] text-slate-500 font-mono">Sorted by severity & priority</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredIssues.map(issue => {
                    const confirmCount = verifications.filter(v => v.issueId === issue.id && v.response === "Confirm").length;
                    
                    // Determine if the issue is within ultra-proximity (<= 500m / 0.5km)
                    const isUltraProximity = filterNearby && userLocation && getHaversineDistance(
                      userLocation.lat,
                      userLocation.lng,
                      issue.location.lat,
                      issue.location.lng
                    ) <= 0.5;

                    return (
                      <div
                        key={issue.id}
                        onClick={() => setSelectedIssueId(issue.id)}
                        className={`p-4 rounded-xl border cursor-pointer transition flex flex-col justify-between h-44 ${
                          selectedIssueId === issue.id 
                            ? "bg-[#121216] border-indigo-500 shadow-lg shadow-indigo-950/40" 
                            : isUltraProximity
                              ? "bg-[#0f0a0c] border-rose-950 hover:border-rose-800 shadow-[0_0_15px_rgba(239,68,68,0.04)]"
                              : "bg-[#0c0c0e] border-slate-800 hover:border-slate-700/60"
                        }`}
                      >
                        <div>
                          <div className="flex justify-between items-start mb-2.5">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] font-bold text-indigo-400 tracking-wider font-mono">
                                P:{issue.priorityScore} Index
                              </span>
                              {filterNearby && userLocation && (
                                (() => {
                                  const distKm = getHaversineDistance(
                                    userLocation.lat,
                                    userLocation.lng,
                                    issue.location.lat,
                                    issue.location.lng
                                  );
                                  return (
                                    <span className={`text-[9px] font-mono font-extrabold px-1.5 py-0.5 rounded flex items-center gap-0.5 animate-in fade-in zoom-in-95 duration-150 ${
                                      distKm <= 0.5
                                        ? "text-rose-400 bg-rose-500/10 border border-rose-500/20"
                                        : "text-amber-450 bg-amber-500/10 border border-amber-500/10"
                                    }`}>
                                      <span className="relative flex h-1.5 w-1.5 mr-0.5">
                                        {distKm <= 0.5 && (
                                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                                        )}
                                        <span className={`relative inline-flex rounded-full h-1.5 w-1.5 ${distKm <= 0.5 ? "bg-rose-500" : "bg-amber-500"}`}></span>
                                      </span>
                                      {distKm.toFixed(2)} km
                                    </span>
                                  );
                                })()
                              )}
                            </div>
                            <span className={`text-[9px] font-semibold px-2 py-0.5 rounded ${
                              issue.status === "Resolved" ? "bg-emerald-500/10 text-emerald-400" :
                              issue.status === "In Progress" ? "bg-amber-500/10 text-amber-400" :
                              isUltraProximity ? "bg-rose-500/10 text-rose-400" : "bg-indigo-500/10 text-indigo-400"
                            }`}>
                              {issue.status}
                            </span>
                          </div>
                          <h4 className="text-sm font-bold text-white mb-1.5 truncate flex items-center gap-1.5">
                            {isUltraProximity && <Flame className="w-3.5 h-3.5 text-rose-500 shrink-0" />}
                            <span>{issue.category}</span>
                          </h4>
                          <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">{issue.description}</p>
                        </div>
                        <div className="border-t border-slate-800/60 pt-2.5 mt-2 flex items-center justify-between text-[10px] text-slate-500">
                          <span className="truncate max-w-[180px]">{issue.location.address}</span>
                          <span className="font-medium text-slate-400">{issue.reporterName}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* RIGHT SIDEBAR: Dynamic Report Form or Selected Details Drawer (4 Columns) */}
            <div className="lg:col-span-4 h-[750px] lg:sticky lg:top-24">
              {isReportingFormOpen ? (
                <ReportIssueForm
                  onReportCreated={handleCreateIssue}
                  reportingLocation={reportingLocation}
                  onStartPinning={() => {
                    setIsPinningMode(true);
                    setSelectedIssueId(null);
                  }}
                  isSubmitting={false}
                  existingIssues={issues}
                />
              ) : selectedIssue ? (
                <IssueDetailDrawer
                  issue={selectedIssue}
                  onClose={() => setSelectedIssueId(null)}
                  onVerify={handleVerifyIssue}
                  onUpdateStatus={handleUpdateStatus}
                  verifications={verifications}
                  currentUserUid={currentUserUid}
                  currentUserProfile={currentUserProfile}
                  onToggleTrack={handleToggleTrack}
                />
              ) : (
                /* Empty Sidebar Placeholder Card with instructions */
                <div className="bg-[#0c0c0e]/50 border border-slate-800 rounded-2xl p-8 text-center h-full flex flex-col items-center justify-center">
                  <div className="p-4 bg-[#09090b] rounded-2xl border border-slate-800 mb-4 text-indigo-400">
                    <Compass className="w-8 h-8 animate-spin-slow" />
                  </div>
                  <h3 className="text-base font-bold text-white mb-2">No Active Selection</h3>
                  <p className="text-xs text-slate-400 leading-relaxed max-w-xs">
                    Click on any reported issue pins on the interactive map to view live progress, verification logs, and vote, or click "Report New Issue" to file a new report.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Champions Tab */}
        {activeTab === "leaderboard" && (
          <div className="max-w-xl mx-auto">
            <Leaderboard
              entries={leaderboard}
              currentUserProfile={currentUserProfile}
            />
          </div>
        )}

        {/* Impact Analytics Tab */}
        {activeTab === "analytics" && (
          <div className="max-w-4xl mx-auto space-y-8 text-left">
            {/* Main Stats Bento Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-[#0c0c0e] border border-slate-800 p-5 rounded-2xl shadow-xl">
                <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider mb-1">Total Reported</p>
                <p className="text-3xl font-extrabold text-white">{analyticsMetrics.total}</p>
                <p className="text-[10px] text-indigo-400 mt-1 font-medium">Citizen complaints</p>
              </div>
              <div className="bg-[#0c0c0e] border border-slate-800 p-5 rounded-2xl shadow-xl">
                <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider mb-1">Fully Resolved</p>
                <p className="text-3xl font-extrabold text-emerald-400">{analyticsMetrics.resolved}</p>
                <p className="text-[10px] text-emerald-500 mt-1 font-medium">Issues successfully cleared</p>
              </div>
              <div className="bg-[#0c0c0e] border border-slate-800 p-5 rounded-2xl shadow-xl">
                <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider mb-1">High Severity</p>
                <p className="text-3xl font-extrabold text-rose-400">{analyticsMetrics.highSeverity}</p>
                <p className="text-[10px] text-rose-500/80 mt-1 font-medium">Requiring immediate dispatch</p>
              </div>
              <div className="bg-[#0c0c0e] border border-slate-800 p-5 rounded-2xl shadow-xl">
                <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider mb-1">Avg Priority Score</p>
                <p className="text-3xl font-extrabold text-amber-400">{analyticsMetrics.averagePriority}</p>
                <p className="text-[10px] text-amber-500 mt-1 font-medium">Weighted priority rank</p>
              </div>
            </div>

            {/* Performance Overview Banner */}
            <div className="bg-[#0c0c0e] border border-slate-800 rounded-2xl p-6">
              <h3 className="text-lg font-bold text-white mb-2 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-indigo-400" />
                AI Priority Score & Dispatch Logic
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed mb-4">
                Community Hero leverages advanced Gemini models to cross-reference multiple parameters—such as area hazard risks (near schools or highways), community verification consensus, and severity weight. This calculation outputs a real-time Weighted Priority Score (1-100) ensuring that municipal crews address high-impact issues first, cutting civic response times by up to 40%.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="bg-[#09090b]/60 p-4 border border-slate-800 rounded-xl">
                  <h4 className="font-bold text-white mb-1">1. Intelligent Classification</h4>
                  <p className="text-slate-400 text-[11px] leading-relaxed">
                    Uploaded photos are automatically scanned by Gemini Vision to detect category types and extract initial structural damage descriptions.
                  </p>
                </div>
                <div className="bg-[#09090b]/60 p-4 border border-slate-800 rounded-xl">
                  <h4 className="font-bold text-white mb-1">2. Community Verification</h4>
                  <p className="text-slate-400 text-[11px] leading-relaxed">
                    Nearby citizen volunteers provide validation. This crowdsourced consensus upvotes priority weights and reduces fraudulent reports.
                  </p>
                </div>
                <div className="bg-[#09090b]/60 p-4 border border-slate-800 rounded-xl">
                  <h4 className="font-bold text-white mb-1">3. Department Dispatch</h4>
                  <p className="text-slate-400 text-[11px] leading-relaxed">
                    Municipal crews are automatically assigned with custom routing suggestions, keeping citizens continuously informed of status changes.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Floating AI Civic Assistant Trigger Button */}
      <button
        onClick={() => setIsAssistantOpen(true)}
        className="fixed bottom-6 right-6 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-indigo-600 text-white shadow-2xl shadow-indigo-500/20 hover:scale-105 hover:bg-indigo-500 border border-indigo-500/30 active:scale-95 transition cursor-pointer"
        title="Open Civic AI Assistant"
      >
        <MessageSquare className="w-6 h-6 animate-pulse" />
      </button>

      {/* Embedded Floating AI Chatbot component */}
      <CivicAssistant
        issues={issues}
        isOpen={isAssistantOpen}
        onClose={() => setIsAssistantOpen(false)}
      />

      {/* Authentic, Gorgeous Auth Modal (Google & Email/Password Fallback for Iframe Safety) */}
      {isAuthModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="relative bg-[#0c0c0e] border border-slate-800 rounded-3xl w-full max-w-md p-6 md:p-8 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            {/* Close Button */}
            <button
              onClick={() => setIsAuthModalOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white bg-[#09090b] hover:bg-[#121216] border border-slate-850 rounded-full p-1.5 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Header */}
            <div className="text-center mb-6">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-tr from-indigo-500 to-purple-600 text-white font-extrabold shadow-lg shadow-indigo-500/10 mb-3">
                <Shield className="w-6 h-6 text-white" />
              </div>
              <h2 className="text-xl font-extrabold text-white tracking-tight">
                {authMode === "signin" ? "Welcome Back, Citizen" : "Create Citizen Account"}
              </h2>
              <p className="text-[10px] text-indigo-400 font-semibold tracking-wider uppercase mt-1">
                Community Hero Civic Portal
              </p>
            </div>

            {/* Error alerts */}
            {authError && (
              <div className="mb-4 p-3 bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs rounded-xl flex items-start gap-2 text-left">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="leading-normal">{authError}</span>
              </div>
            )}

            {/* Google Sign-In button */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              className="w-full flex items-center justify-center gap-2.5 bg-[#09090b] hover:bg-[#121216] text-slate-200 font-bold text-xs py-3 px-4 rounded-xl transition border border-slate-800 hover:border-indigo-500/20 active:scale-98 cursor-pointer mb-5 shadow-inner"
            >
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="currentColor">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#EA4335"/>
              </svg>
              Sign In with Google
            </button>

            {/* Separator */}
            <div className="relative flex items-center justify-center mb-5">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-800/80"></div>
              </div>
              <span className="relative bg-[#0c0c0e] px-3.5 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                Or Use Email
              </span>
            </div>

            {/* Form */}
            <form onSubmit={authMode === "signin" ? handleEmailSignIn : handleEmailSignUp} className="space-y-4 text-left">
              {authMode === "signup" && (
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1.5">Your Name</label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      type="text"
                      required
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      placeholder="e.g. Daksh Gupta"
                      className="w-full bg-[#09090b] text-xs text-slate-300 border border-slate-800 rounded-xl pl-10 pr-4 py-3 focus:outline-none focus:border-indigo-500 transition"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1.5">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    type="email"
                    required
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full bg-[#09090b] text-xs text-slate-300 border border-slate-800 rounded-xl pl-10 pr-4 py-3 focus:outline-none focus:border-indigo-500 transition"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    type="password"
                    required
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder="Min. 6 characters"
                    className="w-full bg-[#09090b] text-xs text-slate-300 border border-slate-800 rounded-xl pl-10 pr-4 py-3 focus:outline-none focus:border-indigo-500 transition"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={authFormLoading}
                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs py-3 rounded-xl transition shadow-lg shadow-indigo-500/15 cursor-pointer flex items-center justify-center"
              >
                {authFormLoading ? (
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                ) : authMode === "signin" ? (
                  "Sign In to Portal"
                ) : (
                  "Register Account"
                )}
              </button>
            </form>

            {/* Toggle Mode */}
            <div className="text-center mt-5">
              <button
                type="button"
                onClick={() => {
                  setAuthMode(authMode === "signin" ? "signup" : "signin");
                  setAuthError("");
                }}
                className="text-xs text-slate-400 hover:text-indigo-400 font-medium transition cursor-pointer"
              >
                {authMode === "signin" ? (
                  <>Don't have an account? <span className="text-indigo-400 font-bold hover:underline">Register instead</span></>
                ) : (
                  <>Already have an account? <span className="text-indigo-400 font-bold hover:underline">Sign in instead</span></>
                )}
              </button>
            </div>

            {/* Google Popup helper note */}
            <div className="text-[9px] text-slate-500 text-center mt-4 border-t border-slate-900 pt-3 leading-relaxed">
              * Note: Google popup sign-in may be blocked inside sandboxed iFrame viewers. If blocked, please use <strong>Email & Password</strong>, or click "Open in a new tab" at the top right of the screen.
            </div>
          </div>
        </div>
      )}

      {/* Celebratory Animation Modal */}
      {celebrationData && (
        <Celebration
          isOpen={celebrationData.isOpen}
          onClose={() => setCelebrationData(null)}
          type={celebrationData.type}
          title={celebrationData.title}
          subtitle={celebrationData.subtitle}
          description={celebrationData.description}
        />
      )}
    </div>
  );
}
