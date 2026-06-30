export interface UserProfile {
  id: string;
  name: string;
  email: string;
  points: number;
  badges: string[];
  trackedIssueIds?: string[];
}

export interface IssueLocation {
  lat: number;
  lng: number;
  address: string;
  areaType?: string; // e.g., highway, school zone, residential
}

export type IssueStatus =
  | "Reported"
  | "Verified"
  | "Assigned"
  | "In Progress"
  | "Resolved"
  | "Community Confirmed";

export interface CommunityIssue {
  id: string;
  category: string;
  severity: "Low" | "Medium" | "High";
  description: string;
  location: IssueLocation;
  images: string[]; // base64 or URLs
  status: IssueStatus;
  priorityScore: number;
  createdAt: string;
  verifiedAt?: string;
  assignedAt?: string;
  inProgressAt?: string;
  resolvedAt?: string;
  reporterId: string;
  reporterName: string;
  department: string;
  publicRisk?: number; // 1 to 5
  areaType?: string; // area type for priority calculation
}

export interface IssueVerification {
  id: string;
  issueId: string;
  userId: string;
  userName: string;
  response: "Confirm" | "Reject";
  createdAt: string;
}

export interface LeaderboardEntry {
  userId: string;
  userName: string;
  points: number;
  rank: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "model";
  content: string;
  timestamp: string;
}
