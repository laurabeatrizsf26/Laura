import {
  ActivityLogEntry,
  HistoricalQuestionRecord,
  PastelTheme,
  QuestionImportBatchReport,
  QuestionImportSubjectMapping,
  Subject,
  WorkspaceState,
} from '../types';
import { normalizeTextKey } from './historyMigration';
import {
  DEFAULT_OWNER_USER_ID,
  SubjectQuestionBreakdown,
  computeWorkspaceQuestionStats,
  formatIntPTBR,
  formatPct2,
  round2,
} from './questionStats';
import { PASTEL_ORDER } from './theme';

export interface RawQuestionPerformanceRow {
  id_origem: string;
  disciplina_original: string;
  total_questoes: number;
  acertos: number;
  erros: number;
  percentual_acertos_original: number;
  percentual_erros_original: number;
  percentual_acertos_calculado: number;
  percentual_erros_calculado: number;
  campo_original_nao_identificado?: string | number | null;
}

export interface QuestionValidationSummary {
  recordsCount: number;
  disciplinesWithHistoryCount: number;
  imported: {
    totalQuestions: number;
    correctQuestions: number;
    wrongQuestions: number;
    accuracyPct: number | null;
    errorPct: number | null;
  };
  system: {
    totalQuestions: number;
    correctQuestions: number;
    wrongQuestions: number;
    accuracyPct: number | null;
    errorPct: number | null;
  };
  accumulated: {
    totalQuestions: number;
    correctQuestions: number;
    wrongQuestions: number;
    accuracyPct: number | null;
    errorPct: number | null;
  };
  byDiscipline: SubjectQuestionBreakdown[];
}

/**
 * Disciplines listed in Section 6 that have their own scope and MUST NEVER
 * be auto-merged into broader or existing subjects.
 */
const PROTECTED_DISTINCT_DISCIPLINE_KEYS = new Set([
  'direito administrativo estadual e do df',
  'direito constitucional estadual e distrital',
  'legislacao civil e processual civil especial',
  'legislacao penal e processual penal especial',
  'legislacao especifica dos tribunais estaduais',
  'legislacao especifica dos tribunais federais',
  'legislacao das casas legislativas',
  'afo, direito financeiro e contabilidade publica',
  'direito da crianca e do adolescente',
]);

/**
 * Exact nomenclature equivalence rules compatible with the existing system
 * (Section 6) and avoiding duplicate subjects.
 */
const QUESTION_DISCIPLINE_EQUIVALENCE: Record<
  string,
  {
    canonicalKey: string;
    preferredName: string;
    preferredId?: string;
    relatedSubjectIds?: string[];
    weight?: number;
    color?: PastelTheme;
  }
