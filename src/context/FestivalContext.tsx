import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAILS,
  db,
  googleProvider,
  handleFirestoreError,
  normalizeEmailId,
  OperationType,
  sanitizeId,
  storage,
} from '../lib/firebase';
import {
  DEFAULT_SETTINGS,
  EUREKA_PROGRAMS,
  SEED_ACCOUNTS,
  SEED_CANDIDATES,
  SEED_DOWNLOADS,
  SEED_GALLERY,
  SEED_PROGRAMS,
  SEED_REGISTRATIONS,
  SEED_RESULTS,
  SEED_SCHEDULES,
  SEED_TEAMS,
  SEED_UPDATES,
} from '../data/seedData';
import { calculateEntryPoints, validateRegistrationAttempt } from '../lib/scoring';
import type {
  AuthSession,
  Candidate,
  CandidateSection,
  DownloadCategory,
  DownloadItem,
  FestSettings,
  FestivalUpdate,
  GalleryCategory,
  GalleryPhoto,
  GalleryStatus,
  ItemType,
  ManagedUserAccount,
  Program,
  ProgramCategory,
  ProgramResult,
  Registration,
  ResultEntry,
  ScheduleEntry,
  ScheduleItemType,
  Team,
  UpdatePriority,
} from '../types/festival';

function timestampToIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

const DEMO_STORAGE_KEY = 'kalakkam_fest_2026_demo_v1';
const DEMO_SESSION_KEY = 'kalakkam_fest_2026_demo_session_v1';

interface LocalStoreSnapshot {
  hasLocalEdits?: boolean;
  eurekaProgramsSeeded?: boolean;
  settings: FestSettings;
  teams: Team[];
  candidates: Candidate[];
  programs: Program[];
  registrations: Registration[];
  results: ProgramResult[];
  updates: FestivalUpdate[];
  downloads: DownloadItem[];
  gallery: GalleryPhoto[];
  accounts: ManagedUserAccount[];
  schedules: ScheduleEntry[];
}

function loadDemoStore(): LocalStoreSnapshot {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalStoreSnapshot>;
      if (parsed.teams && parsed.programs && parsed.settings) {
        const needsEurekaMigration = !parsed.eurekaProgramsSeeded;
        let nextPrograms = parsed.programs;
        let nextCategories =
          Array.isArray(parsed.settings.categories) && parsed.settings.categories.length > 0
            ? parsed.settings.categories
            : DEFAULT_SETTINGS.categories;
        let nextSections =
          Array.isArray(parsed.settings.sections) && parsed.settings.sections.length > 0
            ? parsed.settings.sections
            : DEFAULT_SETTINGS.sections;

        if (needsEurekaMigration) {
          const existingKeys = new Set(
            nextPrograms.map((p) => `${(p.section || 'General').toLowerCase()}::${p.name.trim().toLowerCase()}`)
          );
          const oldStarterIds = new Set([
            'prog-optics-demo',
            'prog-quantum-quiz',
            'prog-classical-solo',
            'prog-elocution',
            'prog-watercolor',
            'prog-junior-recitation',
            'prog-junior-science-model',
            'prog-robotics-team',
            'prog-chamber-ensemble',
            'prog-parliamentary-debate',
          ]);
          const onlyOldStarters = nextPrograms.every((p) => oldStarterIds.has(p.id));
          if (onlyOldStarters) {
            nextPrograms = [...EUREKA_PROGRAMS];
          } else {
            const missing = EUREKA_PROGRAMS.filter(
              (ep) => !existingKeys.has(`${(ep.section || 'General').toLowerCase()}::${ep.name.trim().toLowerCase()}`)
            );
            nextPrograms = [...nextPrograms, ...missing];
          }
          for (const cat of ['A', 'B', 'C', 'D']) {
            if (!nextCategories.includes(cat)) nextCategories = [...nextCategories, cat];
          }
          for (const sec of ['Junior', 'Senior', 'General']) {
            if (!nextSections.includes(sec)) nextSections = [...nextSections, sec];
          }
        }

        return {
          hasLocalEdits: Boolean(parsed.hasLocalEdits) || needsEurekaMigration,
          eurekaProgramsSeeded: true,
          settings: {
            ...DEFAULT_SETTINGS,
            ...parsed.settings,
            categories: nextCategories,
            sections: nextSections,
          },
          teams: parsed.teams,
          candidates: parsed.candidates || SEED_CANDIDATES,
          programs: nextPrograms,
          registrations: parsed.registrations || SEED_REGISTRATIONS,
          results: parsed.results || SEED_RESULTS,
          updates: parsed.updates || SEED_UPDATES,
          downloads: parsed.downloads || SEED_DOWNLOADS,
          gallery: parsed.gallery || SEED_GALLERY,
          accounts: parsed.accounts || SEED_ACCOUNTS,
          schedules: Array.isArray(parsed.schedules) ? parsed.schedules : SEED_SCHEDULES,
        };
      }
    }
  } catch {
    // Fallback to initial seed
  }
  return {
    hasLocalEdits: false,
    eurekaProgramsSeeded: true,
    settings: DEFAULT_SETTINGS,
    teams: SEED_TEAMS,
    candidates: SEED_CANDIDATES,
    programs: SEED_PROGRAMS,
    registrations: SEED_REGISTRATIONS,
    results: SEED_RESULTS,
    updates: SEED_UPDATES,
    downloads: SEED_DOWNLOADS,
    gallery: SEED_GALLERY,
    accounts: SEED_ACCOUNTS,
    schedules: SEED_SCHEDULES,
  };
}

function fileToCompactDataUrl(file: File, maxDim = 96): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(16, Math.round(img.width * scale));
        const h = Math.max(16, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(typeof reader.result === 'string' ? reader.result : '');
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const webp = canvas.toDataURL('image/webp', 0.78);
        if (webp.length <= 2000) {
          resolve(webp);
          return;
        }
        // Further compact for favicon/logo storage limit
        const smallCanvas = document.createElement('canvas');
        const sw = Math.max(16, Math.round(w * 0.6));
        const sh = Math.max(16, Math.round(h * 0.6));
        smallCanvas.width = sw;
        smallCanvas.height = sh;
        const sctx = smallCanvas.getContext('2d');
        if (sctx) {
          sctx.drawImage(img, 0, 0, sw, sh);
          resolve(smallCanvas.toDataURL('image/webp', 0.65));
        } else {
          resolve(webp);
        }
      };
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.readAsDataURL(file);
  });
}

interface FestivalContextValue {
  authReady: boolean;
  settingsLoaded: boolean;
  session: AuthSession | null;
  cloudSynced: boolean;
  hasLocalEdits: boolean;
  isSeeding: boolean;
  settings: FestSettings;
  teams: Team[];
  candidates: Candidate[];
  programs: Program[];
  registrations: Registration[];
  results: ProgramResult[];
  adminResults: ProgramResult[];
  updates: FestivalUpdate[];
  downloads: DownloadItem[];
  gallery: GalleryPhoto[];
  accounts: ManagedUserAccount[];
  schedules: ScheduleEntry[];

  // Auth actions
  loginWithGoogle: () => Promise<AuthSession>;
  loginWithCredentials: (identifier: string, password: string) => Promise<AuthSession>;
  logout: () => Promise<void>;
  seedCloudDatabase: () => Promise<void>;
  uploadMediaFile: (file: File, folder: 'gallery' | 'downloads' | 'branding') => Promise<string>;

  // Admin: Settings, Categories & Sections
  saveSettings: (next: Omit<FestSettings, 'id' | 'isPublic' | 'updatedAt'>) => Promise<void>;
  addCategory: (name: string) => Promise<void>;
  renameCategory: (oldName: string, newName: string) => Promise<void>;
  deleteCategory: (name: string, fallbackCategory: string) => Promise<void>;
  addSection: (name: string) => Promise<void>;
  renameSection: (oldName: string, newName: string) => Promise<void>;
  deleteSection: (name: string, fallbackSection: string) => Promise<void>;

  // Admin: Teams & Candidates
  createTeam: (input: { name: string; code: string; motto: string; accentColor: string; leaderName: string }) => Promise<void>;
  updateTeam: (id: string, input: { name: string; code: string; motto: string; accentColor: string; leaderName: string }) => Promise<void>;
  updateLeaderProfile: (teamId: string, input: { leaderName: string; motto: string }) => Promise<void>;
  deleteTeam: (id: string) => Promise<void>;
  createCandidate: (input: { name: string; chestNumber: string; teamId: string; section: CandidateSection }) => Promise<void>;
  updateCandidate: (id: string, input: { name: string; chestNumber: string; teamId: string; section: CandidateSection }) => Promise<void>;
  deleteCandidate: (id: string) => Promise<void>;
  bulkImportCandidates: (teamId: string, rows: { name: string; section: CandidateSection }[]) => Promise<number>;

  // Admin: Users / Team Leader accounts
  upsertManagedAccount: (input: {
    id?: string;
    email: string;
    displayName: string;
    role: 'admin' | 'team_leader';
    teamId: string;
    demoPassword?: string;
  }) => Promise<void>;
  deleteManagedAccount: (id: string) => Promise<void>;

  // Admin: Programs
  createProgram: (input: {
    name: string;
    category: ProgramCategory;
    section?: CandidateSection;
    itemType: ItemType;
    stage: string;
    scheduleTime: string;
    maxParticipantsPerTeam: number;
    groupSize: number;
    registrationOpen: boolean;
  }) => Promise<void>;
  updateProgram: (
    id: string,
    input: {
      name: string;
      category: ProgramCategory;
      section?: CandidateSection;
      itemType: ItemType;
      stage: string;
      scheduleTime: string;
      maxParticipantsPerTeam: number;
      groupSize: number;
      registrationOpen: boolean;
    }
  ) => Promise<void>;
  deleteProgram: (id: string) => Promise<void>;
  importEurekaPrograms: (replaceExisting?: boolean) => Promise<number>;

  // Registrations (Admin + Team Leader)
  createRegistration: (input: { programId: string; teamId: string; candidateIds: string[]; adminOverride?: boolean }) => Promise<{ ok: true } | { ok: false; reason: string }>;
  updateRegistration: (id: string, candidateIds: string[], options?: { adminOverride?: boolean }) => Promise<{ ok: true } | { ok: false; reason: string }>;
  deleteRegistration: (id: string) => Promise<void>;

  // Admin: Results Engine
  publishProgramResult: (program: Program, entries: ResultEntry[]) => Promise<void>;
  setProgramResultPublic: (resultId: string, isPublic: boolean) => Promise<void>;
  setMultipleProgramResultsPublic: (resultIds: string[], isPublic: boolean) => Promise<void>;
  deleteProgramResult: (resultId: string) => Promise<void>;

  // Admin: Updates, Downloads, Gallery
  createUpdate: (input: { title: string; content: string; priority: UpdatePriority; authorName: string }) => Promise<void>;
  editUpdate: (id: string, input: { title: string; content: string; priority: UpdatePriority; authorName: string }) => Promise<void>;
  deleteUpdate: (id: string) => Promise<void>;

  createDownload: (input: {
    title: string;
    category: DownloadCategory;
    description: string;
    fileName: string;
    fileSize: string;
    fileUrl: string;
  }) => Promise<void>;
  deleteDownload: (id: string) => Promise<void>;

  createGalleryPhoto: (input: {
    title: string;
    caption: string;
    imageUrl: string;
    eventCategory: GalleryCategory;
    teamId: string;
    teamName: string;
  }) => Promise<void>;
  moderateGalleryPhoto: (id: string, status: GalleryStatus) => Promise<void>;
  deleteGalleryPhoto: (id: string) => Promise<void>;

  // Admin: Chronological Festival Schedule
  createScheduleEntry: (input: {
    code?: string;
    programName: string;
    date: string;
    startTime: string;
    endTime: string;
    stage: string;
    category: string;
    itemType: ScheduleItemType;
    notes: string;
  }) => Promise<void>;
  updateScheduleEntry: (
    id: string,
    input: {
      code?: string;
      programName: string;
      date: string;
      startTime: string;
      endTime: string;
      stage: string;
      category: string;
      itemType: ScheduleItemType;
      notes: string;
    }
  ) => Promise<void>;
  deleteScheduleEntry: (id: string) => Promise<void>;
  bulkAddScheduleEntries: (
    entries: {
      code?: string;
      programName: string;
      date: string;
      startTime: string;
      endTime: string;
      stage: string;
      category: string;
      itemType: ScheduleItemType;
      notes: string;
    }[]
  ) => Promise<number>;
  clearAllScheduleEntries: () => Promise<void>;
}

const FestivalContext = createContext<FestivalContextValue | null>(null);

