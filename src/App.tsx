import { isPomodoroMode, pomodoroMinutes } from './utils/pomodoroMode';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import {
  ActivityLogEntry,
  AppTab,
  CalendarEvent,
  DesignSettings,
  DifficultyLevel,
  ErrorNotebook,
  Flashcard,
  FlashcardRating,
  NotificationSettings,
  ParsedSubjectDraft,
  PastelTheme,
  PlanningConfig,
  PomodoroSession,
  QuestionImportBatchReport,
  SessionResumeState,
  SimuladoRecord,
  StudyImportBatchReport,
  StudySessionRecord,
  Subject,
  TopicPillars,
  TopicStatus,
  WorkspaceState,
} from './types';
import {
  addDaysISO,
  createInitialActivityLogs,
  createInitialFlashcards,
  createInitialSeedData,
  getTodayISO,
} from './data/seedData';
import {
  applyAdaptiveSRSReview,
  computeScheduleHealth,
  createTopicFromScratch,
  isLegacyDefaultSrsCycles,
  mergeEditalIntoWorkspace,
  normalizeSrsCycles,
  recalculateOverdueSchedule,
} from './utils/editalEngine';
import {
  playGentleChime,
  requestBrowserNotificationPermission,
  sendBrowserNotification,
} from './utils/notifications';
import {
  DEFAULT_DESIGN_SETTINGS,
  applyDesignSettingsToDocument,
  mergeWithDefaultDesignSettings,
} from './utils/designPresets';
import {
  importStudyHistoryIntoWorkspace,
  parseStudyHistoryInput,
  rollbackStudyImportBatch,
} from './utils/historyMigration';
import {
  importQuestionPerformanceIntoWorkspace,
  parseQuestionPerformanceInput,
  rollbackQuestionImportBatch,
} from './utils/questionMigration';
import {
  DEFAULT_OWNER_USER_ID,
  computeWorkspaceQuestionStats,
  formatIntPTBR,
  formatPct2,
} from './utils/questionStats';
import { formatSecondsToHMS } from './utils/theme';
import { Header } from './components/Header';
import {
  PomodoroMode,
  PomodoroPhase,
  PomodoroTimerModal,
  formatTimerMMSS,
} from './components/PomodoroTimerModal';
import { DashboardView } from './components/DashboardView';
import { EditalImporterView } from './components/EditalImporterView';
import { SubjectsView, UnifiedEditalSubTab } from './components/SubjectsView';
import { CalendarView } from './components/CalendarView';
import { FlashcardsView } from './components/FlashcardsView';
import { adjustPomodoroTopicMinutes, toPomodoroStudyRecord } from './utils/studyStats';
import { HistoryView } from './components/HistoryView';
import { AnalyticsView } from './components/AnalyticsView';
import { DesignStudioModal, StudioSection } from './components/DesignStudioModal';
import { SettingsView, ActiveSyncMode } from './components/SettingsView';
import {
  isSupabaseConfigured,
  loadCloudWorkspace,
  saveCloudWorkspace,
  subscribeToCloudWorkspace,
  broadcastInstantSync,
  CLIENT_SESSION_ID,
} from './lib/supabase';
import {
  apiFetch,
  apiUrl,
} from './lib/api';

const LS_WORKSPACE_KEY = 'laurea_workspace_v1';
const LS_POMODORO_KEY = 'laurea_pomodoro_sessions_v1';
const LS_PENDING_SYNC_KEY = 'laurea_pending_sync_v1';
const LS_POMODORO_LIVE_KEY = 'laurea_pomodoro_live_v1';
const SYNC_BROADCAST_CHANNEL = 'laurea_app_sync';

const VALID_APP_TABS: AppTab[] = [
  'dashboard',
  'importar',
  'edital',
  'calendario',
  'flashcards',
  'historico',
  'analytics',
  'configuracoes',
];

const VALID_EDITAL_SUBTABS: UnifiedEditalSubTab[] = ['disciplinas', 'edital', 'srs'];

interface LivePomodoroStorage {
  mode: PomodoroMode;
  phase: PomodoroPhase;
  secondsLeft: number;
  isRunning: boolean;
  isOpen: boolean;
  isMinimized: boolean;
  subjectId: string;
  topicId: string;
  notes: string;
  updatedAtMs: number;
  calendarEventId?: string;
}

function loadLivePomodoroStorage(ws: WorkspaceState): LivePomodoroStorage {
  const defaultSubId = ws.subjects[0]?.id ?? '';
  const defaultTopicId = ws.subjects[0]?.topics[0]?.id ?? '';
  const remotePom = ws.sessionState?.pomodoro;

  try {
    const raw = localStorage.getItem(LS_POMODORO_LIVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LivePomodoroStorage>;
      const mode: PomodoroMode = isPomodoroMode(parsed.mode) ? parsed.mode : '25/5';
      const phase: PomodoroPhase = parsed.phase === 'break' ? 'break' : 'focus';
      const maxSecs =
        pomodoroMinutes(mode, phase) * 60;
      let secondsLeft =
        typeof parsed.secondsLeft === 'number' && parsed.secondsLeft > 0
          ? Math.min(maxSecs, Math.round(parsed.secondsLeft))
          : maxSecs;
      let isRunning = Boolean(parsed.isRunning);

      if (isRunning && typeof parsed.updatedAtMs === 'number') {
        const elapsedSecs = Math.max(0, Math.floor((Date.now() - parsed.updatedAtMs) / 1000));
        if (elapsedSecs > 0 && elapsedSecs < secondsLeft && elapsedSecs < 3 * 3600) {
          secondsLeft = Math.max(1, secondsLeft - elapsedSecs);
        } else if (elapsedSecs >= secondsLeft || elapsedSecs >= 3 * 3600) {
          isRunning = false;
        }
      }

      const validSub = ws.subjects.find((s) => s.id === parsed.subjectId);
      const subjectId = validSub?.id ?? defaultSubId;
      const validTopic = validSub?.topics.find((t) => t.id === parsed.topicId);
      const topicId = validTopic?.id ?? validSub?.topics[0]?.id ?? defaultTopicId;

      return {
        mode,
        phase,
        secondsLeft,
        isRunning,
        isOpen: Boolean(parsed.isOpen),
        isMinimized: Boolean(parsed.isMinimized),
        subjectId,
        topicId,
        notes: typeof parsed.notes === 'string' ? parsed.notes : '',
        calendarEventId: typeof parsed.calendarEventId === 'string' ? parsed.calendarEventId : undefined,
        updatedAtMs: typeof parsed.updatedAtMs === 'number' ? parsed.updatedAtMs : Date.now(),
      };
    }
  } catch {
    // Ignore storage read error
  }

  if (remotePom) {
    const mode: PomodoroMode = isPomodoroMode(remotePom.mode) ? remotePom.mode : '25/5';
    const phase: PomodoroPhase = remotePom.phase === 'break' ? 'break' : 'focus';
    const maxSecs =
      pomodoroMinutes(mode, phase) * 60;
    const validSub = ws.subjects.find((s) => s.id === remotePom.subjectId);
    const subjectId = validSub?.id ?? defaultSubId;
    const validTopic = validSub?.topics.find((t) => t.id === remotePom.topicId);
    const topicId = validTopic?.id ?? validSub?.topics[0]?.id ?? defaultTopicId;
    return {
      mode,
      phase,
      secondsLeft:
        typeof remotePom.secondsLeft === 'number' && remotePom.secondsLeft > 0
          ? Math.min(maxSecs, Math.round(remotePom.secondsLeft))
          : maxSecs,
      isRunning: false,
      isOpen: Boolean(remotePom.isOpen),
      isMinimized: Boolean(remotePom.isMinimized),
      subjectId,
      topicId,
      notes: typeof remotePom.notes === 'string' ? remotePom.notes : '',
      updatedAtMs: Date.now(),
    };
  }

  return {
    mode: '25/5',
    phase: 'focus',
    secondsLeft: 25 * 60,
    isRunning: false,
    isOpen: false,
    isMinimized: false,
    subjectId: defaultSubId,
    topicId: defaultTopicId,
    notes: '',
    updatedAtMs: Date.now(),
  };
}

interface ToastMessage {
  id: string;
  text: string;
}

function migrateWorkspaceLabels(ws: WorkspaceState): WorkspaceState {
  const replaceLabel = (val: string) =>
    val
      .replace('Magistratura Estadual & OAB Unificada', 'Concursos')
      .replace('Dia da Prova — Magistratura Estadual & OAB', 'Dia da Prova — Concursos')
      .replace('Simulado Completo #04 — Estilo Magistratura', 'Simulado Completo #04 — Estilo Concursos');

  const migratedCycles = isLegacyDefaultSrsCycles(ws.planningConfig?.srsCycles)
    ? [7, 30]
    : normalizeSrsCycles(ws.planningConfig?.srsCycles);

  return {
    ...ws,
    planningConfig: {
      ...ws.planningConfig,
      examTitle: replaceLabel(ws.planningConfig.examTitle),
      srsCycles: migratedCycles,
    },
    calendarEvents: ws.calendarEvents.map((ev) => ({
      ...ev,
      title: replaceLabel(ev.title),
    })),
    flashcards:
      (Array.isArray(ws.flashcards) && (ws.flashcards.length > 0 || ws.hiddenFlashcardDeckIds?.length)
        ? ws.flashcards
        : createInitialFlashcards()).filter((card) => !ws.hiddenFlashcardDeckIds?.includes(card.subjectId)),
    activityLogs: Array.isArray(ws.activityLogs)
      ? ws.activityLogs
      : createInitialActivityLogs(),
    studySessions: Array.isArray(ws.studySessions) ? ws.studySessions : [],
    importBatches: Array.isArray(ws.importBatches) ? ws.importBatches : [],
    ownerUserId: ws.ownerUserId ?? DEFAULT_OWNER_USER_ID,
    questionHistoryRecords: Array.isArray(ws.questionHistoryRecords)
      ? ws.questionHistoryRecords
      : [],
    questionImportBatches: Array.isArray(ws.questionImportBatches)
      ? ws.questionImportBatches
      : [],
    editais: Array.isArray(ws.editais) ? ws.editais : [],
    activeEditalId: ws.activeEditalId ?? 'all',
    designSettings: mergeWithDefaultDesignSettings(ws.designSettings),
  };
}

function prependActivityLog(
  existing: ActivityLogEntry[] | undefined,
  entry: Omit<ActivityLogEntry, 'id' | 'timestamp'> & { timestamp?: string }
): ActivityLogEntry[] {
  const newItem: ActivityLogEntry = {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    ...entry,
    timestamp: entry.timestamp ?? new Date().toISOString(),
  };
  return [newItem, ...(existing ?? [])].slice(0, 500);
}

function loadInitialState(): {
  workspace: WorkspaceState;
  pomodoroSessions: PomodoroSession[];
  hasLocalSavedWorkspace: boolean;
  hasPendingLocalSync: boolean;
} {
  try {
    const rawWs = localStorage.getItem(LS_WORKSPACE_KEY);
    const rawPom = localStorage.getItem(LS_POMODORO_KEY);
    const hasPendingLocalSync = localStorage.getItem(LS_PENDING_SYNC_KEY) === 'true';
    if (rawWs) {
      const parsedWs = JSON.parse(rawWs) as WorkspaceState;
      const parsedPom = rawPom ? (JSON.parse(rawPom) as PomodoroSession[]) : [];
      if (parsedWs && Array.isArray(parsedWs.subjects)) {
        return {
          workspace: migrateWorkspaceLabels(parsedWs),
          pomodoroSessions: parsedPom,
          hasLocalSavedWorkspace: true,
          hasPendingLocalSync,
        };
      }
    }
  } catch {
    // Fallback to seed data
  }

  const seeded = createInitialSeedData();
  try {
    localStorage.setItem(LS_WORKSPACE_KEY, JSON.stringify(seeded.workspace));
    localStorage.setItem(LS_POMODORO_KEY, JSON.stringify(seeded.pomodoroSessions));
  } catch {
    // Ignore storage quota warnings
  }
  return {
    ...seeded,
    hasLocalSavedWorkspace: false,
    hasPendingLocalSync: false,
  };
}

