import { useEffect, useMemo, useState } from 'react';
import { Award, Ban, CheckCircle2, Eye, EyeOff, Trash2 } from 'lucide-react';
import { useFestival } from '../context/FestivalContext';
import { useToast } from '../context/ToastContext';
import { calculateEntryPoints } from '../lib/scoring';
import type { ResultEntry, ResultGrade, ResultPosition } from '../types/festival';

interface DraftScore {
  position: ResultPosition;
  grade: ResultGrade;
}

export function AdminResultsEngine() {
  const {
    programs,
    registrations,
    adminResults: results,
    teams,
    settings,
    publishProgramResult,
    setProgramResultPublic,
    deleteProgramResult,
  } = useFestival();
  const { notify } = useToast();

  const [sectionFilter, setSectionFilter] = useState<string>('All');
  const [selectedProgramId, setSelectedProgramId] = useState<string>(programs[0]?.id || '');
  const [drafts, setDrafts] = useState<Record<string, DraftScore>>({});
  const [saving, setSaving] = useState(false);
  const [togglingVisibility, setTogglingVisibility] = useState(false);

  const visiblePrograms = useMemo(() => {
    const rank = (sec: string) => {
      const n = sec.trim().toLowerCase();
      if (n === 'junior') return 0;
      if (n === 'senior') return 1;
      if (n === 'general') return 2;
      return 3;
    };
    return programs
      .filter((p) => sectionFilter === 'All' || (p.section || 'General') === sectionFilter)
      .slice()
      .sort((a, b) => {
        const ra = rank(a.section || 'General');
        const rb = rank(b.section || 'General');
        if (ra !== rb) return ra - rb;
        return a.name.localeCompare(b.name);
      });
  }, [programs, sectionFilter]);

  const selectedProgram = useMemo(
    () =>
      visiblePrograms.find((p) => p.id === selectedProgramId) ||
      visiblePrograms[0] ||
      programs[0] ||
      null,
    [visiblePrograms, programs, selectedProgramId]
  );

  const programRegistrations = useMemo(() => {
    if (!selectedProgram) return [];
    return registrations.filter((r) => r.programId === selectedProgram.id);
  }, [registrations, selectedProgram]);

  const existingResult = useMemo(() => {
    if (!selectedProgram) return null;
    return results.find((r) => r.programId === selectedProgram.id) || null;
  }, [results, selectedProgram]);

  // Hydrate draft selections whenever program changes
  useEffect(() => {
    if (!selectedProgram) return;
    const next: Record<string, DraftScore> = {};
    for (const reg of programRegistrations) {
      const prevEntry = existingResult?.entries.find((e) => e.registrationId === reg.id);
      next[reg.id] = {
        position: prevEntry?.position ?? 0,
        grade: prevEntry?.grade ?? 'None',
      };
    }
    setDrafts(next);
  }, [selectedProgram, programRegistrations, existingResult]);

  const teamNameFor = (teamId: string) => teams.find((t) => t.id === teamId)?.name || 'Unknown Team';

  const setPosition = (regId: string, pos: ResultPosition) => {
    setDrafts((prev) => {
      const updated = { ...prev };
      // Ensure 1st/2nd/3rd aren't accidentally duplicated unless explicitly desired — clear previous holder of same podium rank
      if (pos !== 0) {
        for (const key of Object.keys(updated)) {
          if (key !== regId && updated[key]?.position === pos) {
            updated[key] = { ...updated[key], position: 0 };
          }
        }
      }
      updated[regId] = {
        position: pos,
        grade: updated[regId]?.grade || 'None',
      };
      return updated;
    });
  };

  const setGrade = (regId: string, grade: ResultGrade) => {
    setDrafts((prev) => ({
      ...prev,
      [regId]: {
        position: prev[regId]?.position ?? 0,
        grade,
      },
    }));
  };

  const previewEntries: ResultEntry[] = useMemo(() => {
    if (!selectedProgram) return [];
    return programRegistrations
      .map((reg) => {
        const draft = drafts[reg.id] || { position: 0 as ResultPosition, grade: 'None' as ResultGrade };
        const pts = calculateEntryPoints(selectedProgram.itemType, draft.position, draft.grade, settings);
        return {
          registrationId: reg.id,
          teamId: reg.teamId,
          teamName: teamNameFor(reg.teamId),
          candidateIds: reg.candidateIds,
          candidateNames: reg.candidateNames,
          chestNumbers: reg.chestNumbers,
          position: draft.position,
          grade: draft.grade,
          positionPoints: pts.positionPoints,
          gradePoints: pts.gradePoints,
          totalPoints: pts.totalPoints,
        };
      })
      .filter((e) => e.position > 0 || e.grade !== 'None')
      .sort((a, b) => {
        const posA = a.position === 0 ? 99 : a.position;
        const posB = b.position === 0 ? 99 : b.position;
        if (posA !== posB) return posA - posB;
        return b.totalPoints - a.totalPoints;
      });
  }, [selectedProgram, programRegistrations, drafts, settings, teams]);

  const handlePublish = async () => {
    if (!selectedProgram) return;
    if (previewEntries.length === 0) {
      notify('Assign at least one podium place or Grade A/B before publishing, or click "Mark as No Result".', 'warning');
      return;
    }
    setSaving(true);
    try {
      await publishProgramResult(selectedProgram, previewEntries);
      const top = previewEntries[0];
      const scopeNote =
        selectedProgram.itemType === 'Individual'
          ? `Team & Candidate (${top.candidateNames[0]})`
          : `Team Leaderboard (${top.teamName} only)`;
      notify(`Result published! +${top.totalPoints} pts added to ${scopeNote}.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to publish result.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePublishNoResult = async () => {
    if (!selectedProgram) return;
    setSaving(true);
    try {
      await publishProgramResult(selectedProgram, []);
      const cleared: Record<string, DraftScore> = {};
      for (const reg of programRegistrations) {
        cleared[reg.id] = { position: 0, grade: 'None' };
      }
      setDrafts(cleared);
      notify(`"${selectedProgram.name}" marked as No Result (no winners or grades).`, 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save No Result.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublic = async () => {
    if (!existingResult) return;
    const nextPublic = existingResult.isPublic === false;
    setTogglingVisibility(true);
    try {
      await setProgramResultPublic(existingResult.id, nextPublic);
      notify(
        nextPublic
          ? `"${selectedProgram.name}" is now visible on the public Results section.`
          : `"${selectedProgram.name}" is now hidden from the public Results section.`,
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update visibility.', 'error');
    } finally {
      setTogglingVisibility(false);
    }
  };

  if (!selectedProgram) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-xs">
        Create a program first to declare results.
      </div>
    );
  }

  const isInd = selectedProgram.itemType === 'Individual';

  return (
    <div className="space-y-6">
      {/* Program Selector & Active Formula Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="flex-1 max-w-2xl grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="result-section-filter" className="block text-xs font-medium text-slate-600 mb-1.5">
                Section Filter
              </label>
              <select
                id="result-section-filter"
                value={sectionFilter}
                onChange={(e) => {
                  const nextSec = e.target.value;
                  setSectionFilter(nextSec);
                  const firstMatch = programs.find(
                    (p) => nextSec === 'All' || (p.section || 'General') === nextSec
                  );
                  if (firstMatch) setSelectedProgramId(firstMatch.id);
                }}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-cyan-600 focus:bg-white focus:outline-none"
              >
                <option value="All">All Sections</option>
                {settings.sections.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec} Section
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="result-program-select" className="block text-xs font-medium text-slate-600 mb-1.5">
                Select Program to Adjudicate
              </label>
              <select
                id="result-program-select"
                value={selectedProgram.id}
                onChange={(e) => setSelectedProgramId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-cyan-600 focus:bg-white focus:outline-none"
              >
                {visiblePrograms.map((p) => {
                  const res = results.find((r) => r.programId === p.id);
                  const statusLabel = !res
                    ? '— Pending'
                    : res.entries.length === 0
                      ? res.isPublic === false
                        ? '— No Result (Hidden)'
                        : '— No Result'
                      : res.isPublic === false
                        ? '— Published (Hidden)'
                        : '— Published';
                  return (
                    <option key={p.id} value={p.id}>
                      [{(p.section || 'General')}] {p.name} · {p.category} ({p.itemType}) {statusLabel}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-800">
              {selectedProgram.section || 'General'} Section
            </span>
            <span className={isInd ? 'text-cyan-700 font-semibold' : 'text-amber-700 font-semibold'}>
              Detected: {selectedProgram.itemType} Item
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-slate-600">
              {isInd
                ? 'Counts toward Team Leaderboard + Individual Champion'
                : 'Counts toward Team Leaderboard ONLY'}
            </span>
          </div>
        </div>

        {/* Formula Readout */}
        <div className="border-t border-slate-200 pt-4 flex flex-wrap items-center justify-between gap-3 text-xs font-mono-num text-slate-600">
          <div>
            Position Pts:{' '}
            <span className="font-semibold text-amber-700">
              1st={isInd ? settings.individualPos1 : settings.groupPos1}
            </span>
            {' · '}
            <span>2nd={isInd ? settings.individualPos2 : settings.groupPos2}</span>
            {' · '}
            <span>3rd={isInd ? settings.individualPos3 : settings.groupPos3}</span>
            {' · '}
            <span>None=0</span>
          </div>
          <div>
            Grade Pts:{' '}
            <span className="font-semibold text-emerald-700">
              Grade A={isInd ? settings.individualGradeA : settings.groupGradeA}
            </span>
            {' · '}
            <span className="font-semibold text-cyan-700">
              Grade B={isInd ? settings.individualGradeB : settings.groupGradeB}
            </span>
            {' · '}
            <span>No Grade=0</span>
          </div>
        </div>
      </div>

      {/* Registered Entries Scoring Matrix */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-slate-900">
              Registered Entries ({programRegistrations.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Assign 1st, 2nd, 3rd place and Grade A / Grade B (non-podium entries may also receive Grade A or B).
            </p>
          </div>
          {existingResult && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={togglingVisibility}
                onClick={handleTogglePublic}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer ${
                  existingResult.isPublic === false
                    ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                }`}
              >
                {existingResult.isPublic === false ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" />
                    <span>Hidden from Public</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" />
                    <span>Shown on Public</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteProgramResult(existingResult.id);
                  notify(`Unpublished result for ${selectedProgram.name}.`, 'info');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Unpublish
              </button>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                <th className="py-3 px-6 font-medium">Team</th>
                <th className="py-3 px-4 font-medium">Candidate(s) &amp; Chest No.</th>
                <th className="py-3 px-4 font-medium">Position</th>
                <th className="py-3 px-4 font-medium">Grade</th>
                <th className="py-3 px-6 font-medium text-right">Calculated Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80">
              {programRegistrations.map((reg) => {
                const draft = drafts[reg.id] || { position: 0 as ResultPosition, grade: 'None' as ResultGrade };
                const pts = calculateEntryPoints(selectedProgram.itemType, draft.position, draft.grade, settings);

                return (
                  <tr key={reg.id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-6 text-sm font-medium text-slate-900">
                      {teamNameFor(reg.teamId)}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-sm text-slate-800">{reg.candidateNames.join(', ')}</div>
                      <div className="font-mono-num text-xs text-cyan-700 mt-0.5">
                        {reg.chestNumbers.join(', ')}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <select
                        aria-label={`Position for ${reg.candidateNames.join(', ')}`}
                        value={draft.position}
                        onChange={(e) => setPosition(reg.id, Number(e.target.value) as ResultPosition)}
                        className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-cyan-600 focus:bg-white focus:outline-none"
                      >
                        <option value={0}>No Position (0 pts)</option>
                        <option value={1}>1st Place (+{isInd ? settings.individualPos1 : settings.groupPos1} pts)</option>
                        <option value={2}>2nd Place (+{isInd ? settings.individualPos2 : settings.groupPos2} pts)</option>
                        <option value={3}>3rd Place (+{isInd ? settings.individualPos3 : settings.groupPos3} pts)</option>
                      </select>
                    </td>
                    <td className="py-3.5 px-4">
                      <select
                        aria-label={`Grade for ${reg.candidateNames.join(', ')}`}
                        value={draft.grade}
                        onChange={(e) => setGrade(reg.id, e.target.value as ResultGrade)}
                        className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-cyan-600 focus:bg-white focus:outline-none"
                      >
                        <option value="None">No Grade (0 pts)</option>
                        <option value="A">Grade A (+{isInd ? settings.individualGradeA : settings.groupGradeA} pts)</option>
                        <option value="B">Grade B (+{isInd ? settings.individualGradeB : settings.groupGradeB} pts)</option>
                      </select>
                    </td>
                    <td className="py-3.5 px-6 text-right font-mono-num text-sm">
                      <span className="text-slate-500">
                        {pts.positionPoints} + {pts.gradePoints} ={' '}
                      </span>
                      <span className={pts.totalPoints > 0 ? 'font-bold text-amber-700' : 'text-slate-400'}>
                        {pts.totalPoints} pts
                      </span>
                    </td>
                  </tr>
                );
              })}

              {programRegistrations.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                    No team registrations exist for this program yet. Team Leaders can register candidates from their dashboard.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Preview & Publish Bar */}
      <div className="rounded-xl border border-cyan-200 bg-cyan-50/70 p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-cyan-200/80">
          <div className="flex items-center gap-2.5">
            <Award className="h-5 w-5 text-cyan-700" />
            <div>
              <h4 className="font-display text-base font-bold text-slate-900">
                Live Publication Preview
              </h4>
              <p className="text-xs text-slate-600">
                Review exact calculated points before updating the public leaderboard.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={saving}
              onClick={handlePublishNoResult}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:border-amber-400 hover:bg-amber-50 hover:text-amber-800 transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Ban className="h-4 w-4" />
              <span>{existingResult && existingResult.entries.length === 0 ? 'Update No Result' : 'No Result'}</span>
            </button>

            <button
              type="button"
              disabled={saving || previewEntries.length === 0}
              onClick={handlePublish}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-cyan-800 transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{saving ? 'Publishing...' : existingResult ? 'Update Published Result' : 'Publish Result'}</span>
            </button>
          </div>
        </div>

        {previewEntries.length > 0 ? (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {previewEntries.map((entry) => (
              <div
                key={entry.registrationId}
                className="rounded-lg border border-slate-200 bg-white px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">
                    {entry.position > 0 ? `${entry.position}${entry.position === 1 ? 'st' : entry.position === 2 ? 'nd' : 'rd'} Place` : 'Grade Only'}
                    {entry.grade !== 'None' ? ` · Grade ${entry.grade}` : ''}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 truncate mt-0.5">
                    {entry.candidateNames.join(', ')}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {entry.teamName} ({entry.chestNumbers.join(', ')})
                  </p>
                </div>
                <div className="text-right shrink-0 font-mono-num">
                  <div className="text-lg font-bold text-amber-700">+{entry.totalPoints}</div>
                  <div className="text-[11px] text-slate-500">
                    {entry.positionPoints}+{entry.gradePoints}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : existingResult && existingResult.entries.length === 0 ? (
          <div className="mt-4 rounded-lg border border-dashed border-amber-300 bg-amber-50/80 px-4 py-3.5 text-center">
            <p className="text-sm font-semibold text-amber-900">
              Published as &ldquo;No Result&rdquo;
            </p>
            <p className="text-xs text-amber-800/80 mt-0.5">
              No participant qualified for any position or grade. Assign positions/grades above to replace it with winners.
            </p>
          </div>
        ) : (
          <p className="mt-4 text-xs text-slate-600">
            Select podium places or grades above to preview point distribution, or click &ldquo;No Result&rdquo; if no participant qualified for any position or grade.
          </p>
        )}
      </div>
    </div>
  );
}
