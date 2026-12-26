import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Edit3,
  Plus,
  Printer,
  Save,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useFestival } from '../context/FestivalContext';
import { useToast } from '../context/ToastContext';
import { getCandidateRegistrationCounts } from '../lib/scoring';
import { AdminPrintLists } from './AdminPrintLists';
import type { Registration } from '../types/festival';

const INPUT_CLS =
  'rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:outline-none';
const CARD_CLS = 'rounded-xl border border-slate-200 bg-white shadow-xs';

export function AdminContestantsManager() {
  const {
    settings,
    teams,
    candidates,
    programs,
    registrations,
    createRegistration,
    updateRegistration,
    deleteRegistration,
  } = useFestival();
  const { notify } = useToast();

  const editorRef = useRef<HTMLFormElement | null>(null);

  const [subTab, setSubTab] = useState<'manage' | 'print'>('manage');
  const [printProgramId, setPrintProgramId] = useState<string>('ALL');

  // Editor state
  const [editingRegId, setEditingRegId] = useState<string>('');
  const [selectedProgramId, setSelectedProgramId] = useState<string>(programs[0]?.id || '');
  const [selectedTeamId, setSelectedTeamId] = useState<string>(teams[0]?.id || '');
  const [selectedCandidateIds, setSelectedCandidateIds] = useState<string[]>([]);
  const [candidatePickerSearch, setCandidatePickerSearch] = useState('');
  const [searchAllTeams, setSearchAllTeams] = useState(false);
  const [adminOverride, setAdminOverride] = useState(false);
  const [saving, setSaving] = useState(false);

  // Table filter state
  const [search, setSearch] = useState('');
  const [filterProgramId, setFilterProgramId] = useState('ALL');
  const [filterTeamId, setFilterTeamId] = useState('ALL');
  const [filterSection, setFilterSection] = useState('ALL');

  const sortedPrograms = useMemo(() => {
    const rank = (sec?: string) => {
      const s = (sec || 'General').toLowerCase();
      if (s === 'junior') return 0;
      if (s === 'senior') return 1;
      if (s === 'general') return 2;
      return 3;
    };
    return programs
      .slice()
      .sort((a, b) => rank(a.section) - rank(b.section) || a.name.localeCompare(b.name));
  }, [programs]);

  const activeProgram = useMemo(
    () => sortedPrograms.find((p) => p.id === selectedProgramId) || sortedPrograms[0] || null,
    [sortedPrograms, selectedProgramId]
  );

  const activeTeam = useMemo(
    () => teams.find((t) => t.id === selectedTeamId) || teams[0] || null,
    [teams, selectedTeamId]
  );

  const teamMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const programMap = useMemo(() => new Map(programs.map((p) => [p.id, p])), [programs]);

  // Candidates available for the currently selected team (or all teams) & program in the editor
  const eligibleTeamCandidates = useMemo(() => {
    const isCrossTeam = searchAllTeams && !editingRegId;
    if (!isCrossTeam && !activeTeam) return [];
    const reqSec = (activeProgram?.section || 'General').trim().toLowerCase();
    const enforceSec = !adminOverride && reqSec !== 'general';
    const q = candidatePickerSearch.trim().toLowerCase();

    return candidates
      .filter((c) => {
        if (!isCrossTeam && c.teamId !== activeTeam?.id) return false;
        if (enforceSec && c.section.trim().toLowerCase() !== reqSec) return false;
        if (!q) return true;
        const candTeam = teamMap.get(c.teamId);
        return (
          c.name.toLowerCase().includes(q) ||
          c.chestNumber.toLowerCase().includes(q) ||
          c.section.toLowerCase().includes(q) ||
          (candTeam?.name || '').toLowerCase().includes(q) ||
          (candTeam?.code || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.chestNumber.localeCompare(b.chestNumber, undefined, { numeric: true }));
  }, [candidates, activeTeam, activeProgram, adminOverride, candidatePickerSearch, searchAllTeams, editingRegId, teamMap]);

  const alreadyInThisProgramIds = useMemo(() => {
    if (!activeProgram) return new Set<string>();
    const set = new Set<string>();
    registrations.forEach((r) => {
      if (r.programId === activeProgram.id && r.id !== editingRegId) {
        r.candidateIds.forEach((cid) => set.add(cid));
      }
    });
    return set;
  }, [registrations, activeProgram, editingRegId]);

  const toggleCandidateSelection = (candidateId: string) => {
    if (!activeProgram) return;
    const clickedCand = candidates.find((c) => c.id === candidateId);

    // When searching across all teams, selecting a candidate automatically targets their team
    if (searchAllTeams && !editingRegId && clickedCand && clickedCand.teamId !== activeTeam?.id) {
      const nextTeam = teamMap.get(clickedCand.teamId);
      setSelectedTeamId(clickedCand.teamId);
      setSelectedCandidateIds([candidateId]);
      if (nextTeam && selectedCandidateIds.length > 0) {
        notify(`Switched team to ${nextTeam.name} for ${clickedCand.name}.`, 'info');
      }
      return;
    }

    if (activeProgram.itemType === 'Individual') {
      setSelectedCandidateIds((prev) => (prev[0] === candidateId ? [] : [candidateId]));
      return;
    }
    setSelectedCandidateIds((prev) => {
      if (prev.includes(candidateId)) return prev.filter((id) => id !== candidateId);
      const maxAllowed = adminOverride ? 12 : activeProgram.groupSize;
      if (prev.length >= maxAllowed) {
        notify(
          `Maximum ${maxAllowed} ${maxAllowed === 1 ? 'member' : 'members'} allowed per entry in ${activeProgram.name}.`,
          'warning'
        );
        return prev;
      }
      return [...prev, candidateId];
    });
  };

  const resetEditor = () => {
    setEditingRegId('');
    setSelectedCandidateIds([]);
    setCandidatePickerSearch('');
    setAdminOverride(false);
  };

  const startEditEntry = (reg: Registration) => {
    setEditingRegId(reg.id);
    setSelectedProgramId(reg.programId);
    setSelectedTeamId(reg.teamId);
    setSelectedCandidateIds([...reg.candidateIds]);
    setCandidatePickerSearch('');
    setSearchAllTeams(false);
    setAdminOverride(false);
    setSubTab('manage');
    requestAnimationFrame(() => {
      editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProgram || !activeTeam) {
      notify('Select both a programme and a team.', 'warning');
      return;
    }
    if (selectedCandidateIds.length === 0) {
      notify('Select at least one candidate.', 'warning');
      return;
    }

    setSaving(true);
    try {
      const result = editingRegId
        ? await updateRegistration(editingRegId, selectedCandidateIds, { adminOverride })
        : await createRegistration({
            programId: activeProgram.id,
            teamId: activeTeam.id,
            candidateIds: selectedCandidateIds,
            adminOverride,
          });
      if (!result.ok) {
        notify(result.reason, 'error');
        return;
      }
      notify(
        editingRegId
          ? `Updated contestant entry for ${activeTeam.name} in ${activeProgram.name}.`
          : `Added ${activeTeam.name} entry to ${activeProgram.name}.`,
        'success'
      );
      resetEditor();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save entry.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return registrations
      .map((reg) => ({
        reg,
        program: programMap.get(reg.programId),
        team: teamMap.get(reg.teamId),
      }))
      .filter(({ reg, program, team }) => {
        if (!program) return false;
        if (filterProgramId !== 'ALL' && reg.programId !== filterProgramId) return false;
        if (filterTeamId !== 'ALL' && reg.teamId !== filterTeamId) return false;
        const sec = (program.section || 'General').trim() || 'General';
        if (filterSection !== 'ALL' && sec !== filterSection) return false;
        if (!q) return true;
        return (
          program.name.toLowerCase().includes(q) ||
          program.category.toLowerCase().includes(q) ||
          sec.toLowerCase().includes(q) ||
          (team?.name || '').toLowerCase().includes(q) ||
          (team?.code || '').toLowerCase().includes(q) ||
          reg.candidateNames.some((n) => n.toLowerCase().includes(q)) ||
          reg.chestNumbers.some((c) => c.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        const progCmp = (a.program?.name || '').localeCompare(b.program?.name || '');
        if (progCmp !== 0) return progCmp;
        return (a.team?.name || '').localeCompare(b.team?.name || '');
      });
  }, [registrations, programMap, teamMap, filterProgramId, filterTeamId, filterSection, search]);

  const sectionsList = useMemo(() => {
    const set = new Set<string>(settings.sections);
    programs.forEach((p) => set.add((p.section || 'General').trim() || 'General'));
    return Array.from(set);
  }, [settings.sections, programs]);

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900">
            Program Contestants &amp; Entries
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Add, edit, or remove team contestants for any programme directly, or print each programme&apos;s candidates list with team name and category.
          </p>
        </div>

        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-1 shadow-xs w-fit shrink-0">
          <button
            type="button"
            onClick={() => setSubTab('manage')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'manage'
                ? 'bg-cyan-700 text-white font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" />
            <span>Manage Contestants ({registrations.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('print')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'print'
                ? 'bg-slate-900 text-white font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print Program Lists (A4)</span>
          </button>
        </div>
      </div>

      {subTab === 'print' ? (
        <AdminPrintLists mode="program-contestants" initialProgramId={printProgramId} />
      ) : (
        <>
          {/* Simple Add / Edit Entry Card */}
          <form ref={editorRef} onSubmit={handleSaveEntry} className={`${CARD_CLS} p-5 sm:p-6 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  {editingRegId ? 'Edit Programme Contestant Entry' : 'Add Contestant Entry to Programme'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Changes save immediately to your live database without resetting any existing records.
                </p>
              </div>
              {editingRegId && (
                <button
                  type="button"
                  onClick={resetEditor}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Programme</label>
                <select
                  value={activeProgram?.id || ''}
                  disabled={Boolean(editingRegId)}
                  onChange={(e) => {
                    setSelectedProgramId(e.target.value);
                    setSelectedCandidateIds([]);
                  }}
                  className={`w-full ${INPUT_CLS} disabled:opacity-65 disabled:cursor-not-allowed`}
                >
                  {sortedPrograms.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.section || 'General'} · Area {p.category} ({p.itemType}
                      {p.itemType === 'Group' ? ` · ${p.groupSize} mem` : ''})
                      {!p.registrationOpen ? ' [Closed]' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Team / House</label>
                <select
                  value={activeTeam?.id || ''}
                  disabled={Boolean(editingRegId)}
                  onChange={(e) => {
                    setSelectedTeamId(e.target.value);
                    setSelectedCandidateIds([]);
                  }}
                  className={`w-full ${INPUT_CLS} disabled:opacity-65 disabled:cursor-not-allowed`}
                >
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {activeProgram && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3.5 py-2 text-xs text-slate-600">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span>
                    Category: <strong className="text-slate-900">{activeProgram.section || 'General'}</strong> · Area{' '}
                    <strong className="text-slate-900">{activeProgram.category}</strong>
                  </span>
                  <span className="text-slate-300">|</span>
                  <span>
                    Format:{' '}
                    <strong className="text-slate-900">
                      {activeProgram.itemType}
                      {activeProgram.itemType === 'Group' ? ` (max ${activeProgram.groupSize} members)` : ' (1 contestant)'}
                    </strong>
                  </span>
                  <span className="text-slate-300">|</span>
                  <span>
                    Quota: <strong className="text-slate-900">{activeProgram.maxParticipantsPerTeam}/team</strong>
                  </span>
                  {!activeProgram.registrationOpen && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-800">
                      Closed (Admin can edit)
                    </span>
                  )}
                </div>

                <label className="inline-flex items-center gap-1.5 font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={adminOverride}
                    onChange={(e) => setAdminOverride(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 accent-cyan-700"
                  />
                  <span>Admin override (limits / section)</span>
                </label>
              </div>
            )}

            {/* Candidate Picker */}
            <div className="space-y-2.5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Select Contestant{activeProgram?.itemType === 'Group' ? 's' : ''} from{' '}
                    {searchAllTeams && !editingRegId ? 'All Teams' : activeTeam?.name || 'Team'}{' '}
                    <span className="font-mono-num text-cyan-700">
                      ({selectedCandidateIds.length} selected)
                    </span>
                  </label>

                  {!editingRegId && (
                    <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-medium">
                      <button
                        type="button"
                        onClick={() => setSearchAllTeams(false)}
                        className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                          !searchAllTeams
                            ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        This Team
                      </button>
                      <button
                        type="button"
                        onClick={() => setSearchAllTeams(true)}
                        className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                          searchAllTeams
                            ? 'bg-cyan-700 text-white shadow-2xs font-semibold'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        All Teams
                      </button>
                    </div>
                  )}
                </div>

                <div className="relative w-full lg:w-72">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={candidatePickerSearch}
                    onChange={(e) => setCandidatePickerSearch(e.target.value)}
                    placeholder={
                      searchAllTeams && !editingRegId
                        ? 'Search name, chest no, or team...'
                        : 'Filter by name or chest no...'
                    }
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {eligibleTeamCandidates.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500">
                  No matching candidates found{' '}
                  {searchAllTeams && !editingRegId
                    ? 'across any team'
                    : `in ${activeTeam?.name || 'this team'}`}
                  {!adminOverride && activeProgram && (activeProgram.section || 'General').toLowerCase() !== 'general'
                    ? ` for the ${activeProgram.section} section. Check "Admin override" above to see all sections.`
                    : '.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-60 overflow-y-auto pr-1">
                  {eligibleTeamCandidates.map((cand) => {
                    const isSelected = selectedCandidateIds.includes(cand.id);
                    const alreadyIn = alreadyInThisProgramIds.has(cand.id);
                    const candTeam = teamMap.get(cand.teamId);
                    const counts = getCandidateRegistrationCounts(cand.id, registrations, editingRegId || undefined);
                    return (
                      <button
                        key={cand.id}
                        type="button"
                        disabled={alreadyIn}
                        onClick={() => toggleCandidateSelection(cand.id)}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                          alreadyIn
                            ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                            : isSelected
                              ? 'border-cyan-600 bg-cyan-50 text-cyan-950 ring-1 ring-cyan-600/30 cursor-pointer'
                              : 'border-slate-200 bg-white text-slate-800 hover:border-cyan-400 hover:bg-slate-50 cursor-pointer'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="text-xs font-semibold truncate">{cand.name}</p>
                            {searchAllTeams && !editingRegId && candTeam && (
                              <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                {candTeam.name}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] font-mono-num text-slate-500 mt-0.5">
                            {cand.chestNumber} · {cand.section} · I:{counts.individualCount}/{settings.maxIndividualItems} G:{counts.groupCount}/{settings.maxGroupItems}
                          </p>
                        </div>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            alreadyIn
                              ? 'border-slate-300 bg-slate-200 text-slate-500'
                              : isSelected
                                ? 'border-cyan-700 bg-cyan-700 text-white'
                                : 'border-slate-300 bg-white'
                          }`}
                        >
                          {isSelected && <Check className="h-3.5 w-3.5" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="submit"
                disabled={saving || selectedCandidateIds.length === 0 || !activeProgram || !activeTeam}
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-700 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-800 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {editingRegId ? <Save className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                <span>
                  {saving ? 'Saving...' : editingRegId ? 'Save Changes' : 'Add Contestant Entry'}
                </span>
              </button>
              {activeProgram && (
                <button
                  type="button"
                  onClick={() => {
                    setPrintProgramId(activeProgram.id);
                    setSubTab('print');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print This Programme&apos;s List</span>
                </button>
              )}
            </div>
          </form>

          {/* Registered Contestants Table */}
          <div className={`${CARD_CLS} overflow-hidden`}>
            <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search programme, team, candidate, or chest no..."
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={filterProgramId}
                  onChange={(e) => setFilterProgramId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-cyan-600 focus:outline-none max-w-[220px]"
                >
                  <option value="ALL">All Programmes</option>
                  {sortedPrograms.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <select
                  value={filterTeamId}
                  onChange={(e) => setFilterTeamId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-cyan-600 focus:outline-none"
                >
                  <option value="ALL">All Teams</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <select
                  value={filterSection}
                  onChange={(e) => setFilterSection(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-cyan-600 focus:outline-none"
                >
                  <option value="ALL">All Categories</option>
                  {sectionsList.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setPrintProgramId(filterProgramId);
                    setSubTab('print');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-900 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print List</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                    <th className="py-3 px-4 font-medium">Programme</th>
                    <th className="py-3 px-3 font-medium">Category</th>
                    <th className="py-3 px-3 font-medium">Team</th>
                    <th className="py-3 px-3 font-medium">Contestant(s)</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 text-sm">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-xs text-slate-500">
                        No programme contestant entries match your current filters.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map(({ reg, program, team }) => {
                      if (!program) return null;
                      const isEditing = editingRegId === reg.id;
                      return (
                        <tr
                          key={reg.id}
                          className={isEditing ? 'bg-cyan-50/60' : 'hover:bg-slate-50'}
                        >
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-900 text-xs sm:text-sm">
                              {program.name}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {program.itemType}
                              {!program.registrationOpen && ' · Closed'}
                            </p>
                          </td>
                          <td className="py-3 px-3 text-xs text-slate-700 whitespace-nowrap">
                            <span className="font-medium">{program.section || 'General'}</span>
                            <span className="text-slate-400"> · Area {program.category}</span>
                          </td>
                          <td className="py-3 px-3 text-xs">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: team?.accentColor || '#0E7490' }}
                              />
                              <span>{team?.name || 'Unknown'}</span>
                            </span>
                            {team?.code && (
                              <span className="block text-[10.5px] font-mono text-slate-500 pl-4">
                                {team.code}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-xs text-slate-800">
                            <div className="space-y-0.5">
                              {reg.candidateNames.map((nm, idx) => (
                                <div key={`${reg.id}-c-${idx}`} className="flex items-center gap-2">
                                  <span className="font-mono text-[11px] font-semibold text-cyan-700">
                                    {reg.chestNumbers[idx] || '---'}
                                  </span>
                                  <span>{nm}</span>
                                </div>
                              ))}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => startEditEntry(reg)}
                                className="inline-flex items-center gap-1 rounded border border-cyan-200 bg-cyan-50 px-2.5 py-1 text-xs font-medium text-cyan-800 hover:bg-cyan-100 cursor-pointer"
                              >
                                <Edit3 className="h-3 w-3" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPrintProgramId(program.id);
                                  setSubTab('print');
                                }}
                                title="Print this programme's contestants list"
                                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 hover:bg-slate-100 cursor-pointer"
                              >
                                <Printer className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteRegistration(reg.id);
                                  if (editingRegId === reg.id) resetEditor();
                                  notify(`Removed entry from ${program.name}.`, 'info');
                                }}
                                className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-xs text-rose-700 hover:bg-rose-100 cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