> = {
  'direito administrativo (doutrina e leis federais)': {
    canonicalKey: 'direito administrativo',
    preferredName: 'Direito Administrativo',
    preferredId: 'sub_adm',
  },
  'direito administrativo': {
    canonicalKey: 'direito administrativo',
    preferredName: 'Direito Administrativo',
    preferredId: 'sub_adm',
  },
  'direito constitucional (cf/1988 e doutrina)': {
    canonicalKey: 'direito constitucional',
    preferredName: 'Direito Constitucional',
    preferredId: 'sub_const',
  },
  'direito constitucional': {
    canonicalKey: 'direito constitucional',
    preferredName: 'Direito Constitucional',
    preferredId: 'sub_const',
  },
  'lingua portuguesa (portugues)': {
    canonicalKey: 'lingua portuguesa',
    preferredName: 'Língua Portuguesa',
    preferredId: 'sub_portugues',
  },
  'lingua portuguesa': {
    canonicalKey: 'lingua portuguesa',
    preferredName: 'Língua Portuguesa',
    preferredId: 'sub_portugues',
  },
  portugues: {
    canonicalKey: 'lingua portuguesa',
    preferredName: 'Língua Portuguesa',
    preferredId: 'sub_portugues',
  },
  'direito empresarial (comercial)': {
    canonicalKey: 'direito empresarial',
    preferredName: 'Direito Empresarial',
    preferredId: 'sub_empresarial',
    weight: 3,
  },
  'direito empresarial': {
    canonicalKey: 'direito empresarial',
    preferredName: 'Direito Empresarial',
    preferredId: 'sub_empresarial',
    weight: 3,
  },
  'direito processual civil': {
    canonicalKey: 'direito processual civil',
    preferredName: 'Processo Civil',
    preferredId: 'sub_proc_civil',
  },
  'processo civil': {
    canonicalKey: 'direito processual civil',
    preferredName: 'Processo Civil',
    preferredId: 'sub_proc_civil',
  },
  'direito civil': {
    canonicalKey: 'direito civil',
    preferredName: 'Direito Civil',
    preferredId: 'sub_civil',
  },
  'direito penal': {
    canonicalKey: 'direito penal',
    preferredName: 'Direito Penal',
    preferredId: 'sub_penal',
  },
  'direito processual penal': {
    canonicalKey: 'direito processual penal',
    preferredName: 'Direito Processual Penal',
    preferredId: 'sub_proc_penal',
  },
  'direito tributario': {
    canonicalKey: 'direito tributario',
    preferredName: 'Direito Tributário',
    preferredId: 'sub_tributario',
  },
  'direito ambiental': {
    canonicalKey: 'direito ambiental',
    preferredName: 'Direito Ambiental',
    preferredId: 'sub_ambiental',
  },
  'direito digital': {
    canonicalKey: 'direito digital',
    preferredName: 'Direito Digital',
    preferredId: 'sub_digital',
  },
  'direito do trabalho': {
    canonicalKey: 'direito do trabalho',
    preferredName: 'Direito do Trabalho',
    preferredId: 'sub_trabalho',
  },
  // Broad / distinct scopes preserved cleanly with optional hierarchy link
  'afo, direito financeiro e contabilidade publica': {
    canonicalKey: 'afo, direito financeiro e contabilidade publica',
    preferredName: 'AFO, Direito Financeiro e Contabilidade Pública',
    preferredId: 'sub_qh_afo_fin_cont',
    relatedSubjectIds: ['sub_financeiro'],
    weight: 4,
    color: 'lavender',
  },
  'direito administrativo estadual e do df': {
    canonicalKey: 'direito administrativo estadual e do df',
    preferredName: 'Direito Administrativo Estadual e do DF',
    preferredId: 'sub_qh_adm_est_df',
    relatedSubjectIds: ['sub_adm'],
    weight: 3,
  },
  'direito constitucional estadual e distrital': {
    canonicalKey: 'direito constitucional estadual e distrital',
    preferredName: 'Direito Constitucional Estadual e Distrital',
    preferredId: 'sub_qh_const_est_df',
    relatedSubjectIds: ['sub_const'],
    weight: 3,
  },
  'legislacao civil e processual civil especial': {
    canonicalKey: 'legislacao civil e processual civil especial',
    preferredName: 'Legislação Civil e Processual Civil Especial',
    preferredId: 'sub_qh_leg_civ_pc_esp',
    relatedSubjectIds: ['sub_civil', 'sub_proc_civil'],
    weight: 3,
  },
  'legislacao penal e processual penal especial': {
    canonicalKey: 'legislacao penal e processual penal especial',
    preferredName: 'Legislação Penal e Processual Penal Especial',
    preferredId: 'sub_qh_leg_pen_pp_esp',
    relatedSubjectIds: ['sub_penal', 'sub_proc_penal'],
    weight: 3,
  },
  'legislacao especifica dos tribunais estaduais': {
    canonicalKey: 'legislacao especifica dos tribunais estaduais',
    preferredName: 'Legislação Específica dos Tribunais Estaduais',
    preferredId: 'sub_qh_leg_trib_est',
    weight: 2,
  },
  'legislacao especifica dos tribunais federais': {
    canonicalKey: 'legislacao especifica dos tribunais federais',
    preferredName: 'Legislação Específica dos Tribunais Federais',
    preferredId: 'sub_qh_leg_trib_fed',
    weight: 2,
  },
  'legislacao das casas legislativas': {
    canonicalKey: 'legislacao das casas legislativas',
    preferredName: 'Legislação das Casas Legislativas',
    preferredId: 'sub_qh_leg_casas_leg',
    weight: 4,
  },
  'direito da crianca e do adolescente': {
    canonicalKey: 'direito da crianca e do adolescente',
    preferredName: 'Direito da Criança e do Adolescente',
    preferredId: 'sub_qh_dca',
    weight: 3,
  },
  'administracao geral e publica': {
    canonicalKey: 'administracao geral e publica',
    preferredName: 'Administração Geral e Pública',
    preferredId: 'sub_qh_adm_geral_pub',
    weight: 4,
  },
  'gestao de projetos (pmbok)': {
    canonicalKey: 'gestao de projetos (pmbok)',
    preferredName: 'Gestão de Projetos (PMBOK)',
    preferredId: 'sub_qh_pmbok',
    weight: 3,
  },
  'atualidades e conhecimentos gerais': {
    canonicalKey: 'atualidades e conhecimentos gerais',
    preferredName: 'Atualidades e Conhecimentos Gerais',
    preferredId: 'sub_qh_atualidades',
    weight: 3,
  },
  'ciencias politicas': {
    canonicalKey: 'ciencias politicas',
    preferredName: 'Ciências Políticas',
    preferredId: 'sub_qh_ciencias_politicas',
    weight: 3,
  },
  'ti - ciencia de dados e inteligencia artificial': {
    canonicalKey: 'ti - ciencia de dados e inteligencia artificial',
    preferredName: 'TI - Ciência de Dados e Inteligência Artificial',
    preferredId: 'sub_qh_ti_ia',
    weight: 3,
  },
};

