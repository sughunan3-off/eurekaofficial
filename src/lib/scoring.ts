import type {
  Candidate,
  CandidateSection,
  FestSettings,
  IndividualStanding,
  ItemType,
  Program,
  ProgramCategory,
  ProgramResult,
  Registration,
  ResultGrade,
  ResultPosition,
  Team,
  TeamStanding,
} from '../types/festival';

export function calculateEntryPoints(
  itemType: ItemType,
  position: ResultPosition,
  grade: ResultGrade,
  settings: FestSettings
): { positionPoints: number; gradePoints: number; totalPoints: number } {
  const isInd = itemType === 'Individual';
  let positionPoints = 0;
  if (position === 1) positionPoints = isInd ? settings.individualPos1 : settings.groupPos1;
  else if (position === 2) positionPoints = isInd ? settings.individualPos2 : settings.groupPos2;
  else if (position === 3) positionPoints = isInd ? settings.individualPos3 : settings.groupPos3;

  let gradePoints = 0;
  if (grade === 'A') gradePoints = isInd ? settings.individualGradeA : settings.groupGradeA;
  else if (grade === 'B') gradePoints = isInd ? settings.individualGradeB : settings.groupGradeB;

  return {
    positionPoints,
    gradePoints,
    totalPoints: positionPoints + gradePoints,
  };
}

export function computeTeamStandings(
  teams: Team[],
  candidates: Candidate[],
  results: ProgramResult[]
): TeamStanding[] {
  const candidateCounts = new Map<string, number>();
  for (const c of candidates) {
    candidateCounts.set(c.teamId, (candidateCounts.get(c.teamId) || 0) + 1);
  }

  const statsMap = new Map<string, Omit<TeamStanding, 'rank' | 'progressPercent'>>();
  for (const team of teams) {
    statsMap.set(team.id, {
      team,
      totalPoints: 0,
      individualPoints: 0,
      groupPoints: 0,
      goldCount: 0,
      silverCount: 0,
      bronzeCount: 0,
      gradeACount: 0,
      gradeBCount: 0,
      candidateCount: candidateCounts.get(team.id) || 0,
    });
  }

  for (const res of results) {
    for (const entry of res.entries) {
      const bucket = statsMap.get(entry.teamId);
      if (!bucket) continue;
      bucket.totalPoints += entry.totalPoints;
      if (res.itemType === 'Individual') {
        bucket.individualPoints += entry.totalPoints;
      } else {
        bucket.groupPoints += entry.totalPoints;
      }
      if (entry.position === 1) bucket.goldCount += 1;
      else if (entry.position === 2) bucket.silverCount += 1;
      else if (entry.position === 3) bucket.bronzeCount += 1;
      if (entry.grade === 'A') bucket.gradeACount += 1;
      else if (entry.grade === 'B') bucket.gradeBCount += 1;
    }
  }

  const sorted = Array.from(statsMap.values()).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.goldCount !== a.goldCount) return b.goldCount - a.goldCount;
    if (b.gradeACount !== a.gradeACount) return b.gradeACount - a.gradeACount;
    return a.team.name.localeCompare(b.team.name);
  });

  const maxPoints = sorted[0]?.totalPoints || 1;
  return sorted.map((row, index) => ({
    ...row,
    rank: index + 1,
    progressPercent: maxPoints > 0 ? Math.max(4, Math.round((row.totalPoints / maxPoints) * 100)) : 0,
  }));
}

export type ChampionScope = 'overall' | 'arts' | 'science' | string;

function isScienceCategory(category: ProgramCategory): boolean {
  const c = category.toLowerCase();
  return c.includes('science') || c.includes('stem') || c.includes('tech') || c.includes('robot') || c.includes('math') || c.includes('physics');
}

/**
 * Strictly computes Individual Champion standings (Kalaprathibha / Science Champion)
 * using INDIVIDUAL item results ONLY. Group items are explicitly excluded.
 */
export function computeIndividualStandings(
  candidates: Candidate[],
  teams: Team[],
  results: ProgramResult[],
  scope: ChampionScope = 'overall',
  sectionFilter: CandidateSection | 'All' = 'All'
): IndividualStanding[] {
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const map = new Map<string, Omit<IndividualStanding, 'rank' | 'isTied'>>();

  for (const cand of candidates) {
    if (sectionFilter !== 'All' && cand.section !== sectionFilter) continue;
    const team = teamMap.get(cand.teamId);
    map.set(cand.id, {
      candidate: cand,
      teamName: team?.name || 'Unassigned',
      teamCode: team?.code || '---',
      teamAccent: team?.accentColor || '#0891B2',
      totalIndividualPoints: 0,
      sciencePoints: 0,
      artsPoints: 0,
      eventCount: 0,
      scienceEventCount: 0,
      artsEventCount: 0,
      firstPlaces: 0,
      secondPlaces: 0,
      thirdPlaces: 0,
      gradeACount: 0,
      gradeBCount: 0,
    });
  }

  for (const res of results) {
    // CRITICAL INVARIANT: Group items NEVER count toward Individual Champion standings
    if (res.itemType !== 'Individual') continue;

    const sci = isScienceCategory(res.category);
    const matchesScope =
      scope === 'overall' ||
      (scope === 'science' && sci) ||
      (scope === 'arts' && !sci) ||
      res.category.toLowerCase() === scope.toLowerCase();

    for (const entry of res.entries) {
      const candidateId = entry.candidateIds[0];
      if (!candidateId) continue;
      const bucket = map.get(candidateId);
      if (!bucket) continue;

      if (sci) {
        bucket.sciencePoints += entry.totalPoints;
        bucket.scienceEventCount += 1;
      } else {
        bucket.artsPoints += entry.totalPoints;
        bucket.artsEventCount += 1;
      }

      if (!matchesScope) continue;

      bucket.totalIndividualPoints += entry.totalPoints;
      bucket.eventCount += 1;
      if (entry.position === 1) bucket.firstPlaces += 1;
      else if (entry.position === 2) bucket.secondPlaces += 1;
      else if (entry.position === 3) bucket.thirdPlaces += 1;
      if (entry.grade === 'A') bucket.gradeACount += 1;
      else if (entry.grade === 'B') bucket.gradeBCount += 1;
    }
  }

  const active = Array.from(map.values())
    .filter((row) => row.totalIndividualPoints > 0 || row.eventCount > 0)
    .sort((a, b) => {
      if (b.totalIndividualPoints !== a.totalIndividualPoints) {
        return b.totalIndividualPoints - a.totalIndividualPoints;
      }
      if (b.firstPlaces !== a.firstPlaces) return b.firstPlaces - a.firstPlaces;
      if (b.gradeACount !== a.gradeACount) return b.gradeACount - a.gradeACount;
      if (b.secondPlaces !== a.secondPlaces) return b.secondPlaces - a.secondPlaces;
      return a.candidate.name.localeCompare(b.candidate.name);
    });

  return active.map((row, idx) => {
    const prev = idx > 0 ? active[idx - 1] : null;
    const next = idx < active.length - 1 ? active[idx + 1] : null;
    const isTied =
      (prev !== null && prev.totalIndividualPoints === row.totalIndividualPoints) ||
      (next !== null && next.totalIndividualPoints === row.totalIndividualPoints);

    return {
      ...row,
      rank: idx + 1,
      isTied,
    };
  });
}

