export type PastelTheme = 'pink' | 'lavender' | 'peach' | 'mint' | 'butter';

export type TopicStatus = 'nao_iniciado' | 'em_andamento' | 'concluido';

export type DifficultyLevel = 'baixa' | 'media' | 'alta';

export type AttentionLevel = 'critico' | 'atencao' | 'dominio' | 'sem_dados';

export interface TopicPillars {
  doutrina: boolean;
  leiSeca: boolean;
  jurisprudencia: boolean;
}

export interface ErrorNotebook {
  leiArticles: string;
  examTraps: string;
  materialLinks: string;
  notes: string;
}

export interface SRSReviewEntry {
  id: string;
  date: string; // YYYY-MM-DD
  accuracyPct: number;
  questionsTotal: number;
  questionsCorrect: number;
  intervalAppliedDays: number;
  outcome: 'avancou' | 'mantido' | 'encurtado_alerta';
}

export interface TopicSRS {
  stageIndex: number; // index into planningConfig.srsCycles, e.g. [7, 30]
  nextReviewDate: string | null; // YYYY-MM-DD
  lastReviewDate: string | null; // YYYY-MM-DD
  redAlert: boolean;
  history: SRSReviewEntry[];
}

export interface Topic {
  id: string;
  title: string;
  status: TopicStatus;
  dataInicio: string | null; // YYYY-MM-DD
  dataConclusao: string | null; // YYYY-MM-DD
  pillars: TopicPillars;
  questionsTotal: number;
  questionsCorrect: number;
  studyMinutes: number;
  errorNotebook: ErrorNotebook;
  srs: TopicSRS;
}

export interface Subject {
  id: string;
  name: string;
  color: PastelTheme;
  weight: number; // 1 to 5
  difficulty: DifficultyLevel;
  topics: Topic[];
  unassignedFlashcardQuestions?: { total: number; correct: number };
}

export type CalendarEventType = 'estudo' | 'questoes' | 'revisao' | 'simulado' | 'prova';

export interface CalendarEvent {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  type: CalendarEventType;
  subjectId?: string;
  topicId?: string;
  durationMinutes: number;
  completed: boolean;
  notes?: string;
  isManual?: boolean;
}

export interface SimuladoSubjectScore {
  subjectId: string;
  subjectName: string;
  total: number;
  correct: number;
}

export interface SimuladoRecord {
  id: string;
  title: string;
  banca: string;
  date: string; // YYYY-MM-DD
  durationMinutes: number;
  netScore: number; // 0-100 or raw points
  totalQuestions: number;
  correctQuestions: number;
  bySubject: SimuladoSubjectScore[];
}

export interface WeeklyAvailability {
  mon: number;
  tue: number;
  wed: number;
  thu: number;
  fri: number;
  sat: number;
  sun: number;
}

export interface PlanningConfig {
  examTitle: string;
  startDate: string; // YYYY-MM-DD
  examDate: string; // YYYY-MM-DD
  weeklyHours: WeeklyAvailability;
  dailyQuestionGoal: number;
  srsCycles: number[]; // e.g. [7, 30]
  revisionBufferDays?: number;
}

export interface ScratchpadSnippet {
  id: string;
  tag: string;
  text: string;
  createdAt: string;
}

export interface NotificationSettings {
  browserEnabled: boolean;
  soundEnabled: boolean;
  dailyReminderEnabled: boolean;
  dailyReminderTime: string; // HH:mm
  lastReminderTriggeredDate: string | null;
}

export interface PomodoroSession {
  id: string;
  subjectId: string;
  subjectName: string;
  topicId?: string;
  topicTitle?: string;
  mode: import('./utils/pomodoroMode').PomodoroMode;
  focusMinutes: number;
  breakMinutes: number;
  completedAt: string; // ISO
  notes?: string;
}

export interface KpiAdjustments {
  minutesOffset: number;
  questionsTotalOffset: number;
  questionsCorrectOffset: number;
}

export type FlashcardType = 'basic' | 'cloze';

export type FlashcardRating = 'errei' | 'dificil' | 'bom' | 'facil';

export interface Flashcard {
  id: string;
  subjectId: string;
  topicId?: string;
  type: FlashcardType;
  front: string;
  back: string;
  legalCitation: string;
  nextReviewAt: string; // ISO timestamp
  lastRating?: FlashcardRating;
  reviewsCount: number;
  createdAt: string;
}