function getSubjectMatchKey(name: string): string {
  const norm = normalizeTextKey(name);
  if (PROTECTED_DISTINCT_DISCIPLINE_KEYS.has(norm)) {
    return norm;
  }
  const mapped = QUESTION_DISCIPLINE_EQUIVALENCE[norm];
  if (mapped) return mapped.canonicalKey;
  if (norm === 'processo civil') return 'direito processual civil';
  return norm;
}

function slugifyId(text: string): string {
  return normalizeTextKey(text)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

function parseCSVLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

function parsePtBrOrFloatNumber(val: unknown): number {
  if (typeof val === 'number') return val;
  if (typeof val !== 'string') return NaN;
  const cleaned = val.trim().replace('%', '').replace(',', '.');
  return Number(cleaned);
}

export function parseQuestionPerformanceInput(
  rawContent: string,
  hintFormat?: 'json' | 'csv'
): { rows: RawQuestionPerformanceRow[]; parseErrors: string[] } {
  const cleaned = rawContent.replace(/^\uFEFF/, '').trim();
  const parseErrors: string[] = [];

  if (!cleaned) {
    return { rows: [], parseErrors: ['Arquivo ou conteúdo de questões vazio.'] };
  }

  const looksJson =
    hintFormat === 'json' || cleaned.startsWith('{') || cleaned.startsWith('[');

  const validateAndBuildRow = (
    r: Record<string, unknown>,
    idxLabel: string
  ): RawQuestionPerformanceRow | null => {
    const idOrigem = String(r.id_origem ?? '').trim();
    const disciplina = String(r.disciplina_original ?? r.disciplina ?? '').trim();
    const totalQuestoes = Number(r.total_questoes);
    const acertos = Number(r.acertos);
    const erros = Number(r.erros);

    if (
      !idOrigem ||
      !disciplina ||
      !Number.isFinite(totalQuestoes) ||
      !Number.isFinite(acertos) ||
      !Number.isFinite(erros) ||
      totalQuestoes < 0 ||
      acertos < 0 ||
      erros < 0
    ) {
      parseErrors.push(`${idxLabel} (${idOrigem || 'sem id'}) com campos inválidos.`);
      return null;
    }

    const intTotal = Math.round(totalQuestoes);
    const intAcertos = Math.round(acertos);
    const intErros = Math.round(erros);

    if (intAcertos + intErros !== intTotal) {
      parseErrors.push(
        `${idxLabel} (${idOrigem}): soma acertos (${intAcertos}) + erros (${intErros}) diverge do total (${intTotal}).`
      );
      return null;
    }

    const origAcc = parsePtBrOrFloatNumber(r.percentual_acertos_original);
    const origErr = parsePtBrOrFloatNumber(r.percentual_erros_original);
    const calcAcc =
      intTotal > 0 ? round2((intAcertos / intTotal) * 100) : 0;
    const calcErr =
      intTotal > 0 ? round2((intErros / intTotal) * 100) : 0;

    return {
      id_origem: idOrigem,
      disciplina_original: disciplina,
      total_questoes: intTotal,
      acertos: intAcertos,
      erros: intErros,
      percentual_acertos_original: Number.isFinite(origAcc) ? origAcc : calcAcc,
      percentual_erros_original: Number.isFinite(origErr) ? origErr : calcErr,
      percentual_acertos_calculado: calcAcc,
      percentual_erros_calculado: calcErr,
      campo_original_nao_identificado:
        r.campo_original_nao_identificado !== undefined
          ? (r.campo_original_nao_identificado as string | number | null)
          : null,
    };
  };

  if (looksJson) {
    try {
      const parsed = JSON.parse(cleaned) as
        | unknown[]
        | {
            registros?: unknown[];
            desempenho?: unknown[];
            questoes?: unknown[];
            disciplinas?: unknown[];
            dados?: unknown[];
          };
      const list = Array.isArray(parsed)
        ? parsed
        : parsed.registros ??
          parsed.desempenho ??
          parsed.questoes ??
          parsed.disciplinas ??
          parsed.dados ??
          null;

      if (!Array.isArray(list)) {
        return {
          rows: [],
          parseErrors: [
            'JSON inválido: esperado um array ou propriedade "registros"/"desempenho"/"disciplinas".',
          ],
        };
      }

      const rows: RawQuestionPerformanceRow[] = [];
      list.forEach((item, idx) => {
        if (!item || typeof item !== 'object') {
          parseErrors.push(`Registro #${idx + 1} inválido.`);
          return;
        }
        const built = validateAndBuildRow(
          item as Record<string, unknown>,
          `Registro #${idx + 1}`
        );
        if (built) rows.push(built);
      });

      return { rows, parseErrors };
    } catch {
      return { rows: [], parseErrors: ['Falha ao interpretar o JSON fornecido.'] };
    }
  }

  // CSV parsing
  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return { rows: [], parseErrors: ['CSV sem linhas de dados.'] };
  }

  const delimiter = lines[0].includes(';') ? ';' : ',';
  const headers = parseCSVLine(lines[0], delimiter).map((h) => h.trim());
  const rows: RawQuestionPerformanceRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCSVLine(lines[i], delimiter);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = (cols[idx] ?? '').trim();
    });
    const built = validateAndBuildRow(obj, `Linha ${i + 1}`);
    if (built) rows.push(built);
  }

  return { rows, parseErrors };
}