export function getCandidateRegistrationCounts(
  candidateId: string,
  registrations: Registration[],
  excludeRegistrationId?: string
): { individualCount: number; groupCount: number } {
  let individualCount = 0;
  let groupCount = 0;
  for (const reg of registrations) {
    if (excludeRegistrationId && reg.id === excludeRegistrationId) continue;
    if (reg.candidateIds.includes(candidateId)) {
      if (reg.itemType === 'Individual') individualCount += 1;
      else groupCount += 1;
    }
  }
  return { individualCount, groupCount };
}

export function validateRegistrationAttempt(params: {
  program: Program;
  teamId: string;
  selectedCandidateIds: string[];
  candidates: Candidate[];
  registrations: Registration[];
  settings: FestSettings;
  editingRegistrationId?: string;
  bypassClosed?: boolean;
  overrideLimits?: boolean;
}): { ok: true } | { ok: false; reason: string } {
  const {
    program,
    teamId,
    selectedCandidateIds,
    candidates,
    registrations,
    settings,
    editingRegistrationId,
    bypassClosed = false,
    overrideLimits = false,
  } = params;

  if (!bypassClosed && !program.registrationOpen) {
    return { ok: false, reason: `Registration is currently closed for ${program.name}.` };
  }

  if (selectedCandidateIds.length === 0) {
    return { ok: false, reason: 'Select at least one candidate to register.' };
  }

  if (program.itemType === 'Individual' && selectedCandidateIds.length !== 1) {
    return { ok: false, reason: 'Individual programs accept exactly 1 candidate per entry.' };
  }

  if (!overrideLimits && program.itemType === 'Group' && selectedCandidateIds.length > program.groupSize) {
    return {
      ok: false,
      reason: `Group size limit exceeded: maximum ${program.groupSize} members per entry for ${program.name}.`,
    };
  }

  if (selectedCandidateIds.length > 12) {
    return { ok: false, reason: 'A single entry cannot exceed 12 members.' };
  }

  const teamEntriesForProgram = registrations.filter(
    (r) => r.programId === program.id && r.teamId === teamId && r.id !== editingRegistrationId
  );

  if (!overrideLimits && teamEntriesForProgram.length >= program.maxParticipantsPerTeam) {
    return {
      ok: false,
      reason: `Team slot limit reached: maximum ${program.maxParticipantsPerTeam} ${
        program.maxParticipantsPerTeam === 1 ? 'entry' : 'entries'
      } allowed per team in ${program.name}.`,
    };
  }

  const requiredSection = (program.section || 'General').trim();
  const enforceSection = !overrideLimits && requiredSection.toLowerCase() !== 'general';

  for (const cid of selectedCandidateIds) {
    const candidate = candidates.find((c) => c.id === cid);
    if (!candidate || candidate.teamId !== teamId) {
      return { ok: false, reason: 'Selected candidate does not belong to the selected team.' };
    }

    if (enforceSection && candidate.section.trim().toLowerCase() !== requiredSection.toLowerCase()) {
      return {
        ok: false,
        reason: `${candidate.name} (${candidate.section}) is not eligible for ${requiredSection} section program "${program.name}".`,
      };
    }

    const alreadyInProgram = teamEntriesForProgram.some((r) => r.candidateIds.includes(cid));
    if (alreadyInProgram) {
      return {
        ok: false,
        reason: `${candidate.name} (${candidate.chestNumber}) is already registered in ${program.name}.`,
      };
    }

    if (!overrideLimits) {
      const counts = getCandidateRegistrationCounts(cid, registrations, editingRegistrationId);
      if (program.itemType === 'Individual' && counts.individualCount >= settings.maxIndividualItems) {
        return {
          ok: false,
          reason: `Limit reached: ${candidate.name} is already registered in max ${settings.maxIndividualItems} Individual items.`,
        };
      }
      if (program.itemType === 'Group' && counts.groupCount >= settings.maxGroupItems) {
        return {
          ok: false,
          reason: `Limit reached: ${candidate.name} is already registered in max ${settings.maxGroupItems} Group items.`,
        };
      }
    }
  }

  return { ok: true };
}