export type StudyModality = 'estudo' | 'questoes' | 'revisao' | 'discursiva';

export interface StudySessionRecord {
  id: string;
  originId?: string;
  importBatchId?: string;
  importedAt?: string;
  pomodoroSessionId?: string;
  calendarEventId?: string;
  date: string; // YYYY-MM-DD (America/Campo_Grande)
  recordedTime: string; // HH:MM
  durationSeconds: number;
  modality: StudyModality;
  subjectId?: string;
  relatedSubjectIds?: string[];
  topicId?: string;
  relatedTopicIds?: string[];
  originalSubjectName: string | null;
  originalContent: string | null;
  originalCategory: string;
  originalRecordText: string;
  complementaryNotes?: string;
  isImported?: boolean;
}

export interface StudyImportBatchReport {
  batchId: string;
  importedAt: string;
  sourceFileName: string;
  totalIdentified: number;
  importedCount: number;
  skippedDuplicatesCount: number;
  reusedSubjectsCount: number;
  createdSubjectsCount: number;
  associatedTopicsCount: number;
  createdTopicsCount: number;
  unspecifiedContentCount: number;
  errors: string[];
  importedSeconds: number;
  originalTotalSeconds: number;
  uniqueStudyDays: number;
  createdSubjectIds: string[];
  createdTopicIds: string[];
}

export type ActivityCategory =
  | 'pomodoro'
  | 'questoes'
  | 'srs'
  | 'flashcards'
  | 'edital'
  | 'calendario'
  | 'simulado'
  | 'sistema';

export interface ActivityLogEntry {
  id: string;
  timestamp: string; // ISO datetime
  category: ActivityCategory;
  action: string;
  details: string;
  subjectId?: string;
  topicId?: string;
  subjectName?: string;
  metricLabel?: string;
  note?: string;
  originId?: string;
  importBatchId?: string;
  dateISO?: string;
  recordedTime?: string;
  durationSeconds?: number;
  modality?: StudyModality;
  originalCategory?: string;
  originalRecordText?: string;
}

export type DesignThemePresetId =
  | 'classic'
  | 'botanical'
  | 'sunset'
  | 'lilac'
  | 'parchment'
  | 'plum_dark';

export type EditorialFontId =
  | 'playfair'
  | 'cormorant'
  | 'lora'
  | 'dm_serif'
  | 'jakarta';

export type UiFontId = 'jakarta' | 'inter' | 'dm_sans' | 'nunito';

export type CardRadiusId = 'sharp' | 'soft' | 'editorial' | 'organic';

export type CardStyleId = 'elevated' | 'bordered' | 'glass';

export type FontSizeScaleId = 'compact' | 'default' | 'comfortable';

export type WallpaperPresetId =
  | 'none'
  | 'dot_grid'
  | 'lined_paper'
  | 'grid_paper'
  | 'linen'
  | 'botanical_waves'
  | 'terrazzo'
  | 'custom_image';

export interface DesignSettings {
  themePreset: DesignThemePresetId;
  customBgCanvas?: string;
  customAccentPrimary?: string;
  customAccentSecondary?: string;
  editorialFont: EditorialFontId;
  uiFont: UiFontId;
  fontSizeScale: FontSizeScaleId;
  cardRadius: CardRadiusId;
  cardStyle: CardStyleId;
  showAmbientBlobs: boolean;
  blobIntensity: 'soft' | 'vibrant';
  heroTagline: string;
  heroTitlePrefix: string;
  heroTitleHighlight: string;
  showHighlightUnderline: boolean;
  wallpaperPreset?: WallpaperPresetId;
  customWallpaperUrl?: string;
  wallpaperOpacity?: number;
  wallpaperBlur?: number;
}

export interface EditalMergeSummary {
  matchedSubjects: number;
  createdSubjects: number;
  matchedTopics: number;
  createdTopics: number;
  skippedDuplicates: number;
}

export interface EditalRecord {
  id: string;
  title: string;
  createdAt: string; // ISO
  examDate: string; // YYYY-MM-DD
  subjectIds: string[];
  topicIds: string[];
  mergeSummary: EditalMergeSummary;
}

