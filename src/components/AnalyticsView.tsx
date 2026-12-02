import React, { useMemo, useRef, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import {
  Download,
  Upload,
  RotateCcw,
  Play,
  Plus,
  AlertTriangle,
  Award,
  Clock,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { PomodoroSession, SimuladoRecord, StudyModality, WorkspaceState } from '../types';
import { addDaysISO, formatISODate, getTodayISO } from '../data/seedData';
import {
  formatDatePTBR,
  formatMinutesToHours,
  formatSecondsToHMS,
  formatShortDatePTBR,
  getThemePalette,
  getTopicAttention,
} from '../utils/theme';
import { getPomodoroMinutesByTopic, getSubjectRealizedSeconds, getUnifiedStudySessions } from '../utils/studyStats';
import { computeStudyHistoryValidation } from '../utils/historyMigration';
import {
  computeWorkspaceQuestionStats,
  formatIntPTBR,
  formatPct2,
} from '../utils/questionStats';
import { PomodoroMode } from './PomodoroTimerModal';

interface AnalyticsViewProps {
  workspace: WorkspaceState;
  pomodoroSessions: PomodoroSession[];
  onAddSimulado: (simulado: Omit<SimuladoRecord, 'id'>) => void;
  onUpdateSimulado: (id: string, patch: Partial<SimuladoRecord>) => void;
  onDeleteSimulado: (id: string) => void;
  onUpdatePomodoroSession: (
    id: string,
    patch: { focusMinutes?: number; notes?: string }
  ) => void;
  onDeletePomodoroSession: (id: string) => void;
  onStartStudy: (subjectId: string, topicId: string, mode: PomodoroMode) => void;
  onExportBackup: () => void;
  onImportBackup: (jsonString: string) => void;
  onResetSeed: () => void;
  isAdmin?: boolean;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  workspace,
  pomodoroSessions,
  onAddSimulado,
  onUpdateSimulado,
  onDeleteSimulado,
  onUpdatePomodoroSession,
  onDeletePomodoroSession,
  onStartStudy,
  onExportBackup,
  onImportBackup,
  onResetSeed,
  isAdmin = true,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [activityDate, setActivityDate] = useState(getTodayISO);
  const studySessions = useMemo(
    () => getUnifiedStudySessions(workspace, pomodoroSessions),
    [workspace.studySessions, pomodoroSessions]
  );
  const pomMinutesByTopic = useMemo(() => getPomodoroMinutesByTopic(studySessions), [studySessions]);
  const dailyActivities = useMemo(() => {
    const rows: Array<{ id: string; subject: string; type: string; detail: string; seconds?: number; time?: string; status: string }> = [];
    const getSubject = (id?: string, fallback?: string | null) =>
      workspace.subjects.find((subject) => subject.id === id)?.name ?? fallback ?? '—';
    const modalityLabels: Record<StudyModality, string> = {
      estudo: 'Estudo', questoes: 'Questões', revisao: 'Revisão', discursiva: 'Discursiva',
    };
    for (const session of studySessions) {
      if (session.date !== activityDate) continue;
      rows.push({
        id: `study-${session.id}`,
        subject: getSubject(session.subjectId, session.originalSubjectName),
        type: session.pomodoroSessionId ? 'Pomodoro' : modalityLabels[session.modality],
        detail: session.originalContent ?? '',
        seconds: session.durationSeconds,
        time: session.recordedTime,
        status: session.isImported ? 'Importada' : 'Concluída',
      });
    }
    for (const event of workspace.calendarEvents) {
      if (event.date !== activityDate || !event.completed) continue;
      rows.push({
        id: `calendar-${event.id}`, subject: getSubject(event.subjectId),
        type: 'Calendário', detail: event.title, seconds: event.durationMinutes * 60, status: 'Concluída',
      });
    }
    for (const simulado of workspace.simulados) {
      if (simulado.date !== activityDate) continue;
      rows.push({
        id: `simulado-${simulado.id}`, subject: '—', type: 'Simulado',
        detail: simulado.title, seconds: simulado.durationMinutes * 60, status: 'Registrada',
      });
    }
    for (const log of workspace.activityLogs ?? []) {
      const timestamp = new Date(log.timestamp);
      if ((log.dateISO ?? formatISODate(timestamp)) !== activityDate) continue;
      if (log.originId && studySessions.some((session) => session.originId === log.originId)) continue;
      if (log.category === 'pomodoro' && log.action === 'Sessão Pomodoro concluída') continue;
      rows.push({
        id: `log-${log.id}`, subject: getSubject(log.subjectId, log.subjectName),
        type: log.action, detail: log.details, seconds: log.durationSeconds,
        time: log.recordedTime ?? timestamp.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        status: 'Registrada',
      });
    }
    return rows.sort((first, second) => (second.time ?? '').localeCompare(first.time ?? ''));
  }, [activityDate, studySessions, workspace.activityLogs, workspace.calendarEvents, workspace.simulados, workspace.subjects]);

  // New simulado form state
  const [simTitle, setSimTitle] = useState('');
  const [simBanca, setSimBanca] = useState('FGV');
  const [simDate, setSimDate] = useState(getTodayISO());
  const [simDuration] = useState(240);
  const [simTotal, setSimTotal] = useState(80);
  const [simCorrect, setSimCorrect] = useState(60);

  // Edit simulado modal
  const [editingSim, setEditingSim] = useState<SimuladoRecord | null>(null);

  // Edit pomodoro session modal
  const [editingSession, setEditingSession] = useState<PomodoroSession | null>(null);
  const [editSessMins, setEditSessMins] = useState(25);
  const [editSessNotes, setEditSessNotes] = useState('');

  // Study hours chart period & dimension filters
  const [hoursFilter, setHoursFilter] = useState<'dia' | 'semana' | 'mes' | 'total'>('mes');
  const [hoursSubjectFilter, setHoursSubjectFilter] = useState<string>('all');
  const [hoursModalityFilter, setHoursModalityFilter] = useState<StudyModality | 'all'>('all');
  const [showValidationBreakdown, setShowValidationBreakdown] = useState(false);

  // Question performance scope filter & table search
  const [questionScope, setQuestionScope] = useState<'acumulado' | 'historico' | 'sistema'>(
    'acumulado'
  );
  const [questionRankSort, setQuestionRankSort] = useState<'volume' | 'accuracy' | 'errors'>(
    'volume'
  );

  // Top 5 Topics Requiring Most Attention
  const top5AttentionTopics = useMemo(() => {
    const candidates = workspace.subjects.flatMap((subject) =>
      subject.topics
        .filter((t) => t.questionsTotal > 0 || t.srs.redAlert)
        .map((topic) => {
          const att = getTopicAttention(topic);
          const acc = att.accuracy ?? 50;
          const urgencyScore =
            (100 - acc) * (subject.weight * 0.6) + (topic.srs.redAlert ? 40 : 0);
          return {
            subject,
            topic,
            attention: att,
            urgencyScore,
          };
        })
    );
    return candidates.sort((a, b) => b.urgencyScore - a.urgencyScore).slice(0, 5);
  }, [workspace.subjects]);

  const workspaceQuestionStats = useMemo(
    () => computeWorkspaceQuestionStats(workspace),
    [workspace]
  );

  const activeScopeTotals = useMemo(() => {
    if (questionScope === 'historico') return workspaceQuestionStats.imported;
    if (questionScope === 'sistema') return workspaceQuestionStats.system;
    return workspaceQuestionStats.accumulated;
  }, [questionScope, workspaceQuestionStats]);

  const subjectQuestionRows = useMemo(() => {
    return workspace.subjects.map((sub) => {
      const breakdown = workspaceQuestionStats.bySubject[sub.id];
      const bucket =
        questionScope === 'historico'
          ? breakdown?.imported
          : questionScope === 'sistema'
            ? breakdown?.system
            : breakdown?.accumulated;
      const palette = getThemePalette(sub.color);
      return {
        subject: sub,
        breakdown,
        total: bucket?.total ?? 0,
        correct: bucket?.correct ?? 0,
        errors: bucket?.errors ?? 0,
        accuracyPct: bucket?.accuracyPct ?? null,
        errorPct: bucket?.errorPct ?? null,
        palette,
      };
    });
  }, [workspace.subjects, workspaceQuestionStats, questionScope]);

  const topPerformanceRanking = useMemo(() => {
    return [...subjectQuestionRows]
      .filter((r) => r.total > 0 && r.accuracyPct !== null)
      .sort((a, b) => {
        const accDiff = (b.accuracyPct ?? 0) - (a.accuracyPct ?? 0);
        if (accDiff !== 0) return accDiff;
        return b.total - a.total;
      })
      .slice(0, 6);
  }, [subjectQuestionRows]);

  const topErrorVolumeRanking = useMemo(() => {
    return [...subjectQuestionRows]
      .filter((r) => r.errors > 0)
      .sort((a, b) => {
        const errDiff = b.errors - a.errors;
        if (errDiff !== 0) return errDiff;
        return (a.accuracyPct ?? 100) - (b.accuracyPct ?? 100);
      })
      .slice(0, 6);
  }, [subjectQuestionRows]);

  const hardestDisciplinesRanking = useMemo(() => {
    return [...subjectQuestionRows]
      .filter((r) => r.total > 0 && r.accuracyPct !== null)
      .sort((a, b) => {
        const accDiff = (a.accuracyPct ?? 100) - (b.accuracyPct ?? 100);
        if (accDiff !== 0) return accDiff;
        return b.errors - a.errors;
      })
      .slice(0, 6);
  }, [subjectQuestionRows]);

  const sortedDisciplineTable = useMemo(() => {
    const withData = subjectQuestionRows.filter(
      (r) =>
        (r.breakdown?.accumulated.total ?? 0) > 0 ||
        (r.breakdown?.imported.total ?? 0) > 0 ||
        (r.breakdown?.system.total ?? 0) > 0
    );
    return [...withData].sort((a, b) => {
      if (questionRankSort === 'accuracy') {
        return (b.accuracyPct ?? -1) - (a.accuracyPct ?? -1);
      }
      if (questionRankSort === 'errors') {
        return b.errors - a.errors;
      }
      return b.total - a.total;
    });
  }, [subjectQuestionRows, questionRankSort]);

  const subjectChartData = useMemo(() => {
    return workspace.subjects
      .map((sub) => {
        const breakdown = workspaceQuestionStats.bySubject[sub.id];
        const bucket =
          questionScope === 'historico'
            ? breakdown?.imported
            : questionScope === 'sistema'
              ? breakdown?.system
              : breakdown?.accumulated;
        const residualTopics = sub.topics.map((topic) => ({
          ...topic,
          studyMinutes: Math.max(0, topic.studyMinutes - (pomMinutesByTopic.get(topic.id) ?? 0)),
        }));
        const pomodoroSeconds = studySessions
          .filter((session) => session.subjectId === sub.id && session.pomodoroSessionId)
          .reduce((sum, session) => sum + session.durationSeconds, 0);
        const sec = getSubjectRealizedSeconds(sub.id, residualTopics, studySessions) + pomodoroSeconds;
        const accuracy = bucket?.accuracyPct ?? 0;
        const palette = getThemePalette(sub.color);
        return {
          name:
            sub.name.length > 18
              ? `${sub.name.replace('Direito ', 'Dir. ').slice(0, 16)}…`
              : sub.name.replace('Direito ', 'Dir. '),
          fullName: sub.name,
          accuracy,
          totalQuestions: bucket?.total ?? 0,
          correctQuestions: bucket?.correct ?? 0,
          wrongQuestions: bucket?.errors ?? 0,
          weight: sub.weight * 20,
          hours: Number((sec / 3600).toFixed(2)),
          seconds: sec,
          accent: palette.accent,
          surface: palette.surface,
        };
      })
      .filter((item) => item.totalQuestions > 0)
      .sort((a, b) => b.totalQuestions - a.totalQuestions)
      .slice(0, 14);
  }, [workspace.subjects, studySessions, pomMinutesByTopic, workspaceQuestionStats, questionScope]);

  const simuladoChartData = useMemo(() => {
    return [...workspace.simulados]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((s) => ({
        dateLabel: formatShortDatePTBR(s.date),
        title: s.title,
        nota: s.netScore,
        banca: s.banca,
      }));
  }, [workspace.simulados]);

  // Dynamic validation & modality breakdown from stored studySessions
  const historyValidation = useMemo(
    () => computeStudyHistoryValidation(workspace.studySessions ?? []),
    [workspace.studySessions]
  );

  // Aggregate realized study seconds by YYYY-MM-DD with optional subject & modality filters
  const studyTimeline = useMemo(() => {
    const todayISO = getTodayISO();
    const parseLocal = (iso: string): Date => {
      const [y, m, d] = iso.split('-').map(Number);
      return new Date(y, (m || 1) - 1, d || 1);
    };

    const secondsByDate = new Map<string, number>();
    let matchedSessionsCount = 0;

    const addSecondsToDate = (dateISO: string, secs: number) => {
      if (secs <= 0) return;
      secondsByDate.set(dateISO, (secondsByDate.get(dateISO) ?? 0) + secs);
    };

    // 1) Unified study history, including legacy Pomodoro sessions
    for (const s of studySessions) {
      if (hoursModalityFilter !== 'all' && s.modality !== hoursModalityFilter) continue;
      if (
        hoursSubjectFilter !== 'all' &&
        s.subjectId !== hoursSubjectFilter &&
        !s.relatedSubjectIds?.includes(hoursSubjectFilter)
      ) {
        continue;
      }
      addSecondsToDate(s.date, s.durationSeconds);
      matchedSessionsCount++;
    }

    // 3) Completed calendar blocks
    for (const ev of workspace.calendarEvents) {
      if (!ev.completed || ev.type === 'prova') continue;
      const evModality: StudyModality =
        ev.type === 'questoes' ? 'questoes' : ev.type === 'revisao' ? 'revisao' : 'estudo';
      if (hoursModalityFilter !== 'all' && evModality !== hoursModalityFilter) continue;
      if (hoursSubjectFilter !== 'all' && ev.subjectId !== hoursSubjectFilter) continue;
      addSecondsToDate(ev.date, Math.max(0, ev.durationMinutes) * 60);
    }

    // 4) Residual manual topic minutes (only when viewing all or estudo)
    if (hoursModalityFilter === 'all' || hoursModalityFilter === 'estudo') {
      for (const sub of workspace.subjects) {
        if (hoursSubjectFilter !== 'all' && sub.id !== hoursSubjectFilter) continue;
        for (const topic of sub.topics) {
          const pomAlready = pomMinutesByTopic.get(topic.id) ?? 0;
          const residual = Math.max(0, topic.studyMinutes - pomAlready);
          if (residual > 0) {
            const anchorDate =
              topic.dataConclusao ||
              topic.dataInicio ||
              workspace.planningConfig.startDate ||
              todayISO;
            addSecondsToDate(anchorDate, residual * 60);
          }
        }
      }
    }

    if (hoursSubjectFilter === 'all' && hoursModalityFilter === 'all') {
      const offsetMins = workspace.kpiAdjustments?.minutesOffset ?? 0;
      if (offsetMins > 0) {
        addSecondsToDate(todayISO, offsetMins * 60);
      }
    }

    // 1) Dia: últimos 30 dias (ou últimos 30 dias com referência à data mais recente / hoje)
    const dailyData: Array<{
      label: string;
      fullLabel: string;
      horas: number;
      segundos: number;
    }> = [];
    for (let i = 29; i >= 0; i--) {
      const dISO = addDaysISO(todayISO, -i);
      const secs = Math.round(secondsByDate.get(dISO) ?? 0);
      dailyData.push({
        label: i === 0 ? 'Hoje' : formatShortDatePTBR(dISO),
        fullLabel: i === 0 ? `Hoje (${formatDatePTBR(dISO)})` : formatDatePTBR(dISO),
        horas: Number((secs / 3600).toFixed(2)),
        segundos: secs,
      });
    }

    // 2) Semana: últimas 12 semanas (Segunda a Domingo)
    const todayDt = parseLocal(todayISO);
    const dayOfWeek = todayDt.getDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const currentWeekMondayISO = addDaysISO(todayISO, diffToMonday);

    const weeklyData: Array<{
      label: string;
      fullLabel: string;
      horas: number;
      segundos: number;
    }> = [];
    for (let w = 11; w >= 0; w--) {
      const weekStartISO = addDaysISO(currentWeekMondayISO, -w * 7);
      const weekEndISO = addDaysISO(weekStartISO, 6);
      let secs = 0;
      for (let d = 0; d < 7; d++) {
        secs += secondsByDate.get(addDaysISO(weekStartISO, d)) ?? 0;
      }
      secs = Math.round(secs);
      weeklyData.push({
        label: w === 0 ? 'Atual' : formatShortDatePTBR(weekStartISO),
        fullLabel:
          w === 0
            ? `Semana atual (${formatShortDatePTBR(weekStartISO)} – ${formatShortDatePTBR(weekEndISO)})`
            : `${formatDatePTBR(weekStartISO)} a ${formatDatePTBR(weekEndISO)}`,
        horas: Number((secs / 3600).toFixed(2)),
        segundos: secs,
      });
    }

    // 3) Mês: últimos 7 meses (cobrindo Maio–Novembro ou janela móvel)
    const monthNames = [
      'jan',
      'fev',
      'mar',
      'abr',
      'mai',
      'jun',
      'jul',
      'ago',
      'set',
      'out',
      'nov',
      'dez',
    ];
    const monthNamesFull = [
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
    const monthlyMap = new Map<string, number>();
    for (const [dateISO, secs] of secondsByDate.entries()) {
      const ym = dateISO.slice(0, 7);
      monthlyMap.set(ym, (monthlyMap.get(ym) ?? 0) + secs);
    }
    const monthlyData: Array<{
      label: string;
      fullLabel: string;
      horas: number;
      segundos: number;
    }> = [];
    for (let mOffset = 6; mOffset >= 0; mOffset--) {
      const ref = new Date(todayDt.getFullYear(), todayDt.getMonth() - mOffset, 1);
      const ym = `${ref.getFullYear()}-${String(ref.getMonth() + 1).padStart(2, '0')}`;
      const secs = Math.round(monthlyMap.get(ym) ?? 0);
      monthlyData.push({
        label: `${monthNames[ref.getMonth()]}/${String(ref.getFullYear()).slice(-2)}`,
        fullLabel: `${monthNamesFull[ref.getMonth()]} de ${ref.getFullYear()}`,
        horas: Number((secs / 3600).toFixed(2)),
        segundos: secs,
      });
    }

    // 4) Total: evolução acumulada do início até hoje
    const sortedDates = Array.from(secondsByDate.keys()).sort((a, b) => a.localeCompare(b));
    const totalData: Array<{
      label: string;
      fullLabel: string;
      horas: number;
      segundos: number;
    }> = [];
    let runningSecs = 0;
    if (sortedDates.length === 0) {
      totalData.push({
        label: 'Hoje',
        fullLabel: formatDatePTBR(todayISO),
        horas: 0,
        segundos: 0,
      });
    } else {
      for (const dISO of sortedDates) {
        runningSecs += Math.round(secondsByDate.get(dISO) ?? 0);
        totalData.push({
          label: dISO === todayISO ? 'Hoje' : formatShortDatePTBR(dISO),
          fullLabel: `Acumulado até ${formatDatePTBR(dISO)}`,
          horas: Number((runningSecs / 3600).toFixed(2)),
          segundos: runningSecs,
        });
      }
    }

    const totalAllSeconds = Math.round(
      Array.from(secondsByDate.values()).reduce((sum, v) => sum + v, 0)
    );
    const activeDaysCount = sortedDates.length;

    return {
      dailyData,
      weeklyData,
      monthlyData,
      totalData,
      totalAllSeconds,
      activeDaysCount,
      matchedSessionsCount,
      sortedDates,
      secondsByDate,
    };
  }, [
    studySessions,
    pomMinutesByTopic,
    workspace.calendarEvents,
    workspace.subjects,
    workspace.planningConfig.startDate,
    workspace.kpiAdjustments,
    hoursSubjectFilter,
    hoursModalityFilter,
  ]);

  const activeHoursSeries = useMemo(() => {
    if (hoursFilter === 'dia') return studyTimeline.dailyData;
    if (hoursFilter === 'semana') return studyTimeline.weeklyData;
    if (hoursFilter === 'mes') return studyTimeline.monthlyData;
    return studyTimeline.totalData;
  }, [hoursFilter, studyTimeline]);

  const hoursSummary = useMemo(() => {
    if (hoursFilter === 'total') {
      const totalSecs = studyTimeline.totalAllSeconds;
      const activeDays = studyTimeline.activeDaysCount;
      let maxDate = '-';
      let maxSecs = 0;
      for (const [dISO, secs] of studyTimeline.secondsByDate.entries()) {
        if (secs > maxSecs) {
          maxSecs = secs;
          maxDate = formatShortDatePTBR(dISO);
        }
      }
      return {
        periodTotalSecs: totalSecs,
        avgSecs: activeDays > 0 ? Math.round(totalSecs / activeDays) : 0,
        peakSecs: maxSecs,
        peakLabel: maxDate,
        totalCaption: `Total acumulado (${activeDays} dias estudados)`,
        avgCaption: 'Média por dia estudado',
      };
    }

    const series = activeHoursSeries;
    const sumSecs = series.reduce((acc, item) => acc + item.segundos, 0);
    const nonZero = series.filter((item) => item.segundos > 0);
    const avg = nonZero.length > 0 ? Math.round(sumSecs / nonZero.length) : 0;
    const peak = series.reduce(
      (best, curr) => (curr.segundos > best.segundos ? curr : best),
      { label: '-', fullLabel: '-', horas: 0, segundos: 0 }
    );
    const captions: Record<'dia' | 'semana' | 'mes', { total: string; avg: string }> = {
      dia: { total: 'Total nos últimos 30 dias', avg: 'Média nos dias estudados' },
      semana: { total: 'Total nas últimas 12 semanas', avg: 'Média nas semanas ativas' },
      mes: { total: 'Total nos últimos 7 meses', avg: 'Média nos meses ativos' },
    };
    return {
      periodTotalSecs: sumSecs,
      avgSecs: avg,
      peakSecs: peak.segundos,
      peakLabel: peak.label,
      totalCaption: captions[hoursFilter].total,
      avgCaption: captions[hoursFilter].avg,
    };
  }, [hoursFilter, activeHoursSeries, studyTimeline]);

  const handleSimuladoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const totalQ = Math.max(1, Number(simTotal) || 80);
    const correctQ = Math.min(totalQ, Math.max(0, Number(simCorrect) || 0));
    const netScore = Math.round((correctQ / totalQ) * 100);

    onAddSimulado({
      title: simTitle.trim() || `Simulado #${workspace.simulados.length + 1}`,
      banca: simBanca.trim() || 'FGV',
      date: simDate,
      durationMinutes: Math.max(30, Number(simDuration) || 240),
      netScore,
      totalQuestions: totalQ,
      correctQuestions: correctQ,
      bySubject: workspace.subjects.map((sub) => ({
        subjectId: sub.id,
        subjectName: sub.name,
        total: Math.max(5, Math.round(totalQ / Math.max(1, workspace.subjects.length))),
        correct: Math.max(
          2,
          Math.round(correctQ / Math.max(1, workspace.subjects.length))
        ),
      })),
    });

    setSimTitle('');
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportBackup(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-editorial text-3xl font-semibold text-[#3B323A]">
          Raio-X de Alta Performance & Simulados
        </h1>
        <p className="text-sm text-[#7D707B] mt-1">
          Cruzamento entre peso do edital, taxa de acerto, edição de simulados e sessões Pomodoro.
        </p>
      </div>

      <section className="laurea-card p-4 sm:p-6" aria-labelledby="daily-activity-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="daily-activity-title" className="font-editorial text-xl font-semibold text-[#3B323A]">
            Atividades por dia
          </h2>
          <label className="flex items-center gap-2 text-xs font-semibold">
            Data
            <input
              type="date"
              value={activityDate}
              onChange={(event) => setActivityDate(event.target.value)}
              className="rounded-xl border border-[#F3EAEF] bg-white px-3 py-2"
            />
          </label>
        </div>
        {dailyActivities.length ? (
          <ul className="mt-4 divide-y divide-[#F3EAEF]">
            {dailyActivities.map((row) => (
              <li key={row.id} className="grid gap-1 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-4">
                <div className="min-w-0 break-words">
                  <p className="font-semibold">{row.type} · {row.subject}</p>
                  {row.detail && <p className="text-xs text-[#7D707B]">{row.detail}</p>}
                </div>
                <p className="flex flex-wrap gap-x-3 text-xs text-[#7D707B]">
                  <span>{row.time ?? 'Sem horário'}</span>
                  {row.seconds !== undefined && <span>{formatSecondsToHMS(row.seconds)}</span>}
                  <span>{row.status}</span>
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-[#7D707B]">
            {activityDate ? 'Nenhuma atividade registrada nesta data.' : 'Selecione uma data.'}
          </p>
        )}
      </section>

      {/* Top 5 Topics */}
      <section className="laurea-card p-6">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#F3EAEF]">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[#3B323A] flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[#EC4899]" />
              Top 5 Tópicos que Exigem Maior Atenção
            </h2>
            <p className="text-xs text-[#7D707B] mt-0.5">
              Priorização algorítmica combinando menor taxa de acerto + maior peso no edital + alertas SRS.
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          {top5AttentionTopics.length === 0 ? (
            <p className="text-xs text-[#7D707B]">
              Registre baterias de questões nos tópicos para ativar o ranking de prioridade.
            </p>
          ) : (
            top5AttentionTopics.map(({ subject, topic, attention }, idx) => (
              <div
                key={topic.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="tabular-nums font-bold text-[#3B323A]">0{idx + 1}.</span>
                    <span
                      className="font-semibold"
                      style={{ color: getThemePalette(subject.color).accent }}
                    >
                      {subject.name}
                    </span>
                    <span className="text-[#7D707B]">· Peso {subject.weight}/5</span>
                    <span
                      className="rounded-md px-2 py-0.5 font-semibold"
                      style={{ backgroundColor: attention.surface, color: attention.textColor }}
                    >
                      {attention.label} {attention.accuracy !== null ? `(${attention.accuracy}%)` : ''}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[#3B323A] mt-1">{topic.title}</p>
                </div>

                <button
                  type="button"
                  onClick={() => onStartStudy(subject.id, topic.id, '25/5')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#3B323A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#524650] shrink-0 cursor-pointer self-start sm:self-auto"
                >
                  <Play className="h-3 w-3 fill-current" /> Reforçar Agora
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Study Hours Chart with Dia / Semana / Mês / Total + Subject & Modality filters */}
      <section className="laurea-card p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[#3B323A] flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#9333EA]" />
              Horas de Estudos Realizadas
            </h2>
            <p className="text-xs text-[#7D707B] mt-0.5">
              Cálculo dinâmico das {studyTimeline.matchedSessionsCount} sessões registradas,
              Pomodoros e blocos concluídos ({studyTimeline.activeDaysCount} dias estudados)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={hoursSubjectFilter}
              onChange={(e) => setHoursSubjectFilter(e.target.value)}
              aria-label="Filtrar horas por disciplina"
              className="rounded-full border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-1.5 text-xs font-medium text-[#3B323A]"
            >
              <option value="all">Todas as disciplinas</option>
              {workspace.subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>

            <select
              value={hoursModalityFilter}
              onChange={(e) => setHoursModalityFilter(e.target.value as StudyModality | 'all')}
              aria-label="Filtrar horas por modalidade"
              className="rounded-full border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-1.5 text-xs font-medium text-[#3B323A]"
            >
              <option value="all">Todas as modalidades</option>
              <option value="estudo">Estudo por disciplina</option>
              <option value="questoes">Questões</option>
              <option value="revisao">Revisão</option>
              <option value="discursiva">Discursiva</option>
            </select>

            <div
              role="tablist"
              aria-label="Filtro de período das horas estudadas"
              className="inline-flex items-center rounded-full border border-[#F3EAEF] bg-[#FFFDFB] p-1"
            >
              {(
                [
                  { id: 'dia', label: 'Dia' },
                  { id: 'semana', label: 'Semana' },
                  { id: 'mes', label: 'Mês' },
                  { id: 'total', label: 'Total' },
                ] as const
              ).map((opt) => {
                const active = hoursFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setHoursFilter(opt.id)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-[#3B323A] text-white'
                        : 'text-[#7D707B] hover:text-[#3B323A]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Period KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] px-4 py-3">
            <p className="text-[11px] font-medium text-[#7D707B]">{hoursSummary.totalCaption}</p>
            <p className="mt-1 font-editorial text-2xl font-semibold text-[#9333EA] tabular-nums">
              {formatSecondsToHMS(hoursSummary.periodTotalSecs)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] px-4 py-3">
            <p className="text-[11px] font-medium text-[#7D707B]">{hoursSummary.avgCaption}</p>
            <p className="mt-1 font-editorial text-2xl font-semibold text-[#3B323A] tabular-nums">
              {formatSecondsToHMS(hoursSummary.avgSecs)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] px-4 py-3">
            <p className="text-[11px] font-medium text-[#7D707B]">
              Melhor marca ({hoursSummary.peakLabel})
            </p>
            <p className="mt-1 font-editorial text-2xl font-semibold text-[#EC4899] tabular-nums">
              {formatSecondsToHMS(hoursSummary.peakSecs)}
            </p>
          </div>
        </div>

        {/* Chart Area */}
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {hoursFilter === 'total' ? (
              <AreaChart
                data={activeHoursSeries}
                margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="laureaLavenderHoursGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#9333EA" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#F3E8FF" stopOpacity={0.05} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#F3EAEF" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#7D707B' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#7D707B' }}
                  tickFormatter={(v) => `${v}h`}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '14px',
                    border: '1px solid #F3EAEF',
                    fontSize: '12px',
                  }}
                  labelFormatter={(_, payload) =>
                    (payload?.[0]?.payload as { fullLabel?: string } | undefined)?.fullLabel ?? ''
                  }
                  formatter={(_value, _name, props) => {
                    const secs = (props?.payload as { segundos?: number } | undefined)?.segundos ?? 0;
                    return [formatSecondsToHMS(secs), 'Acumulado'];
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="horas"
                  name="Horas Acumuladas"
                  stroke="#9333EA"
                  strokeWidth={2.5}
                  fill="url(#laureaLavenderHoursGrad)"
                />
              </AreaChart>
            ) : (
              <BarChart
                data={activeHoursSeries}
                margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#F3EAEF" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#7D707B' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#7D707B' }}
                  tickFormatter={(v) => `${v}h`}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '14px',
                    border: '1px solid #F3EAEF',
                    fontSize: '12px',
                  }}
                  labelFormatter={(_, payload) =>
                    (payload?.[0]?.payload as { fullLabel?: string } | undefined)?.fullLabel ?? ''
                  }
                  formatter={(_value, _name, props) => {
                    const secs = (props?.payload as { segundos?: number } | undefined)?.segundos ?? 0;
                    return [formatSecondsToHMS(secs), 'Tempo estudado'];
                  }}
                />
                <Bar dataKey="horas" name="Horas" radius={[10, 10, 0, 0]} fill="#9333EA">
                  {activeHoursSeries.map((entry, idx) => (
                    <Cell
                      key={`hour_bar_${idx}`}
                      fill={
                        idx === activeHoursSeries.length - 1
                          ? '#EC4899'
                          : entry.segundos > 0
                            ? '#9333EA'
                            : '#F3EAEF'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>

        {/* Modality & Subject Distribution */}
        {historyValidation.totalActivities > 0 && (
          <div className="border-t border-[#F3EAEF] pt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#3B323A]">
                Distribuição por Modalidade & Conferência Dinâmica
              </p>
              <button
                type="button"
                onClick={() => setShowValidationBreakdown((prev) => !prev)}
                className="text-xs font-semibold text-[#EC4899] hover:underline cursor-pointer"
              >
                {showValidationBreakdown
                  ? 'Ocultar detalhamento completo'
                  : 'Ver tabela completa (Mês e Categorias)'}
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {historyValidation.byModality.map((mod) => {
                const pct =
                  historyValidation.totalSeconds > 0
                    ? Math.round((mod.totalSeconds / historyValidation.totalSeconds) * 100)
                    : 0;
                return (
                  <div
                    key={mod.modality}
                    className="rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-3.5"
                  >
                    <div className="flex items-center justify-between text-[11px] text-[#7D707B]">
                      <span className="font-semibold text-[#3B323A]">{mod.label}</span>
                      <span className="tabular-nums">{pct}%</span>
                    </div>
                    <p className="mt-1 font-editorial text-xl font-semibold text-[#9333EA] tabular-nums">
                      {formatSecondsToHMS(mod.totalSeconds)}
                    </p>
                    <p className="text-[11px] text-[#7D707B] tabular-nums">
                      {mod.activitiesCount}{' '}
                      {mod.activitiesCount === 1 ? 'atividade' : 'atividades'}
                    </p>
                  </div>
                );
              })}
            </div>

            {showValidationBreakdown && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
                <div className="rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-4">
                  <p className="text-xs font-semibold text-[#3B323A] mb-2.5">
                    Distribuição Mensal (Sessões Armazenadas)
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-[#F3EAEF] text-[#7D707B]">
                          <th className="py-1.5 text-left font-semibold">Mês</th>
                          <th className="py-1.5 text-right font-semibold">Duração</th>
                          <th className="py-1.5 text-right font-semibold">Dias</th>
                          <th className="py-1.5 text-right font-semibold">Ativ.</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3EAEF]">
                        {historyValidation.byMonth.map((m) => (
                          <tr key={m.monthKey}>
                            <td className="py-1.5 font-medium text-[#3B323A]">{m.label}</td>
                            <td className="py-1.5 text-right tabular-nums text-[#3B323A]">
                              {formatSecondsToHMS(m.totalSeconds)}
                            </td>
                            <td className="py-1.5 text-right tabular-nums text-[#7D707B]">
                              {m.studyDays}
                            </td>
                            <td className="py-1.5 text-right tabular-nums text-[#7D707B]">
                              {m.activitiesCount}
                            </td>
                          </tr>
                        ))}
                        <tr className="font-bold text-[#3B323A] bg-[#FCE7F3]/35">
                          <td className="py-2">Total</td>
                          <td className="py-2 text-right tabular-nums">
                            {formatSecondsToHMS(historyValidation.totalSeconds)}
                          </td>
                          <td className="py-2 text-right tabular-nums">
                            {historyValidation.uniqueStudyDays}
                          </td>
                          <td className="py-2 text-right tabular-nums">
                            {historyValidation.totalActivities}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-4">
                  <p className="text-xs font-semibold text-[#3B323A] mb-2.5">
                    Distribuição por Categoria Original
                  </p>
                  <div className="max-h-64 overflow-y-auto pr-1">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-[#F3EAEF] text-[#7D707B]">
                          <th className="py-1.5 text-left font-semibold">Categoria</th>
                          <th className="py-1.5 text-right font-semibold">Duração</th>
                          <th className="py-1.5 text-right font-semibold">Ativ.</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3EAEF]">
                        {historyValidation.byOriginalCategory.map((c) => (
                          <tr key={c.category}>
                            <td className="py-1.5 font-medium text-[#3B323A]">{c.category}</td>
                            <td className="py-1.5 text-right tabular-nums text-[#3B323A]">
                              {formatSecondsToHMS(c.totalSeconds)}
                            </td>
                            <td className="py-1.5 text-right tabular-nums text-[#7D707B]">
                              {c.activitiesCount}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Compact per-subject total breakdown when in Total filter */}
        {hoursFilter === 'total' && subjectChartData.length > 0 && (
          <div className="border-t border-[#F3EAEF] pt-4">
            <p className="text-xs font-semibold text-[#3B323A] mb-2.5">
              Distribuição total por disciplina (estudo direto)
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {subjectChartData.map((sub) => (
                <div
                  key={sub.fullName}
                  className="rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2"
                >
                  <p className="text-[11px] font-semibold truncate" style={{ color: sub.accent }}>
                    {sub.name}
                  </p>
                  <p className="text-sm font-bold text-[#3B323A] tabular-nums mt-0.5">
                    {formatSecondsToHMS(sub.seconds)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Recharts Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="laurea-card p-6">
          <h2 className="font-editorial text-xl font-semibold text-[#3B323A]">
            Evolução nos Simulados (Nota Líquida %)
          </h2>
          <p className="text-xs text-[#7D707B] mb-4">
            Acompanhamento longitudinal de desempenho em provas completas
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={simuladoChartData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="laureaPinkGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#EC4899" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#FCE7F3" stopOpacity={0.05} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#F3EAEF" />
                <XAxis dataKey="dateLabel" tick={{ fontSize: 11, fill: '#7D707B' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#7D707B' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '14px',
                    border: '1px solid #F3EAEF',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="nota"
                  name="Nota (%)"
                  stroke="#EC4899"
                  strokeWidth={2.5}
                  fill="url(#laureaPinkGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="laurea-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-editorial text-xl font-semibold text-[#3B323A]">
                Taxa de Acerto por Disciplina (%)
              </h2>
              <p className="text-xs text-[#7D707B]">
                Principais matérias por volume de questões ({questionScope === 'acumulado' ? 'Acumulado' : questionScope === 'historico' ? 'Histórico Importado' : 'Pós-Migração'})
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={subjectChartData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F3EAEF" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#7D707B' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#7D707B' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '14px',
                    border: '1px solid #F3EAEF',
                    fontSize: '12px',
                  }}
                  labelFormatter={(_, payload) =>
                    (payload?.[0]?.payload as { fullName?: string } | undefined)?.fullName ?? ''
                  }
                  formatter={(value, _name, props) => {
                    const p = props?.payload as
                      | { totalQuestions?: number; correctQuestions?: number; wrongQuestions?: number }
                      | undefined;
                    return [
                      `${formatPct2(Number(value))} (${formatIntPTBR(p?.correctQuestions ?? 0)}✓ / ${formatIntPTBR(p?.wrongQuestions ?? 0)}✕ em ${formatIntPTBR(p?.totalQuestions ?? 0)} q.)`,
                      'Aproveitamento',
                    ];
                  }}
                />
                <Bar dataKey="accuracy" name="Acerto (%)" radius={[10, 10, 0, 0]}>
                  {subjectChartData.map((entry, idx) => (
                    <Cell key={`cell_${idx}`} fill={entry.accent} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Consolidated Question Performance & Rankings */}
      <section className="laurea-card p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#F3EAEF]">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[#3B323A]">
              Desempenho Consolidado em Questões & Rankings
            </h2>
            <p className="text-xs text-[#7D707B] mt-0.5">
              Cálculo ponderado pelo total de questões resolvidas, preservando a separação entre saldo histórico importado e novas baterias pós-migração.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Escopo das estatísticas de questões"
            className="inline-flex items-center rounded-full border border-[#F3EAEF] bg-[#FFFDFB] p-1 self-start"
          >
            {(
              [
                { id: 'acumulado', label: 'Acumulado Total' },
                { id: 'historico', label: 'Histórico Importado' },
                { id: 'sistema', label: 'Pós-Migração' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={questionScope === opt.id}
                onClick={() => setQuestionScope(opt.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  questionScope === opt.id
                    ? 'bg-[#3B323A] text-white'
                    : 'text-[#7D707B] hover:text-[#3B323A]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* 4 Summary KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-4">
            <p className="text-[11px] font-medium text-[#7D707B]">Total de Questões</p>
            <p className="mt-1 font-editorial text-2xl font-semibold text-[#3B323A] tabular-nums">
              {formatIntPTBR(activeScopeTotals.total)}
            </p>
            <p className="text-[11px] text-[#7D707B] tabular-nums mt-0.5">
              {sortedDisciplineTable.length} disciplina(s) com registro
            </p>
          </div>
          <div className="rounded-2xl border border-[#BBF7D0] bg-[#DCFCE7]/35 p-4">
            <p className="text-[11px] font-medium text-[#065F46]">Total de Acertos</p>
            <p className="mt-1 font-editorial text-2xl font-semibold text-[#065F46] tabular-nums">
              {formatIntPTBR(activeScopeTotals.correct)}
            </p>
            <p className="text-[11px] text-[#065F46]/80 tabular-nums mt-0.5">
              Aproveitamento: {formatPct2(activeScopeTotals.accuracyPct, '0,00%')}
            </p>
          </div>
          <div className="rounded-2xl border border-[#FBCFE8] bg-[#FCE7F3]/40 p-4">
            <p className="text-[11px] font-medium text-[#9D174D]">Total de Erros</p>
            <p className="mt-1 font-editorial text-2xl font-semibold text-[#9D174D] tabular-nums">
              {formatIntPTBR(activeScopeTotals.errors)}
            </p>
            <p className="text-[11px] text-[#9D174D]/80 tabular-nums mt-0.5">
              Percentual de erros: {formatPct2(activeScopeTotals.errorPct, '0,00%')}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E9D5FF] bg-[#F3E8FF]/45 p-4">
            <p className="text-[11px] font-medium text-[#581C87]">Aproveitamento Ponderado</p>
            <p className="mt-1 font-editorial text-2xl font-semibold text-[#9333EA] tabular-nums">
              {formatPct2(activeScopeTotals.accuracyPct, '0,00%')}
            </p>
            <p className="text-[11px] text-[#581C87]/80 tabular-nums mt-0.5">
              Hist: {formatIntPTBR(workspaceQuestionStats.imported.total)} · Pós-migração: +{formatIntPTBR(workspaceQuestionStats.system.total)}
            </p>
          </div>
        </div>

        {/* 3 Rankings: Melhor Aproveitamento, Mais Erros, Maior Dificuldade */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#065F46]">
              Ranking de Desempenho (Maior Acerto)
            </h3>
            {topPerformanceRanking.length === 0 ? (
              <p className="text-xs text-[#7D707B]">Sem questões neste escopo.</p>
            ) : (
              <div className="space-y-2">
                {topPerformanceRanking.map((item, i) => (
                  <div
                    key={item.subject.id}
                    className="flex items-center justify-between gap-2 text-xs py-1 border-b border-[#F3EAEF] last:border-b-0"
                  >
                    <span className="truncate text-[#3B323A] font-medium">
                      <span className="text-[#7D707B] tabular-nums mr-1.5">{i + 1}.</span>
                      {item.subject.name}
                    </span>
                    <span className="shrink-0 tabular-nums font-semibold text-[#065F46]">
                      {formatPct2(item.accuracyPct)} ({formatIntPTBR(item.total)})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9D174D]">
              Ranking de Erros (Volume Absoluto)
            </h3>
            {topErrorVolumeRanking.length === 0 ? (
              <p className="text-xs text-[#7D707B]">Nenhum erro registrado neste escopo.</p>
            ) : (
              <div className="space-y-2">
                {topErrorVolumeRanking.map((item, i) => (
                  <div
                    key={item.subject.id}
                    className="flex items-center justify-between gap-2 text-xs py-1 border-b border-[#F3EAEF] last:border-b-0"
                  >
                    <span className="truncate text-[#3B323A] font-medium">
                      <span className="text-[#7D707B] tabular-nums mr-1.5">{i + 1}.</span>
                      {item.subject.name}
                    </span>
                    <span className="shrink-0 tabular-nums font-semibold text-[#9D174D]">
                      {formatIntPTBR(item.errors)} erros ({formatPct2(item.errorPct)})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9A3412]">
              Disciplinas com Maior Dificuldade
            </h3>
            {hardestDisciplinesRanking.length === 0 ? (
              <p className="text-xs text-[#7D707B]">Sem questões neste escopo.</p>
            ) : (
              <div className="space-y-2">
                {hardestDisciplinesRanking.map((item, i) => (
                  <div
                    key={item.subject.id}
                    className="flex items-center justify-between gap-2 text-xs py-1 border-b border-[#F3EAEF] last:border-b-0"
                  >
                    <span className="truncate text-[#3B323A] font-medium">
                      <span className="text-[#7D707B] tabular-nums mr-1.5">{i + 1}.</span>
                      {item.subject.name}
                    </span>
                    <span className="shrink-0 tabular-nums font-semibold text-[#9A3412]">
                      {formatPct2(item.accuracyPct)} · {formatIntPTBR(item.errors)}✕/{formatIntPTBR(item.total)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Full Discipline Breakdown Table */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7D707B]">
              Distribuição Integral por Disciplina ({sortedDisciplineTable.length})
            </h3>
            <div className="inline-flex items-center gap-1.5 text-xs">
              <span className="text-[#7D707B]">Ordenar:</span>
              {(
                [
                  { id: 'volume', label: 'Questões' },
                  { id: 'accuracy', label: 'Aproveitamento' },
                  { id: 'errors', label: 'Erros' },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setQuestionRankSort(s.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                    questionRankSort === s.id
                      ? 'bg-[#3B323A] text-white'
                      : 'border border-[#F3EAEF] bg-white text-[#7D707B]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto max-h-96 overflow-y-auto rounded-2xl border border-[#F3EAEF]">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[#FFFDFB] border-b border-[#F3EAEF] text-[#7D707B]">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">Disciplina</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Histórico</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Pós-Migração</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Acumulado</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Acertos</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Erros</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Aproveitamento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3EAEF] bg-white">
                {sortedDisciplineTable.map((row) => {
                  const b = row.breakdown!;
                  return (
                    <tr key={row.subject.id} className="hover:bg-[#FFFDFB]">
                      <td className="py-2 px-3 font-medium text-[#3B323A]">
                        <span
                          className="inline-block h-2 w-2 rounded-full mr-2"
                          style={{ backgroundColor: row.palette.accent }}
                        />
                        {row.subject.name}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums text-[#7D707B]">
                        {b.imported.total > 0
                          ? `${formatIntPTBR(b.imported.total)} (${formatPct2(b.imported.accuracyPct)})`
                          : '—'}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums text-[#7D707B]">
                        {b.system.total > 0
                          ? `+${formatIntPTBR(b.system.total)} (${formatPct2(b.system.accuracyPct)})`
                          : '—'}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums font-semibold text-[#3B323A]">
                        {formatIntPTBR(row.total)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums text-[#065F46]">
                        {formatIntPTBR(row.correct)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums text-[#9D174D]">
                        {formatIntPTBR(row.errors)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums font-bold text-[#3B323A]">
                        {formatPct2(row.accuracyPct)}
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-[#FCE7F3]/35 font-bold text-[#3B323A]">
                  <td className="py-2.5 px-3">TOTAL PONDERADO</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">
                    {formatIntPTBR(workspaceQuestionStats.imported.total)} ({formatPct2(workspaceQuestionStats.imported.accuracyPct, '0,00%')})
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">
                    {workspaceQuestionStats.system.total > 0
                      ? `+${formatIntPTBR(workspaceQuestionStats.system.total)} (${formatPct2(workspaceQuestionStats.system.accuracyPct)})`
                      : '0'}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">
                    {formatIntPTBR(activeScopeTotals.total)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-[#065F46]">
                    {formatIntPTBR(activeScopeTotals.correct)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-[#9D174D]">
                    {formatIntPTBR(activeScopeTotals.errors)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">
                    {formatPct2(activeScopeTotals.accuracyPct, '0,00%')}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Simulados Registry + Pomodoro Database Log Summary */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 laurea-card p-6">
          <h2 className="font-editorial text-xl font-semibold text-[#3B323A] flex items-center gap-2">
            <Award className="h-4 w-4 text-[#9333EA]" />
            Registro de Simulados Completos
          </h2>

          {isAdmin ? (
            <form
              onSubmit={handleSimuladoSubmit}
              className="mt-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5 pb-5 border-b border-[#F3EAEF]"
            >
              <input
                type="text"
                value={simTitle}
                onChange={(e) => setSimTitle(e.target.value)}
                placeholder="Nome do Simulado"
                className="col-span-2 rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={simBanca}
                onChange={(e) => setSimBanca(e.target.value)}
                placeholder="Banca"
                className="rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-xs"
              />
              <input
                type="date"
                value={simDate}
                onChange={(e) => setSimDate(e.target.value)}
                className="tabular-nums rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-2.5 py-2 text-xs"
              />
              <div className="flex gap-1.5 col-span-2">
                <input
                  type="number"
                  min={1}
                  value={simTotal}
                  onChange={(e) => setSimTotal(Number(e.target.value) || 80)}
                  placeholder="Total"
                  title="Total de questões"
                  className="tabular-nums w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-2.5 py-2 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  value={simCorrect}
                  onChange={(e) => setSimCorrect(Number(e.target.value) || 0)}
                  placeholder="Acertos"
                  title="Acertos"
                  className="tabular-nums w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-2.5 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-xl bg-[#3B323A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#524650] cursor-pointer shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" /> Salvar
                </button>
              </div>
            </form>
          ) : (
            <p className="mt-3 pb-3 text-xs text-[#7D707B] italic border-b border-[#F3EAEF]">
              Modo Visualização: Apenas administradores podem registrar novos simulados.
            </p>
          )}

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#F3EAEF] text-[#7D707B]">
                  <th className="py-2 pr-3 font-semibold">Data</th>
                  <th className="py-2 pr-3 font-semibold">Simulado</th>
                  <th className="py-2 pr-3 font-semibold">Banca</th>
                  <th className="py-2 pr-3 font-semibold text-right">Acertos / Erros</th>
                  <th className="py-2 pr-3 font-semibold text-right">Nota</th>
                  <th className="py-2 font-semibold text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3EAEF]">
                {[...workspace.simulados]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((sim) => {
                    const errs = Math.max(0, sim.totalQuestions - sim.correctQuestions);
                    return (
                      <tr key={sim.id}>
                        <td className="py-2.5 pr-3 tabular-nums text-[#7D707B]">
                          {formatDatePTBR(sim.date)}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-[#3B323A]">{sim.title}</td>
                        <td className="py-2.5 pr-3 text-[#7D707B]">{sim.banca}</td>
                        <td className="py-2.5 pr-3 text-right tabular-nums text-[#7D707B]">
                          {sim.correctQuestions}✓ / {errs}✕
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums font-bold text-[#EC4899]">
                          {sim.netScore}%
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          {isAdmin ? (
                            <>
                              <button
                                type="button"
                                onClick={() => setEditingSim(sim)}
                                aria-label={`Editar ${sim.title}`}
                                className="inline-flex p-1 text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteSimulado(sim.id)}
                                aria-label={`Excluir ${sim.title}`}
                                className="inline-flex p-1 text-[#7D707B] hover:text-[#EC4899] cursor-pointer ml-1"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          ) : (
                            <span className="text-[#A89CA6]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pomodoro Time Log & Backup Portability */}
        <div className="lg:col-span-5 space-y-6">
          <div className="laurea-card p-6">
            <h2 className="font-editorial text-xl font-semibold text-[#3B323A] flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#EC4899]" />
              Histórico de Sessões Pomodoro
            </h2>
            <p className="text-xs text-[#7D707B] mt-0.5 mb-3">
              Sessões salvas no banco de dados local ({pomodoroSessions.length} registros)
            </p>
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {pomodoroSessions.slice(0, 12).map((sess) => (
                <div
                  key={sess.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#3B323A] truncate">{sess.subjectName}</p>
                    <p className="text-[11px] text-[#7D707B] truncate">
                      {sess.topicTitle || 'Estudo Geral'} · Ciclo {sess.mode}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="tabular-nums font-bold text-[#10B981]">
                      +{formatMinutesToHours(sess.focusMinutes)}
                    </span>
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSession(sess);
                            setEditSessMins(sess.focusMinutes);
                            setEditSessNotes(sess.notes ?? '');
                          }}
                          aria-label="Editar sessão Pomodoro"
                          className="text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePomodoroSession(sess.id)}
                          aria-label="Excluir sessão Pomodoro"
                          className="text-[#7D707B] hover:text-[#EC4899] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="laurea-card p-6">
            <h2 className="font-editorial text-xl font-semibold text-[#3B323A]">
              Backup & Portabilidade (JSON)
            </h2>
            <p className="text-xs text-[#7D707B] mt-1">
              Exporte todo o seu histórico, caderno de erros, revisões e simulados ou restaure um
              backup anterior.
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={onExportBackup}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#3B323A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#524650] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> Exportar Dados (JSON)
              </button>

              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#F3EAEF] bg-white px-4 py-2 text-xs font-semibold text-[#3B323A] hover:bg-[#F9F4F7] cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" /> Restaurar Backup
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json"
                    onChange={handleFileImport}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={onResetSeed}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#FBCFE8] bg-[#FCE7F3]/50 px-4 py-2 text-xs font-semibold text-[#9D174D] hover:bg-[#FCE7F3] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Restaurar Exemplo Inicial
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Edit Simulado Modal */}
      {editingSim && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B323A]/30 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const safeTot = Math.max(1, editingSim.totalQuestions);
              const safeCor = Math.min(safeTot, Math.max(0, editingSim.correctQuestions));
              onUpdateSimulado(editingSim.id, {
                title: editingSim.title,
                banca: editingSim.banca,
                date: editingSim.date,
                totalQuestions: safeTot,
                correctQuestions: safeCor,
                netScore: Math.round((safeCor / safeTot) * 100),
              });
              setEditingSim(null);
            }}
            className="w-full max-w-md rounded-[24px] border border-[#F3EAEF] bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#F3EAEF]">
              <h3 className="font-editorial text-xl font-semibold text-[#3B323A]">
                Editar Simulado
              </h3>
              <button
                type="button"
                onClick={() => setEditingSim(null)}
                className="p-1 text-[#7D707B] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#7D707B] mb-1">Nome</label>
              <input
                type="text"
                value={editingSim.title}
                onChange={(e) => setEditingSim({ ...editingSim, title: e.target.value })}
                className="w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-sm font-semibold"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#7D707B] mb-1">Banca</label>
                <input
                  type="text"
                  value={editingSim.banca}
                  onChange={(e) => setEditingSim({ ...editingSim, banca: e.target.value })}
                  className="w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#7D707B] mb-1">Data</label>
                <input
                  type="date"
                  value={editingSim.date}
                  onChange={(e) => setEditingSim({ ...editingSim, date: e.target.value })}
                  className="tabular-nums w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-[#7D707B] mb-1">Total</label>
                <input
                  type="number"
                  min={1}
                  value={editingSim.totalQuestions}
                  onChange={(e) => {
                    const tot = Math.max(1, Number(e.target.value) || 1);
                    setEditingSim({
                      ...editingSim,
                      totalQuestions: tot,
                      correctQuestions: Math.min(tot, editingSim.correctQuestions),
                    });
                  }}
                  className="tabular-nums w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#065F46] mb-1">Acertos</label>
                <input
                  type="number"
                  min={0}
                  value={editingSim.correctQuestions}
                  onChange={(e) => {
                    const cor = Math.max(0, Number(e.target.value) || 0);
                    setEditingSim({
                      ...editingSim,
                      correctQuestions: cor,
                      totalQuestions: Math.max(editingSim.totalQuestions, cor),
                    });
                  }}
                  className="tabular-nums w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-xs font-semibold text-[#065F46]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#9D174D] mb-1">Erros</label>
                <input
                  type="number"
                  min={0}
                  value={Math.max(0, editingSim.totalQuestions - editingSim.correctQuestions)}
                  onChange={(e) => {
                    const errs = Math.max(0, Number(e.target.value) || 0);
                    setEditingSim({
                      ...editingSim,
                      totalQuestions: editingSim.correctQuestions + errs,
                    });
                  }}
                  className="tabular-nums w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-xs font-semibold text-[#9D174D]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingSim(null)}
                className="rounded-full border border-[#F3EAEF] px-4 py-2 text-xs font-semibold text-[#7D707B] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-full bg-[#3B323A] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Salvar Simulado
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Pomodoro Session Modal */}
      {editingSession && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B323A]/30 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onUpdatePomodoroSession(editingSession.id, {
                focusMinutes: Math.max(1, editSessMins),
                notes: editSessNotes,
              });
              setEditingSession(null);
            }}
            className="w-full max-w-md rounded-[24px] border border-[#F3EAEF] bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#F3EAEF]">
              <h3 className="font-editorial text-xl font-semibold text-[#3B323A]">
                Editar Sessão Pomodoro
              </h3>
              <button
                type="button"
                onClick={() => setEditingSession(null)}
                className="p-1 text-[#7D707B] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs font-semibold text-[#9333EA]">
              {editingSession.subjectName}
              {editingSession.topicTitle ? ` · ${editingSession.topicTitle}` : ''}
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#7D707B] mb-1">
                Minutos Focados
              </label>
              <input
                type="number"
                min={1}
                max={360}
                value={editSessMins}
                onChange={(e) => setEditSessMins(Math.max(1, Number(e.target.value) || 1))}
                className="tabular-nums w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#7D707B] mb-1">Anotações</label>
              <input
                type="text"
                value={editSessNotes}
                onChange={(e) => setEditSessNotes(e.target.value)}
                className="w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingSession(null)}
                className="rounded-full border border-[#F3EAEF] px-4 py-2 text-xs font-semibold text-[#7D707B] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-full bg-[#3B323A] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Salvar Sessão
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
