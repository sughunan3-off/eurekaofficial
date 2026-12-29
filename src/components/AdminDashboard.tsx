import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  CalendarDays,
  Check,
  Clock,
  CloudUpload,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Globe,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  Plus,
  Printer,
  Search,
  Settings,
  ShieldCheck,
  Tag,
  Trash2,
  Trophy,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useFestival } from '../context/FestivalContext';
import { useToast } from '../context/ToastContext';
import { EUREKA_PROGRAMS } from '../data/seedData';
import { downloadProgrammeCertificatePdf } from '../lib/certificatePdf';
import { AdminResultsEngine } from './AdminResultsEngine';
import { AdminResultsPrintSheet } from './AdminResultsPrintSheet';
import { AdminScheduleManager } from './AdminScheduleManager';
import { AdminPrintLists } from './AdminPrintLists';
import { AdminContestantsManager } from './AdminContestantsManager';
import { AdminStandingsPrint } from './AdminStandingsPrint';
import { AnimatedNumber, MOTION_EASE, SPRING_SNAPPY, TabPanelTransition } from './MotionPrimitives';
import type {
  CandidateSection,
  GalleryCategory,
  GalleryStatus,
  ItemType,
  ProgramCategory,
} from '../types/festival';

type AdminTab =
  | 'overview'
  | 'accounts'
  | 'teams'
  | 'programs'
  | 'contestants'
  | 'schedule'
  | 'categories'
  | 'results'
  | 'gallery'
  | 'settings';

const INPUT_CLS =
  'rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:outline-none';
const CARD_CLS = 'rounded-xl border border-slate-200 bg-white shadow-xs';

function toDatetimeLocalValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocalValue(val: string): string | null {
  if (!val) return null;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function formatCountdownSummary(iso: string): { isLive: boolean; label: string; formattedDate: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { isLive: true, label: 'Invalid date selected', formattedDate: '—' };
  }
  const formattedDate = d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const diff = d.getTime() - Date.now();
  if (diff <= 0) {
    return { isLive: true, label: 'Live Now (Countdown shows 00:00:00:00)', formattedDate };
  }
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  return {
    isLive: false,
    label: `${days}d ${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m remaining`,
    formattedDate,
  };
}

