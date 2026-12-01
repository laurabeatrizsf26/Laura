import React, { useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  Target,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ActivityCategory,
  ActivityLogEntry,
  QuestionImportBatchReport,
  StudyImportBatchReport,
  StudyModality,
  StudySessionRecord,
  Subject,
  WorkspaceState,
} from '../types';
import { formatISODate, getTodayISO } from '../data/seedData';
import { formatDatePTBR, formatSecondsToHMS } from '../utils/theme';
import { computeStudyHistoryValidation } from '../utils/historyMigration';
import { computeQuestionHistoryValidation } from '../utils/questionMigration';
import { formatIntPTBR, formatPct2 } from '../utils/questionStats';

interface HistoryViewProps {
  logs: ActivityLogEntry[];
  studySessions?: StudySessionRecord[];
  importBatches?: StudyImportBatchReport[];
  questionImportBatches?: QuestionImportBatchReport[];
  workspace?: WorkspaceState;
  subjects: Subject[];
  onAddManualLog: (entry: Omit<ActivityLogEntry, 'id'>) => void;
  onUpdateLog: (id: string, patch: Partial<Omit<ActivityLogEntry, 'id'>>) => void;
  onDeleteLog: (id: string) => void;
  onClearLogs: () => void;
  onUpdateStudySession?: (id: string, patch: Partial<StudySessionRecord>) => void;
  onDeleteStudySession?: (id: string) => void;
  onImportStudyHistory?: (payload: {
    content?: string;
    format?: 'json' | 'csv';
    fileName?: string;
    source?: 'bundled_csv';
  }) => Promise<{ ok: boolean; message?: string }>;
  onRollbackImportBatch?: (batchId: string) => Promise<void>;
  onImportQuestionHistory?: (payload: {
    content?: string;
    format?: 'json' | 'csv';
    fileName?: string;
    source?: 'bundled_csv';
  }) => Promise<{ ok: boolean; message?: string }>;
  onRollbackQuestionBatch?: (batchId: string) => Promise<void>;
  isAdmin?: boolean;
}

interface CategoryMeta {
  label: string;
  surface: string;
  accent: string;
  textColor: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}

const CATEGORY_META: Record<ActivityCategory, CategoryMeta> = {
  pomodoro: {
    label: 'Pomodoro',
    surface: '#FCE7F3',
    accent: '#EC4899',
    textColor: '#9D174D',
    icon: Clock,
  },
  questoes: {
    label: 'Questões',
    surface: '#FFEDD5',
    accent: '#F97316',
    textColor: '#9A3412',
    icon: Target,
  },
  srs: {
    label: 'Revisão SRS',
    surface: '#F3E8FF',
    accent: '#9333EA',
    textColor: '#6B21A8',
    icon: RefreshCw,
  },
  flashcards: {
    label: 'Flashcards',
    surface: '#FEF9C3',
    accent: '#EAB308',
    textColor: '#854D0E',
    icon: Layers,
  },
  edital: {
    label: 'Edital & Tópicos',
    surface: '#DCFCE7',
    accent: '#10B981',
    textColor: '#065F46',
    icon: BookOpen,
  },
  calendario: {
    label: 'Calendário',
    surface: '#F3E8FF',
    accent: '#9333EA',
    textColor: '#6B21A8',
    icon: Calendar,
  },
  simulado: {
    label: 'Simulados',
    surface: '#FCE7F3',
    accent: '#EC4899',
    textColor: '#9D174D',
    icon: Award,
  },
  sistema: {
    label: 'Caderno & Sistema',
    surface: '#F9F6F8',
    accent: '#7D707B',
    textColor: '#3B323A',
    icon: Settings2,
  },
};

const MODALITY_META: Record<
  StudyModality,
  { label: string; surface: string; accent: string; textColor: string }
> = {
  estudo: {
    label: 'Estudo',
    surface: '#FCE7F3',
    accent: '#EC4899',
    textColor: '#9D174D',
  },
  questoes: {
    label: 'Questões',
    surface: '#FFEDD5',
    accent: '#F97316',
    textColor: '#9A3412',
  },
  revisao: {
    label: 'Revisão',
    surface: '#F3E8FF',
    accent: '#9333EA',
    textColor: '#6B21A8',
  },
  discursiva: {
    label: 'Discursiva',
    surface: '#DCFCE7',
    accent: '#10B981',
    textColor: '#065F46',
  },
};

type TimelineFilterCategory = ActivityCategory | 'all' | 'sessoes_estudo';

const CATEGORY_ORDER: Array<{ id: TimelineFilterCategory; label: string }> = [
  { id: 'all', label: 'Tudo' },
  { id: 'sessoes_estudo', label: 'Sessões de Estudo' },
  { id: 'pomodoro', label: 'Pomodoro' },
  { id: 'questoes', label: 'Questões' },
  { id: 'srs', label: 'Revisão SRS' },
  { id: 'flashcards', label: 'Flashcards' },
  { id: 'edital', label: 'Edital & Tópicos' },
  { id: 'calendario', label: 'Calendário' },
  { id: 'simulado', label: 'Simulados' },
  { id: 'sistema', label: 'Sistema' },
];

type UnifiedTimelineItem =
  | {
      kind: 'study_session';
      id: string;
      sortDate: string; // YYYY-MM-DD (America/Campo_Grande preserved)
      sortTime: string; // HH:MM
      session: StudySessionRecord;
    }
  | {
      kind: 'activity_log';
      id: string;
      sortDate: string;
      sortTime: string;
      log: ActivityLogEntry;
    };

function toLocalDateStr(isoTimestamp: string): string {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return getTodayISO();
  return formatISODate(dt);
}

function toLocalTimeStr(isoTimestamp: string): string {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return '00:00';
  return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
}

function toLocalDateTimeInput(isoTimestamp: string): string {
  const datePart = toLocalDateStr(isoTimestamp);
  const timePart = toLocalTimeStr(isoTimestamp);
  return `${datePart}T${timePart}`;
}

function formatGroupHeading(dateISO: string, todayISO: string, yesterdayISO: string): string {
  if (dateISO === todayISO) return `Hoje · ${formatDatePTBR(dateISO)}`;
  if (dateISO === yesterdayISO) return `Ontem · ${formatDatePTBR(dateISO)}`;
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const weekdays = [
    'Domingo',
    'Segunda-feira',
    'Terça-feira',
    'Quarta-feira',
    'Quinta-feira',
    'Sexta-feira',
    'Sábado',
  ];
  const dayLabel = weekdays[dt.getDay()] ?? '';
  return `${formatDatePTBR(dateISO)}${dayLabel ? ` · ${dayLabel}` : ''}`;
}

