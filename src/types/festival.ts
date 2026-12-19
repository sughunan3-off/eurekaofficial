export type ProgramCategory = string;
export type ItemType = 'Individual' | 'Group';
export type CandidateSection = string;
export type ResultPosition = 0 | 1 | 2 | 3;
export type ResultGrade = 'A' | 'B' | 'None';
export type UpdatePriority = 'Urgent' | 'Schedule' | 'Info';
export type DownloadCategory = 'Schedule' | 'Rulebook' | 'Brochure' | 'Forms';
export type GalleryCategory = string;
export type GalleryStatus = 'approved' | 'pending' | 'rejected';
export type UserRole = 'admin' | 'team_leader' | 'viewer';

export type PageView =
  | 'home'
  | 'schedules'
  | 'dashboard'
  | 'results'
  | 'gallery'
  | 'admin'
  | 'team-leader';

export type ScheduleItemType = 'Individual' | 'Group' | 'Ceremony' | 'General';

export interface ScheduleEntry {
  id: string;
  isPublic: boolean;
  code?: string;
  programName: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm (24h)
  endTime: string; // HH:mm or empty
  stage: string;
  category: ProgramCategory;
  itemType: ScheduleItemType;
  notes: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface FestSettings {
  id: string;
  isPublic: boolean;
  festName: string;
  logoUrl?: string;
  tagline: string;
  festivalTheme?: string;
  dates: string;
  eventStartIso: string;
  venue: string;
  maxIndividualItems: number;
  maxGroupItems: number;
  individualPos1: number;
  individualPos2: number;
  individualPos3: number;
  individualGradeA: number;
  individualGradeB: number;
  groupPos1: number;
  groupPos2: number;
  groupPos3: number;
  groupGradeA: number;
  groupGradeB: number;
  categories: string[];
  sections: string[];
  hidePublicDashboard?: boolean;
  hidePublicResults?: boolean;
  certFestName?: string;
  certMotto?: string;
  certLogoUrl?: string;
  certTitle?: string;
  certOrganizer?: string;
  certVenue?: string;
  certDates?: string;
  certSealText?: string;
  certSignatureLabel?: string;
  siteTitle?: string;
  siteIconUrl?: string;
  homeDisciplinesLabel?: string;
  homeDisciplinesValue?: string;
  homeDisciplinesDetail?: string;
  updatedAt?: string;
}

export interface Team {
  id: string;
  isPublic: boolean;
  name: string;
  code: string;
  motto: string;
  accentColor: string;
  leaderName: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Candidate {
  id: string;
  isPublic: boolean;
  name: string;
  chestNumber: string;
  teamId: string;
  section: CandidateSection;
  createdAt?: string;
  updatedAt?: string;
}

export interface Program {
  id: string;
  isPublic: boolean;
  name: string;
  category: ProgramCategory;
  section?: CandidateSection;
  itemType: ItemType;
  stage: string;
  scheduleTime: string;
  maxParticipantsPerTeam: number;
  groupSize: number;
  registrationOpen: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Registration {
  id: string;
  programId: string;
  teamId: string;
  itemType: ItemType;
  candidateIds: string[];
  candidateNames: string[];
  chestNumbers: string[];
  createdByUid: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ResultEntry {
  registrationId: string;
  teamId: string;
  teamName: string;
  candidateIds: string[];
  candidateNames: string[];
  chestNumbers: string[];
  position: ResultPosition;
  grade: ResultGrade;
  positionPoints: number;
  gradePoints: number;
  totalPoints: number;
}

export interface ProgramResult {
  id: string;
  isPublic: boolean;
  programId: string;
  programName: string;
  category: ProgramCategory;
  itemType: ItemType;
  entries: ResultEntry[];
  publishedByUid: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface FestivalUpdate {
  id: string;
  isPublic: boolean;
  title: string;
  content: string;
  priority: UpdatePriority;
  authorName: string;
  createdByUid: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DownloadItem {
  id: string;
  isPublic: boolean;
  title: string;
  category: DownloadCategory;
  description: string;
  fileName: string;
  fileSize: string;
  fileUrl: string;
  uploadedByUid: string;
  createdAt?: string;
}

export interface GalleryPhoto {
  id: string;
  title: string;
  caption: string;
  imageUrl: string;
  eventCategory: GalleryCategory;
  teamId: string;
  teamName: string;
  uploaderName: string;
  uploaderUid: string;
  status: GalleryStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface ManagedUserAccount {
  id: string;
  email: string;
  displayName: string;
  role: 'admin' | 'team_leader';
  teamId: string;
  teamName: string;
  demoPassword?: string;
  createdByUid: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuthSession {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  teamId: string;
  teamName: string;
  mode: 'firebase' | 'demo';
}

export interface TeamStanding {
  team: Team;
  rank: number;
  totalPoints: number;
  individualPoints: number;
  groupPoints: number;
  goldCount: number;
  silverCount: number;
  bronzeCount: number;
  gradeACount: number;
  gradeBCount: number;
  candidateCount: number;
  progressPercent: number;
}

export interface IndividualStanding {
  candidate: Candidate;
  teamName: string;
  teamCode: string;
  teamAccent: string;
  rank: number;
  totalIndividualPoints: number;
  sciencePoints: number;
  artsPoints: number;
  eventCount: number;
  scienceEventCount: number;
  artsEventCount: number;
  firstPlaces: number;
  secondPlaces: number;
  thirdPlaces: number;
  gradeACount: number;
  gradeBCount: number;
  isTied: boolean;
}