export function importQuestionPerformanceIntoWorkspace(
  workspace: WorkspaceState,
  rows: RawQuestionPerformanceRow[],
  options?: { batchId?: string; sourceFileName?: string; userId?: string }
): { workspace: WorkspaceState; report: QuestionImportBatchReport } {
  const importedAt = new Date().toISOString();
  const userId = options?.userId || workspace.ownerUserId || DEFAULT_OWNER_USER_ID;
  const batchId = options?.batchId || `q_lote_${Date.now()}`;
  const sourceFileName = options?.sourceFileName || 'desempenho_questoes';

  const existingRecords = [...(workspace.questionHistoryRecords ?? [])];
  // Composite idempotency key: (userId, originId)
  const existingKeys = new Set(
    existingRecords.map((rec) => `${rec.userId || userId}::${rec.originId}`)
  );

  // Clone subjects safely without creating any fictional topics or sessions
  const nextSubjects: Subject[] = workspace.subjects.map((sub) => ({
    ...sub,
    topics: sub.topics.map((t) => ({
      ...t,
      pillars: { ...t.pillars },
      errorNotebook: { ...t.errorNotebook },
      srs: { ...t.srs, history: [...t.srs.history] },
    })),
  }));

  const initialSubjectIds = new Set(workspace.subjects.map((s) => s.id));
  const reusedSubjectIds = new Set<string>();
  const createdSubjectIds: string[] = [];
  const mappingReport: QuestionImportSubjectMapping[] = [];
  const newRecords: HistoricalQuestionRecord[] = [];
  const errors: string[] = [];

  let importedCount = 0;
  let skippedDuplicatesCount = 0;
  let totalQuestionsImported = 0;
  let totalCorrectImported = 0;
  let totalErrorsImported = 0;

  const findOrCreateSubject = (
    originalDisciplineName: string
  ): {
    subject: Subject;
    action: 'reused' | 'created';
    relatedSubjectIds?: string[];
  } => {
    const normOrig = normalizeTextKey(originalDisciplineName);
    const meta = QUESTION_DISCIPLINE_EQUIVALENCE[normOrig];
    const targetMatchKey = getSubjectMatchKey(originalDisciplineName);

    // 1. Check preferred ID first (only if not a protected distinct discipline or if exact match)
    let matched: Subject | undefined;
    if (meta?.preferredId) {
      matched = nextSubjects.find((s) => s.id === meta.preferredId);
    }

    // 2. Match by canonical key across existing subjects (respecting protected scopes)
    if (!matched) {
      matched = nextSubjects.find((s) => getSubjectMatchKey(s.name) === targetMatchKey);
    }

    if (matched) {
      const action = initialSubjectIds.has(matched.id) ? 'reused' : 'created';
      if (action === 'reused') {
        reusedSubjectIds.add(matched.id);
      }
      return {
        subject: matched,
        action,
        relatedSubjectIds: meta?.relatedSubjectIds,
      };
    }

    // 3. Create new subject cleanly with 0 fictional topics
    const newId = meta?.preferredId || `sub_qh_${slugifyId(originalDisciplineName)}`;
    const uniqueId = nextSubjects.some((s) => s.id === newId)
      ? `${newId}_${nextSubjects.length + 1}`
      : newId;

    const newSubject: Subject = {
      id: uniqueId,
      name: meta?.preferredName || originalDisciplineName.trim(),
      color: meta?.color || PASTEL_ORDER[nextSubjects.length % PASTEL_ORDER.length],
      weight: meta?.weight ?? 3,
      difficulty: 'media',
      topics: [],
    };
    nextSubjects.push(newSubject);
    createdSubjectIds.push(newSubject.id);

    return {
      subject: newSubject,
      action: 'created',
      relatedSubjectIds: meta?.relatedSubjectIds,
    };
  };

  for (const row of rows) {
    const compositeKey = `${userId}::${row.id_origem}`;
    if (existingKeys.has(compositeKey)) {
      skippedDuplicatesCount++;
      continue;
    }
    existingKeys.add(compositeKey);

    if (row.acertos + row.erros !== row.total_questoes) {
      errors.push(
        `Registro ${row.id_origem} ignorado por divergência entre total (${row.total_questoes}) e acertos+erros (${row.acertos + row.erros}).`
      );
      continue;
    }

    const { subject, action, relatedSubjectIds } = findOrCreateSubject(
      row.disciplina_original
    );

    const calcAcc =
      row.total_questoes > 0
        ? round2((row.acertos / row.total_questoes) * 100)
        : 0;
    const calcErr =
      row.total_questoes > 0
        ? round2((row.erros / row.total_questoes) * 100)
        : 0;

    const record: HistoricalQuestionRecord = {
      id: `qh_${row.id_origem}`,
      originId: row.id_origem,
      importBatchId: batchId,
      userId,
      importedAt,
      subjectId: subject.id,
      relatedSubjectIds:
        relatedSubjectIds && relatedSubjectIds.length > 0
          ? relatedSubjectIds
          : undefined,
      originalDisciplineName: row.disciplina_original,
      totalQuestions: row.total_questoes,
      correctQuestions: row.acertos,
      wrongQuestions: row.erros,
      originalAccuracyPct: row.percentual_acertos_original,
      originalErrorPct: row.percentual_erros_original,
      calculatedAccuracyPct: calcAcc,
      calculatedErrorPct: calcErr,
      unidentifiedFieldRaw: row.campo_original_nao_identificado ?? null,
    };

    newRecords.push(record);
    mappingReport.push({
      originId: row.id_origem,
      originalDisciplineName: row.disciplina_original,
      subjectId: subject.id,
      subjectName: subject.name,
      action,
      relatedSubjectIds,
    });

    importedCount++;
    totalQuestionsImported += row.total_questoes;
    totalCorrectImported += row.acertos;
    totalErrorsImported += row.erros;
  }

  const weightedAccuracyPct =
    totalQuestionsImported > 0
      ? round2((totalCorrectImported / totalQuestionsImported) * 100)
      : 0;
  const weightedErrorPct =
    totalQuestionsImported > 0
      ? round2((totalErrorsImported / totalQuestionsImported) * 100)
      : 0;

  const report: QuestionImportBatchReport = {
    batchId,
    userId,
    importedAt,
    sourceFileName,
    totalIdentified: rows.length,
    importedCount,
    skippedDuplicatesCount,
    reusedSubjectsCount: reusedSubjectIds.size,
    createdSubjectsCount: createdSubjectIds.length,
    totalQuestionsImported,
    totalCorrectImported,
    totalErrorsImported,
    weightedAccuracyPct,
    weightedErrorPct,
    errors,
    createdSubjectIds,
    reusedSubjectMapping: mappingReport,
  };

  const migrationLog: ActivityLogEntry | null =
    importedCount > 0
      ? {
          id: `log_q_import_${Date.now()}`,
          timestamp: importedAt,
          category: 'questoes',
          action: 'Histórico de questões importado',
          details: `${importedCount} disciplinas consolidadas · ${formatIntPTBR(
            totalQuestionsImported
          )} questões (${formatIntPTBR(totalCorrectImported)} acertos · ${formatIntPTBR(
            totalErrorsImported
          )} erros · ${formatPct2(weightedAccuracyPct)})`,
          metricLabel: `${formatIntPTBR(totalQuestionsImported)} questões`,
          importBatchId: batchId,
        }
      : null;

  return {
    workspace: {
      ...workspace,
      ownerUserId: userId,
      subjects: nextSubjects,
      questionHistoryRecords: [...existingRecords, ...newRecords],
      questionImportBatches:
        importedCount > 0
          ? [report, ...(workspace.questionImportBatches ?? [])]
          : workspace.questionImportBatches ?? [],
      activityLogs: migrationLog
        ? [migrationLog, ...(workspace.activityLogs ?? [])].slice(0, 600)
        : workspace.activityLogs,
    },
    report,
  };
}

