import {
  HistoricalQuestionRecord,
  Subject,
  Topic,
  WorkspaceState,
} from '../types';

export const DEFAULT_OWNER_USER_ID = 'lauraferreiradvo@gmail.com';

export interface QuestionMetricBucket {
  total: number;
  correct: number;
  errors: number;
  accuracyPct: number | null; // 0..100 with full float precision
  errorPct: number | null; // 0..100 with full float precision
}

export interface SubjectQuestionBreakdown {
  subjectId: string;
  subjectName: string;
  imported: QuestionMetricBucket;
  system: QuestionMetricBucket;
  accumulated: QuestionMetricBucket;
  recordsCount: number;
}

export interface WorkspaceQuestionStats {
  imported: QuestionMetricBucket;
  system: QuestionMetricBucket;
  accumulated: QuestionMetricBucket;
  bySubject: Record<string, SubjectQuestionBreakdown>;
  recordsCount: number;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatPct2(pct: number | null, fallback = '—'): string {
  if (pct === null || !Number.isFinite(pct)) return fallback;
  return `${round2(pct).toFixed(2).replace('.', ',')}%`;
}

export function formatIntPTBR(value: number): string {
  return Math.round(value).toLocaleString('pt-BR');
}

export function buildQuestionBucket(total: number, correct: number): QuestionMetricBucket {
  const safeTotal = Math.max(0, Math.round(total));
  const safeCorrect = Math.min(safeTotal, Math.max(0, Math.round(correct)));
  const errors = Math.max(0, safeTotal - safeCorrect);
  if (safeTotal <= 0) {
    return {
      total: 0,
      correct: 0,
      errors: 0,
      accuracyPct: null,
      errorPct: null,
    };
  }
  return {
    total: safeTotal,
    correct: safeCorrect,
    errors,
    accuracyPct: round2((safeCorrect / safeTotal) * 100),
    errorPct: round2((errors / safeTotal) * 100),
  };
}

export function getActiveUserId(workspace: WorkspaceState): string {
  return workspace.ownerUserId || DEFAULT_OWNER_USER_ID;
}

export function getUserQuestionRecords(
  workspace: WorkspaceState
): HistoricalQuestionRecord[] {
  const userId = getActiveUserId(workspace);
  return (workspace.questionHistoryRecords ?? []).filter(
    (rec) => !rec.userId || rec.userId === userId
  );
}

/**
 * Computes imported, system (post-migration topics), and accumulated question stats
 * for a single subject (optionally scoped to a subset of its topics).
 */
export function getSubjectQuestionStats(
  workspace: WorkspaceState,
  subject: Subject,
  scopedTopics?: Topic[]
): SubjectQuestionBreakdown {
  const records = getUserQuestionRecords(workspace).filter(
    (rec) => rec.subjectId === subject.id
  );

  let impTotal = 0;
  let impCorrect = 0;
  for (const rec of records) {
    impTotal += Math.max(0, rec.totalQuestions);
    impCorrect += Math.max(0, rec.correctQuestions);
  }

  const topics = scopedTopics ?? subject.topics;
  const unassigned = scopedTopics ? undefined : subject.unassignedFlashcardQuestions;
  let sysTotal = unassigned?.total ?? 0;
  let sysCorrect = unassigned?.correct ?? 0;
  for (const t of topics) {
    sysTotal += Math.max(0, t.questionsTotal);
    sysCorrect += Math.max(0, t.questionsCorrect);
  }

  return {
    subjectId: subject.id,
    subjectName: subject.name,
    imported: buildQuestionBucket(impTotal, impCorrect),
    system: buildQuestionBucket(sysTotal, sysCorrect),
    accumulated: buildQuestionBucket(impTotal + sysTotal, impCorrect + sysCorrect),
    recordsCount: records.length,
  };
}

/**
 * Computes global weighted question statistics dynamically from persisted database records,
 * separating imported historical balance, system-recorded questions, and accumulated totals.
 */
export function computeWorkspaceQuestionStats(
  workspace: WorkspaceState,
  scopedSubjects?: Subject[],
  allowedTopicIds?: Set<string> | null
): WorkspaceQuestionStats {
  const subjects = scopedSubjects ?? workspace.subjects;
  const records = getUserQuestionRecords(workspace);
  const bySubject: Record<string, SubjectQuestionBreakdown> = {};

  let totalImpQ = 0;
  let totalImpCorr = 0;
  let totalSysQ = 0;
  let totalSysCorr = 0;
  let matchedRecordsCount = 0;

  for (const sub of subjects) {
    const relevantTopics = allowedTopicIds
      ? sub.topics.filter((t) => allowedTopicIds.has(t.id))
      : undefined;
    const breakdown = getSubjectQuestionStats(workspace, sub, relevantTopics);
    bySubject[sub.id] = breakdown;

    totalImpQ += breakdown.imported.total;
    totalImpCorr += breakdown.imported.correct;
    totalSysQ += breakdown.system.total;
    totalSysCorr += breakdown.system.correct;
    matchedRecordsCount += breakdown.recordsCount;
  }

  // Include any orphaned historical records if viewing global workspace
  if (!scopedSubjects) {
    const subjectIds = new Set(subjects.map((s) => s.id));
    for (const rec of records) {
      if (!subjectIds.has(rec.subjectId)) {
        totalImpQ += Math.max(0, rec.totalQuestions);
        totalImpCorr += Math.max(0, rec.correctQuestions);
        matchedRecordsCount++;
      }
    }

    // Apply manual global KPI offset (if any) strictly to system totals
    const offsetQ = workspace.kpiAdjustments?.questionsTotalOffset ?? 0;
    const offsetCorr = workspace.kpiAdjustments?.questionsCorrectOffset ?? 0;
    if (offsetQ !== 0 || offsetCorr !== 0) {
      totalSysQ = Math.max(0, totalSysQ + offsetQ);
      totalSysCorr = Math.min(totalSysQ, Math.max(0, totalSysCorr + offsetCorr));
    }
  }

  return {
    imported: buildQuestionBucket(totalImpQ, totalImpCorr),
    system: buildQuestionBucket(totalSysQ, totalSysCorr),
    accumulated: buildQuestionBucket(totalImpQ + totalSysQ, totalImpCorr + totalSysCorr),
    bySubject,
    recordsCount: matchedRecordsCount,
  };
}