export function AdminDashboard() {
  const {
    session,
    cloudSynced,
    hasLocalEdits,
    isSeeding,
    seedCloudDatabase,
    uploadMediaFile,
    settings,
    teams,
    candidates,
    programs,
    registrations,
    adminResults: results,
    gallery,
    accounts,
    schedules,
    saveSettings,
    addCategory,
    renameCategory,
    deleteCategory,
    addSection,
    renameSection,
    deleteSection,
    createTeam,
    updateTeam,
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
    createGalleryPhoto,
    moderateGalleryPhoto,
    deleteGalleryPhoto,
  } = useFestival();
  const { notify } = useToast();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [resultsSubTab, setResultsSubTab] = useState<'adjudicate' | 'print' | 'standings'>('adjudicate');
  const [teamsSubTab, setTeamsSubTab] = useState<'manage' | 'print'>('manage');
  const [programsSubTab, setProgramsSubTab] = useState<'manage' | 'print'>('manage');
  const [togglingVisibility, setTogglingVisibility] = useState<'hidePublicDashboard' | 'hidePublicResults' | null>(null);

  // --- Accounts State ---
  const [accForm, setAccForm] = useState({
    id: '',
    email: '',
    displayName: '',
    role: 'team_leader' as 'admin' | 'team_leader',
    teamId: teams[0]?.id || '',
    demoPassword: '',
  });

  // --- Teams & Candidates State ---
  const [teamForm, setTeamForm] = useState({
    id: '',
    name: '',
    code: '',
    motto: '',
    accentColor: '#0E7490',
    leaderName: '',
  });
  const [candForm, setCandForm] = useState({
    id: '',
    name: '',
    chestNumber: '',
    teamId: teams[0]?.id || '',
    section: (settings.sections[0] || 'Senior') as CandidateSection,
  });
  const [bulkTeamId, setBulkTeamId] = useState(teams[0]?.id || '');
  const [bulkText, setBulkText] = useState('');
  const [candSearch, setCandSearch] = useState('');
  const [candTeamFilter, setCandTeamFilter] = useState('All');

  // --- Programs State ---
  const [progForm, setProgForm] = useState({
    id: '',
    name: '',
    category: (settings.categories[0] || 'Science') as ProgramCategory,
    section: (settings.sections.find((s) => s.toLowerCase() === 'junior') || settings.sections[0] || 'General') as CandidateSection,
    itemType: 'Individual' as ItemType,
    stage: '',
    scheduleTime: '',
    maxParticipantsPerTeam: 2,
    groupSize: 1,
    registrationOpen: true,
  });
  const [progSearch, setProgSearch] = useState('');
  const [progCatFilter, setProgCatFilter] = useState<ProgramCategory | 'All'>('All');
  const [progSectionFilter, setProgSectionFilter] = useState<CandidateSection | 'All'>('All');
  const [importingEureka, setImportingEureka] = useState(false);

  const missingEurekaCount = useMemo(() => {
    const keyOf = (p: { section?: string; name: string }) =>
      `${(p.section || 'General').trim().toLowerCase()}::${p.name.trim().toLowerCase()}`;
    const existingByKey = new Map(programs.map((p) => [keyOf(p), p]));
    let missing = 0;
    for (const ep of EUREKA_PROGRAMS) {
      const match = existingByKey.get(keyOf(ep));
      if (
        !match ||
        match.category !== ep.category ||
        match.itemType !== ep.itemType ||
        match.maxParticipantsPerTeam !== ep.maxParticipantsPerTeam ||
        match.groupSize !== ep.groupSize ||
        match.stage !== ep.stage ||
        match.scheduleTime !== ep.scheduleTime
      ) {
        missing += 1;
      }
    }
    return missing;
  }, [programs]);

  const handleImportEurekaPrograms = async (replaceExisting: boolean) => {
    setImportingEureka(true);
    try {
      const count = await importEurekaPrograms(replaceExisting);
      notify(
        replaceExisting
          ? `Replaced programme list with all ${count} EUREKA programmes (Junior, Senior & General).`
          : `Synced all ${count} EUREKA programmes (Junior, Senior & General).`,
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not import EUREKA programmes.', 'error');
    } finally {
      setImportingEureka(false);
    }
  };

  // --- Categories & Sections Manager State ---
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [editCategoryValue, setEditCategoryValue] = useState('');
  const [deletingCategory, setDeletingCategory] = useState<string | null>(null);
  const [deleteCatFallback, setDeleteCatFallback] = useState<string>('');

  const [newSectionName, setNewSectionName] = useState('');
  const [editingSection, setEditingSection] = useState<string | null>(null);
  const [editSectionValue, setEditSectionValue] = useState('');
  const [deletingSection, setDeletingSection] = useState<string | null>(null);
  const [deleteSecFallback, setDeleteSecFallback] = useState<string>('');

  // --- Gallery State ---
  const [galForm, setGalForm] = useState({
    title: '',
    caption: '',
    imageUrl: '',
    eventCategory: (settings.categories[0] || 'Science') as GalleryCategory,
    teamId: '',
  });
  const [galStatusFilter, setGalStatusFilter] = useState<GalleryStatus | 'all'>('all');

  // --- Settings State ---
  const [settingsDraft, setSettingsDraft] = useState(() => ({ ...settings }));

  // Keep settingsDraft hydrated whenever live settings finish loading or update
  useEffect(() => {
    setSettingsDraft({ ...settings });
  }, [settings]);

  // Keep form defaults synced whenever categories/sections change
  useEffect(() => {
    if (settings.categories.length > 0) {
      setProgForm((prev) =>
        settings.categories.includes(prev.category) ? prev : { ...prev, category: settings.categories[0] }
      );
      setGalForm((prev) =>
        prev.eventCategory === 'General' || settings.categories.includes(prev.eventCategory)
          ? prev
          : { ...prev, eventCategory: settings.categories[0] }
      );
      if (progCatFilter !== 'All' && !settings.categories.includes(progCatFilter)) {
        setProgCatFilter('All');
      }
    }
  }, [settings.categories, progCatFilter]);

  useEffect(() => {
    if (settings.sections.length > 0) {
      setCandForm((prev) =>
        settings.sections.includes(prev.section) ? prev : { ...prev, section: settings.sections[0] }
      );
      setProgForm((prev) =>
        settings.sections.includes(prev.section) ? prev : { ...prev, section: settings.sections[0] }
      );
      if (progSectionFilter !== 'All' && !settings.sections.includes(progSectionFilter)) {
        setProgSectionFilter('All');
      }
    }
  }, [settings.sections, progSectionFilter]);

  const pendingPhotosCount = useMemo(
    () => gallery.filter((g) => g.status === 'pending').length,
    [gallery]
  );

  const filteredCandidates = useMemo(() => {
    const q = candSearch.trim().toLowerCase();
    return candidates.filter((c) => {
      if (candTeamFilter !== 'All' && c.teamId !== candTeamFilter) return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.chestNumber.toLowerCase().includes(q);
    });
  }, [candidates, candSearch, candTeamFilter]);

  const filteredPrograms = useMemo(() => {
    const q = progSearch.trim().toLowerCase();
    const sectionOrder = (sec?: string) => {
      const s = (sec || 'General').toLowerCase();
      if (s === 'junior') return 0;
      if (s === 'senior') return 1;
      if (s === 'general') return 2;
      return 3;
    };
    return programs
      .filter((p) => {
        if (progCatFilter !== 'All' && p.category !== progCatFilter) return false;
        if (progSectionFilter !== 'All' && (p.section || 'General') !== progSectionFilter) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.stage.toLowerCase().includes(q) ||
          (p.section || 'General').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => sectionOrder(a.section) - sectionOrder(b.section) || a.name.localeCompare(b.name));
  }, [programs, progSearch, progCatFilter, progSectionFilter]);

  const filteredGallery = useMemo(() => {
    if (galStatusFilter === 'all') return gallery;
    return gallery.filter((g) => g.status === galStatusFilter);
  }, [gallery, galStatusFilter]);

  const galleryCategoryOptions = useMemo(() => {
    const base = [...settings.categories];
    if (!base.includes('General')) base.push('General');
    return base;
  }, [settings.categories]);

  const generateNextChest = (teamId: string) => {
    const team = teams.find((t) => t.id === teamId);
    const prefix = team?.code || 'CH';
    let num = 101 + candidates.filter((c) => c.teamId === teamId).length;
    while (candidates.some((c) => c.chestNumber === `${prefix}-${num}`)) {
      num += 1;
    }
    return `${prefix}-${num}`;
  };

  const navTabs: { id: AdminTab; label: string; icon: typeof LayoutDashboard; count?: number }[] = [
    { id: 'overview', label: 'Analytics Overview', icon: LayoutDashboard },
    { id: 'accounts', label: 'Users & Leaders', icon: ShieldCheck, count: accounts.length },
    { id: 'teams', label: 'Teams & Roster', icon: Users, count: candidates.length },
    { id: 'programs', label: 'Programs & Rules', icon: Layers, count: programs.length },
    { id: 'contestants', label: 'Contestants & Entries', icon: UserCheck, count: registrations.length },
    { id: 'schedule', label: 'Schedule & Print', icon: CalendarDays, count: schedules.length },
    { id: 'categories', label: 'Categories & Sections', icon: Tag, count: settings.categories.length },
    { id: 'results', label: 'Results Engine', icon: Award, count: results.length },
    { id: 'gallery', label: 'Gallery Moderation', icon: ImageIcon, count: pendingPhotosCount || undefined },
    { id: 'settings', label: 'Scoring & Settings', icon: Settings },
  ];

  // Handlers
  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await upsertManagedAccount({
        id: accForm.id || undefined,
        email: accForm.email,
        displayName: accForm.displayName,
        role: accForm.role,
        teamId: accForm.role === 'team_leader' ? accForm.teamId || teams[0]?.id || '' : '',
        demoPassword: accForm.demoPassword || undefined,
      });
      notify(accForm.id ? 'User account updated.' : 'User account created and assigned.', 'success');
      setAccForm({ id: '', email: '', displayName: '', role: 'team_leader', teamId: teams[0]?.id || '', demoPassword: '' });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save user account.', 'error');
    }
  };

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (teamForm.id) {
        await updateTeam(teamForm.id, teamForm);
        notify(`Updated team ${teamForm.name}.`, 'success');
      } else {
        await createTeam(teamForm);
        notify(`Created team ${teamForm.name}.`, 'success');
      }
      setTeamForm({ id: '', name: '', code: '', motto: '', accentColor: '#0E7490', leaderName: '' });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save team.', 'error');
    }
  };

  const handleAddCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetTeam = candForm.teamId || teams[0]?.id || '';
    if (!targetTeam) {
      notify('Create a team before adding candidates.', 'warning');
      return;
    }
    const chest = candForm.chestNumber.trim() || generateNextChest(targetTeam);
    try {
      if (candForm.id) {
        await updateCandidate(candForm.id, {
          name: candForm.name,
          chestNumber: chest,
          teamId: targetTeam,
          section: candForm.section,
        });
        notify(`Updated candidate ${candForm.name} (${chest}).`, 'success');
      } else {
        await createCandidate({
          name: candForm.name,
          chestNumber: chest,
          teamId: targetTeam,
          section: candForm.section,
        });
        notify(`Candidate ${candForm.name} (${chest}) added to roster.`, 'success');
      }
      setCandForm({ id: '', name: '', chestNumber: '', teamId: targetTeam, section: candForm.section });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save candidate.', 'error');
    }
  };

  const handleBulkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetTeam = bulkTeamId || teams[0]?.id || '';
    const defaultSection = settings.sections[0] || 'Senior';
    const rows = bulkText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [namePart, secPart] = line.split(',').map((s) => s.trim());
        const matched = secPart
          ? settings.sections.find((s) => s.toLowerCase() === secPart.toLowerCase())
          : undefined;
        return { name: namePart || '', section: matched || defaultSection };
      })
      .filter((r) => r.name.length > 0);

    if (rows.length === 0) {
      notify('Enter at least one candidate name per line.', 'warning');
      return;
    }
    try {
      const count = await bulkImportCandidates(targetTeam, rows);
      notify(`Bulk imported ${count} candidates with auto-generated chest numbers.`, 'success');
      setBulkText('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Bulk import failed.', 'error');
    }
  };

  const handleSaveProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (progForm.id) {
        await updateProgram(progForm.id, progForm);
        notify(`Program "${progForm.name}" updated.`, 'success');
      } else {
        await createProgram(progForm);
        notify(`Program "${progForm.name}" created.`, 'success');
      }
      setProgForm({
        id: '',
        name: '',
        category: settings.categories[0] || 'Science',
        section: settings.sections.find((s) => s.toLowerCase() === 'junior') || settings.sections[0] || 'General',
        itemType: 'Individual',
        stage: '',
        scheduleTime: '',
        maxParticipantsPerTeam: 2,
        groupSize: 1,
        registrationOpen: true,
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save program.', 'error');
    }
  };

  // --- Category CRUD Handlers ---
  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addCategory(newCategoryName);
      notify(`Category "${newCategoryName.trim()}" added.`, 'success');
      setNewCategoryName('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to add category.', 'error');
    }
  };

  const handleRenameCategory = async (oldName: string) => {
    try {
      await renameCategory(oldName, editCategoryValue);
      notify(`Renamed category "${oldName}" to "${editCategoryValue.trim()}" across all linked records.`, 'success');
      setEditingCategory(null);
      setEditCategoryValue('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to rename category.', 'error');
    }
  };

  const handleConfirmDeleteCategory = async (cat: string) => {
    const others = settings.categories.filter((c) => c !== cat);
    const fallback = deleteCatFallback && others.includes(deleteCatFallback) ? deleteCatFallback : others[0];
    if (!fallback) {
      notify('At least one category must remain.', 'warning');
      return;
    }
    try {
      await deleteCategory(cat, fallback);
      notify(`Deleted "${cat}". Linked items were reassigned to "${fallback}".`, 'info');
      setDeletingCategory(null);
      setDeleteCatFallback('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to delete category.', 'error');
    }
  };

  // --- Section CRUD Handlers ---
  const handleAddSection = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addSection(newSectionName);
      notify(`Section "${newSectionName.trim()}" added.`, 'success');
      setNewSectionName('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to add section.', 'error');
    }
  };

  const handleRenameSection = async (oldName: string) => {
    try {
      await renameSection(oldName, editSectionValue);
      notify(`Renamed section "${oldName}" to "${editSectionValue.trim()}" across all candidates.`, 'success');
      setEditingSection(null);
      setEditSectionValue('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to rename section.', 'error');
    }
  };

  const handleConfirmDeleteSection = async (sec: string) => {
    const others = settings.sections.filter((s) => s !== sec);
    const fallback = deleteSecFallback && others.includes(deleteSecFallback) ? deleteSecFallback : others[0];
    if (!fallback) {
      notify('At least one candidate section must remain.', 'warning');
      return;
    }
    try {
      await deleteSection(sec, fallback);
      notify(`Deleted section "${sec}". Linked candidates moved to "${fallback}".`, 'info');
      setDeletingSection(null);
      setDeleteSecFallback('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to delete section.', 'error');
    }
  };

  const [downloadingSampleCert, setDownloadingSampleCert] = useState(false);

  const handleLogoFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadMediaFile(file, 'branding');
      setSettingsDraft((prev) => ({ ...prev, logoUrl: url }));
      notify('Logo image ready. Click "Apply Logo Immediately" or save settings to publish.', 'info');
    } catch {
      notify('Logo upload failed. You may paste a hosted logo image URL instead.', 'warning');
    }
  };

  const handleCertLogoFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadMediaFile(file, 'branding');
      setSettingsDraft((prev) => ({ ...prev, certLogoUrl: url }));
      notify('Certificate logo image ready. Save certificate details to apply.', 'info');
    } catch {
      notify('Certificate logo upload failed. You may paste a hosted image URL instead.', 'warning');
    }
  };

  const handleSiteIconFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadMediaFile(file, 'branding');
      setSettingsDraft((prev) => ({ ...prev, siteIconUrl: url }));
      notify('Website icon ready. Click "Apply Website Title & Icon" or save settings to publish.', 'info');
    } catch {
      notify('Website icon upload failed. You may paste a hosted image URL instead.', 'warning');
    }
  };

  const handleDownloadSampleCert = async () => {
    if (downloadingSampleCert) return;
    setDownloadingSampleCert(true);
    try {
      await downloadProgrammeCertificatePdf({
        festName: settingsDraft.certFestName?.trim() || settingsDraft.festName,
        festMotto: settingsDraft.certMotto?.trim() || settingsDraft.tagline,
        festLogoUrl: settingsDraft.certLogoUrl?.trim() || settingsDraft.logoUrl,
        festDates: settingsDraft.certDates?.trim() || settingsDraft.dates,
        festVenue: settingsDraft.certVenue?.trim() || settingsDraft.venue,
        certTitle: settingsDraft.certTitle?.trim() || 'CERTIFICATE OF MERIT',
        certOrganizer: settingsDraft.certOrganizer?.trim() || '',
        sealText: settingsDraft.certSealText?.trim() || '',
        signatureLabel: settingsDraft.certSignatureLabel?.trim() || 'Controller of the Fest',
        candidateName: candidates[0]?.name || 'Aarav Menon',
        chestNumber: candidates[0]?.chestNumber || 'PH-101',
        teamName: teams[0]?.name || 'Photon Collective',
        section: candidates[0]?.section || settings.sections[0] || 'Senior',
        programName: programs[0]?.name || 'Classical Recitation',
        category: programs[0]?.category || settings.categories[0] || 'Arts',
        position: 1,
        grade: 'A',
        points: 8,
      });
      notify('Sample Certificate of Merit downloaded.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to generate sample certificate.', 'error');
    } finally {
      setDownloadingSampleCert(false);
    }
  };

  const handleGalleryFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadMediaFile(file, 'gallery');
      setGalForm((prev) => ({ ...prev, imageUrl: url }));
      notify('Image ready for upload.', 'info');
    } catch {
      notify('Image upload failed. You may paste a hosted image URL.', 'warning');
    }
  };

  const handleAddGallery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!galForm.imageUrl.trim()) {
      notify('Attach an image file or provide an image URL.', 'warning');
      return;
    }
    const team = teams.find((t) => t.id === galForm.teamId);
    try {
      await createGalleryPhoto({
        title: galForm.title,
        caption: galForm.caption,
        imageUrl: galForm.imageUrl,
        eventCategory: galForm.eventCategory,
        teamId: galForm.teamId,
        teamName: team?.name || 'Central Committee',
      });
      notify('Photo uploaded and published to Media Gallery!', 'success');
      setGalForm({
        title: '',
        caption: '',
        imageUrl: '',
        eventCategory: settings.categories[0] || 'Science',
        teamId: '',
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to upload photo.', 'error');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { id: _id, isPublic: _pub, updatedAt: _u, ...payload } = settingsDraft;
      await saveSettings({
        ...payload,
        categories: settings.categories,
        sections: settings.sections,
        hidePublicDashboard: Boolean(settingsDraft.hidePublicDashboard),
        hidePublicResults: Boolean(settingsDraft.hidePublicResults),
      });
      notify('Scoring rules and festival settings saved. Standings recalculated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    }
  };

  const handleTogglePublicVisibility = async (field: 'hidePublicDashboard' | 'hidePublicResults') => {
    const nextHidden = !Boolean(settings[field]);
    setTogglingVisibility(field);
    try {
      const { id: _id, isPublic: _pub, updatedAt: _u, ...base } = settings;
      await saveSettings({
        ...base,
        [field]: nextHidden,
      });
      setSettingsDraft((prev) => ({ ...prev, [field]: nextHidden }));
      const label = field === 'hidePublicDashboard' ? 'Live Dashboard' : 'Results Portal';
      notify(
        nextHidden
          ? `${label} is now HIDDEN from public visitors (still accessible to Admin).`
          : `${label} is now PUBLICLY VISIBLE to all visitors.`,
        nextHidden ? 'info' : 'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update public visibility.', 'error');
    } finally {
      setTogglingVisibility(null);
    }
  };

  return (
    <div className="relative z-10 mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 pt-6 pb-20">
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Sidebar Navigation */}
        <aside className="no-print w-full lg:w-64 shrink-0 rounded-xl border border-slate-200 bg-white/95 p-4 shadow-xs backdrop-blur-md lg:sticky lg:top-20">
          <div className="border-b border-slate-200 pb-4 mb-3 px-2">
            <p className="text-xs font-semibold text-amber-700">Admin Console</p>
            <h1 className="font-display text-lg font-bold text-slate-900 truncate mt-0.5">
              {session?.displayName || 'Administrator'}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {session?.email || 'Live Cloud Firestore'}
            </p>
          </div>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0">
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <motion.button
                  key={tab.id}
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    setActiveTab(tab.id);
                    if (tab.id === 'settings') setSettingsDraft({ ...settings });
                  }}
                  className={`relative flex items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'text-cyan-900 border border-cyan-200'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="admin-sidebar-pill"
                      transition={SPRING_SNAPPY}
                      className="liquid-glass-pill-white absolute inset-0 rounded-lg bg-cyan-50/90"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-2.5">
                    <Icon className={`h-4 w-4 ${isActive ? 'text-cyan-700' : 'text-slate-400'}`} />
                    <span>{tab.label}</span>
                  </span>
                  {tab.count !== undefined && (
                    <span className={`relative z-10 font-mono-num text-xs ${isActive ? 'text-cyan-700 font-semibold' : 'text-slate-400'}`}>
                      {tab.count}
                    </span>
                  )}
                </motion.button>
              );
            })}
          </nav>
        </aside>

        {/* Main Admin Workspace */}
        <main className="flex-1 min-w-0 w-full space-y-6">

          {/* Cloud Seed / Publish Local Edits Action Banner */}
          {session?.mode === 'firebase' && (!cloudSynced || hasLocalEdits) && (
            <div className="no-print rounded-xl border border-cyan-200 bg-cyan-50/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  {hasLocalEdits
                    ? 'Publish Unsynced Local Changes to Cloud Firestore'
                    : 'Initialize Live Firestore Database'}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {hasLocalEdits
                    ? 'You have edits saved locally from an earlier browser session. Click below to push them to Live Cloud Firestore so all visitors see your updates.'
                    : 'Your Firestore project is provisioned and currently empty. Sync the Kalakkam 2026 starter dataset to Firestore with one click so all edits persist globally.'}
                </p>
              </div>
              <button
                type="button"
                disabled={isSeeding}
                onClick={async () => {
                  try {
                    await seedCloudDatabase();
                    notify('All data synced to Live Cloud Firestore!', 'success');
                  } catch (err) {
                    notify(err instanceof Error ? err.message : 'Cloud sync failed.', 'error');
                  }
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-cyan-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <CloudUpload className="h-4 w-4" />
                <span>
                  {isSeeding
                    ? 'Syncing to Firestore...'
                    : hasLocalEdits
                      ? 'Publish Local Edits to Cloud'
                      : 'Sync Starter Data to Firestore'}
                </span>
              </button>
            </div>
          )}

          <AnimatePresence mode="wait" initial={false}>
            <TabPanelTransition key={activeTab} className="space-y-6">
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900">Analytics Overview</h2>
                <p className="text-sm text-slate-500 mt-1">
                  Live operational summary of teams, rosters, program registrations, and published results.
                </p>
              </div>

              <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                {[
                  { label: 'Total Teams', value: teams.length, sub: `${accounts.filter((a) => a.role === 'team_leader').length} assigned leaders` },
                  { label: 'Total Candidates', value: candidates.length, sub: `${registrations.length} active entries` },
                  { label: 'Total Programs', value: programs.length, sub: `${settings.categories.length} categories · ${programs.filter((p) => p.registrationOpen).length} open` },
                  { label: 'Published Results', value: results.length, sub: `${pendingPhotosCount} photos awaiting moderation` },
                ].map((kpi, idx) => (
                  <motion.div
                    key={kpi.label}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.26, delay: idx * 0.04, ease: MOTION_EASE }}
                    whileHover={{ y: -2, transition: { duration: 0.14 } }}
                    className={`${CARD_CLS} p-5 transition-shadow hover:shadow-md hover:shadow-slate-900/5`}
                  >
                    <p className="text-xs text-slate-500">{kpi.label}</p>
                    <p className="mt-1.5 font-mono-num text-3xl font-bold text-slate-900">
                      <AnimatedNumber value={kpi.value} />
                    </p>
                    <p className="mt-1 text-xs text-slate-500">{kpi.sub}</p>
                  </motion.div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className={`${CARD_CLS} p-6 space-y-4`}>
                  <h3 className="font-display text-lg font-semibold text-slate-900">Active Participation &amp; Scoring Rules</h3>
                  <dl className="divide-y divide-slate-200 text-sm">
                    <div className="py-2.5 flex justify-between">
                      <dt className="text-slate-600">Max Individual Items / Candidate</dt>
                      <dd className="font-mono-num font-semibold text-cyan-700">{settings.maxIndividualItems}</dd>
                    </div>
                    <div className="py-2.5 flex justify-between">
                      <dt className="text-slate-600">Max Group Items / Candidate</dt>
                      <dd className="font-mono-num font-semibold text-amber-700">{settings.maxGroupItems}</dd>
                    </div>
                    <div className="py-2.5 flex justify-between">
                      <dt className="text-slate-600">Individual Scoring (1st/2nd/3rd · A/B)</dt>
                      <dd className="font-mono-num font-medium text-slate-900">
                        {settings.individualPos1}/{settings.individualPos2}/{settings.individualPos3} · {settings.individualGradeA}/{settings.individualGradeB}
                      </dd>
                    </div>
                    <div className="py-2.5 flex justify-between">
                      <dt className="text-slate-600">Group Scoring (1st/2nd/3rd · A/B)</dt>
                      <dd className="font-mono-num font-medium text-slate-900">
                        {settings.groupPos1}/{settings.groupPos2}/{settings.groupPos3} · {settings.groupGradeA}/{settings.groupGradeB}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className={`${CARD_CLS} p-6 space-y-3`}>
                  <h3 className="font-display text-lg font-semibold text-slate-900">Quick Administration</h3>
                  <p className="text-xs text-slate-500">Jump directly into high-frequency festival workflows.</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setResultsSubTab('adjudicate');
                        setActiveTab('results');
                      }}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-medium text-slate-800 hover:border-cyan-500 hover:bg-cyan-50/40 transition-colors cursor-pointer"
                    >
                      Publish Program Result
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResultsSubTab('print');
                        setActiveTab('results');
                      }}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-medium text-slate-800 hover:border-cyan-500 hover:bg-cyan-50/40 transition-colors cursor-pointer"
                    >
                      Print B&amp;W Results PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResultsSubTab('standings');
                        setActiveTab('results');
                      }}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-medium text-slate-800 hover:border-cyan-500 hover:bg-cyan-50/40 transition-colors cursor-pointer"
                    >
                      Print Toppers &amp; Leaderboard
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSettingsDraft({ ...settings });
                        setActiveTab('settings');
                      }}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-medium text-slate-800 hover:border-cyan-500 hover:bg-cyan-50/40 transition-colors cursor-pointer"
                    >
                      Adjust Countdown Timer
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('categories')}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-medium text-slate-800 hover:border-cyan-500 hover:bg-cyan-50/40 transition-colors cursor-pointer"
                    >
                      Modify Categories ({settings.categories.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('teams')}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-medium text-slate-800 hover:border-cyan-500 hover:bg-cyan-50/40 transition-colors cursor-pointer"
                    >
                      Bulk Import Candidates
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProgramsSubTab('print');
                        setActiveTab('programs');
                      }}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-medium text-slate-800 hover:border-cyan-500 hover:bg-cyan-50/40 transition-colors cursor-pointer"
                    >
                      Print Programs List ({programs.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTeamsSubTab('print');
                        setActiveTab('teams');
                      }}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-medium text-slate-800 hover:border-cyan-500 hover:bg-cyan-50/40 transition-colors cursor-pointer"
                    >
                      Print Team Members ({candidates.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('schedule')}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-medium text-slate-800 hover:border-cyan-500 hover:bg-cyan-50/40 transition-colors cursor-pointer"
                    >
                      Upload &amp; Print Schedule ({schedules.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('gallery')}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-medium text-slate-800 hover:border-cyan-500 hover:bg-cyan-50/40 transition-colors cursor-pointer"
                    >
                      Moderate Gallery ({pendingPhotosCount})
                    </button>
                  </div>
                </div>
              </div>

              {/* Public Visibility Quick Controls */}
              <div className={`${CARD_CLS} p-6 space-y-4`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-slate-900">Public Portal Visibility</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Instantly hide or publish the Live Dashboard and Results pages for public visitors. Admins always keep preview access.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3.5">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">Public Live Dashboard</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {settings.hidePublicDashboard
                          ? 'Hidden from visitors & removed from public navigation'
                          : 'Visible to all public visitors'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={togglingVisibility === 'hidePublicDashboard'}
                      onClick={() => handleTogglePublicVisibility('hidePublicDashboard')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                        settings.hidePublicDashboard
                          ? 'bg-rose-700 text-white hover:bg-rose-800'
                          : 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      }`}
                    >
                      {settings.hidePublicDashboard ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      <span>{settings.hidePublicDashboard ? 'Hidden (Click to Show)' : 'Public (Click to Hide)'}</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3.5">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">Public Results Portal</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {settings.hidePublicResults
                          ? 'Hidden from visitors & removed from public navigation'
                          : 'Visible to all public visitors'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={togglingVisibility === 'hidePublicResults'}
                      onClick={() => handleTogglePublicVisibility('hidePublicResults')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                        settings.hidePublicResults
                          ? 'bg-rose-700 text-white hover:bg-rose-800'
                          : 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      }`}
                    >
                      {settings.hidePublicResults ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      <span>{settings.hidePublicResults ? 'Hidden (Click to Show)' : 'Public (Click to Hide)'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: USER & TEAM LEADER ACCOUNTS */}
          {activeTab === 'accounts' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900">User &amp; Team Leader Accounts</h2>
                <p className="text-sm text-slate-500 mt-1">
                  Authorize Administrator and Team Leader Firebase (Google) accounts and bind each Team Leader to their competing team.
                </p>
              </div>

              <form onSubmit={handleSaveAccount} className={`${CARD_CLS} p-6 space-y-4`}>
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    {accForm.id ? 'Edit Firebase User Account' : 'Authorize Firebase Admin / Team Leader Account'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Add the user&apos;s exact Google / Firebase email address. When they sign in with Firebase, their role and live cloud permissions activate automatically.
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <input
                    type="text"
                    required
                    placeholder="Full Name"
                    value={accForm.displayName}
                    onChange={(e) => setAccForm({ ...accForm, displayName: e.target.value })}
                    className={INPUT_CLS}
                  />
                  <input
                    type="email"
                    required
                    placeholder="Google / Firebase Email (e.g. leader@gmail.com)"
                    value={accForm.email}
                    onChange={(e) => setAccForm({ ...accForm, email: e.target.value })}
                    className={INPUT_CLS}
                  />
                  <select
                    value={accForm.role}
                    onChange={(e) => setAccForm({ ...accForm, role: e.target.value as 'admin' | 'team_leader' })}
                    className={INPUT_CLS}
                  >
                    <option value="team_leader">Team Leader</option>
                    <option value="admin">Festival Admin</option>
                  </select>
                  {accForm.role === 'team_leader' && (
                    <select
                      value={accForm.teamId}
                      onChange={(e) => setAccForm({ ...accForm, teamId: e.target.value })}
                      className={INPUT_CLS}
                    >
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          Assign Team: {t.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-lg bg-cyan-700 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-800 transition-colors cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{accForm.id ? 'Update Account' : 'Authorize Firebase Account'}</span>
                  </button>
                  {accForm.id && (
                    <button
                      type="button"
                      onClick={() =>
                        setAccForm({ id: '', email: '', displayName: '', role: 'team_leader', teamId: teams[0]?.id || '', demoPassword: '' })
                      }
                      className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <div className={`overflow-x-auto ${CARD_CLS}`}>
                <table className="w-full min-w-[700px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                      <th className="py-3 px-5 font-medium">Name</th>
                      <th className="py-3 px-4 font-medium">Firebase Email</th>
                      <th className="py-3 px-4 font-medium">Role</th>
                      <th className="py-3 px-4 font-medium">Assigned Team</th>
                      <th className="py-3 px-5 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 text-sm">
                    {accounts.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 px-5 text-center text-sm text-slate-500">
                          No additional Firebase Admin or Team Leader accounts authorized yet. Add a Team Leader&apos;s Google email above so they can sign in and manage their team.
                        </td>
                      </tr>
                    ) : (
                      accounts.map((acc) => (
                        <tr key={acc.id} className="hover:bg-slate-50">
                          <td className="py-3.5 px-5 font-medium text-slate-900">{acc.displayName}</td>
                          <td className="py-3.5 px-4 font-mono text-xs text-slate-600">{acc.email}</td>
                          <td className="py-3.5 px-4 text-xs">
                            <span className={acc.role === 'admin' ? 'text-amber-700 font-semibold' : 'text-cyan-700 font-semibold'}>
                              {acc.role === 'admin' ? 'Admin' : 'Team Leader'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600">{acc.teamName || 'Central Secretariat'}</td>
                          <td className="py-3.5 px-5 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() =>
                                setAccForm({
                                  id: acc.id,
                                  email: acc.email,
                                  displayName: acc.displayName,
                                  role: acc.role,
                                  teamId: acc.teamId || teams[0]?.id || '',
                                  demoPassword: acc.demoPassword || '',
                                })
                              }
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              <Edit3 className="h-3 w-3" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteManagedAccount(acc.id);
                                notify(`Removed account ${acc.email}.`, 'info');
                              }}
                              className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs text-rose-700 hover:bg-rose-100 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" /> Delete
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: TEAMS & CANDIDATE ROSTER + BULK IMPORT + B&W PRINT */}
          {activeTab === 'teams' && (
            <div className="space-y-6">
              <div className="no-print flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-bold text-slate-900">Teams &amp; Candidate Roster</h2>
                  <p className="text-sm text-slate-500 mt-1">
                    Manage competing houses, add or bulk-import candidates, or print a Black &amp; White A4 team members list.
                  </p>
                </div>

                <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-1 shadow-xs w-fit shrink-0">
                  <button
                    type="button"
                    onClick={() => setTeamsSubTab('manage')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      teamsSubTab === 'manage'
                        ? 'bg-cyan-700 text-white font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>Manage Roster ({candidates.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTeamsSubTab('print')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      teamsSubTab === 'print'
                        ? 'bg-slate-900 text-white font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print Members List (A4 B&amp;W)</span>
                  </button>
                </div>
              </div>

              {teamsSubTab === 'print' ? (
                <AdminPrintLists mode="members" />
              ) : (
                <>

              {/* Team Form */}
              <form onSubmit={handleSaveTeam} className={`${CARD_CLS} p-6 space-y-4`}>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  {teamForm.id ? 'Edit Team' : 'Create New Team'}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Team Name"
                    value={teamForm.name}
                    onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })}
                    className={INPUT_CLS}
                  />
                  <input
                    type="text"
                    required
                    placeholder="Code (e.g. PH)"
                    value={teamForm.code}
                    onChange={(e) => setTeamForm({ ...teamForm, code: e.target.value.toUpperCase() })}
                    className={`${INPUT_CLS} font-mono`}
                  />
                  <input
                    type="text"
                    placeholder="Leader Display Name"
                    value={teamForm.leaderName}
                    onChange={(e) => setTeamForm({ ...teamForm, leaderName: e.target.value })}
                    className={INPUT_CLS}
                  />
                  <input
                    type="text"
                    placeholder="House Motto"
                    value={teamForm.motto}
                    onChange={(e) => setTeamForm({ ...teamForm, motto: e.target.value })}
                    className={INPUT_CLS}
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Team Accent Color"
                      value={teamForm.accentColor}
                      onChange={(e) => setTeamForm({ ...teamForm, accentColor: e.target.value })}
                      className="h-9 w-11 rounded border border-slate-300 bg-white p-1 cursor-pointer"
                    />
                    <button
                      type="submit"
                      className="flex-1 rounded-lg bg-cyan-700 px-3 py-2 text-xs font-semibold text-white hover:bg-cyan-800 cursor-pointer"
                    >
                      {teamForm.id ? 'Update' : 'Add Team'}
                    </button>
                  </div>
                </div>

                {/* Teams Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
                  {teams.map((t) => (
                    <div
                      key={t.id}
                      className="rounded-lg border border-slate-200 bg-slate-50/80 p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display font-semibold text-slate-900">{t.name}</span>
                          <span className="font-mono-num text-xs font-bold" style={{ color: t.accentColor }}>
                            {t.code}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          {candidates.filter((c) => c.teamId === t.id).length} candidates · {t.leaderName || 'No leader set'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setTeamForm({
                              id: t.id,
                              name: t.name,
                              code: t.code,
                              motto: t.motto,
                              accentColor: t.accentColor,
                              leaderName: t.leaderName,
                            })
                          }
                          className="text-xs font-medium text-cyan-700 hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                        <span className="text-slate-300">·</span>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteTeam(t.id);
                            notify(`Deleted team ${t.name}.`, 'info');
                          }}
                          className="text-xs font-medium text-rose-700 hover:underline cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </form>

              {/* Single Candidate + Bulk Import Side-by-Side */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <form onSubmit={handleAddCandidate} className={`${CARD_CLS} p-6 space-y-4`}>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      {candForm.id ? 'Edit Candidate' : 'Add Candidate'}
                    </h3>
                    {candForm.id && (
                      <button
                        type="button"
                        onClick={() =>
                          setCandForm({
                            id: '',
                            name: '',
                            chestNumber: '',
                            teamId: teams[0]?.id || '',
                            section: settings.sections[0] || 'Senior',
                          })
                        }
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        <X className="h-3 w-3" /> Cancel
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      placeholder="Candidate Full Name"
                      value={candForm.name}
                      onChange={(e) => setCandForm({ ...candForm, name: e.target.value })}
                      className={INPUT_CLS}
                    />
                    <select
                      value={candForm.teamId || teams[0]?.id || ''}
                      onChange={(e) => setCandForm({ ...candForm, teamId: e.target.value })}
                      className={INPUT_CLS}
                    >
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.code})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Chest No. (leave blank to auto-generate)"
                      value={candForm.chestNumber}
                      onChange={(e) => setCandForm({ ...candForm, chestNumber: e.target.value.toUpperCase() })}
                      className={`${INPUT_CLS} font-mono`}
                    />
                    <select
                      value={candForm.section}
                      onChange={(e) => setCandForm({ ...candForm, section: e.target.value as CandidateSection })}
                      className={INPUT_CLS}
                    >
                      {settings.sections.map((sec) => (
                        <option key={sec} value={sec}>
                          {sec} Section
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-lg bg-cyan-700 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-800 cursor-pointer"
                  >
                    {candForm.id ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                    <span>{candForm.id ? 'Save Candidate' : 'Add Candidate'}</span>
                  </button>
                </form>

                <form onSubmit={handleBulkImport} className={`${CARD_CLS} p-6 space-y-3`}>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-slate-900">Bulk Import Candidates</h3>
                    <select
                      value={bulkTeamId || teams[0]?.id || ''}
                      onChange={(e) => setBulkTeamId(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs text-slate-900 focus:border-cyan-600 focus:outline-none"
                    >
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          Into {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    rows={3}
                    value={bulkText}
                    onChange={(e) => setBulkText(e.target.value)}
                    placeholder={`One per line: Name, Section (${settings.sections.join('/')})\nRiya Joseph, ${settings.sections[0] || 'Senior'}\nAdithyan K, ${settings.sections[1] || settings.sections[0] || 'Junior'}`}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-lg border border-cyan-300 bg-cyan-50 px-4 py-2 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Import with Auto Chest IDs</span>
                  </button>
                </form>
              </div>

              {/* Searchable Roster Table */}
              <div className={`${CARD_CLS} overflow-hidden`}>
                <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={candSearch}
                      onChange={(e) => setCandSearch(e.target.value)}
                      placeholder="Search candidate or chest number..."
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <select
                    value={candTeamFilter}
                    onChange={(e) => setCandTeamFilter(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none"
                  >
                    <option value="All">All Teams ({candidates.length})</option>
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                        <th className="py-3 px-5 font-medium">Chest No.</th>
                        <th className="py-3 px-4 font-medium">Candidate Name</th>
                        <th className="py-3 px-4 font-medium">Team</th>
                        <th className="py-3 px-4 font-medium">Section</th>
                        <th className="py-3 px-5 font-medium text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 text-sm">
                      {filteredCandidates.map((c) => {
                        const team = teams.find((t) => t.id === c.teamId);
                        return (
                          <tr key={c.id} className="hover:bg-slate-50">
                            <td className="py-3 px-5 font-mono-num text-cyan-700 font-semibold">{c.chestNumber}</td>
                            <td className="py-3 px-4 text-slate-900 font-medium">{c.name}</td>
                            <td className="py-3 px-4 text-slate-600">{team?.name || 'Unknown'}</td>
                            <td className="py-3 px-4 text-xs text-slate-500">{c.section}</td>
                            <td className="py-3 px-5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCandForm({
                                      id: c.id,
                                      name: c.name,
                                      chestNumber: c.chestNumber,
                                      teamId: c.teamId,
                                      section: c.section,
                                    });
                                    window.scrollTo({ top: 0, behavior: 'smooth' });
                                  }}
                                  className="inline-flex items-center gap-1 rounded border border-cyan-200 bg-cyan-50 px-2.5 py-1 text-xs text-cyan-800 hover:bg-cyan-100 cursor-pointer"
                                >
                                  <Edit3 className="h-3 w-3" /> Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await deleteCandidate(c.id);
                                    if (candForm.id === c.id) {
                                      setCandForm({
                                        id: '',
                                        name: '',
                                        chestNumber: '',
                                        teamId: teams[0]?.id || '',
                                        section: settings.sections[0] || 'Senior',
                                      });
                                    }
                                    notify(`Removed ${c.name} from roster.`, 'info');
                                  }}
                                  className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs text-rose-700 hover:bg-rose-100 cursor-pointer"
                                >
                                  <Trash2 className="h-3 w-3" /> Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
                </>
              )}
            </div>
          )}

          {/* TAB 4B: PROGRAM CONTESTANTS & PRINT LISTS */}
          {activeTab === 'contestants' && <AdminContestantsManager />}

          {/* TAB 4: PROGRAMS & PARTICIPATION LIMITS + B&W PRINT */}
          {activeTab === 'programs' && (
            <div className="space-y-6">
              <div className="no-print flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-bold text-slate-900">Programs &amp; Rule Configuration</h2>
                  <p className="text-sm text-slate-500 mt-1">
                    Manage Individual and Group programs, slot limits, registration switches, or print a Black &amp; White A4 programs list.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-1 shadow-xs w-fit shrink-0">
                    <button
                      type="button"
                      onClick={() => setProgramsSubTab('manage')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        programsSubTab === 'manage'
                          ? 'bg-cyan-700 text-white font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Layers className="h-3.5 w-3.5" />
                      <span>Manage Programs ({programs.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setProgramsSubTab('print')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        programsSubTab === 'print'
                          ? 'bg-slate-900 text-white font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Print Programs List (A4 B&amp;W)</span>
                    </button>
                  </div>

                  {programsSubTab === 'manage' && (
                    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-mono-num text-slate-600 shadow-xs">
                      <span>Max {settings.maxIndividualItems} Ind · Max {settings.maxGroupItems} Grp</span>
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsDraft({ ...settings });
                          setActiveTab('settings');
                        }}
                        className="text-cyan-700 font-semibold hover:underline font-sans cursor-pointer"
                      >
                        Edit Caps
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('categories')}
                        className="text-amber-700 font-semibold hover:underline font-sans cursor-pointer"
                      >
                        Manage Categories
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {programsSubTab === 'print' ? (
                <AdminPrintLists mode="programs" />
              ) : (
                <>
                  {missingEurekaCount > 0 && (
                    <div className="rounded-xl border border-cyan-200 bg-cyan-50/70 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <CloudUpload className="h-4 w-4 text-cyan-700 shrink-0" />
                          <h3 className="font-display text-sm font-bold text-slate-900">
                            Sync EUREKA Programme List ({EUREKA_PROGRAMS.length} Programmes)
                          </h3>
                        </div>
                        <p className="text-xs text-slate-600">
                          {missingEurekaCount} of {EUREKA_PROGRAMS.length} programmes from the EUREKA list (12 Junior, 15 Senior, 5 General across Areas A–D) are not yet synced to your active database.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={importingEureka}
                          onClick={() => handleImportEurekaPrograms(false)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-cyan-800 disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>{importingEureka ? 'Syncing…' : 'Add All 32 Programmes'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={importingEureka}
                          onClick={() => handleImportEurekaPrograms(true)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>Replace List with Exact 32</span>
                        </button>
                      </div>
                    </div>
                  )}

              <form onSubmit={handleSaveProgram} className={`${CARD_CLS} p-6 space-y-4`}>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  {progForm.id ? 'Edit Program' : 'Create Science / Arts Program'}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Program Title"
                    value={progForm.name}
                    onChange={(e) => setProgForm({ ...progForm, name: e.target.value })}
                    className={`lg:col-span-2 ${INPUT_CLS}`}
                  />
                  <select
                    aria-label="Program Section"
                    value={progForm.section}
                    onChange={(e) => setProgForm({ ...progForm, section: e.target.value as CandidateSection })}
                    className={INPUT_CLS}
                  >
                    {settings.sections.map((sec) => (
                      <option key={sec} value={sec}>
                        {sec} Section
                      </option>
                    ))}
                  </select>
                  <select
                    value={progForm.itemType}
                    onChange={(e) =>
                      setProgForm({
                        ...progForm,
                        itemType: e.target.value as ItemType,
                        groupSize: e.target.value === 'Individual' ? 1 : Math.max(2, progForm.groupSize),
                      })
                    }
                    className={INPUT_CLS}
                  >
                    <option value="Individual">Individual Item</option>
                    <option value="Group">Group Item</option>
                  </select>
                  <select
                    value={progForm.category}
                    onChange={(e) => setProgForm({ ...progForm, category: e.target.value as ProgramCategory })}
                    className={INPUT_CLS}
                  >
                    {settings.categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    placeholder="Stage / Venue"
                    value={progForm.stage}
                    onChange={(e) => setProgForm({ ...progForm, stage: e.target.value })}
                    className={`lg:col-span-2 ${INPUT_CLS}`}
                  />
                  <input
                    type="text"
                    required
                    placeholder="Schedule Time (e.g. Dec 19 · 2:00 PM)"
                    value={progForm.scheduleTime}
                    onChange={(e) => setProgForm({ ...progForm, scheduleTime: e.target.value })}
                    className={INPUT_CLS}
                  />
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Max Entries / Team</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={progForm.maxParticipantsPerTeam}
                      onChange={(e) => setProgForm({ ...progForm, maxParticipantsPerTeam: Number(e.target.value) })}
                      className={`w-full ${INPUT_CLS} font-mono-num`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      {progForm.itemType === 'Group' ? 'Max Members / Group' : 'Participants / Entry'}
                    </label>
                    <input
                      type="number"
                      min={progForm.itemType === 'Group' ? 2 : 1}
                      max={15}
                      disabled={progForm.itemType === 'Individual'}
                      value={progForm.itemType === 'Individual' ? 1 : progForm.groupSize}
                      onChange={(e) => setProgForm({ ...progForm, groupSize: Number(e.target.value) })}
                      className={`w-full ${INPUT_CLS} font-mono-num disabled:opacity-50`}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={progForm.registrationOpen}
                      onChange={(e) => setProgForm({ ...progForm, registrationOpen: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300 accent-cyan-700"
                    />
                    <span>Registration Open for Team Leaders</span>
                  </label>

                  <div className="flex items-center gap-2">
                    {progForm.id && (
                      <button
                        type="button"
                        onClick={() =>
                          setProgForm({
                            id: '',
                            name: '',
                            category: settings.categories[0] || 'Science',
                            section:
                              settings.sections.find((s) => s.toLowerCase() === 'junior') ||
                              settings.sections[0] ||
                              'General',
                            itemType: 'Individual',
                            stage: '',
                            scheduleTime: '',
                            maxParticipantsPerTeam: 2,
                            groupSize: 1,
                            registrationOpen: true,
                          })
                        }
                        className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 rounded-lg bg-cyan-700 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-800 cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      <span>{progForm.id ? 'Save Program' : 'Create Program'}</span>
                    </button>
                  </div>
                </div>
              </form>

              {/* Programs Table */}
              <div className={`${CARD_CLS} overflow-hidden`}>
                <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={progSearch}
                      onChange={(e) => setProgSearch(e.target.value)}
                      placeholder="Search programs, sections, or venues..."
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Filter programs by section"
                      value={progSectionFilter}
                      onChange={(e) => setProgSectionFilter(e.target.value as CandidateSection | 'All')}
                      className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none"
                    >
                      <option value="All">All Sections ({programs.length})</option>
                      {settings.sections.map((sec) => (
                        <option key={sec} value={sec}>
                          {sec} Section ({programs.filter((p) => (p.section || 'General') === sec).length})
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Filter programs by category"
                      value={progCatFilter}
                      onChange={(e) => setProgCatFilter(e.target.value as ProgramCategory | 'All')}
                      className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none"
                    >
                      <option value="All">All Categories</option>
                      {settings.categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[860px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                        <th className="py-3 px-5 font-medium">Program</th>
                        <th className="py-3 px-4 font-medium">Section</th>
                        <th className="py-3 px-4 font-medium">Type &amp; Category</th>
                        <th className="py-3 px-4 font-medium">Stage &amp; Time</th>
                        <th className="py-3 px-4 font-medium text-center">Slots / Size</th>
                        <th className="py-3 px-4 font-medium">Registration</th>
                        <th className="py-3 px-5 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 text-sm">
                      {filteredPrograms.map((p) => {
                        const sec = p.section || 'General';
                        const secBadgeCls =
                          sec.toLowerCase() === 'junior'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : sec.toLowerCase() === 'senior'
                              ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200';
                        return (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="py-3.5 px-5 font-medium text-slate-900">{p.name}</td>
                          <td className="py-3.5 px-4 text-xs">
                            <span className={`inline-flex items-center rounded-md border px-2 py-0.5 font-semibold ${secBadgeCls}`}>
                              {sec}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-xs">
                            <span className={p.itemType === 'Individual' ? 'text-cyan-700 font-semibold' : 'text-amber-700 font-semibold'}>
                              {p.itemType}
                            </span>
                            <span className="mx-1.5 text-slate-300">·</span>
                            <span className="text-slate-600">{p.category}</span>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600">
                            <div>{p.stage}</div>
                            <div className="text-slate-500 font-mono-num mt-0.5">{p.scheduleTime}</div>
                          </td>
                          <td className="py-3.5 px-4 text-center font-mono-num text-xs text-slate-600">
                            {p.maxParticipantsPerTeam}/team · max {p.groupSize}
                          </td>
                          <td className="py-3.5 px-4">
                            <button
                              type="button"
                              onClick={async () => {
                                await updateProgram(p.id, { ...p, section: p.section || 'General', registrationOpen: !p.registrationOpen });
                                notify(
                                  `${p.name} registration ${!p.registrationOpen ? 'opened' : 'closed'}.`,
                                  'info'
                                );
                              }}
                              className={`text-xs font-semibold cursor-pointer hover:underline ${
                                p.registrationOpen ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {p.registrationOpen ? 'Open (Close)' : 'Closed (Open)'}
                            </button>
                          </td>
                          <td className="py-3.5 px-5 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() =>
                                setProgForm({
                                  id: p.id,
                                  name: p.name,
                                  category: p.category,
                                  section: p.section || 'General',
                                  itemType: p.itemType,
                                  stage: p.stage,
                                  scheduleTime: p.scheduleTime,
                                  maxParticipantsPerTeam: p.maxParticipantsPerTeam,
                                  groupSize: p.groupSize,
                                  registrationOpen: p.registrationOpen,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              <Edit3 className="h-3 w-3" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteProgram(p.id);
                                notify(`Deleted program "${p.name}".`, 'info');
                              }}
                              className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs text-rose-700 hover:bg-rose-100 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" /> Delete
                            </button>
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
                </>
              )}
            </div>
          )}

          {/* TAB 5: CATEGORIES & SECTIONS MANAGER */}
          {activeTab === 'categories' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900">Categories &amp; Sections Manager</h2>
                <p className="text-sm text-slate-500 mt-1">
                  Add, rename, or remove Program Categories and Candidate Sections. Renaming cascades automatically across all linked programs, published results, gallery items, and rosters.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                {/* Program Categories Panel */}
                <div className={`${CARD_CLS} p-6 space-y-5`}>
                  <div>
                    <h3 className="font-display text-lg font-semibold text-slate-900">Program Categories</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Used across Programs, Results filters, Gallery tags, and Champion tracks.
                    </p>
                  </div>

                  <form onSubmit={handleAddCategory} className="flex items-center gap-2">
                    <input
                      type="text"
                      required
                      maxLength={60}
                      placeholder="New category (e.g. Robotics, Music, Fine Arts)"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      className={`flex-1 ${INPUT_CLS}`}
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-700 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-800 transition-colors cursor-pointer shrink-0"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Add</span>
                    </button>
                  </form>

                  <div className="divide-y divide-slate-200 border-t border-slate-200">
                    {settings.categories.map((cat) => {
                      const progCount = programs.filter((p) => p.category === cat).length;
                      const resCount = results.filter((r) => r.category === cat).length;
                      const photoCount = gallery.filter((g) => g.eventCategory === cat).length;
                      const isEditing = editingCategory === cat;
                      const isDeleting = deletingCategory === cat;
                      const otherCats = settings.categories.filter((c) => c !== cat);

                      return (
                        <div key={cat} className="py-3.5 space-y-2.5">
                          <div className="flex items-center justify-between gap-3">
                            {isEditing ? (
                              <div className="flex flex-1 items-center gap-2">
                                <input
                                  type="text"
                                  maxLength={60}
                                  value={editCategoryValue}
                                  onChange={(e) => setEditCategoryValue(e.target.value)}
                                  className="flex-1 rounded-lg border border-cyan-500 bg-white px-3 py-1.5 text-sm text-slate-900 focus:outline-none"
                                  autoFocus
                                />
                                <button
                                  type="button"
                                  onClick={() => handleRenameCategory(cat)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-cyan-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-800 cursor-pointer"
                                >
                                  <Check className="h-3.5 w-3.5" /> Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCategory(null);
                                    setEditCategoryValue('');
                                  }}
                                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <>
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-slate-900 truncate">{cat}</p>
                                  <p className="text-xs font-mono-num text-slate-500 mt-0.5">
                                    {progCount} programs · {resCount} results · {photoCount} photos
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDeletingCategory(null);
                                      setEditingCategory(cat);
                                      setEditCategoryValue(cat);
                                    }}
                                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                                  >
                                    <Edit3 className="h-3 w-3" /> Rename
                                  </button>
                                  <button
                                    type="button"
                                    disabled={settings.categories.length <= 1}
                                    onClick={() => {
                                      setEditingCategory(null);
                                      setDeletingCategory(cat);
                                      setDeleteCatFallback(otherCats[0] || '');
                                    }}
                                    className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs text-rose-700 hover:bg-rose-100 disabled:opacity-40 cursor-pointer"
                                  >
                                    <Trash2 className="h-3 w-3" /> Delete
                                  </button>
                                </div>
                              </>
                            )}
                          </div>

                          {isDeleting && otherCats.length > 0 && (
                            <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-3 space-y-2.5">
                              <p className="text-xs text-rose-800">
                                {progCount + resCount + photoCount > 0
                                  ? `Reassign ${progCount} program(s), ${resCount} result(s), and ${photoCount} photo(s) from "${cat}" to:`
                                  : `Confirm deleting "${cat}"?`}
                              </p>
                              <div className="flex flex-wrap items-center gap-2">
                                {progCount + resCount + photoCount > 0 && (
                                  <select
                                    value={deleteCatFallback || otherCats[0]}
                                    onChange={(e) => setDeleteCatFallback(e.target.value)}
                                    className="rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none"
                                  >
                                    {otherCats.map((c) => (
                                      <option key={c} value={c}>
                                        Move to: {c}
                                      </option>
                                    ))}
                                  </select>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleConfirmDeleteCategory(cat)}
                                  className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 cursor-pointer"
                                >
                                  Confirm Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingCategory(null)}
                                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-600 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Candidate Sections Panel */}
                <div className={`${CARD_CLS} p-6 space-y-5`}>
                  <div>
                    <h3 className="font-display text-lg font-semibold text-slate-900">Candidate Sections</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Age or academic divisions for candidate rosters and Individual Champion standings tabs.
                    </p>
                  </div>

                  <form onSubmit={handleAddSection} className="flex items-center gap-2">
                    <input
                      type="text"
                      required
                      maxLength={60}
                      placeholder="New section (e.g. Sub-Junior, Postgraduate)"
                      value={newSectionName}
                      onChange={(e) => setNewSectionName(e.target.value)}
                      className={`flex-1 ${INPUT_CLS}`}
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-700 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-800 transition-colors cursor-pointer shrink-0"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Add</span>
                    </button>
                  </form>

                  <div className="divide-y divide-slate-200 border-t border-slate-200">
                    {settings.sections.map((sec) => {
                      const candCount = candidates.filter((c) => c.section === sec).length;
                      const isEditing = editingSection === sec;
                      const isDeleting = deletingSection === sec;
                      const otherSecs = settings.sections.filter((s) => s !== sec);

                      return (
                        <div key={sec} className="py-3.5 space-y-2.5">
                          <div className="flex items-center justify-between gap-3">
                            {isEditing ? (
                              <div className="flex flex-1 items-center gap-2">
                                <input
                                  type="text"
                                  maxLength={60}
                                  value={editSectionValue}
                                  onChange={(e) => setEditSectionValue(e.target.value)}
                                  className="flex-1 rounded-lg border border-cyan-500 bg-white px-3 py-1.5 text-sm text-slate-900 focus:outline-none"
                                  autoFocus
                                />
                                <button
                                  type="button"
                                  onClick={() => handleRenameSection(sec)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-cyan-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-800 cursor-pointer"
                                >
                                  <Check className="h-3.5 w-3.5" /> Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingSection(null);
                                    setEditSectionValue('');
                                  }}
                                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <>
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-slate-900 truncate">{sec}</p>
                                  <p className="text-xs font-mono-num text-slate-500 mt-0.5">
                                    {candCount} registered candidates
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDeletingSection(null);
                                      setEditingSection(sec);
                                      setEditSectionValue(sec);
                                    }}
                                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                                  >
                                    <Edit3 className="h-3 w-3" /> Rename
                                  </button>
                                  <button
                                    type="button"
                                    disabled={settings.sections.length <= 1}
                                    onClick={() => {
                                      setEditingSection(null);
                                      setDeletingSection(sec);
                                      setDeleteSecFallback(otherSecs[0] || '');
                                    }}
                                    className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs text-rose-700 hover:bg-rose-100 disabled:opacity-40 cursor-pointer"
                                  >
                                    <Trash2 className="h-3 w-3" /> Delete
                                  </button>
                                </div>
                              </>
                            )}
                          </div>

                          {isDeleting && otherSecs.length > 0 && (
                            <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-3 space-y-2.5">
                              <p className="text-xs text-rose-800">
                                {candCount > 0
                                  ? `Move ${candCount} candidate(s) from "${sec}" to:`
                                  : `Confirm deleting section "${sec}"?`}
                              </p>
                              <div className="flex flex-wrap items-center gap-2">
                                {candCount > 0 && (
                                  <select
                                    value={deleteSecFallback || otherSecs[0]}
                                    onChange={(e) => setDeleteSecFallback(e.target.value)}
                                    className="rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none"
                                  >
                                    {otherSecs.map((s) => (
                                      <option key={s} value={s}>
                                        Move to: {s}
                                      </option>
                                    ))}
                                  </select>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleConfirmDeleteSection(sec)}
                                  className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 cursor-pointer"
                                >
                                  Confirm Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingSection(null)}
                                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-600 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: RESULTS ENGINE & PRINTABLE A4 GAZETTE */}
          {activeTab === 'results' && (
            <div className="space-y-5">
              <div className="no-print flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-bold text-slate-900">
                    Results Manager &amp; Automated Point Engine
                  </h2>
                  <p className="text-sm text-slate-500 mt-1">
                    Adjudicate live results, print program sheets, or export current category toppers and team leaderboards.
                  </p>
                </div>

                <div className="inline-flex flex-wrap items-center rounded-lg border border-slate-200 bg-white p-1 shadow-xs w-fit shrink-0">
                  <button
                    type="button"
                    onClick={() => setResultsSubTab('adjudicate')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      resultsSubTab === 'adjudicate'
                        ? 'bg-cyan-700 text-white font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Award className="h-3.5 w-3.5" />
                    <span>Adjudicate &amp; Publish</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setResultsSubTab('print')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      resultsSubTab === 'print'
                        ? 'bg-slate-900 text-white font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print Results PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setResultsSubTab('standings')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      resultsSubTab === 'standings'
                        ? 'bg-[#B00000] text-white font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Trophy className="h-3.5 w-3.5" />
                    <span>Toppers &amp; Leaderboard PDF</span>
                  </button>
                </div>
              </div>

              {resultsSubTab === 'adjudicate' ? (
                <AdminResultsEngine />
              ) : resultsSubTab === 'print' ? (
                <AdminResultsPrintSheet />
              ) : (
                <AdminStandingsPrint />
              )}
            </div>
          )}

          {/* TAB: CHRONOLOGICAL SCHEDULE & B&W A4 PRINT STUDIO */}
          {activeTab === 'schedule' && <AdminScheduleManager />}

          {/* TAB 7: GALLERY MANAGER & MODERATION */}
          {activeTab === 'gallery' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900">Gallery Manager &amp; Moderation</h2>
                <p className="text-sm text-slate-500 mt-1">
                  Upload official festival photos directly or approve/reject photos submitted by Team Leaders.
                </p>
              </div>

              <form onSubmit={handleAddGallery} className={`${CARD_CLS} p-6 space-y-4`}>
                <h3 className="font-display text-base font-semibold text-slate-900">Upload Official Photo</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Photo Title"
                    value={galForm.title}
                    onChange={(e) => setGalForm({ ...galForm, title: e.target.value })}
                    className={INPUT_CLS}
                  />
                  <select
                    value={galForm.eventCategory}
                    onChange={(e) => setGalForm({ ...galForm, eventCategory: e.target.value as GalleryCategory })}
                    className={INPUT_CLS}
                  >
                    {galleryCategoryOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <select
                    value={galForm.teamId}
                    onChange={(e) => setGalForm({ ...galForm, teamId: e.target.value })}
                    className={INPUT_CLS}
                  >
                    <option value="">Central Committee</option>
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleGalleryFileSelect}
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-600 file:mr-3 file:rounded file:border-0 file:bg-cyan-50 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-cyan-800"
                  />
                  <input
                    type="text"
                    placeholder="Or paste Image URL"
                    value={galForm.imageUrl}
                    onChange={(e) => setGalForm({ ...galForm, imageUrl: e.target.value })}
                    className={`lg:col-span-2 ${INPUT_CLS}`}
                  />
                </div>
                <input
                  type="text"
                  placeholder="Caption & photographer notes"
                  value={galForm.caption}
                  onChange={(e) => setGalForm({ ...galForm, caption: e.target.value })}
                  className={`w-full ${INPUT_CLS}`}
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-lg bg-cyan-700 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-800 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Publish Photo</span>
                </button>
              </form>

              {/* Moderation Queue */}
              <div className="space-y-4">
                <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-xs">
                  {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setGalStatusFilter(st)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                        galStatusFilter === st ? 'bg-cyan-700 text-white' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {st} ({st === 'all' ? gallery.length : gallery.filter((g) => g.status === st).length})
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {filteredGallery.map((photo) => (
                    <div
                      key={photo.id}
                      className={`overflow-hidden ${CARD_CLS} flex flex-col`}
                    >
                      <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                        <img
                          src={photo.imageUrl}
                          alt={photo.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-500">
                              {photo.eventCategory} · {photo.teamName}
                            </span>
                            <span
                              className={
                                photo.status === 'approved'
                                  ? 'text-emerald-700 font-semibold'
                                  : photo.status === 'pending'
                                  ? 'text-amber-700 font-semibold'
                                  : 'text-rose-700 font-semibold'
                              }
                            >
                              {photo.status.toUpperCase()}
                            </span>
                          </div>
                          <h4 className="font-display text-sm font-semibold text-slate-900 mt-1">{photo.title}</h4>
                          <p className="text-xs text-slate-500 mt-1">By {photo.uploaderName}</p>
                        </div>
                        <div className="flex items-center gap-2 border-t border-slate-200 pt-3">
                          {photo.status !== 'approved' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await moderateGalleryPhoto(photo.id, 'approved');
                                notify(`Approved "${photo.title}" for public gallery.`, 'success');
                              }}
                              className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" /> Approve
                            </button>
                          )}
                          {photo.status !== 'rejected' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await moderateGalleryPhoto(photo.id, 'rejected');
                                notify(`Rejected "${photo.title}".`, 'warning');
                              }}
                              className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs text-amber-800 hover:bg-amber-100 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" /> Reject
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteGalleryPhoto(photo.id);
                              notify('Photo deleted.', 'info');
                            }}
                            className="ml-auto inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs text-rose-700 hover:bg-rose-100 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 10: SCORING & GLOBAL SETTINGS */}
          {activeTab === 'settings' && (
            <form onSubmit={handleSaveSettings} className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900">Scoring &amp; Festival Settings</h2>
                <p className="text-sm text-slate-500 mt-1">
                  Control public visibility for Dashboard &amp; Results, customize scoring tables, countdown timer, logo, and festival metadata.
                </p>
              </div>

              {/* Public Visibility Controls */}
              <div className={`${CARD_CLS} p-6 space-y-4`}>
                <div className="flex items-start gap-2.5">
                  <EyeOff className="h-5 w-5 text-rose-700 mt-0.5 shrink-0" />
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      Public Visibility Controls
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Hide the Live Dashboard or Results Portal from public visitors while adjudicating or preparing announcements. Changes apply immediately.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3.5">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">Hide Live Dashboard from Public</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {settings.hidePublicDashboard
                          ? 'Currently PRIVATE — hidden from public navbar, home CTAs, and direct route.'
                          : 'Currently PUBLIC — visible to everyone.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={togglingVisibility === 'hidePublicDashboard'}
                      onClick={() => handleTogglePublicVisibility('hidePublicDashboard')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                        settings.hidePublicDashboard
                          ? 'bg-rose-700 text-white hover:bg-rose-800'
                          : 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      }`}
                    >
                      {settings.hidePublicDashboard ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      <span>{settings.hidePublicDashboard ? 'Hidden' : 'Public'}</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3.5">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">Hide Results Portal from Public</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {settings.hidePublicResults
                          ? 'Currently PRIVATE — hidden from public navbar, home CTAs, and direct route.'
                          : 'Currently PUBLIC — visible to everyone.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={togglingVisibility === 'hidePublicResults'}
                      onClick={() => handleTogglePublicVisibility('hidePublicResults')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                        settings.hidePublicResults
                          ? 'bg-rose-700 text-white hover:bg-rose-800'
                          : 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      }`}
                    >
                      {settings.hidePublicResults ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      <span>{settings.hidePublicResults ? 'Hidden' : 'Public'}</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className={`${CARD_CLS} p-6 space-y-5`}>
                <h3 className="font-display text-base font-semibold text-slate-900">Global Participation Limits</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Max Individual Items per Candidate</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={settingsDraft.maxIndividualItems}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, maxIndividualItems: Number(e.target.value) })
                      }
                      className={`w-full ${INPUT_CLS} font-mono-num`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Max Group Items per Candidate</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={settingsDraft.maxGroupItems}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, maxGroupItems: Number(e.target.value) })
                      }
                      className={`w-full ${INPUT_CLS} font-mono-num`}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Individual Scoring */}
                <div className={`${CARD_CLS} p-6 space-y-4`}>
                  <div>
                    <h3 className="font-display text-base font-semibold text-cyan-800">Individual Item Points</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Counts toward BOTH Team Leaderboard &amp; Individual Champion standings.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {(
                      [
                        { key: 'individualPos1', label: '1st Place' },
                        { key: 'individualPos2', label: '2nd Place' },
                        { key: 'individualPos3', label: '3rd Place' },
                        { key: 'individualGradeA', label: 'Grade A' },
                        { key: 'individualGradeB', label: 'Grade B' },
                      ] as const
                    ).map((f) => (
                      <div key={f.key}>
                        <label className="block text-xs text-slate-600 mb-1">{f.label}</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={settingsDraft[f.key]}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, [f.key]: Number(e.target.value) })
                          }
                          className={`w-full ${INPUT_CLS} font-mono-num`}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Group Scoring */}
                <div className={`${CARD_CLS} p-6 space-y-4`}>
                  <div>
                    <h3 className="font-display text-base font-semibold text-amber-800">Group Item Points</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Counts toward Team Leaderboard ONLY (excluded from Individual Champion).
                    </p>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {(
                      [
                        { key: 'groupPos1', label: '1st Place' },
                        { key: 'groupPos2', label: '2nd Place' },
                        { key: 'groupPos3', label: '3rd Place' },
                        { key: 'groupGradeA', label: 'Grade A' },
                        { key: 'groupGradeB', label: 'Grade B' },
                      ] as const
                    ).map((f) => (
                      <div key={f.key}>
                        <label className="block text-xs text-slate-600 mb-1">{f.label}</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={settingsDraft[f.key]}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, [f.key]: Number(e.target.value) })
                          }
                          className={`w-full ${INPUT_CLS} font-mono-num`}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Countdown Timer Target Control */}
              {(() => {
                const cdSummary = formatCountdownSummary(settingsDraft.eventStartIso);
                const applyPresetOffset = (msOffset: number) => {
                  const target = new Date(Date.now() + msOffset).toISOString();
                  setSettingsDraft((prev) => ({ ...prev, eventStartIso: target }));
                };
                return (
                  <div className={`${CARD_CLS} p-6 space-y-4`}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <Clock className="h-5 w-5 text-cyan-700 mt-0.5 shrink-0" />
                        <div>
                          <h3 className="font-display text-base font-semibold text-slate-900">
                            Homepage Countdown Timer
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Set the exact opening ceremony date and time displayed in the public hero countdown.
                          </p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-medium font-mono-num w-fit ${
                          cdSummary.isLive
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-cyan-200 bg-cyan-50 text-cyan-800'
                        }`}
                      >
                        {cdSummary.label}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                      <div className="md:col-span-5">
                        <label
                          htmlFor="admin-countdown-target"
                          className="block text-xs font-medium text-slate-600 mb-1"
                        >
                          Countdown Target Date &amp; Time (Local)
                        </label>
                        <input
                          id="admin-countdown-target"
                          type="datetime-local"
                          value={toDatetimeLocalValue(settingsDraft.eventStartIso)}
                          onChange={(e) => {
                            const nextIso = fromDatetimeLocalValue(e.target.value);
                            if (nextIso) {
                              setSettingsDraft((prev) => ({ ...prev, eventStartIso: nextIso }));
                            }
                          }}
                          className={`w-full ${INPUT_CLS} font-mono-num`}
                        />
                      </div>

                      <div className="md:col-span-7 flex flex-wrap items-center gap-2">
                        <span className="text-xs text-slate-500 mr-1">Quick Adjust:</span>
                        <button
                          type="button"
                          onClick={() => applyPresetOffset(-60_000)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-cyan-500 hover:bg-slate-50 cursor-pointer"
                        >
                          Set Live Now
                        </button>
                        <button
                          type="button"
                          onClick={() => applyPresetOffset(24 * 60 * 60 * 1000)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-cyan-500 hover:bg-slate-50 cursor-pointer"
                        >
                          +24 Hours
                        </button>
                        <button
                          type="button"
                          onClick={() => applyPresetOffset(3 * 24 * 60 * 60 * 1000)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-cyan-500 hover:bg-slate-50 cursor-pointer"
                        >
                          +3 Days
                        </button>
                        <button
                          type="button"
                          onClick={() => applyPresetOffset(7 * 24 * 60 * 60 * 1000)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-cyan-500 hover:bg-slate-50 cursor-pointer"
                        >
                          +7 Days
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 text-xs text-slate-500">
                      <span>
                        Selected target: <strong className="text-slate-800">{cdSummary.formattedDate}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const { id: _id, isPublic: _pub, updatedAt: _u, ...payload } = settingsDraft;
                            await saveSettings({
                              ...payload,
                              categories: settings.categories,
                              sections: settings.sections,
                            });
                            notify('Homepage countdown updated and published.', 'success');
                          } catch (err) {
                            notify(err instanceof Error ? err.message : 'Failed to update countdown.', 'error');
                          }
                        }}
                        className="rounded-lg border border-cyan-300 bg-cyan-50 px-3.5 py-1.5 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 transition-colors cursor-pointer"
                      >
                        Apply Countdown Immediately
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Festival Logo & Brand Identity */}
              <div className={`${CARD_CLS} p-6 space-y-4`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <ImageIcon className="h-5 w-5 text-cyan-700 mt-0.5 shrink-0" />
                    <div>
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        Festival Logo
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Upload a custom logo (PNG, SVG, JPG, WebP) or paste a hosted image URL to update the navbar, hero, and footer instantly.
                      </p>
                    </div>
                  </div>
                  {settingsDraft.logoUrl && (
                    <button
                      type="button"
                      onClick={async () => {
                        const updated = { ...settingsDraft, logoUrl: '' };
                        setSettingsDraft(updated);
                        try {
                          const { id: _id, isPublic: _pub, updatedAt: _u, ...payload } = updated;
                          await saveSettings({
                            ...payload,
                            categories: settings.categories,
                            sections: settings.sections,
                          });
                          notify('Reset to the default festival emblem.', 'info');
                        } catch (err) {
                          notify(err instanceof Error ? err.message : 'Unable to reset logo.', 'error');
                        }
                      }}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 cursor-pointer w-fit shrink-0"
                    >
                      Reset to Default Logo
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                  {/* Live Navbar Preview Box */}
                  <div className="md:col-span-4 flex items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/90 p-5 min-h-[96px]">
                    <div className="inline-flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white px-4 py-2.5 shadow-xs">
                      {settingsDraft.logoUrl ? (
                        <img
                          src={settingsDraft.logoUrl}
                          alt="Festival logo preview"
                          referrerPolicy="no-referrer"
                          className="h-8 w-auto max-w-[44px] object-contain rounded-md shrink-0"
                        />
                      ) : (
                        <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className="h-7 w-7 shrink-0">
                          <path d="M4 5C4 3.895 4.895 3 6 3H14C17.314 3 20 5.686 20 9V11H6C4.895 11 4 10.105 4 9V5Z" fill="#EF4444" />
                          <rect x="4" y="13" width="10" height="8" rx="1.5" fill="#FACC15" />
                          <path d="M16 13H26C27.105 13 28 13.895 28 15V19C28 20.105 27.105 21 26 21H16V13Z" fill="#2563EB" />
                          <path d="M4 23H11V29H8C5.791 29 4 27.209 4 25V23Z" fill="#1D4ED8" />
                          <path d="M13 23H28V25C28 27.209 26.209 29 24 29H13V23Z" fill="#EF4444" />
                        </svg>
                      )}
                      <span className="font-display text-lg font-extrabold tracking-tight uppercase bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 bg-clip-text text-transparent">
                        {(settingsDraft.festName || settings.festName).split(' ')[0] || 'Kalakkam'}
                      </span>
                    </div>
                  </div>

                  {/* Upload & URL Controls */}
                  <div className="md:col-span-8 space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Upload Logo File
                      </label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoFileSelect}
                        className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-600 file:mr-3 file:rounded file:border-0 file:bg-cyan-50 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-cyan-800"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Or Paste Logo Image URL
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="url"
                          placeholder="https://example.com/fest-logo.png"
                          value={settingsDraft.logoUrl || ''}
                          onChange={(e) => setSettingsDraft({ ...settingsDraft, logoUrl: e.target.value })}
                          className={`flex-1 ${INPUT_CLS}`}
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const { id: _id, isPublic: _pub, updatedAt: _u, ...payload } = settingsDraft;
                              await saveSettings({
                                ...payload,
                                categories: settings.categories,
                                sections: settings.sections,
                              });
                              notify('Festival logo updated across the portal!', 'success');
                            } catch (err) {
                              notify(err instanceof Error ? err.message : 'Unable to save logo.', 'error');
                            }
                          }}
                          className="rounded-lg border border-cyan-300 bg-cyan-50 px-4 py-2 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Apply Logo Immediately
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className={`${CARD_CLS} p-6 space-y-4`}>
                <h3 className="font-display text-base font-semibold text-slate-900">Festival Metadata</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Fest Title</label>
                    <input
                      type="text"
                      maxLength={140}
                      value={settingsDraft.festName}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, festName: e.target.value })}
                      className={`w-full ${INPUT_CLS}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Dates Label</label>
                    <input
                      type="text"
                      maxLength={100}
                      value={settingsDraft.dates}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, dates: e.target.value })}
                      className={`w-full ${INPUT_CLS}`}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 mb-1">Fest Motto / Tagline</label>
                    <input
                      type="text"
                      maxLength={220}
                      value={settingsDraft.tagline}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, tagline: e.target.value })}
                      className={`w-full ${INPUT_CLS}`}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 mb-1">Festival Theme</label>
                    <input
                      type="text"
                      maxLength={180}
                      placeholder="e.g. Science for Humanity · Heritage & Innovation"
                      value={settingsDraft.festivalTheme || ''}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, festivalTheme: e.target.value })}
                      className={`w-full ${INPUT_CLS}`}
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      Highlighted on the homepage hero and live dashboard header. Leave blank to hide.
                    </p>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 mb-1">Venue</label>
                    <input
                      type="text"
                      maxLength={160}
                      value={settingsDraft.venue}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, venue: e.target.value })}
                      className={`w-full ${INPUT_CLS}`}
                    />
                  </div>
                </div>
              </div>

              {/* Website Title & Browser Icon (Favicon) */}
              <div className={`${CARD_CLS} p-6 space-y-4`}>
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Globe className="h-5 w-5 text-cyan-700 mt-0.5 shrink-0" />
                    <div>
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        Website Title &amp; Browser Icon
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Customize the browser tab title and website favicon icon. Leave blank to inherit the main Fest Title and Festival Logo automatically.
                      </p>
                    </div>
                  </div>
                  {(settingsDraft.siteTitle || settingsDraft.siteIconUrl) && (
                    <button
                      type="button"
                      onClick={() => setSettingsDraft({ ...settingsDraft, siteTitle: '', siteIconUrl: '' })}
                      className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer w-fit shrink-0"
                    >
                      Reset to Defaults
                    </button>
                  )}
                </div>

                {/* Live Browser Tab Preview */}
                <div className="rounded-xl border border-slate-200 bg-slate-100/90 p-3">
                  <div className="inline-flex max-w-full items-center gap-2.5 rounded-t-lg border border-b-0 border-slate-300 bg-white px-3.5 py-2 shadow-2xs">
                    {settingsDraft.siteIconUrl || settingsDraft.logoUrl ? (
                      <img
                        src={settingsDraft.siteIconUrl || settingsDraft.logoUrl}
                        alt="Website icon preview"
                        referrerPolicy="no-referrer"
                        className="h-4 w-4 rounded-xs object-contain shrink-0"
                      />
                    ) : (
                      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className="h-4 w-4 shrink-0">
                        <path d="M4 5C4 3.895 4.895 3 6 3H14C17.314 3 20 5.686 20 9V11H6C4.895 11 4 10.105 4 9V5Z" fill="#EF4444" />
                        <rect x="4" y="13" width="10" height="8" rx="1.5" fill="#FACC15" />
                        <path d="M16 13H26C27.105 13 28 13.895 28 15V19C28 20.105 27.105 21 26 21H16V13Z" fill="#2563EB" />
                        <path d="M4 23H11V29H8C5.791 29 4 27.209 4 25V23Z" fill="#1D4ED8" />
                        <path d="M13 23H28V25C28 27.209 26.209 29 24 29H13V23Z" fill="#EF4444" />
                      </svg>
                    )}
                    <span className="truncate text-xs font-medium text-slate-800 max-w-[260px] sm:max-w-[380px]">
                      {settingsDraft.siteTitle?.trim() || settingsDraft.festName || 'Kalakkam Science & Arts Fest 2026'}
                    </span>
                    <span className="text-[10px] text-slate-400 pl-2">×</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Website Tab Title
                    </label>
                    <input
                      type="text"
                      maxLength={140}
                      placeholder={settingsDraft.festName || 'Defaults to main Fest Title'}
                      value={settingsDraft.siteTitle || ''}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, siteTitle: e.target.value })}
                      className={`w-full ${INPUT_CLS}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Upload Website Icon (Favicon)
                    </label>
                    <input
                      type="file"
                      accept="image/*,.ico"
                      onChange={handleSiteIconFileSelect}
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-600 file:mr-3 file:rounded file:border-0 file:bg-cyan-50 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-cyan-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Or Paste Website Icon URL
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="url"
                        maxLength={2048}
                        placeholder="https://example.com/favicon.png"
                        value={settingsDraft.siteIconUrl || ''}
                        onChange={(e) => setSettingsDraft({ ...settingsDraft, siteIconUrl: e.target.value })}
                        className={`flex-1 ${INPUT_CLS}`}
                      />
                      {settingsDraft.siteIconUrl && (
                        <button
                          type="button"
                          onClick={() => setSettingsDraft({ ...settingsDraft, siteIconUrl: '' })}
                          className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const { id: _id, isPublic: _pub, updatedAt: _u, ...payload } = settingsDraft;
                        await saveSettings({
                          ...payload,
                          categories: settings.categories,
                          sections: settings.sections,
                        });
                        notify('Website title and icon updated!', 'success');
                      } catch (err) {
                        notify(err instanceof Error ? err.message : 'Unable to save website title and icon.', 'error');
                      }
                    }}
                    className="rounded-lg border border-cyan-300 bg-cyan-50 px-4 py-2 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 transition-colors cursor-pointer"
                  >
                    Apply Website Title &amp; Icon
                  </button>
                </div>
              </div>

              {/* Home Page Disciplines & Stages Card Manager */}
              {(() => {
                const autoStagesCount =
                  Array.from(new Set(programs.map((p) => p.stage?.trim()).filter(Boolean))).length || 4;
                const previewLabel = settingsDraft.homeDisciplinesLabel?.trim() || 'Festival Disciplines';
                const previewValue = settingsDraft.homeDisciplinesValue?.trim() || String(settings.categories.length);
                const previewDetail =
                  settingsDraft.homeDisciplinesDetail?.trim() || `${autoStagesCount} active campus stages`;

                return (
                  <div className={`${CARD_CLS} p-6 space-y-4`}>
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <Layers className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
                        <div>
                          <h3 className="font-display text-base font-semibold text-slate-900">
                            Home Page Disciplines &amp; Stages Card
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Manage the label, displayed count, and active stages text shown in the amber highlight box on the Home page. Leave count or stages text blank to calculate automatically.
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setActiveTab('categories')}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          Manage Categories ({settings.categories.length})
                        </button>
                        {(settingsDraft.homeDisciplinesValue ||
                          settingsDraft.homeDisciplinesDetail ||
                          (settingsDraft.homeDisciplinesLabel &&
                            settingsDraft.homeDisciplinesLabel !== 'Festival Disciplines')) && (
                          <button
                            type="button"
                            onClick={() =>
                              setSettingsDraft({
                                ...settingsDraft,
                                homeDisciplinesLabel: 'Festival Disciplines',
                                homeDisciplinesValue: '',
                                homeDisciplinesDetail: '',
                              })
                            }
                            className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 cursor-pointer"
                          >
                            Reset to Auto
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                      {/* Live Home Stat Card Preview */}
                      <div className="md:col-span-4">
                        <div className="overflow-hidden rounded-xl border border-amber-200 bg-amber-50 shadow-xs">
                          <div className="h-1.5 w-full bg-amber-500" />
                          <div className="px-5 py-4">
                            <p className="text-xs font-medium text-slate-600">{previewLabel}</p>
                            <p className="mt-1.5 font-mono-num text-3xl font-bold text-amber-800">
                              {previewValue}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">{previewDetail}</p>
                          </div>
                        </div>
                      </div>

                      {/* Inputs */}
                      <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">
                            Card Title
                          </label>
                          <input
                            type="text"
                            maxLength={80}
                            placeholder="Festival Disciplines"
                            value={settingsDraft.homeDisciplinesLabel ?? ''}
                            onChange={(e) =>
                              setSettingsDraft({ ...settingsDraft, homeDisciplinesLabel: e.target.value })
                            }
                            className={`w-full ${INPUT_CLS}`}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">
                            Disciplines Count (Blank = Auto: {settings.categories.length})
                          </label>
                          <input
                            type="text"
                            maxLength={24}
                            placeholder={`Auto (${settings.categories.length})`}
                            value={settingsDraft.homeDisciplinesValue || ''}
                            onChange={(e) =>
                              setSettingsDraft({ ...settingsDraft, homeDisciplinesValue: e.target.value })
                            }
                            className={`w-full ${INPUT_CLS}`}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-slate-600 mb-1">
                            Stages Subtitle (Blank = Auto: {autoStagesCount} active campus stages)
                          </label>
                          <input
                            type="text"
                            maxLength={120}
                            placeholder={`${autoStagesCount} active campus stages`}
                            value={settingsDraft.homeDisciplinesDetail || ''}
                            onChange={(e) =>
                              setSettingsDraft({ ...settingsDraft, homeDisciplinesDetail: e.target.value })
                            }
                            className={`w-full ${INPUT_CLS}`}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const { id: _id, isPublic: _pub, updatedAt: _u, ...payload } = settingsDraft;
                            await saveSettings({
                              ...payload,
                              categories: settings.categories,
                              sections: settings.sections,
                            });
                            notify('Home page Disciplines & Stages card updated!', 'success');
                          } catch (err) {
                            notify(err instanceof Error ? err.message : 'Unable to save card settings.', 'error');
                          }
                        }}
                        className="rounded-lg border border-cyan-300 bg-cyan-50 px-4 py-2 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 transition-colors cursor-pointer"
                      >
                        Save Card Settings
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Certificate of Merit Fest Details Editor */}
              <div className={`${CARD_CLS} p-6 space-y-4`}>
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Award className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
                    <div>
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        Certificate of Merit Details
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Customize every fest detail printed on downloaded certificates. Leave any override blank to use your main Festival Metadata automatically.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={downloadingSampleCert}
                    onClick={handleDownloadSampleCert}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {downloadingSampleCert ? 'Generating Preview...' : 'Preview Sample Certificate'}
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Certificate Fest Name
                    </label>
                    <input
                      type="text"
                      maxLength={140}
                      placeholder={settingsDraft.festName || 'Defaults to main Fest Title'}
                      value={settingsDraft.certFestName || ''}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, certFestName: e.target.value })}
                      className={`w-full ${INPUT_CLS}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Certificate Heading
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      placeholder="CERTIFICATE OF MERIT"
                      value={settingsDraft.certTitle ?? ''}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, certTitle: e.target.value })}
                      className={`w-full ${INPUT_CLS}`}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Certificate Fest Motto
                    </label>
                    <input
                      type="text"
                      maxLength={220}
                      placeholder={settingsDraft.tagline || 'Defaults to main Fest Motto'}
                      value={settingsDraft.certMotto || ''}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, certMotto: e.target.value })}
                      className={`w-full ${INPUT_CLS}`}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Organised By / Institution (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      placeholder="e.g., Students' Union & Cultural Council"
                      value={settingsDraft.certOrganizer || ''}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, certOrganizer: e.target.value })}
                      className={`w-full ${INPUT_CLS}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Certificate Venue
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      placeholder={settingsDraft.venue || 'Defaults to main Venue'}
                      value={settingsDraft.certVenue || ''}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, certVenue: e.target.value })}
                      className={`w-full ${INPUT_CLS}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Certificate Dates
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      placeholder={settingsDraft.dates || 'Defaults to main Dates Label'}
                      value={settingsDraft.certDates || ''}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, certDates: e.target.value })}
                      className={`w-full ${INPUT_CLS}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Circular Official Seal Text (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      placeholder="Defaults to Fest Name"
                      value={settingsDraft.certSealText || ''}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, certSealText: e.target.value })}
                      className={`w-full ${INPUT_CLS}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Signature Label
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      placeholder="Controller of the Fest"
                      value={settingsDraft.certSignatureLabel ?? ''}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, certSignatureLabel: e.target.value })}
                      className={`w-full ${INPUT_CLS}`}
                    />
                  </div>
                  <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Custom Certificate Logo Upload (Optional)
                      </label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleCertLogoFileSelect}
                        className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-600 file:mr-3 file:rounded file:border-0 file:bg-amber-50 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-amber-800"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Or Custom Certificate Logo URL
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="url"
                          maxLength={2048}
                          placeholder="Leave blank to use main Festival Logo"
                          value={settingsDraft.certLogoUrl || ''}
                          onChange={(e) => setSettingsDraft({ ...settingsDraft, certLogoUrl: e.target.value })}
                          className={`flex-1 ${INPUT_CLS}`}
                        />
                        {settingsDraft.certLogoUrl && (
                          <button
                            type="button"
                            onClick={() => setSettingsDraft({ ...settingsDraft, certLogoUrl: '' })}
                            className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const { id: _id, isPublic: _pub, updatedAt: _u, ...payload } = settingsDraft;
                        await saveSettings({
                          ...payload,
                          categories: settings.categories,
                          sections: settings.sections,
                        });
                        notify('Certificate fest details saved and applied to all downloads!', 'success');
                      } catch (err) {
                        notify(err instanceof Error ? err.message : 'Unable to save certificate details.', 'error');
                      }
                    }}
                    className="rounded-lg border border-cyan-300 bg-cyan-50 px-4 py-2 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 transition-colors cursor-pointer"
                  >
                    Save Certificate Details
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-700 px-6 py-2.5 text-sm font-semibold text-white hover:bg-cyan-800 transition-colors cursor-pointer"
              >
                Save All Scoring Rules &amp; Settings
              </button>
            </form>
          )}
            </TabPanelTransition>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