export function rollbackQuestionImportBatch(
  workspace: WorkspaceState,
  batchId: string
): { workspace: WorkspaceState; removedCount: number } {
  const targetReport = (workspace.questionImportBatches ?? []).find(
    (b) => b.batchId === batchId
  );
  const currentRecords = workspace.questionHistoryRecords ?? [];
  const remainingRecords = currentRecords.filter(
    (r) => r.importBatchId !== batchId
  );
  const removedCount = currentRecords.length - remainingRecords.length;

  const createdSubjectSet = new Set(targetReport?.createdSubjectIds ?? []);
  const usedSubjectIds = new Set<string>();

  for (const r of remainingRecords) {
    usedSubjectIds.add(r.subjectId);
  }
  for (const s of workspace.studySessions ?? []) {
    if (s.subjectId) usedSubjectIds.add(s.subjectId);
    s.relatedSubjectIds?.forEach((id) => usedSubjectIds.add(id));
  }

  const cleanedSubjects = workspace.subjects.filter((sub) => {
    if (!createdSubjectSet.has(sub.id)) return true;
    if (usedSubjectIds.has(sub.id)) return true;
    if (sub.topics.some((t) => t.questionsTotal > 0 || t.studyMinutes > 0 || t.srs.history.length > 0)) {
      return true;
    }
    return false;
  });

  return {
    workspace: {
      ...workspace,
      subjects: cleanedSubjects,
      questionHistoryRecords: remainingRecords,
      questionImportBatches: (workspace.questionImportBatches ?? []).filter(
        (b) => b.batchId !== batchId
      ),
      activityLogs: (workspace.activityLogs ?? []).filter(
        (l) => l.importBatchId !== batchId
      ),
    },
    removedCount,
  };
}

