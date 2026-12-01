import { addDaysISO, formatISODate, getTodayISO } from '../data/seedData';
import {
  CalendarEvent,
  DifficultyLevel,
  EditalMergeSummary,
  EditalRecord,
  ParsedSubjectDraft,
  PlanningConfig,
  SRSReviewEntry,
  ScheduleHealthReport,
  Subject,
  Topic,
  WeeklyAvailability,
  WorkspaceState,
} from '../types';
import { PASTEL_ORDER } from './theme';

export const SAMPLE_EDITAL_TEXT = `DIREITO CONSTITUCIONAL:
1. Constituição: conceito, classificações e aplicabilidade das normas constitucionais. 1.1 Poder constituinte originário, derivado e decorrente. 2. Direitos e garantias fundamentais: direitos individuais, coletivos, sociais e remédios constitucionais. 3. Controle de constitucionalidade: sistema difuso e concentrado; ADI, ADC, ADO e ADPF. 4. Organização do Estado e dos Poderes; Processo legislativo.

DIREITO ADMINISTRATIVO:
1. Regime jurídico administrativo e princípios constitucionais da Administração Pública. 2. Atos administrativos: conceito, requisitos, atributos e extinção. 3. Nova Lei de Licitações e Contratos (Lei nº 14.133/2021). 4. Improbidade administrativa (Lei nº 8.429/1992 e alterações da Lei nº 14.230/2021). 5. Responsabilidade civil do Estado.

DIREITO PENAL:
1. Princípios penais e aplicação da lei penal no tempo e no espaço. 2. Teoria do crime: tipicidade, ilicitude, culpabilidade e concurso de pessoas. 3. Teoria da pena: dosimetria, regimes e prescrição. 4. Crimes contra a Administração Pública e contra o patrimônio.

DIREITO PROCESSUAL CIVIL:
1. Normas fundamentais, jurisdição, competência e sujeitos do processo. 2. Tutelas provisórias: urgência e evidência. 3. Procedimento comum: petição inicial, audiência, contestação, provas e sentença. 4. Recursos no CPC: apelação, agravo de instrumento, recursos excepcionais e precedentes vinculantes (IRDR).

DIREITO CIVIL:
1. Lei de Introdução às Normas do Direito Brasileiro (LINDB). 2. Negócio jurídico, nulidades, prescrição e decadência. 3. Obrigações e Teoria Geral dos Contratos. 4. Responsabilidade civil objetiva e subjetiva.

LEGISLAÇÃO PENAL E PROCESSUAL ESPECIAL:
1. Lei de Drogas (Lei nº 11.343/2006). 2. Lei Maria da Penha (Lei nº 11.340/2006). 3. Juizados Especiais Criminais (Lei nº 9.099/1995) e Pacote Anticrime.`;

function cleanTopicString(raw: string): string {
  return raw
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[-–•*]+\s*/, '')
    .replace(/[.;]+$/, '')
    .trim();
}

const IGNORED_SECTION_BANNERS = new Set([
  'conhecimentos basicos',
  'conhecimentos especificos',
  'conhecimentos gerais',
  'conteudo programatico',
  'conteudos programaticos',
  'objetos de avaliacao',
  'prova objetiva',
  'prova discursiva',
  'anexo i',
  'anexo ii',
  'anexo iii',
  'anexo unico',
  'disciplinas',
  'materias',
]);

const KNOWN_MACRO_DISCIPLINE_KEYS = new Set([
  'direito constitucional',
  'direito administrativo',
  'direito civil',
  'direito processual civil',
  'processo civil',
  'direito penal',
  'direito processual penal',
  'processo penal',
  'direito do trabalho',
  'direito processual do trabalho',
  'processo do trabalho',
  'direito tributario',
  'direito financeiro',
  'direito digital',
  'direito ambiental',
  'direito previdenciario',
  'direito empresarial',
  'direito eleitoral',
  'direitos humanos',
  'lingua portuguesa',
  'portugues',
  'legislacao especifica',
  'legislacao especial',
  'nocoes de primeiros socorros',
  'primeiros socorros',
  'raciocinio logico',
  'nocoes de informatica',
  'informatica',
  'atualidades',
  'etica no servico publico',
  'administracao publica',
]);

export function normalizeMatchText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/[^\w\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const SUBJECT_SYNONYMS: Record<string, string> = {
  'processo civil': 'direito processual civil',
  'processual civil': 'direito processual civil',
  'processo penal': 'direito processual penal',
  'processual penal': 'direito processual penal',
  'processo do trabalho': 'direito processual do trabalho',
  'processual do trabalho': 'direito processual do trabalho',
  portugues: 'lingua portuguesa',
  'lingua portuguesa e interpretacao de textos': 'lingua portuguesa',
  'primeiros socorros': 'nocoes de primeiros socorros',
  'legislacao especial': 'legislacao especifica',
  'legislacao institucional': 'legislacao especifica',
  informatica: 'nocoes de informatica',
  'raciocinio logico matematico': 'raciocinio logico',
};

export function canonicalizeSubjectKey(rawName: string): string {
  let n = normalizeMatchText(rawName)
    .replace(/^(?:[ivxlcdm]+|\d+)\s*[-–.)]\s*/i, '')
    .replace(
      /^(?:nocoes de|elementos de|principios de|topicos de|fundamentos de|introducao ao|introducao a)\s+/i,
      ''
    )
    .trim();

  // Re-attach "nocoes de primeiros socorros" after synonym mapping if needed
  if (SUBJECT_SYNONYMS[n]) {
    n = SUBJECT_SYNONYMS[n];
  }
  return n;
}

const MATCH_STOPWORDS = new Set([
  'de',
  'da',
  'do',
  'das',
  'dos',
  'e',
  'em',
  'no',
  'na',
  'nos',
  'nas',
  'ao',
  'a',
  'o',
  'os',
  'as',
  'para',
  'por',
  'com',
  'sobre',
  'ou',
  'sua',
  'seu',
  'nocoes',
  'gerais',
]);

function extractTokens(normalized: string): string[] {
  return normalized
    .split(/[\s-]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2 && !MATCH_STOPWORDS.has(w));
}

function diceTokenSimilarity(aTokens: string[], bTokens: string[]): number {
  if (aTokens.length === 0 || bTokens.length === 0) return 0;
  const setA = new Set(aTokens);
  const setB = new Set(bTokens);
  let overlap = 0;
  setA.forEach((tok) => {
    if (setB.has(tok)) overlap++;
  });
  return (2 * overlap) / (setA.size + setB.size);
}

export function findSimilarSubject(subjects: Subject[], rawName: string): Subject | undefined {
  const targetKey = canonicalizeSubjectKey(rawName);
  const targetNorm = normalizeMatchText(rawName);
  if (!targetKey && !targetNorm) return undefined;

  // 1. Exact or canonical synonym match
  for (const s of subjects) {
    const sKey = canonicalizeSubjectKey(s.name);
    const sNorm = normalizeMatchText(s.name);
    if (sNorm === targetNorm || sKey === targetKey) {
      return s;
    }
  }

  // 2. Fuzzy similarity match with strict guard against Material vs Processual law confusion
  const targetIsProcedural =
    targetNorm.includes('processual') || targetNorm.includes('processo');
  const targetTokens = extractTokens(targetKey);

  let bestMatch: Subject | undefined;
  let bestScore = 0;

  for (const s of subjects) {
    const sNorm = normalizeMatchText(s.name);
    const sIsProcedural = sNorm.includes('processual') || sNorm.includes('processo');
    if (targetIsProcedural !== sIsProcedural) continue;

    const sKey = canonicalizeSubjectKey(s.name);
    const sTokens = extractTokens(sKey);
    const score = diceTokenSimilarity(targetTokens, sTokens);

    if (score >= 0.8 && score > bestScore) {
      bestScore = score;
      bestMatch = s;
    }
  }

  return bestMatch;
}

export function stripTopicNumberPrefix(title: string): string {
  return title
    .replace(/^\s*(?:[ivxlcdm]+\s*[-–.)]|\d+(?:\.\d+)*[.)]?)\s*/i, '')
    .trim();
}