function escapeCSV(val: string | undefined): string {
  const safe = (val ?? '').replace(/"/g, '""');
  return `"${safe}"`;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  logs,
  studySessions = [],
  importBatches = [],
  questionImportBatches = [],
  workspace,
  subjects,
  onAddManualLog,
  onUpdateLog,
  onDeleteLog,
  onClearLogs,
  onUpdateStudySession,
  onDeleteStudySession,
  onImportStudyHistory,
  onRollbackImportBatch,
  onImportQuestionHistory,
  onRollbackQuestionBatch,
  isAdmin = true,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<TimelineFilterCategory>('all');
  const [modalityFilter, setModalityFilter] = useState<StudyModality | 'all'>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [dateStart, setDateStart] = useState('');
  const [dateEnd, setDateEnd] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  // Expandable original audit text map
  const [expandedAuditIds, setExpandedAuditIds] = useState<Record<string, boolean>>({});

  // Import / Validation panel state
  const [importPanelOpen, setImportPanelOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [confirmRollbackId, setConfirmRollbackId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Question history import state
  const [qImporting, setQImporting] = useState(false);
  const [qImportFeedback, setQImportFeedback] = useState<string | null>(null);
  const [confirmQRollbackId, setConfirmQRollbackId] = useState<string | null>(null);
  const qFileInputRef = useRef<HTMLInputElement>(null);

  // Manual creation / edit form state for ActivityLogEntry
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formCategory, setFormCategory] = useState<ActivityCategory>('edital');
  const [formAction, setFormAction] = useState('');
  const [formDetails, setFormDetails] = useState('');
  const [formSubjectId, setFormSubjectId] = useState('');
  const [formMetricLabel, setFormMetricLabel] = useState('');
  const [formNote, setFormNote] = useState('');
  const [formDateTime, setFormDateTime] = useState(() =>
    toLocalDateTimeInput(new Date().toISOString())
  );

  // Edit form state for StudySessionRecord
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [sessDate, setSessDate] = useState('');
  const [sessTime, setSessTime] = useState('');
  const [sessHours, setSessHours] = useState(0);
  const [sessMinutes, setSessMinutes] = useState(0);
  const [sessSeconds, setSessSeconds] = useState(0);
  const [sessModality, setSessModality] = useState<StudyModality>('estudo');
  const [sessSubjectId, setSessSubjectId] = useState('');
  const [sessNotes, setSessNotes] = useState('');

  const todayISO = getTodayISO();
  const yesterdayISO = useMemo(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() - 1);
    return formatISODate(dt);
  }, []);

  const subjectById = useMemo(() => {
    const map = new Map<string, Subject>();
    subjects.forEach((s) => map.set(s.id, s));
    return map;
  }, [subjects]);

  const topicTitleById = useMemo(() => {
    const map = new Map<string, string>();
    subjects.forEach((s) => s.topics.forEach((t) => map.set(t.id, t.title)));
    return map;
  }, [subjects]);

  // Unified chronological timeline (preserving historical date & time strings without timezone shifts)
  const unifiedItems = useMemo<UnifiedTimelineItem[]>(() => {
    const items: UnifiedTimelineItem[] = [];

    for (const session of studySessions) {
      items.push({
        kind: 'study_session',
        id: session.id,
        sortDate: session.date,
        sortTime: session.recordedTime || '00:00',
        session,
      });
    }

    for (const log of logs) {
      items.push({
        kind: 'activity_log',
        id: log.id,
        sortDate: log.dateISO || toLocalDateStr(log.timestamp),
        sortTime: log.recordedTime || toLocalTimeStr(log.timestamp),
        log,
      });
    }

    return items.sort((a, b) => {
      const dateCmp = b.sortDate.localeCompare(a.sortDate);
      if (dateCmp !== 0) return dateCmp;
      const timeCmp = b.sortTime.localeCompare(a.sortTime);
      if (timeCmp !== 0) return timeCmp;
      return b.id.localeCompare(a.id);
    });
  }, [studySessions, logs]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedItems.filter((item) => {
      if (dateStart && item.sortDate < dateStart) return false;
      if (dateEnd && item.sortDate > dateEnd) return false;

      if (item.kind === 'study_session') {
        const s = item.session;
        if (categoryFilter !== 'all' && categoryFilter !== 'sessoes_estudo') {
          if (categoryFilter === 'questoes' && s.modality !== 'questoes') return false;
          if (categoryFilter === 'srs' && s.modality !== 'revisao') return false;
          if (categoryFilter === 'pomodoro' && s.modality !== 'estudo') return false;
          if (
            categoryFilter !== 'questoes' &&
            categoryFilter !== 'srs' &&
            categoryFilter !== 'pomodoro'
          ) {
            return false;
          }
        }
        if (modalityFilter !== 'all' && s.modality !== modalityFilter) return false;
        if (subjectFilter !== 'all') {
          const matchesPrimary = s.subjectId === subjectFilter;
          const matchesRelated = s.relatedSubjectIds?.includes(subjectFilter) ?? false;
          if (!matchesPrimary && !matchesRelated) return false;
        }
        if (!q) return true;

        const subjName = s.subjectId ? subjectById.get(s.subjectId)?.name ?? '' : '';
        const topTitle = s.topicId ? topicTitleById.get(s.topicId) ?? '' : '';
        const relatedNames = (s.relatedSubjectIds ?? [])
          .map((id) => subjectById.get(id)?.name ?? '')
          .join(' ');
        return (
          subjName.toLowerCase().includes(q) ||
          topTitle.toLowerCase().includes(q) ||
          relatedNames.toLowerCase().includes(q) ||
          (s.originalSubjectName ?? '').toLowerCase().includes(q) ||
          (s.originalContent ?? '').toLowerCase().includes(q) ||
          s.originalCategory.toLowerCase().includes(q) ||
          s.originalRecordText.toLowerCase().includes(q) ||
          (s.complementaryNotes ?? '').toLowerCase().includes(q)
        );
      }

      // ActivityLogEntry
      const entry = item.log;
      if (categoryFilter === 'sessoes_estudo') return false;
      if (categoryFilter !== 'all' && entry.category !== categoryFilter) return false;
      if (modalityFilter !== 'all') {
        if (modalityFilter === 'questoes' && entry.category !== 'questoes') return false;
        if (modalityFilter === 'revisao' && entry.category !== 'srs' && entry.category !== 'flashcards') {
          return false;
        }
        if (modalityFilter === 'estudo' && entry.category !== 'pomodoro') return false;
        if (modalityFilter === 'discursiva') return false;
      }
      if (subjectFilter !== 'all' && entry.subjectId !== subjectFilter) return false;
      if (!q) return true;
      return (
        entry.action.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q) ||
        (entry.subjectName ?? '').toLowerCase().includes(q) ||
        (entry.metricLabel ?? '').toLowerCase().includes(q) ||
        (entry.note ?? '').toLowerCase().includes(q)
      );
    });
  }, [
    unifiedItems,
    categoryFilter,
    modalityFilter,
    subjectFilter,
    dateStart,
    dateEnd,
    searchQuery,
    subjectById,
    topicTitleById,
  ]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, UnifiedTimelineItem[]>();
    for (const item of filteredItems) {
      const list = map.get(item.sortDate) ?? [];
      list.push(item);
      map.set(item.sortDate, list);
    }
    return Array.from(map.entries());
  }, [filteredItems]);

  // Dynamic validation & KPI totals
  const validationSummary = useMemo(
    () => computeStudyHistoryValidation(studySessions),
    [studySessions]
  );

  const questionValidation = useMemo(
    () => (workspace ? computeQuestionHistoryValidation(workspace) : null),
    [workspace]
  );

  const filteredStudyStats = useMemo(() => {
    let totalSec = 0;
    let count = 0;
    const days = new Set<string>();
    for (const item of filteredItems) {
      if (item.kind === 'study_session') {
        totalSec += item.session.durationSeconds;
        count++;
        days.add(item.sortDate);
      }
    }
    return { totalSec, count, uniqueDays: days.size };
  }, [filteredItems]);

  const lastActivityLabel = useMemo(() => {
    const latest = unifiedItems[0];
    if (!latest) return 'Sem registros';
    if (latest.sortDate === todayISO) return `Hoje às ${latest.sortTime}`;
    if (latest.sortDate === yesterdayISO) return `Ontem às ${latest.sortTime}`;
    return `${formatDatePTBR(latest.sortDate)} · ${latest.sortTime}`;
  }, [unifiedItems, todayISO, yesterdayISO]);

  const lastActivityTitle = useMemo(() => {
    const latest = unifiedItems[0];
    if (!latest) return 'Comece registrando um bloco';
    if (latest.kind === 'activity_log') return latest.log.action;
    const s = latest.session;
    return s.originalContent || s.originalCategory || 'Sessão de estudo';
  }, [unifiedItems]);

  const openCreateForm = () => {
    setEditingId(null);
    setFormCategory('edital');
    setFormAction('');
    setFormDetails('');
    setFormSubjectId('');
    setFormMetricLabel('');
    setFormNote('');
    setFormDateTime(toLocalDateTimeInput(new Date().toISOString()));
    setFormOpen(true);
  };

  const openEditLogForm = (entry: ActivityLogEntry) => {
    setEditingSessionId(null);
    setEditingId(entry.id);
    setFormCategory(entry.category);
    setFormAction(entry.action);
    setFormDetails(entry.details);
    setFormSubjectId(entry.subjectId ?? '');
    setFormMetricLabel(entry.metricLabel ?? '');
    setFormNote(entry.note ?? '');
    setFormDateTime(toLocalDateTimeInput(entry.timestamp));
    setFormOpen(true);
  };

  const openEditSessionForm = (session: StudySessionRecord) => {
    setFormOpen(false);
    setEditingId(null);
    setEditingSessionId(session.id);
    setSessDate(session.date);
    setSessTime(session.recordedTime || '00:00');
    const hrs = Math.floor(session.durationSeconds / 3600);
    const mins = Math.floor((session.durationSeconds % 3600) / 60);
    const secs = session.durationSeconds % 60;
    setSessHours(hrs);
    setSessMinutes(mins);
    setSessSeconds(secs);
    setSessModality(session.modality);
    setSessSubjectId(session.subjectId ?? '');
    setSessNotes(session.complementaryNotes ?? '');
  };

  const handleSaveSessionEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSessionId || !onUpdateStudySession) return;
    const totalSecs = Math.max(
      1,
      Math.max(0, sessHours) * 3600 +
        Math.max(0, Math.min(59, sessMinutes)) * 60 +
        Math.max(0, Math.min(59, sessSeconds))
    );
    onUpdateStudySession(editingSessionId, {
      date: sessDate || todayISO,
      recordedTime: sessTime || '00:00',
      durationSeconds: totalSecs,
      modality: sessModality,
      subjectId: sessSubjectId || undefined,
      complementaryNotes: sessNotes.trim() || undefined,
    });
    setEditingSessionId(null);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const actionTrim = formAction.trim();
    if (!actionTrim) return;

    const subject = subjects.find((s) => s.id === formSubjectId);
    const parsedDt = formDateTime ? new Date(formDateTime) : new Date();
    const timestamp = Number.isNaN(parsedDt.getTime())
      ? new Date().toISOString()
      : parsedDt.toISOString();

    const payload: Omit<ActivityLogEntry, 'id'> = {
      timestamp,
      category: formCategory,
      action: actionTrim,
      details: formDetails.trim() || 'Registro manual no caderno de estudos',
      subjectId: subject?.id,
      subjectName: subject?.name,
      metricLabel: formMetricLabel.trim() || undefined,
      note: formNote.trim() || undefined,
    };

    if (editingId) {
      onUpdateLog(editingId, payload);
    } else {
      onAddManualLog(payload);
    }
    setFormOpen(false);
    setEditingId(null);
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onImportStudyHistory) return;
    setImporting(true);
    setImportFeedback(null);
    try {
      const content = await file.text();
      const format: 'json' | 'csv' = file.name.toLowerCase().endsWith('.json') ? 'json' : 'csv';
      const result = await onImportStudyHistory({
        content,
        format,
        fileName: file.name,
      });
      setImportFeedback(result.message ?? 'Importação processada.');
    } catch {
      setImportFeedback('Não foi possível ler ou importar o arquivo selecionado.');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const handleBundledCsvImport = async () => {
    if (!onImportStudyHistory) return;
    setImporting(true);
    setImportFeedback(null);
    try {
      const result = await onImportStudyHistory({ source: 'bundled_csv' });
      setImportFeedback(result.message ?? 'Verificação concluída.');
    } catch {
      setImportFeedback('Erro ao sincronizar histórico oficial no servidor.');
    } finally {
      setImporting(false);
    }
  };

  const handleQuestionFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onImportQuestionHistory) return;
    setQImporting(true);
    setQImportFeedback(null);
    try {
      const content = await file.text();
      const format: 'json' | 'csv' = file.name.toLowerCase().endsWith('.json') ? 'json' : 'csv';
      const result = await onImportQuestionHistory({
        content,
        format,
        fileName: file.name,
      });
      setQImportFeedback(result.message ?? 'Importação de questões processada.');
    } catch {
      setQImportFeedback('Não foi possível ler ou importar o arquivo de questões.');
    } finally {
      setQImporting(false);
      e.target.value = '';
    }
  };

  const handleBundledQuestionsImport = async () => {
    if (!onImportQuestionHistory) return;
    setQImporting(true);
    setQImportFeedback(null);
    try {
      const result = await onImportQuestionHistory({ source: 'bundled_csv' });
      setQImportFeedback(result.message ?? 'Sincronização de questões concluída.');
    } catch {
      setQImportFeedback('Erro ao sincronizar histórico oficial de questões.');
    } finally {
      setQImporting(false);
    }
  };

  const handleExportCSV = () => {
    const header = [
      'Tipo',
      'Data',
      'Hora',
      'Categoria/Modalidade',
      'Disciplina',
      'Conteúdo / Ação',
      'Duração / Métrica',
      'Anotações',
      'ID Origem',
    ].join(';');

    const rows = filteredItems.map((item) => {
      if (item.kind === 'study_session') {
        const s = item.session;
        const subjName =
          (s.subjectId ? subjectById.get(s.subjectId)?.name : undefined) ??
          s.originalSubjectName ??
          '';
        return [
          escapeCSV('Sessão de Estudo'),
          escapeCSV(formatDatePTBR(s.date)),
          escapeCSV(s.recordedTime),
          escapeCSV(`${MODALITY_META[s.modality].label} (${s.originalCategory})`),
          escapeCSV(subjName),
          escapeCSV(s.originalContent ?? 'Conteúdo não especificado'),
          escapeCSV(formatSecondsToHMS(s.durationSeconds)),
          escapeCSV(s.complementaryNotes ?? ''),
          escapeCSV(s.originId ?? s.id),
        ].join(';');
      }

      const entry = item.log;
      const catLabel = CATEGORY_META[entry.category]?.label ?? entry.category;
      return [
        escapeCSV('Movimentação'),
        escapeCSV(formatDatePTBR(item.sortDate)),
        escapeCSV(item.sortTime),
        escapeCSV(catLabel),
        escapeCSV(entry.subjectName ?? ''),
        escapeCSV(`${entry.action} — ${entry.details}`),
        escapeCSV(entry.metricLabel ?? ''),
        escapeCSV(entry.note ?? ''),
        escapeCSV(entry.originId ?? entry.id),
      ].join(';');
    });

    const csvContent = '\uFEFF' + [header, ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `laurea-historico-${todayISO}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Editorial Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#EC4899]">
            Linha do tempo do caderno
          </p>
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#3B323A] mt-1">
            Histórico de Lançamentos <span className="italic font-normal">&</span> Movimentações
          </h1>
          <p className="text-sm text-[#7D707B] mt-1.5 max-w-2xl">
            Consulte todas as atividades individuais de estudo, questões, revisões e movimentações
            do caderno com preservação exata de data, horário e segundos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {(onImportStudyHistory || onImportQuestionHistory) && isAdmin && (
            <button
              type="button"
              onClick={() => setImportPanelOpen((v) => !v)}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                importPanelOpen
                  ? 'border-[#EC4899] bg-[#FCE7F3] text-[#9D174D]'
                  : 'border-[#FBCFE8] bg-white text-[#9D174D] hover:bg-[#FCE7F3]/50'
              }`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Importar & Validar Histórico
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-2 rounded-full bg-[#3B323A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#524651] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Lançamento Manual
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={filteredItems.length === 0}
            className="inline-flex items-center gap-2 rounded-full border border-[#E9D5FF] bg-[#F3E8FF]/60 px-4 py-2 text-xs font-semibold text-[#6B21A8] transition hover:bg-[#F3E8FF] disabled:opacity-45 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar (.csv)
          </button>
          {logs.length > 0 && !confirmClear && isAdmin && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#F3EAEF] bg-white px-3.5 py-2 text-xs font-medium text-[#7D707B] transition hover:border-[#FBCFE8] hover:text-[#9D174D] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Limpar Eventos
            </button>
          )}
          {confirmClear && (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#FBCFE8] bg-[#FCE7F3] px-3 py-1.5 text-xs">
              <span className="font-medium text-[#9D174D]">Limpar logs do sistema?</span>
              <button
                type="button"
                onClick={() => {
                  onClearLogs();
                  setConfirmClear(false);
                }}
                className="rounded-full bg-[#EC4899] px-2.5 py-0.5 font-semibold text-white hover:bg-[#DB2777] cursor-pointer"
              >
                Sim
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded-full bg-white px-2.5 py-0.5 font-medium text-[#3B323A] hover:bg-[#FFFDFB] cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Reversibility & Editing Notice */}
      <div className="rounded-2xl border border-[#D8B4FE]/60 bg-[#F3E8FF]/30 p-4 flex items-start gap-3">
        <RotateCcw className="h-5 w-5 text-[#9333EA] shrink-0 mt-0.5" />
        <div className="text-xs text-[#3B323A] space-y-0.5">
          <p className="font-semibold text-[#6B21A8]">Histórico Operacional com Reversibilidade Total</p>
          <p className="text-[#7D707B]">
            Todas as ações realizadas no sistema (sessões de estudo, questões, revisões, simulados e importações) são gravadas com suporte a edição completa (ícone de lápis) e exclusão/reversão (ícone de lixeira) em cada registro da linha do tempo.
          </p>
        </div>
      </div>

      {/* 4-column Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="laurea-card p-5">
          <p className="text-xs font-medium text-[#7D707B]">Total de Registros</p>
          <p className="mt-2 font-editorial text-3xl font-semibold text-[#3B323A] tabular-nums">
            {studySessions.length + logs.length}
          </p>
          <p className="mt-1 text-xs text-[#7D707B] tabular-nums">
            {studySessions.length} sessões individuais · {logs.length} eventos
          </p>
        </div>

        <div className="laurea-card p-5">
          <p className="text-xs font-medium text-[#7D707B]">Tempo Realizado (Filtro)</p>
          <p className="mt-2 font-editorial text-3xl font-semibold text-[#EC4899] tabular-nums">
            {formatSecondsToHMS(filteredStudyStats.totalSec)}
          </p>
          <p className="mt-1 text-xs text-[#7D707B] tabular-nums">
            {filteredStudyStats.count} sessões em {filteredStudyStats.uniqueDays} dia(s)
          </p>
        </div>

        <div className="laurea-card p-5">
          <p className="text-xs font-medium text-[#7D707B]">Histórico Consolidado</p>
          <p className="mt-2 font-editorial text-3xl font-semibold text-[#9333EA] tabular-nums">
            {formatSecondsToHMS(validationSummary.totalSeconds)}
          </p>
          <p className="mt-1 text-xs text-[#7D707B] tabular-nums">
            {validationSummary.uniqueStudyDays} dias estudados · {validationSummary.totalActivities}{' '}
            atividades
          </p>
        </div>

        <div className="laurea-card p-5">
          <p className="text-xs font-medium text-[#7D707B]">Última Atividade</p>
          <p className="mt-2 font-editorial text-2xl font-semibold text-[#3B323A] tabular-nums truncate">
            {lastActivityLabel}
          </p>
          <p className="mt-1 text-xs text-[#7D707B] truncate">{lastActivityTitle}</p>
        </div>
      </div>

      {/* Import & Validation Drawer Panel */}
      {importPanelOpen && (
        <section className="laurea-card p-6 border border-[#FBCFE8] space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#F3EAEF]">
            <div>
              <h2 className="font-editorial text-xl font-semibold text-[#3B323A]">
                Importação & Conferência do Histórico de Estudos
              </h2>
              <p className="text-xs text-[#7D707B] mt-0.5">
                Importação idempotente por <code className="font-mono">id_origem</code> com suporte
                a JSON/CSV, preservação exata dos segundos e reversão segura por lote.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.csv,application/json,text/csv"
                onChange={handleFileImport}
                className="hidden"
              />
              <button
                type="button"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#EC4899] px-4 py-2 text-xs font-semibold text-white hover:bg-[#DB2777] disabled:opacity-50 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                {importing ? 'Importando...' : 'Carregar .json ou .csv'}
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={handleBundledCsvImport}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E9D5FF] bg-[#F3E8FF]/60 px-4 py-2 text-xs font-semibold text-[#6B21A8] hover:bg-[#F3E8FF] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Verificar CSV Oficial (176)
              </button>
              <button
                type="button"
                onClick={() => setImportPanelOpen(false)}
                aria-label="Fechar painel de importação"
                className="rounded-full p-1.5 text-[#7D707B] hover:bg-[#F9F6F8] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {importFeedback && (
            <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2.5 text-xs font-medium text-[#065F46]">
              {importFeedback}
            </div>
          )}

          {/* Batches & Rollback */}
          {importBatches.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7D707B]">
                Lotes Importados ({importBatches.length})
              </h3>
              <div className="space-y-2">
                {importBatches.map((batch) => (
                  <div
                    key={batch.batchId}
                    className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#3B323A]">
                          {batch.sourceFileName}
                        </span>
                        <span className="text-[11px] text-[#7D707B] font-mono">
                          #{batch.batchId}
                        </span>
                      </div>
                      <p className="text-xs text-[#7D707B] tabular-nums">
                        Importadas: <strong>{batch.importedCount}</strong> /{' '}
                        {batch.totalIdentified} · Duplicadas ignoradas:{' '}
                        <strong>{batch.skippedDuplicatesCount}</strong> · Total:{' '}
                        <strong>{formatSecondsToHMS(batch.importedSeconds)}</strong> (
                        {batch.uniqueStudyDays} dias) · Disciplinas: {batch.reusedSubjectsCount}{' '}
                        reaproveitadas, {batch.createdSubjectsCount} criadas · Tópicos:{' '}
                        {batch.associatedTopicsCount} associados, {batch.createdTopicsCount} criados ·
                        Sem conteúdo especificado: {batch.unspecifiedContentCount}
                      </p>
                    </div>

                    {onRollbackImportBatch && isAdmin && (
                      <div className="shrink-0">
                        {confirmRollbackId === batch.batchId ? (
                          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#FBCFE8] bg-[#FCE7F3] px-3 py-1 text-xs">
                            <span className="font-medium text-[#9D174D]">Reverter lote?</span>
                            <button
                              type="button"
                              onClick={async () => {
                                await onRollbackImportBatch(batch.batchId);
                                setConfirmRollbackId(null);
                              }}
                              className="rounded-full bg-[#EC4899] px-2.5 py-0.5 font-semibold text-white cursor-pointer"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRollbackId(null)}
                              className="rounded-full bg-white px-2.5 py-0.5 font-medium text-[#3B323A] cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRollbackId(batch.batchId)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#F3EAEF] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#9D174D] hover:bg-[#FCE7F3] cursor-pointer"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reverter Lote
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Dynamic Validation Tables */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7D707B] mb-3">
                Conferência Mensal (Cálculo Dinâmico)
              </h3>
              <div className="space-y-1.5 text-xs">
                {validationSummary.byMonth.map((m) => (
                  <div
                    key={m.monthKey}
                    className="flex items-center justify-between py-1.5 border-b border-[#F3EAEF] last:border-b-0 tabular-nums"
                  >
                    <span className="font-medium text-[#3B323A]">{m.label}</span>
                    <span className="text-[#7D707B]">
                      {m.studyDays}d · {m.activitiesCount} ativ. ·{' '}
                      <strong className="text-[#3B323A]">
                        {formatSecondsToHMS(m.totalSeconds)}
                      </strong>
                    </span>
                  </div>
                ))}
                {validationSummary.byMonth.length === 0 && (
                  <p className="text-[#7D707B]">Nenhuma sessão importada ainda.</p>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7D707B] mb-3">
                Por Modalidade (Cálculo Dinâmico)
              </h3>
              <div className="space-y-1.5 text-xs">
                {validationSummary.byModality.map((mod) => (
                  <div
                    key={mod.modality}
                    className="flex items-center justify-between py-1.5 border-b border-[#F3EAEF] last:border-b-0 tabular-nums"
                  >
                    <span className="font-medium text-[#3B323A]">{mod.label}</span>
                    <span className="text-[#7D707B]">
                      {mod.activitiesCount} atividades ·{' '}
                      <strong className="text-[#3B323A]">
                        {formatSecondsToHMS(mod.totalSeconds)}
                      </strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Question Performance Historical Import & Validation */}
          {onImportQuestionHistory && (
            <div className="pt-5 border-t border-[#F3EAEF] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-editorial text-lg font-semibold text-[#3B323A]">
                    Desempenho Histórico em Questões (desempenho_questoes)
                  </h3>
                  <p className="text-xs text-[#7D707B] mt-0.5">
                    Importação consolidada por disciplina com chave idempotente{' '}
                    <code className="font-mono">id_origem</code>, sem criação de datas ou sessões fictícias.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={qFileInputRef}
                    type="file"
                    accept=".json,.csv,application/json,text/csv"
                    onChange={handleQuestionFileImport}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={qImporting}
                    onClick={() => qFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#9333EA] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7E22CE] disabled:opacity-50 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {qImporting ? 'Importando...' : 'Carregar questões (.json/.csv)'}
                  </button>
                  <button
                    type="button"
                    disabled={qImporting}
                    onClick={handleBundledQuestionsImport}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#FBCFE8] bg-[#FCE7F3]/60 px-4 py-2 text-xs font-semibold text-[#9D174D] hover:bg-[#FCE7F3] disabled:opacity-50 cursor-pointer"
                  >
                    <Target className="h-3.5 w-3.5" />
                    Sincronizar Questões Oficiais (38)
                  </button>
                </div>
              </div>

              {qImportFeedback && (
                <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2.5 text-xs font-medium text-[#065F46]">
                  {qImportFeedback}
                </div>
              )}

              {questionImportBatches.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[#7D707B]">
                    Lotes de Questões Importados ({questionImportBatches.length})
                  </h4>
                  {questionImportBatches.map((batch) => (
                    <div
                      key={batch.batchId}
                      className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#3B323A]">
                            {batch.sourceFileName}
                          </span>
                          <span className="text-[11px] text-[#7D707B] font-mono">
                            #{batch.batchId}
                          </span>
                        </div>
                        <p className="text-xs text-[#7D707B] tabular-nums">
                          Disciplinas importadas: <strong>{batch.importedCount}</strong> /{' '}
                          {batch.totalIdentified} · Duplicadas ignoradas:{' '}
                          <strong>{batch.skippedDuplicatesCount}</strong> · Questões:{' '}
                          <strong>{formatIntPTBR(batch.totalQuestionsImported)}</strong> ({formatIntPTBR(batch.totalCorrectImported)} acertos ·{' '}
                          {formatIntPTBR(batch.totalErrorsImported)} erros ·{' '}
                          <strong>{formatPct2(batch.weightedAccuracyPct)}</strong>) · Reaproveitadas:{' '}
                          {batch.reusedSubjectsCount} · Criadas: {batch.createdSubjectsCount}
                        </p>
                      </div>

                      {onRollbackQuestionBatch && isAdmin && (
                        <div className="shrink-0">
                          {confirmQRollbackId === batch.batchId ? (
                            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#FBCFE8] bg-[#FCE7F3] px-3 py-1 text-xs">
                              <span className="font-medium text-[#9D174D]">Reverter lote?</span>
                              <button
                                type="button"
                                onClick={async () => {
                                  await onRollbackQuestionBatch(batch.batchId);
                                  setConfirmQRollbackId(null);
                                }}
                                className="rounded-full bg-[#EC4899] px-2.5 py-0.5 font-semibold text-white cursor-pointer"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmQRollbackId(null)}
                                className="rounded-full bg-white px-2.5 py-0.5 font-medium text-[#3B323A] cursor-pointer"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmQRollbackId(batch.batchId)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#F3EAEF] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#9D174D] hover:bg-[#FCE7F3] cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Reverter Lote
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {questionValidation && (
                <div className="rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[#7D707B]">
                      Conferência Consolidada de Questões (Cálculo Ponderado Dinâmico)
                    </h4>
                    <span className="text-[11px] font-medium text-[#065F46] bg-[#DCFCE7] px-2.5 py-0.5 rounded-full tabular-nums">
                      {questionValidation.recordsCount} registro(s) · {questionValidation.disciplinesWithHistoryCount} disciplina(s) com saldo histórico · 0 sessões fictícias
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs tabular-nums">
                    <div className="rounded-xl border border-[#F3EAEF] bg-white p-3">
                      <p className="text-[#7D707B] font-medium">Histórico Importado</p>
                      <p className="mt-1 text-base font-bold text-[#3B323A]">
                        {formatIntPTBR(questionValidation.imported.totalQuestions)} questões
                      </p>
                      <p className="mt-0.5 text-[#7D707B]">
                        {formatIntPTBR(questionValidation.imported.correctQuestions)} acertos ·{' '}
                        {formatIntPTBR(questionValidation.imported.wrongQuestions)} erros ·{' '}
                        <strong className="text-[#9333EA]">
                          {formatPct2(questionValidation.imported.accuracyPct)}
                        </strong>{' '}
                        ({formatPct2(questionValidation.imported.errorPct)} erro)
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#F3EAEF] bg-white p-3">
                      <p className="text-[#7D707B] font-medium">Pós-Migração (Sistema)</p>
                      <p className="mt-1 text-base font-bold text-[#3B323A]">
                        {formatIntPTBR(questionValidation.system.totalQuestions)} questões
                      </p>
                      <p className="mt-0.5 text-[#7D707B]">
                        {formatIntPTBR(questionValidation.system.correctQuestions)} acertos ·{' '}
                        {formatIntPTBR(questionValidation.system.wrongQuestions)} erros ·{' '}
                        <strong className="text-[#EC4899]">
                          {formatPct2(questionValidation.system.accuracyPct)}
                        </strong>
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#FBCFE8] bg-[#FCE7F3]/25 p-3">
                      <p className="text-[#9D174D] font-semibold">Total Acumulado</p>
                      <p className="mt-1 text-base font-bold text-[#3B323A]">
                        {formatIntPTBR(questionValidation.accumulated.totalQuestions)} questões
                      </p>
                      <p className="mt-0.5 text-[#7D707B]">
                        {formatIntPTBR(questionValidation.accumulated.correctQuestions)} acertos ·{' '}
                        {formatIntPTBR(questionValidation.accumulated.wrongQuestions)} erros ·{' '}
                        <strong className="text-[#3B323A]">
                          {formatPct2(questionValidation.accumulated.accuracyPct)}
                        </strong>
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Study Session Inline Edit Form */}
      {editingSessionId && isAdmin && (
        <form
          onSubmit={handleSaveSessionEdit}
          className="laurea-card p-6 border border-[#D8B4FE] bg-white space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-editorial text-xl font-semibold text-[#3B323A]">
                Editar sessão de estudo
              </h2>
              <p className="text-xs text-[#7D707B]">
                Ajuste data, horário registrado, duração exata em segundos, modalidade ou notas.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditingSessionId(null)}
              aria-label="Cancelar edição de sessão"
              className="rounded-full p-1.5 text-[#7D707B] hover:bg-[#F9F6F8] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-[#3B323A] mb-1">Data</label>
              <input
                type="date"
                value={sessDate}
                onChange={(e) => setSessDate(e.target.value)}
                className="w-full min-w-0 max-w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3B323A] mb-1">
                Horário registrado
              </label>
              <input
                type="time"
                value={sessTime}
                onChange={(e) => setSessTime(e.target.value)}
                className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3B323A] mb-1">Modalidade</label>
              <select
                value={sessModality}
                onChange={(e) => setSessModality(e.target.value as StudyModality)}
                className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-sm"
              >
                <option value="estudo">Estudo</option>
                <option value="questoes">Questões</option>
                <option value="revisao">Revisão</option>
                <option value="discursiva">Discursiva</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3B323A] mb-1">Disciplina</label>
              <select
                value={sessSubjectId}
                onChange={(e) => setSessSubjectId(e.target.value)}
                className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-sm"
              >
                <option value="">Sem vínculo direto</option>
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#3B323A] mb-1">Horas</label>
              <input
                type="number"
                min={0}
                value={sessHours}
                onChange={(e) => setSessHours(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3B323A] mb-1">Minutos</label>
              <input
                type="number"
                min={0}
                max={59}
                value={sessMinutes}
                onChange={(e) => setSessMinutes(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3B323A] mb-1">Segundos</label>
              <input
                type="number"
                min={0}
                max={59}
                value={sessSeconds}
                onChange={(e) => setSessSeconds(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3B323A] mb-1">
                Anotações complementares
              </label>
              <input
                type="text"
                value={sessNotes}
                onChange={(e) => setSessNotes(e.target.value)}
                className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setEditingSessionId(null)}
              className="rounded-full border border-[#F3EAEF] bg-white px-4 py-2 text-xs font-semibold text-[#7D707B] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#9333EA] px-5 py-2 text-xs font-semibold text-white hover:bg-[#7E22CE] cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              Salvar sessão
            </button>
          </div>
        </form>
      )}

      {/* Manual Create / Edit Drawer Form for ActivityLogEntry */}
      {formOpen && isAdmin && (
        <form
          onSubmit={handleSubmitForm}
          className="laurea-card p-6 border border-[#FBCFE8] bg-white space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-editorial text-xl font-semibold text-[#3B323A]">
                {editingId ? 'Editar lançamento do histórico' : 'Novo lançamento manual'}
              </h2>
              <p className="text-xs text-[#7D707B]">
                Registre ou ajuste movimentações personalizadas para manter seu histórico fiel.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingId(null);
              }}
              aria-label="Fechar formulário"
              className="rounded-full p-1.5 text-[#7D707B] hover:bg-[#F9F6F8] hover:text-[#3B323A] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#3B323A] mb-1">Categoria</label>
              <select
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value as ActivityCategory)}
                className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-sm text-[#3B323A] focus:border-[#EC4899] focus:outline-none"
              >
                {CATEGORY_ORDER.filter((c) => c.id !== 'all' && c.id !== 'sessoes_estudo').map(
                  (cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#3B323A] mb-1">Disciplina</label>
              <select
                value={formSubjectId}
                onChange={(e) => setFormSubjectId(e.target.value)}
                className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-sm text-[#3B323A] focus:border-[#EC4899] focus:outline-none"
              >
                <option value="">Geral / Sem disciplina</option>
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label className="block text-xs font-semibold text-[#3B323A] mb-1">Data e Hora</label>
              <input
                type="datetime-local"
                value={formDateTime}
                onChange={(e) => setFormDateTime(e.target.value)}
                className="w-full min-w-0 max-w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-sm text-[#3B323A] tabular-nums focus:border-[#EC4899] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#3B323A] mb-1">
                Métrica / Resultado
              </label>
              <input
                type="text"
                value={formMetricLabel}
                onChange={(e) => setFormMetricLabel(e.target.value)}
                placeholder="Ex: +45 min ou 18/20 acertos"
                className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-sm text-[#3B323A] focus:border-[#EC4899] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#3B323A] mb-1">
                Título da movimentação *
              </label>
              <input
                type="text"
                required
                value={formAction}
                onChange={(e) => setFormAction(e.target.value)}
                placeholder="Ex: Leitura de Lei Seca comentada"
                className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-sm text-[#3B323A] focus:border-[#EC4899] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#3B323A] mb-1">
                Detalhes (tópico, banca, referência)
              </label>
              <input
                type="text"
                value={formDetails}
                onChange={(e) => setFormDetails(e.target.value)}
                placeholder="Ex: Arts. 5º ao 17 CF/88 · Revisão dirigida"
                className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-sm text-[#3B323A] focus:border-[#EC4899] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#3B323A] mb-1">
              Observação pessoal (opcional)
            </label>
            <input
              type="text"
              value={formNote}
              onChange={(e) => setFormNote(e.target.value)}
              placeholder="Anotação sobre o rendimento ou pontos de atenção..."
              className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-sm text-[#3B323A] focus:border-[#EC4899] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingId(null);
              }}
              className="rounded-full border border-[#F3EAEF] bg-white px-4 py-2 text-xs font-semibold text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#EC4899] px-5 py-2 text-xs font-semibold text-white hover:bg-[#DB2777] cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              {editingId ? 'Salvar alterações' : 'Registrar lançamento'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter Toolbar */}
      <div className="laurea-card p-4 sm:p-5 space-y-4 overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="relative md:col-span-12 lg:col-span-4 min-w-0">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7D707B]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por assunto, tópico, disciplina ou registro..."
              className="w-full min-w-0 rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] pl-10 pr-9 py-2.5 text-sm text-[#3B323A] placeholder:text-[#7D707B]/70 focus:border-[#EC4899] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpar busca"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="md:col-span-6 lg:col-span-2 min-w-0">
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              aria-label="Filtrar por disciplina"
              className="w-full min-w-0 rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3.5 py-2.5 text-sm text-[#3B323A] focus:border-[#EC4899] focus:outline-none"
            >
              <option value="all">Todas as disciplinas</option>
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-6 lg:col-span-2 min-w-0">
            <select
              value={modalityFilter}
              onChange={(e) => setModalityFilter(e.target.value as StudyModality | 'all')}
              aria-label="Filtrar por modalidade"
              className="w-full min-w-0 rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3.5 py-2.5 text-sm text-[#3B323A] focus:border-[#EC4899] focus:outline-none"
            >
              <option value="all">Todas modalidades</option>
              <option value="estudo">Estudo</option>
              <option value="questoes">Questões</option>
              <option value="revisao">Revisão</option>
              <option value="discursiva">Discursiva</option>
            </select>
          </div>

          <div className="md:col-span-12 lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 gap-2 min-w-0">
            <input
              type="date"
              value={dateStart}
              onChange={(e) => setDateStart(e.target.value)}
              aria-label="Data inicial"
              title="Data inicial"
              className="w-full min-w-0 max-w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-2.5 py-2.5 text-xs text-[#3B323A] tabular-nums focus:border-[#EC4899] focus:outline-none"
            />
            <input
              type="date"
              value={dateEnd}
              onChange={(e) => setDateEnd(e.target.value)}
              aria-label="Data final"
              title="Data final"
              className="w-full min-w-0 max-w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-2.5 py-2.5 text-xs text-[#3B323A] tabular-nums focus:border-[#EC4899] focus:outline-none"
            />
          </div>
        </div>

        {/* Category segmented bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F3EAEF] pt-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORY_ORDER.map((cat) => {
              const active = categoryFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                    active
                      ? 'bg-[#3B323A] text-white font-semibold'
                      : 'bg-[#FFFDFB] text-[#7D707B] border border-[#F3EAEF] hover:text-[#3B323A] hover:border-[#E5D7DF]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {(searchQuery ||
            categoryFilter !== 'all' ||
            modalityFilter !== 'all' ||
            subjectFilter !== 'all' ||
            dateStart ||
            dateEnd) && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCategoryFilter('all');
                setModalityFilter('all');
                setSubjectFilter('all');
                setDateStart('');
                setDateEnd('');
              }}
              className="text-xs font-semibold text-[#EC4899] hover:underline cursor-pointer"
            >
              Limpar filtros
            </button>
          )}
        </div>
      </div>

      {/* Chronological Timeline */}
      {groupedByDate.length === 0 ? (
        <div className="laurea-card p-12 text-center">
          <p className="font-editorial text-xl font-semibold text-[#3B323A]">
            Nenhuma movimentação encontrada
          </p>
          <p className="text-sm text-[#7D707B] mt-1.5">
            {unifiedItems.length === 0
              ? 'Suas sessões de estudo, questões, revisões e criações aparecerão aqui automaticamente.'
              : 'Tente ajustar os filtros de busca, modalidade, período ou disciplina.'}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedByDate.map(([dateISO, items]) => {
            const dayStudySec = items.reduce(
              (sum, it) => sum + (it.kind === 'study_session' ? it.session.durationSeconds : 0),
              0
            );
            return (
              <section key={dateISO} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <h2 className="font-editorial text-lg font-semibold text-[#3B323A]">
                    {formatGroupHeading(dateISO, todayISO, yesterdayISO)}
                  </h2>
                  <div className="flex items-center gap-3 text-xs font-medium text-[#7D707B] tabular-nums">
                    {dayStudySec > 0 && (
                      <span className="font-semibold text-[#9D174D]">
                        Total do dia: {formatSecondsToHMS(dayStudySec)}
                      </span>
                    )}
                    <span>
                      {items.length} {items.length === 1 ? 'registro' : 'registros'}
                    </span>
                  </div>
                </div>

                <div className="laurea-card divide-y divide-[#F3EAEF] overflow-hidden">
                  {items.map((item) => {
                    if (item.kind === 'study_session') {
                      const s = item.session;
                      const modMeta = MODALITY_META[s.modality];
                      const primarySubj = s.subjectId ? subjectById.get(s.subjectId) : undefined;
                      const linkedSubjNames = !primarySubj && s.relatedSubjectIds?.length
                        ? s.relatedSubjectIds
                            .map((id) => subjectById.get(id)?.name)
                            .filter(Boolean)
                            .join(', ')
                        : '';
                      const topicTitle = s.topicId ? topicTitleById.get(s.topicId) : undefined;
                      const auditExpanded = Boolean(expandedAuditIds[s.id]);

                      return (
                        <div
                          key={s.id}
                          className="group flex flex-col sm:flex-row sm:items-start justify-between gap-3 px-5 py-4 transition hover:bg-[#FFFDFB]"
                        >
                          <div className="flex items-start gap-3.5 min-w-0 flex-1">
                            <div
                              className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                              style={{ backgroundColor: modMeta.surface }}
                            >
                              <FileText className="h-4 w-4" style={{ color: modMeta.accent }} />
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#7D707B]">
                                <span className="font-semibold text-[#3B323A] tabular-nums">
                                  {s.recordedTime}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span
                                  className="font-semibold"
                                  style={{ color: modMeta.textColor }}
                                >
                                  {modMeta.label}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-medium text-[#3B323A]">
                                  {primarySubj?.name ?? s.originalCategory}
                                </span>
                                {linkedSubjNames && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-[#7D707B] truncate">
                                      Vínculo: {linkedSubjNames}
                                    </span>
                                  </>
                                )}
                              </div>

                              <p className="mt-0.5 text-sm font-semibold text-[#3B323A]">
                                {s.originalContent ? (
                                  s.originalContent
                                ) : (
                                  <span className="italic font-normal text-[#7D707B]">
                                    Conteúdo não especificado
                                  </span>
                                )}
                              </p>

                              {topicTitle && (
                                <p className="text-xs text-[#7D707B] mt-0.5">
                                  Tópico no edital:{' '}
                                  <span className="font-medium text-[#3B323A]">{topicTitle}</span>
                                </p>
                              )}

                              {s.complementaryNotes && (
                                <p className="mt-1.5 rounded-lg bg-[#FEF9C3]/70 px-2.5 py-1 text-xs text-[#713F12] inline-block">
                                  {s.complementaryNotes}
                                </p>
                              )}

                              {s.originalRecordText && (
                                <div className="mt-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedAuditIds((prev) => ({
                                        ...prev,
                                        [s.id]: !prev[s.id],
                                      }))
                                    }
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
                                  >
                                    {auditExpanded ? (
                                      <ChevronUp className="h-3 w-3" />
                                    ) : (
                                      <ChevronDown className="h-3 w-3" />
                                    )}
                                    Registro original
                                  </button>
                                  {auditExpanded && (
                                    <div className="mt-1.5 rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-[11px] text-[#7D707B] space-y-0.5">
                                      <p className="text-[#3B323A] font-medium">
                                        “{s.originalRecordText}”
                                      </p>
                                      {s.originId && (
                                        <p className="font-mono text-[10px]">
                                          ID origem: {s.originId} · Duração: {s.durationSeconds}s
                                        </p>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0 pl-12 sm:pl-0">
                            <span className="text-xs font-semibold text-[#3B323A] tabular-nums rounded-lg bg-[#FFFDFB] border border-[#F3EAEF] px-2.5 py-1">
                              {formatSecondsToHMS(s.durationSeconds)}
                            </span>

                            {(onUpdateStudySession || onDeleteStudySession) && isAdmin && (
                              <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                                {onUpdateStudySession && (
                                  <button
                                    type="button"
                                    onClick={() => openEditSessionForm(s)}
                                    aria-label="Editar sessão de estudo"
                                    title="Editar sessão"
                                    className="rounded-lg p-1.5 text-[#7D707B] hover:bg-[#F3EAEF]/70 hover:text-[#3B323A] cursor-pointer"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                {onDeleteStudySession && (
                                  <button
                                    type="button"
                                    onClick={() => onDeleteStudySession(s.id)}
                                    aria-label="Excluir sessão de estudo"
                                    title="Excluir sessão"
                                    className="rounded-lg p-1.5 text-[#7D707B] hover:bg-[#FCE7F3] hover:text-[#9D174D] cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    }

                    // ActivityLogEntry item
                    const entry = item.log;
                    const meta = CATEGORY_META[entry.category] ?? CATEGORY_META.sistema;
                    const Icon = meta.icon;

                    return (
                      <div
                        key={entry.id}
                        className="group flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 transition hover:bg-[#FFFDFB]"
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          <div
                            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                            style={{ backgroundColor: meta.surface }}
                          >
                            <Icon className="h-4 w-4" style={{ color: meta.accent }} />
                          </div>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#7D707B]">
                              <span className="font-semibold text-[#3B323A] tabular-nums">
                                {item.sortTime}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold" style={{ color: meta.textColor }}>
                                {meta.label}
                              </span>
                              {entry.subjectName && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-medium text-[#3B323A] truncate">
                                    {entry.subjectName}
                                  </span>
                                </>
                              )}
                            </div>

                            <p className="mt-0.5 text-sm font-semibold text-[#3B323A]">
                              {entry.action}
                            </p>
                            <p className="text-xs text-[#7D707B] leading-relaxed">
                              {entry.details}
                            </p>

                            {entry.note && (
                              <p className="mt-1.5 rounded-lg bg-[#FEF9C3]/70 px-2.5 py-1 text-xs text-[#713F12] inline-block">
                                {entry.note}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-12 sm:pl-0">
                          {entry.metricLabel && (
                            <span className="text-xs font-semibold text-[#3B323A] tabular-nums rounded-lg bg-[#FFFDFB] border border-[#F3EAEF] px-2.5 py-1">
                              {entry.metricLabel}
                            </span>
                          )}

                          {isAdmin && (
                            <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={() => openEditLogForm(entry)}
                                aria-label="Editar lançamento"
                                title="Editar lançamento"
                                className="rounded-lg p-1.5 text-[#7D707B] hover:bg-[#F3EAEF]/70 hover:text-[#3B323A] cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteLog(entry.id)}
                                aria-label="Excluir lançamento"
                                title="Excluir lançamento"
                                className="rounded-lg p-1.5 text-[#7D707B] hover:bg-[#FCE7F3] hover:text-[#9D174D] cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
