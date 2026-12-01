import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bookmark,
  Check,
  FilePlus2,
  Scale,
  Landmark,
  Play,
  ChevronDown,
  ChevronUp,
  Plus,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Sparkles,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import {
  DifficultyLevel,
  ErrorNotebook,
  PastelTheme,
  Subject,
  Topic,
  TopicPillars,
  TopicStatus,
  WorkspaceState,
} from '../types';
import { getTodayISO, addDaysISO } from '../data/seedData';
import {
  PASTEL_ORDER,
  formatDatePTBR,
  formatSecondsToHMS,
  getThemePalette,
  getTopicAttention,
} from '../utils/theme';
import { getSubjectRealizedSeconds, getTopicRealizedSeconds } from '../utils/studyStats';
import {
  computeWorkspaceQuestionStats,
  formatIntPTBR,
  formatPct2,
  getSubjectQuestionStats,
} from '../utils/questionStats';
import { PomodoroMode } from './PomodoroTimerModal';
import { getDeduplicatedSubjects, normalizeSrsCycles } from '../utils/editalEngine';

export type UnifiedEditalSubTab = 'disciplinas' | 'edital' | 'srs';

interface SubjectsViewProps {
  workspace: WorkspaceState;
  selectedSubjectId: string;
  onSelectSubject: (id: string) => void;
  subTab: UnifiedEditalSubTab;
  onChangeSubTab: (tab: UnifiedEditalSubTab) => void;
  onUpdateSubject: (
    subjectId: string,
    patch: Partial<Pick<Subject, 'name' | 'weight' | 'difficulty' | 'color'>>
  ) => void;
  onAddSubject: (name: string, weight: number, difficulty: DifficultyLevel, color: PastelTheme) => void;
  onDeleteSubject: (subjectId: string) => void;
  onUpdateTopicStatus: (subjectId: string, topicId: string, status: TopicStatus) => void;
  onUpdateTopicDetails: (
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
  ) => void;
  onDeleteTopic: (subjectId: string, topicId: string) => void;
  onTogglePillar: (subjectId: string, topicId: string, pillar: keyof TopicPillars) => void;
  onLogQuestions: (subjectId: string, topicId: string, total: number, correct: number) => void;
  onUpdateErrorNotebook: (subjectId: string, topicId: string, notebook: ErrorNotebook) => void;
  onAddTopic: (subjectId: string, title: string) => void;
  onStartStudy: (subjectId: string, topicId?: string, mode?: PomodoroMode) => void;
  onCompleteSRSReview: (
    subjectId: string,
    topicId: string,
    questionsTotal: number,
    questionsCorrect: number
  ) => void;
  onUpdateSRSCycles: (cycles: number[]) => void;
  onUpdateScratchpad: (content: string) => void;
  onAddScratchpadSnippet: (tag: string, text: string) => void;
  onUpdateScratchpadSnippet: (id: string, tag: string, text: string) => void;
  onDeleteScratchpadSnippet: (id: string) => void;
  onSelectActiveEdital: (editalId: string) => void;
  onDeleteEdital: (editalId: string) => void;
  onOpenImporter: () => void;
  isAdmin?: boolean;
}

const LEGAL_TAGS = ['Súmula', 'Art. de Lei', 'Informativo STF/STJ', 'Pegadinha'];