export function findSimilarTopic(topics: Topic[], draftTopicTitle: string): Topic | undefined {
  const cleanTarget = normalizeMatchText(stripTopicNumberPrefix(draftTopicTitle));
  const fullTarget = normalizeMatchText(draftTopicTitle);
  if (!cleanTarget && !fullTarget) return undefined;

  // 1. Exact normalized match (with or without leading numbering)
  for (const t of topics) {
    const tFull = normalizeMatchText(t.title);
    const tClean = normalizeMatchText(stripTopicNumberPrefix(t.title));
    if (tFull === fullTarget || tClean === cleanTarget) {
      return t;
    }
  }

  // 2. Containment or high token similarity
  const targetTokens = extractTokens(cleanTarget);
  let bestTopic: Topic | undefined;
  let bestScore = 0;

  for (const t of topics) {
    const tClean = normalizeMatchText(stripTopicNumberPrefix(t.title));
    if (!tClean) continue;

    if (
      cleanTarget.length >= 10 &&
      tClean.length >= 10 &&
      (tClean.includes(cleanTarget) || cleanTarget.includes(tClean))
    ) {
      const lenRatio =
        Math.min(cleanTarget.length, tClean.length) /
        Math.max(cleanTarget.length, tClean.length);
      if (lenRatio >= 0.68 && lenRatio > bestScore) {
        bestScore = lenRatio;
        bestTopic = t;
      }
    }

    const tTokens = extractTokens(tClean);
    const score = diceTokenSimilarity(targetTokens, tTokens);
    if (score >= 0.74 && score > bestScore) {
      bestScore = score;
      bestTopic = t;
    }
  }

  return bestTopic;
}

function cleanMacroHeadingTitle(raw: string): string {
  return raw
    .replace(/^\s*(?:m[oó]dulo\s+[ivxlcdm\d]+|bloco\s+[ivxlcdm\d]+|[ivxlcdm]+|\d+(?:\.\d+)*)\s*[-–.)]\s*/i, '')
    .replace(/:$/, '')
    .trim();
}

function isSubjectHeading(line: string): {
  isHeading: boolean;
  isIgnoredBanner?: boolean;
  title: string;
  remainder: string;
} {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length < 3) {
    return { isHeading: false, title: '', remainder: '' };
  }

  // Skip pure generic section banners like "CONHECIMENTOS BÁSICOS"
  const normPlain = normalizeMatchText(cleanMacroHeadingTitle(trimmed));
  if (IGNORED_SECTION_BANNERS.has(normPlain)) {
    return { isHeading: false, isIgnoredBanner: true, title: '', remainder: '' };
  }

  // Check if line has a colon separating macro heading from inline topics, e.g.:
  // "DIREITO PENAL: 1. Princípios..." or "1. DIREITO PENAL: 1.1..."
  const colonIdx = trimmed.indexOf(':');
  if (colonIdx > 2 && colonIdx < 90) {
    const beforeColonRaw = trimmed.slice(0, colonIdx).trim();
    const beforeCleaned = cleanMacroHeadingTitle(beforeColonRaw);
    const afterColon = trimmed.slice(colonIdx + 1).trim();
    const normBefore = normalizeMatchText(beforeCleaned);

    if (IGNORED_SECTION_BANNERS.has(normBefore)) {
      return { isHeading: false, isIgnoredBanner: true, title: '', remainder: '' };
    }

    const letterCount = (beforeCleaned.match(/[A-Za-zÀ-ÖØ-öø-ÿ]/g) || []).length;
    const upperCount = (beforeCleaned.match(/[A-ZÀ-ÖØ-Þ]/g) || []).length;
    const mostlyUpper = letterCount > 0 && upperCount / letterCount >= 0.7;
    const isKnownDiscipline = KNOWN_MACRO_DISCIPLINE_KEYS.has(canonicalizeSubjectKey(beforeCleaned));

    if (
      (mostlyUpper || isKnownDiscipline || afterColon === '' || /^\d+[.)]/.test(afterColon)) &&
      beforeCleaned.length >= 3 &&
      !/^\d+\.\d+/.test(beforeColonRaw)
    ) {
      return {
        isHeading: true,
        title: mostlyUpper ? toTitleCaseLegal(beforeCleaned) : beforeCleaned,
        remainder: afterColon,
      };
    }
  }

  // Check numbered/roman standalone macro heading like "I - DIREITO CIVIL" or "2. DIREITO PENAL"
  const prefixedMatch = trimmed.match(
    /^(?:[IVXLCDM]+\s*[-–.)]|\d+[.)])\s+(.+)$/i
  );
  if (prefixedMatch) {
    const candidate = prefixedMatch[1].trim();
    const candLetters = (candidate.match(/[A-Za-zÀ-ÖØ-öø-ÿ]/g) || []).length;
    const candUppers = (candidate.match(/[A-ZÀ-ÖØ-Þ]/g) || []).length;
    const isUpper = candLetters >= 4 && candUppers / candLetters >= 0.8;
    const isKnown = KNOWN_MACRO_DISCIPLINE_KEYS.has(canonicalizeSubjectKey(candidate));
    if ((isUpper || isKnown) && candidate.length <= 80 && !candidate.includes(';')) {
      return {
        isHeading: true,
        title: isUpper ? toTitleCaseLegal(candidate) : candidate,
        remainder: '',
      };
    }
  }

  // Ignore regular numbered subtopic lines like "1.1 Poder constituinte..."
  if (/^\d+(?:\.\d+)*[.)]\s/.test(trimmed)) {
    return { isHeading: false, title: '', remainder: '' };
  }

  // Whole line uppercase or known discipline standalone
  const letters = (trimmed.match(/[A-Za-zÀ-ÖØ-öø-ÿ]/g) || []).length;
  const uppers = (trimmed.match(/[A-ZÀ-ÖØ-Þ]/g) || []).length;
  const isWholeUpper = letters >= 4 && uppers / letters >= 0.82 && trimmed.length <= 90;
  const isKnownStandalone =
    trimmed.length <= 75 && KNOWN_MACRO_DISCIPLINE_KEYS.has(canonicalizeSubjectKey(trimmed));

  if (isWholeUpper || isKnownStandalone) {
    const cleaned = cleanMacroHeadingTitle(trimmed);
    return {
      isHeading: true,
      title: isWholeUpper ? toTitleCaseLegal(cleaned) : cleaned,
      remainder: '',
    };
  }

  return { isHeading: false, title: '', remainder: '' };
}