export function FestivalProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isSeeding, setIsSeeding] = useState(false);

  // Local / Demo fallback state
  const [demoStore, setDemoStore] = useState<LocalStoreSnapshot>(() => loadDemoStore());

  // Live Cloud Firestore state
  const [cloudSettings, setCloudSettings] = useState<FestSettings | null>(null);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [cloudTeams, setCloudTeams] = useState<Team[] | null>(null);
  const [cloudCandidates, setCloudCandidates] = useState<Candidate[] | null>(null);
  const [cloudPrograms, setCloudPrograms] = useState<Program[] | null>(null);
  const [cloudRegistrations, setCloudRegistrations] = useState<Registration[] | null>(null);
  const [cloudResults, setCloudResults] = useState<ProgramResult[] | null>(null);
  const [cloudAllResults, setCloudAllResults] = useState<ProgramResult[] | null>(null);
  const [cloudUpdates, setCloudUpdates] = useState<FestivalUpdate[] | null>(null);
  const [cloudDownloads, setCloudDownloads] = useState<DownloadItem[] | null>(null);
  const [cloudApprovedGallery, setCloudApprovedGallery] = useState<GalleryPhoto[] | null>(null);
  const [cloudAllGallery, setCloudAllGallery] = useState<GalleryPhoto[] | null>(null);
  const [cloudOwnGallery, setCloudOwnGallery] = useState<GalleryPhoto[] | null>(null);
  const [cloudAccounts, setCloudAccounts] = useState<ManagedUserAccount[] | null>(null);
  const [cloudSchedules, setCloudSchedules] = useState<ScheduleEntry[] | null>(null);

  // Persist local store cache
  useEffect(() => {
    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(demoStore));
    } catch {
      // Ignore storage quota issues
    }
  }, [demoStore]);

  // Clear any legacy local demo session on startup so auth is strictly Firebase-backed
  useEffect(() => {
    try {
      sessionStorage.removeItem(DEMO_SESSION_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Determine whether live Firestore contains institutional data
  const cloudHasTeams = (cloudTeams?.length || 0) > 0;
  const cloudHasPrograms = (cloudPrograms?.length || 0) > 0;
  const cloudHasData = cloudHasTeams || cloudHasPrograms || Boolean(cloudSettings);
  const isCloudWriteMode = session?.mode === 'firebase' && Boolean(firebaseUser);
  const hasLocalEdits = Boolean(demoStore.hasLocalEdits);

  // Keep demoStore hydrated with live Cloud data until the user makes a local edit,
  // so local edits apply cleanly on top of real Cloud data instead of reverting to starter seed data.
  useEffect(() => {
    if (!cloudHasData || hasLocalEdits) return;
    setDemoStore((prev) => {
      if (prev.hasLocalEdits) return prev;
      return {
        ...prev,
        settings: cloudSettings ? { ...DEFAULT_SETTINGS, ...cloudSettings } : prev.settings,
        teams: cloudTeams && cloudTeams.length > 0 ? cloudTeams : prev.teams,
        candidates: cloudCandidates && cloudCandidates.length > 0 ? cloudCandidates : prev.candidates,
        programs: cloudPrograms && cloudPrograms.length > 0 ? cloudPrograms : prev.programs,
        results: cloudResults && cloudResults.length > 0 ? cloudResults : prev.results,
        updates: cloudUpdates && cloudUpdates.length > 0 ? cloudUpdates : prev.updates,
        downloads: cloudDownloads && cloudDownloads.length > 0 ? cloudDownloads : prev.downloads,
        schedules: cloudSchedules && cloudSchedules.length > 0 ? cloudSchedules : prev.schedules,
        gallery: cloudApprovedGallery && cloudApprovedGallery.length > 0 ? cloudApprovedGallery : prev.gallery,
      };
    });
  }, [
    cloudHasData,
    hasLocalEdits,
    cloudSettings,
    cloudTeams,
    cloudCandidates,
    cloudPrograms,
    cloudResults,
    cloudUpdates,
    cloudDownloads,
    cloudSchedules,
    cloudApprovedGallery,
  ]);

  // Helper that marks demoStore as locally edited so UI reads reflect local saves immediately
  const updateLocalStore = useCallback((updater: (prev: LocalStoreSnapshot) => LocalStoreSnapshot) => {
    setDemoStore((prev) => ({
      ...updater(prev),
      hasLocalEdits: true,
    }));
  }, []);

  // Only read from Cloud when authenticated to Cloud OR when there are no unsynced local edits overriding Cloud
  const useCloudRead = cloudHasData && (isCloudWriteMode || !hasLocalEdits);

  const rawSettings = useCloudRead && cloudSettings ? cloudSettings : demoStore.settings;
  const settings: FestSettings = useMemo(
    () => ({
      ...DEFAULT_SETTINGS,
      ...rawSettings,
      categories:
        Array.isArray(rawSettings.categories) && rawSettings.categories.length > 0
          ? rawSettings.categories
          : DEFAULT_SETTINGS.categories,
      sections:
        Array.isArray(rawSettings.sections) && rawSettings.sections.length > 0
          ? rawSettings.sections
          : DEFAULT_SETTINGS.sections,
    }),
    [rawSettings]
  );
  const teams = useCloudRead && cloudTeams && (cloudTeams.length > 0 || isCloudWriteMode) ? cloudTeams : demoStore.teams;
  const candidates =
    useCloudRead && cloudCandidates && (cloudCandidates.length > 0 || cloudHasTeams)
      ? cloudCandidates
      : demoStore.candidates;
  const programs =
    useCloudRead && cloudPrograms && (cloudPrograms.length > 0 || cloudHasTeams)
      ? cloudPrograms
      : demoStore.programs;
  const adminResults = useMemo(() => {
    if (isCloudWriteMode && session?.role === 'admin' && cloudAllResults !== null) {
      return cloudAllResults;
    }
    if (useCloudRead && cloudResults && (cloudResults.length > 0 || cloudHasTeams)) {
      return cloudResults;
    }
    return demoStore.results;
  }, [isCloudWriteMode, session?.role, cloudAllResults, useCloudRead, cloudResults, cloudHasTeams, demoStore.results]);
  const results = useMemo(() => {
    const raw =
      useCloudRead && cloudResults && (cloudResults.length > 0 || cloudHasTeams)
        ? cloudResults
        : demoStore.results;
    return raw.filter((r) => r.isPublic !== false);
  }, [useCloudRead, cloudResults, cloudHasTeams, demoStore.results]);
  const updates =
    useCloudRead && cloudUpdates && (cloudUpdates.length > 0 || cloudHasTeams)
      ? cloudUpdates
      : demoStore.updates;
  const downloads =
    useCloudRead && cloudDownloads && (cloudDownloads.length > 0 || cloudHasTeams)
      ? cloudDownloads
      : demoStore.downloads;

  const schedules = useMemo(() => {
    const raw =
      useCloudRead && cloudSchedules && (cloudSchedules.length > 0 || cloudHasTeams)
        ? cloudSchedules
        : demoStore.schedules;
    return [...raw].sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) return dateCmp;
      const timeCmp = a.startTime.localeCompare(b.startTime);
      if (timeCmp !== 0) return timeCmp;
      return a.programName.localeCompare(b.programName);
    });
  }, [useCloudRead, cloudHasTeams, cloudSchedules, demoStore.schedules]);

  const registrations = useMemo(() => {
    if (isCloudWriteMode && (cloudRegistrations !== null)) {
      return cloudRegistrations;
    }
    return demoStore.registrations;
  }, [isCloudWriteMode, cloudRegistrations, demoStore.registrations]);

  const gallery = useMemo(() => {
    if (isCloudWriteMode && cloudAllGallery && (cloudAllGallery.length > 0 || cloudHasData)) {
      return cloudAllGallery;
    }
    if (isCloudWriteMode && cloudOwnGallery) {
      const map = new Map<string, GalleryPhoto>();
      for (const p of cloudApprovedGallery || []) map.set(p.id, p);
      for (const p of cloudOwnGallery) map.set(p.id, p);
      const merged = Array.from(map.values());
      if (merged.length > 0 || cloudHasData) return merged;
    }
    if (useCloudRead && cloudApprovedGallery && cloudApprovedGallery.length > 0) {
      return cloudApprovedGallery;
    }
    return demoStore.gallery;
  }, [
    isCloudWriteMode,
    cloudAllGallery,
    cloudOwnGallery,
    cloudHasData,
    useCloudRead,
    cloudApprovedGallery,
    demoStore.gallery,
  ]);

  const accounts = useMemo(() => {
    if (isCloudWriteMode && session?.role === 'admin' && cloudAccounts !== null) {
      return cloudAccounts;
    }
    return demoStore.accounts;
  }, [isCloudWriteMode, session?.role, cloudAccounts, demoStore.accounts]);

  // Resolve Firebase user role securely against Firestore
  const resolveFirebaseSession = useCallback(async (user: User): Promise<AuthSession> => {
    const email = (user.email || '').toLowerCase();
    const displayName = user.displayName || email.split('@')[0] || 'User';

    if (BOOTSTRAPPED_ADMIN_EMAILS.includes(email) && user.emailVerified) {
      return {
        uid: user.uid,
        email,
        displayName,
        role: 'admin',
        teamId: '',
        teamName: 'Central Secretariat',
        mode: 'firebase',
      };
    }

    // Check /admins/{uid}
    try {
      const adminSnap = await getDoc(doc(db, 'admins', user.uid));
      if (adminSnap.exists()) {
        return {
          uid: user.uid,
          email,
          displayName,
          role: 'admin',
          teamId: '',
          teamName: 'Central Secretariat',
          mode: 'firebase',
        };
      }
    } catch {
      // Non-admin cannot read others; safe fallback
    }

    // Check email-keyed /teamAccounts/{normalizedEmailId}
    if (email) {
      try {
        const accountId = normalizeEmailId(email);
        const accSnap = await getDoc(doc(db, 'teamAccounts', accountId));
        if (accSnap.exists()) {
          const data = accSnap.data();
          return {
            uid: user.uid,
            email,
            displayName: (data.displayName as string) || displayName,
            role: data.role === 'admin' ? 'admin' : 'team_leader',
            teamId: (data.teamId as string) || '',
            teamName: (data.teamName as string) || '',
            mode: 'firebase',
          };
        }
      } catch {
        // Not provisioned as team leader
      }
    }

    // Check /users/{uid}
    try {
      const userSnap = await getDoc(doc(db, 'users', user.uid));
      if (userSnap.exists()) {
        const data = userSnap.data();
        const role = data.role === 'admin' || data.role === 'team_leader' ? data.role : 'viewer';
        return {
          uid: user.uid,
          email,
          displayName: (data.displayName as string) || displayName,
          role,
          teamId: (data.teamId as string) || '',
          teamName: (data.teamName as string) || '',
          mode: 'firebase',
        };
      }
    } catch {
      // Ignore
    }

    return {
      uid: user.uid,
      email,
      displayName,
      role: 'viewer',
      teamId: '',
      teamName: '',
      mode: 'firebase',
    };
  }, []);

  // Auth observer (strictly Firebase-backed for both Admin and Team Leaders)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        const resolved = await resolveFirebaseSession(user);
        setSession(resolved);
      } else {
        setSession(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [resolveFirebaseSession]);

  // Public Firestore real-time subscriptions (bounded queries with explicit isPublic/status constraints)
  useEffect(() => {
    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, 'settings'), where('isPublic', '==', true), limit(1)),
        (snap) => {
          const firstDoc = snap.docs[0];
          if (firstDoc) {
            const d = firstDoc.data();
            setCloudSettings({
              ...(d as Omit<FestSettings, 'id' | 'updatedAt'>),
              id: firstDoc.id,
              updatedAt: timestampToIso(d.updatedAt),
            });
          } else {
            setCloudSettings(null);
          }
          setSettingsLoaded(true);
        },
        () => {
          // Graceful fallback to seed settings if doc does not exist yet
          setSettingsLoaded(true);
        }
      )
    );

    const watchPublicCollection = <T extends { id: string }>(
      colName: string,
      maxDocs: number,
      setter: React.Dispatch<React.SetStateAction<T[] | null>>
    ) => {
      const q = query(collection(db, colName), where('isPublic', '==', true), limit(maxDocs));
      const u = onSnapshot(
        q,
        (snap) => {
          const items = snap.docs.map((d) => {
            const raw = d.data();
            return {
              ...raw,
              id: d.id,
              createdAt: raw.createdAt ? timestampToIso(raw.createdAt) : undefined,
              updatedAt: raw.updatedAt ? timestampToIso(raw.updatedAt) : undefined,
            } as unknown as T;
          });
          setter(items);
        },
        (error) => {
          console.warn(`Public listener fallback on ${colName}:`, error.message);
        }
      );
      unsubs.push(u);
    };

    watchPublicCollection<Team>('teams', 50, setCloudTeams);
    watchPublicCollection<Candidate>('candidates', 250, setCloudCandidates);
    watchPublicCollection<Program>('programs', 100, setCloudPrograms);
    watchPublicCollection<ProgramResult>('results', 100, setCloudResults);
    watchPublicCollection<FestivalUpdate>('updates', 50, setCloudUpdates);
    watchPublicCollection<DownloadItem>('downloads', 50, setCloudDownloads);
    watchPublicCollection<ScheduleEntry>('schedules', 200, setCloudSchedules);

    const galQ = query(collection(db, 'gallery'), where('status', '==', 'approved'), limit(60));
    unsubs.push(
      onSnapshot(
        galQ,
        (snap) => {
          const items = snap.docs.map((d) => {
            const raw = d.data();
            return {
              ...raw,
              id: d.id,
              createdAt: timestampToIso(raw.createdAt),
              updatedAt: timestampToIso(raw.updatedAt),
            } as GalleryPhoto;
          });
          setCloudApprovedGallery(items);
        },
        (error) => {
          console.warn('Gallery public listener fallback:', error.message);
        }
      )
    );

    return () => {
      for (const u of unsubs) u();
    };
  }, []);

  // Protected authenticated listeners (registrations, moderation gallery, teamAccounts)
  const uid = session?.mode === 'firebase' ? session.uid : null;
  const role = session?.mode === 'firebase' ? session.role : null;
  const assignedTeamId = session?.mode === 'firebase' ? session.teamId : '';

  useEffect(() => {
    if (!authReady || !uid || !role || role === 'viewer') {
      setCloudRegistrations(null);
      setCloudAllResults(null);
      setCloudAllGallery(null);
      setCloudOwnGallery(null);
      setCloudAccounts(null);
      return;
    }

    const unsubs: (() => void)[] = [];

    if (role === 'admin') {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'registrations'), limit(300)),
          (snap) => {
            setCloudRegistrations(
              snap.docs.map((d) => {
                const raw = d.data();
                return {
                  ...raw,
                  id: d.id,
                  createdAt: timestampToIso(raw.createdAt),
                  updatedAt: timestampToIso(raw.updatedAt),
                } as Registration;
              })
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'registrations')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'gallery'), limit(100)),
          (snap) => {
            setCloudAllGallery(
              snap.docs.map((d) => {
                const raw = d.data();
                return {
                  ...raw,
                  id: d.id,
                  createdAt: timestampToIso(raw.createdAt),
                  updatedAt: timestampToIso(raw.updatedAt),
                } as GalleryPhoto;
              })
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'gallery')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'results'), limit(200)),
          (snap) => {
            setCloudAllResults(
              snap.docs.map((d) => {
                const raw = d.data();
                return {
                  ...raw,
                  id: d.id,
                  createdAt: timestampToIso(raw.createdAt),
                  updatedAt: timestampToIso(raw.updatedAt),
                } as ProgramResult;
              })
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'results')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'teamAccounts'), limit(100)),
          (snap) => {
            setCloudAccounts(
              snap.docs.map((d) => {
                const raw = d.data();
                return {
                  ...raw,
                  id: d.id,
                  createdAt: timestampToIso(raw.createdAt),
                  updatedAt: timestampToIso(raw.updatedAt),
                } as ManagedUserAccount;
              })
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'teamAccounts')
        )
      );
    } else if (role === 'team_leader' && assignedTeamId) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'registrations'), where('teamId', '==', assignedTeamId), limit(150)),
          (snap) => {
            setCloudRegistrations(
              snap.docs.map((d) => {
                const raw = d.data();
                return {
                  ...raw,
                  id: d.id,
                  createdAt: timestampToIso(raw.createdAt),
                  updatedAt: timestampToIso(raw.updatedAt),
                } as Registration;
              })
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'registrations')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'gallery'), where('uploaderUid', '==', uid), limit(50)),
          (snap) => {
            const own = snap.docs.map((d) => {
              const raw = d.data();
              return {
                ...raw,
                id: d.id,
                createdAt: timestampToIso(raw.createdAt),
                updatedAt: timestampToIso(raw.updatedAt),
              } as GalleryPhoto;
            });
            setCloudOwnGallery(own);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'gallery')
        )
      );
    }

    return () => {
      for (const u of unsubs) u();
    };
  }, [authReady, uid, role, assignedTeamId]);

  // Auth methods
  const loginWithGoogle = useCallback(async (): Promise<AuthSession> => {
    const cred = await signInWithPopup(auth, googleProvider);
    const resolved = await resolveFirebaseSession(cred.user);
    setSession(resolved);
    return resolved;
  }, [resolveFirebaseSession]);

  const loginWithCredentials = useCallback(
    async (identifier: string, password: string): Promise<AuthSession> => {
      const cleanEmail = identifier.trim().toLowerCase();
      const cleanPass = password.trim();
      if (!cleanEmail || !cleanPass) {
        throw new Error('Enter both your Firebase email and password.');
      }
      try {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, cleanPass);
        const resolved = await resolveFirebaseSession(cred.user);
        setSession(resolved);
        return resolved;
      } catch {
        throw new Error(
          'Firebase account required. Please sign in with your Google (Firebase) account.'
        );
      }
    },
    [resolveFirebaseSession]
  );

  const logout = useCallback(async () => {
    if (firebaseUser) {
      await signOut(auth);
    }
    setSession(null);
  }, [firebaseUser]);

  // Explicit Admin action: Seed Cloud Firestore once (never on mount!)
  const seedCloudDatabase = useCallback(async () => {
    if (!isCloudWriteMode || !firebaseUser || session?.role !== 'admin') {
      throw new Error('Sign in with your Admin Google account to sync data to Cloud Firestore.');
    }
    setIsSeeding(true);
    try {
      // Batch 1: Settings + Teams + Programs
      const batch1 = writeBatch(db);
      const s = demoStore.settings;
      const cleanSeedTheme = (s.festivalTheme || '').trim().slice(0, 180);
      batch1.set(doc(db, 'settings', 'fest_config'), {
        isPublic: true,
        festName: (s.festName?.trim() || DEFAULT_SETTINGS.festName).slice(0, 140),
        logoUrl: (s.logoUrl || '').trim().slice(0, 2048),
        tagline: (s.tagline || '').trim().slice(0, 220),
        ...(cleanSeedTheme ? { festivalTheme: cleanSeedTheme } : {}),
        dates: (s.dates?.trim() || DEFAULT_SETTINGS.dates).slice(0, 100),
        eventStartIso: (s.eventStartIso?.trim() || DEFAULT_SETTINGS.eventStartIso).slice(0, 40),
        venue: (s.venue?.trim() || DEFAULT_SETTINGS.venue).slice(0, 160),
        maxIndividualItems: Math.max(1, Math.min(20, Number(s.maxIndividualItems) || 3)),
        maxGroupItems: Math.max(1, Math.min(20, Number(s.maxGroupItems) || 2)),
        individualPos1: Math.max(0, Math.min(100, Number(s.individualPos1) || 0)),
        individualPos2: Math.max(0, Math.min(100, Number(s.individualPos2) || 0)),
        individualPos3: Math.max(0, Math.min(100, Number(s.individualPos3) || 0)),
        individualGradeA: Math.max(0, Math.min(100, Number(s.individualGradeA) || 0)),
        individualGradeB: Math.max(0, Math.min(100, Number(s.individualGradeB) || 0)),
        groupPos1: Math.max(0, Math.min(100, Number(s.groupPos1) || 0)),
        groupPos2: Math.max(0, Math.min(100, Number(s.groupPos2) || 0)),
        groupPos3: Math.max(0, Math.min(100, Number(s.groupPos3) || 0)),
        groupGradeA: Math.max(0, Math.min(100, Number(s.groupGradeA) || 0)),
        groupGradeB: Math.max(0, Math.min(100, Number(s.groupGradeB) || 0)),
        categories: (() => {
          const clean = Array.isArray(s.categories)
            ? s.categories.map((c) => c.trim().slice(0, 60)).filter(Boolean).slice(0, 20)
            : [];
          return clean.length > 0 ? clean : DEFAULT_SETTINGS.categories;
        })(),
        sections: (() => {
          const clean = Array.isArray(s.sections)
            ? s.sections.map((sec) => sec.trim().slice(0, 60)).filter(Boolean).slice(0, 15)
            : [];
          return clean.length > 0 ? clean : DEFAULT_SETTINGS.sections;
        })(),
        hidePublicDashboard: Boolean(s.hidePublicDashboard),
        hidePublicResults: Boolean(s.hidePublicResults),
        certFestName: (s.certFestName || '').trim().slice(0, 140),
        certMotto: (s.certMotto || '').trim().slice(0, 220),
        certLogoUrl: (s.certLogoUrl || '').trim().slice(0, 2048),
        certTitle: (s.certTitle || 'CERTIFICATE OF MERIT').trim().slice(0, 80),
        certOrganizer: (s.certOrganizer || '').trim().slice(0, 160),
        certVenue: (s.certVenue || '').trim().slice(0, 160),
        certDates: (s.certDates || '').trim().slice(0, 100),
        certSealText: (s.certSealText || '').trim().slice(0, 60),
        certSignatureLabel: (s.certSignatureLabel || 'Controller of the Fest').trim().slice(0, 100),
        siteTitle: (s.siteTitle || '').trim().slice(0, 140),
        siteIconUrl: (s.siteIconUrl || '').trim().slice(0, 2048),
        homeDisciplinesLabel: (s.homeDisciplinesLabel || 'Festival Disciplines').trim().slice(0, 80),
        homeDisciplinesValue: (s.homeDisciplinesValue || '').trim().slice(0, 24),
        homeDisciplinesDetail: (s.homeDisciplinesDetail || '').trim().slice(0, 120),
        updatedAt: serverTimestamp(),
      });

      for (const team of demoStore.teams) {
        const cleanCode = team.code.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20) || 'TM';
        batch1.set(doc(db, 'teams', team.id), {
          isPublic: true,
          name: (team.name.trim() || 'Team').slice(0, 100),
          code: cleanCode,
          motto: (team.motto || '').slice(0, 180),
          accentColor: (team.accentColor || '#0E7490').slice(0, 32),
          leaderName: (team.leaderName || '').slice(0, 120),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const prog of demoStore.programs) {
        batch1.set(doc(db, 'programs', prog.id), {
          isPublic: true,
          name: (prog.name.trim() || 'Program').slice(0, 140),
          category: (prog.category || 'A').slice(0, 60),
          section: (prog.section || 'General').trim().slice(0, 60),
          itemType: prog.itemType === 'Group' ? 'Group' : 'Individual',
          stage: (prog.stage?.trim() || '1d').slice(0, 100),
          scheduleTime: (prog.scheduleTime?.trim() || '1d').slice(0, 80),
          maxParticipantsPerTeam: Math.max(1, Math.min(20, Number(prog.maxParticipantsPerTeam) || 1)),
          groupSize: Math.max(1, Math.min(15, Number(prog.groupSize) || 1)),
          registrationOpen: Boolean(prog.registrationOpen),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch1.commit();

      // Batch 2: Candidates (requires teams to exist first per relational security rule)
      const validTeamIds = new Set(demoStore.teams.map((t) => t.id));
      const validProgramIds = new Set(demoStore.programs.map((p) => p.id));

      const batch2 = writeBatch(db);
      for (const cand of demoStore.candidates) {
        if (!validTeamIds.has(cand.teamId)) continue;
        const cleanChest = cand.chestNumber.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24) || 'C-1';
        batch2.set(doc(db, 'candidates', cand.id), {
          isPublic: true,
          name: (cand.name.trim() || 'Candidate').slice(0, 120),
          chestNumber: cleanChest,
          teamId: cand.teamId,
          section: (cand.section || 'General').slice(0, 60),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const reg of demoStore.registrations) {
        if (!validTeamIds.has(reg.teamId) || !validProgramIds.has(reg.programId)) continue;
        const candidateIds = (reg.candidateIds || []).slice(0, 12);
        const candidateNames = (reg.candidateNames || []).slice(0, candidateIds.length);
        const chestNumbers = (reg.chestNumbers || []).slice(0, candidateIds.length);
        if (
          candidateIds.length === 0 ||
          candidateNames.length !== candidateIds.length ||
          chestNumbers.length !== candidateIds.length
        ) {
          continue;
        }
        batch2.set(doc(db, 'registrations', reg.id), {
          programId: reg.programId,
          teamId: reg.teamId,
          itemType: reg.itemType === 'Group' ? 'Group' : 'Individual',
          candidateIds,
          candidateNames: candidateNames.map((n) => (n?.trim() || 'Participant').slice(0, 120)),
          chestNumbers: chestNumbers.map((c) => (c?.trim() || 'C-1').slice(0, 24)),
          createdByUid: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch2.commit();

      // Batch 3: Results + Updates + Downloads + Gallery + Team Accounts
      const batch3 = writeBatch(db);
      for (const res of demoStore.results) {
        if (!validProgramIds.has(res.programId)) continue;
        batch3.set(doc(db, 'results', res.id), {
          isPublic: true,
          programId: res.programId,
          programName: (res.programName?.trim() || 'Program').slice(0, 140),
          category: (res.category?.trim() || 'A').slice(0, 60),
          itemType: res.itemType === 'Group' ? 'Group' : 'Individual',
          entries: (res.entries || []).slice(0, 25),
          publishedByUid: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const upd of demoStore.updates) {
        const priority = upd.priority === 'Urgent' || upd.priority === 'Schedule' ? upd.priority : 'Info';
        batch3.set(doc(db, 'updates', upd.id), {
          isPublic: true,
          title: (upd.title?.trim() || 'Festival Update').slice(0, 160),
          content: (upd.content?.trim() || 'Announcement').slice(0, 1200),
          priority,
          authorName: (upd.authorName?.trim() || 'Festival Desk').slice(0, 100),
          createdByUid: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const validDownloadCategories = new Set(['Schedule', 'Rulebook', 'Brochure', 'Forms']);
      for (const dl of demoStore.downloads) {
        if (!dl.fileUrl?.trim()) continue;
        batch3.set(doc(db, 'downloads', dl.id), {
          isPublic: true,
          title: (dl.title?.trim() || 'Document').slice(0, 160),
          category: validDownloadCategories.has(dl.category) ? dl.category : 'Forms',
          description: (dl.description || '').slice(0, 400),
          fileName: (dl.fileName?.trim() || 'document.pdf').slice(0, 140),
          fileSize: (dl.fileSize?.trim() || '1 MB').slice(0, 32),
          fileUrl: dl.fileUrl.trim().slice(0, 2048),
          uploadedByUid: firebaseUser.uid,
          createdAt: serverTimestamp(),
        });
      }

      const validGalleryStatuses = new Set(['approved', 'pending', 'rejected']);
      for (const gal of demoStore.gallery) {
        if (!gal.imageUrl?.trim()) continue;
        batch3.set(doc(db, 'gallery', gal.id), {
          title: (gal.title?.trim() || 'Festival Photo').slice(0, 140),
          caption: (gal.caption || '').slice(0, 400),
          imageUrl: gal.imageUrl.trim().slice(0, 2048),
          eventCategory: (gal.eventCategory?.trim() || 'General').slice(0, 60),
          teamId: (gal.teamId || '').slice(0, 128),
          teamName: (gal.teamName || '').slice(0, 100),
          uploaderName: (gal.uploaderName?.trim() || 'Festival Media').slice(0, 100),
          uploaderUid: firebaseUser.uid,
          status: validGalleryStatuses.has(gal.status) ? gal.status : 'approved',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const acc of demoStore.accounts) {
        const cleanEmail = (acc.email || '').trim().toLowerCase().slice(0, 200);
        if (!cleanEmail) continue;
        const accountId = normalizeEmailId(cleanEmail);
        if (!accountId) continue;
        batch3.set(doc(db, 'teamAccounts', accountId), {
          email: cleanEmail,
          displayName: (acc.displayName?.trim() || cleanEmail).slice(0, 120),
          role: acc.role === 'admin' ? 'admin' : 'team_leader',
          teamId: (acc.teamId || '').slice(0, 128),
          teamName: (acc.teamName || '').slice(0, 120),
          createdByUid: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const validScheduleTypes = new Set(['Individual', 'Group', 'Ceremony', 'General']);
      for (const sch of demoStore.schedules) {
        batch3.set(doc(db, 'schedules', sch.id), {
          isPublic: true,
          code: (sch.code || '').slice(0, 24),
          programName: (sch.programName?.trim() || 'Program').slice(0, 140),
          date: /^\d{4}-\d{2}-\d{2}$/.test(sch.date) ? sch.date : '2026-12-18',
          startTime: /^\d{2}:\d{2}$/.test(sch.startTime) ? sch.startTime : '09:00',
          endTime: (sch.endTime || '').slice(0, 10),
          stage: (sch.stage?.trim() || 'Main Stage').slice(0, 100),
          category: (sch.category?.trim() || 'General').slice(0, 60),
          itemType: validScheduleTypes.has(sch.itemType) ? sch.itemType : 'General',
          notes: (sch.notes || '').slice(0, 220),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch3.commit();
      setDemoStore((prev) => ({ ...prev, hasLocalEdits: false }));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'batch-seed');
    } finally {
      setIsSeeding(false);
    }
  }, [demoStore, firebaseUser, isCloudWriteMode, session?.role]);

  // Storage upload helper with persistent compact data URL fallback for branding images
  const uploadMediaFile = useCallback(
    async (file: File, folder: 'gallery' | 'downloads' | 'branding'): Promise<string> => {
      if (isCloudWriteMode && firebaseUser) {
        try {
          const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
          const storageRef = ref(storage, `${folder}/${safeName}`);
          await uploadBytes(storageRef, file);
          return await getDownloadURL(storageRef);
        } catch {
          // Graceful fallback if Firebase Storage bucket rules are not yet enabled
        }
      }
      if (folder === 'branding' && file.type.startsWith('image/')) {
        try {
          const dataUrl = await fileToCompactDataUrl(file, 96);
          if (dataUrl && dataUrl.length <= 2040) {
            return dataUrl;
          }
        } catch {
          // Fall through to object URL
        }
      }
      return URL.createObjectURL(file);
    },
    [firebaseUser, isCloudWriteMode]
  );

  // Settings CRUD
  const saveSettings = useCallback(
    async (next: Omit<FestSettings, 'id' | 'isPublic' | 'updatedAt'>) => {
      const cleanTheme = (next.festivalTheme || '').trim().slice(0, 180);
      const includeThemeInCloud = Boolean(cleanTheme || cloudSettings?.festivalTheme !== undefined);
      const sanitized = {
        festName: (next.festName.trim() || DEFAULT_SETTINGS.festName).slice(0, 140),
        logoUrl: (next.logoUrl || '').trim().slice(0, 2048),
        tagline: next.tagline.trim().slice(0, 220),
        ...(includeThemeInCloud ? { festivalTheme: cleanTheme } : {}),
        dates: (next.dates.trim() || DEFAULT_SETTINGS.dates).slice(0, 100),
        eventStartIso: (next.eventStartIso.trim() || DEFAULT_SETTINGS.eventStartIso).slice(0, 40),
        venue: (next.venue.trim() || DEFAULT_SETTINGS.venue).slice(0, 160),
        maxIndividualItems: Math.max(1, Math.min(20, Number(next.maxIndividualItems) || 3)),
        maxGroupItems: Math.max(1, Math.min(20, Number(next.maxGroupItems) || 2)),
        individualPos1: Math.max(0, Math.min(100, Number(next.individualPos1) || 0)),
        individualPos2: Math.max(0, Math.min(100, Number(next.individualPos2) || 0)),
        individualPos3: Math.max(0, Math.min(100, Number(next.individualPos3) || 0)),
        individualGradeA: Math.max(0, Math.min(100, Number(next.individualGradeA) || 0)),
        individualGradeB: Math.max(0, Math.min(100, Number(next.individualGradeB) || 0)),
        groupPos1: Math.max(0, Math.min(100, Number(next.groupPos1) || 0)),
        groupPos2: Math.max(0, Math.min(100, Number(next.groupPos2) || 0)),
        groupPos3: Math.max(0, Math.min(100, Number(next.groupPos3) || 0)),
        groupGradeA: Math.max(0, Math.min(100, Number(next.groupGradeA) || 0)),
        groupGradeB: Math.max(0, Math.min(100, Number(next.groupGradeB) || 0)),
        categories:
          Array.isArray(next.categories) && next.categories.length > 0
            ? Array.from(new Set(next.categories.map((c) => c.trim().slice(0, 60)).filter(Boolean))).slice(0, 20)
            : DEFAULT_SETTINGS.categories,
        sections:
          Array.isArray(next.sections) && next.sections.length > 0
            ? Array.from(new Set(next.sections.map((s) => s.trim().slice(0, 60)).filter(Boolean))).slice(0, 15)
            : DEFAULT_SETTINGS.sections,
        hidePublicDashboard: Boolean(next.hidePublicDashboard),
        hidePublicResults: Boolean(next.hidePublicResults),
        certFestName: (next.certFestName || '').trim().slice(0, 140),
        certMotto: (next.certMotto || '').trim().slice(0, 220),
        certLogoUrl: (next.certLogoUrl || '').trim().slice(0, 2048),
        certTitle: (next.certTitle || '').trim().slice(0, 80),
        certOrganizer: (next.certOrganizer || '').trim().slice(0, 160),
        certVenue: (next.certVenue || '').trim().slice(0, 160),
        certDates: (next.certDates || '').trim().slice(0, 100),
        certSealText: (next.certSealText || '').trim().slice(0, 60),
        certSignatureLabel: (next.certSignatureLabel || '').trim().slice(0, 100),
        siteTitle: (next.siteTitle || '').trim().slice(0, 140),
        siteIconUrl: (next.siteIconUrl || '').trim().slice(0, 2048),
        homeDisciplinesLabel: (next.homeDisciplinesLabel || '').trim().slice(0, 80),
        homeDisciplinesValue: (next.homeDisciplinesValue || '').trim().slice(0, 24),
        homeDisciplinesDetail: (next.homeDisciplinesDetail || '').trim().slice(0, 120),
      };

      const fullSettings: FestSettings = {
        id: cloudSettings?.id || 'fest_config',
        isPublic: true,
        ...sanitized,
        festivalTheme: cleanTheme,
        updatedAt: new Date().toISOString(),
      };

      if (isCloudWriteMode) {
        const docId = cloudSettings?.id || 'fest_config';
        const path = `settings/${docId}`;
        try {
          if (cloudSettings) {
            await updateDoc(doc(db, 'settings', docId), {
              ...sanitized,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(doc(db, 'settings', docId), {
              isPublic: true,
              ...sanitized,
              updatedAt: serverTimestamp(),
            });
          }
          // Recalculate existing published cloud results with updated points table
          const recalcResults = cloudAllResults || cloudResults;
          if (recalcResults && recalcResults.length > 0 && firebaseUser) {
            const batch = writeBatch(db);
            for (const res of recalcResults) {
              const updatedEntries = res.entries.map((entry) => {
                const pts = calculateEntryPoints(res.itemType, entry.position, entry.grade, fullSettings);
                return { ...entry, ...pts };
              });
              batch.update(doc(db, 'results', res.id), {
                programName: res.programName,
                category: res.category,
                itemType: res.itemType,
                entries: updatedEntries,
                publishedByUid: firebaseUser.uid,
                updatedAt: serverTimestamp(),
              });
            }
            await batch.commit();
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, path);
        }
      } else {
        updateLocalStore((prev) => ({
          ...prev,
          settings: fullSettings,
          results: prev.results.map((res) => ({
            ...res,
            entries: res.entries.map((entry) => ({
              ...entry,
              ...calculateEntryPoints(res.itemType, entry.position, entry.grade, fullSettings),
            })),
          })),
        }));
      }
    },
    [cloudAllResults, cloudResults, cloudSettings, firebaseUser, isCloudWriteMode, updateLocalStore]
  );

  // Admin Category & Section Management (with automatic cascade across programs, results, gallery, candidates)
  const addCategory = useCallback(
    async (name: string) => {
      const clean = name.trim().slice(0, 60);
      if (!clean) throw new Error('Category name cannot be empty.');
      if (settings.categories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
        throw new Error(`Category "${clean}" already exists.`);
      }
      if (settings.categories.length >= 20) {
        throw new Error('Maximum of 20 categories reached.');
      }
      const { id: _id, isPublic: _p, updatedAt: _u, ...rest } = settings;
      await saveSettings({ ...rest, categories: [...settings.categories, clean] });
    },
    [saveSettings, settings]
  );

  const renameCategory = useCallback(
    async (oldName: string, newName: string) => {
      const clean = newName.trim().slice(0, 60);
      if (!clean) throw new Error('New category name cannot be empty.');
      if (oldName === clean) return;
      if (settings.categories.some((c) => c.toLowerCase() === clean.toLowerCase() && c !== oldName)) {
        throw new Error(`Category "${clean}" already exists.`);
      }
      const nextCategories = settings.categories.map((c) => (c === oldName ? clean : c));
      const { id: _id, isPublic: _p, updatedAt: _u, ...rest } = settings;
      await saveSettings({ ...rest, categories: nextCategories });

      if (isCloudWriteMode && firebaseUser) {
        try {
          const batch = writeBatch(db);
          let ops = 0;
          for (const p of programs) {
            if (p.category === oldName) {
              batch.update(doc(db, 'programs', p.id), { category: clean, updatedAt: serverTimestamp() });
              ops += 1;
            }
          }
          for (const r of adminResults) {
            if (r.category === oldName) {
              batch.update(doc(db, 'results', r.id), { category: clean, publishedByUid: firebaseUser.uid, updatedAt: serverTimestamp() });
              ops += 1;
            }
          }
          for (const g of gallery) {
            if (g.eventCategory === oldName) {
              batch.update(doc(db, 'gallery', g.id), { eventCategory: clean, updatedAt: serverTimestamp() });
              ops += 1;
            }
          }
          if (ops > 0) await batch.commit();
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, 'category-rename-cascade');
        }
      } else {
        const now = new Date().toISOString();
        updateLocalStore((prev) => ({
          ...prev,
          programs: prev.programs.map((p) => (p.category === oldName ? { ...p, category: clean, updatedAt: now } : p)),
          results: prev.results.map((r) => (r.category === oldName ? { ...r, category: clean, updatedAt: now } : r)),
          gallery: prev.gallery.map((g) => (g.eventCategory === oldName ? { ...g, eventCategory: clean, updatedAt: now } : g)),
        }));
      }
    },
    [adminResults, cloudHasTeams, firebaseUser, gallery, isCloudWriteMode, programs, saveSettings, settings]
  );

  const deleteCategory = useCallback(
    async (name: string, fallbackCategory: string) => {
      if (settings.categories.length <= 1) {
        throw new Error('At least one category must remain active.');
      }
      const nextCategories = settings.categories.filter((c) => c !== name);
      const safeFallback = nextCategories.includes(fallbackCategory) ? fallbackCategory : nextCategories[0];
      const { id: _id, isPublic: _p, updatedAt: _u, ...rest } = settings;
      await saveSettings({ ...rest, categories: nextCategories });

      if (isCloudWriteMode && firebaseUser) {
        try {
          const batch = writeBatch(db);
          let ops = 0;
          for (const p of programs) {
            if (p.category === name) {
              batch.update(doc(db, 'programs', p.id), { category: safeFallback, updatedAt: serverTimestamp() });
              ops += 1;
            }
          }
          for (const r of adminResults) {
            if (r.category === name) {
              batch.update(doc(db, 'results', r.id), { category: safeFallback, publishedByUid: firebaseUser.uid, updatedAt: serverTimestamp() });
              ops += 1;
            }
          }
          for (const g of gallery) {
            if (g.eventCategory === name) {
              batch.update(doc(db, 'gallery', g.id), { eventCategory: safeFallback, updatedAt: serverTimestamp() });
              ops += 1;
            }
          }
          if (ops > 0) await batch.commit();
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, 'category-delete-cascade');
        }
      } else {
        const now = new Date().toISOString();
        updateLocalStore((prev) => ({
          ...prev,
          programs: prev.programs.map((p) => (p.category === name ? { ...p, category: safeFallback, updatedAt: now } : p)),
          results: prev.results.map((r) => (r.category === name ? { ...r, category: safeFallback, updatedAt: now } : r)),
          gallery: prev.gallery.map((g) => (g.eventCategory === name ? { ...g, eventCategory: safeFallback, updatedAt: now } : g)),
        }));
      }
    },
    [adminResults, cloudHasTeams, firebaseUser, gallery, isCloudWriteMode, programs, saveSettings, settings]
  );

  const addSection = useCallback(
    async (name: string) => {
      const clean = name.trim().slice(0, 60);
      if (!clean) throw new Error('Section name cannot be empty.');
      if (settings.sections.some((s) => s.toLowerCase() === clean.toLowerCase())) {
        throw new Error(`Section "${clean}" already exists.`);
      }
      if (settings.sections.length >= 15) {
        throw new Error('Maximum of 15 sections reached.');
      }
      const { id: _id, isPublic: _p, updatedAt: _u, ...rest } = settings;
      await saveSettings({ ...rest, sections: [...settings.sections, clean] });
    },
    [saveSettings, settings]
  );

  const renameSection = useCallback(
    async (oldName: string, newName: string) => {
      const clean = newName.trim().slice(0, 60);
      if (!clean) throw new Error('New section name cannot be empty.');
      if (oldName === clean) return;
      if (settings.sections.some((s) => s.toLowerCase() === clean.toLowerCase() && s !== oldName)) {
        throw new Error(`Section "${clean}" already exists.`);
      }
      const nextSections = settings.sections.map((s) => (s === oldName ? clean : s));
      const { id: _id, isPublic: _p, updatedAt: _u, ...rest } = settings;
      await saveSettings({ ...rest, sections: nextSections });

      if (isCloudWriteMode) {
        try {
          const batch = writeBatch(db);
          let ops = 0;
          for (const c of candidates) {
            if (c.section === oldName) {
              batch.update(doc(db, 'candidates', c.id), { section: clean, updatedAt: serverTimestamp() });
              ops += 1;
            }
          }
          for (const p of programs) {
            if ((p.section || 'General') === oldName) {
              batch.update(doc(db, 'programs', p.id), { section: clean, updatedAt: serverTimestamp() });
              ops += 1;
            }
          }
          if (ops > 0) await batch.commit();
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, 'section-rename-cascade');
        }
      } else {
        const now = new Date().toISOString();
        updateLocalStore((prev) => ({
          ...prev,
          candidates: prev.candidates.map((c) => (c.section === oldName ? { ...c, section: clean, updatedAt: now } : c)),
          programs: prev.programs.map((p) =>
            (p.section || 'General') === oldName ? { ...p, section: clean, updatedAt: now } : p
          ),
        }));
      }
    },
    [candidates, programs, cloudHasTeams, isCloudWriteMode, saveSettings, settings]
  );

  const deleteSection = useCallback(
    async (name: string, fallbackSection: string) => {
      if (settings.sections.length <= 1) {
        throw new Error('At least one candidate section must remain active.');
      }
      const nextSections = settings.sections.filter((s) => s !== name);
      const safeFallback = nextSections.includes(fallbackSection) ? fallbackSection : nextSections[0];
      const { id: _id, isPublic: _p, updatedAt: _u, ...rest } = settings;
      await saveSettings({ ...rest, sections: nextSections });

      if (isCloudWriteMode) {
        try {
          const batch = writeBatch(db);
          let ops = 0;
          for (const c of candidates) {
            if (c.section === name) {
              batch.update(doc(db, 'candidates', c.id), { section: safeFallback, updatedAt: serverTimestamp() });
              ops += 1;
            }
          }
          for (const p of programs) {
            if ((p.section || 'General') === name) {
              batch.update(doc(db, 'programs', p.id), { section: safeFallback, updatedAt: serverTimestamp() });
              ops += 1;
            }
          }
          if (ops > 0) await batch.commit();
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, 'section-delete-cascade');
        }
      } else {
        const now = new Date().toISOString();
        updateLocalStore((prev) => ({
          ...prev,
          candidates: prev.candidates.map((c) => (c.section === name ? { ...c, section: safeFallback, updatedAt: now } : c)),
          programs: prev.programs.map((p) =>
            (p.section || 'General') === name ? { ...p, section: safeFallback, updatedAt: now } : p
          ),
        }));
      }
    },
    [candidates, programs, cloudHasTeams, isCloudWriteMode, saveSettings, settings]
  );

  // Teams CRUD
  const createTeam = useCallback(
    async (input: { name: string; code: string; motto: string; accentColor: string; leaderName: string }) => {
      const code = input.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20) || 'TM';
      const id = sanitizeId(`team-${code}-${Date.now().toString(36)}`);
      const payload = {
        isPublic: true,
        name: input.name.trim().slice(0, 100),
        code,
        motto: input.motto.trim().slice(0, 180),
        accentColor: input.accentColor.trim().slice(0, 32) || '#06B6D4',
        leaderName: input.leaderName.trim().slice(0, 120),
      };

      if (isCloudWriteMode) {
        try {
          await setDoc(doc(db, 'teams', id), {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `teams/${id}`);
        }
      } else {
        const now = new Date().toISOString();
        updateLocalStore((prev) => ({
          ...prev,
          teams: [...prev.teams, { id, ...payload, createdAt: now, updatedAt: now }],
        }));
      }
    },
    [isCloudWriteMode]
  );

  const updateTeam = useCallback(
    async (id: string, input: { name: string; code: string; motto: string; accentColor: string; leaderName: string }) => {
      const code = input.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20) || 'TM';
      const fields = {
        name: input.name.trim().slice(0, 100),
        code,
        motto: input.motto.trim().slice(0, 180),
        accentColor: input.accentColor.trim().slice(0, 32) || '#06B6D4',
        leaderName: input.leaderName.trim().slice(0, 120),
      };

      if (isCloudWriteMode) {
        try {
          await updateDoc(doc(db, 'teams', id), { ...fields, updatedAt: serverTimestamp() });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `teams/${id}`);
        }
      } else {
        updateLocalStore((prev) => ({
          ...prev,
          teams: prev.teams.map((t) => (t.id === id ? { ...t, ...fields, updatedAt: new Date().toISOString() } : t)),
        }));
      }
    },
    [cloudHasTeams, isCloudWriteMode]
  );

  const updateLeaderProfile = useCallback(
    async (teamId: string, input: { leaderName: string; motto: string }) => {
      const leaderName = input.leaderName.trim().slice(0, 120);
      const motto = input.motto.trim().slice(0, 180);
      if (!leaderName) throw new Error('Leader display name cannot be empty.');

      if (isCloudWriteMode) {
        try {
          await updateDoc(doc(db, 'teams', teamId), {
            leaderName,
            motto,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `teams/${teamId}`);
        }
      } else {
        const now = new Date().toISOString();
        updateLocalStore((prev) => ({
          ...prev,
          teams: prev.teams.map((t) =>
            t.id === teamId ? { ...t, leaderName, motto, updatedAt: now } : t
          ),
          accounts: prev.accounts.map((a) =>
            a.teamId === teamId && a.role === 'team_leader'
              ? { ...a, displayName: leaderName, updatedAt: now }
              : a
          ),
        }));
      }

      setSession((prev) =>
        prev && prev.teamId === teamId ? { ...prev, displayName: leaderName } : prev
      );
    },
    [cloudHasTeams, isCloudWriteMode]
  );

  const deleteTeam = useCallback(
    async (id: string) => {
      if (isCloudWriteMode) {
        try {
          await deleteDoc(doc(db, 'teams', id));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `teams/${id}`);
        }
      } else {
        updateLocalStore((prev) => ({
          ...prev,
          teams: prev.teams.filter((t) => t.id !== id),
          candidates: prev.candidates.filter((c) => c.teamId !== id),
          registrations: prev.registrations.filter((r) => r.teamId !== id),
        }));
      }
    },
    [cloudHasTeams, isCloudWriteMode]
  );

  // Candidates CRUD
  const createCandidate = useCallback(
    async (input: { name: string; chestNumber: string; teamId: string; section: CandidateSection }) => {
      const chestNumber = input.chestNumber.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
      const id = sanitizeId(`cand-${chestNumber}-${Date.now().toString(36)}`);
      const payload = {
        isPublic: true,
        name: input.name.trim().slice(0, 120),
        chestNumber,
        teamId: input.teamId,
        section: input.section,
      };

      if (isCloudWriteMode) {
        try {
          await setDoc(doc(db, 'candidates', id), {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `candidates/${id}`);
        }
      } else {
        const now = new Date().toISOString();
        updateLocalStore((prev) => ({
          ...prev,
          candidates: [...prev.candidates, { id, ...payload, createdAt: now, updatedAt: now }],
        }));
      }
    },
    [cloudHasTeams, isCloudWriteMode]
  );

  const updateCandidate = useCallback(
    async (id: string, input: { name: string; chestNumber: string; teamId: string; section: CandidateSection }) => {
      const fields = {
        name: input.name.trim().slice(0, 120),
        chestNumber: input.chestNumber.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24),
        teamId: input.teamId,
        section: input.section,
      };

      if (isCloudWriteMode) {
        try {
          await updateDoc(doc(db, 'candidates', id), { ...fields, updatedAt: serverTimestamp() });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `candidates/${id}`);
        }
      } else {
        updateLocalStore((prev) => ({
          ...prev,
          candidates: prev.candidates.map((c) => (c.id === id ? { ...c, ...fields, updatedAt: new Date().toISOString() } : c)),
        }));
      }
    },
    [cloudHasTeams, isCloudWriteMode]
  );

  const deleteCandidate = useCallback(
    async (id: string) => {
      if (isCloudWriteMode) {
        try {
          await deleteDoc(doc(db, 'candidates', id));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `candidates/${id}`);
        }
      } else {
        updateLocalStore((prev) => ({
          ...prev,
          candidates: prev.candidates.filter((c) => c.id !== id),
        }));
      }
    },
    [cloudHasTeams, isCloudWriteMode]
  );

  const bulkImportCandidates = useCallback(
    async (teamId: string, rows: { name: string; section: CandidateSection }[]): Promise<number> => {
      const team = teams.find((t) => t.id === teamId);
      if (!team) throw new Error('Select a valid team before importing.');
      const existingTeamCands = candidates.filter((c) => c.teamId === teamId);
      let nextNum = 101 + existingTeamCands.length;

      const prepared: Candidate[] = [];
      const now = new Date().toISOString();
      for (const row of rows) {
        const cleanName = row.name.trim().slice(0, 120);
        if (!cleanName) continue;
        let chestNumber = `${team.code}-${nextNum}`;
        while (candidates.some((c) => c.chestNumber === chestNumber) || prepared.some((p) => p.chestNumber === chestNumber)) {
          nextNum += 1;
          chestNumber = `${team.code}-${nextNum}`;
        }
        nextNum += 1;
        const id = sanitizeId(`cand-${chestNumber}-${Math.random().toString(36).slice(2, 6)}`);
        prepared.push({
          id,
          isPublic: true,
          name: cleanName,
          chestNumber,
          teamId,
          section: row.section,
          createdAt: now,
          updatedAt: now,
        });
      }

      if (prepared.length === 0) return 0;

      if (isCloudWriteMode) {
        try {
          const batch = writeBatch(db);
          for (const c of prepared) {
            batch.set(doc(db, 'candidates', c.id), {
              isPublic: true,
              name: c.name,
              chestNumber: c.chestNumber,
              teamId: c.teamId,
              section: c.section,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, 'candidates/bulk');
        }
      } else {
        updateLocalStore((prev) => ({
          ...prev,
          candidates: [...prev.candidates, ...prepared],
        }));
      }
      return prepared.length;
    },
    [candidates, cloudHasTeams, isCloudWriteMode, teams]
  );

  // Managed User Accounts (Admin + Team Leaders)
  const upsertManagedAccount = useCallback(
    async (input: {
      id?: string;
      email: string;
      displayName: string;
      role: 'admin' | 'team_leader';
      teamId: string;
      demoPassword?: string;
    }) => {
      const cleanEmail = input.email.trim().toLowerCase().slice(0, 200);
      if (!cleanEmail || !cleanEmail.includes('@')) {
        throw new Error('Enter a valid Google / Firebase email address.');
      }
      // Always key teamAccounts docs by normalizeEmailId(email) so Firestore rules match Firebase Auth emails
      const accountId = normalizeEmailId(cleanEmail);
      const previousId = input.id && input.id !== accountId ? input.id : null;
      const team = teams.find((t) => t.id === input.teamId);
      const teamId = input.role === 'team_leader' ? input.teamId : '';
      const teamName = input.role === 'team_leader' ? team?.name || '' : 'Central Secretariat';
      const displayName = input.displayName.trim().slice(0, 120);

      if (isCloudWriteMode && firebaseUser) {
        const path = `teamAccounts/${accountId}`;
        try {
          const exists = accounts.some((a) => a.id === accountId);
          if (previousId) {
            const batch = writeBatch(db);
            if (exists) {
              batch.update(doc(db, 'teamAccounts', accountId), {
                email: cleanEmail,
                displayName,
                role: input.role,
                teamId,
                teamName,
                updatedAt: serverTimestamp(),
              });
            } else {
              batch.set(doc(db, 'teamAccounts', accountId), {
                email: cleanEmail,
                displayName,
                role: input.role,
                teamId,
                teamName,
                createdByUid: firebaseUser.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
            batch.delete(doc(db, 'teamAccounts', previousId));
            await batch.commit();
          } else if (exists) {
            await updateDoc(doc(db, 'teamAccounts', accountId), {
              email: cleanEmail,
              displayName,
              role: input.role,
              teamId,
              teamName,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(doc(db, 'teamAccounts', accountId), {
              email: cleanEmail,
              displayName,
              role: input.role,
              teamId,
              teamName,
              createdByUid: firebaseUser.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, path);
        }
      } else {
        const now = new Date().toISOString();
        updateLocalStore((prev) => {
          const exists = prev.accounts.some((a) => a.id === accountId);
          if (exists) {
            return {
              ...prev,
              accounts: prev.accounts.map((a) =>
                a.id === accountId
                  ? {
                      ...a,
                      email: cleanEmail,
                      displayName,
                      role: input.role,
                      teamId,
                      teamName,
                      demoPassword: input.demoPassword || a.demoPassword,
                      updatedAt: now,
                    }
                  : a
              ),
            };
          }
          return {
            ...prev,
            accounts: [
              ...prev.accounts,
              {
                id: accountId,
                email: cleanEmail,
                displayName,
                role: input.role,
                teamId,
                teamName,
                demoPassword: input.demoPassword || 'Fest@2026',
                createdByUid: session?.uid || 'demo-admin',
                createdAt: now,
                updatedAt: now,
              },
            ],
          };
        });
      }
    },
    [accounts, firebaseUser, isCloudWriteMode, session?.uid, teams]
  );

  const deleteManagedAccount = useCallback(
    async (id: string) => {
      if (isCloudWriteMode) {
        try {
          await deleteDoc(doc(db, 'teamAccounts', id));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `teamAccounts/${id}`);
        }
      } else {
        updateLocalStore((prev) => ({
          ...prev,
          accounts: prev.accounts.filter((a) => a.id !== id),
        }));
      }
    },
    [isCloudWriteMode]
  );

  // Programs CRUD
  const createProgram = useCallback(
    async (input: {
      name: string;
      category: ProgramCategory;
      section?: CandidateSection;
      itemType: ItemType;
      stage: string;
      scheduleTime: string;
      maxParticipantsPerTeam: number;
      groupSize: number;
      registrationOpen: boolean;
    }) => {
      const cleanName = input.name.trim().slice(0, 140);
      if (!cleanName) throw new Error('Program name is required.');
      const id = sanitizeId(`prog-${cleanName}-${Date.now().toString(36)}`);
      const payload = {
        isPublic: true,
        name: cleanName,
        category: input.category,
        section: (input.section || 'General').trim().slice(0, 60),
        itemType: input.itemType,
        stage: (input.stage.trim() || 'Main Stage').slice(0, 100),
        scheduleTime: (input.scheduleTime.trim() || 'TBA').slice(0, 80),
        maxParticipantsPerTeam: Math.max(1, Math.min(20, Number(input.maxParticipantsPerTeam) || 1)),
        groupSize: input.itemType === 'Individual' ? 1 : Math.max(2, Math.min(15, Number(input.groupSize) || 3)),
        registrationOpen: Boolean(input.registrationOpen),
      };

      if (isCloudWriteMode) {
        try {
          await setDoc(doc(db, 'programs', id), {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `programs/${id}`);
        }
      } else {
        const now = new Date().toISOString();
        updateLocalStore((prev) => ({
          ...prev,
          programs: [...prev.programs, { id, ...payload, createdAt: now, updatedAt: now }],
        }));
      }
    },
    [isCloudWriteMode, updateLocalStore]
  );

  const updateProgram = useCallback(
    async (
      id: string,
      input: {
        name: string;
        category: ProgramCategory;
        section?: CandidateSection;
        itemType: ItemType;
        stage: string;
        scheduleTime: string;
        maxParticipantsPerTeam: number;
        groupSize: number;
        registrationOpen: boolean;
      }
    ) => {
      const cleanName = input.name.trim().slice(0, 140);
      if (!cleanName) throw new Error('Program name is required.');
      const fields = {
        name: cleanName,
        category: input.category,
        section: (input.section || 'General').trim().slice(0, 60),
        itemType: input.itemType,
        stage: (input.stage.trim() || 'Main Stage').slice(0, 100),
        scheduleTime: (input.scheduleTime.trim() || 'TBA').slice(0, 80),
        maxParticipantsPerTeam: Math.max(1, Math.min(20, Number(input.maxParticipantsPerTeam) || 1)),
        groupSize: input.itemType === 'Individual' ? 1 : Math.max(2, Math.min(15, Number(input.groupSize) || 3)),
        registrationOpen: Boolean(input.registrationOpen),
      };

      if (isCloudWriteMode) {
        const existsInCloud = (cloudPrograms || []).some((p) => p.id === id);
        try {
          if (existsInCloud) {
            await updateDoc(doc(db, 'programs', id), { ...fields, updatedAt: serverTimestamp() });
          } else {
            await setDoc(doc(db, 'programs', id), {
              isPublic: true,
              ...fields,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `programs/${id}`);
        }
      } else {
        updateLocalStore((prev) => ({
          ...prev,
          programs: prev.programs.map((p) => (p.id === id ? { ...p, ...fields, updatedAt: new Date().toISOString() } : p)),
        }));
      }
    },
    [cloudPrograms, isCloudWriteMode, updateLocalStore]
  );

  const deleteProgram = useCallback(
    async (id: string) => {
      if (isCloudWriteMode) {
        try {
          await deleteDoc(doc(db, 'programs', id));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `programs/${id}`);
        }
      } else {
        updateLocalStore((prev) => ({
          ...prev,
          programs: prev.programs.filter((p) => p.id !== id),
          registrations: prev.registrations.filter((r) => r.programId !== id),
        }));
      }
    },
    [isCloudWriteMode, updateLocalStore]
  );

  const importEurekaPrograms = useCallback(
    async (replaceExisting = false): Promise<number> => {
      // Ensure categories A, B, C, D and sections Junior, Senior, General are configured
      const requiredCats = ['A', 'B', 'C', 'D'];
      const requiredSecs = ['Junior', 'Senior', 'General'];
      const nextCats = replaceExisting
        ? [...requiredCats]
        : Array.from(new Set([...settings.categories, ...requiredCats])).slice(0, 20);
      const nextSecs = Array.from(new Set([...requiredSecs, ...settings.sections])).slice(0, 15);
      const needsSettingsUpdate =
        requiredCats.some((c) => !settings.categories.includes(c)) ||
        requiredSecs.some((s) => !settings.sections.includes(s)) ||
        (replaceExisting && settings.categories.join(',') !== nextCats.join(','));

      if (needsSettingsUpdate) {
        const { id: _id, isPublic: _p, updatedAt: _u, ...rest } = settings;
        await saveSettings({ ...rest, categories: nextCats, sections: nextSecs });
      }

      const keyOf = (p: { section?: string; name: string }) =>
        `${(p.section || 'General').trim().toLowerCase()}::${p.name.trim().toLowerCase()}`;

      if (isCloudWriteMode) {
        const currentCloud = cloudPrograms || [];
        const existingByKey = new Map(currentCloud.map((p) => [keyOf(p), p]));
        const eurekaIds = new Set(EUREKA_PROGRAMS.map((p) => p.id));
        const batch = writeBatch(db);
        let written = 0;

        if (replaceExisting) {
          for (const old of currentCloud) {
            if (!eurekaIds.has(old.id)) {
              batch.delete(doc(db, 'programs', old.id));
            }
          }
        }

        for (const ep of EUREKA_PROGRAMS) {
          const match = existingByKey.get(keyOf(ep));
          if (match && !replaceExisting) {
            // Update existing program in place so its details match the PDF exactly
            batch.update(doc(db, 'programs', match.id), {
              name: ep.name,
              category: ep.category,
              section: ep.section || 'General',
              itemType: ep.itemType,
              stage: ep.stage,
              scheduleTime: ep.scheduleTime,
              maxParticipantsPerTeam: ep.maxParticipantsPerTeam,
              groupSize: ep.groupSize,
              registrationOpen: ep.registrationOpen,
              updatedAt: serverTimestamp(),
            });
            written += 1;
          } else {
            batch.set(doc(db, 'programs', ep.id), {
              isPublic: true,
              name: ep.name,
              category: ep.category,
              section: ep.section || 'General',
              itemType: ep.itemType,
              stage: ep.stage,
              scheduleTime: ep.scheduleTime,
              maxParticipantsPerTeam: ep.maxParticipantsPerTeam,
              groupSize: ep.groupSize,
              registrationOpen: ep.registrationOpen,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            written += 1;
          }
        }

        try {
          await batch.commit();
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, 'programs/import-eureka');
        }
        return written;
      }

      const now = new Date().toISOString();
      updateLocalStore((prev) => {
        if (replaceExisting) {
          return {
            ...prev,
            eurekaProgramsSeeded: true,
            programs: EUREKA_PROGRAMS.map((ep) => ({ ...ep, updatedAt: now })),
          };
        }
        const byKey = new Map(prev.programs.map((p) => [keyOf(p), p]));
        const merged = [...prev.programs];
        for (const ep of EUREKA_PROGRAMS) {
          const k = keyOf(ep);
          const existing = byKey.get(k);
          if (existing) {
            const idx = merged.findIndex((p) => p.id === existing.id);
            if (idx >= 0) {
              merged[idx] = { ...existing, ...ep, id: existing.id, updatedAt: now };
            }
          } else {
            merged.push({ ...ep, createdAt: now, updatedAt: now });
          }
        }
        return {
          ...prev,
          eurekaProgramsSeeded: true,
          programs: merged,
        };
      });
      return EUREKA_PROGRAMS.length;
    },
    [cloudPrograms, isCloudWriteMode, saveSettings, settings, updateLocalStore]
  );

  // Registrations CRUD with Strict Validation
  const createRegistration = useCallback(
    async (input: {
      programId: string;
      teamId: string;
      candidateIds: string[];
      adminOverride?: boolean;
    }): Promise<{ ok: true } | { ok: false; reason: string }> => {
      const program = programs.find((p) => p.id === input.programId);
      if (!program) return { ok: false, reason: 'Program not found.' };

      const isAdminCaller = session?.role === 'admin';
      const check = validateRegistrationAttempt({
        program,
        teamId: input.teamId,
        selectedCandidateIds: input.candidateIds,
        candidates,
        registrations,
        settings,
        bypassClosed: isAdminCaller,
        overrideLimits: Boolean(isAdminCaller && input.adminOverride),
      });
      if (!check.ok) return check;

      const selectedCands = input.candidateIds
        .map((cid) => candidates.find((c) => c.id === cid))
        .filter((c): c is Candidate => Boolean(c));

      const id = sanitizeId(`reg-${input.teamId}-${Date.now().toString(36)}`);
      const payload = {
        programId: program.id,
        teamId: input.teamId,
        itemType: program.itemType,
        candidateIds: selectedCands.map((c) => c.id).slice(0, 12),
        candidateNames: selectedCands.map((c) => c.name.slice(0, 120)).slice(0, 12),
        chestNumbers: selectedCands.map((c) => c.chestNumber.slice(0, 24)).slice(0, 12),
        createdByUid: firebaseUser?.uid || session?.uid || 'demo-leader',
      };

      if (isCloudWriteMode && firebaseUser) {
        try {
          await setDoc(doc(db, 'registrations', id), {
            ...payload,
            createdByUid: firebaseUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `registrations/${id}`);
        }
      } else {
        const now = new Date().toISOString();
        updateLocalStore((prev) => ({
          ...prev,
          registrations: [...prev.registrations, { id, ...payload, createdAt: now, updatedAt: now }],
        }));
      }

      return { ok: true };
    },
    [candidates, cloudHasTeams, firebaseUser, isCloudWriteMode, programs, registrations, session?.role, session?.uid, settings]
  );

  const updateRegistration = useCallback(
    async (
      id: string,
      candidateIds: string[],
      options?: { adminOverride?: boolean }
    ): Promise<{ ok: true } | { ok: false; reason: string }> => {
      const existing = registrations.find((r) => r.id === id);
      if (!existing) return { ok: false, reason: 'Registration entry not found.' };
      const program = programs.find((p) => p.id === existing.programId);
      if (!program) return { ok: false, reason: 'Associated program not found.' };

      const isAdminCaller = session?.role === 'admin';
      const check = validateRegistrationAttempt({
        program,
        teamId: existing.teamId,
        selectedCandidateIds: candidateIds,
        candidates,
        registrations,
        settings,
        editingRegistrationId: id,
        bypassClosed: isAdminCaller,
        overrideLimits: Boolean(isAdminCaller && options?.adminOverride),
      });
      if (!check.ok) return check;

      const selectedCands = candidateIds
        .map((cid) => candidates.find((c) => c.id === cid))
        .filter((c): c is Candidate => Boolean(c));

      const fields = {
        candidateIds: selectedCands.map((c) => c.id).slice(0, 12),
        candidateNames: selectedCands.map((c) => c.name.slice(0, 120)).slice(0, 12),
        chestNumbers: selectedCands.map((c) => c.chestNumber.slice(0, 24)).slice(0, 12),
      };

      if (isCloudWriteMode) {
        try {
          await updateDoc(doc(db, 'registrations', id), {
            ...fields,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `registrations/${id}`);
        }
      } else {
        updateLocalStore((prev) => ({
          ...prev,
          registrations: prev.registrations.map((r) =>
            r.id === id ? { ...r, ...fields, updatedAt: new Date().toISOString() } : r
          ),
        }));
      }
      return { ok: true };
    },
    [candidates, cloudHasTeams, isCloudWriteMode, programs, registrations, session?.role, settings]
  );

  const deleteRegistration = useCallback(
    async (id: string) => {
      if (isCloudWriteMode) {
        try {
          await deleteDoc(doc(db, 'registrations', id));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `registrations/${id}`);
        }
      } else {
        updateLocalStore((prev) => ({
          ...prev,
          registrations: prev.registrations.filter((r) => r.id !== id),
        }));
      }
    },
    [cloudHasTeams, isCloudWriteMode]
  );

  // Results Publishing
  const publishProgramResult = useCallback(
    async (program: Program, entries: ResultEntry[]) => {
      const resultId = program.id;
      const cleanEntries = entries
        .filter((e) => e.position > 0 || e.grade !== 'None')
        .slice(0, 25)
        .sort((a, b) => {
          const posA = a.position === 0 ? 99 : a.position;
          const posB = b.position === 0 ? 99 : b.position;
          if (posA !== posB) return posA - posB;
          return b.totalPoints - a.totalPoints;
        });

      const publishedByUid = firebaseUser?.uid || session?.uid || 'demo-admin';

      if (isCloudWriteMode && firebaseUser) {
        const exists = (cloudAllResults || cloudResults || []).some((r) => r.id === resultId);
        const path = `results/${resultId}`;
        try {
          if (exists) {
            await updateDoc(doc(db, 'results', resultId), {
              programName: program.name.slice(0, 140),
              category: program.category,
              itemType: program.itemType,
              entries: cleanEntries,
              publishedByUid: firebaseUser.uid,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(doc(db, 'results', resultId), {
              isPublic: true,
              programId: program.id,
              programName: program.name.slice(0, 140),
              category: program.category,
              itemType: program.itemType,
              entries: cleanEntries,
              publishedByUid: firebaseUser.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, path);
        }
      } else {
        const now = new Date().toISOString();
        updateLocalStore((prev) => {
          const existing = prev.results.find((r) => r.id === resultId);
          const nextDoc: ProgramResult = {
            id: resultId,
            isPublic: existing ? existing.isPublic !== false : true,
            programId: program.id,
            programName: program.name,
            category: program.category,
            itemType: program.itemType,
            entries: cleanEntries,
            publishedByUid,
            createdAt: existing?.createdAt || now,
            updatedAt: now,
          };
          return {
            ...prev,
            results: existing
              ? prev.results.map((r) => (r.id === resultId ? nextDoc : r))
              : [nextDoc, ...prev.results],
          };
        });
      }
    },
    [cloudAllResults, cloudHasTeams, cloudResults, firebaseUser, isCloudWriteMode, session?.uid]
  );

  const setProgramResultPublic = useCallback(
    async (resultId: string, isPublic: boolean) => {
      if (isCloudWriteMode && firebaseUser) {
        const path = `results/${resultId}`;
        try {
          await updateDoc(doc(db, 'results', resultId), {
            isPublic: Boolean(isPublic),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      } else {
        const now = new Date().toISOString();
        updateLocalStore((prev) => ({
          ...prev,
          results: prev.results.map((r) =>
            r.id === resultId ? { ...r, isPublic: Boolean(isPublic), updatedAt: now } : r
          ),
        }));
      }
    },
    [firebaseUser, isCloudWriteMode, updateLocalStore]
  );

  const setMultipleProgramResultsPublic = useCallback(
    async (resultIds: string[], isPublic: boolean) => {
      if (resultIds.length === 0) return;
      if (isCloudWriteMode && firebaseUser) {
        try {
          const batch = writeBatch(db);
          for (const id of resultIds) {
            batch.update(doc(db, 'results', id), {
              isPublic: Boolean(isPublic),
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, 'results-bulk-visibility');
        }
      } else {
        const idSet = new Set(resultIds);
        const now = new Date().toISOString();
        updateLocalStore((prev) => ({
          ...prev,
          results: prev.results.map((r) =>
            idSet.has(r.id) ? { ...r, isPublic: Boolean(isPublic), updatedAt: now } : r
          ),
        }));
      }
    },
    [firebaseUser, isCloudWriteMode, updateLocalStore]
  );

  const deleteProgramResult = useCallback(
    async (resultId: string) => {
      if (isCloudWriteMode) {
        try {
          await deleteDoc(doc(db, 'results', resultId));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `results/${resultId}`);
        }
      } else {
        updateLocalStore((prev) => ({
          ...prev,
          results: prev.results.filter((r) => r.id !== resultId),
        }));
      }
    },
    [cloudHasTeams, isCloudWriteMode]
  );

  // Updates CRUD
  const createUpdate = useCallback(
    async (input: { title: string; content: string; priority: UpdatePriority; authorName: string }) => {
      const id = sanitizeId(`upd-${Date.now().toString(36)}`);
      const payload = {
        isPublic: true,
        title: input.title.trim().slice(0, 160),
        content: input.content.trim().slice(0, 1200),
        priority: input.priority,
        authorName: input.authorName.trim().slice(0, 100) || 'Festival Control Desk',
        createdByUid: firebaseUser?.uid || session?.uid || 'demo-admin',
      };

      if (isCloudWriteMode && firebaseUser) {
        try {
          await setDoc(doc(db, 'updates', id), {
            ...payload,
            createdByUid: firebaseUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `updates/${id}`);
        }
      } else {
        const now = new Date().toISOString();
        updateLocalStore((prev) => ({
          ...prev,
          updates: [{ id, ...payload, createdAt: now, updatedAt: now }, ...prev.updates],
        }));
      }
    },
    [cloudHasTeams, firebaseUser, isCloudWriteMode, session?.uid]
  );

  const editUpdate = useCallback(
    async (id: string, input: { title: string; content: string; priority: UpdatePriority; authorName: string }) => {
      const fields = {
        title: input.title.trim().slice(0, 160),
        content: input.content.trim().slice(0, 1200),
        priority: input.priority,
        authorName: input.authorName.trim().slice(0, 100) || 'Festival Control Desk',
      };

      if (isCloudWriteMode) {
        try {
          await updateDoc(doc(db, 'updates', id), { ...fields, updatedAt: serverTimestamp() });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `updates/${id}`);
        }
      } else {
        updateLocalStore((prev) => ({
          ...prev,
          updates: prev.updates.map((u) => (u.id === id ? { ...u, ...fields, updatedAt: new Date().toISOString() } : u)),
        }));
      }
    },
    [cloudHasTeams, isCloudWriteMode]
  );

  const deleteUpdate = useCallback(
    async (id: string) => {
      if (isCloudWriteMode) {
        try {
          await deleteDoc(doc(db, 'updates', id));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `updates/${id}`);
        }
      } else {
        updateLocalStore((prev) => ({
          ...prev,
          updates: prev.updates.filter((u) => u.id !== id),
        }));
      }
    },
    [cloudHasTeams, isCloudWriteMode]
  );

  // Downloads CRUD
  const createDownload = useCallback(
    async (input: {
      title: string;
      category: DownloadCategory;
      description: string;
      fileName: string;
      fileSize: string;
      fileUrl: string;
    }) => {
      const id = sanitizeId(`dl-${Date.now().toString(36)}`);
      const payload = {
        isPublic: true,
        title: input.title.trim().slice(0, 160),
        category: input.category,
        description: input.description.trim().slice(0, 400),
        fileName: input.fileName.trim().slice(0, 140),
        fileSize: input.fileSize.trim().slice(0, 32) || '1.0 MB',
        fileUrl: input.fileUrl.trim().slice(0, 2048),
        uploadedByUid: firebaseUser?.uid || session?.uid || 'demo-admin',
      };

      if (isCloudWriteMode && firebaseUser) {
        try {
          await setDoc(doc(db, 'downloads', id), {
            ...payload,
            uploadedByUid: firebaseUser.uid,
            createdAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `downloads/${id}`);
        }
      } else {
        const now = new Date().toISOString();
        updateLocalStore((prev) => ({
          ...prev,
          downloads: [{ id, ...payload, createdAt: now }, ...prev.downloads],
        }));
      }
    },
    [cloudHasTeams, firebaseUser, isCloudWriteMode, session?.uid]
  );

  const deleteDownload = useCallback(
    async (id: string) => {
      if (isCloudWriteMode) {
        try {
          await deleteDoc(doc(db, 'downloads', id));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `downloads/${id}`);
        }
      } else {
        updateLocalStore((prev) => ({
          ...prev,
          downloads: prev.downloads.filter((d) => d.id !== id),
        }));
      }
    },
    [cloudHasTeams, isCloudWriteMode]
  );

  // Gallery CRUD & Moderation
  const createGalleryPhoto = useCallback(
    async (input: {
      title: string;
      caption: string;
      imageUrl: string;
      eventCategory: GalleryCategory;
      teamId: string;
      teamName: string;
    }) => {
      const id = sanitizeId(`gal-${Date.now().toString(36)}`);
      const isAdminRole = session?.role === 'admin';
      const status: GalleryStatus = isAdminRole ? 'approved' : 'pending';
      const payload = {
        title: input.title.trim().slice(0, 140),
        caption: input.caption.trim().slice(0, 400),
        imageUrl: input.imageUrl.trim().slice(0, 2048),
        eventCategory: input.eventCategory,
        teamId: input.teamId.slice(0, 128),
        teamName: input.teamName.slice(0, 100) || 'Central Committee',
        uploaderName: session?.displayName.slice(0, 100) || 'Festival Contributor',
        uploaderUid: firebaseUser?.uid || session?.uid || 'demo-leader',
        status,
      };

      if (isCloudWriteMode && firebaseUser) {
        try {
          await setDoc(doc(db, 'gallery', id), {
            ...payload,
            uploaderUid: firebaseUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `gallery/${id}`);
        }
      } else {
        const now = new Date().toISOString();
        updateLocalStore((prev) => ({
          ...prev,
          gallery: [{ id, ...payload, createdAt: now, updatedAt: now }, ...prev.gallery],
        }));
      }
    },
    [cloudHasTeams, firebaseUser, isCloudWriteMode, session?.displayName, session?.role, session?.uid]
  );

  const moderateGalleryPhoto = useCallback(
    async (id: string, status: GalleryStatus) => {
      if (isCloudWriteMode) {
        try {
          await updateDoc(doc(db, 'gallery', id), {
            status,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `gallery/${id}`);
        }
      } else {
        updateLocalStore((prev) => ({
          ...prev,
          gallery: prev.gallery.map((g) => (g.id === id ? { ...g, status, updatedAt: new Date().toISOString() } : g)),
        }));
      }
    },
    [cloudHasTeams, isCloudWriteMode]
  );

  const deleteGalleryPhoto = useCallback(
    async (id: string) => {
      if (isCloudWriteMode) {
        try {
          await deleteDoc(doc(db, 'gallery', id));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `gallery/${id}`);
        }
      } else {
        updateLocalStore((prev) => ({
          ...prev,
          gallery: prev.gallery.filter((g) => g.id !== id),
        }));
      }
    },
    [cloudHasTeams, isCloudWriteMode]
  );

  // --- Chronological Festival Schedule CRUD & Bulk Upload ---
  const createScheduleEntry = useCallback(
    async (input: {
      code?: string;
      programName: string;
      date: string;
      startTime: string;
      endTime: string;
      stage: string;
      category: string;
      itemType: ScheduleItemType;
      notes: string;
    }) => {
      const cleanCode = (input.code || '').trim().toUpperCase().slice(0, 24);
      const cleanName = input.programName.trim().slice(0, 140);
      const cleanDate = input.date.trim();
      const cleanStart = input.startTime.trim();
      const cleanEnd = input.endTime.trim().slice(0, 10);
      const cleanStage = (input.stage.trim() || 'Main Stage').slice(0, 100);
      const cleanCat = (input.category.trim() || 'General').slice(0, 60);
      const cleanNotes = input.notes.trim().slice(0, 220);

      if (!cleanName) throw new Error('Program name is required.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) throw new Error('Date must use YYYY-MM-DD format.');
      if (!/^\d{2}:\d{2}$/.test(cleanStart)) throw new Error('Start time must use HH:mm (24-hour) format.');

      const id = `sch-${sanitizeId(`${cleanDate}-${cleanStart}-${cleanName}`).slice(0, 28)}-${Date.now().toString(36).slice(-4)}`;
      const payload = {
        isPublic: true as const,
        code: cleanCode,
        programName: cleanName,
        date: cleanDate,
        startTime: cleanStart,
        endTime: cleanEnd,
        stage: cleanStage,
        category: cleanCat,
        itemType: input.itemType,
        notes: cleanNotes,
      };

      if (isCloudWriteMode) {
        try {
          await setDoc(doc(db, 'schedules', id), {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `schedules/${id}`);
        }
      } else {
        const now = new Date().toISOString();
        updateLocalStore((prev) => ({
          ...prev,
          schedules: [...prev.schedules, { id, ...payload, createdAt: now, updatedAt: now }],
        }));
      }
    },
    [cloudHasTeams, isCloudWriteMode]
  );

  const updateScheduleEntry = useCallback(
    async (
      id: string,
      input: {
        code?: string;
        programName: string;
        date: string;
        startTime: string;
        endTime: string;
        stage: string;
        category: string;
        itemType: ScheduleItemType;
        notes: string;
      }
    ) => {
      const cleanCode = (input.code || '').trim().toUpperCase().slice(0, 24);
      const cleanName = input.programName.trim().slice(0, 140);
      const cleanDate = input.date.trim();
      const cleanStart = input.startTime.trim();
      const cleanEnd = input.endTime.trim().slice(0, 10);
      const cleanStage = (input.stage.trim() || 'Main Stage').slice(0, 100);
      const cleanCat = (input.category.trim() || 'General').slice(0, 60);
      const cleanNotes = input.notes.trim().slice(0, 220);

      if (!cleanName) throw new Error('Program name is required.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) throw new Error('Date must use YYYY-MM-DD format.');
      if (!/^\d{2}:\d{2}$/.test(cleanStart)) throw new Error('Start time must use HH:mm (24-hour) format.');

      const patch = {
        code: cleanCode,
        programName: cleanName,
        date: cleanDate,
        startTime: cleanStart,
        endTime: cleanEnd,
        stage: cleanStage,
        category: cleanCat,
        itemType: input.itemType,
        notes: cleanNotes,
      };

      if (isCloudWriteMode) {
        try {
          await updateDoc(doc(db, 'schedules', id), {
            ...patch,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `schedules/${id}`);
        }
      } else {
        updateLocalStore((prev) => ({
          ...prev,
          schedules: prev.schedules.map((s) =>
            s.id === id ? { ...s, ...patch, updatedAt: new Date().toISOString() } : s
          ),
        }));
      }
    },
    [cloudHasTeams, isCloudWriteMode]
  );

  const deleteScheduleEntry = useCallback(
    async (id: string) => {
      if (isCloudWriteMode) {
        try {
          await deleteDoc(doc(db, 'schedules', id));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `schedules/${id}`);
        }
      } else {
        updateLocalStore((prev) => ({
          ...prev,
          schedules: prev.schedules.filter((s) => s.id !== id),
        }));
      }
    },
    [cloudHasTeams, isCloudWriteMode]
  );

  const bulkAddScheduleEntries = useCallback(
    async (
      entries: {
        code?: string;
        programName: string;
        date: string;
        startTime: string;
        endTime: string;
        stage: string;
        category: string;
        itemType: ScheduleItemType;
        notes: string;
      }[]
    ): Promise<number> => {
      const valid = entries
        .map((e) => ({
          code: (e.code || '').trim().toUpperCase().slice(0, 24),
          programName: e.programName.trim().slice(0, 140),
          date: e.date.trim(),
          startTime: e.startTime.trim(),
          endTime: (e.endTime || '').trim().slice(0, 10),
          stage: (e.stage.trim() || 'Main Stage').slice(0, 100),
          category: (e.category.trim() || 'General').slice(0, 60),
          itemType: e.itemType,
          notes: (e.notes || '').trim().slice(0, 220),
        }))
        .filter((e) => e.programName.length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && /^\d{2}:\d{2}$/.test(e.startTime));

      if (valid.length === 0) return 0;

      const baseTs = Date.now().toString(36).slice(-4);
      const created: ScheduleEntry[] = [];
      const now = new Date().toISOString();

      if (isCloudWriteMode) {
        try {
          // Commit in chunks of 400 to respect Firestore 500-op batch limit
          for (let offset = 0; offset < valid.length; offset += 400) {
            const batch = writeBatch(db);
            const slice = valid.slice(offset, offset + 400);
            slice.forEach((item, idx) => {
              const id = `sch-${sanitizeId(`${item.date}-${item.startTime}-${item.programName}`).slice(0, 24)}-${baseTs}-${offset + idx}`;
              batch.set(doc(db, 'schedules', id), {
                isPublic: true,
                ...item,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            });
            await batch.commit();
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, 'schedules/bulk');
        }
      } else {
        valid.forEach((item, idx) => {
          const id = `sch-${sanitizeId(`${item.date}-${item.startTime}-${item.programName}`).slice(0, 24)}-${baseTs}-${idx}`;
          created.push({
            id,
            isPublic: true,
            ...item,
            createdAt: now,
            updatedAt: now,
          });
        });
        updateLocalStore((prev) => ({
          ...prev,
          schedules: [...prev.schedules, ...created],
        }));
      }

      return valid.length;
    },
    [cloudHasTeams, isCloudWriteMode]
  );

  const clearAllScheduleEntries = useCallback(async () => {
    if (isCloudWriteMode) {
      const targetList = cloudSchedules || [];
      try {
        for (let offset = 0; offset < targetList.length; offset += 400) {
          const batch = writeBatch(db);
          const slice = targetList.slice(offset, offset + 400);
          for (const item of slice) {
            batch.delete(doc(db, 'schedules', item.id));
          }
          await batch.commit();
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, 'schedules/clear');
      }
    } else {
      updateLocalStore((prev) => ({
        ...prev,
        schedules: [],
      }));
    }
  }, [cloudHasTeams, cloudSchedules, isCloudWriteMode]);

  const value: FestivalContextValue = {
    authReady,
    settingsLoaded,
    session,
    cloudSynced: cloudHasData,
    hasLocalEdits,
    isSeeding,
    settings,
    teams,
    candidates,
    programs,
    registrations,
    results,
    adminResults,
    updates,
    downloads,
    gallery,
    accounts,
    schedules,
    loginWithGoogle,
    loginWithCredentials,
    logout,
    seedCloudDatabase,
    uploadMediaFile,
    saveSettings,
    addCategory,
    renameCategory,
    deleteCategory,
    addSection,
    renameSection,
    deleteSection,
    createTeam,
    updateTeam,
    updateLeaderProfile,
    deleteTeam,
    createCandidate,
    updateCandidate,
    deleteCandidate,
    bulkImportCandidates,
    upsertManagedAccount,
    deleteManagedAccount,
    createProgram,
    updateProgram,
    deleteProgram,
    importEurekaPrograms,
    createRegistration,
    updateRegistration,
    deleteRegistration,
    publishProgramResult,
    setProgramResultPublic,
    setMultipleProgramResultsPublic,
    deleteProgramResult,
    createUpdate,
    editUpdate,
    deleteUpdate,
    createDownload,
    deleteDownload,
    createGalleryPhoto,
    moderateGalleryPhoto,
    deleteGalleryPhoto,
    createScheduleEntry,
    updateScheduleEntry,
    deleteScheduleEntry,
    bulkAddScheduleEntries,
    clearAllScheduleEntries,
  };

  return <FestivalContext.Provider value={value}>{children}</FestivalContext.Provider>;
}

export function useFestival() {
  const ctx = useContext(FestivalContext);
  if (!ctx) throw new Error('useFestival must be used within a FestivalProvider');
  return ctx;
}