export const SubjectsView: React.FC<SubjectsViewProps> = ({
  workspace,
  selectedSubjectId,
  onSelectSubject,
  subTab,
  onChangeSubTab,
  onUpdateSubject,
  onAddSubject,
  onDeleteSubject,
  onUpdateTopicStatus,
  onUpdateTopicDetails,
  onDeleteTopic,
  onTogglePillar,
  onLogQuestions,
  onUpdateErrorNotebook,
  onAddTopic,
  onStartStudy,
  onCompleteSRSReview,
  onUpdateSRSCycles,
  onUpdateScratchpad,
  onAddScratchpadSnippet,
  onUpdateScratchpadSnippet,
  onDeleteScratchpadSnippet,
  onSelectActiveEdital,
  onDeleteEdital,
  onOpenImporter,
  isAdmin = true,
}) => {
  const today = getTodayISO();
  const activeSubject: Subject | undefined =
    workspace.subjects.find((s) => s.id === selectedSubjectId) ?? workspace.subjects[0];

  // Edital scope & filter state
  const editais = workspace.editais ?? [];
  const activeEdital = useMemo(() => {
    if (!workspace.activeEditalId || workspace.activeEditalId === 'all') return null;
    return editais.find((e) => e.id === workspace.activeEditalId) ?? null;
  }, [editais, workspace.activeEditalId]);

  const [studyStatusFilter, setStudyStatusFilter] = useState<'all' | 'falta' | 'estudados'>('all');

  // Lei Seca & Súmulas state
  const [selectedTag, setSelectedTag] = useState(LEGAL_TAGS[0]);
  const [quickSnippet, setQuickSnippet] = useState('');
  const [editingSnippetId, setEditingSnippetId] = useState<string | null>(null);
  const [editSnippetTag, setEditSnippetTag] = useState('');
  const [editSnippetText, setEditSnippetText] = useState('');

  const [expandedNotebookIds, setExpandedNotebookIds] = useState<Record<string, boolean>>({});
  const [questionInputs, setQuestionInputs] = useState<
    Record<string, { total: string; correct: string }>
  >({});
  const [newTopicTitle, setNewTopicTitle] = useState('');

  // Edit Subject modal
  const [editingSubjectOpen, setEditingSubjectOpen] = useState(false);
  const [subName, setSubName] = useState('');
  const [subWeight, setSubWeight] = useState(3);
  const [subDiff, setSubDiff] = useState<DifficultyLevel>('media');
  const [subColor, setSubColor] = useState<PastelTheme>('pink');

  // Add Subject modal
  const [addingSubjectOpen, setAddingSubjectOpen] = useState(false);
  const [newSubName, setNewSubName] = useState('');
  const [newSubWeight, setNewSubWeight] = useState(4);
  const [newSubDiff, setNewSubDiff] = useState<DifficultyLevel>('media');
  const [newSubColor, setNewSubColor] = useState<PastelTheme>('lavender');

  // Edit Topic inline state
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [editTopicTitle, setEditTopicTitle] = useState('');
  const [editTopicStart, setEditTopicStart] = useState('');
  const [editTopicEnd, setEditTopicEnd] = useState('');
  const [editTopicMinutes, setEditTopicMinutes] = useState(0);
  const [editTopicQTotal, setEditTopicQTotal] = useState(0);
  const [editTopicQCorrect, setEditTopicQCorrect] = useState(0);
  const [editTopicSRSDate, setEditTopicSRSDate] = useState('');

  // SRS modal
  const [srsModalTarget, setSrsModalTarget] = useState<{
    subjectId: string;
    topicId: string;
    topicTitle: string;
  } | null>(null);
  const [srsTotal, setSrsTotal] = useState('15');
  const [srsCorrect, setSrsCorrect] = useState('12');
  const [customSRSDay, setCustomSRSDay] = useState('');

  const toggleNotebook = (topicId: string) => {
    setExpandedNotebookIds((prev) => ({ ...prev, [topicId]: !prev[topicId] }));
  };

  const openEditTopic = (topic: Topic) => {
    if (editingTopicId === topic.id) {
      setEditingTopicId(null);
      return;
    }
    setEditingTopicId(topic.id);
    setEditTopicTitle(topic.title);
    setEditTopicStart(topic.dataInicio ?? '');
    setEditTopicEnd(topic.dataConclusao ?? '');
    setEditTopicMinutes(topic.studyMinutes);
    setEditTopicQTotal(topic.questionsTotal);
    setEditTopicQCorrect(topic.questionsCorrect);
    setEditTopicSRSDate(topic.srs.nextReviewDate ?? '');
  };

  const handleSaveTopicEdit = (subjectId: string, topicId: string, e: React.FormEvent) => {
    e.preventDefault();
    const safeTotal = Math.max(0, editTopicQTotal);
    const safeCorrect = Math.min(safeTotal, Math.max(0, editTopicQCorrect));
    onUpdateTopicDetails(subjectId, topicId, {
      title: editTopicTitle.trim() || 'Tópico sem título',
      dataInicio: editTopicStart || null,
      dataConclusao: editTopicEnd || null,
      studyMinutes: Math.max(0, editTopicMinutes),
      questionsTotal: safeTotal,
      questionsCorrect: safeCorrect,
      nextReviewDate: editTopicSRSDate || null,
    });
    setEditingTopicId(null);
  };

  const handleQuickLogQuestions = (subjectId: string, topicId: string, e: React.FormEvent) => {
    e.preventDefault();
    const entry = questionInputs[topicId];
    if (!entry) return;
    const total = Math.max(1, Number(entry.total) || 0);
    const correct = Math.min(total, Math.max(0, Number(entry.correct) || 0));
    if (total <= 0) return;
    onLogQuestions(subjectId, topicId, total, correct);
    setQuestionInputs((prev) => ({ ...prev, [topicId]: { total: '', correct: '' } }));
  };

  const handleAddTopicSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubject || !newTopicTitle.trim()) return;
    onAddTopic(activeSubject.id, newTopicTitle.trim());
    setNewTopicTitle('');
  };

  // SRS categorization
  const sevenDaysAhead = addDaysISO(today, 7);
  const allTopicPairs = workspace.subjects.flatMap((subject) =>
    subject.topics.map((topic) => ({ subject, topic }))
  );

  const overdueSRS = allTopicPairs.filter(
    ({ topic }) => topic.srs.nextReviewDate && topic.srs.nextReviewDate < today
  );
  const dueTodaySRS = allTopicPairs.filter(({ topic }) => topic.srs.nextReviewDate === today);
  const upcoming7DaysSRS = allTopicPairs.filter(
    ({ topic }) =>
      topic.srs.nextReviewDate &&
      topic.srs.nextReviewDate > today &&
      topic.srs.nextReviewDate <= sevenDaysAhead
  );
  const reviewHistory = allTopicPairs
    .flatMap(({ subject, topic }) =>
      topic.srs.history.map((h) => ({
        ...h,
        subjectName: subject.name,
        subjectColor: subject.color,
        topicTitle: topic.title,
      }))
    )
    .sort((a, b) => b.date.localeCompare(a.date));

  const submitSRSReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!srsModalTarget) return;
    const tot = Math.max(1, Number(srsTotal) || 10);
    const cor = Math.min(tot, Math.max(0, Number(srsCorrect) || 0));
    onCompleteSRSReview(srsModalTarget.subjectId, srsModalTarget.topicId, tot, cor);
    setSrsModalTarget(null);
  };

  const handleSaveSnippet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickSnippet.trim()) return;
    onAddScratchpadSnippet(selectedTag, quickSnippet.trim());
    setQuickSnippet('');
  };

  // Compute Edital Performance Metrics (scoped to selected edital or all workspace)
  const editalSubjectIdSet = useMemo(
    () => (activeEdital ? new Set(activeEdital.subjectIds) : null),
    [activeEdital]
  );
  const editalTopicIdSet = useMemo(
    () => (activeEdital ? new Set(activeEdital.topicIds) : null),
    [activeEdital]
  );

  const scopedSubjects = useMemo(() => {
    if (activeEdital) {
      const editalSubjectIdSet = new Set(activeEdital.subjectIds);
      return workspace.subjects.filter((s) => editalSubjectIdSet.has(s.id));
    }
    return getDeduplicatedSubjects(workspace.subjects);
  }, [workspace.subjects, activeEdital]);

  const editalStats = useMemo(() => {
    let totalTopics = 0;
    let completedTopics = 0;
    let inProgressTopics = 0;
    let pendingTopics = 0;
    let subjectsWithStudy = 0;
    let totalSeconds = 0;

    for (const sub of scopedSubjects) {
      const relevantTopics = editalTopicIdSet
        ? sub.topics.filter((t) => editalTopicIdSet.has(t.id))
        : sub.topics;
      const subSeconds = getSubjectRealizedSeconds(
        sub.id,
        relevantTopics,
        workspace.studySessions
      );
      totalSeconds += subSeconds;

      let subHasStudy = subSeconds > 0;
      for (const t of relevantTopics) {
        totalTopics++;
        const tSec = getTopicRealizedSeconds(t.id, t.studyMinutes, workspace.studySessions);

        if (t.status === 'concluido') {
          completedTopics++;
          subHasStudy = true;
        } else if (t.status === 'em_andamento' || tSec > 0) {
          inProgressTopics++;
          subHasStudy = true;
        } else {
          pendingTopics++;
        }
      }
      if (subHasStudy) subjectsWithStudy++;
    }

    const qStats = computeWorkspaceQuestionStats(
      workspace,
      scopedSubjects,
      editalTopicIdSet
    );
    const studiedTopics = completedTopics + inProgressTopics;
    const completedPct = totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;
    const studiedPct = totalTopics > 0 ? Math.round((studiedTopics / totalTopics) * 100) : 0;

    return {
      totalSubjects: scopedSubjects.length,
      subjectsWithStudy,
      totalTopics,
      completedTopics,
      inProgressTopics,
      studiedTopics,
      pendingTopics,
      completedPct,
      studiedPct,
      totalSeconds,
      qTotal: qStats.accumulated.total,
      qCorrect: qStats.accumulated.correct,
      qErrors: qStats.accumulated.errors,
      accuracyPct: qStats.accumulated.accuracyPct,
    };
  }, [workspace, scopedSubjects, editalTopicIdSet]);

  const displayedSubjects = useMemo(() => {
    return scopedSubjects.filter((sub) => {
      if (studyStatusFilter === 'all') return true;
      const topics = editalTopicIdSet
        ? sub.topics.filter((t) => editalTopicIdSet.has(t.id))
        : sub.topics;
      const hasPending = topics.some(
        (t) =>
          t.status === 'nao_iniciado' &&
          getTopicRealizedSeconds(t.id, t.studyMinutes, workspace.studySessions) === 0
      );
      const hasStudied =
        getSubjectRealizedSeconds(sub.id, topics, workspace.studySessions) > 0 ||
        topics.some((t) => t.status !== 'nao_iniciado');
      return studyStatusFilter === 'falta' ? hasPending : hasStudied;
    });
  }, [scopedSubjects, editalTopicIdSet, studyStatusFilter, workspace.studySessions]);

  const filteredActiveTopics = useMemo(() => {
    if (!activeSubject) return [];
    return activeSubject.topics.filter((topic) => {
      const tSec = getTopicRealizedSeconds(
        topic.id,
        topic.studyMinutes,
        workspace.studySessions
      );
      const isStudied = topic.status !== 'nao_iniciado' || tSec > 0;
      if (studyStatusFilter === 'falta') return !isStudied;
      if (studyStatusFilter === 'estudados') return isStudied;
      return true;
    });
  }, [activeSubject, studyStatusFilter, workspace.studySessions]);

  return (
    <div className="space-y-6">
      {/* Unified Header + Segmented Navigation */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#EC4899]">
            Matérias, Edital & Legislação
          </p>
          <h1 className="font-editorial text-3xl font-semibold text-[#3B323A] mt-0.5">
            Disciplinas <span className="italic font-normal">&</span> Meu Edital
          </h1>
          <p className="text-sm text-[#7D707B] mt-0.5">
            Visão integrada das disciplinas macro, desempenho do edital importado, subtópicos e
            Destaques da Lei Seca & Súmulas.
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F3EAEF]/70 border border-[#F3EAEF] shrink-0 self-start">
          <button
            type="button"
            onClick={() => onChangeSubTab('disciplinas')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'disciplinas'
                ? 'bg-white text-[#3B323A] shadow-sm'
                : 'text-[#7D707B] hover:text-[#3B323A]'
            }`}
          >
            Disciplinas & Lei Seca
          </button>
          <button
            type="button"
            onClick={() => onChangeSubTab('edital')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'edital'
                ? 'bg-white text-[#3B323A] shadow-sm'
                : 'text-[#7D707B] hover:text-[#3B323A]'
            }`}
          >
            Tópicos do Edital
          </button>
          <button
            type="button"
            onClick={() => onChangeSubTab('srs')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'srs'
                ? 'bg-white text-[#3B323A] shadow-sm'
                : 'text-[#7D707B] hover:text-[#3B323A]'
            }`}
          >
            Revisões SRS ({overdueSRS.length + dueTodaySRS.length})
          </button>
        </div>
      </div>

      {/* Compact Edital Performance Panel */}
      {subTab !== 'srs' && (
        <section className="laurea-card p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-semibold text-[#3B323A]">
                Painel de Desempenho no Edital:
              </span>
              <select
                value={activeEdital ? activeEdital.id : 'all'}
                onChange={(e) => onSelectActiveEdital(e.target.value)}
                aria-label="Selecionar edital para acompanhar desempenho"
                className="rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-1.5 text-xs font-semibold text-[#3B323A]"
              >
                <option value="all">Visão Geral (Todas as Disciplinas do Caderno)</option>
                {editais.map((ed) => (
                  <option key={ed.id} value={ed.id}>
                    {ed.title} · Prova {formatDatePTBR(ed.examDate)}
                  </option>
                ))}
              </select>
              {activeEdital && isAdmin && (
                <button
                  type="button"
                  onClick={() => onDeleteEdital(activeEdital.id)}
                  title="Remover filtro deste edital (não apaga suas matérias nem horas estudadas)"
                  className="text-[11px] font-medium text-[#7D707B] hover:text-[#EC4899] cursor-pointer"
                >
                  Remover vínculo
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] p-1 text-[11px]">
                {(
                  [
                    { id: 'all', label: 'Todos' },
                    { id: 'estudados', label: `Já estudados (${editalStats.studiedTopics})` },
                    { id: 'falta', label: `Falta estudar (${editalStats.pendingTopics})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStudyStatusFilter(f.id)}
                    className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                      studyStatusFilter === f.id
                        ? 'bg-[#3B323A] text-white'
                        : 'text-[#7D707B] hover:text-[#3B323A]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {isAdmin && (
                <button
                  type="button"
                  onClick={onOpenImporter}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#F3E8FF] border border-[#E9D5FF] px-3.5 py-1.5 text-xs font-semibold text-[#581C87] hover:bg-[#E9D5FF]/70 cursor-pointer"
                >
                  <FilePlus2 className="h-3.5 w-3.5" />
                  Importar Novo Edital
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-3.5">
              <p className="text-[11px] font-medium text-[#7D707B]">Disciplinas Macro</p>
              <p className="mt-1 font-editorial text-xl font-semibold text-[#3B323A] tabular-nums">
                {editalStats.subjectsWithStudy} / {editalStats.totalSubjects}
              </p>
              <p className="text-[11px] text-[#7D707B]">já iniciadas ou estudadas</p>
            </div>

            <div className="rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-3.5">
              <p className="text-[11px] font-medium text-[#7D707B]">Já Estudado vs Falta Estudar</p>
              <p className="mt-1 font-editorial text-xl font-semibold text-[#3B323A] tabular-nums">
                <span className="text-[#065F46]">{editalStats.studiedTopics}</span>
                <span className="text-[#7D707B] text-sm font-normal"> estudados · </span>
                <span className="text-[#EC4899]">{editalStats.pendingTopics}</span>
                <span className="text-[#7D707B] text-sm font-normal"> pendentes</span>
              </p>
              <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#F3EAEF] overflow-hidden flex">
                <div
                  className="h-full bg-[#10B981]"
                  style={{ width: `${editalStats.completedPct}%` }}
                  title={`${editalStats.completedTopics} concluído(s)`}
                />
                <div
                  className="h-full bg-[#EC4899]"
                  style={{
                    width: `${Math.max(0, editalStats.studiedPct - editalStats.completedPct)}%`,
                  }}
                  title={`${editalStats.inProgressTopics} em andamento`}
                />
              </div>
            </div>

            <div className="rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-3.5">
              <p className="text-[11px] font-medium text-[#7D707B]">Horas no Escopo</p>
              <p className="mt-1 font-editorial text-xl font-semibold text-[#9333EA] tabular-nums">
                {formatSecondsToHMS(editalStats.totalSeconds)}
              </p>
              <p className="text-[11px] text-[#7D707B] tabular-nums">
                {editalStats.studiedPct}% do conteúdo com estudo
              </p>
            </div>

            <div className="rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-3.5">
              <p className="text-[11px] font-medium text-[#7D707B]">Questões no Escopo</p>
              <p className="mt-1 font-editorial text-xl font-semibold text-[#3B323A] tabular-nums">
                {editalStats.qTotal > 0 ? formatPct2(editalStats.accuracyPct) : '—'}
              </p>
              <p className="text-[11px] text-[#7D707B] tabular-nums">
                {editalStats.qTotal > 0
                  ? `${formatIntPTBR(editalStats.qCorrect)}/${formatIntPTBR(editalStats.qTotal)} acertos (${formatIntPTBR(editalStats.qErrors)} erros)`
                  : 'Sem questões registradas'}
              </p>
            </div>
          </div>

          {activeEdital && (
            <p className="text-[11px] text-[#065F46] bg-[#ECFDF5]/70 border border-[#A7F3D0] rounded-xl px-3 py-2 tabular-nums">
              Integração do edital <strong>{activeEdital.title}</strong>:{' '}
              {activeEdital.mergeSummary.matchedSubjects} disciplina(s) e{' '}
              {activeEdital.mergeSummary.matchedTopics} tópico(s) já existentes foram preservados
              sem duplicação; {activeEdital.mergeSummary.createdSubjects} nova(s) disciplina(s) e{' '}
              {activeEdital.mergeSummary.createdTopics} novo(s) subtópico(s) adicionados.
            </p>
          )}
        </section>
      )}

      {subTab === 'disciplinas' ? (
        /* INTEGRATED DISCIPLINES GRID + DESTAQUES DA LEI SECA & SÚMULAS */
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left: Macro Disciplines Grid */}
          <div className="xl:col-span-7 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-editorial text-2xl font-semibold text-[#3B323A]">
                  Disciplinas Macro ({displayedSubjects.length})
                </h2>
                <p className="text-xs text-[#7D707B]">
                  Clique em “Abrir Tópicos” para gerenciar subtópicos, caderno de erros e metas.
                </p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setAddingSubjectOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#F3EAEF] bg-white px-3.5 py-2 text-xs font-semibold text-[#3B323A] hover:border-[#EC4899] cursor-pointer shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" /> Nova Disciplina
                </button>
              )}
            </div>

            {displayedSubjects.length === 0 ? (
              <div className="laurea-card p-8 text-center">
                <p className="font-editorial text-lg font-semibold text-[#3B323A]">
                  Nenhuma disciplina corresponde a este filtro
                </p>
                <p className="text-xs text-[#7D707B] mt-1">
                  Altere o filtro acima para visualizar todas as disciplinas ou importe um edital.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {displayedSubjects.map((sub) => {
                  const palette = getThemePalette(sub.color);
                  const scopedTopics = editalTopicIdSet
                    ? sub.topics.filter((t) => editalTopicIdSet.has(t.id))
                    : sub.topics;
                  const totalT = scopedTopics.length;
                  const doneT = scopedTopics.filter((t) => t.status === 'concluido').length;
                  const inProgT = scopedTopics.filter(
                    (t) =>
                      t.status === 'em_andamento' ||
                      (t.status === 'nao_iniciado' &&
                        getTopicRealizedSeconds(t.id, t.studyMinutes, workspace.studySessions) > 0)
                  ).length;
                  const pendingT = Math.max(0, totalT - doneT - inProgT);
                  const pct =
                    totalT > 0 ? Math.round(((doneT + inProgT * 0.5) / totalT) * 100) : 0;

                  const qStats = getSubjectQuestionStats(workspace, sub, scopedTopics);
                  const qTotal = qStats.accumulated.total;
                  const qCorr = qStats.accumulated.correct;
                  const qErr = qStats.accumulated.errors;
                  const accPct = qStats.accumulated.accuracyPct;
                  const subjectSeconds = getSubjectRealizedSeconds(
                    sub.id,
                    scopedTopics,
                    workspace.studySessions
                  );
                  const sessionCount = (workspace.studySessions ?? []).filter(
                    (s) => s.subjectId === sub.id || s.relatedSubjectIds?.includes(sub.id)
                  ).length;

                  const nextTopic =
                    scopedTopics.find((t) => t.status === 'em_andamento') ??
                    scopedTopics.find((t) => t.status === 'nao_iniciado') ??
                    scopedTopics[0];

                  return (
                    <article
                      key={sub.id}
                      className="laurea-card laurea-card-interactive p-5 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs text-[#7D707B]">
                          <span className="font-semibold" style={{ color: palette.accent }}>
                            Peso {sub.weight}/5 · {sub.difficulty}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="tabular-nums font-medium text-[#3B323A]">
                              {formatSecondsToHMS(subjectSeconds)}
                              {sessionCount > 0 ? ` · ${sessionCount} sessões` : ''}
                            </span>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectSubject(sub.id);
                                  setSubName(sub.name);
                                  setSubWeight(sub.weight);
                                  setSubDiff(sub.difficulty);
                                  setSubColor(sub.color);
                                  setEditingSubjectOpen(true);
                                }}
                                aria-label={`Editar ${sub.name}`}
                                className="inline-flex items-center gap-1 rounded-md border border-[#F3EAEF] px-1.5 py-0.5 text-[11px] font-medium text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>

                        <h3 className="font-editorial text-xl font-semibold text-[#3B323A] mt-1.5">
                          {sub.name}
                        </h3>

                        {/* Studied vs Pending Progress */}
                        <div className="mt-3.5">
                          <div className="flex items-center justify-between text-[11px] text-[#7D707B] mb-1.5 tabular-nums">
                            <span>
                              <strong className="text-[#065F46]">{doneT + inProgT}</strong>{' '}
                              estudado(s) ·{' '}
                              <strong className="text-[#EC4899]">{pendingT}</strong> pendente(s)
                            </span>
                            <span className="font-semibold text-[#3B323A]">{pct}%</span>
                          </div>
                          <div className="h-2 rounded-full bg-[#F3EAEF] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{ width: `${pct}%`, backgroundColor: palette.accent }}
                            />
                          </div>
                        </div>

                        {/* Next Topic & Accuracy */}
                        <div
                          className="mt-4 rounded-2xl p-3 text-xs"
                          style={{ backgroundColor: `${palette.surface}70` }}
                        >
                          <div className="flex items-center justify-between gap-2 text-[#7D707B]">
                            <span>
                              {qTotal > 0 ? `${formatIntPTBR(qTotal)} questões` : 'Próximo subtópico'}
                            </span>
                            <span className="tabular-nums font-semibold text-[#3B323A]">
                              {accPct !== null
                                ? `${formatPct2(accPct)} · ${formatIntPTBR(qCorr)}✓ / ${formatIntPTBR(qErr)}✕`
                                : 'Sem questões'}
                            </span>
                          </div>
                          <p className="mt-1 font-semibold text-[#3B323A] line-clamp-1">
                            {nextTopic
                              ? nextTopic.title
                              : qStats.imported.total > 0
                                ? `Histórico consolidado: ${formatIntPTBR(qStats.imported.total)} questões`
                                : 'Sem tópicos cadastrados'}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-[#F3EAEF] flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectSubject(sub.id);
                            onChangeSubTab('edital');
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#7D707B] hover:text-[#3B323A] transition-colors cursor-pointer"
                        >
                          Abrir Tópicos ({totalT}) <ArrowRight className="h-3.5 w-3.5" />
                        </button>

                        {nextTopic && isAdmin && (
                          <button
                            type="button"
                            onClick={() => onStartStudy(sub.id, nextTopic.id, '25/5')}
                            className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
                            style={{ backgroundColor: palette.surface, color: palette.textOnSurface }}
                          >
                            <Play className="h-3 w-3 fill-current" />
                            Estudar
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Destaques da Lei Seca & Súmulas */}
          <div
            className="xl:col-span-5 xl:sticky xl:top-24 rounded-[24px] border border-[#FEF08A] p-6 shadow-sm"
            style={{ backgroundColor: '#FEF9C3' }}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="font-editorial text-xl font-semibold text-[#3B323A] flex items-center gap-2">
                  <Bookmark className="h-4 w-4 text-[#CA8A04]" />
                  Destaques da Lei Seca & Súmulas
                </h2>
                <p className="text-xs text-[#713F12]/80 mt-0.5">
                  Edição livre com salvamento automático para artigos quentes e súmulas
                </p>
              </div>
            </div>

            <textarea
              value={workspace.scratchpadContent}
              onChange={(e) => isAdmin && onUpdateScratchpad(e.target.value)}
              readOnly={!isAdmin}
              rows={7}
              aria-label="Notas rápidas de Destaques da Lei Seca e Súmulas"
              placeholder={
                isAdmin
                  ? "Anote aqui artigos da Constituição, súmulas vinculantes ou pegadinhas..."
                  : "Visualização das anotações salvas pelo administrador..."
              }
              className={`w-full rounded-2xl border border-[#FDE047]/60 bg-white/75 p-3.5 text-sm leading-relaxed text-[#3B323A] placeholder:text-[#7D707B] focus:outline-none ${
                !isAdmin ? 'cursor-default' : 'focus:ring-2 focus:ring-[#EAB308]/50'
              }`}
            />

            {isAdmin && (
              <form onSubmit={handleSaveSnippet} className="mt-4 space-y-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {LEGAL_TAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setSelectedTag(tag)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                        selectedTag === tag
                          ? 'bg-[#3B323A] text-white'
                          : 'bg-white/70 text-[#713F12] hover:bg-white'
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={quickSnippet}
                    onChange={(e) => setQuickSnippet(e.target.value)}
                    placeholder={`Adicionar destaque rápido (${selectedTag})...`}
                    className="flex-1 rounded-xl border border-[#FDE047]/60 bg-white/85 px-3 py-2 text-xs text-[#3B323A] focus:outline-none focus:ring-2 focus:ring-[#EAB308]/50"
                  />
                  <button
                    type="submit"
                    aria-label="Salvar destaque rápido"
                    className="inline-flex items-center gap-1 rounded-xl bg-[#3B323A] px-3 py-2 text-xs font-semibold text-white hover:bg-[#524650] cursor-pointer shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" /> Fixar
                  </button>
                </div>
              </form>
            )}

            {workspace.scratchpadSnippets.length > 0 && (
              <div className="mt-4 space-y-2 max-h-72 overflow-y-auto pr-1">
                {workspace.scratchpadSnippets.map((snip) => {
                  const isEditing = editingSnippetId === snip.id;
                  return (
                    <div
                      key={snip.id}
                      className="rounded-xl bg-white/85 px-3 py-2 text-xs text-[#3B323A]"
                    >
                      {isEditing && isAdmin ? (
                        <div className="space-y-2">
                          <div className="flex gap-2">
                            <select
                              value={editSnippetTag}
                              onChange={(e) => setEditSnippetTag(e.target.value)}
                              className="rounded-lg border border-[#FDE047] bg-white px-2 py-1 text-[11px] font-semibold"
                            >
                              {LEGAL_TAGS.map((t) => (
                                <option key={t} value={t}>
                                  {t}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={editSnippetText}
                              onChange={(e) => setEditSnippetText(e.target.value)}
                              className="flex-1 rounded-lg border border-[#FDE047] bg-white px-2 py-1 text-xs"
                            />
                          </div>
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingSnippetId(null)}
                              className="rounded-lg px-2 py-1 text-[11px] text-[#7D707B] cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (editSnippetText.trim()) {
                                  onUpdateScratchpadSnippet(
                                    snip.id,
                                    editSnippetTag,
                                    editSnippetText.trim()
                                  );
                                }
                                setEditingSnippetId(null);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#3B323A] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                            >
                              <Check className="h-3 w-3" /> Salvar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="font-semibold text-[#A16207]">{snip.tag} · </span>
                            <span>{snip.text}</span>
                          </div>
                          {isAdmin && (
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSnippetId(snip.id);
                                  setEditSnippetTag(snip.tag);
                                  setEditSnippetText(snip.text);
                                }}
                                aria-label="Editar destaque"
                                className="text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteScratchpadSnippet(snip.id)}
                                aria-label="Remover destaque"
                                className="text-[#7D707B] hover:text-[#EC4899] cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      ) : subTab === 'edital' ? (
        <div className="space-y-6">
          {/* Discipline Selector Strip + Add Subject */}
          <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
            {displayedSubjects.map((sub) => {
              const palette = getThemePalette(sub.color);
              const isSelected = activeSubject?.id === sub.id;
              const done = sub.topics.filter((t) => t.status === 'concluido').length;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => onSelectSubject(sub.id)}
                  className={`rounded-2xl border px-4 py-2.5 text-left transition-all shrink-0 cursor-pointer ${
                    isSelected
                      ? 'shadow-sm font-semibold'
                      : 'bg-white border-[#F3EAEF] text-[#7D707B] hover:text-[#3B323A]'
                  }`}
                  style={
                    isSelected
                      ? {
                          backgroundColor: palette.surface,
                          borderColor: palette.accent,
                          color: palette.textOnSurface,
                        }
                      : undefined
                  }
                >
                  <div className="text-xs font-semibold whitespace-nowrap">{sub.name}</div>
                  <div className="tabular-nums text-[11px] opacity-80 mt-0.5">
                    {done}/{sub.topics.length} tópicos · Peso {sub.weight}
                  </div>
                </button>
              );
            })}

            {isAdmin && (
              <button
                type="button"
                onClick={() => setAddingSubjectOpen(true)}
                className="rounded-2xl border border-dashed border-[#D9C8D3] bg-white px-4 py-3 text-xs font-semibold text-[#7D707B] hover:text-[#3B323A] hover:border-[#EC4899] shrink-0 cursor-pointer inline-flex items-center gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" /> Nova Disciplina
              </button>
            )}
          </div>

          {activeSubject && (
            <div className="space-y-5">
              {/* Subject Header & Quick Add Topic */}
              <div className="laurea-card p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className="text-xs font-semibold"
                      style={{ color: getThemePalette(activeSubject.color).accent }}
                    >
                      Peso {activeSubject.weight}/5 · Dificuldade {activeSubject.difficulty}
                    </span>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setSubName(activeSubject.name);
                          setSubWeight(activeSubject.weight);
                          setSubDiff(activeSubject.difficulty);
                          setSubColor(activeSubject.color);
                          setEditingSubjectOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#F3EAEF] px-2 py-0.5 text-[11px] font-medium text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" /> Editar Disciplina
                      </button>
                    )}
                  </div>
                  <h2 className="font-editorial text-2xl font-semibold text-[#3B323A] mt-0.5">
                    {activeSubject.name}
                  </h2>
                  {(() => {
                    const activeQ = getSubjectQuestionStats(workspace, activeSubject);
                    if (activeQ.accumulated.total <= 0) return null;
                    return (
                      <p className="text-xs text-[#7D707B] mt-1 tabular-nums">
                        Acumulado: <strong className="text-[#3B323A]">{formatIntPTBR(activeQ.accumulated.total)} questões</strong> ·{' '}
                        <strong className="text-[#065F46]">{formatIntPTBR(activeQ.accumulated.correct)} acertos</strong> ·{' '}
                        <strong className="text-[#9D174D]">{formatIntPTBR(activeQ.accumulated.errors)} erros</strong> ({formatPct2(activeQ.accumulated.accuracyPct)})
                        {activeQ.imported.total > 0 && activeQ.system.total > 0 && (
                          <span>
                            {' '}· Histórico: {formatIntPTBR(activeQ.imported.total)} | Pós-migração: +{formatIntPTBR(activeQ.system.total)}
                          </span>
                        )}
                      </p>
                    );
                  })()}
                </div>

                {isAdmin && (
                  <form onSubmit={handleAddTopicSubmit} className="flex gap-2 w-full md:w-auto">
                    <input
                      type="text"
                      value={newTopicTitle}
                      onChange={(e) => setNewTopicTitle(e.target.value)}
                      placeholder="Novo tópico do edital..."
                      className="flex-1 md:w-64 rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3.5 py-2 text-xs text-[#3B323A]"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-xl bg-[#3B323A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#524650] cursor-pointer shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" /> Tópico
                    </button>
                  </form>
                )}
              </div>

              {/* Topic Cards */}
              <div className="space-y-4">
                {filteredActiveTopics.length === 0 && (
                  <div className="laurea-card p-8 text-center text-xs text-[#7D707B]">
                    Nenhum subtópico nesta disciplina corresponde ao filtro atual.
                  </div>
                )}
                {filteredActiveTopics.map((topic: Topic) => {
                  const palette = getThemePalette(activeSubject.color);
                  const attention = getTopicAttention(topic);
                  const isNotebookOpen = Boolean(expandedNotebookIds[topic.id]);
                  const isEditingTopic = editingTopicId === topic.id;
                  const qInput = questionInputs[topic.id] ?? { total: '', correct: '' };
                  const errorsCount = Math.max(0, topic.questionsTotal - topic.questionsCorrect);

                  return (
                    <article key={topic.id} className="laurea-card p-5 sm:p-6">
                      {/* Top row: Title, Lifecycle & Start Study */}
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                        <div className="space-y-2 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#7D707B]">
                            <span
                              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-0.5 font-semibold"
                              style={{
                                backgroundColor: attention.surface,
                                color: attention.textColor,
                              }}
                            >
                              {attention.label}
                              {attention.accuracy !== null ? ` · ${attention.accuracy}%` : ''}
                            </span>
                            {topic.srs.redAlert && (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-[#FCE7F3] px-2 py-0.5 font-semibold text-[#9D174D]">
                                <AlertTriangle className="h-3 w-3" /> Alerta Vermelho SRS
                              </span>
                            )}
                            <span className="tabular-nums">
                              Tempo acumulado:{' '}
                              {formatSecondsToHMS(
                                getTopicRealizedSeconds(
                                  topic.id,
                                  topic.studyMinutes,
                                  workspace.studySessions
                                )
                              )}
                            </span>
                            {topic.dataInicio && (
                              <span className="tabular-nums">
                                · Início: {formatDatePTBR(topic.dataInicio)}
                              </span>
                            )}
                            {topic.dataConclusao && (
                              <span className="tabular-nums">
                                · Concluído: {formatDatePTBR(topic.dataConclusao)}
                              </span>
                            )}
                          </div>

                          <h3 className="font-editorial text-xl font-semibold text-[#3B323A]">
                            {topic.title}
                          </h3>
                        </div>

                        {/* Edit Topic + Start Study CTA */}
                        {isAdmin && (
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditTopic(topic)}
                              className="inline-flex items-center gap-1 rounded-full border border-[#F3EAEF] bg-white px-3 py-2 text-xs font-semibold text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" /> Editar Tópico
                            </button>
                            <button
                              type="button"
                              onClick={() => onStartStudy(activeSubject.id, topic.id, '25/5')}
                              className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors cursor-pointer shadow-sm"
                              style={{
                                backgroundColor: palette.surface,
                                color: palette.textOnSurface,
                              }}
                            >
                              <Play className="h-3.5 w-3.5 fill-current" />
                              Iniciar Estudo (25/5)
                            </button>
                            <button
                              type="button"
                              onClick={() => onStartStudy(activeSubject.id, topic.id, '50/10')}
                              className="inline-flex items-center gap-1 rounded-full border border-[#F3EAEF] bg-white px-3.5 py-2 text-xs font-semibold text-[#3B323A] hover:bg-[#F9F4F7] transition-colors cursor-pointer"
                            >
                              <Clock className="h-3.5 w-3.5 text-[#7D707B]" />
                              50/10
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Full Topic Inline Editor */}
                      {isEditingTopic && isAdmin && (
                        <form
                          onSubmit={(e) => handleSaveTopicEdit(activeSubject.id, topic.id, e)}
                          className="mt-4 rounded-2xl border border-[#FBCFE8] bg-[#FFFDFB] p-4 space-y-3"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-[#9D174D]">
                              Editar Todos os Dados do Tópico
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteTopic(activeSubject.id, topic.id);
                                setEditingTopicId(null);
                              }}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#EC4899] hover:underline cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Excluir Tópico
                            </button>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div className="md:col-span-2">
                              <label className="block text-[11px] font-semibold text-[#7D707B] mb-1">
                                Título do Tópico
                              </label>
                              <input
                                type="text"
                                value={editTopicTitle}
                                onChange={(e) => setEditTopicTitle(e.target.value)}
                                className="w-full rounded-xl border border-[#F3EAEF] bg-white px-3 py-2 text-xs font-semibold text-[#3B323A]"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-[#7D707B] mb-1">
                                Data de Início
                              </label>
                              <input
                                type="date"
                                value={editTopicStart}
                                onChange={(e) => setEditTopicStart(e.target.value)}
                                className="tabular-nums w-full rounded-xl border border-[#F3EAEF] bg-white px-3 py-1.5 text-xs"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-[#7D707B] mb-1">
                                Data de Conclusão
                              </label>
                              <input
                                type="date"
                                value={editTopicEnd}
                                onChange={(e) => setEditTopicEnd(e.target.value)}
                                className="tabular-nums w-full rounded-xl border border-[#F3EAEF] bg-white px-3 py-1.5 text-xs"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-[#7D707B] mb-1">
                                Minutos Líquidos Estudados
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={editTopicMinutes}
                                onChange={(e) =>
                                  setEditTopicMinutes(Math.max(0, Number(e.target.value) || 0))
                                }
                                className="tabular-nums w-full rounded-xl border border-[#F3EAEF] bg-white px-3 py-1.5 text-xs font-semibold"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-[#7D707B] mb-1">
                                Próxima Revisão SRS
                              </label>
                              <input
                                type="date"
                                value={editTopicSRSDate}
                                onChange={(e) => setEditTopicSRSDate(e.target.value)}
                                className="tabular-nums w-full rounded-xl border border-[#F3EAEF] bg-white px-3 py-1.5 text-xs"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-[#7D707B] mb-1">
                                Total de Questões
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={editTopicQTotal}
                                onChange={(e) => {
                                  const next = Math.max(0, Number(e.target.value) || 0);
                                  setEditTopicQTotal(next);
                                  if (editTopicQCorrect > next) setEditTopicQCorrect(next);
                                }}
                                className="tabular-nums w-full rounded-xl border border-[#F3EAEF] bg-white px-3 py-1.5 text-xs font-semibold"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-[#065F46] mb-1">
                                Acertos
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={editTopicQCorrect}
                                onChange={(e) => {
                                  const val = Math.max(0, Number(e.target.value) || 0);
                                  if (val > editTopicQTotal) setEditTopicQTotal(val);
                                  setEditTopicQCorrect(val);
                                }}
                                className="tabular-nums w-full rounded-xl border border-[#F3EAEF] bg-white px-3 py-1.5 text-xs font-semibold text-[#065F46]"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-[#9D174D] mb-1">
                                Erros
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={Math.max(0, editTopicQTotal - editTopicQCorrect)}
                                onChange={(e) => {
                                  const errs = Math.max(0, Number(e.target.value) || 0);
                                  setEditTopicQTotal(editTopicQCorrect + errs);
                                }}
                                className="tabular-nums w-full rounded-xl border border-[#F3EAEF] bg-white px-3 py-1.5 text-xs font-semibold text-[#9D174D]"
                              />
                            </div>
                          </div>

                          <div className="flex justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setEditingTopicId(null)}
                              className="rounded-full border border-[#F3EAEF] bg-white px-4 py-1.5 text-xs font-semibold text-[#7D707B] cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="submit"
                              className="rounded-full bg-[#EC4899] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
                            >
                              Salvar Tópico
                            </button>
                          </div>
                        </form>
                      )}

                      {/* Middle Row: Status Lifecycle + 3 Legal Pillars + Question Logger */}
                      <div className="mt-5 pt-4 border-t border-[#F3EAEF] grid grid-cols-1 xl:grid-cols-12 gap-5 items-center">
                        {/* Status Lifecycle */}
                        <div className="xl:col-span-4">
                          <p className="text-[11px] font-semibold text-[#7D707B] mb-1.5">
                            Ciclo de Vida do Tópico
                          </p>
                          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#FFFDFB] border border-[#F3EAEF]">
                            {(
                              [
                                { id: 'nao_iniciado', label: 'Não Iniciado' },
                                { id: 'em_andamento', label: 'Em Andamento' },
                                { id: 'concluido', label: 'Concluído' },
                              ] as Array<{ id: TopicStatus; label: string }>
                            ).map((st) => {
                              const active = topic.status === st.id;
                              return (
                                <button
                                  key={st.id}
                                  type="button"
                                  disabled={!isAdmin}
                                  onClick={() =>
                                    isAdmin && onUpdateTopicStatus(activeSubject.id, topic.id, st.id)
                                  }
                                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                    !isAdmin ? 'cursor-default opacity-85' : 'cursor-pointer'
                                  } ${
                                    active
                                      ? st.id === 'concluido'
                                        ? 'bg-[#DCFCE7] text-[#065F46]'
                                        : st.id === 'em_andamento'
                                        ? 'bg-[#FFEDD5] text-[#9A3412]'
                                        : 'bg-[#3B323A] text-white'
                                      : 'text-[#7D707B] hover:text-[#3B323A]'
                                  }`}
                                >
                                  {st.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* 3 Legal Pillars */}
                        <div className="xl:col-span-4">
                          <p className="text-[11px] font-semibold text-[#7D707B] mb-1.5">
                            3 Pilares Jurídicos
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={!isAdmin}
                              onClick={() =>
                                isAdmin && onTogglePillar(activeSubject.id, topic.id, 'doutrina')
                              }
                              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                                !isAdmin ? 'cursor-default' : 'cursor-pointer'
                              } ${
                                topic.pillars.doutrina
                                  ? 'bg-[#F3E8FF] border-[#D8B4FE] text-[#581C87]'
                                  : 'bg-white border-[#F3EAEF] text-[#7D707B] hover:text-[#3B323A]'
                              }`}
                            >
                              <BookOpen className="h-3.5 w-3.5" /> Doutrina/PDF
                            </button>
                            <button
                              type="button"
                              disabled={!isAdmin}
                              onClick={() =>
                                isAdmin && onTogglePillar(activeSubject.id, topic.id, 'leiSeca')
                              }
                              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                                !isAdmin ? 'cursor-default' : 'cursor-pointer'
                              } ${
                                topic.pillars.leiSeca
                                  ? 'bg-[#FEF9C3] border-[#FDE047] text-[#713F12]'
                                  : 'bg-white border-[#F3EAEF] text-[#7D707B] hover:text-[#3B323A]'
                              }`}
                            >
                              <Scale className="h-3.5 w-3.5" /> Lei Seca
                            </button>
                            <button
                              type="button"
                              disabled={!isAdmin}
                              onClick={() =>
                                isAdmin && onTogglePillar(activeSubject.id, topic.id, 'jurisprudencia')
                              }
                              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                                !isAdmin ? 'cursor-default' : 'cursor-pointer'
                              } ${
                                topic.pillars.jurisprudencia
                                  ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#065F46]'
                                  : 'bg-white border-[#F3EAEF] text-[#7D707B] hover:text-[#3B323A]'
                              }`}
                            >
                              <Landmark className="h-3.5 w-3.5" /> Jurisprudência
                            </button>
                          </div>
                        </div>

                        {/* Questions Metric + Quick Add */}
                        <div className="xl:col-span-4">
                          <div className="flex items-center justify-between text-[11px] font-semibold text-[#7D707B] mb-1.5">
                            <span>Somar Bateria de Questões</span>
                            <span className="tabular-nums text-[#3B323A]">
                              {topic.questionsTotal} total · {topic.questionsCorrect} acertos ·{' '}
                              {errorsCount} erros
                            </span>
                          </div>
                          {isAdmin ? (
                            <form
                              onSubmit={(e) => handleQuickLogQuestions(activeSubject.id, topic.id, e)}
                              className="flex items-center gap-2"
                            >
                              <input
                                type="number"
                                min={1}
                                placeholder="Feitas"
                                value={qInput.total}
                                onChange={(e) =>
                                  setQuestionInputs((prev) => ({
                                    ...prev,
                                    [topic.id]: { ...qInput, total: e.target.value },
                                  }))
                                }
                                className="tabular-nums w-20 rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-2.5 py-1.5 text-xs text-[#3B323A]"
                              />
                              <input
                                type="number"
                                min={0}
                                placeholder="Acertos"
                                value={qInput.correct}
                                onChange={(e) =>
                                  setQuestionInputs((prev) => ({
                                    ...prev,
                                    [topic.id]: { ...qInput, correct: e.target.value },
                                  }))
                                }
                                className="tabular-nums w-20 rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-2.5 py-1.5 text-xs text-[#3B323A]"
                              />
                              <button
                                type="submit"
                                className="rounded-xl bg-[#3B323A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#524650] cursor-pointer whitespace-nowrap"
                              >
                                + Somar
                              </button>
                            </form>
                          ) : (
                            <p className="text-[11px] text-[#7D707B] py-1">
                              Registros de questões gerenciados pelo administrador.
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Thermometer Guidance + Expandable Error Notebook */}
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#F3EAEF]">
                        <p className="text-xs text-[#7D707B]">
                          <strong style={{ color: attention.accent }}>Diagnóstico:</strong>{' '}
                          {attention.recommendation}
                        </p>

                        <button
                          type="button"
                          onClick={() => toggleNotebook(topic.id)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9333EA] hover:underline cursor-pointer"
                        >
                          Caderno de Erros & Anotações
                          {isNotebookOpen ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>

                      {isNotebookOpen && (
                        <div className="mt-4 rounded-2xl bg-[#FFFDFB] border border-[#F3EAEF] p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-[11px] font-semibold text-[#7D707B] mb-1">
                              Artigos de Lei Cobrados
                            </label>
                            <textarea
                              rows={2}
                              readOnly={!isAdmin}
                              value={topic.errorNotebook.leiArticles}
                              onChange={(e) =>
                                isAdmin &&
                                onUpdateErrorNotebook(activeSubject.id, topic.id, {
                                  ...topic.errorNotebook,
                                  leiArticles: e.target.value,
                                })
                              }
                              placeholder={isAdmin ? "Ex: Art. 37, § 6º CF; Súmula 473 STF..." : "Nenhum artigo anotado."}
                              className={`w-full rounded-xl border border-[#F3EAEF] bg-white p-2.5 text-xs text-[#3B323A] ${
                                !isAdmin ? 'cursor-default' : ''
                              }`}
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-[#7D707B] mb-1">
                              Pegadinhas de Banca (Cebraspe, FGV, FCC)
                            </label>
                            <textarea
                              rows={2}
                              readOnly={!isAdmin}
                              value={topic.errorNotebook.examTraps}
                              onChange={(e) =>
                                isAdmin &&
                                onUpdateErrorNotebook(activeSubject.id, topic.id, {
                                  ...topic.errorNotebook,
                                  examTraps: e.target.value,
                                })
                              }
                              placeholder={isAdmin ? "Ex: Banca troca prazo prescricional por decadencial..." : "Nenhuma pegadinha anotada."}
                              className={`w-full rounded-xl border border-[#F3EAEF] bg-white p-2.5 text-xs text-[#3B323A] ${
                                !isAdmin ? 'cursor-default' : ''
                              }`}
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-[#7D707B] mb-1">
                              Links & Referências de Material
                            </label>
                            <input
                              type="text"
                              readOnly={!isAdmin}
                              value={topic.errorNotebook.materialLinks}
                              onChange={(e) =>
                                isAdmin &&
                                onUpdateErrorNotebook(activeSubject.id, topic.id, {
                                  ...topic.errorNotebook,
                                  materialLinks: e.target.value,
                                })
                              }
                              placeholder={isAdmin ? "Ex: Informativo 1090 STF / Caderno PDF Aula 04" : "Sem links registrados."}
                              className={`w-full rounded-xl border border-[#F3EAEF] bg-white px-3 py-2 text-xs text-[#3B323A] ${
                                !isAdmin ? 'cursor-default' : ''
                              }`}
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-[#7D707B] mb-1">
                              Anotações Livres
                            </label>
                            <input
                              type="text"
                              readOnly={!isAdmin}
                              value={topic.errorNotebook.notes}
                              onChange={(e) =>
                                isAdmin &&
                                onUpdateErrorNotebook(activeSubject.id, topic.id, {
                                  ...topic.errorNotebook,
                                  notes: e.target.value,
                                })
                              }
                              placeholder={isAdmin ? "Observações para revisão rápida..." : "Sem observações."}
                              className={`w-full rounded-xl border border-[#F3EAEF] bg-white px-3 py-2 text-xs text-[#3B323A] ${
                                !isAdmin ? 'cursor-default' : ''
                              }`}
                            />
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* SRS TAB */
        <div className="space-y-6">
          <section className="laurea-card p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="font-editorial text-xl font-semibold text-[#3B323A] flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#9333EA]" />
                  Sistema de Repetição Espaçada Adaptativa
                </h2>
                <p className="text-xs text-[#7D707B] mt-1">
                  Padrão <strong>D+7 e D+30</strong> (sem D+1). Se acerto &lt; 65%, o ciclo encurta para{' '}
                  <strong>D+3</strong> com Alerta Vermelho; se &ge; 85%, avança para o próximo intervalo.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => onUpdateSRSCycles([7, 30])}
                  className="rounded-full border border-[#E9D5FF] bg-[#F3E8FF]/60 px-3 py-1 text-[11px] font-semibold text-[#581C87] hover:bg-[#F3E8FF] cursor-pointer disabled:opacity-50"
                >
                  D+7 e D+30 (Padrão)
                </button>
                <button
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => onUpdateSRSCycles([7, 15, 30])}
                  className="rounded-full border border-[#F3EAEF] bg-white px-3 py-1 text-[11px] font-semibold text-[#7D707B] hover:text-[#3B323A] cursor-pointer disabled:opacity-50"
                >
                  D+7, D+15 e D+30
                </button>
                <button
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => onUpdateSRSCycles([7, 15, 30, 60])}
                  className="rounded-full border border-[#F3EAEF] bg-white px-3 py-1 text-[11px] font-semibold text-[#7D707B] hover:text-[#3B323A] cursor-pointer disabled:opacity-50"
                >
                  D+7, D+15, D+30 e D+60
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F3EAEF]">
              <span className="text-xs font-semibold text-[#7D707B]">Intervalos ativos (dias):</span>
              {workspace.planningConfig.srsCycles.map((cycle, idx) => (
                <div
                  key={`${idx}_${cycle}`}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#E9D5FF] bg-[#F3E8FF]/45 px-2 py-1"
                >
                  <span className="text-[11px] font-bold text-[#581C87]">D+</span>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    disabled={!isAdmin}
                    value={cycle}
                    onChange={(e) => {
                      const next = [...workspace.planningConfig.srsCycles];
                      next[idx] = Math.max(1, Number(e.target.value) || 1);
                      onUpdateSRSCycles(normalizeSrsCycles(next));
                    }}
                    aria-label={`Ciclo SRS ${idx + 1}`}
                    className={`tabular-nums w-11 bg-transparent text-center text-xs font-bold text-[#581C87] focus:outline-none ${
                      !isAdmin ? 'cursor-default opacity-80' : ''
                    }`}
                  />
                  {isAdmin && workspace.planningConfig.srsCycles.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSRSCycles(
                          workspace.planningConfig.srsCycles.filter((_, i) => i !== idx)
                        )
                      }
                      aria-label={`Remover ciclo D+${cycle}`}
                      className="text-xs font-bold text-[#9333EA] hover:text-[#EC4899] px-1 cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}

              {isAdmin && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const val = Math.round(Number(customSRSDay));
                    if (!Number.isFinite(val) || val < 1 || val > 365) return;
                    onUpdateSRSCycles(
                      normalizeSrsCycles([...workspace.planningConfig.srsCycles, val])
                    );
                    setCustomSRSDay('');
                  }}
                  className="inline-flex items-center gap-1.5"
                >
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={customSRSDay}
                    onChange={(e) => setCustomSRSDay(e.target.value)}
                    placeholder="Ex: 14"
                    aria-label="Novo intervalo de revisão em dias"
                    className="tabular-nums w-20 rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-2.5 py-1.5 text-xs font-semibold text-[#3B323A]"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-xl border border-[#F3EAEF] bg-white px-3 py-1.5 text-xs font-semibold text-[#3B323A] hover:border-[#9333EA] cursor-pointer"
                  >
                    <Plus className="h-3 w-3" /> Adicionar D+
                  </button>
                </form>
              )}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Overdue */}
            <div className="laurea-card p-5 space-y-3">
              <div className="flex items-center justify-between pb-3 border-b border-[#F3EAEF]">
                <h3 className="font-editorial text-lg font-semibold text-[#9D174D]">
                  Atrasadas (Urgente)
                </h3>
                <span className="tabular-nums text-xs font-bold text-[#EC4899]">
                  {overdueSRS.length}
                </span>
              </div>
              {overdueSRS.length === 0 ? (
                <p className="text-xs text-[#7D707B]">Nenhuma revisão atrasada.</p>
              ) : (
                overdueSRS.map(({ subject, topic }) => (
                  <div
                    key={topic.id}
                    className="rounded-2xl bg-[#FCE7F3]/55 border border-[#FBCFE8] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold text-[#9D174D]">
                        {subject.name}
                      </p>
                      <input
                        type="date"
                        disabled={!isAdmin}
                        value={topic.srs.nextReviewDate ?? ''}
                        onChange={(e) =>
                          isAdmin &&
                          onUpdateTopicDetails(subject.id, topic.id, {
                            nextReviewDate: e.target.value || null,
                          })
                        }
                        aria-label="Editar data da revisão"
                        className={`tabular-nums rounded-md border border-[#FBCFE8] bg-white px-1.5 py-0.5 text-[10px] text-[#3B323A] ${
                          !isAdmin ? 'cursor-default opacity-85' : ''
                        }`}
                      />
                    </div>
                    <p className="text-xs font-semibold text-[#3B323A]">{topic.title}</p>
                    {isAdmin && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setSrsModalTarget({
                              subjectId: subject.id,
                              topicId: topic.id,
                              topicTitle: topic.title,
                            })
                          }
                          className="rounded-full bg-[#EC4899] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#DB2777] cursor-pointer"
                        >
                          Concluir Revisão
                        </button>
                        <button
                          type="button"
                          onClick={() => onStartStudy(subject.id, topic.id, '25/5')}
                          className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#3B323A] border border-[#F3EAEF] cursor-pointer"
                        >
                          Foco 25/5
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Due Today */}
            <div className="laurea-card p-5 space-y-3">
              <div className="flex items-center justify-between pb-3 border-b border-[#F3EAEF]">
                <h3 className="font-editorial text-lg font-semibold text-[#581C87]">
                  Para Hoje
                </h3>
                <span className="tabular-nums text-xs font-bold text-[#9333EA]">
                  {dueTodaySRS.length}
                </span>
              </div>
              {dueTodaySRS.length === 0 ? (
                <p className="text-xs text-[#7D707B]">Todas as revisões de hoje foram concluídas.</p>
              ) : (
                dueTodaySRS.map(({ subject, topic }) => (
                  <div
                    key={topic.id}
                    className="rounded-2xl bg-[#F3E8FF]/60 border border-[#E9D5FF] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold text-[#581C87]">
                        {subject.name} ·{' '}
                        {topic.srs.redAlert
                          ? 'Alerta (D+3)'
                          : `D+${workspace.planningConfig.srsCycles[topic.srs.stageIndex] ?? 7}`}
                      </p>
                      <input
                        type="date"
                        disabled={!isAdmin}
                        value={topic.srs.nextReviewDate ?? ''}
                        onChange={(e) =>
                          isAdmin &&
                          onUpdateTopicDetails(subject.id, topic.id, {
                            nextReviewDate: e.target.value || null,
                          })
                        }
                        aria-label="Editar data da revisão"
                        className={`tabular-nums rounded-md border border-[#E9D5FF] bg-white px-1.5 py-0.5 text-[10px] text-[#3B323A] ${
                          !isAdmin ? 'cursor-default opacity-85' : ''
                        }`}
                      />
                    </div>
                    <p className="text-xs font-semibold text-[#3B323A]">{topic.title}</p>
                    {isAdmin && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setSrsModalTarget({
                              subjectId: subject.id,
                              topicId: topic.id,
                              topicTitle: topic.title,
                            })
                          }
                          className="rounded-full bg-[#9333EA] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#7E22CE] cursor-pointer"
                        >
                          Concluir Revisão
                        </button>
                        <button
                          type="button"
                          onClick={() => onStartStudy(subject.id, topic.id, '25/5')}
                          className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#3B323A] border border-[#F3EAEF] cursor-pointer"
                        >
                          Foco 25/5
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Upcoming 7 Days */}
            <div className="laurea-card p-5 space-y-3">
              <div className="flex items-center justify-between pb-3 border-b border-[#F3EAEF]">
                <h3 className="font-editorial text-lg font-semibold text-[#3B323A]">
                  Próximos 7 Dias
                </h3>
                <span className="tabular-nums text-xs font-bold text-[#10B981]">
                  {upcoming7DaysSRS.length}
                </span>
              </div>
              {upcoming7DaysSRS.length === 0 ? (
                <p className="text-xs text-[#7D707B]">Nenhuma revisão prevista nos próximos 7 dias.</p>
              ) : (
                upcoming7DaysSRS.map(({ subject, topic }) => (
                  <div
                    key={topic.id}
                    className="rounded-2xl bg-[#FFFDFB] border border-[#F3EAEF] p-3.5"
                  >
                    <div className="flex items-center justify-between text-[11px] text-[#7D707B]">
                      <span
                        className="font-semibold"
                        style={{ color: getThemePalette(subject.color).accent }}
                      >
                        {subject.name}
                      </span>
                      <input
                        type="date"
                        disabled={!isAdmin}
                        value={topic.srs.nextReviewDate ?? ''}
                        onChange={(e) =>
                          isAdmin &&
                          onUpdateTopicDetails(subject.id, topic.id, {
                            nextReviewDate: e.target.value || null,
                          })
                        }
                        aria-label="Editar data da revisão"
                        className={`tabular-nums rounded-md border border-[#F3EAEF] bg-white px-1.5 py-0.5 text-[10px] text-[#3B323A] ${
                          !isAdmin ? 'cursor-default opacity-85' : ''
                        }`}
                      />
                    </div>
                    <p className="text-xs font-semibold text-[#3B323A] mt-1">{topic.title}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Review History */}
          <section className="laurea-card p-6">
            <h3 className="font-editorial text-xl font-semibold text-[#3B323A] mb-3">
              Histórico de Revisões Executadas
            </h3>
            {reviewHistory.length === 0 ? (
              <p className="text-xs text-[#7D707B]">
                Conclua uma revisão para visualizar a adaptação de intervalos aqui.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#F3EAEF] text-[#7D707B]">
                      <th className="py-2 pr-4 font-semibold">Data</th>
                      <th className="py-2 pr-4 font-semibold">Disciplina & Tópico</th>
                      <th className="py-2 pr-4 font-semibold text-right">Questões</th>
                      <th className="py-2 pr-4 font-semibold text-right">Acerto</th>
                      <th className="py-2 font-semibold text-right">Próximo Ciclo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3EAEF]">
                    {reviewHistory.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2.5 pr-4 tabular-nums text-[#7D707B]">
                          {formatDatePTBR(item.date)}
                        </td>
                        <td className="py-2.5 pr-4 font-medium text-[#3B323A]">
                          {item.subjectName} · {item.topicTitle}
                        </td>
                        <td className="py-2.5 pr-4 text-right tabular-nums text-[#7D707B]">
                          {item.questionsCorrect}/{item.questionsTotal}
                        </td>
                        <td className="py-2.5 pr-4 text-right tabular-nums font-bold">
                          <span
                            style={{
                              color:
                                item.accuracyPct < 65
                                  ? '#EC4899'
                                  : item.accuracyPct >= 85
                                  ? '#10B981'
                                  : '#F97316',
                            }}
                          >
                            {item.accuracyPct}%
                          </span>
                        </td>
                        <td className="py-2.5 text-right tabular-nums font-semibold text-[#3B323A]">
                          D+{item.intervalAppliedDays}
                          {item.outcome === 'encurtado_alerta' ? ' (Alerta)' : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Edit Subject Modal */}
      {editingSubjectOpen && activeSubject && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B323A]/30 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onUpdateSubject(activeSubject.id, {
                name: subName.trim() || 'Disciplina',
                weight: subWeight,
                difficulty: subDiff,
                color: subColor,
              });
              setEditingSubjectOpen(false);
            }}
            className="w-full max-w-md rounded-[24px] border border-[#F3EAEF] bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#F3EAEF]">
              <h3 className="font-editorial text-xl font-semibold text-[#3B323A]">
                Editar Disciplina
              </h3>
              <button
                type="button"
                onClick={() => setEditingSubjectOpen(false)}
                className="p-1 text-[#7D707B] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#7D707B] mb-1">Nome</label>
              <input
                type="text"
                value={subName}
                onChange={(e) => setSubName(e.target.value)}
                className="w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-sm font-semibold"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#7D707B] mb-1">
                  Peso (1 a 5)
                </label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={subWeight}
                  onChange={(e) =>
                    setSubWeight(Math.min(5, Math.max(1, Number(e.target.value) || 1)))
                  }
                  className="tabular-nums w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#7D707B] mb-1">
                  Dificuldade
                </label>
                <select
                  value={subDiff}
                  onChange={(e) => setSubDiff(e.target.value as DifficultyLevel)}
                  className="w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-xs"
                >
                  <option value="baixa">Baixa</option>
                  <option value="media">Média</option>
                  <option value="alta">Alta</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#7D707B] mb-1.5">Cor</label>
              <div className="flex gap-2">
                {PASTEL_ORDER.map((c) => {
                  const p = getThemePalette(c);
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setSubColor(c)}
                      className={`h-7 w-7 rounded-full border cursor-pointer ${
                        subColor === c ? 'ring-2 ring-[#3B323A]' : ''
                      }`}
                      style={{ backgroundColor: p.surface, borderColor: p.accent }}
                    />
                  );
                })}
              </div>
            </div>
            <div className="flex items-center justify-between pt-2">
              {workspace.subjects.length > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteSubject(activeSubject.id);
                    setEditingSubjectOpen(false);
                  }}
                  className="text-xs font-semibold text-[#EC4899] hover:underline cursor-pointer"
                >
                  Excluir Disciplina
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingSubjectOpen(false)}
                  className="rounded-full border border-[#F3EAEF] px-4 py-2 text-xs font-semibold text-[#7D707B] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-full bg-[#3B323A] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Salvar
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Add Subject Modal */}
      {addingSubjectOpen && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B323A]/30 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newSubName.trim()) return;
              onAddSubject(newSubName.trim(), newSubWeight, newSubDiff, newSubColor);
              setNewSubName('');
              setAddingSubjectOpen(false);
            }}
            className="w-full max-w-md rounded-[24px] border border-[#F3EAEF] bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#F3EAEF]">
              <h3 className="font-editorial text-xl font-semibold text-[#3B323A]">
                Nova Disciplina no Edital
              </h3>
              <button
                type="button"
                onClick={() => setAddingSubjectOpen(false)}
                className="p-1 text-[#7D707B] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#7D707B] mb-1">Nome</label>
              <input
                type="text"
                value={newSubName}
                onChange={(e) => setNewSubName(e.target.value)}
                placeholder="Ex: Direito Tributário"
                className="w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-sm font-semibold"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#7D707B] mb-1">
                  Peso (1 a 5)
                </label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={newSubWeight}
                  onChange={(e) =>
                    setNewSubWeight(Math.min(5, Math.max(1, Number(e.target.value) || 1)))
                  }
                  className="tabular-nums w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#7D707B] mb-1">
                  Dificuldade
                </label>
                <select
                  value={newSubDiff}
                  onChange={(e) => setNewSubDiff(e.target.value as DifficultyLevel)}
                  className="w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-xs"
                >
                  <option value="baixa">Baixa</option>
                  <option value="media">Média</option>
                  <option value="alta">Alta</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#7D707B] mb-1.5">Cor</label>
              <div className="flex gap-2">
                {PASTEL_ORDER.map((c) => {
                  const p = getThemePalette(c);
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewSubColor(c)}
                      className={`h-7 w-7 rounded-full border cursor-pointer ${
                        newSubColor === c ? 'ring-2 ring-[#3B323A]' : ''
                      }`}
                      style={{ backgroundColor: p.surface, borderColor: p.accent }}
                    />
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddingSubjectOpen(false)}
                className="rounded-full border border-[#F3EAEF] px-4 py-2 text-xs font-semibold text-[#7D707B] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-full bg-[#EC4899] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Criar Disciplina
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SRS Review Completion Modal */}
      {srsModalTarget && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B323A]/30 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={submitSRSReview}
            className="w-full max-w-md rounded-[24px] border border-[#F3EAEF] bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-[#9333EA]">
              <CheckCircle2 className="h-4 w-4" /> Registrar Bateria de Revisão SRS
            </div>
            <h3 className="font-editorial text-xl font-semibold text-[#3B323A]">
              {srsModalTarget.topicTitle}
            </h3>
            <p className="text-xs text-[#7D707B]">
              Informe quantas questões você resolveu nesta revisão para o algoritmo recalcular o
              próximo intervalo.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#7D707B] mb-1">
                  Total de Questões
                </label>
                <input
                  type="number"
                  min={1}
                  value={srsTotal}
                  onChange={(e) => setSrsTotal(e.target.value)}
                  className="tabular-nums w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-sm font-semibold text-[#3B323A]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#7D707B] mb-1">Acertos</label>
                <input
                  type="number"
                  min={0}
                  value={srsCorrect}
                  onChange={(e) => setSrsCorrect(e.target.value)}
                  className="tabular-nums w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-sm font-semibold text-[#3B323A]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSrsModalTarget(null)}
                className="rounded-full border border-[#F3EAEF] px-4 py-2 text-xs font-semibold text-[#7D707B] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-full bg-[#9333EA] px-5 py-2 text-xs font-semibold text-white hover:bg-[#7E22CE] cursor-pointer"
              >
                Salvar & Adaptar Ciclo
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