export interface HistoricalQuestionRecord {
  id: string;
  originId: string;
  importBatchId: string;
  userId: string;
  importedAt: string; // ISO
  subjectId: string;
  relatedSubjectIds?: string[];
  originalDisciplineName: string;
  totalQuestions: number;
  correctQuestions: number;
  wrongQuestions: number;
  originalAccuracyPct: number;
  originalErrorPct: number;
  calculatedAccuracyPct: number;
  calculatedErrorPct: number;
  unidentifiedFieldRaw?: string | number | null;
}

export interface QuestionImportSubjectMapping {
  originId: string;
  originalDisciplineName: string;
  subjectId: string;
  subjectName: string;
  action: 'reused' | 'created';
  relatedSubjectIds?: string[];
}

export interface QuestionImportBatchReport {
  batchId: string;
  userId: string;
  importedAt: string;
  sourceFileName: string;
  totalIdentified: number;
  importedCount: number;
  skippedDuplicatesCount: number;
  reusedSubjectsCount: number;
  createdSubjectsCount: number;
  totalQuestionsImported: number;
  totalCorrectImported: number;
  totalErrorsImported: number;
  weightedAccuracyPct: number;
  weightedErrorPct: number;
  errors: string[];
  createdSubjectIds: string[];
  reusedSubjectMapping: QuestionImportSubjectMapping[];
}

export interface FlashcardDraftItem {
  draftId: string;
  subjectId?: string;
  topicId?: string;
  selected: boolean;
  type: FlashcardType;
  front: string;
  back: string;
  legalCitation: string;
}

export interface SessionResumeState {
  activeTab: AppTab;
  editalSubTab: 'disciplinas' | 'edital' | 'srs';
  selectedSubjectId: string;
  flashcards?: {
    selectedDeckId: string | 'all';
    creatorMode: 'manual' | 'ai' | 'anki';
    formSubjectId?: string;
    formTopicId?: string;
    batteryReviewedIds?: string[];
    activeBatteryIds: string[] | null;
    activeBatteryLabel: string | null;
    aiContent?: string;
    aiFormat?: 'mixed' | 'basic' | 'cloze';
    aiCount?: number;
    aiDrafts?: FlashcardDraftItem[];
  };
  calendar?: {
    viewMode: 'mensal' | 'semanal' | 'agenda';
    selectedDayISO: string | null;
  };
  pomodoro?: {
    subjectId: string;
    topicId: string;
    mode: import('./utils/pomodoroMode').PomodoroMode;
    phase: 'focus' | 'break';
    secondsLeft: number;
    isOpen: boolean;
    isMinimized: boolean;
    notes: string;
  };
  updatedAt?: string;
}

export interface WorkspaceState {
  ownerUserId?: string;
  lastModifiedAt?: string;
  sessionState?: SessionResumeState;
  subjects: Subject[];
  calendarEvents: CalendarEvent[];
  simulados: SimuladoRecord[];
  planningConfig: PlanningConfig;
  scratchpadContent: string;
  scratchpadSnippets: ScratchpadSnippet[];
  notificationSettings: NotificationSettings;
  streakDays: number;
  todayQuestionsDone: number;
  lastActiveDate: string; // YYYY-MM-DD
  kpiAdjustments?: KpiAdjustments;
  flashcards?: Flashcard[];
  hiddenFlashcardDeckIds?: string[];
  activityLogs?: ActivityLogEntry[];
  studySessions?: StudySessionRecord[];
  importBatches?: StudyImportBatchReport[];
  questionHistoryRecords?: HistoricalQuestionRecord[];
  questionImportBatches?: QuestionImportBatchReport[];
  editais?: EditalRecord[];
  activeEditalId?: string;
  designSettings?: DesignSettings;
}

export type AppTab =
  | 'dashboard'
  | 'importar'
  | 'edital'
  | 'calendario'
  | 'flashcards'
  | 'historico'
  | 'analytics'
  | 'configuracoes';

export interface ParsedSubjectDraft {
  id: string;
  name: string;
  weight: number;
  difficulty: DifficultyLevel;
  color: PastelTheme;
  topics: string[];
}

export interface ScheduleHealthReport {
  status: 'no_prazo' | 'atencao' | 'atrasado';
  label: string;
  summary: string;
  actualCompletionPct: number;
  expectedCompletionPct: number;
  paceDeltaPct: number;
  completedTopics: number;
  totalTopics: number;
  remainingTopics: number;
  overdueTasksCount: number;
  daysUntilExam: number;
  studyDaysRemainingBeforeBuffer: number;
  requiredDailyMinutes: number;
  plannedAvgDailyMinutes: number;
}