export function computeQuestionHistoryValidation(
  workspace: WorkspaceState
): QuestionValidationSummary {
  const stats = computeWorkspaceQuestionStats(workspace);
  const byDiscipline = Object.values(stats.bySubject)
    .filter((b) => b.accumulated.total > 0 || b.imported.total > 0 || b.system.total > 0)
    .sort((a, b) => b.accumulated.total - a.accumulated.total);

  return {
    recordsCount: stats.recordsCount,
    disciplinesWithHistoryCount: Object.values(stats.bySubject).filter(
      (b) => b.imported.total > 0
    ).length,
    imported: {
      totalQuestions: stats.imported.total,
      correctQuestions: stats.imported.correct,
      wrongQuestions: stats.imported.errors,
      accuracyPct: stats.imported.accuracyPct,
      errorPct: stats.imported.errorPct,
    },
    system: {
      totalQuestions: stats.system.total,
      correctQuestions: stats.system.correct,
      wrongQuestions: stats.system.errors,
      accuracyPct: stats.system.accuracyPct,
      errorPct: stats.system.errorPct,
    },
    accumulated: {
      totalQuestions: stats.accumulated.total,
      correctQuestions: stats.accumulated.correct,
      wrongQuestions: stats.accumulated.errors,
      accuracyPct: stats.accumulated.accuracyPct,
      errorPct: stats.accumulated.errorPct,
    },
    byDiscipline,
  };
}