export function App() {
  const initial = useMemo(() => loadInitialState(), []);
  const initialLivePom = useMemo(() => loadLivePomodoroStorage(initial.workspace), [initial]);
  const [workspace, setWorkspace] = useState<WorkspaceState>(initial.workspace);
  const [pomodoroSessions, setPomodoroSessions] = useState<PomodoroSession[]>(
    initial.pomodoroSessions
  );

  const [activeTab, setActiveTabState] = useState<AppTab>(() => {
    const saved = initial.workspace.sessionState?.activeTab;
    return saved && VALID_APP_TABS.includes(saved) ? saved : 'dashboard';
  });
  const [editalSubTab, setEditalSubTabState] = useState<UnifiedEditalSubTab>(() => {
    const saved = initial.workspace.sessionState?.editalSubTab;
    return saved && VALID_EDITAL_SUBTABS.includes(saved) ? saved : 'disciplinas';
  });
  const [selectedSubjectId, setSelectedSubjectIdState] = useState<string>(() => {
    const saved = initial.workspace.sessionState?.selectedSubjectId;
    if (saved && initial.workspace.subjects.some((s) => s.id === saved)) return saved;
    return initial.workspace.subjects[0]?.id ?? '';
  });

  // Sync state (direct access without login)
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [syncMode, setSyncMode] = useState<ActiveSyncMode>(() =>
    isSupabaseConfigured ? 'cloud' : 'local'
  );

  const isApplyingRemoteUpdateRef = useRef(false);
  const hasLoadedCloudRef = useRef(false);
  const hasLoadedServerRef = useRef(false);
  const serverAvailableRef = useRef(false);
  const lastSavedHashRef = useRef<string>('');
  const workspaceRef = useRef<WorkspaceState>(workspace);
  const pomodoroSessionsRef = useRef<PomodoroSession[]>(pomodoroSessions);
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);

  workspaceRef.current = workspace;
  pomodoroSessionsRef.current = pomodoroSessions;

  const isAdmin = true;

  // Subtle Toast notification state
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string) => {
    const id = String(Date.now());
    setToast({ id, text });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 5200);
  }, []);

  // Pomodoro state (initialized from persisted live/session state)
  const [pomOpen, setPomOpen] = useState(initialLivePom.isOpen);
  const [pomMinimized, setPomMinimized] = useState(initialLivePom.isMinimized);
  const [pomMode, setPomMode] = useState<PomodoroMode>(initialLivePom.mode);
  const [pomPhase, setPomPhase] = useState<PomodoroPhase>(initialLivePom.phase);
  const [pomSecondsLeft, setPomSecondsLeft] = useState(initialLivePom.secondsLeft);
  const [pomRunning, setPomRunning] = useState(initialLivePom.isRunning);
  const [pomSubjectId, setPomSubjectId] = useState(initialLivePom.subjectId);
  const [pomEventId, setPomEventId] = useState(initialLivePom.calendarEventId);
  const pomLoggedRef = useRef(false);
  const [pomTopicId, setPomTopicId] = useState(initialLivePom.topicId);
  const [pomNotes, setPomNotes] = useState(initialLivePom.notes);

  // Persist live Pomodoro countdown to localStorage on every tick (zero server flood)
  useEffect(() => {
    try {
      const livePayload: LivePomodoroStorage = {
        mode: pomMode,
        phase: pomPhase,
        secondsLeft: pomSecondsLeft,
        isRunning: pomRunning,
        isOpen: pomOpen,
        isMinimized: pomMinimized,
        subjectId: pomSubjectId,
        topicId: pomTopicId,
        notes: pomNotes,
        updatedAtMs: Date.now(),
        calendarEventId: pomEventId,
      };
      localStorage.setItem(LS_POMODORO_LIVE_KEY, JSON.stringify(livePayload));
    } catch {
      // ignore storage quota errors
    }
  }, [
    pomMode,
    pomPhase,
    pomSecondsLeft,
    pomRunning,
    pomOpen,
    pomMinimized,
    pomSubjectId,
    pomTopicId,
    pomEventId,
    pomNotes,
  ]);

  // Helper to update synced session resume state cleanly
  const updateSessionState = useCallback(
    (patch: Partial<SessionResumeState>) => {
      setWorkspace((prev) => ({
        ...prev,
        lastModifiedAt: new Date().toISOString(),
        sessionState: {
          activeTab: prev.sessionState?.activeTab ?? activeTab,
          editalSubTab: prev.sessionState?.editalSubTab ?? editalSubTab,
          selectedSubjectId: prev.sessionState?.selectedSubjectId ?? selectedSubjectId,
          ...prev.sessionState,
          ...patch,
          updatedAt: new Date().toISOString(),
        },
      }));
    },
    [activeTab, editalSubTab, selectedSubjectId]
  );

  const setActiveTab = useCallback(
    (tab: AppTab) => {
      setActiveTabState(tab);
      updateSessionState({ activeTab: tab });
    },
    [updateSessionState]
  );

  const setEditalSubTab = useCallback(
    (subTab: UnifiedEditalSubTab) => {
      setEditalSubTabState(subTab);
      updateSessionState({ editalSubTab: subTab });
    },
    [updateSessionState]
  );

  const setSelectedSubjectId = useCallback(
    (subId: string) => {
      setSelectedSubjectIdState(subId);
      updateSessionState({ selectedSubjectId: subId });
    },
    [updateSessionState]
  );

  const handleUpdateFlashcardsSession = useCallback(
    (patch: Partial<NonNullable<SessionResumeState['flashcards']>>) => {
      setWorkspace((prev) => ({
        ...prev,
        lastModifiedAt: new Date().toISOString(),
        sessionState: {
          activeTab: prev.sessionState?.activeTab ?? activeTab,
          editalSubTab: prev.sessionState?.editalSubTab ?? editalSubTab,
          selectedSubjectId: prev.sessionState?.selectedSubjectId ?? selectedSubjectId,
          ...prev.sessionState,
          flashcards: {
            selectedDeckId: prev.sessionState?.flashcards?.selectedDeckId ?? 'all',
            creatorMode: prev.sessionState?.flashcards?.creatorMode ?? 'ai',
            activeBatteryIds: prev.sessionState?.flashcards?.activeBatteryIds ?? null,
            activeBatteryLabel: prev.sessionState?.flashcards?.activeBatteryLabel ?? null,
            ...prev.sessionState?.flashcards,
            ...patch,
          },
          updatedAt: new Date().toISOString(),
        },
      }));
    },
    [activeTab, editalSubTab, selectedSubjectId]
  );

  const handleUpdateCalendarSession = useCallback(
    (patch: Partial<NonNullable<SessionResumeState['calendar']>>) => {
      setWorkspace((prev) => ({
        ...prev,
        lastModifiedAt: new Date().toISOString(),
        sessionState: {
          activeTab: prev.sessionState?.activeTab ?? activeTab,
          editalSubTab: prev.sessionState?.editalSubTab ?? editalSubTab,
          selectedSubjectId: prev.sessionState?.selectedSubjectId ?? selectedSubjectId,
          ...prev.sessionState,
          calendar: {
            viewMode: prev.sessionState?.calendar?.viewMode ?? 'mensal',
            selectedDayISO: prev.sessionState?.calendar?.selectedDayISO ?? getTodayISO(),
            ...prev.sessionState?.calendar,
            ...patch,
          },
          updatedAt: new Date().toISOString(),
        },
      }));
    },
    [activeTab, editalSubTab, selectedSubjectId]
  );

  // Sync Pomodoro preferences & notes (not per-second ticks) into synced sessionState
  useEffect(() => {
    if (!hasLoadedServerRef.current || isApplyingRemoteUpdateRef.current) return;
    setWorkspace((prev) => {
      const existingPom = prev.sessionState?.pomodoro;
      if (
        existingPom &&
        existingPom.subjectId === pomSubjectId &&
        existingPom.topicId === pomTopicId &&
        existingPom.mode === pomMode &&
        existingPom.notes === pomNotes &&
        existingPom.isOpen === pomOpen &&
        existingPom.isMinimized === pomMinimized
      ) {
        return prev;
      }
      return {
        ...prev,
        lastModifiedAt: new Date().toISOString(),
        sessionState: {
          activeTab: prev.sessionState?.activeTab ?? activeTab,
          editalSubTab: prev.sessionState?.editalSubTab ?? editalSubTab,
          selectedSubjectId: prev.sessionState?.selectedSubjectId ?? selectedSubjectId,
          ...prev.sessionState,
          pomodoro: {
            subjectId: pomSubjectId,
            topicId: pomTopicId,
            mode: pomMode,
            phase: pomPhase,
            secondsLeft: pomSecondsLeft,
            isOpen: pomOpen,
            isMinimized: pomMinimized,
            notes: pomNotes,
          },
          updatedAt: new Date().toISOString(),
        },
      };
    });
    // Intentionally excludes pomSecondsLeft & pomPhase to avoid per-second server sync
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pomSubjectId, pomTopicId, pomMode, pomNotes, pomOpen, pomMinimized]);

  // Design Studio modal state (accessible from Header & Dashboard)
  const [designStudioOpen, setDesignStudioOpen] = useState(false);
  const [designStudioSection, setDesignStudioSection] = useState<StudioSection>('cores');
  const openDesignStudio = useCallback((section: StudioSection = 'cores') => {
    setDesignStudioSection(section);
    setDesignStudioOpen(true);
  }, []);

  // Helper to apply incoming cloud/server state safely without triggering echo loops
  const applyRemoteSnapshot = useCallback(
    (
      remoteWs: WorkspaceState,
      remotePom: PomodoroSession[],
      options?: { restoreSession?: boolean }
    ) => {
      const migrated = migrateWorkspaceLabels(remoteWs);
      const nextHash = JSON.stringify({ w: migrated, p: remotePom });
      if (nextHash === lastSavedHashRef.current) return;

      isApplyingRemoteUpdateRef.current = true;
      lastSavedHashRef.current = nextHash;
      setWorkspace(migrated);
      setPomodoroSessions(remotePom);

      try {
        localStorage.setItem(LS_WORKSPACE_KEY, JSON.stringify(migrated));
        localStorage.setItem(LS_POMODORO_KEY, JSON.stringify(remotePom));
        localStorage.removeItem(LS_PENDING_SYNC_KEY);
      } catch {
        // ignore
      }

      const remoteSession = migrated.sessionState;
      if (options?.restoreSession && remoteSession) {
        if (remoteSession.activeTab && VALID_APP_TABS.includes(remoteSession.activeTab)) {
          setActiveTabState(remoteSession.activeTab);
        }
        if (
          remoteSession.editalSubTab &&
          VALID_EDITAL_SUBTABS.includes(remoteSession.editalSubTab)
        ) {
          setEditalSubTabState(remoteSession.editalSubTab);
        }
        if (
          remoteSession.selectedSubjectId &&
          migrated.subjects.some((s) => s.id === remoteSession.selectedSubjectId)
        ) {
          setSelectedSubjectIdState(remoteSession.selectedSubjectId);
        } else {
          setSelectedSubjectIdState((curr) =>
            migrated.subjects.some((s) => s.id === curr) ? curr : migrated.subjects[0]?.id ?? ''
          );
        }

        if (remoteSession.pomodoro) {
          const rp = remoteSession.pomodoro;
          if (rp.subjectId && migrated.subjects.some((s) => s.id === rp.subjectId)) {
            setPomSubjectId(rp.subjectId);
            const sub = migrated.subjects.find((s) => s.id === rp.subjectId);
            if (rp.topicId && sub?.topics.some((t) => t.id === rp.topicId)) {
              setPomTopicId(rp.topicId);
            }
          }
          if (isPomodoroMode(rp.mode)) setPomMode(rp.mode);
          if (typeof rp.notes === 'string') setPomNotes(rp.notes);
        }
      } else {
        setSelectedSubjectIdState((curr) =>
          migrated.subjects.some((s) => s.id === curr) ? curr : migrated.subjects[0]?.id ?? ''
        );
      }

      setLastSyncTime(new Date());
      setSyncStatus('synced');

      window.setTimeout(() => {
        isApplyingRemoteUpdateRef.current = false;
      }, 150);
    },
    []
  );

  // Same-browser fallback: pick up writes made by another window (tab or installed PWA)
  // even if this one was suspended when the BroadcastChannel message was sent.
  useEffect(() => {
    const handleStorage = (evt: StorageEvent) => {
      if (evt.key !== LS_WORKSPACE_KEY || !evt.newValue) return;
      try {
        const ws = JSON.parse(evt.newValue) as WorkspaceState;
        if (ws && Array.isArray(ws.subjects)) {
          applyRemoteSnapshot(ws, pomodoroSessionsRef.current);
        }
      } catch {
        // ignore malformed value
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [applyRemoteSnapshot]);

  // Instant same-device sync between Browser tabs and Installed PWA window (always active)
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const bc = new BroadcastChannel(SYNC_BROADCAST_CHANNEL);
    broadcastChannelRef.current = bc;
    bc.onmessage = (evt) => {
      const msg = evt.data as {
        type?: string;
        workspace?: WorkspaceState;
        pomodoroSessions?: PomodoroSession[];
        senderSessionId?: string;
      };
      if (
        msg &&
        msg.type === 'workspace_updated' &&
        msg.senderSessionId !== CLIENT_SESSION_ID &&
        msg.workspace
      ) {
        applyRemoteSnapshot(
          msg.workspace,
          Array.isArray(msg.pomodoroSessions)
            ? msg.pomodoroSessions
            : pomodoroSessionsRef.current
        );
      }
    };
    return () => {
      bc.close();
      broadcastChannelRef.current = null;
    };
  }, [applyRemoteSnapshot]);

  // Sync with Express backend database + real-time SSE (automatically falls back to local mode on static Netlify)
  useEffect(() => {
    if (isSupabaseConfigured) {
      setSyncMode('cloud');
      return;
    }
    let cancelled = false;
    let eventSource: EventSource | null = null;

    function ensureEventSource() {
      if (cancelled || eventSource || typeof EventSource === 'undefined') return;
      eventSource = new EventSource(apiUrl('/api/sync/stream'));
      eventSource.onmessage = (evt) => {
        if (cancelled) return;
        try {
          const msg = JSON.parse(evt.data) as {
            type?: string;
            workspace?: WorkspaceState;
            pomodoroSessions?: PomodoroSession[];
            sourceClientId?: string | null;
          };
          if (msg.sourceClientId && msg.sourceClientId === CLIENT_SESSION_ID) {
            return;
          }
          if (msg.type === 'workspace_updated' && msg.workspace) {
            applyRemoteSnapshot(
              msg.workspace,
              Array.isArray(msg.pomodoroSessions)
                ? msg.pomodoroSessions
                : pomodoroSessionsRef.current
            );
          }
        } catch {
          // ignore malformed event
        }
      };
      eventSource.onerror = () => {
        if (!serverAvailableRef.current) {
          eventSource?.close();
          eventSource = null;
        }
      };
    }

    async function syncFromServer() {
      try {
        const res = await apiFetch('/api/workspace', { cache: 'no-store' });
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          serverAvailableRef.current = false;
          if (!cancelled) {
            setSyncMode('local');
            setSyncStatus('synced');
          }
          return;
        }
        serverAvailableRef.current = true;
        if (!cancelled) {
          setSyncMode('server');
          ensureEventSource();
        }
        const data = (await res.json()) as {
          workspace: WorkspaceState | null;
          pomodoroSessions: PomodoroSession[];
        };
        if (cancelled) return;

        const hasUnsyncedLocal = (() => {
          try {
            return localStorage.getItem(LS_PENDING_SYNC_KEY) === 'true';
          } catch {
            return false;
          }
        })();

        if (data.workspace && Array.isArray(data.workspace.subjects)) {
          const migratedServer = migrateWorkspaceLabels(data.workspace);
          const localWs = workspaceRef.current;
          const serverTime = migratedServer.lastModifiedAt ?? '';
          const localTime = localWs.lastModifiedAt ?? '';

          // Only push local over server if user actually has unsynced offline changes newer than server
          if (initial.hasLocalSavedWorkspace && hasUnsyncedLocal && localTime >= serverTime) {
            const pushRes = await apiFetch('/api/workspace', {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                workspace: localWs,
                pomodoroSessions: pomodoroSessionsRef.current,
              }),
            });
            if (pushRes.ok) {
              lastSavedHashRef.current = JSON.stringify({
                w: localWs,
                p: pomodoroSessionsRef.current,
              });
              try {
                localStorage.removeItem(LS_PENDING_SYNC_KEY);
              } catch {
                // ignore
              }
              setLastSyncTime(new Date());
              setSyncStatus('synced');
            }
            return;
          }

          const serverPoms = Array.isArray(data.pomodoroSessions)
            ? data.pomodoroSessions
            : pomodoroSessionsRef.current;

          applyRemoteSnapshot(migratedServer, serverPoms, {
            restoreSession: !hasLoadedServerRef.current,
          });
        } else {
          // Seed server DB on first run
          lastSavedHashRef.current = JSON.stringify({
            w: workspaceRef.current,
            p: pomodoroSessionsRef.current,
          });
          const seedRes = await apiFetch('/api/workspace', {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              workspace: workspaceRef.current,
              pomodoroSessions: pomodoroSessionsRef.current,
            }),
          });
          if (seedRes.ok) {
            try {
              localStorage.removeItem(LS_PENDING_SYNC_KEY);
            } catch {
              // ignore
            }
          }
          setLastSyncTime(new Date());
          setSyncStatus('synced');
        }
      } catch {
        // Static Netlify or offline fallback keeps working seamlessly via localStorage + BroadcastChannel
        serverAvailableRef.current = false;
        if (!cancelled) {
          setSyncMode('local');
          setSyncStatus('synced');
        }
      } finally {
        if (!cancelled) {
          hasLoadedServerRef.current = true;
        }
      }
    }

    syncFromServer();

    const flushPendingSave = () => {
      if (!hasLoadedServerRef.current || isApplyingRemoteUpdateRef.current) return;
      const latestWs = workspaceRef.current;
      const latestPom = pomodoroSessionsRef.current;
      const latestHash = JSON.stringify({ w: latestWs, p: latestPom });
      if (latestHash === lastSavedHashRef.current) return;

      lastSavedHashRef.current = latestHash;
      try {
        localStorage.setItem(LS_WORKSPACE_KEY, JSON.stringify(latestWs));
        localStorage.setItem(LS_POMODORO_KEY, JSON.stringify(latestPom));
      } catch {
        // ignore
      }

      if (!serverAvailableRef.current) return;

      apiFetch('/api/workspace', {
        method: 'PUT',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ workspace: latestWs, pomodoroSessions: latestPom }),
      })
        .then((res) => {
          if (res.ok) {
            try {
              localStorage.removeItem(LS_PENDING_SYNC_KEY);
            } catch {
              // ignore
            }
          }
        })
        .catch(() => {});
    };

    const handleVisibilityChange = () => {
      if (cancelled) return;
      if (document.visibilityState === 'hidden') {
        flushPendingSave();
      } else if (document.visibilityState === 'visible') {
        syncFromServer();
      }
    };
    const handleOnlineServerSync = () => {
      if (!cancelled) syncFromServer();
    };
    const handleFocusSync = () => {
      if (!cancelled) syncFromServer();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnlineServerSync);
    window.addEventListener('focus', handleFocusSync);
    window.addEventListener('pageshow', handleFocusSync);
    window.addEventListener('pagehide', flushPendingSave);
    window.addEventListener('beforeunload', flushPendingSave);

    return () => {
      cancelled = true;
      eventSource?.close();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnlineServerSync);
      window.removeEventListener('focus', handleFocusSync);
      window.removeEventListener('pageshow', handleFocusSync);
      window.removeEventListener('pagehide', flushPendingSave);
      window.removeEventListener('beforeunload', flushPendingSave);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial, applyRemoteSnapshot]);

  // Persist workspace to localStorage, BroadcastChannel & debounced backend DB (echo-safe)
  useEffect(() => {
    try {
      localStorage.setItem(LS_WORKSPACE_KEY, JSON.stringify(workspace));
    } catch {
      // ignore
    }

    try {
      broadcastChannelRef.current?.postMessage({
        type: 'workspace_updated',
        workspace,
        pomodoroSessions,
        senderSessionId: CLIENT_SESSION_ID,
      });
    } catch {
      // ignore
    }

    if (isSupabaseConfigured) {
      return;
    }

    if (!hasLoadedServerRef.current || isApplyingRemoteUpdateRef.current) {
      return;
    }

    const currentHash = JSON.stringify({ w: workspace, p: pomodoroSessions });
    if (currentHash === lastSavedHashRef.current) {
      return;
    }

    if (!serverAvailableRef.current) {
      lastSavedHashRef.current = currentHash;
      setLastSyncTime(new Date());
      setSyncStatus('synced');
      return;
    }

    try {
      localStorage.setItem(LS_PENDING_SYNC_KEY, 'true');
    } catch {
      // ignore
    }

    setSyncStatus('syncing');

    const timer = window.setTimeout(() => {
      const latestWs = workspaceRef.current;
      const latestPom = pomodoroSessionsRef.current;
      const latestHash = JSON.stringify({ w: latestWs, p: latestPom });
      lastSavedHashRef.current = latestHash;
      apiFetch('/api/workspace', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ workspace: latestWs, pomodoroSessions: latestPom }),
      })
        .then((res) => {
          if (res.ok) {
            try {
              localStorage.removeItem(LS_PENDING_SYNC_KEY);
            } catch {
              // ignore
            }
            setLastSyncTime(new Date());
            setSyncStatus('synced');
          } else {
            setSyncStatus('error');
          }
        })
        .catch(() => {
          setSyncStatus('error');
        });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [workspace, pomodoroSessions]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_POMODORO_KEY, JSON.stringify(pomodoroSessions));
    } catch {
      // ignore
    }
  }, [pomodoroSessions]);

  // Cloud load & Realtime bidirectional synchronization (Desktop <-> Mobile) when Supabase is configured
  useEffect(() => {
    if (!isSupabaseConfigured) {
      hasLoadedCloudRef.current = false;
      return;
    }

    let active = true;

    async function initCloudSync() {
      setSyncStatus('syncing');
      const { data, error } = await loadCloudWorkspace();
      if (!active) return;

      if (error) {
        setSyncStatus('error');
      } else if (data && data.workspace && Array.isArray(data.workspace.subjects)) {
        applyRemoteSnapshot(data.workspace, data.pomodoroSessions, {
          restoreSession: !hasLoadedCloudRef.current,
        });
      } else {
        const hash = JSON.stringify({
          w: workspaceRef.current,
          p: pomodoroSessionsRef.current,
        });
        lastSavedHashRef.current = hash;
        await saveCloudWorkspace(
          workspaceRef.current,
          pomodoroSessionsRef.current,
          DEFAULT_OWNER_USER_ID
        );
        if (active) {
          setLastSyncTime(new Date());
          setSyncStatus('synced');
        }
      }

      if (active) {
        hasLoadedCloudRef.current = true;
      }
    }

    initCloudSync();

    let realtimeStatus: string = 'CLOSED';
    const subscribe = () =>
      subscribeToCloudWorkspace(
        (payload) => {
          if (!active || !payload.workspace) return;
          applyRemoteSnapshot(payload.workspace, payload.pomodoroSessions);
        },
        (status) => {
          realtimeStatus = status;
        }
      );
    let unsubscribe = subscribe();

    const handleOnline = () => {
      if (active) initCloudSync();
    };
    window.addEventListener('online', handleOnline);

    // Mobile/PWA: the realtime socket is suspended while the app is in background,
    // so changes made elsewhere (e.g. web version) are missed. Re-fetch on resume.
    let lastResumeSyncAt = 0;
    const handleResume = () => {
      if (!active || document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastResumeSyncAt < 2000) return;
      lastResumeSyncAt = now;
      if (realtimeStatus !== 'SUBSCRIBED') {
        unsubscribe();
        unsubscribe = subscribe();
      }
      initCloudSync();
    };
    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('focus', handleResume);
    window.addEventListener('pageshow', handleResume);

    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('focus', handleResume);
      window.removeEventListener('pageshow', handleResume);
    };
  }, [applyRemoteSnapshot]);

  // Automatic cloud push + instant broadcast when state changes (Supabase mode)
  useEffect(() => {
    if (!isSupabaseConfigured || !hasLoadedCloudRef.current) {
      return;
    }
    if (isApplyingRemoteUpdateRef.current) {
      return;
    }

    const currentHash = JSON.stringify({ w: workspace, p: pomodoroSessions });
    if (currentHash === lastSavedHashRef.current) {
      return;
    }

    setSyncStatus('syncing');

    const broadcastTimer = window.setTimeout(() => {
      broadcastInstantSync(workspace, pomodoroSessions);
    }, 60);

    const saveTimer = window.setTimeout(async () => {
      const latestHash = JSON.stringify({ w: workspace, p: pomodoroSessions });
      lastSavedHashRef.current = latestHash;
      const res = await saveCloudWorkspace(workspace, pomodoroSessions, DEFAULT_OWNER_USER_ID);
      if (res.success) {
        try {
          localStorage.removeItem(LS_PENDING_SYNC_KEY);
        } catch {
          // ignore
        }
        setLastSyncTime(new Date());
        setSyncStatus('synced');
      } else {
        setSyncStatus('error');
      }
    }, 450);

    return () => {
      window.clearTimeout(broadcastTimer);
      window.clearTimeout(saveTimer);
    };
  }, [workspace, pomodoroSessions]);

  const handleManualSync = useCallback(async () => {
    setSyncStatus('syncing');

    if (isSupabaseConfigured) {
      const { data, error } = await loadCloudWorkspace();
      if (error) {
        setSyncStatus('error');
        throw new Error(error);
      }
      if (data && data.workspace && Array.isArray(data.workspace.subjects)) {
        applyRemoteSnapshot(data.workspace, data.pomodoroSessions, { restoreSession: true });
      } else {
        await saveCloudWorkspace(workspace, pomodoroSessions, DEFAULT_OWNER_USER_ID);
        broadcastInstantSync(workspace, pomodoroSessions);
        setLastSyncTime(new Date());
        setSyncStatus('synced');
      }
      return;
    }

    // Built-in server sync (with clean local fallback on static Netlify hosting)
    try {
      const res = await apiFetch('/api/workspace', { cache: 'no-store' });
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        serverAvailableRef.current = false;
        setSyncMode('local');
        setLastSyncTime(new Date());
        setSyncStatus('synced');
        return;
      }
      serverAvailableRef.current = true;
      setSyncMode('server');
      const data = (await res.json()) as {
        workspace: WorkspaceState | null;
        pomodoroSessions: PomodoroSession[];
      };
      if (data.workspace && Array.isArray(data.workspace.subjects)) {
        applyRemoteSnapshot(data.workspace, data.pomodoroSessions ?? [], { restoreSession: true });
      } else {
        await apiFetch('/api/workspace', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ workspace, pomodoroSessions }),
        });
        setLastSyncTime(new Date());
        setSyncStatus('synced');
      }
    } catch {
      serverAvailableRef.current = false;
      setSyncMode('local');
      setLastSyncTime(new Date());
      setSyncStatus('synced');
    }
  }, [workspace, pomodoroSessions, applyRemoteSnapshot]);

  // Apply user visual design & typography preferences live
  const activeDesignSettings = useMemo(
    () => mergeWithDefaultDesignSettings(workspace.designSettings),
    [workspace.designSettings]
  );

  useEffect(() => {
    applyDesignSettingsToDocument(activeDesignSettings);
  }, [activeDesignSettings]);

  // Daily study reminder watcher (runs every 30s)
  useEffect(() => {
    const interval = window.setInterval(() => {
      const cfg = workspace.notificationSettings;
      if (!cfg.dailyReminderEnabled) return;
      const today = getTodayISO();
      if (cfg.lastReminderTriggeredDate === today) return;

      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(
        2,
        '0'
      )}`;
      if (hhmm >= cfg.dailyReminderTime) {
        if (cfg.soundEnabled) playGentleChime();
        sendBrowserNotification(
          'Läurea — Hora do seu bloco de estudos',
          'Seu caderno autoral está pronto. Vamos avançar nos tópicos de hoje!'
        );
        showToast('Lembrete diário de estudos ativado. Bom foco!');
        setWorkspace((prev) => ({
          ...prev,
          notificationSettings: {
            ...prev.notificationSettings,
            lastReminderTriggeredDate: today,
          },
        }));
      }
    }, 30000);
    return () => window.clearInterval(interval);
  }, [workspace.notificationSettings, showToast]);

  // Persist completed Pomodoro session to Express DB + update topic study time
  const logCompletedPomodoro = useCallback(
    async (durationSeconds: number) => {
      const minutesToLog = Math.max(1, Math.round(durationSeconds / 60));
      const subject =
        workspace.subjects.find((s) => s.id === pomSubjectId) ?? workspace.subjects[0];
      if (!subject) return;
      const topic = subject.topics.find((t) => t.id === pomTopicId) ?? subject.topics[0];
      if (pomLoggedRef.current) return;
      pomLoggedRef.current = true;
      const event = workspace.calendarEvents.find(
        (item) => item.id === pomEventId && item.subjectId === subject.id &&
          (!item.topicId || item.topicId === topic?.id)
      );
      const breakMins = pomodoroMinutes(pomMode, 'break');

      const sessionPayload: PomodoroSession = {
        id: `pom_${Date.now()}`,
        subjectId: subject.id,
        subjectName: subject.name,
        topicId: topic?.id,
        topicTitle: topic?.title,
        mode: pomMode,
        focusMinutes: minutesToLog,
        breakMinutes: breakMins,
        completedAt: new Date().toISOString(),
        notes: pomNotes.trim() || undefined,
      };

      setPomodoroSessions((prev) => [sessionPayload, ...prev]);

      const studyRecord = {
        ...toPomodoroStudyRecord(sessionPayload, durationSeconds),
        calendarEventId: event?.id,
      };
      setPomEventId(undefined);
      // Update topic accumulated minutes & auto-set Em Andamento
      const today = getTodayISO();
      setWorkspace((prev) => ({
        ...prev,
        studySessions: [studyRecord, ...(prev.studySessions ?? [])],
        calendarEvents: event
          ? prev.calendarEvents.map((item) => item.id === event.id ? { ...item, completed: true } : item)
          : prev.calendarEvents,
        subjects: prev.subjects.map((sub) => {
          if (sub.id !== subject.id) return sub;
          return {
            ...sub,
            topics: sub.topics.map((t) => {
              if (!topic || t.id !== topic.id) return t;
              return {
                ...t,
                studyMinutes: t.studyMinutes + minutesToLog,
                status: t.status === 'nao_iniciado' ? 'em_andamento' : t.status,
                dataInicio: t.dataInicio ?? today,
              };
            }),
          };
        }),
        activityLogs: prependActivityLog(prev.activityLogs, {
          category: 'pomodoro',
          action: 'Sessão Pomodoro concluída',
          details: `${subject.name}${topic ? ` · ${topic.title}` : ''}`,
          subjectId: subject.id,
          subjectName: subject.name,
          metricLabel: `+${minutesToLog} min (Ciclo ${pomMode})`,
          note: pomNotes.trim() || undefined,
        }),
      }));

      // Persist to database endpoint when Express backend is active
      if (!isSupabaseConfigured && serverAvailableRef.current) {
        try {
          await apiFetch('/api/pomodoro-sessions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(sessionPayload),
          });
        } catch {
          // Already cached in localStorage
        }
      }

      if (workspace.notificationSettings.soundEnabled) {
        playGentleChime();
      }
      sendBrowserNotification(
        'Läurea — Sessão Pomodoro concluída',
        `+${minutesToLog} min registrados em ${subject.name}${topic ? ` (${topic.title})` : ''}.`
      );
      showToast(
        `Sessão concluída! +${minutesToLog} min salvos no banco em ${subject.name}.`
      );
      setPomNotes('');
    },
    [
      workspace.subjects,
      workspace.calendarEvents,
      workspace.notificationSettings.soundEnabled,
      pomEventId,
      pomSubjectId,
      pomTopicId,
      pomMode,
      pomNotes,
      showToast,
    ]
  );

  // Pomodoro tick effect
  useEffect(() => {
    if (!pomRunning) return;
    const timer = window.setInterval(() => {
      setPomSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [pomRunning]);

  useEffect(() => {
    if (!pomRunning || pomSecondsLeft > 0) return;
    if (pomPhase === 'focus') {
      void logCompletedPomodoro(pomodoroMinutes(pomMode, 'focus') * 60);
      setPomPhase('break');
      setPomSecondsLeft(pomodoroMinutes(pomMode, 'break') * 60);
      return;
    }

    if (workspace.notificationSettings.soundEnabled) playGentleChime();
    sendBrowserNotification(
      'Läurea — Pausa concluída',
      'Hora de iniciar o próximo bloco de estudo!'
    );
    showToast('Pausa encerrada. Pronto para um novo bloco de foco!');
    pomLoggedRef.current = false;
    setPomRunning(false);
    setPomPhase('focus');
    setPomSecondsLeft(pomodoroMinutes(pomMode, 'focus') * 60);
  }, [pomRunning, pomSecondsLeft, pomPhase, pomMode, logCompletedPomodoro, workspace.notificationSettings.soundEnabled, showToast]);

  const handleStartStudy = useCallback(
    (subjectId: string, topicId?: string, mode: PomodoroMode = pomMode, eventId?: string) => {
      const sub = workspace.subjects.find((s) => s.id === subjectId) ?? workspace.subjects[0];
      if (!sub) return;
      const targetTopic = sub.topics.find((t) => t.id === topicId) ?? sub.topics[0];

      pomLoggedRef.current = false;
      setPomEventId(eventId);
      setPomSubjectId(sub.id);
      setPomTopicId(targetTopic?.id ?? '');
      setPomMode(mode);
      setPomPhase('focus');
      setPomSecondsLeft(pomodoroMinutes(mode, 'focus') * 60);
      setPomRunning(true);
      setPomMinimized(false);
      setPomOpen(true);
    },
    [workspace.subjects, pomMode]
  );

  const handleChangePomMode = (nextMode: PomodoroMode) => {
    pomLoggedRef.current = false;
    setPomMode(nextMode);
    setPomRunning(false);
    setPomPhase('focus');
    setPomSecondsLeft(pomodoroMinutes(nextMode, 'focus') * 60);
  };

  const handleCompletePomodoroNow = () => {
    if (pomPhase !== 'focus') return;
    const totalSecs = pomodoroMinutes(pomMode, 'focus') * 60;
    const elapsedSeconds = Math.max(0, totalSecs - pomSecondsLeft);
    if (!elapsedSeconds) return;
    void logCompletedPomodoro(elapsedSeconds);
    setPomPhase('break');
    setPomSecondsLeft(pomodoroMinutes(pomMode, 'break') * 60);
    setPomRunning(true);
  };

  // Schedule Health Monitor
  const scheduleHealth = useMemo(() => computeScheduleHealth(workspace), [workspace]);

  const handleRecalculateSchedule = () => {
    const result = recalculateOverdueSchedule(workspace);
    setWorkspace((prev) => ({
      ...prev,
      calendarEvents: result.updatedEvents,
      activityLogs: prependActivityLog(prev.activityLogs, {
        category: 'calendario',
        action: 'Cronograma recalculado (Modo Atraso)',
        details: 'Redistribuição automática das tarefas pendentes nos próximos dias livres',
        metricLabel: `${result.movedCount} reagendada(s) · ${result.addedTopicsCount} novo(s)`,
      }),
    }));
    showToast(
      `Cronograma recalculado! ${result.movedCount} tarefa(s) atrasada(s) e ${result.addedTopicsCount} tópico(s) redistribuídos nos próximos dias livres.`
    );
  };

  // Notifications summary counts
  const today = getTodayISO();
  const srsDueTodayCount = useMemo(() => {
    return workspace.subjects.reduce(
      (sum, sub) =>
        sum +
        sub.topics.filter((t) => t.srs.nextReviewDate && t.srs.nextReviewDate <= today).length,
      0
    );
  }, [workspace.subjects, today]);

  const pendingNotificationsCount =
    srsDueTodayCount +
    scheduleHealth.overdueTasksCount +
    (workspace.todayQuestionsDone < workspace.planningConfig.dailyQuestionGoal ? 1 : 0);

  // Handlers for Edital, Topics, Calendar, Analytics
  const handleGenerateEditalSchedule = (
    drafts: ParsedSubjectDraft[],
    config: PlanningConfig,
    scheduleMode: 'replace_pending' | 'append' = 'replace_pending'
  ) => {
    const merged = mergeEditalIntoWorkspace(workspace, drafts, config, { scheduleMode });
    setWorkspace((prev) => ({
      ...prev,
      planningConfig: config,
      subjects: merged.subjects,
      calendarEvents: merged.calendarEvents,
      editais: [merged.editalRecord, ...(prev.editais ?? [])],
      activeEditalId: merged.editalRecord.id,
      activityLogs: prependActivityLog(prev.activityLogs, {
        category: 'edital',
        action: `Edital integrado: ${merged.editalRecord.title}`,
        details: `${merged.mergeSummary.matchedSubjects} disciplinas reaproveitadas, ${merged.mergeSummary.createdSubjects} novas · ${merged.mergeSummary.matchedTopics} tópicos preservados, ${merged.mergeSummary.createdTopics} novos`,
        metricLabel: `${merged.editalRecord.subjectIds.length} disciplinas · ${merged.editalRecord.topicIds.length} tópicos`,
      }),
    }));

    const firstEditalSubjectId =
      merged.editalRecord.subjectIds[0] ?? merged.subjects[0]?.id ?? '';
    if (firstEditalSubjectId) {
      setSelectedSubjectId(firstEditalSubjectId);
      setPomSubjectId(firstEditalSubjectId);
      const firstSub = merged.subjects.find((s) => s.id === firstEditalSubjectId);
      setPomTopicId(firstSub?.topics[0]?.id ?? '');
    }

    setEditalSubTab('disciplinas');
    setActiveTab('edital');

    const { matchedSubjects, createdSubjects, matchedTopics, createdTopics } = merged.mergeSummary;
    showToast(
      `Edital integrado sem duplicidades! ${matchedSubjects} disciplina(s) vinculada(s), ${createdSubjects} nova(s); ${matchedTopics} tópico(s) preservado(s) e ${createdTopics} novo(s).`
    );
  };

  const handleSelectActiveEdital = (editalId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      activeEditalId: editalId,
    }));
  };

  const handleDeleteEdital = (editalId: string) => {
    setWorkspace((prev) => {
      const target = (prev.editais ?? []).find((e) => e.id === editalId);
      const remaining = (prev.editais ?? []).filter((e) => e.id !== editalId);
      const nextActive =
        prev.activeEditalId === editalId ? remaining[0]?.id ?? 'all' : prev.activeEditalId;
      return {
        ...prev,
        editais: remaining,
        activeEditalId: nextActive,
        activityLogs: prependActivityLog(prev.activityLogs, {
          category: 'edital',
          action: 'Filtro de edital removido',
          details: `${target?.title ?? 'Edital'} removido (disciplinas, tópicos e horas preservados)`,
        }),
      };
    });
    showToast('Edital removido da lista. Disciplinas, tópicos e histórico foram preservados.');
  };

  const handleUpdateTopicStatus = (
    subjectId: string,
    topicId: string,
    status: TopicStatus
  ) => {
    const todayStr = getTodayISO();
    const statusLabelMap: Record<TopicStatus, string> = {
      nao_iniciado: 'Não iniciado',
      em_andamento: 'Em andamento',
      concluido: 'Concluído',
    };
    setWorkspace((prev) => {
      const targetSub = prev.subjects.find((s) => s.id === subjectId);
      const targetTop = targetSub?.topics.find((t) => t.id === topicId);
      return {
        ...prev,
        subjects: prev.subjects.map((sub) => {
          if (sub.id !== subjectId) return sub;
          return {
            ...sub,
            topics: sub.topics.map((t) => {
              if (t.id !== topicId) return t;
              const nextDataInicio =
                status === 'em_andamento' || status === 'concluido'
                  ? t.dataInicio ?? todayStr
                  : null;
              const nextDataConclusao = status === 'concluido' ? todayStr : null;
              const firstCycle = normalizeSrsCycles(prev.planningConfig.srsCycles)[0] ?? 7;
              const triggerSRS =
                status === 'concluido' && !t.srs.nextReviewDate
                  ? {
                      ...t.srs,
                      stageIndex: 0,
                      nextReviewDate: addDaysISO(todayStr, firstCycle),
                    }
                  : t.srs;
              return {
                ...t,
                status,
                dataInicio: nextDataInicio,
                dataConclusao: nextDataConclusao,
                srs: triggerSRS,
              };
            }),
          };
        }),
        activityLogs: prependActivityLog(prev.activityLogs, {
          category: 'edital',
          action: 'Status de tópico alterado',
          details: `${targetSub?.name ?? 'Disciplina'} · ${targetTop?.title ?? 'Tópico'}`,
          subjectId: targetSub?.id,
          subjectName: targetSub?.name,
          metricLabel: statusLabelMap[status],
        }),
      };
    });
    if (status === 'concluido') {
      const firstCycle = normalizeSrsCycles(workspace.planningConfig.srsCycles)[0] ?? 7;
      showToast(`Tópico concluído! Revisão espaçada D+${firstCycle} agendada automaticamente.`);
    }
  };

  const handleTogglePillar = (
    subjectId: string,
    topicId: string,
    pillar: keyof TopicPillars
  ) => {
    const pillarNames: Record<keyof TopicPillars, string> = {
      doutrina: 'Doutrina',
      leiSeca: 'Lei Seca',
      jurisprudencia: 'Jurisprudência',
    };
    setWorkspace((prev) => {
      const targetSub = prev.subjects.find((s) => s.id === subjectId);
      const targetTop = targetSub?.topics.find((t) => t.id === topicId);
      const nextValue = targetTop ? !targetTop.pillars[pillar] : true;
      return {
        ...prev,
        subjects: prev.subjects.map((sub) =>
          sub.id !== subjectId
            ? sub
            : {
                ...sub,
                topics: sub.topics.map((t) =>
                  t.id !== topicId
                    ? t
                    : { ...t, pillars: { ...t.pillars, [pillar]: !t.pillars[pillar] } }
                ),
              }
        ),
        activityLogs: prependActivityLog(prev.activityLogs, {
          category: 'edital',
          action: 'Pilar jurídico atualizado',
          details: `${targetSub?.name ?? 'Disciplina'} · ${targetTop?.title ?? 'Tópico'}`,
          subjectId: targetSub?.id,
          subjectName: targetSub?.name,
          metricLabel: `${pillarNames[pillar]}: ${nextValue ? 'Marcado' : 'Desmarcado'}`,
        }),
      };
    });
  };

  const handleLogQuestions = (
    subjectId: string,
    topicId: string,
    total: number,
    correct: number,
    date = getTodayISO()
  ) => {
    const isToday = date === getTodayISO();
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    setWorkspace((prev) => {
      const targetSub = prev.subjects.find((s) => s.id === subjectId);
      const targetTop = targetSub?.topics.find((t) => t.id === topicId);
      if (!targetSub || !targetTop) return prev;
      return {
        ...prev,
        todayQuestionsDone: prev.todayQuestionsDone + (isToday ? total : 0),
        subjects: prev.subjects.map((sub) =>
          sub.id !== subjectId
            ? sub
            : {
                ...sub,
                topics: sub.topics.map((t) =>
                  t.id !== topicId
                    ? t
                    : {
                        ...t,
                        questionsTotal: t.questionsTotal + total,
                        questionsCorrect: t.questionsCorrect + correct,
                      }
                ),
              }
        ),
        activityLogs: prependActivityLog(prev.activityLogs, {
          category: 'questoes',
          action: 'Bateria de questões registrada',
          details: `${targetSub?.name ?? 'Disciplina'} · ${targetTop?.title ?? 'Tópico'}`,
          subjectId: targetSub?.id,
          subjectName: targetSub?.name,
          topicId,
          dateISO: date,
          metricLabel: `${correct}/${total} acertos (${pct}%)`,
        }),
      };
    });
    showToast(`+${total} questões registradas (${correct} acertos). Termômetro atualizado.`);
  };

  const handleUpdateErrorNotebook = (
    subjectId: string,
    topicId: string,
    notebook: ErrorNotebook
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      subjects: prev.subjects.map((sub) =>
        sub.id !== subjectId
          ? sub
          : {
              ...sub,
              topics: sub.topics.map((t) =>
                t.id !== topicId ? t : { ...t, errorNotebook: notebook }
              ),
            }
      ),
    }));
  };

  const handleAddTopic = (subjectId: string, title: string) => {
    const newTopic = createTopicFromScratch(title);
    setWorkspace((prev) => {
      const targetSub = prev.subjects.find((s) => s.id === subjectId);
      return {
        ...prev,
        subjects: prev.subjects.map((sub) =>
          sub.id !== subjectId ? sub : { ...sub, topics: [...sub.topics, newTopic] }
        ),
        activityLogs: prependActivityLog(prev.activityLogs, {
          category: 'edital',
          action: 'Novo tópico adicionado',
          details: `${targetSub?.name ?? 'Disciplina'} · ${title}`,
          subjectId: targetSub?.id,
          subjectName: targetSub?.name,
        }),
      };
    });
  };

  const handleCompleteSRSReview = (
    subjectId: string,
    topicId: string,
    questionsTotal: number,
    questionsCorrect: number
  ) => {
    let outcomeMsg = 'Revisão registrada!';
    setWorkspace((prev) => {
      const targetSub = prev.subjects.find((s) => s.id === subjectId);
      const targetTop = targetSub?.topics.find((t) => t.id === topicId);
      let metricSummary = `${questionsCorrect}/${questionsTotal} questões`;

      const nextSubjects = prev.subjects.map((sub) => {
        if (sub.id !== subjectId) return sub;
        return {
          ...sub,
          topics: sub.topics.map((t) => {
            if (t.id !== topicId) return t;
            const updated = applyAdaptiveSRSReview(
              t,
              questionsTotal,
              questionsCorrect,
              prev.planningConfig.srsCycles
            );
            const last = updated.srs.history[0];
            if (last?.outcome === 'encurtado_alerta') {
              outcomeMsg = `Acerto de ${last.accuracyPct}% (<65%). Ciclo encurtado para D+3 com Alerta Vermelho.`;
              metricSummary = `${last.accuracyPct}% · Alerta D+3`;
            } else if (last?.outcome === 'avancou') {
              outcomeMsg = `Excelente (${last.accuracyPct}%)! Avançou para D+${last.intervalAppliedDays}.`;
              metricSummary = `${last.accuracyPct}% · Próxima D+${last.intervalAppliedDays}`;
            } else if (last) {
              outcomeMsg = `Revisão concluída (${last.accuracyPct}%). Próxima em D+${last.intervalAppliedDays}.`;
              metricSummary = `${last.accuracyPct}% · Próxima D+${last.intervalAppliedDays}`;
            }
            return updated;
          }),
        };
      });

      return {
        ...prev,
        todayQuestionsDone: prev.todayQuestionsDone + questionsTotal,
        subjects: nextSubjects,
        activityLogs: prependActivityLog(prev.activityLogs, {
          category: 'srs',
          action: 'Revisão Espaçada (SRS) concluída',
          details: `${targetSub?.name ?? 'Disciplina'} · ${targetTop?.title ?? 'Tópico'}`,
          subjectId: targetSub?.id,
          subjectName: targetSub?.name,
          metricLabel: metricSummary,
        }),
      };
    });
    showToast(outcomeMsg);
  };

  const handleToggleCalendarEvent = (eventId: string) => {
    setWorkspace((prev) => {
      const ev = prev.calendarEvents.find((e) => e.id === eventId);
      const nextCompleted = ev ? !ev.completed : true;
      const sub = ev?.subjectId
        ? prev.subjects.find((s) => s.id === ev.subjectId)
        : undefined;
      return {
        ...prev,
        calendarEvents: prev.calendarEvents.map((item) =>
          item.id === eventId ? { ...item, completed: !item.completed } : item
        ),
        activityLogs: ev
          ? prependActivityLog(prev.activityLogs, {
              category: 'calendario',
              action: nextCompleted
                ? 'Tarefa do calendário concluída'
                : 'Tarefa do calendário reaberta',
              details: `${ev.title} (${ev.date})`,
              subjectId: sub?.id,
              subjectName: sub?.name,
              metricLabel: `${ev.durationMinutes} min`,
            })
          : prev.activityLogs,
      };
    });
  };

  const handleRescheduleEvent = (eventId: string, newDate: string) => {
    setWorkspace((prev) => {
      const ev = prev.calendarEvents.find((e) => e.id === eventId);
      const sub = ev?.subjectId
        ? prev.subjects.find((s) => s.id === ev.subjectId)
        : undefined;
      return {
        ...prev,
        calendarEvents: prev.calendarEvents.map((item) =>
          item.id === eventId ? { ...item, date: newDate } : item
        ),
        activityLogs: ev
          ? prependActivityLog(prev.activityLogs, {
              category: 'calendario',
              action: 'Tarefa reagendada no calendário',
              details: ev.title,
              subjectId: sub?.id,
              subjectName: sub?.name,
              metricLabel: `${ev.date} → ${newDate}`,
            })
          : prev.activityLogs,
      };
    });
    showToast('Tarefa reagendada no calendário.');
  };

  const handleAddManualEvent = (event: Omit<CalendarEvent, 'id'>) => {
    const newEv: CalendarEvent = {
      ...event,
      id: `ev_man_${Date.now()}`,
    };
    setWorkspace((prev) => {
      const sub = event.subjectId
        ? prev.subjects.find((s) => s.id === event.subjectId)
        : undefined;
      return {
        ...prev,
        calendarEvents: [...prev.calendarEvents, newEv],
        activityLogs: prependActivityLog(prev.activityLogs, {
          category: 'calendario',
          action: 'Evento adicionado ao calendário',
          details: `${event.title} (${event.date})`,
          subjectId: sub?.id,
          subjectName: sub?.name,
          metricLabel: `${event.durationMinutes} min`,
        }),
      };
    });
    showToast('Evento adicionado ao calendário.');
  };

  const handleDeleteEvent = (eventId: string) => {
    setWorkspace((prev) => {
      const ev = prev.calendarEvents.find((e) => e.id === eventId);
      const sub = ev?.subjectId
        ? prev.subjects.find((s) => s.id === ev.subjectId)
        : undefined;
      return {
        ...prev,
        calendarEvents: prev.calendarEvents.filter((e) => e.id !== eventId),
        activityLogs: ev
          ? prependActivityLog(prev.activityLogs, {
              category: 'calendario',
              action: 'Evento removido do calendário',
              details: `${ev.title} (${ev.date})`,
              subjectId: sub?.id,
              subjectName: sub?.name,
            })
          : prev.activityLogs,
      };
    });
  };

  const handleUpdateCalendarEvent = (eventId: string, patch: Partial<CalendarEvent>) => {
    setWorkspace((prev) => {
      const ev = prev.calendarEvents.find((e) => e.id === eventId);
      const subId = patch.subjectId ?? ev?.subjectId;
      const sub = subId ? prev.subjects.find((s) => s.id === subId) : undefined;
      return {
        ...prev,
        calendarEvents: prev.calendarEvents.map((item) =>
          item.id === eventId ? { ...item, ...patch } : item
        ),
        activityLogs: ev
          ? prependActivityLog(prev.activityLogs, {
              category: 'calendario',
              action: 'Evento do calendário editado',
              details: `${patch.title ?? ev.title} (${patch.date ?? ev.date})`,
              subjectId: sub?.id,
              subjectName: sub?.name,
              metricLabel: `${patch.durationMinutes ?? ev.durationMinutes} min`,
            })
          : prev.activityLogs,
      };
    });
    showToast('Evento atualizado.');
  };

  const handleAddSimulado = (sim: Omit<SimuladoRecord, 'id'>) => {
    const pct =
      sim.totalQuestions > 0
        ? Math.round((sim.correctQuestions / sim.totalQuestions) * 100)
        : sim.netScore;
    setWorkspace((prev) => ({
      ...prev,
      simulados: [...prev.simulados, { ...sim, id: `sim_${Date.now()}` }],
      activityLogs: prependActivityLog(prev.activityLogs, {
        category: 'simulado',
        action: 'Simulado completo registrado',
        details: `${sim.title} · Banca ${sim.banca}`,
        metricLabel: `${sim.correctQuestions}/${sim.totalQuestions} acertos (${pct}%)`,
      }),
    }));
    showToast('Simulado registrado no Raio-X analítico.');
  };

  const handleUpdateSimulado = (id: string, patch: Partial<SimuladoRecord>) => {
    setWorkspace((prev) => {
      const curr = prev.simulados.find((s) => s.id === id);
      return {
        ...prev,
        simulados: prev.simulados.map((s) => (s.id === id ? { ...s, ...patch } : s)),
        activityLogs: curr
          ? prependActivityLog(prev.activityLogs, {
              category: 'simulado',
              action: 'Simulado editado',
              details: `${patch.title ?? curr.title} · Banca ${patch.banca ?? curr.banca}`,
              metricLabel: `${patch.correctQuestions ?? curr.correctQuestions}/${
                patch.totalQuestions ?? curr.totalQuestions
              } acertos`,
            })
          : prev.activityLogs,
      };
    });
    showToast('Simulado atualizado.');
  };

  const handleDeleteSimulado = (id: string) => {
    setWorkspace((prev) => {
      const curr = prev.simulados.find((s) => s.id === id);
      return {
        ...prev,
        simulados: prev.simulados.filter((s) => s.id !== id),
        activityLogs: curr
          ? prependActivityLog(prev.activityLogs, {
              category: 'simulado',
              action: 'Simulado removido',
              details: `${curr.title} · Banca ${curr.banca}`,
            })
          : prev.activityLogs,
      };
    });
    showToast('Simulado removido.');
  };

  const handleUpdatePlanningConfig = (patch: Partial<PlanningConfig>) => {
    setWorkspace((prev) => {
      const nextConfig = { ...prev.planningConfig, ...patch };
      const updatedEvents =
        patch.examDate || patch.examTitle
          ? prev.calendarEvents.map((ev) =>
              ev.type === 'prova'
                ? {
                    ...ev,
                    date: nextConfig.examDate,
                    title: `Dia da Prova — ${nextConfig.examTitle}`,
                  }
                : ev
            )
          : prev.calendarEvents;
      return {
        ...prev,
        planningConfig: nextConfig,
        calendarEvents: updatedEvents,
        activityLogs: prependActivityLog(prev.activityLogs, {
          category: 'sistema',
          action: 'Parâmetros do edital atualizados',
          details: `Plano "${nextConfig.examTitle}" · Data da prova: ${nextConfig.examDate}`,
          metricLabel: `Meta ${nextConfig.dailyQuestionGoal} questões/dia`,
        }),
      };
    });
    showToast('Parâmetros da prova e metas atualizados.');
  };

  const handleUpdateKpiTotals = (params: {
    targetMinutes?: number;
    targetQuestionsTotal?: number;
    targetQuestionsCorrect?: number;
    todayQuestionsDone?: number;
    resetAdjustments?: boolean;
  }) => {
    setWorkspace((prev) => {
      const allTopics = prev.subjects.flatMap((s) => s.topics);
      const baseMins = allTopics.reduce((sum, t) => sum + t.studyMinutes, 0);
      const qStats = computeWorkspaceQuestionStats(prev);
      const baseTopicQTotal = allTopics.reduce((sum, t) => sum + t.questionsTotal, 0);
      const baseTopicQCorr = allTopics.reduce((sum, t) => sum + t.questionsCorrect, 0);
      const importedQTotal = qStats.imported.total;
      const importedQCorr = qStats.imported.correct;

      if (params.resetAdjustments) {
        return {
          ...prev,
          kpiAdjustments: { minutesOffset: 0, questionsTotalOffset: 0, questionsCorrectOffset: 0 },
          activityLogs: prependActivityLog(prev.activityLogs, {
            category: 'sistema',
            action: 'Ajustes manuais de métricas zerados',
            details: 'Totais de horas líquidas e questões sincronizados com histórico e tópicos',
          }),
        };
      }

      const currAdj = prev.kpiAdjustments ?? {
        minutesOffset: 0,
        questionsTotalOffset: 0,
        questionsCorrectOffset: 0,
      };

      return {
        ...prev,
        todayQuestionsDone:
          typeof params.todayQuestionsDone === 'number'
            ? params.todayQuestionsDone
            : prev.todayQuestionsDone,
        kpiAdjustments: {
          minutesOffset:
            typeof params.targetMinutes === 'number'
              ? params.targetMinutes - baseMins
              : currAdj.minutesOffset,
          questionsTotalOffset:
            typeof params.targetQuestionsTotal === 'number'
              ? params.targetQuestionsTotal - (baseTopicQTotal + importedQTotal)
              : currAdj.questionsTotalOffset,
          questionsCorrectOffset:
            typeof params.targetQuestionsCorrect === 'number'
              ? params.targetQuestionsCorrect - (baseTopicQCorr + importedQCorr)
              : currAdj.questionsCorrectOffset,
        },
        activityLogs: prependActivityLog(prev.activityLogs, {
          category: 'sistema',
          action: 'Métricas do painel editadas manualmente',
          details: 'Atualização direta dos totais do edital e metas do dia',
          metricLabel:
            typeof params.todayQuestionsDone === 'number'
              ? `Hoje: ${params.todayQuestionsDone} questões`
              : undefined,
        }),
      };
    });
    showToast('Métricas atualizadas.');
  };

  const handleUpdateSubject = (
    subjectId: string,
    patch: Partial<Pick<Subject, 'name' | 'weight' | 'difficulty' | 'color'>>
  ) => {
    setWorkspace((prev) => {
      const curr = prev.subjects.find((s) => s.id === subjectId);
      const nextName = patch.name ?? curr?.name ?? 'Disciplina';
      return {
        ...prev,
        subjects: prev.subjects.map((sub) => (sub.id === subjectId ? { ...sub, ...patch } : sub)),
        activityLogs: prependActivityLog(prev.activityLogs, {
          category: 'edital',
          action: 'Disciplina atualizada',
          details: `Alteração de dados em ${nextName}`,
          subjectId,
          subjectName: nextName,
          metricLabel: patch.weight ? `Peso ${patch.weight}` : undefined,
        }),
      };
    });
    showToast('Disciplina atualizada.');
  };

  const handleAddSubject = (
    name: string,
    weight: number,
    difficulty: DifficultyLevel,
    color: PastelTheme
  ) => {
    const newId = `sub_${Date.now()}`;
    const newSub: Subject = {
      id: newId,
      name,
      weight,
      difficulty,
      color,
      topics: [createTopicFromScratch('1. Introdução e Fundamentos')],
    };
    setWorkspace((prev) => ({
      ...prev,
      subjects: [...prev.subjects, newSub],
      activityLogs: prependActivityLog(prev.activityLogs, {
        category: 'edital',
        action: 'Nova disciplina adicionada ao edital',
        details: name,
        subjectId: newId,
        subjectName: name,
        metricLabel: `Peso ${weight} · Dificuldade ${difficulty}`,
      }),
    }));
    setSelectedSubjectId(newId);
    showToast(`Disciplina "${name}" adicionada.`);
  };

  const handleDeleteSubject = (subjectId: string) => {
    setWorkspace((prev) => {
      const curr = prev.subjects.find((s) => s.id === subjectId);
      const remaining = prev.subjects.filter((s) => s.id !== subjectId);
      if (selectedSubjectId === subjectId && remaining[0]) {
        setSelectedSubjectId(remaining[0].id);
      }
      return {
        ...prev,
        subjects: remaining,
        calendarEvents: prev.calendarEvents.filter((ev) => ev.subjectId !== subjectId),
        activityLogs: prependActivityLog(prev.activityLogs, {
          category: 'edital',
          action: 'Disciplina removida do edital',
          details: curr?.name ?? 'Disciplina',
        }),
      };
    });
    showToast('Disciplina removida.');
  };

  const handleUpdateTopicDetails = (
    subjectId: string,
    topicId: string,
    patch: {
      title?: string;
      dataInicio?: string | null;
      dataConclusao?: string | null;
      studyMinutes?: number;
      questionsTotal?: number;
      questionsCorrect?: number;
      nextReviewDate?: string | null;
      redAlert?: boolean;
    }
  ) => {
    setWorkspace((prev) => {
      const sub = prev.subjects.find((s) => s.id === subjectId);
      const top = sub?.topics.find((t) => t.id === topicId);
      return {
        ...prev,
        subjects: prev.subjects.map((s) => {
          if (s.id !== subjectId) return s;
          return {
            ...s,
            topics: s.topics.map((t) => {
              if (t.id !== topicId) return t;
              return {
                ...t,
                title: patch.title !== undefined ? patch.title : t.title,
                dataInicio: patch.dataInicio !== undefined ? patch.dataInicio : t.dataInicio,
                dataConclusao:
                  patch.dataConclusao !== undefined ? patch.dataConclusao : t.dataConclusao,
                studyMinutes:
                  patch.studyMinutes !== undefined ? patch.studyMinutes : t.studyMinutes,
                questionsTotal:
                  patch.questionsTotal !== undefined ? patch.questionsTotal : t.questionsTotal,
                questionsCorrect:
                  patch.questionsCorrect !== undefined
                    ? patch.questionsCorrect
                    : t.questionsCorrect,
                srs: {
                  ...t.srs,
                  nextReviewDate:
                    patch.nextReviewDate !== undefined
                      ? patch.nextReviewDate
                      : t.srs.nextReviewDate,
                  redAlert: patch.redAlert !== undefined ? patch.redAlert : t.srs.redAlert,
                },
              };
            }),
          };
        }),
        activityLogs: prependActivityLog(prev.activityLogs, {
          category: 'edital',
          action: 'Detalhes do tópico editados',
          details: `${sub?.name ?? 'Disciplina'} · ${patch.title ?? top?.title ?? 'Tópico'}`,
          subjectId: sub?.id,
          subjectName: sub?.name,
        }),
      };
    });
    showToast('Dados do tópico atualizados.');
  };

  const handleDeleteTopic = (subjectId: string, topicId: string) => {
    setWorkspace((prev) => {
      const sub = prev.subjects.find((s) => s.id === subjectId);
      const top = sub?.topics.find((t) => t.id === topicId);
      return {
        ...prev,
        subjects: prev.subjects.map((s) =>
          s.id !== subjectId
            ? s
            : { ...s, topics: s.topics.filter((t) => t.id !== topicId) }
        ),
        calendarEvents: prev.calendarEvents.filter((ev) => ev.topicId !== topicId),
        activityLogs: prependActivityLog(prev.activityLogs, {
          category: 'edital',
          action: 'Tópico excluído',
          details: `${sub?.name ?? 'Disciplina'} · ${top?.title ?? 'Tópico'}`,
          subjectId: sub?.id,
          subjectName: sub?.name,
        }),
      };
    });
    showToast('Tópico excluído.');
  };

  const handleUpdatePomodoroSession = async (
    id: string,
    patch: { focusMinutes?: number; notes?: string }
  ) => {
    const targetSession = pomodoroSessions.find((s) => s.id === id);
    if (!targetSession) return;
    const updatedSession = { ...targetSession, ...patch };
    setPomodoroSessions((prev) => prev.map((s) => (s.id === id ? updatedSession : s)));
    setWorkspace((prev) => ({
      ...prev,
      subjects: adjustPomodoroTopicMinutes(prev.subjects, targetSession, updatedSession.focusMinutes - targetSession.focusMinutes),
      studySessions: (prev.studySessions ?? []).map((record) =>
        record.pomodoroSessionId === id
          ? {
              ...record,
              durationSeconds: patch.focusMinutes === undefined ? record.durationSeconds : patch.focusMinutes * 60,
              complementaryNotes: updatedSession.notes,
            }
          : record
      ),
      activityLogs: prependActivityLog(prev.activityLogs, {
        category: 'pomodoro',
        action: 'Sessão Pomodoro editada',
        details: `${targetSession?.subjectName ?? 'Sessão'}${
          targetSession?.topicTitle ? ` · ${targetSession.topicTitle}` : ''
        }`,
        subjectId: targetSession?.subjectId,
        subjectName: targetSession?.subjectName,
        metricLabel:
          patch.focusMinutes !== undefined ? `${patch.focusMinutes} min` : undefined,
        note: patch.notes,
      }),
    }));
    if (!isSupabaseConfigured && serverAvailableRef.current) {
      try {
        await apiFetch(`/api/pomodoro-sessions/${encodeURIComponent(id)}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(patch),
        });
      } catch {
        // ignore
      }
    }
    showToast('Sessão Pomodoro atualizada.');
  };

  const handleDeletePomodoroSession = async (id: string) => {
    const targetSession = pomodoroSessions.find((s) => s.id === id);
    if (!targetSession) return;
    setPomodoroSessions((prev) => prev.filter((s) => s.id !== id));
    setWorkspace((prev) => ({
      ...prev,
      subjects: adjustPomodoroTopicMinutes(prev.subjects, targetSession, -targetSession.focusMinutes),
      studySessions: (prev.studySessions ?? []).filter((record) => record.pomodoroSessionId !== id),
      activityLogs: prependActivityLog(prev.activityLogs, {
        category: 'pomodoro',
        action: 'Sessão Pomodoro removida',
        details: `${targetSession?.subjectName ?? 'Sessão'}${
          targetSession?.topicTitle ? ` · ${targetSession.topicTitle}` : ''
        }`,
        subjectId: targetSession?.subjectId,
        subjectName: targetSession?.subjectName,
      }),
    }));
    if (!isSupabaseConfigured && serverAvailableRef.current) {
      try {
        await apiFetch(`/api/pomodoro-sessions/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        });
      } catch {
        // ignore
      }
    }
    showToast('Sessão Pomodoro removida.');
  };

  const handleExportBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'Läurea',
      workspace,
      pomodoroSessions,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `laurea-backup-${getTodayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setWorkspace((prev) => ({
      ...prev,
      activityLogs: prependActivityLog(prev.activityLogs, {
        category: 'sistema',
        action: 'Backup JSON exportado',
        details: `Arquivo laurea-backup-${getTodayISO()}.json gerado`,
      }),
    }));
    showToast('Backup JSON exportado com sucesso.');
  };

  const handleImportBackup = (jsonStr: string) => {
    try {
      const parsed = JSON.parse(jsonStr) as {
        workspace?: WorkspaceState;
        pomodoroSessions?: PomodoroSession[];
      };
      if (!parsed.workspace || !Array.isArray(parsed.workspace.subjects)) {
        showToast('Arquivo de backup inválido.');
        return;
      }
      const migrated = migrateWorkspaceLabels(parsed.workspace);
      const nextWs: WorkspaceState = {
        ...migrated,
        lastModifiedAt: new Date().toISOString(),
        activityLogs: prependActivityLog(migrated.activityLogs, {
          category: 'sistema',
          action: 'Backup JSON restaurado',
          details: `Caderno restaurado com ${migrated.subjects.length} disciplinas`,
        }),
      };
      const nextPoms = Array.isArray(parsed.pomodoroSessions)
        ? parsed.pomodoroSessions
        : pomodoroSessions;
      setWorkspace(nextWs);
      setPomodoroSessions(nextPoms);
      showToast('Backup restaurado com sucesso!');
    } catch {
      showToast('Não foi possível ler o arquivo JSON.');
    }
  };

  const handleResetSeed = async () => {
    const fresh = createInitialSeedData();
    const nextWs: WorkspaceState = {
      ...fresh.workspace,
      lastModifiedAt: new Date().toISOString(),
      activityLogs: prependActivityLog(fresh.workspace.activityLogs, {
        category: 'sistema',
        action: 'Dados iniciais restaurados',
        details: 'Edital padrão e registros de exemplo recarregados',
      }),
    };
    setWorkspace(nextWs);
    setPomodoroSessions(fresh.pomodoroSessions);
    setSelectedSubjectId(fresh.workspace.subjects[0]?.id ?? '');
    setActiveTab('dashboard');
    setEditalSubTab('disciplinas');
    try {
      localStorage.removeItem(LS_POMODORO_LIVE_KEY);
    } catch {
      // ignore
    }
    showToast('Dados iniciais do edital exemplo restaurados.');
  };

  const handleDeleteFlashcardDeck = (subjectId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      hiddenFlashcardDeckIds: [...new Set([...(prev.hiddenFlashcardDeckIds ?? []), subjectId])],
      flashcards: (prev.flashcards ?? []).filter((card) => card.subjectId !== subjectId),
    }));
    handleUpdateFlashcardsSession({
      selectedDeckId: 'all',
      formSubjectId: undefined,
      activeBatteryIds: null,
      activeBatteryLabel: null,
    });
    showToast('Baralho removido.');
  };

  const handleAddFlashcard = (
    card: Omit<Flashcard, 'id' | 'nextReviewAt' | 'reviewsCount' | 'createdAt'>
  ) => {
    const now = new Date().toISOString();
    const newCard: Flashcard = {
      ...card,
      id: `fc_${Date.now()}`,
      nextReviewAt: now,
      reviewsCount: 0,
      createdAt: now,
    };
    setWorkspace((prev) => {
      const sub = prev.subjects.find((s) => s.id === card.subjectId);
      return {
        ...prev,
        flashcards: [newCard, ...(prev.flashcards ?? [])],
        activityLogs: prependActivityLog(prev.activityLogs, {
          category: 'flashcards',
          action: 'Novo flashcard criado',
          details: `${
            card.type === 'cloze' ? 'Omissão de Palavras' : 'Frente e Verso'
          } · ${card.front.slice(0, 75)}${card.front.length > 75 ? '...' : ''}`,
          subjectId: sub?.id,
          subjectName: sub?.name,
        }),
      };
    });
    showToast('Flashcard salvo automaticamente no baralho.');
  };

  const handleAddFlashcardsBatch = (
    cards: Array<Omit<Flashcard, 'id' | 'nextReviewAt' | 'reviewsCount' | 'createdAt'>>,
    sourceLabel?: string
  ): Flashcard[] => {
    if (cards.length === 0) return [];
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const created: Flashcard[] = cards.map((card, idx) => ({
      ...card,
      id: `fc_ai_${nowMs}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      nextReviewAt: new Date(nowMs + idx).toISOString(),
      reviewsCount: 0,
      createdAt: nowIso,
    }));

    setWorkspace((prev) => {
      const primarySubId = created[0]?.subjectId;
      const sub = prev.subjects.find((s) => s.id === primarySubId);
      return {
        ...prev,
        flashcards: [...created, ...(prev.flashcards ?? [])],
        activityLogs: prependActivityLog(prev.activityLogs, {
          category: 'flashcards',
          action: 'Bateria de flashcards gerada por IA',
          details: sourceLabel
            ? `${created.length} cartão(ões) carregado(s) para uso · ${sourceLabel}`
            : `${created.length} cartão(ões) carregado(s) no baralho`,
          subjectId: sub?.id,
          subjectName: sub?.name,
          metricLabel: `${created.length} cartões`,
        }),
      };
    });
    showToast(`${created.length} flashcard(s) carregado(s) na bateria para uso imediato!`);
    return created;
  };

  const handleUpdateFlashcard = (id: string, patch: Partial<Flashcard>) => {
    setWorkspace((prev) => {
      const card = (prev.flashcards ?? []).find((c) => c.id === id);
      const subId = patch.subjectId ?? card?.subjectId;
      const sub = subId ? prev.subjects.find((s) => s.id === subId) : undefined;
      return {
        ...prev,
        flashcards: (prev.flashcards ?? []).map((c) => (c.id === id ? { ...c, ...patch } : c)),
        activityLogs: prependActivityLog(prev.activityLogs, {
          category: 'flashcards',
          action: 'Flashcard editado',
          details: (patch.front ?? card?.front ?? 'Cartão').slice(0, 80),
          subjectId: sub?.id,
          subjectName: sub?.name,
        }),
      };
    });
    showToast('Flashcard atualizado.');
  };

  const handleDeleteFlashcard = (id: string) => {
    setWorkspace((prev) => {
      const card = (prev.flashcards ?? []).find((c) => c.id === id);
      const sub = card ? prev.subjects.find((s) => s.id === card.subjectId) : undefined;
      return {
        ...prev,
        flashcards: (prev.flashcards ?? []).filter((c) => c.id !== id),
        activityLogs: prependActivityLog(prev.activityLogs, {
          category: 'flashcards',
          action: 'Flashcard removido',
          details: (card?.front ?? 'Cartão').slice(0, 80),
          subjectId: sub?.id,
          subjectName: sub?.name,
        }),
      };
    });
    showToast('Flashcard removido do baralho.');
  };

  const handleRateFlashcard = (id: string, rating: FlashcardRating, elapsedSeconds = 0) => {
    const nowMs = Date.now();
    const durationSeconds = Math.max(0, Math.round(elapsedSeconds));
    const correct = rating === 'errei' ? 0 : 1;
    const dateISO = getTodayISO();
    const durationLabel = `${Math.floor(durationSeconds / 60)}min ${durationSeconds % 60}s`;
    let nextMs = nowMs;
    let label = '';
    let ratingLabel = '';

    if (rating === 'errei') {
      // Keeps card due immediately in today's session (< 1 min) and rotates to back of due queue
      nextMs = nowMs + 1000;
      label = 'Errei (< 1 min) — cartão reenfileirado para revisão imediata.';
      ratingLabel = 'Errei (< 1 min)';
    } else if (rating === 'dificil') {
      nextMs = nowMs + 12 * 3600 * 1000;
      label = 'Difícil — revisão agendada para daqui a 12h.';
      ratingLabel = 'Difícil (12h)';
    } else if (rating === 'bom') {
      nextMs = nowMs + 24 * 3600 * 1000;
      label = 'Bom — revisão agendada para daqui a 1 dia.';
      ratingLabel = 'Bom (1 dia)';
    } else {
      nextMs = nowMs + 4 * 24 * 3600 * 1000;
      label = 'Fácil — revisão agendada para daqui a 4 dias.';
      ratingLabel = 'Fácil (4 dias)';
    }

    setWorkspace((prev) => {
      const card = (prev.flashcards ?? []).find((c) => c.id === id);
      if (!card) return prev;
      const sub = prev.subjects.find((s) => s.id === card.subjectId);
      const topic = sub?.topics.find((t) => t.id === card.topicId);
      return {
        ...prev,
        todayQuestionsDone: prev.todayQuestionsDone + 1,
        subjects: prev.subjects.map((subject) => {
          if (subject.id !== card.subjectId) return subject;
          if (!topic) {
            return {
              ...subject,
              unassignedFlashcardQuestions: {
                total: (subject.unassignedFlashcardQuestions?.total ?? 0) + 1,
                correct: (subject.unassignedFlashcardQuestions?.correct ?? 0) + correct,
              },
            };
          }
          return {
            ...subject,
            topics: subject.topics.map((entry) => entry.id === topic.id ? {
              ...entry,
              questionsTotal: entry.questionsTotal + 1,
              questionsCorrect: entry.questionsCorrect + correct,
            } : entry),
          };
        }),
        flashcards: (prev.flashcards ?? []).map((c) =>
          c.id === id
            ? {
                ...c,
                lastRating: rating,
                reviewsCount: c.reviewsCount + 1,
                nextReviewAt: new Date(nextMs).toISOString(),
              }
            : c
        ),
        activityLogs: prependActivityLog(prev.activityLogs, {
          category: 'questoes',
          action: 'Revisão de flashcard',
          details: [sub?.name, topic?.title, card.front.slice(0, 75)].filter(Boolean).join(' · '),
          subjectId: card.subjectId,
          subjectName: sub?.name,
          topicId: topic?.id,
          dateISO,
          timestamp: new Date(nowMs).toISOString(),
          modality: 'revisao',
          durationSeconds,
          metricLabel: `${correct}/1 acerto · ${ratingLabel} · ${durationLabel}`,
        }),
      };
    });
    showToast(label);
  };

  const handleResetDeckReviewsToday = (subjectId: string | 'all', cardIds?: string[]) => {
    const now = new Date().toISOString();
    const idSet = cardIds && cardIds.length > 0 ? new Set(cardIds) : null;
    setWorkspace((prev) => {
      const sub =
        subjectId === 'all' ? undefined : prev.subjects.find((s) => s.id === subjectId);
      return {
        ...prev,
        flashcards: (prev.flashcards ?? []).map((c) => {
          const matchesTarget = idSet
            ? idSet.has(c.id)
            : subjectId === 'all' || c.subjectId === subjectId;
          return matchesTarget ? { ...c, nextReviewAt: now } : c;
        }),
        activityLogs: prependActivityLog(prev.activityLogs, {
          category: 'flashcards',
          action: idSet
            ? 'Bateria de flashcards liberada para revisão'
            : 'Baralho liberado para revisão imediata',
          details: idSet
            ? `${idSet.size} cartão(ões) da bateria`
            : subjectId === 'all'
            ? 'Todos os baralhos'
            : sub?.name ?? 'Baralho',
          subjectId: sub?.id,
          subjectName: sub?.name,
        }),
      };
    });
    showToast(
      idSet
        ? 'Bateria liberada para nova rodada de revisão.'
        : 'Cartões do baralho liberados para revisão imediata.'
    );
  };

  const handleAddManualActivity = (entry: Omit<ActivityLogEntry, 'id'>) => {
    setWorkspace((prev) => ({
      ...prev,
      activityLogs: prependActivityLog(prev.activityLogs, entry),
    }));
    showToast('Lançamento registrado no histórico.');
  };

  const handleUpdateActivity = (
    id: string,
    patch: Partial<Omit<ActivityLogEntry, 'id'>>
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      activityLogs: (prev.activityLogs ?? []).map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    }));
    showToast('Lançamento atualizado.');
  };

  const handleDeleteActivity = (id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      activityLogs: (prev.activityLogs ?? []).filter((item) => item.id !== id),
    }));
    showToast('Registro removido do histórico.');
  };

  const handleClearActivityLogs = () => {
    setWorkspace((prev) => ({
      ...prev,
      activityLogs: [],
    }));
    showToast('Histórico de eventos limpo.');
  };

  const handleUpdateStudySession = (id: string, patch: Partial<StudySessionRecord>) => {
    setWorkspace((prev) => ({
      ...prev,
      studySessions: (prev.studySessions ?? []).map((s) =>
        s.id === id ? { ...s, ...patch } : s
      ),
      activityLogs: prependActivityLog(prev.activityLogs, {
        category: 'sistema',
        action: 'Sessão de estudo editada',
        details: `Registro ${id} atualizado manualmente`,
        metricLabel:
          typeof patch.durationSeconds === 'number'
            ? formatSecondsToHMS(patch.durationSeconds)
            : undefined,
      }),
    }));
    showToast('Sessão de estudo atualizada.');
  };

  const handleDeleteStudySession = (id: string) => {
    setWorkspace((prev) => {
      const target = (prev.studySessions ?? []).find((s) => s.id === id);
      return {
        ...prev,
        studySessions: (prev.studySessions ?? []).filter((s) => s.id !== id),
        activityLogs: prependActivityLog(prev.activityLogs, {
          category: 'sistema',
          action: 'Sessão de estudo removida',
          details: target
            ? `${target.date} · ${target.originalContent || target.originalCategory}`
            : id,
        }),
      };
    });
    showToast('Sessão de estudo removida.');
  };

  const handleImportStudyHistory = async (payload: {
    content?: string;
    format?: 'json' | 'csv';
    fileName?: string;
    source?: 'bundled_csv';
  }): Promise<{ ok: boolean; message?: string }> => {
    if (!isSupabaseConfigured && serverAvailableRef.current) {
      try {
        const res = await apiFetch('/api/study-history/import', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            ok: boolean;
            workspace: WorkspaceState;
            report: StudyImportBatchReport;
          };
          applyRemoteSnapshot(data.workspace, pomodoroSessionsRef.current);
          const msg = `${data.report.importedCount} atividade(s) importada(s) (${formatSecondsToHMS(
            data.report.importedSeconds
          )}) · ${data.report.skippedDuplicatesCount} duplicada(s) ignorada(s).`;
          showToast(msg);
          return { ok: true, message: msg };
        }
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status >= 400 && res.status < 500 && errData.error) {
          showToast(errData.error);
          return { ok: false, message: errData.error };
        }
      } catch {
        // Fallback to local/static client-side import
      }
    }

    let rawContent = payload.content ?? '';
    let format = payload.format;
    let fileName = payload.fileName || 'historico_estudos';

    if (!rawContent && payload.source === 'bundled_csv') {
      try {
        const csvRes = await fetch('/assets/aistudio/historico_estudos_2652f7e5.csv');
        if (csvRes.ok) {
          rawContent = await csvRes.text();
          format = 'csv';
          fileName = 'historico_estudos_2652f7e5.csv';
        }
      } catch {
        // handled below
      }
    }

    if (!rawContent.trim()) {
      const msg = 'Não foi possível carregar o arquivo de histórico para importação.';
      showToast(msg);
      return { ok: false, message: msg };
    }

    const { rows, parseErrors } = parseStudyHistoryInput(rawContent, format);
    if (rows.length === 0) {
      const msg = parseErrors[0] || 'Nenhum registro válido encontrado.';
      showToast(msg);
      return { ok: false, message: msg };
    }

    let summaryMsg = '';
    setWorkspace((prev) => {
      const { workspace: nextWs, report } = importStudyHistoryIntoWorkspace(prev, rows, {
        sourceFileName: fileName,
      });
      summaryMsg = `${report.importedCount} atividade(s) importada(s) (${formatSecondsToHMS(
        report.importedSeconds
      )}) · ${report.skippedDuplicatesCount} duplicada(s) ignorada(s).`;
      return nextWs;
    });
    showToast(summaryMsg || 'Histórico importado.');
    return { ok: true, message: summaryMsg };
  };

  const handleRollbackImportBatch = async (batchId: string) => {
    if (!isSupabaseConfigured && serverAvailableRef.current) {
      try {
        const res = await apiFetch(`/api/study-history/rollback/${encodeURIComponent(batchId)}`, {
          method: 'POST',
        });
        if (res.ok) {
          const data = (await res.json()) as {
            ok: boolean;
            removedCount: number;
            workspace: WorkspaceState;
          };
          applyRemoteSnapshot(data.workspace, pomodoroSessionsRef.current);
          showToast(`Lote revertido com segurança (${data.removedCount} registro(s) removido(s)).`);
          return;
        }
      } catch {
        // Local fallback below
      }
    }

    let removed = 0;
    setWorkspace((prev) => {
      const res = rollbackStudyImportBatch(prev, batchId);
      removed = res.removedCount;
      return res.workspace;
    });
    showToast(`Lote revertido (${removed} registro(s) removido(s)).`);
  };

  const handleImportQuestionHistory = async (payload: {
    content?: string;
    format?: 'json' | 'csv';
    fileName?: string;
    source?: 'bundled_csv';
  }): Promise<{ ok: boolean; message?: string }> => {
    const userId = workspace.ownerUserId || DEFAULT_OWNER_USER_ID;
    if (!isSupabaseConfigured && serverAvailableRef.current) {
      try {
        const res = await apiFetch('/api/question-history/import', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': userId,
          },
          body: JSON.stringify({ ...payload, userId }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            ok: boolean;
            workspace: WorkspaceState;
            report: QuestionImportBatchReport;
          };
          applyRemoteSnapshot(data.workspace, pomodoroSessionsRef.current);
          const msg = `${data.report.importedCount} disciplina(s) importada(s) · ${formatIntPTBR(
            data.report.totalQuestionsImported
          )} questões (${formatPct2(data.report.weightedAccuracyPct)}) · ${
            data.report.skippedDuplicatesCount
          } duplicada(s) ignorada(s).`;
          showToast(msg);
          return { ok: true, message: msg };
        }
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status >= 400 && res.status < 500 && errData.error) {
          showToast(errData.error);
          return { ok: false, message: errData.error };
        }
      } catch {
        // Fallback to local/static client-side import
      }
    }

    let rawContent = payload.content ?? '';
    let format = payload.format;
    let fileName = payload.fileName || 'desempenho_questoes';

    if (!rawContent && payload.source === 'bundled_csv') {
      try {
        const csvRes = await fetch('/assets/aistudio/desempenho_questoes_138a7d1c.csv');
        if (csvRes.ok) {
          rawContent = await csvRes.text();
          format = 'csv';
          fileName = 'desempenho_questoes_138a7d1c.csv';
        }
      } catch {
        // handled below
      }
    }

    if (!rawContent.trim()) {
      const msg = 'Não foi possível carregar o arquivo de desempenho de questões.';
      showToast(msg);
      return { ok: false, message: msg };
    }

    const { rows, parseErrors } = parseQuestionPerformanceInput(rawContent, format);
    if (rows.length === 0) {
      const msg = parseErrors[0] || 'Nenhum registro válido encontrado.';
      showToast(msg);
      return { ok: false, message: msg };
    }

    let summaryMsg = '';
    setWorkspace((prev) => {
      const { workspace: nextWs, report } = importQuestionPerformanceIntoWorkspace(prev, rows, {
        sourceFileName: fileName,
        userId,
      });
      summaryMsg = `${report.importedCount} disciplina(s) importada(s) · ${formatIntPTBR(
        report.totalQuestionsImported
      )} questões (${formatPct2(report.weightedAccuracyPct)}) · ${
        report.skippedDuplicatesCount
      } duplicada(s) ignorada(s).`;
      return nextWs;
    });
    showToast(summaryMsg || 'Histórico de questões importado.');
    return { ok: true, message: summaryMsg };
  };

  const handleRollbackQuestionBatch = async (batchId: string) => {
    const userId = workspace.ownerUserId || DEFAULT_OWNER_USER_ID;
    if (!isSupabaseConfigured && serverAvailableRef.current) {
      try {
        const res = await apiFetch(`/api/question-history/rollback/${encodeURIComponent(batchId)}`, {
          method: 'POST',
          headers: {
            'x-user-id': userId,
          },
        });
        if (res.ok) {
          const data = (await res.json()) as {
            ok: boolean;
            removedCount: number;
            workspace: WorkspaceState;
          };
          applyRemoteSnapshot(data.workspace, pomodoroSessionsRef.current);
          showToast(
            `Lote de questões revertido com segurança (${data.removedCount} registro(s) removido(s)).`
          );
          return;
        }
      } catch {
        // Local fallback below
      }
    }

    let removed = 0;
    setWorkspace((prev) => {
      const res = rollbackQuestionImportBatch(prev, batchId);
      removed = res.removedCount;
      return res.workspace;
    });
    showToast(`Lote de questões revertido (${removed} registro(s) removido(s)).`);
  };

  const handleUpdateDesignSettings = (patch: Partial<DesignSettings>) => {
    setWorkspace((prev) => {
      const nextDesign = mergeWithDefaultDesignSettings({
        ...prev.designSettings,
        ...patch,
      });
      const shouldLog =
        patch.themePreset !== undefined ||
        patch.wallpaperPreset !== undefined ||
        patch.editorialFont !== undefined ||
        patch.uiFont !== undefined ||
        patch.cardStyle !== undefined ||
        patch.cardRadius !== undefined;
      return {
        ...prev,
        designSettings: nextDesign,
        activityLogs: shouldLog
          ? prependActivityLog(prev.activityLogs, {
              category: 'sistema',
              action: 'Aparência do caderno personalizada',
              details: 'Ajuste de paleta, tipografia ou estilo visual da página inicial',
            })
          : prev.activityLogs,
      };
    });
  };

  const handleResetDesignSettings = () => {
    setWorkspace((prev) => ({
      ...prev,
      designSettings: DEFAULT_DESIGN_SETTINGS,
      activityLogs: prependActivityLog(prev.activityLogs, {
        category: 'sistema',
        action: 'Design restaurado para o padrão Läurea',
        details: 'Paleta Clássico Läurea e Playfair Display reaplicadas',
      }),
    }));
    showToast('Design padrão do Läurea restaurado.');
  };

  const handleUpdateNotificationSettings = (next: Partial<NotificationSettings>) => {
    setWorkspace((prev) => ({
      ...prev,
      notificationSettings: { ...prev.notificationSettings, ...next },
    }));
  };

  const handleRequestBrowserPermission = async () => {
    const perm = await requestBrowserNotificationPermission();
    handleUpdateNotificationSettings({ browserEnabled: perm === 'granted' });
    if (perm === 'granted') {
      sendBrowserNotification('Läurea', 'Notificações ativadas com sucesso.');
      showToast('Notificações do navegador ativadas.');
    } else {
      showToast('Permissão de notificação não concedida pelo navegador.');
    }
  };

  const totalPhaseSeconds =
    pomPhase === 'focus'
      ? pomodoroMinutes(pomMode, 'focus') * 60
      : pomodoroMinutes(pomMode, 'break') * 60;

  return (
    <div className="min-h-screen relative isolate flex flex-col">
      {/* Wallpaper Layer */}
      <div className="laurea-wallpaper-layer" aria-hidden="true" />
      {/* Ambient Blurred Background Blobs */}
      <div className="ambient-blob-pink" aria-hidden="true" />
      <div className="ambient-blob-lavender" aria-hidden="true" />

      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        pendingNotificationsCount={pendingNotificationsCount}
        overdueTasksCount={scheduleHealth.overdueTasksCount}
        srsDueTodayCount={srsDueTodayCount}
        dailyQuestionsDone={workspace.todayQuestionsDone}
        dailyQuestionGoal={workspace.planningConfig.dailyQuestionGoal}
        notificationSettings={workspace.notificationSettings}
        onUpdateNotificationSettings={handleUpdateNotificationSettings}
        onRequestBrowserPermission={handleRequestBrowserPermission}
        onOpenPomodoro={() => {
          setPomMinimized(false);
          setPomOpen(true);
        }}
        pomodoroRunning={pomRunning}
        pomodoroFormattedTime={formatTimerMMSS(pomSecondsLeft)}
        onNavigateToSRS={() => {
          setActiveTab('edital');
          setEditalSubTab('srs');
        }}
        onNavigateToOverdue={() => setActiveTab('calendario')}
        onOpenDesignStudio={openDesignStudio}
        isAdmin={isAdmin}
      />

      <main className="flex-1 mx-auto w-full max-w-[1280px] px-4 sm:px-6 py-8">
        {activeTab === 'dashboard' && (
          <DashboardView
            workspace={workspace}
            scheduleHealth={scheduleHealth}
            onStartStudy={handleStartStudy}
            onToggleCalendarEvent={handleToggleCalendarEvent}
            onUpdateCalendarEvent={handleUpdateCalendarEvent}
            onDeleteCalendarEvent={handleDeleteEvent}
            onRecalculateSchedule={handleRecalculateSchedule}
            onOpenDisciplines={() => {
              setEditalSubTab('disciplinas');
              setActiveTab('edital');
            }}
            onOpenSRS={() => {
              setEditalSubTab('srs');
              setActiveTab('edital');
            }}
            onUpdatePlanningConfig={handleUpdatePlanningConfig}
            onUpdateKpiTotals={handleUpdateKpiTotals}
            designSettings={activeDesignSettings}
            pomodoroSessions={pomodoroSessions}
            onOpenDesignStudio={openDesignStudio}
            isAdmin={isAdmin}
          />
        )}

        {activeTab === 'importar' && (
          <EditalImporterView
            currentConfig={workspace.planningConfig}
            existingSubjects={workspace.subjects}
            existingEditais={workspace.editais ?? []}
            onGenerateSchedule={handleGenerateEditalSchedule}
            isAdmin={isAdmin}
          />
        )}

        {activeTab === 'edital' && (
          <SubjectsView
            workspace={workspace}
            selectedSubjectId={selectedSubjectId}
            onSelectSubject={setSelectedSubjectId}
            subTab={editalSubTab}
            onChangeSubTab={setEditalSubTab}
            onUpdateSubject={handleUpdateSubject}
            onAddSubject={handleAddSubject}
            onDeleteSubject={handleDeleteSubject}
            onUpdateTopicStatus={handleUpdateTopicStatus}
            onUpdateTopicDetails={handleUpdateTopicDetails}
            onDeleteTopic={handleDeleteTopic}
            onTogglePillar={handleTogglePillar}
            onLogQuestions={handleLogQuestions}
            onUpdateErrorNotebook={handleUpdateErrorNotebook}
            onAddTopic={handleAddTopic}
            onStartStudy={(subId, topId, mode) => handleStartStudy(subId, topId, mode)}
            onCompleteSRSReview={handleCompleteSRSReview}
            onUpdateScratchpad={(content) =>
              setWorkspace((prev) => ({ ...prev, scratchpadContent: content }))
            }
            onAddScratchpadSnippet={(tag, text) =>
              setWorkspace((prev) => ({
                ...prev,
                scratchpadSnippets: [
                  { id: `snip_${Date.now()}`, tag, text, createdAt: getTodayISO() },
                  ...prev.scratchpadSnippets,
                ],
                activityLogs: prependActivityLog(prev.activityLogs, {
                  category: 'sistema',
                  action: 'Destaque fixado em Lei Seca & Súmulas',
                  details: `${tag} · ${text.slice(0, 75)}${text.length > 75 ? '...' : ''}`,
                }),
              }))
            }
            onUpdateScratchpadSnippet={(id, tag, text) =>
              setWorkspace((prev) => ({
                ...prev,
                scratchpadSnippets: prev.scratchpadSnippets.map((s) =>
                  s.id === id ? { ...s, tag, text } : s
                ),
                activityLogs: prependActivityLog(prev.activityLogs, {
                  category: 'sistema',
                  action: 'Destaque editado em Lei Seca & Súmulas',
                  details: `${tag} · ${text.slice(0, 75)}${text.length > 75 ? '...' : ''}`,
                }),
              }))
            }
            onDeleteScratchpadSnippet={(id) =>
              setWorkspace((prev) => {
                const target = prev.scratchpadSnippets.find((s) => s.id === id);
                return {
                  ...prev,
                  scratchpadSnippets: prev.scratchpadSnippets.filter((s) => s.id !== id),
                  activityLogs: prependActivityLog(prev.activityLogs, {
                    category: 'sistema',
                    action: 'Destaque removido de Lei Seca & Súmulas',
                    details: target ? `${target.tag} · ${target.text.slice(0, 60)}` : 'Destaque',
                  }),
                };
              })
            }
            onSelectActiveEdital={handleSelectActiveEdital}
            onDeleteEdital={handleDeleteEdital}
            onOpenImporter={() => setActiveTab('importar')}
            onUpdateSRSCycles={(cycles) => {
              const normalized = normalizeSrsCycles(cycles);
              setWorkspace((prev) => ({
                ...prev,
                planningConfig: { ...prev.planningConfig, srsCycles: normalized },
                activityLogs: prependActivityLog(prev.activityLogs, {
                  category: 'srs',
                  action: 'Ciclos SRS personalizados',
                  details: `Intervalos definidos para D+${normalized.join(', D+')}`,
                }),
              }));
            }}
            isAdmin={isAdmin}
          />
        )}

        {activeTab === 'calendario' && (
          <CalendarView
            workspace={workspace}
            scheduleHealth={scheduleHealth}
            savedSession={workspace.sessionState?.calendar}
            onUpdateSession={handleUpdateCalendarSession}
            onToggleEvent={handleToggleCalendarEvent}
            onRescheduleEvent={handleRescheduleEvent}
            onUpdateEvent={handleUpdateCalendarEvent}
            onAddManualEvent={handleAddManualEvent}
            onDeleteEvent={handleDeleteEvent}
            onRecalculateSchedule={handleRecalculateSchedule}
            onStartStudy={handleStartStudy}
            onUpdateExamDate={(examDate) => handleUpdatePlanningConfig({ examDate })}
            isAdmin={isAdmin}
          />
        )}

        {activeTab === 'flashcards' && (
          <FlashcardsView
            subjects={workspace.subjects.filter((subject) => !workspace.hiddenFlashcardDeckIds?.includes(subject.id))}
            onRenameDeck={(id, name) => handleUpdateSubject(id, { name })}
            onDeleteDeck={handleDeleteFlashcardDeck}
            flashcards={workspace.flashcards ?? []}
            savedSession={workspace.sessionState?.flashcards}
            onUpdateSession={handleUpdateFlashcardsSession}
            onAddFlashcard={handleAddFlashcard}
            onAddFlashcardsBatch={handleAddFlashcardsBatch}
            onUpdateFlashcard={handleUpdateFlashcard}
            onDeleteFlashcard={handleDeleteFlashcard}
            onRateFlashcard={handleRateFlashcard}
            onResetDeckReviewsToday={handleResetDeckReviewsToday}
            isAdmin={isAdmin}
          />
        )}

        {activeTab === 'historico' && (
          <HistoryView
            logs={workspace.activityLogs ?? []}
            studySessions={(workspace.studySessions ?? []).filter((s) => !s.pomodoroSessionId)}
            importBatches={workspace.importBatches ?? []}
            questionImportBatches={workspace.questionImportBatches ?? []}
            workspace={workspace}
            subjects={workspace.subjects}
            onAddManualLog={handleAddManualActivity}
            onUpdateLog={handleUpdateActivity}
            onDeleteLog={handleDeleteActivity}
            onClearLogs={handleClearActivityLogs}
            onUpdateStudySession={handleUpdateStudySession}
            onDeleteStudySession={handleDeleteStudySession}
            onImportStudyHistory={handleImportStudyHistory}
            onRollbackImportBatch={handleRollbackImportBatch}
            onImportQuestionHistory={handleImportQuestionHistory}
            onRollbackQuestionBatch={handleRollbackQuestionBatch}
            isAdmin={isAdmin}
          />
        )}

        {activeTab === 'analytics' && (
          <AnalyticsView
            onLogQuestions={handleLogQuestions}
            workspace={workspace}
            pomodoroSessions={pomodoroSessions}
            onAddSimulado={handleAddSimulado}
            onUpdateSimulado={handleUpdateSimulado}
            onDeleteSimulado={handleDeleteSimulado}
            onUpdatePomodoroSession={handleUpdatePomodoroSession}
            onDeletePomodoroSession={handleDeletePomodoroSession}
            onStartStudy={(subId, topId, mode) => handleStartStudy(subId, topId, mode)}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onResetSeed={handleResetSeed}
            isAdmin={isAdmin}
          />
        )}

        {activeTab === 'configuracoes' && (
          <SettingsView
            onManualSync={handleManualSync}
            lastSyncTime={lastSyncTime}
            syncStatus={syncStatus}
            syncMode={syncMode}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
          />
        )}
      </main>

      <footer className="border-t border-[#F3EAEF] py-5 text-center text-xs text-[#7D707B]">
        Läurea · Meu caderno de estudos autoral
      </footer>

      {/* Pomodoro Modal & Minimized Floating Bar */}
      <PomodoroTimerModal
        isOpen={pomOpen}
        isMinimized={pomMinimized}
        onClose={() => {
          setPomOpen(false);
          setPomMinimized(false);
        }}
        onToggleMinimize={() => {
          if (pomMinimized) {
            setPomMinimized(false);
            setPomOpen(true);
          } else {
            setPomMinimized(true);
          }
        }}
        subjects={workspace.subjects}
        selectedSubjectId={pomSubjectId}
        selectedTopicId={pomTopicId}
        onSelectSubject={(subId) => {
          setPomEventId(undefined);
          setPomSubjectId(subId);
          const sub = workspace.subjects.find((s) => s.id === subId);
          if (sub?.topics[0]) setPomTopicId(sub.topics[0].id);
        }}
        onSelectTopic={(topicId) => {
          setPomEventId(undefined);
          setPomTopicId(topicId);
        }}
        mode={pomMode}
        onChangeMode={handleChangePomMode}
        phase={pomPhase}
        secondsLeft={pomSecondsLeft}
        totalPhaseSeconds={totalPhaseSeconds}
        isRunning={pomRunning}
        onToggleRun={() => setPomRunning((prev) => !prev)}
        onReset={() => {
          pomLoggedRef.current = false;
          setPomRunning(false);
          setPomPhase('focus');
          setPomSecondsLeft(pomodoroMinutes(pomMode, 'focus') * 60);
        }}
        onCompleteSessionNow={handleCompletePomodoroNow}
        sessionNotes={pomNotes}
        onChangeNotes={setPomNotes}
        recentSessions={pomodoroSessions}
      />

      {/* Subtle Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-5 z-50 flex items-center gap-3 rounded-2xl border border-[#FBCFE8] bg-white px-4 py-3 shadow-lg max-w-md"
        >
          <CheckCircle2 className="h-4 w-4 text-[#EC4899] shrink-0" />
          <p className="text-xs font-medium text-[#3B323A]">{toast.text}</p>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Fechar aviso"
            className="text-[#7D707B] hover:text-[#3B323A] cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <DesignStudioModal
        isOpen={designStudioOpen}
        initialSection={designStudioSection}
        onClose={() => setDesignStudioOpen(false)}
        settings={activeDesignSettings}
        onUpdate={handleUpdateDesignSettings}
        onReset={handleResetDesignSettings}
      />
    </div>
  );
}

export default App;