function toTitleCaseLegal(input: string): string {
  const lowerWords = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'no', 'na', 'nos', 'nas', 'ao', 'à']);
  return input
    .toLowerCase()
    .split(/\s+/)
    .map((word, idx) => {
      if (idx > 0 && lowerWords.has(word)) return word;
      if (
        word === 'cpc' ||
        word === 'cpp' ||
        word === 'cf' ||
        word === 'clt' ||
        word === 'eca' ||
        word === 'lindb' ||
        word === 'lgpd' ||
        word === 'df' ||
        word === 'lodf' ||
        word === 'sus' ||
        word === 'suas'
      ) {
        return word.toUpperCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function splitIntoTopics(content: string): string[] {
  if (!content.trim()) return [];
  // Normalize hyphenated line breaks from PDF copies
  const normalized = content
    .replace(/-\s*\n\s*/g, '')
    .replace(/\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Split before numbered markers like "1. ", "1.1 ", "2) ", on ";", or on periods ending sentences/subtopics
  const tokens = normalized
    .split(/(?=(?:\b\d+(?:\.\d+)*[.)]\s))|;|\.(?=\s+[A-ZÀ-ÖØ-Þ])/g)
    .map(cleanTopicString)
    .filter((t) => t.length >= 4);

  // Deduplicate identical/normalized subtopics while preserving order
  const seen = new Set<string>();
  const result: string[] = [];
  for (const t of tokens) {
    const cleanedTitle = stripTopicNumberPrefix(t);
    const key = normalizeMatchText(cleanedTitle);
    if (key && !seen.has(key)) {
      seen.add(key);
      const finalTitle = cleanedTitle.charAt(0).toUpperCase() + cleanedTitle.slice(1);
      result.push(finalTitle);
    }
  }
  return result;
}

export function parseEditalText(rawText: string): ParsedSubjectDraft[] {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const buckets: Array<{ name: string; buffer: string[] }> = [];

  let currentBucket: { name: string; buffer: string[] } | null = null;

  for (const line of lines) {
    const check = isSubjectHeading(line);
    if (check.isIgnoredBanner) {
      continue;
    }
    if (check.isHeading) {
      // Merge with existing bucket if the same macro-discipline appears more than once in the pasted PDF
      const targetKey = canonicalizeSubjectKey(check.title);
      const existingBucket = buckets.find(
        (b) => canonicalizeSubjectKey(b.name) === targetKey
      );
      if (currentBucket && !buckets.includes(currentBucket)) {
        buckets.push(currentBucket);
      }
      if (existingBucket) {
        currentBucket = existingBucket;
        if (check.remainder) currentBucket.buffer.push(check.remainder);
      } else {
        currentBucket = {
          name: check.title,
          buffer: check.remainder ? [check.remainder] : [],
        };
        buckets.push(currentBucket);
      }
    } else if (line.trim()) {
      if (!currentBucket) {
        currentBucket = { name: 'Disciplina Geral', buffer: [] };
        buckets.push(currentBucket);
      }
      currentBucket.buffer.push(line.trim());
    }
  }

  return buckets
    .map((bucket, index) => {
      const topics = splitIntoTopics(bucket.buffer.join(' '));
      const defaultWeight = index < 2 ? 5 : index < 4 ? 4 : 3;
      const defaultDifficulty: DifficultyLevel =
        index % 3 === 1 ? 'alta' : index % 2 === 0 ? 'media' : 'baixa';
      return {
        id: `draft_${Date.now()}_${index}`,
        name: bucket.name,
        weight: defaultWeight,
        difficulty: defaultDifficulty,
        color: PASTEL_ORDER[index % PASTEL_ORDER.length],
        topics:
          topics.length > 0 ? topics : [`1. Introdução e Princípios de ${bucket.name}`],
      };
    })
    .filter((b) => b.name.length > 0);
}

export interface EditalDraftPreview {
  draftId: string;
  matchedSubject: Subject | null;
  topicMatches: Array<{
    draftTitle: string;
    matchedTopic: Topic | null;
  }>;
}

export function previewEditalMerge(
  existingSubjects: Subject[],
  drafts: ParsedSubjectDraft[]
): {
  previews: Record<string, EditalDraftPreview>;
  summary: EditalMergeSummary;
} {
  const previews: Record<string, EditalDraftPreview> = {};
  const matchedSubjectIds = new Set<string>();
  const matchedTopicIds = new Set<string>();
  let createdSubjects = 0;
  let createdTopics = 0;
  let skippedDuplicates = 0;

  const seenDraftSubjectKeys = new Set<string>();

  for (const draft of drafts) {
    const subKey = canonicalizeSubjectKey(draft.name);
    if (seenDraftSubjectKeys.has(subKey)) {
      skippedDuplicates++;
    }
    seenDraftSubjectKeys.add(subKey);

    const matchedSub = findSimilarSubject(existingSubjects, draft.name) ?? null;
    if (matchedSub) {
      matchedSubjectIds.add(matchedSub.id);
    } else {
      createdSubjects++;
    }

    const seenTopicKeys = new Set<string>();
    const topicMatches = draft.topics.map((tTitle) => {
      const normKey = normalizeMatchText(stripTopicNumberPrefix(tTitle));
      if (seenTopicKeys.has(normKey)) {
        skippedDuplicates++;
      }
      seenTopicKeys.add(normKey);

      const matchedTopic = matchedSub ? findSimilarTopic(matchedSub.topics, tTitle) ?? null : null;
      if (matchedTopic) {
        matchedTopicIds.add(matchedTopic.id);
      } else {
        createdTopics++;
      }
      return { draftTitle: tTitle, matchedTopic };
    });

    previews[draft.id] = {
      draftId: draft.id,
      matchedSubject: matchedSub,
      topicMatches,
    };
  }

  return {
    previews,
    summary: {
      matchedSubjects: matchedSubjectIds.size,
      createdSubjects,
      matchedTopics: matchedTopicIds.size,
      createdTopics,
      skippedDuplicates,
    },
  };
}

export function getDayAvailabilityHours(isoDate: string, weekly: WeeklyAvailability): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const day = dt.getDay(); // 0=Sun..6=Sat
  switch (day) {
    case 0:
      return weekly.sun;
    case 1:
      return weekly.mon;
    case 2:
      return weekly.tue;
    case 3:
      return weekly.wed;
    case 4:
      return weekly.thu;
    case 5:
      return weekly.fri;
    case 6:
      return weekly.sat;
    default:
      return 2;
  }
}

export function diffDaysISO(startISO: string, endISO: string): number {
  const [sy, sm, sd] = startISO.split('-').map(Number);
  const [ey, em, ed] = endISO.split('-').map(Number);
  const s = new Date(sy, sm - 1, sd).getTime();
  const e = new Date(ey, em - 1, ed).getTime();
  return Math.round((e - s) / 86400000);
}

export const DEFAULT_SRS_CYCLES = [7, 30];

export function normalizeSrsCycles(cycles?: number[]): number[] {
  if (!Array.isArray(cycles) || cycles.length === 0) {
    return [...DEFAULT_SRS_CYCLES];
  }
  const cleaned = Array.from(
    new Set(
      cycles
        .map((n) => Math.round(Number(n)))
        .filter((n) => Number.isFinite(n) && n >= 1 && n <= 365)
    )
  ).sort((a, b) => a - b);
  return cleaned.length > 0 ? cleaned : [...DEFAULT_SRS_CYCLES];
}

export function isLegacyDefaultSrsCycles(cycles?: number[]): boolean {
  return (
    Array.isArray(cycles) &&
    cycles.length === 5 &&
    cycles[0] === 1 &&
    cycles[1] === 7 &&
    cycles[2] === 15 &&
    cycles[3] === 30 &&
    cycles[4] === 60
  );
}

function difficultyFactor(d: DifficultyLevel): number {
  if (d === 'alta') return 1.75;
  if (d === 'media') return 1.35;
  return 1.0;
}

export interface WorkloadFitReport {
  totalStudyDays: number;
  totalAvailableHours: number;
  totalTopics: number;
  minutesPerTopicAvailable: number;
  mode: 'confortavel' | 'equilibrado' | 'compacto' | 'agrupado';
  modeLabel: string;
  description: string;
  srsCycles: number[];
}

export function analyzeScheduleWorkloadFit(
  drafts: ParsedSubjectDraft[],
  config: PlanningConfig
): WorkloadFitReport {
  const totalSpanDays = Math.max(7, diffDaysISO(config.startDate, config.examDate));
  const defaultBuffer = totalSpanDays > 21 ? 15 : Math.max(2, Math.floor(totalSpanDays * 0.2));
  const finalBufferDays =
    config.revisionBufferDays !== undefined ? Math.max(0, config.revisionBufferDays) : defaultBuffer;
  const contentEndDate = addDaysISO(config.examDate, -finalBufferDays);
  const contentDaysCount = Math.max(1, diffDaysISO(config.startDate, contentEndDate));

  let totalStudyDays = 0;
  let totalAvailableMinutes = 0;
  for (let i = 0; i <= contentDaysCount; i++) {
    const dStr = addDaysISO(config.startDate, i);
    const hours = getDayAvailabilityHours(dStr, config.weeklyHours);
    if (hours > 0) {
      totalStudyDays++;
      totalAvailableMinutes += Math.round(hours * 60);
    }
  }

  const totalTopics = drafts.reduce((sum, d) => sum + d.topics.length, 0);
  const srsCycles = normalizeSrsCycles(config.srsCycles);
  const minutesPerTopicAvailable =
    totalTopics > 0 ? Math.round(totalAvailableMinutes / totalTopics) : totalAvailableMinutes;

  let mode: WorkloadFitReport['mode'] = 'equilibrado';
  let modeLabel = 'Ritmo Equilibrado';
  let description =
    'A carga horária comporta estudo teórico, baterias de questões e todas as revisões programadas dentro do limite diário.';

  if (minutesPerTopicAvailable >= 150) {
    mode = 'confortavel';
    modeLabel = 'Ritmo Confortável (com Aprofundamento)';
    description =
      'Há folga na carga horária escolhida: blocos ampliados, revisões espaçadas e sessões extras de aprofundamento e questões preencherão sua semana.';
  } else if (minutesPerTopicAvailable >= 85) {
    mode = 'equilibrado';
    modeLabel = 'Ritmo Equilibrado';
    description =
      'Cada tópico recebe estudo teórico, prática de questões e revisões espaçadas ajustados exatamente às horas diárias disponíveis.';
  } else if (minutesPerTopicAvailable >= 35) {
    mode = 'compacto';
    modeLabel = 'Modo Compacto Adaptado';
    description =
      'Os blocos são dimensionados automaticamente (estudo + prática integrados) para respeitar rigorosamente sua carga horária diária sem sobrecarga.';
  } else {
    mode = 'agrupado';
    modeLabel = 'Modo Intensivo Agrupado';
    description =
      'Muitos tópicos para o tempo disponível: tópicos da mesma matéria são condensados em blocos integrados para caber 100% na sua carga horária.';
  }

  return {
    totalStudyDays,
    totalAvailableHours: Math.round((totalAvailableMinutes / 60) * 10) / 10,
    totalTopics,
    minutesPerTopicAvailable,
    mode,
    modeLabel,
    description,
    srsCycles,
  };
}

interface DaySlot {
  date: string;
  budgetMinutes: number;
  usedMinutes: number;
  isWeekend: boolean;
}

interface StudyUnit {
  subject: Subject;
  topic: Topic;
  priorityScore: number;
}

function roundTo5(mins: number, minVal = 15): number {
  return Math.max(minVal, Math.round(mins / 5) * 5);
}

function buildWorkloadCompatibleEvents(params: {
  orderedUnits: StudyUnit[];
  activeSubjects: Subject[];
  config: PlanningConfig;
  existingPendingEvents?: CalendarEvent[];
  idPrefix: string;
  includePeriodicAndFinalBuffer: boolean;
}): CalendarEvent[] {
  const {
    orderedUnits,
    activeSubjects,
    config,
    existingPendingEvents = [],
    idPrefix,
    includePeriodicAndFinalBuffer,
  } = params;

  const events: CalendarEvent[] = [];
  const stamp = Date.now();
  const srsCycles = normalizeSrsCycles(config.srsCycles);

  const totalSpanDays = Math.max(7, diffDaysISO(config.startDate, config.examDate));
  const defaultBuffer = totalSpanDays > 21 ? 15 : Math.max(2, Math.floor(totalSpanDays * 0.2));
  const finalBufferDays =
    config.revisionBufferDays !== undefined ? Math.max(0, config.revisionBufferDays) : defaultBuffer;
  const contentEndDate = addDaysISO(config.examDate, -finalBufferDays);
  const contentDaysCount = Math.max(1, diffDaysISO(config.startDate, contentEndDate));

  // Track already-booked pending minutes by date so append mode respects daily workload
  const bookedMinutesByDate = new Map<string, number>();
  for (const ev of existingPendingEvents) {
    if (!ev.completed && ev.type !== 'prova') {
      bookedMinutesByDate.set(ev.date, (bookedMinutesByDate.get(ev.date) ?? 0) + ev.durationMinutes);
    }
  }

  const contentSlots: DaySlot[] = [];
  for (let i = 0; i <= contentDaysCount; i++) {
    const dStr = addDaysISO(config.startDate, i);
    const hours = getDayAvailabilityHours(dStr, config.weeklyHours);
    if (hours <= 0) continue;
    const [yy, mm, dd] = dStr.split('-').map(Number);
    const dow = new Date(yy, mm - 1, dd).getDay();
    const budgetMinutes = Math.max(15, Math.round(hours * 60));
    contentSlots.push({
      date: dStr,
      budgetMinutes,
      usedMinutes: bookedMinutesByDate.get(dStr) ?? 0,
      isWeekend: dow === 0 || dow === 6,
    });
  }

  if (contentSlots.length === 0) {
    contentSlots.push({
      date: config.startDate,
      budgetMinutes: 120,
      usedMinutes: bookedMinutesByDate.get(config.startDate) ?? 0,
      isWeekend: false,
    });
  }

  // Build buffer slots respecting weeklyHours
  const bufferSlots: DaySlot[] = [];
  if (includePeriodicAndFinalBuffer && finalBufferDays > 1) {
    for (let b = 1; b < finalBufferDays; b++) {
      const dStr = addDaysISO(contentEndDate, b);
      if (diffDaysISO(dStr, config.examDate) <= 0) continue;
      const hours = getDayAvailabilityHours(dStr, config.weeklyHours);
      if (hours <= 0) continue;
      const [yy, mm, dd] = dStr.split('-').map(Number);
      const dow = new Date(yy, mm - 1, dd).getDay();
      bufferSlots.push({
        date: dStr,
        budgetMinutes: Math.max(20, Math.round(hours * 60)),
        usedMinutes: bookedMinutesByDate.get(dStr) ?? 0,
        isWeekend: dow === 0 || dow === 6,
      });
    }
  }

  const totalRawContentRemaining = contentSlots.reduce(
    (sum, s) => sum + Math.max(0, s.budgetMinutes - s.usedMinutes),
    0
  );

  // Schedule periodic Simulados within available day budget (only when there is sufficient time)
  if (includePeriodicAndFinalBuffer && totalRawContentRemaining >= 600 && contentSlots.length >= 10) {
    let simCounter = 1;
    for (let i = 10; i < contentDaysCount; i += 14) {
      const candidateDate = addDaysISO(config.startDate, i);
      // Pick closest slot within +/- 3 days preferring weekend/highest budget
      const nearby = contentSlots
        .filter((s) => Math.abs(diffDaysISO(candidateDate, s.date)) <= 3 && s.budgetMinutes - s.usedMinutes >= 45)
        .sort((a, b) => {
          if (a.isWeekend !== b.isWeekend) return a.isWeekend ? -1 : 1;
          return b.budgetMinutes - b.usedMinutes - (a.budgetMinutes - a.usedMinutes);
        });
      const chosenSlot = nearby[0];
      if (!chosenSlot) continue;
      const remaining = chosenSlot.budgetMinutes - chosenSlot.usedMinutes;
      const simDuration = Math.min(240, remaining);
      if (simDuration < 45) continue;

      events.push({
        id: `${idPrefix}_sim_${stamp}_${simCounter}`,
        date: chosenSlot.date,
        title:
          simDuration >= 120
            ? `Simulado Periódico — Bloco ${simCounter}`
            : `Mini-Simulado Periódico — Bloco ${simCounter}`,
        type: 'simulado',
        durationMinutes: simDuration,
        completed: false,
      });
      chosenSlot.usedMinutes += simDuration;
      simCounter++;
    }
  }

  const remainingContentMinutes = contentSlots.reduce(
    (sum, s) => sum + Math.max(0, s.budgetMinutes - s.usedMinutes),
    0
  );

  const unitCount = orderedUnits.length;
  const maxDayBudget = Math.max(...contentSlots.map((s) => s.budgetMinutes));

  // Helper to find/consume capacity strictly within a slot's daily budget
  const allocateInContentSlots = (
    preferredIdx: number,
    desiredMinutes: number,
    minAcceptable = 15
  ): { slotIdx: number; slot: DaySlot; duration: number } | null => {
    const clampedDesired = Math.min(desiredMinutes, maxDayBudget);
    // 1. Try from preferredIdx forward for full duration
    for (let i = Math.max(0, preferredIdx); i < contentSlots.length; i++) {
      const rem = contentSlots[i].budgetMinutes - contentSlots[i].usedMinutes;
      if (rem >= clampedDesired) {
        return { slotIdx: i, slot: contentSlots[i], duration: clampedDesired };
      }
    }
    // 2. Try any slot from preferredIdx forward with at least minAcceptable
    for (let i = Math.max(0, preferredIdx); i < contentSlots.length; i++) {
      const rem = contentSlots[i].budgetMinutes - contentSlots[i].usedMinutes;
      if (rem >= minAcceptable) {
        return { slotIdx: i, slot: contentSlots[i], duration: rem };
      }
    }
    // 3. Fallback: scan all slots for most remaining capacity
    let bestIdx = -1;
    let bestRem = 0;
    for (let i = 0; i < contentSlots.length; i++) {
      const rem = contentSlots[i].budgetMinutes - contentSlots[i].usedMinutes;
      if (rem > bestRem) {
        bestRem = rem;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0 && bestRem >= minAcceptable) {
      return {
        slotIdx: bestIdx,
        slot: contentSlots[bestIdx],
        duration: Math.min(clampedDesired, bestRem),
      };
    }
    return null;
  };

  if (unitCount > 0) {
    const avgCapacityPerUnit = remainingContentMinutes / unitCount;
    const revDuration = avgCapacityPerUnit >= 120 ? 25 : avgCapacityPerUnit >= 65 ? 20 : 15;
    const estimatedReviewsPerTopic = Math.min(
      srsCycles.length,
      srsCycles.filter((d) => d < contentDaysCount).length
    );
    const reviewReserve = unitCount * estimatedReviewsPerTopic * revDuration * 0.7;
    const netStudyBudget = Math.max(unitCount * 20, remainingContentMinutes - reviewReserve);
    const netMinutesPerUnit = netStudyBudget / unitCount;

    const scheduledStudyUnits: Array<{
      studyDate: string;
      title: string;
      subjectId: string;
      topicId?: string;
    }> = [];

    if (netMinutesPerUnit < 30) {
      // ULTRA-COMPACT / GROUPED MODE: consolidate topics by subject so everything fits within daily hours
      const groupSize = Math.max(2, Math.ceil(35 / Math.max(8, netMinutesPerUnit)));
      const groupedBySubject = new Map<string, StudyUnit[]>();
      for (const u of orderedUnits) {
        const list = groupedBySubject.get(u.subject.id) ?? [];
        list.push(u);
        groupedBySubject.set(u.subject.id, list);
      }

      const consolidatedBatches: Array<{
        subject: Subject;
        topics: Topic[];
        priorityScore: number;
      }> = [];

      // Interleave batches preserving priority order
      const subjectQueues = Array.from(groupedBySubject.values()).map((list) => ({
        subject: list[0].subject,
        items: list,
        cursor: 0,
        priorityScore: list[0].priorityScore,
      }));

      let madeProgress = true;
      while (madeProgress) {
        madeProgress = false;
        subjectQueues.sort((a, b) => b.priorityScore - a.priorityScore);
        for (const q of subjectQueues) {
          if (q.cursor < q.items.length) {
            const slice = q.items.slice(q.cursor, q.cursor + groupSize);
            q.cursor += slice.length;
            consolidatedBatches.push({
              subject: q.subject,
              topics: slice.map((s) => s.topic),
              priorityScore: q.priorityScore,
            });
            madeProgress = true;
          }
        }
      }

      let cursorIdx = 0;
      const batchTargetMinutes = Math.min(
        maxDayBudget,
        Math.max(25, roundTo5(netStudyBudget / Math.max(1, consolidatedBatches.length), 25))
      );

      consolidatedBatches.forEach((batch, idx) => {
        const alloc = allocateInContentSlots(cursorIdx, batchTargetMinutes, 20);
        if (!alloc) return;
        cursorIdx = alloc.slotIdx;
        alloc.slot.usedMinutes += alloc.duration;

        const firstTopic = batch.topics[0];
        const summaryTitles =
          batch.topics.length === 1
            ? firstTopic.title
            : `${firstTopic.title} (+${batch.topics.length - 1} tópico${batch.topics.length > 2 ? 's' : ''})`;

        events.push({
          id: `${idPrefix}_grp_${stamp}_${idx}`,
          date: alloc.slot.date,
          title: `${batch.subject.name}: ${summaryTitles}`,
          type: 'estudo',
          subjectId: batch.subject.id,
          topicId: firstTopic.id,
          durationMinutes: alloc.duration,
          completed: false,
          notes:
            batch.topics.length > 1
              ? `Bloco condensado à carga horária: ${batch.topics.map((t) => t.title).join(' · ')}`
              : undefined,
        });

        scheduledStudyUnits.push({
          studyDate: alloc.slot.date,
          title: summaryTitles,
          subjectId: batch.subject.id,
          topicId: firstTopic.id,
        });
      });
    } else if (netMinutesPerUnit < 55) {
      // COMPACT INTEGRATED MODE: 1 combined Estudo + Questões block per topic sized to fit daily budget
      let cursorIdx = 0;
      const targetDur = Math.min(maxDayBudget, roundTo5(netMinutesPerUnit, 25));

      orderedUnits.forEach((unit, idx) => {
        const desired = Math.min(
          maxDayBudget,
          unit.priorityScore >= 6 ? Math.min(55, targetDur + 5) : targetDur
        );
        const alloc = allocateInContentSlots(cursorIdx, desired, 20);
        if (!alloc) return;
        cursorIdx = alloc.slotIdx;
        alloc.slot.usedMinutes += alloc.duration;

        events.push({
          id: `${idPrefix}_cmb_${stamp}_${idx}`,
          date: alloc.slot.date,
          title: `${unit.subject.name} (Estudo + Questões): ${unit.topic.title}`,
          type: 'estudo',
          subjectId: unit.subject.id,
          topicId: unit.topic.id,
          durationMinutes: alloc.duration,
          completed: false,
        });

        scheduledStudyUnits.push({
          studyDate: alloc.slot.date,
          title: unit.topic.title,
          subjectId: unit.subject.id,
          topicId: unit.topic.id,
        });
      });
    } else {
      // BALANCED / COMFORTABLE MODE: Separate Estudo + Questões blocks strictly respecting daily budget
      let cursorIdx = 0;
      const isComfortable = netMinutesPerUnit >= 120;

      orderedUnits.forEach((unit, idx) => {
        const baseStudy = isComfortable
          ? unit.priorityScore >= 6
            ? 70
            : 55
          : unit.priorityScore >= 6
          ? 50
          : 40;
        const baseQuestions = isComfortable
          ? unit.priorityScore >= 6
            ? 45
            : 35
          : 30;

        const desiredStudy = Math.min(maxDayBudget, roundTo5(baseStudy, 25));
        const desiredQuestions = Math.min(maxDayBudget, roundTo5(baseQuestions, 15));

        const studyAlloc = allocateInContentSlots(cursorIdx, desiredStudy, 20);
        if (!studyAlloc) return;
        cursorIdx = studyAlloc.slotIdx;
        studyAlloc.slot.usedMinutes += studyAlloc.duration;

        events.push({
          id: `${idPrefix}_est_${stamp}_${idx}`,
          date: studyAlloc.slot.date,
          title: `${unit.subject.name}: ${unit.topic.title}`,
          type: 'estudo',
          subjectId: unit.subject.id,
          topicId: unit.topic.id,
          durationMinutes: studyAlloc.duration,
          completed: false,
        });

        // Questões on same day if remaining budget fits, otherwise next available slot
        const qAlloc = allocateInContentSlots(studyAlloc.slotIdx, desiredQuestions, 15);
        if (qAlloc) {
          qAlloc.slot.usedMinutes += qAlloc.duration;
          events.push({
            id: `${idPrefix}_q_${stamp}_${idx}`,
            date: qAlloc.slot.date,
            title: `Questões: ${unit.topic.title}`,
            type: 'questoes',
            subjectId: unit.subject.id,
            topicId: unit.topic.id,
            durationMinutes: qAlloc.duration,
            completed: false,
          });
        }

        scheduledStudyUnits.push({
          studyDate: studyAlloc.slot.date,
          title: unit.topic.title,
          subjectId: unit.subject.id,
          topicId: unit.topic.id,
        });
      });
    }

    // Schedule Spaced Reviews ONLY for configured srsCycles (default [7, 30], NO D+1 unless explicitly set)
    const allReviewCandidateSlots = [...contentSlots, ...bufferSlots].sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    scheduledStudyUnits.forEach((su, idx) => {
      srsCycles.forEach((cycleDays, cIdx) => {
        const targetReviewDate = addDaysISO(su.studyDate, cycleDays);
        if (diffDaysISO(targetReviewDate, config.examDate) <= 0) return;

        // Find nearest available slot at or after targetReviewDate (or up to 1 day before) with capacity
        let chosenSlot = allReviewCandidateSlots.find(
          (s) =>
            diffDaysISO(targetReviewDate, s.date) >= 0 &&
            s.budgetMinutes - s.usedMinutes >= revDuration
        );
        if (!chosenSlot) {
          chosenSlot = allReviewCandidateSlots.find(
            (s) =>
              diffDaysISO(targetReviewDate, s.date) >= -1 &&
              s.budgetMinutes - s.usedMinutes >= 15
          );
        }
        if (!chosenSlot) return;

        const dur = Math.min(revDuration, chosenSlot.budgetMinutes - chosenSlot.usedMinutes);
        if (dur < 15) return;
        chosenSlot.usedMinutes += dur;

        events.push({
          id: `${idPrefix}_rev_${stamp}_${idx}_${cIdx}`,
          date: chosenSlot.date,
          title: `Revisão D+${cycleDays}: ${su.title}`,
          type: 'revisao',
          subjectId: su.subjectId,
          topicId: su.topicId,
          durationMinutes: dur,
          completed: false,
        });
      });
    });

    // If generous workload leaves substantial open capacity on content days, schedule weighted deepening/practice blocks
    if (activeSubjects.length > 0) {
      const weightedSubjects = activeSubjects
        .map((s) => ({ sub: s, score: s.weight * difficultyFactor(s.difficulty) }))
        .sort((a, b) => b.score - a.score);

      let extraCounter = 0;
      // Start filling after the last day that already has scheduled study events, or any day with >= 35 min spare
      const lastStudyDate = scheduledStudyUnits[scheduledStudyUnits.length - 1]?.studyDate ?? config.startDate;
      for (const slot of contentSlots) {
        if (slot.date < lastStudyDate && slot.usedMinutes > 0) continue;
        while (slot.budgetMinutes - slot.usedMinutes >= 35) {
          const rem = slot.budgetMinutes - slot.usedMinutes;
          const blockDur = Math.min(rem >= 60 ? 50 : rem, rem);
          const pick = weightedSubjects[extraCounter % weightedSubjects.length].sub;
          const isQuestionsRound = extraCounter % 2 === 0;

          events.push({
            id: `${idPrefix}_ext_${stamp}_${extraCounter}`,
            date: slot.date,
            title: isQuestionsRound
              ? `Bateria de Questões & Lei Seca: ${pick.name}`
              : `Aprofundamento & Jurisprudência: ${pick.name}`,
            type: isQuestionsRound ? 'questoes' : 'revisao',
            subjectId: pick.id,
            durationMinutes: blockDur,
            completed: false,
          });
          slot.usedMinutes += blockDur;
          extraCounter++;
        }
      }
    }
  }

  // Final buffer: Revisão Final & Simulados Finais respecting daily budget
  if (includePeriodicAndFinalBuffer && activeSubjects.length > 0 && bufferSlots.length > 0) {
    const midIdx = Math.floor(bufferSlots.length / 2);
    const lateIdx = Math.max(0, bufferSlots.length - 2);

    bufferSlots.forEach((slot, bIdx) => {
      const rem = slot.budgetMinutes - slot.usedMinutes;
      if (rem < 20) return;

      const isSimDay =
        bufferSlots.length >= 4 && (bIdx === midIdx || (bIdx === lateIdx && lateIdx !== midIdx));
      if (isSimDay) {
        const simDur = Math.min(240, rem);
        events.push({
          id: `${idPrefix}_fsim_${stamp}_${bIdx}`,
          date: slot.date,
          title: `Simulado Final Geral — Reta Final`,
          type: 'simulado',
          durationMinutes: simDur,
          completed: false,
        });
        slot.usedMinutes += simDur;
      } else {
        const sub = activeSubjects[bIdx % activeSubjects.length];
        const revDur = Math.min(90, rem);
        events.push({
          id: `${idPrefix}_frev_${stamp}_${bIdx}`,
          date: slot.date,
          title: `Revisão Final & Lei Seca: ${sub?.name ?? 'Revisão Geral'}`,
          type: 'revisao',
          subjectId: sub?.id,
          durationMinutes: revDur,
          completed: false,
        });
        slot.usedMinutes += revDur;
      }
    });
  }

  // Exam Day marker
  events.push({
    id: `${idPrefix}_exam_${stamp}`,
    date: config.examDate,
    title: `Dia da Prova — ${config.examTitle || 'Concursos'}`,
    type: 'prova',
    durationMinutes: 300,
    completed: false,
  });

  return events.sort((a, b) => a.date.localeCompare(b.date));
}

export function generateWeightedSchedule(
  drafts: ParsedSubjectDraft[],
  config: PlanningConfig
): { subjects: Subject[]; calendarEvents: CalendarEvent[] } {
  const subjects: Subject[] = drafts.map((draft, sIdx) => ({
    id: `sub_${Date.now()}_${sIdx}`,
    name: draft.name,
    color: draft.color,
    weight: Math.min(5, Math.max(1, draft.weight)),
    difficulty: draft.difficulty,
    topics: draft.topics.map((tTitle, tIdx) => ({
      id: `top_${Date.now()}_${sIdx}_${tIdx}`,
      title: tTitle,
      status: 'nao_iniciado',
      dataInicio: null,
      dataConclusao: null,
      pillars: { doutrina: false, leiSeca: false, jurisprudencia: false },
      questionsTotal: 0,
      questionsCorrect: 0,
      studyMinutes: 0,
      errorNotebook: { leiArticles: '', examTraps: '', materialLinks: '', notes: '' },
      srs: { stageIndex: 0, nextReviewDate: null, lastReviewDate: null, redAlert: false, history: [] },
    })),
  }));

  const subjectPools = subjects.map((sub) => ({
    subject: sub,
    score: sub.weight * difficultyFactor(sub.difficulty),
    cursor: 0,
    accumulator: 0,
  }));

  const totalTopics = subjects.reduce((acc, s) => acc + s.topics.length, 0);
  const orderedUnits: StudyUnit[] = [];

  while (orderedUnits.length < totalTopics) {
    const activePools = subjectPools.filter((p) => p.cursor < p.subject.topics.length);
    if (activePools.length === 0) break;

    for (const pool of activePools) {
      pool.accumulator += pool.score;
    }
    activePools.sort((a, b) => b.accumulator - a.accumulator);
    const chosen = activePools[0];
    const topic = chosen.subject.topics[chosen.cursor];
    chosen.cursor += 1;
    chosen.accumulator -= 5;

    orderedUnits.push({
      subject: chosen.subject,
      topic,
      priorityScore: chosen.score,
    });
  }

  const events = buildWorkloadCompatibleEvents({
    orderedUnits,
    activeSubjects: subjects,
    config,
    idPrefix: 'ev_gen',
    includePeriodicAndFinalBuffer: true,
  });

  return { subjects, calendarEvents: events };
}

export function mergeEditalIntoWorkspace(
  workspace: WorkspaceState,
  drafts: ParsedSubjectDraft[],
  config: PlanningConfig,
  options?: { scheduleMode?: 'replace_pending' | 'append' }
): {
  subjects: Subject[];
  calendarEvents: CalendarEvent[];
  editalRecord: EditalRecord;
  mergeSummary: EditalMergeSummary;
} {
  const scheduleMode = options?.scheduleMode ?? 'replace_pending';

  // Deep clone existing subjects safely so no existing progress is ever lost
  const nextSubjects: Subject[] = workspace.subjects.map((sub) => ({
    ...sub,
    topics: sub.topics.map((t) => ({
      ...t,
      pillars: { ...t.pillars },
      errorNotebook: { ...t.errorNotebook },
      srs: { ...t.srs, history: [...t.srs.history] },
    })),
  }));

  const editalSubjectIds = new Set<string>();
  const editalTopicIds = new Set<string>();
  const matchedExistingSubjectIds = new Set<string>();
  const matchedExistingTopicIds = new Set<string>();
  let createdSubjects = 0;
  let createdTopics = 0;
  let skippedDuplicates = 0;

  const initialSubjectIds = new Set(workspace.subjects.map((s) => s.id));
  const initialTopicIds = new Set(workspace.subjects.flatMap((s) => s.topics.map((t) => t.id)));

  drafts.forEach((draft, dIdx) => {
    const cleanName = draft.name.trim();
    if (!cleanName) return;

    let targetSubject = findSimilarSubject(nextSubjects, cleanName);
    if (targetSubject) {
      if (initialSubjectIds.has(targetSubject.id)) {
        matchedExistingSubjectIds.add(targetSubject.id);
      } else {
        skippedDuplicates++;
      }
      targetSubject.weight = Math.min(5, Math.max(1, draft.weight));
      targetSubject.difficulty = draft.difficulty;
    } else {
      targetSubject = {
        id: `sub_ed_${Date.now()}_${dIdx}_${Math.random().toString(36).slice(2, 5)}`,
        name: cleanName,
        color: draft.color,
        weight: Math.min(5, Math.max(1, draft.weight)),
        difficulty: draft.difficulty,
        topics: [],
      };
      nextSubjects.push(targetSubject);
      createdSubjects++;
    }

    editalSubjectIds.add(targetSubject.id);

    draft.topics.forEach((rawTopicTitle, tIdx) => {
      const cleanTitle = rawTopicTitle.trim();
      if (!cleanTitle) return;

      const existingTopic = findSimilarTopic(targetSubject!.topics, cleanTitle);
      if (existingTopic) {
        if (initialTopicIds.has(existingTopic.id)) {
          matchedExistingTopicIds.add(existingTopic.id);
        } else {
          skippedDuplicates++;
        }
        editalTopicIds.add(existingTopic.id);
      } else {
        const newTopic: Topic = {
          id: `top_ed_${Date.now()}_${dIdx}_${tIdx}_${Math.random().toString(36).slice(2, 5)}`,
          title: cleanTitle,
          status: 'nao_iniciado',
          dataInicio: null,
          dataConclusao: null,
          pillars: { doutrina: false, leiSeca: false, jurisprudencia: false },
          questionsTotal: 0,
          questionsCorrect: 0,
          studyMinutes: 0,
          errorNotebook: { leiArticles: '', examTraps: '', materialLinks: '', notes: '' },
          srs: {
            stageIndex: 0,
            nextReviewDate: null,
            lastReviewDate: null,
            redAlert: false,
            history: [],
          },
        };
        targetSubject!.topics.push(newTopic);
        createdTopics++;
        editalTopicIds.add(newTopic.id);
      }
    });
  });

  // Preserve completed events, manual events; optionally keep pending events if appending
  const preservedEvents = workspace.calendarEvents.filter((ev) => {
    if (ev.type === 'prova') return false;
    if (ev.completed || ev.isManual) return true;
    return scheduleMode === 'append';
  });

  const alreadyScheduledPendingTopicIds = new Set(
    preservedEvents
      .filter((e) => !e.completed && e.topicId)
      .map((e) => e.topicId as string)
  );

  // Build weighted schedule ONLY for pending topics belonging to this edital
  const editalSubjectsForSchedule: Subject[] = nextSubjects
    .filter((s) => editalSubjectIds.has(s.id))
    .map((s) => ({
      ...s,
      topics: s.topics.filter(
        (t) =>
          editalTopicIds.has(t.id) &&
          t.status !== 'concluido' &&
          (scheduleMode === 'replace_pending' || !alreadyScheduledPendingTopicIds.has(t.id))
      ),
    }))
    .filter((s) => s.topics.length > 0);

  const subjectPools = editalSubjectsForSchedule.map((sub) => ({
    subject: sub,
    score: sub.weight * difficultyFactor(sub.difficulty),
    cursor: 0,
    accumulator: 0,
  }));

  const totalPendingTopics = editalSubjectsForSchedule.reduce(
    (acc, s) => acc + s.topics.length,
    0
  );
  const orderedUnits: StudyUnit[] = [];

  while (orderedUnits.length < totalPendingTopics) {
    const activePools = subjectPools.filter((p) => p.cursor < p.subject.topics.length);
    if (activePools.length === 0) break;

    for (const pool of activePools) {
      pool.accumulator += pool.score;
    }
    activePools.sort((a, b) => b.accumulator - a.accumulator);
    const chosen = activePools[0];
    const topic = chosen.subject.topics[chosen.cursor];
    chosen.cursor += 1;
    chosen.accumulator -= 5;

    orderedUnits.push({
      subject: chosen.subject,
      topic,
      priorityScore: chosen.score,
    });
  }

  const activeEditalSubjects = nextSubjects.filter((s) => editalSubjectIds.has(s.id));

  const generatedEvents = buildWorkloadCompatibleEvents({
    orderedUnits,
    activeSubjects: activeEditalSubjects,
    config,
    existingPendingEvents: preservedEvents,
    idPrefix: 'ev_mrg',
    includePeriodicAndFinalBuffer: scheduleMode === 'replace_pending',
  });

  const mergeSummary: EditalMergeSummary = {
    matchedSubjects: matchedExistingSubjectIds.size,
    createdSubjects,
    matchedTopics: matchedExistingTopicIds.size,
    createdTopics,
    skippedDuplicates,
  };

  const editalRecord: EditalRecord = {
    id: `edital_${Date.now()}`,
    title: config.examTitle.trim() || 'Edital Importado',
    createdAt: new Date().toISOString(),
    examDate: config.examDate,
    subjectIds: Array.from(editalSubjectIds),
    topicIds: Array.from(editalTopicIds),
    mergeSummary,
  };

  return {
    subjects: nextSubjects,
    calendarEvents: [...preservedEvents, ...generatedEvents].sort((a, b) =>
      a.date.localeCompare(b.date)
    ),
    editalRecord,
    mergeSummary,
  };
}

export function computeScheduleHealth(workspace: WorkspaceState): ScheduleHealthReport {
  const today = getTodayISO();
  const { planningConfig, subjects, calendarEvents } = workspace;

  const allTopics = subjects.flatMap((s) => s.topics);
  const totalTopics = allTopics.length;
  const completedTopics = allTopics.filter((t) => t.status === 'concluido').length;
  const inProgressTopics = allTopics.filter((t) => t.status === 'em_andamento').length;
  const remainingTopics = Math.max(0, totalTopics - completedTopics);

  const actualCompletionPct =
    totalTopics > 0
      ? Math.round(((completedTopics + inProgressTopics * 0.4) / totalTopics) * 100)
      : 0;

  const totalPlanDays = Math.max(1, diffDaysISO(planningConfig.startDate, planningConfig.examDate));
  const finalBuffer = totalPlanDays > 21 ? 15 : Math.max(2, Math.floor(totalPlanDays * 0.2));
  const contentWindowDays = Math.max(1, totalPlanDays - finalBuffer);
  const elapsedDays = Math.max(0, diffDaysISO(planningConfig.startDate, today));
  const expectedCompletionPct = Math.min(100, Math.round((elapsedDays / contentWindowDays) * 100));

  const overdueTasksCount = calendarEvents.filter(
    (ev) => !ev.completed && ev.type !== 'prova' && ev.date < today
  ).length;

  const daysUntilExam = Math.max(0, diffDaysISO(today, planningConfig.examDate));
  const contentEndDate = addDaysISO(planningConfig.examDate, -finalBuffer);
  const studyDaysRemainingBeforeBuffer = Math.max(1, diffDaysISO(today, contentEndDate));

  // Estimate remaining study minutes needed (avg 90min per remaining topic + overdue tasks)
  const estimatedRemainingMinutes = remainingTopics * 90 + overdueTasksCount * 45;
  const requiredDailyMinutes = Math.round(estimatedRemainingMinutes / studyDaysRemainingBeforeBuffer);

  const weeklySumHours =
    planningConfig.weeklyHours.mon +
    planningConfig.weeklyHours.tue +
    planningConfig.weeklyHours.wed +
    planningConfig.weeklyHours.thu +
    planningConfig.weeklyHours.fri +
    planningConfig.weeklyHours.sat +
    planningConfig.weeklyHours.sun;
  const plannedAvgDailyMinutes = Math.round((weeklySumHours / 7) * 60);

  const paceDeltaPct = actualCompletionPct - expectedCompletionPct;

  let status: ScheduleHealthReport['status'] = 'no_prazo';
  let label = 'Cronograma Saudável';
  let summary = 'Seu ritmo atual sustenta a conclusão do edital antes da revisão final.';

  if (overdueTasksCount >= 2 || paceDeltaPct <= -12 || requiredDailyMinutes > plannedAvgDailyMinutes * 1.25) {
    status = 'atrasado';
    label = 'Ritmo Atrasado';
    summary = `${overdueTasksCount} tarefa(s) pendente(s) de dias anteriores e déficit de ${Math.abs(
      paceDeltaPct
    )}% frente à meta ideal até a prova.`;
  } else if (overdueTasksCount === 1 || paceDeltaPct < -4) {
    status = 'atencao';
    label = 'Atenção no Ritmo';
    summary = 'Pequeno desvio frente ao cronograma ideal. Um recálculo preventivo mantém sua folga.';
  }

  return {
    status,
    label,
    summary,
    actualCompletionPct,
    expectedCompletionPct,
    paceDeltaPct,
    completedTopics,
    totalTopics,
    remainingTopics,
    overdueTasksCount,
    daysUntilExam,
    studyDaysRemainingBeforeBuffer,
    requiredDailyMinutes,
    plannedAvgDailyMinutes,
  };
}

export function recalculateOverdueSchedule(workspace: WorkspaceState): {
  updatedEvents: CalendarEvent[];
  movedCount: number;
  addedTopicsCount: number;
} {
  const today = getTodayISO();
  const { planningConfig, subjects, calendarEvents } = workspace;

  const totalSpan = Math.max(7, diffDaysISO(planningConfig.startDate, planningConfig.examDate));
  const bufferDays = totalSpan > 21 ? 15 : Math.max(2, Math.floor(totalSpan * 0.2));
  let targetEnd = addDaysISO(planningConfig.examDate, -bufferDays);
  if (diffDaysISO(today, targetEnd) < 3) {
    targetEnd = addDaysISO(planningConfig.examDate, -1);
  }
  const availableSpan = Math.max(1, diffDaysISO(today, targetEnd));

  // Build available day slots from today onward
  const slots: Array<{ date: string; budgetMinutes: number; usedMinutes: number }> = [];
  for (let i = 0; i <= availableSpan; i++) {
    const dStr = addDaysISO(today, i);
    const hours = getDayAvailabilityHours(dStr, planningConfig.weeklyHours);
    if (hours > 0) {
      slots.push({ date: dStr, budgetMinutes: Math.round(hours * 60), usedMinutes: 0 });
    }
  }
  if (slots.length === 0) {
    slots.push({ date: today, budgetMinutes: 180, usedMinutes: 0 });
  }

  // Count existing future uncompleted events against slot usage
  const keptEvents: CalendarEvent[] = [];
  const overdueEvents: CalendarEvent[] = [];

  for (const ev of calendarEvents) {
    if (!ev.completed && ev.type !== 'prova' && ev.date < today) {
      overdueEvents.push(ev);
    } else {
      keptEvents.push(ev);
      const slot = slots.find((s) => s.date === ev.date);
      if (slot && !ev.completed) {
        slot.usedMinutes += ev.durationMinutes;
      }
    }
  }

  // Check if there are remaining uncompleted topics that are NOT yet scheduled from today onward
  const scheduledTopicIds = new Set(
    keptEvents.filter((e) => e.date >= today && !e.completed && e.topicId).map((e) => e.topicId as string)
  );
  overdueEvents.forEach((e) => {
    if (e.topicId) scheduledTopicIds.add(e.topicId);
  });

  const extraTopicEvents: CalendarEvent[] = [];
  subjects.forEach((sub) => {
    sub.topics.forEach((topic) => {
      if (topic.status !== 'concluido' && !scheduledTopicIds.has(topic.id)) {
        extraTopicEvents.push({
          id: `ev_rec_${Date.now()}_${topic.id}`,
          date: today,
          title: `${sub.name}: ${topic.title}`,
          type: 'estudo',
          subjectId: sub.id,
          topicId: topic.id,
          durationMinutes: 50,
          completed: false,
        });
      }
    });
  });

  const toDistribute = [...overdueEvents, ...extraTopicEvents];

  // Assign each task to the day with most remaining capacity (greedy load-balancing)
  const rescheduled: CalendarEvent[] = toDistribute.map((ev, index) => {
    // Prefer days with remaining budget, or least loaded overall
    const sorted = [...slots].sort((a, b) => {
      const remA = a.budgetMinutes - a.usedMinutes;
      const remB = b.budgetMinutes - b.usedMinutes;
      if (remA !== remB) return remB - remA;
      return a.date.localeCompare(b.date);
    });
    const bestSlot = sorted[0];
    bestSlot.usedMinutes += ev.durationMinutes;

    return {
      ...ev,
      id: ev.id.startsWith('ev_rec_') ? ev.id : `${ev.id}_r${index}`,
      date: bestSlot.date,
    };
  });

  return {
    updatedEvents: [...keptEvents, ...rescheduled].sort((a, b) => a.date.localeCompare(b.date)),
    movedCount: overdueEvents.length,
    addedTopicsCount: extraTopicEvents.length,
  };
}

export function applyAdaptiveSRSReview(
  topic: Topic,
  questionsTotal: number,
  questionsCorrect: number,
  cycles: number[] = DEFAULT_SRS_CYCLES
): Topic {
  const today = getTodayISO();
  const normalizedCycles = normalizeSrsCycles(cycles);
  const safeTotal = Math.max(1, questionsTotal);
  const safeCorrect = Math.min(safeTotal, Math.max(0, questionsCorrect));
  const accuracyPct = Math.round((safeCorrect / safeTotal) * 100);

  const clampedStageIndex = Math.min(
    normalizedCycles.length - 1,
    Math.max(0, topic.srs.stageIndex)
  );

  let nextStageIndex = clampedStageIndex;
  let intervalDays: number;
  let redAlert = false;
  let outcome: SRSReviewEntry['outcome'] = 'mantido';

  if (accuracyPct < 65) {
    // Shorten interval to D+3 and trigger Red Alert
    intervalDays = 3;
    nextStageIndex = 0;
    redAlert = true;
    outcome = 'encurtado_alerta';
  } else if (accuracyPct >= 85) {
    nextStageIndex = Math.min(normalizedCycles.length - 1, clampedStageIndex + 1);
    intervalDays = normalizedCycles[nextStageIndex] ?? normalizedCycles[normalizedCycles.length - 1] ?? 30;
    redAlert = false;
    outcome = 'avancou';
  } else {
    intervalDays = normalizedCycles[clampedStageIndex] ?? normalizedCycles[0] ?? 7;
    redAlert = false;
    outcome = 'mantido';
  }

  const entry: SRSReviewEntry = {
    id: `srs_${Date.now()}`,
    date: today,
    accuracyPct,
    questionsTotal: safeTotal,
    questionsCorrect: safeCorrect,
    intervalAppliedDays: intervalDays,
    outcome,
  };

  return {
    ...topic,
    questionsTotal: topic.questionsTotal + safeTotal,
    questionsCorrect: topic.questionsCorrect + safeCorrect,
    srs: {
      stageIndex: nextStageIndex,
      lastReviewDate: today,
      nextReviewDate: addDaysISO(today, intervalDays),
      redAlert,
      history: [entry, ...topic.srs.history],
    },
  };
}

export function createTopicFromScratch(title: string): Topic {
  return {
    id: `top_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    status: 'nao_iniciado',
    dataInicio: null,
    dataConclusao: null,
    pillars: { doutrina: false, leiSeca: false, jurisprudencia: false },
    questionsTotal: 0,
    questionsCorrect: 0,
    studyMinutes: 0,
    errorNotebook: { leiArticles: '', examTraps: '', materialLinks: '', notes: '' },
    srs: { stageIndex: 0, nextReviewDate: null, lastReviewDate: null, redAlert: false, history: [] },
  };
}

export function formatCurrentMonthLabel(date: Date): string {
  const months = [
    'Janeiro',
    'Fevereiro',
    'Março',
    'Abril',
    'Maio',
    'Junho',
    'Julho',
    'Agosto',
    'Setembro',
    'Outubro',
    'Novembro',
    'Dezembro',
  ];
  return `${months[date.getMonth()]} ${date.getFullYear()}`;
}

export function getWeekStartISO(baseISO: string): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dow = dt.getDay(); // 0=Sun
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  dt.setDate(dt.getDate() + diffToMon);
  return formatISODate(dt);
}

export function getDeduplicatedSubjects(subjects: Subject[]): Subject[] {
  const map = new Map<string, Subject>();

  for (const sub of subjects) {
    const key = canonicalizeSubjectKey(sub.name);
    if (!map.has(key)) {
      map.set(key, {
        ...sub,
        topics: [...sub.topics],
      });
    } else {
      const existing = map.get(key)!;
      const existingTopicKeys = new Set(
        existing.topics.map((t) => normalizeMatchText(stripTopicNumberPrefix(t.title)))
      );
      for (const t of sub.topics) {
        const tKey = normalizeMatchText(stripTopicNumberPrefix(t.title));
        if (tKey && !existingTopicKeys.has(tKey)) {
          existingTopicKeys.add(tKey);
          existing.topics.push(t);
        }
      }
      existing.weight = Math.max(existing.weight, sub.weight);
    }
  }

  return Array.from(map.values());
}

