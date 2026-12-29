import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Image as ImageIcon,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import { useFestival } from '../context/FestivalContext';
import { useToast } from '../context/ToastContext';
import {
  computeIndividualStandings,
  computeTeamStandings,
  getCandidateRegistrationCounts,
} from '../lib/scoring';
import { AnimatedNumber, MOTION_EASE, SPRING_SNAPPY, TabPanelTransition } from './MotionPrimitives';
import type { GalleryCategory, ItemType } from '../types/festival';

type LeaderTab = 'apply' | 'entries' | 'profile' | 'photos';

const INPUT_CLS =
  'rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:outline-none';
const CARD_CLS = 'rounded-xl border border-slate-200 bg-white shadow-xs';

export function TeamLeaderDashboard() {
  const {
    session,
    settings,
    teams,
    candidates,
    programs,
    registrations,
    results,
    gallery,
    createRegistration,
    updateRegistration,
    deleteRegistration,
    createGalleryPhoto,
    deleteGalleryPhoto,
    updateLeaderProfile,
    uploadMediaFile,
  } = useFestival();
  const { notify } = useToast();

  // Fix: Strictly resolve team from session.teamId (never silently fall back to teams[0])
  const teamId = session?.teamId || '';
  const myTeam = useMemo(() => teams.find((t) => t.id === teamId) || null, [teams, teamId]);

  const [activeTab, setActiveTab] = useState<LeaderTab>('apply');

  const standings = useMemo(
    () => computeTeamStandings(teams, candidates, results),
    [teams, candidates, results]
  );
  const myStanding = standings.find((s) => s.team.id === teamId) || null;

  const individualStandings = useMemo(
    () => computeIndividualStandings(candidates, teams, results, 'overall', 'All'),
    [candidates, teams, results]
  );

  const myCandidates = useMemo(
    () => candidates.filter((c) => c.teamId === teamId),
    [candidates, teamId]
  );

  const myRegistrations = useMemo(
    () => registrations.filter((r) => r.teamId === teamId),
    [registrations, teamId]
  );

  const myTeamResults = useMemo(() => {
    const items: {
      resultId: string;
      programName: string;
      category: string;
      itemType: ItemType;
      candidateNames: string[];
      chestNumbers: string[];
      position: number;
      grade: string;
      positionPoints: number;
      gradePoints: number;
      totalPoints: number;
    }[] = [];

    for (const res of results) {
      for (const entry of res.entries) {
        if (entry.teamId === teamId) {
          items.push({
            resultId: `${res.id}-${entry.registrationId}`,
            programName: res.programName,
            category: res.category,
            itemType: res.itemType,
            candidateNames: entry.candidateNames,
            chestNumbers: entry.chestNumbers,
            position: entry.position,
            grade: entry.grade,
            positionPoints: entry.positionPoints,
            gradePoints: entry.gradePoints,
            totalPoints: entry.totalPoints,
          });
        }
      }
    }
    return items.sort((a, b) => b.totalPoints - a.totalPoints);
  }, [results, teamId]);

  // --- Registration Form State ---
  const [programSectionFilter, setProgramSectionFilter] = useState<string>('All');
  const [selectedProgramId, setSelectedProgramId] = useState<string>('');
  const [selectedCandidateIds, setSelectedCandidateIds] = useState<string[]>([]);
  const [editingRegId, setEditingRegId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [rosterFilterApply, setRosterFilterApply] = useState('');

  const orderedSections = useMemo(() => {
    const rank = (s: string) => {
      const low = s.toLowerCase();
      if (low === 'junior') return 0;
      if (low === 'senior') return 1;
      if (low === 'general') return 2;
      return 3;
    };
    return [...settings.sections].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  }, [settings.sections]);

  const filteredApplyPrograms = useMemo(() => {
    const rank = (s?: string) => {
      const low = (s || 'General').toLowerCase();
      if (low === 'junior') return 0;
      if (low === 'senior') return 1;
      if (low === 'general') return 2;
      return 3;
    };
    return programs
      .filter((p) => {
        if (programSectionFilter !== 'All' && (p.section || 'General') !== programSectionFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => rank(a.section) - rank(b.section) || a.name.localeCompare(b.name));
  }, [programs, programSectionFilter]);

  // Fix: Keep selectedProgramId always synced when programs load asynchronously or section filter changes
  useEffect(() => {
    if (filteredApplyPrograms.length === 0) {
      setSelectedProgramId('');
      return;
    }
    const exists = filteredApplyPrograms.some((p) => p.id === selectedProgramId);
    if (!exists) {
      const firstOpen = filteredApplyPrograms.find((p) => p.registrationOpen) || filteredApplyPrograms[0];
      setSelectedProgramId(firstOpen.id);
      setSelectedCandidateIds([]);
      setEditingRegId(null);
    }
  }, [filteredApplyPrograms, selectedProgramId]);

  // Fix: Clear edit mode cleanly if the edited registration is deleted externally
  useEffect(() => {
    if (editingRegId && !myRegistrations.some((r) => r.id === editingRegId)) {
      setEditingRegId(null);
      setSelectedCandidateIds([]);
    }
  }, [editingRegId, myRegistrations]);

  // --- Registered Entries Filter State ---
  const [entrySearch, setEntrySearch] = useState('');
  const [entryTypeFilter, setEntryTypeFilter] = useState<ItemType | 'All'>('All');

  // --- Profile & Roster Tab State ---
  const [profileForm, setProfileForm] = useState({
    leaderName: '',
    motto: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterSectionFilter, setRosterSectionFilter] = useState<string>('All');

  useEffect(() => {
    if (myTeam) {
      setProfileForm({
        leaderName: myTeam.leaderName || session?.displayName || '',
        motto: myTeam.motto || '',
      });
    }
  }, [myTeam, session?.displayName]);

  // --- Photo Upload State ---
  const photoFileInputRef = useRef<HTMLInputElement | null>(null);
  const [photoForm, setPhotoForm] = useState({
    title: '',
    caption: '',
    imageUrl: '',
    eventCategory: (settings.categories[0] || 'Science') as GalleryCategory,
  });
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const galleryCategoryOptions = useMemo(() => {
    const base = [...settings.categories];
    if (!base.includes('General')) base.push('General');
    return base;
  }, [settings.categories]);

  useEffect(() => {
    if (
      settings.categories.length > 0 &&
      photoForm.eventCategory !== 'General' &&
      !settings.categories.includes(photoForm.eventCategory)
    ) {
      setPhotoForm((prev) => ({ ...prev, eventCategory: settings.categories[0] }));
    }
  }, [settings.categories, photoForm.eventCategory]);

  const selectedProgram = useMemo(
    () => programs.find((p) => p.id === selectedProgramId) || null,
    [programs, selectedProgramId]
  );

  const existingEntriesForSelectedProgram = useMemo(() => {
    if (!selectedProgram) return [];
    return myRegistrations.filter((r) => r.programId === selectedProgram.id);
  }, [myRegistrations, selectedProgram]);

  const slotsUsedForProgram = useMemo(() => {
    if (!selectedProgram) return 0;
    return existingEntriesForSelectedProgram.filter((r) => r.id !== editingRegId).length;
  }, [existingEntriesForSelectedProgram, selectedProgram, editingRegId]);

  const slotsFull = Boolean(
    selectedProgram &&
      !editingRegId &&
      slotsUsedForProgram >= selectedProgram.maxParticipantsPerTeam
  );

  const requiredProgramSection = (selectedProgram?.section || 'General').trim();
  const isSectionRestrictedProgram = requiredProgramSection.toLowerCase() !== 'general';

  const visibleApplyCandidates = useMemo(() => {
    const q = rosterFilterApply.trim().toLowerCase();
    return myCandidates.filter((c) => {
      if (
        isSectionRestrictedProgram &&
        c.section.trim().toLowerCase() !== requiredProgramSection.toLowerCase()
      ) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.chestNumber.toLowerCase().includes(q) ||
        c.section.toLowerCase().includes(q)
      );
    });
  }, [myCandidates, rosterFilterApply, isSectionRestrictedProgram, requiredProgramSection]);

  const startEditingRegistration = (regId: string) => {
    const reg = myRegistrations.find((r) => r.id === regId);
    if (!reg) return;
    // Fix: Filter out any candidate IDs that may have been removed by Admin
    const validIds = reg.candidateIds.filter((cid) => myCandidates.some((c) => c.id === cid));
    setEditingRegId(reg.id);
    setSelectedProgramId(reg.programId);
    setSelectedCandidateIds(validIds);
    setActiveTab('apply');
    window.scrollTo({ top: 180, behavior: 'smooth' });
  };

  const toggleCandidate = (candId: string, reachedLimit: boolean, alreadyInThisProg: boolean, candName: string) => {
    if (!selectedProgram) return;
    if (!selectedProgram.registrationOpen) {
      notify(`Registration is closed for ${selectedProgram.name}.`, 'warning');
      return;
    }

    const isAlreadySelected = selectedCandidateIds.includes(candId);
    // Always allow deselecting
    if (isAlreadySelected) {
      setSelectedCandidateIds((prev) => prev.filter((id) => id !== candId));
      return;
    }

    // Immediate eligibility feedback before selection
    if (slotsFull) {
      notify(
        `Team slot limit (${selectedProgram.maxParticipantsPerTeam}/${selectedProgram.maxParticipantsPerTeam}) reached for ${selectedProgram.name}. Edit an existing entry instead.`,
        'warning'
      );
      return;
    }
    if (alreadyInThisProg) {
      notify(`${candName} is already registered in ${selectedProgram.name}.`, 'warning');
      return;
    }
    if (reachedLimit) {
      const cap =
        selectedProgram.itemType === 'Individual'
          ? settings.maxIndividualItems
          : settings.maxGroupItems;
      notify(
        `${candName} has reached the global limit of ${cap} ${selectedProgram.itemType} item(s).`,
        'warning'
      );
      return;
    }

    if (selectedProgram.itemType === 'Individual') {
      setSelectedCandidateIds([candId]);
    } else {
      if (selectedCandidateIds.length >= selectedProgram.groupSize) {
        notify(
          `Group size limit reached: maximum ${selectedProgram.groupSize} candidates per entry in ${selectedProgram.name}.`,
          'warning'
        );
        return;
      }
      setSelectedCandidateIds((prev) => [...prev, candId]);
    }
  };

  const handleSubmitRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProgram || !teamId) return;
    if (!selectedProgram.registrationOpen) {
      notify(`Registration is closed for ${selectedProgram.name}.`, 'warning');
      return;
    }
    setSubmitting(true);
    try {
      const outcome = editingRegId
        ? await updateRegistration(editingRegId, selectedCandidateIds)
        : await createRegistration({
            programId: selectedProgram.id,
            teamId,
            candidateIds: selectedCandidateIds,
          });

      if (!outcome.ok) {
        notify(outcome.reason, 'warning');
      } else {
        notify(
          editingRegId
            ? `Updated registration for ${selectedProgram.name}.`
            : `Successfully registered for ${selectedProgram.name}!`,
          'success'
        );
        setSelectedCandidateIds([]);
        setEditingRegId(null);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to submit registration.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredEntries = useMemo(() => {
    const q = entrySearch.trim().toLowerCase();
    return myRegistrations.filter((reg) => {
      if (entryTypeFilter !== 'All' && reg.itemType !== entryTypeFilter) return false;
      if (!q) return true;
      const progName = programs.find((p) => p.id === reg.programId)?.name.toLowerCase() || '';
      return (
        progName.includes(q) ||
        reg.candidateNames.some((n) => n.toLowerCase().includes(q)) ||
        reg.chestNumbers.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [myRegistrations, entryTypeFilter, entrySearch, programs]);

  const filteredRoster = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    return myCandidates.filter((c) => {
      if (rosterSectionFilter !== 'All' && c.section !== rosterSectionFilter) return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.chestNumber.toLowerCase().includes(q);
    });
  }, [myCandidates, rosterSearch, rosterSectionFilter]);

  // Fix: Scope photos cleanly to this team
  const myUploadedPhotos = useMemo(
    () => gallery.filter((p) => p.teamId === teamId),
    [gallery, teamId]
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myTeam) return;
    setSavingProfile(true);
    try {
      await updateLeaderProfile(myTeam.id, {
        leaderName: profileForm.leaderName,
        motto: profileForm.motto,
      });
      notify('Team Leader profile and house motto updated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update team profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadMediaFile(file, 'gallery');
      setPhotoForm((prev) => ({ ...prev, imageUrl: url }));
      notify('Image attached and ready to submit.', 'info');
    } catch {
      notify('Upload failed; paste an image URL instead.', 'warning');
    }
  };

  const handleSubmitPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!photoForm.imageUrl.trim()) {
      notify('Attach an image file or enter an image URL first.', 'warning');
      return;
    }
    try {
      await createGalleryPhoto({
        title: photoForm.title,
        caption: photoForm.caption,
        imageUrl: photoForm.imageUrl,
        eventCategory: photoForm.eventCategory,
        teamId,
        teamName: myTeam?.name || session?.teamName || 'Team Submission',
      });
      notify('Photo uploaded! Sent to Admin for gallery moderation.', 'success');
      setPhotoForm({
        title: '',
        caption: '',
        imageUrl: '',
        eventCategory: settings.categories[0] || 'Science',
      });
      if (photoFileInputRef.current) {
        photoFileInputRef.current.value = '';
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to upload photo.', 'error');
    }
  };

  if (!myTeam) {
    return (
      <div className="relative z-10 mx-auto max-w-2xl px-6 py-20 text-center">
        <div className={`${CARD_CLS} p-10 space-y-3`}>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900">No Team Assigned</h1>
          <p className="text-sm text-slate-600">
            Your account ({session?.email || 'current user'}) is not yet linked to a competing team. Ask the Festival Administrator to assign your email to a house in Users &amp; Leaders.
          </p>
        </div>
      </div>
    );
  }

  const tabs: { id: LeaderTab; label: string; icon: typeof Plus; count?: number }[] = [
    { id: 'apply', label: editingRegId ? 'Edit Registration' : 'Apply to Programs', icon: Plus },
    { id: 'entries', label: 'Registered Entries', icon: ClipboardList, count: myRegistrations.length },
    { id: 'profile', label: 'Profile, Roster & Results', icon: UserCheck, count: myCandidates.length },
    { id: 'photos', label: 'Team Photos', icon: ImageIcon, count: myUploadedPhotos.length },
  ];

  return (
    <div className="relative z-10 mx-auto max-w-[1380px] px-5 sm:px-8 pt-8 pb-20 space-y-6">
      {/* TEAM OVERVIEW HEADER */}
      <section className={`${CARD_CLS} p-6 sm:p-8`}>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200">
          <div>
            <p className="text-xs font-semibold text-cyan-700">
              Team Leader Portal · {myTeam.leaderName || session?.displayName}
              {session?.email ? ` (${session.email})` : ''}
            </p>
            <div className="mt-1.5 flex items-center gap-3">
              <span
                className="h-8 w-2 rounded-full shrink-0"
                style={{ backgroundColor: myTeam.accentColor }}
              />
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900">
                {myTeam.name}
              </h1>
              <span className="font-mono-num text-sm font-semibold text-slate-500">{myTeam.code}</span>
            </div>
            <p className="mt-1.5 text-sm text-slate-600">{myTeam.motto}</p>
          </div>
          <div className="text-xs font-mono-num text-slate-500">
            Limits: Max {settings.maxIndividualItems} Individual · Max {settings.maxGroupItems} Group / candidate
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.02, ease: MOTION_EASE }}
            whileHover={{ y: -2, transition: { duration: 0.14 } }}
            className="rounded-lg border border-slate-200 bg-slate-50/80 p-4"
          >
            <p className="text-xs text-slate-500">Current Standings</p>
            <p className="mt-1 font-mono-num text-3xl font-bold text-amber-700">
              #{myStanding?.rank || '-'}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">of {teams.length} teams</p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.06, ease: MOTION_EASE }}
            whileHover={{ y: -2, transition: { duration: 0.14 } }}
            className="rounded-lg border border-slate-200 bg-slate-50/80 p-4"
          >
            <p className="text-xs text-slate-500">Total Points</p>
            <p className="mt-1 font-mono-num text-3xl font-bold text-slate-900">
              <AnimatedNumber value={myStanding?.totalPoints || 0} />
            </p>
            <p className="mt-0.5 text-xs font-mono-num text-slate-500">
              <span className="text-cyan-700 font-semibold">Ind {myStanding?.individualPoints || 0}</span> ·{' '}
              <span className="text-amber-700 font-semibold">Grp {myStanding?.groupPoints || 0}</span>
            </p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.1, ease: MOTION_EASE }}
            whileHover={{ y: -2, transition: { duration: 0.14 } }}
            className="rounded-lg border border-slate-200 bg-slate-50/80 p-4"
          >
            <p className="text-xs text-slate-500">Team Roster</p>
            <p className="mt-1 font-mono-num text-3xl font-bold text-slate-900">
              <AnimatedNumber value={myCandidates.length} />
            </p>
            <p className="mt-0.5 text-xs text-slate-500">Verified candidates</p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.14, ease: MOTION_EASE }}
            whileHover={{ y: -2, transition: { duration: 0.14 } }}
            className="rounded-lg border border-slate-200 bg-slate-50/80 p-4"
          >
            <p className="text-xs text-slate-500">Active Registrations</p>
            <p className="mt-1 font-mono-num text-3xl font-bold text-cyan-700">
              <AnimatedNumber value={myRegistrations.length} />
            </p>
            <p className="mt-0.5 text-xs text-slate-500">Submitted program entries</p>
          </motion.div>
        </div>

        {/* Sub-Navigation Bar */}
        <div className="mt-6 pt-5 border-t border-slate-200 flex flex-wrap items-center gap-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <motion.button
                key={tab.id}
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => setActiveTab(tab.id)}
                className={`relative inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="leader-tab-pill"
                    transition={SPRING_SNAPPY}
                    className="liquid-glass-pill-cyan absolute inset-0 rounded-lg"
                  />
                )}
                <Icon className="relative z-10 h-4 w-4" />
                <span className="relative z-10">{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`relative z-10 font-mono-num text-xs ${
                      isActive ? 'text-cyan-100' : 'text-slate-500'
                    }`}
                  >
                    ({tab.count})
                  </span>
                )}
              </motion.button>
            );
          })}
        </div>
      </section>

      <AnimatePresence mode="wait" initial={false}>
        <TabPanelTransition key={activeTab} className="space-y-6">
      {/* TAB 1: APPLY CANDIDATES TO PROGRAMS */}
      {activeTab === 'apply' && (
        <section className={`${CARD_CLS} p-6 sm:p-8 space-y-6`}>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <p className="text-xs font-semibold text-cyan-700">Strict Eligibility Enforcement</p>
              <h2 className="mt-1 font-display text-2xl font-bold text-slate-900">
                {editingRegId ? 'Edit Program Entry' : 'Apply Candidates to Programs'}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Select a program and choose eligible candidates. Global Individual/Group caps and slot limits are verified in real time.
              </p>
            </div>
            {editingRegId && (
              <button
                type="button"
                onClick={() => {
                  setEditingRegId(null);
                  setSelectedCandidateIds([]);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer w-fit"
              >
                Cancel Edit
              </button>
            )}
          </div>

          {programs.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              No festival programs have been configured yet.
            </p>
          ) : (
            <form onSubmit={handleSubmitRegistration} className="space-y-6">
              {/* Section Filter Bar: Junior / Senior / General */}
              {!editingRegId && (
                <div className="flex flex-wrap items-center gap-2">
                  {['All', ...orderedSections].map((sec) => {
                    const active = programSectionFilter === sec;
                    const count =
                      sec === 'All'
                        ? programs.length
                        : programs.filter((p) => (p.section || 'General') === sec).length;
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => {
                          setProgramSectionFilter(sec);
                          setSelectedCandidateIds([]);
                        }}
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-cyan-700 text-white shadow-xs'
                            : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {sec === 'All' ? 'All Sections' : `${sec} Section`} ({count})
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
                <div className="lg:col-span-7">
                  <label htmlFor="leader-prog-select" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Select Program
                  </label>
                  <select
                    id="leader-prog-select"
                    disabled={Boolean(editingRegId)}
                    value={selectedProgram?.id || ''}
                    onChange={(e) => {
                      setSelectedProgramId(e.target.value);
                      setSelectedCandidateIds([]);
                    }}
                    className={`w-full ${INPUT_CLS} py-2.5 disabled:opacity-60`}
                  >
                    {filteredApplyPrograms.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{(p.section || 'General')}] {p.name} · {p.category} ({p.itemType}) {p.registrationOpen ? '' : '— CLOSED'}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedProgram && (
                  <div className="lg:col-span-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono-num text-slate-600 pb-2">
                    <span className="rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-sans font-semibold text-indigo-800">
                      {selectedProgram.section || 'General'} Section
                    </span>
                    <span className={selectedProgram.itemType === 'Individual' ? 'text-cyan-700 font-semibold' : 'text-amber-700 font-semibold'}>
                      {selectedProgram.itemType}
                      {selectedProgram.itemType === 'Group' ? ` (max ${selectedProgram.groupSize} members)` : ' (1 candidate)'}
                    </span>
                    <span>
                      Team Slots: {slotsUsedForProgram}/{selectedProgram.maxParticipantsPerTeam}
                    </span>
                    <span className={selectedProgram.registrationOpen ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}>
                      {selectedProgram.registrationOpen ? 'Open' : 'Closed'}
                    </span>
                  </div>
                )}
              </div>

              {selectedProgram && !selectedProgram.registrationOpen && (
                <div className="flex items-center gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>Registration is currently closed by the Administrator for {selectedProgram.name}.</span>
                </div>
              )}

              {selectedProgram && selectedProgram.registrationOpen && slotsFull && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                  <div className="flex items-center gap-2.5">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      All {selectedProgram.maxParticipantsPerTeam} team slot(s) for <strong>{selectedProgram.name}</strong> are already filled.
                    </span>
                  </div>
                  {existingEntriesForSelectedProgram[0] && (
                    <button
                      type="button"
                      onClick={() => startEditingRegistration(existingEntriesForSelectedProgram[0].id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer shrink-0 w-fit"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit Existing Entry
                    </button>
                  )}
                </div>
              )}

              {/* Candidate Selection Grid */}
              {selectedProgram && (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-xs font-medium text-slate-700">
                      Select Candidate{selectedProgram.itemType === 'Group' ? 's' : ''} from {myTeam.name} Roster
                    </p>
                    <div className="flex items-center gap-3">
                      <div className="relative w-56">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                        <input
                          type="text"
                          value={rosterFilterApply}
                          onChange={(e) => setRosterFilterApply(e.target.value)}
                          placeholder="Filter roster..."
                          className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:outline-none"
                        />
                      </div>
                      <span className="font-mono-num text-xs font-semibold text-cyan-700 whitespace-nowrap">
                        Selected: {selectedCandidateIds.length} / {selectedProgram.itemType === 'Group' ? selectedProgram.groupSize : 1}
                      </span>
                    </div>
                  </div>

                  {myCandidates.length === 0 ? (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                      No candidates are currently assigned to {myTeam.name}. Ask the Festival Administrator to add or import your team roster.
                    </div>
                  ) : visibleApplyCandidates.length === 0 ? (
                    <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-6 text-center text-sm text-amber-900">
                      {isSectionRestrictedProgram
                        ? `No ${requiredProgramSection} section candidates in ${myTeam.name} match your filter for "${selectedProgram.name}".`
                        : 'No candidates match your search filter.'}
                    </div>
                  ) : (
                    <>
                      {isSectionRestrictedProgram && (
                        <p className="text-xs text-slate-500">
                          Showing <strong className="text-slate-800">{requiredProgramSection}</strong> section candidates only (required for this program).
                        </p>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {visibleApplyCandidates.map((cand) => {
                        const counts = getCandidateRegistrationCounts(
                          cand.id,
                          registrations,
                          editingRegId || undefined
                        );
                        const reachedLimit =
                          selectedProgram.itemType === 'Individual'
                            ? counts.individualCount >= settings.maxIndividualItems
                            : counts.groupCount >= settings.maxGroupItems;
                        const alreadyInThisProg = myRegistrations.some(
                          (r) =>
                            r.programId === selectedProgram.id &&
                            r.id !== editingRegId &&
                            r.candidateIds.includes(cand.id)
                        );
                        const isSelected = selectedCandidateIds.includes(cand.id);
                        const isBlocked =
                          !isSelected &&
                          (!selectedProgram.registrationOpen ||
                            slotsFull ||
                            reachedLimit ||
                            alreadyInThisProg);

                        return (
                          <button
                            key={cand.id}
                            type="button"
                            onClick={() =>
                              toggleCandidate(cand.id, reachedLimit, alreadyInThisProg, cand.name)
                            }
                            className={`flex items-start justify-between gap-3 rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
                              isSelected
                                ? 'border-cyan-600 bg-cyan-50/70'
                                : isBlocked
                                ? 'border-slate-200 bg-slate-50/70 opacity-70 hover:border-amber-300'
                                : 'border-slate-200 bg-white hover:border-cyan-400'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-sm text-slate-900 truncate">
                                  {cand.name}
                                </span>
                              </div>
                              <p className="font-mono-num text-xs text-cyan-700 mt-0.5">
                                {cand.chestNumber} · <span className="text-slate-500">{cand.section}</span>
                              </p>
                              <p className="mt-1.5 font-mono-num text-[11px] text-slate-500">
                                Ind:{' '}
                                <span
                                  className={
                                    counts.individualCount >= settings.maxIndividualItems
                                      ? 'text-amber-700 font-semibold'
                                      : 'text-slate-800'
                                  }
                                >
                                  {counts.individualCount}/{settings.maxIndividualItems}
                                </span>
                                {' · '}
                                Grp:{' '}
                                <span
                                  className={
                                    counts.groupCount >= settings.maxGroupItems
                                      ? 'text-amber-700 font-semibold'
                                      : 'text-slate-800'
                                  }
                                >
                                  {counts.groupCount}/{settings.maxGroupItems}
                                </span>
                              </p>
                              {alreadyInThisProg && (
                                <p className="mt-1 text-[11px] font-medium text-amber-700">
                                  Already entered in this program
                                </p>
                              )}
                              {!alreadyInThisProg && reachedLimit && (
                                <p className="mt-1 text-[11px] font-medium text-rose-700">
                                  Max {selectedProgram.itemType} limit reached
                                </p>
                              )}
                            </div>
                            <span
                              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                                isSelected
                                  ? 'border-cyan-700 bg-cyan-700 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {isSelected && <CheckCircle2 className="h-3.5 w-3.5" />}
                            </span>
                          </button>
                        );
                      })}
                      </div>
                    </>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={
                  submitting ||
                  selectedCandidateIds.length === 0 ||
                  !selectedProgram?.registrationOpen ||
                  slotsFull
                }
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-cyan-800 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>
                  {submitting
                    ? 'Validating & Saving...'
                    : editingRegId
                    ? 'Update Entry'
                    : 'Submit Registration'}
                </span>
              </button>
            </form>
          )}
        </section>
      )}

      {/* TAB 2: REGISTERED ENTRIES MANAGER */}
      {activeTab === 'entries' && (
        <section className={`${CARD_CLS} overflow-hidden`}>
          <div className="p-6 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <ClipboardList className="h-5 w-5 text-cyan-700" />
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">Registered Entries Manager</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Filter, edit, or withdraw your team&apos;s program applications before registration closes.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                {(['All', 'Individual', 'Group'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setEntryTypeFilter(t)}
                    className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                      entryTypeFilter === t
                        ? 'bg-cyan-700 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div className="relative w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={entrySearch}
                  onChange={(e) => setEntrySearch(e.target.value)}
                  placeholder="Search candidate or program..."
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                  <th className="py-3 px-6 font-medium">Program</th>
                  <th className="py-3 px-4 font-medium">Type</th>
                  <th className="py-3 px-4 font-medium">Candidate(s)</th>
                  <th className="py-3 px-4 font-medium">Chest No.</th>
                  <th className="py-3 px-6 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 text-sm">
                {filteredEntries.map((reg) => {
                  const prog = programs.find((p) => p.id === reg.programId);
                  const canModify = prog?.registrationOpen ?? false;
                  return (
                    <tr key={reg.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-6 font-medium text-slate-900">
                        <div>{prog?.name || 'Program'}</div>
                        <div className="text-xs text-slate-500">
                          {prog?.category} · {prog?.stage} · {prog?.scheduleTime}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <span
                          className={
                            reg.itemType === 'Individual'
                              ? 'text-cyan-700 font-semibold'
                              : 'text-amber-700 font-semibold'
                          }
                        >
                          {reg.itemType}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-800">{reg.candidateNames.join(', ')}</td>
                      <td className="py-3.5 px-4 font-mono-num text-xs text-cyan-700 font-medium">
                        {reg.chestNumbers.join(', ')}
                      </td>
                      <td className="py-3.5 px-6 text-right space-x-2">
                        {canModify ? (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditingRegistration(reg.id)}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              <Edit3 className="h-3 w-3" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteRegistration(reg.id);
                                notify(`Withdrew entry from ${prog?.name || 'program'}.`, 'info');
                              }}
                              className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs text-rose-700 hover:bg-rose-100 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" /> Withdraw
                            </button>
                          </>
                        ) : (
                          <span className="text-xs text-slate-400">Locked (Closed)</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filteredEntries.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                      No registered entries match your filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: LEADER PROFILE, TEAM ROSTER & PUBLISHED RESULTS */}
      {activeTab === 'profile' && (
        <div className="space-y-6">
          {/* Editable Team Leader Profile & House Info */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={handleSaveProfile} className={`lg:col-span-7 ${CARD_CLS} p-6 space-y-4`}>
              <div className="border-b border-slate-200 pb-4">
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Team Leader Profile &amp; House Identity
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Update your displayed leader name and official team motto shown on public standings.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="leader-display-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Leader Display Name
                  </label>
                  <input
                    id="leader-display-name"
                    type="text"
                    required
                    maxLength={80}
                    value={profileForm.leaderName}
                    onChange={(e) => setProfileForm({ ...profileForm, leaderName: e.target.value })}
                    className={`w-full ${INPUT_CLS}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1.5">
                    Account Email (Managed by Admin)
                  </label>
                  <input
                    type="text"
                    disabled
                    value={session?.email || ''}
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2 text-sm font-mono text-slate-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="team-motto-input" className="block text-xs font-medium text-slate-700 mb-1.5">
                    House Motto
                  </label>
                  <input
                    id="team-motto-input"
                    type="text"
                    maxLength={140}
                    placeholder="Enter house motto..."
                    value={profileForm.motto}
                    onChange={(e) => setProfileForm({ ...profileForm, motto: e.target.value })}
                    className={`w-full ${INPUT_CLS}`}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-700 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-800 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{savingProfile ? 'Saving Profile...' : 'Save Profile Changes'}</span>
              </button>
            </form>

            {/* Medal & Grade Tally Card */}
            <div className={`lg:col-span-5 ${CARD_CLS} p-6 space-y-4`}>
              <div className="border-b border-slate-200 pb-4 flex items-center justify-between">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900">House Score Summary</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Live podium and grade counts</p>
                </div>
                <Award className="h-5 w-5 text-amber-600" />
              </div>

              <dl className="divide-y divide-slate-200 text-sm">
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-600">Gold / Silver / Bronze</dt>
                  <dd className="font-mono-num font-semibold text-slate-900">
                    <span className="text-amber-700">{myStanding?.goldCount || 0}G</span> ·{' '}
                    <span>{myStanding?.silverCount || 0}S</span> ·{' '}
                    <span>{myStanding?.bronzeCount || 0}B</span>
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-600">Grade A / Grade B Tally</dt>
                  <dd className="font-mono-num font-semibold text-slate-900">
                    <span className="text-emerald-700">{myStanding?.gradeACount || 0} A</span> ·{' '}
                    <span className="text-cyan-700">{myStanding?.gradeBCount || 0} B</span>
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-600">Individual Points</dt>
                  <dd className="font-mono-num font-semibold text-cyan-700">
                    {myStanding?.individualPoints || 0} pts
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-600">Group Points</dt>
                  <dd className="font-mono-num font-semibold text-amber-700">
                    {myStanding?.groupPoints || 0} pts
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {/* Searchable Team Roster & Quotas Table */}
          <div className={`${CARD_CLS} overflow-hidden`}>
            <div className="p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Users className="h-5 w-5 text-cyan-700" />
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    {myTeam.name} Roster &amp; Participation Quotas ({myCandidates.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Inspect each candidate&apos;s remaining Individual/Group slots and Individual Champion points.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative w-52">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={rosterSearch}
                    onChange={(e) => setRosterSearch(e.target.value)}
                    placeholder="Search name or chest..."
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <select
                  value={rosterSectionFilter}
                  onChange={(e) => setRosterSectionFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-cyan-600 focus:outline-none"
                >
                  <option value="All">All Sections</option>
                  {settings.sections.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                    <th className="py-3 px-6 font-medium">Chest No.</th>
                    <th className="py-3 px-4 font-medium">Candidate</th>
                    <th className="py-3 px-4 font-medium">Section</th>
                    <th className="py-3 px-4 font-medium text-center">Individual Quota</th>
                    <th className="py-3 px-4 font-medium text-center">Group Quota</th>
                    <th className="py-3 px-6 font-medium text-right">Individual Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 text-sm">
                  {filteredRoster.map((cand) => {
                    const counts = getCandidateRegistrationCounts(cand.id, registrations);
                    const champRow = individualStandings.find((s) => s.candidate.id === cand.id);
                    return (
                      <tr key={cand.id} className="hover:bg-slate-50">
                        <td className="py-3 px-6 font-mono-num text-xs font-semibold text-cyan-700">
                          {cand.chestNumber}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900">{cand.name}</td>
                        <td className="py-3 px-4 text-xs text-slate-600">{cand.section}</td>
                        <td className="py-3 px-4 text-center font-mono-num text-xs">
                          <span
                            className={
                              counts.individualCount >= settings.maxIndividualItems
                                ? 'font-semibold text-amber-700'
                                : 'text-slate-700'
                            }
                          >
                            {counts.individualCount}/{settings.maxIndividualItems}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center font-mono-num text-xs">
                          <span
                            className={
                              counts.groupCount >= settings.maxGroupItems
                                ? 'font-semibold text-amber-700'
                                : 'text-slate-700'
                            }
                          >
                            {counts.groupCount}/{settings.maxGroupItems}
                          </span>
                        </td>
                        <td className="py-3 px-6 text-right font-mono-num font-semibold text-slate-900">
                          {champRow ? `${champRow.totalIndividualPoints} pts` : '0 pts'}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredRoster.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
                        No candidates match this filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Published Team Results */}
          <div className={`${CARD_CLS} overflow-hidden`}>
            <div className="p-6 border-b border-slate-200">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Published Scoring Results for {myTeam.name} ({myTeamResults.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Every declared podium and grade entry contributing to your house scoreboard.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                    <th className="py-3 px-6 font-medium">Program</th>
                    <th className="py-3 px-4 font-medium">Candidate(s)</th>
                    <th className="py-3 px-4 font-medium">Outcome</th>
                    <th className="py-3 px-6 font-medium text-right">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 text-sm">
                  {myTeamResults.map((item) => (
                    <tr key={item.resultId} className="hover:bg-slate-50">
                      <td className="py-3 px-6">
                        <div className="font-medium text-slate-900">{item.programName}</div>
                        <div className="text-xs text-slate-500">
                          {item.category} · {item.itemType}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-800">{item.candidateNames.join(', ')}</div>
                        <div className="font-mono-num text-xs text-cyan-700">
                          {item.chestNumbers.join(', ')}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        {item.position > 0
                          ? `${item.position}${item.position === 1 ? 'st' : item.position === 2 ? 'nd' : 'rd'} Place`
                          : 'Grade Award'}
                        {item.grade !== 'None' ? ` · Grade ${item.grade}` : ''}
                      </td>
                      <td className="py-3 px-6 text-right font-mono-num">
                        <span className="text-xs text-slate-500">
                          {item.positionPoints} + {item.gradePoints} ={' '}
                        </span>
                        <span className="font-bold text-amber-700">{item.totalPoints}</span>
                      </td>
                    </tr>
                  ))}
                  {myTeamResults.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-sm text-slate-500">
                        No published results for {myTeam.name} yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: TEAM MEDIA GALLERY SUBMISSION */}
      {activeTab === 'photos' && (
        <section className={`${CARD_CLS} p-6 sm:p-8 space-y-6`}>
          <div className="flex items-center gap-2.5 border-b border-slate-200 pb-4">
            <ImageIcon className="h-5 w-5 text-cyan-700" />
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">Submit Team Event Photos</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Photos uploaded by Team Leaders enter the Admin moderation queue before appearing in the public gallery.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmitPhoto} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              placeholder="Photo Title"
              value={photoForm.title}
              onChange={(e) => setPhotoForm({ ...photoForm, title: e.target.value })}
              className={INPUT_CLS}
            />
            <select
              value={photoForm.eventCategory}
              onChange={(e) => setPhotoForm({ ...photoForm, eventCategory: e.target.value as GalleryCategory })}
              className={INPUT_CLS}
            >
              {galleryCategoryOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <input
              ref={photoFileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoFile}
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-600 file:mr-2 file:rounded file:border-0 file:bg-cyan-50 file:px-2 file:py-1 file:text-xs file:font-semibold file:text-cyan-800"
            />
            <input
              type="text"
              placeholder="Or paste Image URL"
              value={photoForm.imageUrl}
              onChange={(e) => setPhotoForm({ ...photoForm, imageUrl: e.target.value })}
              className={INPUT_CLS}
            />
            <input
              type="text"
              placeholder="Caption & event details"
              value={photoForm.caption}
              onChange={(e) => setPhotoForm({ ...photoForm, caption: e.target.value })}
              className={`md:col-span-2 lg:col-span-3 ${INPUT_CLS}`}
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-700 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-800 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Submit Photo</span>
            </button>
          </form>

          {myUploadedPhotos.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
              {myUploadedPhotos.map((p) => (
                <div
                  key={p.id}
                  className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {brokenImages[p.id] ? (
                      <div className="h-14 w-16 rounded shrink-0 bg-slate-200 flex items-center justify-center text-slate-400">
                        <ImageIcon className="h-5 w-5" />
                      </div>
                    ) : (
                      <img
                        src={p.imageUrl}
                        alt={p.title}
                        referrerPolicy="no-referrer"
                        onError={() => setBrokenImages((prev) => ({ ...prev, [p.id]: true }))}
                        className="h-14 w-16 rounded object-cover shrink-0 bg-slate-200"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{p.title}</p>
                      <p className="text-xs mt-0.5">
                        <span className="text-slate-500">{p.eventCategory} · </span>
                        <span
                          className={
                            p.status === 'approved'
                              ? 'text-emerald-700 font-semibold'
                              : p.status === 'pending'
                              ? 'text-amber-700 font-semibold'
                              : 'text-rose-700 font-semibold'
                          }
                        >
                          {p.status === 'pending' ? 'Pending Approval' : p.status}
                        </span>
                      </p>
                    </div>
                  </div>
                  {p.status === 'pending' && (
                    <button
                      type="button"
                      title="Withdraw pending photo"
                      onClick={async () => {
                        await deleteGalleryPhoto(p.id);
                        notify(`Withdrew "${p.title}" from moderation queue.`, 'info');
                      }}
                      className="rounded border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100 cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500 text-center py-6">
              No photos uploaded by {myTeam.name} yet.
            </p>
          )}
        </section>
      )}
        </TabPanelTransition>
      </AnimatePresence>
    </div>
  );
}
