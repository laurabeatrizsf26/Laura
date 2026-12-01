import React, { useMemo, useState } from 'react';
import {
  FileText,
  Wand2,
  Plus,
  Trash2,
  Calendar,
  Clock,
  CheckCircle2,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import {
  DifficultyLevel,
  EditalRecord,
  ParsedSubjectDraft,
  PastelTheme,
  PlanningConfig,
  Subject,
  WeeklyAvailability,
} from '../types';
import { addDaysISO, getTodayISO } from '../data/seedData';
import {
  SAMPLE_EDITAL_TEXT,
  analyzeScheduleWorkloadFit,
  diffDaysISO,
  isLegacyDefaultSrsCycles,
  normalizeSrsCycles,
  parseEditalText,
  previewEditalMerge,
} from '../utils/editalEngine';
import { PASTEL_ORDER, formatDatePTBR, getThemePalette } from '../utils/theme';

interface EditalImporterViewProps {
  currentConfig: PlanningConfig;
  existingSubjects: Subject[];
  existingEditais?: EditalRecord[];
  onGenerateSchedule: (
    drafts: ParsedSubjectDraft[],
    config: PlanningConfig,
    scheduleMode: 'replace_pending' | 'append'
  ) => void;
  isAdmin?: boolean;
}

type HorizonMode = 'days' | 'months' | 'years' | 'examDate';

const WEEKDAY_LABELS: Array<{ key: keyof WeeklyAvailability; label: string }> = [
  { key: 'mon', label: 'Seg' },
  { key: 'tue', label: 'Ter' },
  { key: 'wed', label: 'Qua' },
  { key: 'thu', label: 'Qui' },
  { key: 'fri', label: 'Sex' },
  { key: 'sat', label: 'Sáb' },
  { key: 'sun', label: 'Dom' },
];

export const EditalImporterView: React.FC<EditalImporterViewProps> = ({
  currentConfig,
  existingSubjects,
  existingEditais = [],
  onGenerateSchedule,
  isAdmin = true,
}) => {
  const today = getTodayISO();
  const [rawText, setRawText] = useState('');
  const [drafts, setDrafts] = useState<ParsedSubjectDraft[]>(() => parseEditalText(SAMPLE_EDITAL_TEXT));
  const [hasParsedUserText, setHasParsedUserText] = useState(false);

  const [examTitle, setExamTitle] = useState(currentConfig.examTitle || 'Concurso Alvo');
  const [startDate, setStartDate] = useState(today);
  const [horizonMode, setHorizonMode] = useState<HorizonMode>('months');
  const [horizonAmount, setHorizonAmount] = useState<number>(3);
  const [customExamDate, setCustomExamDate] = useState<string>(currentConfig.examDate || addDaysISO(today, 90));
  const [customBufferDays, setCustomBufferDays] = useState<number | null>(currentConfig.revisionBufferDays ?? null);
  const [weeklyHours, setWeeklyHours] = useState<WeeklyAvailability>(currentConfig.weeklyHours);
  const [srsCycles, setSrsCycles] = useState<number[]>(() =>
    isLegacyDefaultSrsCycles(currentConfig.srsCycles)
      ? [7, 30]
      : normalizeSrsCycles(currentConfig.srsCycles)
  );
  const [customCycleInput, setCustomCycleInput] = useState<string>('');
  const [newTopicInputs, setNewTopicInputs] = useState<Record<string, string>>({});
  const [scheduleMode, setScheduleMode] = useState<'replace_pending' | 'append'>('replace_pending');

  const mergePreview = useMemo(
    () => previewEditalMerge(existingSubjects, drafts),
    [existingSubjects, drafts]
  );

  const computedExamDate = useMemo(() => {
    if (horizonMode === 'examDate') {
      return customExamDate > startDate ? customExamDate : addDaysISO(startDate, 30);
    }
    const safeAmt = Math.max(1, horizonAmount);
    if (horizonMode === 'days') return addDaysISO(startDate, safeAmt);
    if (horizonMode === 'months') return addDaysISO(startDate, safeAmt * 30);
    return addDaysISO(startDate, safeAmt * 365);
  }, [horizonMode, horizonAmount, customExamDate, startDate]);

  const spanDays = Math.max(7, diffDaysISO(startDate, computedExamDate));
  const defaultBufferDays = spanDays > 21 ? 15 : Math.max(2, Math.floor(spanDays * 0.2));
  const activeBufferDays = customBufferDays !== null ? customBufferDays : defaultBufferDays;

  const totalWeeklyHours = useMemo(() => {
    return (
      weeklyHours.mon +
      weeklyHours.tue +
      weeklyHours.wed +
      weeklyHours.thu +
      weeklyHours.fri +
      weeklyHours.sat +
      weeklyHours.sun
    );
  }, [weeklyHours]);

  const totalTopicsCount = useMemo(
    () => drafts.reduce((sum, d) => sum + d.topics.length, 0),
    [drafts]
  );

  const bufferDays = activeBufferDays;

  const workloadFit = useMemo(
    () =>
      analyzeScheduleWorkloadFit(drafts, {
        ...currentConfig,
        examTitle,
        startDate,
        examDate: computedExamDate,
        weeklyHours,
        srsCycles,
        revisionBufferDays: activeBufferDays,
      }),
    [drafts, currentConfig, examTitle, startDate, computedExamDate, weeklyHours, srsCycles, activeBufferDays]
  );

  const handleAddCustomCycleDay = () => {
    const val = Math.round(Number(customCycleInput));
    if (!Number.isFinite(val) || val < 1 || val > 365) return;
    setSrsCycles((prev) => normalizeSrsCycles([...prev, val]));
    setCustomCycleInput('');
  };

  const handleRemoveCycleDay = (dayToRemove: number) => {
    setSrsCycles((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((d) => d !== dayToRemove);
    });
  };

  const applyIntensityPreset = (preset: 'intensivo' | 'moderado' | 'fim_de_semana') => {
    if (preset === 'intensivo') {
      setWeeklyHours({ mon: 5, tue: 5, wed: 5, thu: 5, fri: 5, sat: 6, sun: 4 });
      setHorizonMode('months');
      setHorizonAmount(3);
    } else if (preset === 'moderado') {
      setWeeklyHours({ mon: 4, tue: 4, wed: 4, thu: 4, fri: 4, sat: 3, sun: 2 });
      setHorizonMode('months');
      setHorizonAmount(4);
    } else if (preset === 'fim_de_semana') {
      setWeeklyHours({ mon: 2, tue: 2, wed: 2, thu: 2, fri: 2, sat: 6, sun: 6 });
      setHorizonMode('months');
      setHorizonAmount(6);
    }
  };

  const handleLoadSample = () => {
    setRawText(SAMPLE_EDITAL_TEXT);
    const parsed = parseEditalText(SAMPLE_EDITAL_TEXT);
    setDrafts(parsed);
    setHasParsedUserText(true);
  };

  const handleParseText = () => {
    if (!rawText.trim()) return;
    const parsed = parseEditalText(rawText);
    if (parsed.length > 0) {
      setDrafts(parsed);
      setHasParsedUserText(true);
    }
  };

  const handleUpdateDraft = (id: string, patch: Partial<ParsedSubjectDraft>) => {
    setDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  const handleRemoveDraft = (id: string) => {
    setDrafts((prev) => prev.filter((d) => d.id !== id));
  };

  const handleAddBlankSubject = () => {
    const idx = drafts.length;
    setDrafts((prev) => [
      ...prev,
      {
        id: `draft_custom_${Date.now()}`,
        name: 'Nova Disciplina',
        weight: 3,
        difficulty: 'media',
        color: PASTEL_ORDER[idx % PASTEL_ORDER.length],
        topics: ['1. Tópico inicial'],
      },
    ]);
  };

  const handleAddTopicToDraft = (draftId: string) => {
    const text = (newTopicInputs[draftId] || '').trim();
    if (!text) return;
    setDrafts((prev) =>
      prev.map((d) => (d.id === draftId ? { ...d, topics: [...d.topics, text] } : d))
    );
    setNewTopicInputs((prev) => ({ ...prev, [draftId]: '' }));
  };

  const handleRemoveTopic = (draftId: string, topicIndex: number) => {
    setDrafts((prev) =>
      prev.map((d) =>
        d.id === draftId
          ? { ...d, topics: d.topics.filter((_, idx) => idx !== topicIndex) }
          : d
      )
    );
  };

  const handleGenerate = () => {
    if (drafts.length === 0) return;
    onGenerateSchedule(
      drafts,
      {
        ...currentConfig,
        examTitle: examTitle.trim() || 'Plano de Estudos Läurea',
        startDate,
        examDate: computedExamDate,
        weeklyHours,
        srsCycles: normalizeSrsCycles(srsCycles),
        revisionBufferDays: activeBufferDays,
      },
      scheduleMode
    );
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="laurea-card p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#9333EA] flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" />
              Parser Multi-formato & Distribuição Ponderada
            </p>
            <h1 className="font-editorial text-3xl font-semibold text-[#3B323A] mt-1">
              Importar & Engenhar Edital
            </h1>
            <p className="text-sm text-[#7D707B] mt-1 max-w-2xl">
              Cole o texto bruto do PDF do edital. O motor identifica disciplinas, quebra tópicos
              numerados e distribui sua carga horária com reserva automática das últimas duas
              semanas para Revisão Final e Simulados.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLoadSample}
            className="inline-flex items-center gap-2 rounded-full border border-[#E9D5FF] bg-[#F3E8FF] px-4 py-2.5 text-xs font-semibold text-[#581C87] hover:bg-[#E9D5FF]/70 transition-colors shrink-0 cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" />
            Carregar Edital Exemplo (Concursos)
          </button>
        </div>

        {!isAdmin && (
          <div className="mt-4 rounded-2xl border border-[#FBCFE8] bg-[#FFF5F8] p-4 text-xs text-[#9D174D] flex items-center gap-3">
            <AlertTriangle className="h-4 w-4 text-[#EC4899] shrink-0" />
            <div>
              <p className="font-semibold">Modo Visualização (Convidado)</p>
              <p className="text-[11px] text-[#7D707B] mt-0.5">
                Você pode simular o parser e explorar as distribuições calculadas, mas a integração ao cronograma oficial é restrita a administradores.
              </p>
            </div>
          </div>
        )}

        {/* Textarea Parser */}
        <div className="mt-6">
          <label htmlFor="edital-raw-input" className="block text-xs font-semibold text-[#3B323A] mb-2">
            Texto do Edital (cole diretamente do PDF)
          </label>
          <textarea
            id="edital-raw-input"
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={7}
            placeholder="Ex:&#10;DIREITO CONSTITUCIONAL: 1. Constituição: conceito e classificações. 1.1 Poder constituinte. 2. Direitos fundamentais...&#10;DIREITO PENAL: 1. Princípios penais; 2. Teoria do crime..."
            className="w-full rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-4 text-sm text-[#3B323A] placeholder:text-[#7D707B]/60 focus:outline-none focus:ring-2 focus:ring-[#EC4899]/40"
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#7D707B]">
              {hasParsedUserText
                ? `Estrutura detectada: ${drafts.length} disciplina(s) e ${totalTopicsCount} tópico(s).`
                : 'Pré-visualização abaixo pronta para edição ou cole seu edital acima.'}
            </p>
            <button
              type="button"
              onClick={handleParseText}
              disabled={!rawText.trim()}
              className="inline-flex items-center gap-2 rounded-full bg-[#3B323A] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#524650] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Wand2 className="h-3.5 w-3.5 text-[#FCE7F3]" />
              Analisar & Estruturar Edital
            </button>
          </div>
        </div>
      </section>

      {/* Pre-Generation Review Table */}
      <section className="laurea-card p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#F3EAEF]">
          <div>
            <h2 className="font-editorial text-2xl font-semibold text-[#3B323A]">
              Editor de Revisão Pré-Geração
            </h2>
            <p className="text-xs text-[#7D707B] mt-0.5">
              Integração inteligente: disciplinas e subtópicos idênticos ou similares aos já
              cadastrados são reaproveitados automaticamente sem apagar seu histórico.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddBlankSubject}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#F3EAEF] bg-white px-4 py-2 text-xs font-semibold text-[#3B323A] hover:bg-[#F9F4F7] cursor-pointer shrink-0"
          >
            <Plus className="h-3.5 w-3.5" /> Nova Disciplina
          </button>
        </div>

        {/* Live Merge & Deduplication Preview Strip */}
        <div className="mt-4 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5]/60 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <p className="font-semibold text-[#065F46]">
              Prévia de integração segura (sem duplicações e sem perda de dados):
            </p>
            <p className="text-[#065F46]/90 tabular-nums">
              <strong>{mergePreview.summary.matchedSubjects}</strong> disciplina(s) macro já
              cadastrada(s) será(ão) reaproveitada(s) ·{' '}
              <strong>{mergePreview.summary.createdSubjects}</strong> nova(s) ·{' '}
              <strong>{mergePreview.summary.matchedTopics}</strong> subtópico(s) já existente(s)
              preservado(s) · <strong>{mergePreview.summary.createdTopics}</strong> novo(s)
              {mergePreview.summary.skippedDuplicates > 0
                ? ` · ${mergePreview.summary.skippedDuplicates} duplicata(s) filtrada(s)`
                : ''}
            </p>
          </div>
          {existingEditais.length > 0 && (
            <span className="rounded-full bg-white border border-[#A7F3D0] px-3 py-1 text-[11px] font-semibold text-[#065F46] tabular-nums">
              {existingEditais.length} edital(is) já integrado(s)
            </span>
          )}
        </div>

        <div className="mt-5 space-y-4">
          {drafts.map((draft) => {
            const palette = getThemePalette(draft.color);
            const draftPreview = mergePreview.previews[draft.id];
            const matchedSubject = draftPreview?.matchedSubject;
            return (
              <div
                key={draft.id}
                className="rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  {matchedSubject ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] border border-[#86EFAC] px-3 py-0.5 text-[11px] font-semibold text-[#065F46]">
                      ✓ Já consta no site (vínculo automático: {matchedSubject.name})
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F3E8FF] border border-[#D8B4FE] px-3 py-0.5 text-[11px] font-semibold text-[#581C87]">
                      + Nova disciplina macro a incluir
                    </span>
                  )}
                  <span className="text-[11px] text-[#7D707B] tabular-nums">
                    {draft.topics.length} subtópico(s)
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                  <div className="lg:col-span-4">
                    <label className="block text-[11px] font-semibold text-[#7D707B] mb-1">
                      Disciplina
                    </label>
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) => handleUpdateDraft(draft.id, { name: e.target.value })}
                      className="w-full rounded-xl border border-[#F3EAEF] bg-white px-3 py-2 text-sm font-semibold text-[#3B323A]"
                    />
                  </div>

                  <div className="lg:col-span-3">
                    <label className="block text-[11px] font-semibold text-[#7D707B] mb-1">
                      Peso no Edital (1 a 5)
                    </label>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => handleUpdateDraft(draft.id, { weight: w })}
                          className={`tabular-nums flex-1 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                            draft.weight === w
                              ? 'bg-[#3B323A] text-white border-[#3B323A]'
                              : 'bg-white text-[#7D707B] border-[#F3EAEF] hover:text-[#3B323A]'
                          }`}
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="lg:col-span-3">
                    <label className="block text-[11px] font-semibold text-[#7D707B] mb-1">
                      Dificuldade Pessoal
                    </label>
                    <select
                      value={draft.difficulty}
                      onChange={(e) =>
                        handleUpdateDraft(draft.id, {
                          difficulty: e.target.value as DifficultyLevel,
                        })
                      }
                      className="w-full rounded-xl border border-[#F3EAEF] bg-white px-3 py-2 text-xs font-semibold text-[#3B323A]"
                    >
                      <option value="baixa">Baixa (1.0x)</option>
                      <option value="media">Média (1.35x)</option>
                      <option value="alta">Alta (1.75x)</option>
                    </select>
                  </div>

                  <div className="lg:col-span-2 flex items-end justify-between gap-2 pt-4 lg:pt-0">
                    <div className="flex items-center gap-1">
                      {PASTEL_ORDER.map((c) => {
                        const p = getThemePalette(c);
                        return (
                          <button
                            key={c}
                            type="button"
                            onClick={() => handleUpdateDraft(draft.id, { color: c as PastelTheme })}
                            aria-label={`Cor ${p.label}`}
                            className={`h-5 w-5 rounded-full border cursor-pointer transition-transform ${
                              draft.color === c ? 'scale-110 ring-2 ring-[#3B323A]' : ''
                            }`}
                            style={{ backgroundColor: p.surface, borderColor: p.accent }}
                          />
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveDraft(draft.id)}
                      aria-label={`Remover ${draft.name}`}
                      className="p-2 rounded-lg text-[#7D707B] hover:text-[#EC4899] hover:bg-[#FCE7F3]/40 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Topics inside draft */}
                <div className="mt-4 pt-3 border-t border-[#F3EAEF]">
                  <p className="text-[11px] font-semibold text-[#7D707B] mb-2">
                    Tópicos detectados ({draft.topics.length})
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {draft.topics.map((topicTitle, tIdx) => {
                      const matchedTopic = draftPreview?.topicMatches[tIdx]?.matchedTopic;
                      return (
                        <div
                          key={`${draft.id}_t_${tIdx}`}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[#F3EAEF] bg-white px-3 py-1.5 text-xs text-[#3B323A]"
                        >
                          <span
                            className="inline-block w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: palette.accent }}
                          />
                          <input
                            type="text"
                            value={topicTitle}
                            onChange={(e) =>
                              setDrafts((prev) =>
                                prev.map((d) =>
                                  d.id === draft.id
                                    ? {
                                        ...d,
                                        topics: d.topics.map((t, i) =>
                                          i === tIdx ? e.target.value : t
                                        ),
                                      }
                                    : d
                                )
                              )
                            }
                            aria-label={`Editar tópico ${tIdx + 1}`}
                            className="flex-1 min-w-0 bg-transparent text-xs text-[#3B323A] focus:outline-none focus:ring-1 focus:ring-[#EC4899]/40 rounded px-1"
                          />
                          {matchedTopic ? (
                            <span
                              title={`Já cadastrado como: ${matchedTopic.title}`}
                              className="shrink-0 rounded-md bg-[#DCFCE7] px-1.5 py-0.5 text-[10px] font-semibold text-[#065F46]"
                            >
                              {matchedTopic.status === 'concluido'
                                ? 'Já concluído'
                                : matchedTopic.status === 'em_andamento'
                                ? 'Já iniciado'
                                : 'Já existe'}
                            </span>
                          ) : (
                            <span className="shrink-0 rounded-md bg-[#F3E8FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#581C87]">
                              Novo
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveTopic(draft.id, tIdx)}
                            className="text-[#7D707B] hover:text-[#EC4899] shrink-0 cursor-pointer"
                            aria-label="Remover tópico"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-2.5 flex gap-2">
                    <input
                      type="text"
                      value={newTopicInputs[draft.id] || ''}
                      onChange={(e) =>
                        setNewTopicInputs((prev) => ({ ...prev, [draft.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddTopicToDraft(draft.id);
                        }
                      }}
                      placeholder="Adicionar tópico manual nesta disciplina..."
                      className="flex-1 rounded-xl border border-[#F3EAEF] bg-white px-3 py-1.5 text-xs text-[#3B323A]"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddTopicToDraft(draft.id)}
                      className="rounded-xl border border-[#F3EAEF] bg-white px-3 py-1.5 text-xs font-semibold text-[#3B323A] hover:bg-[#F9F4F7] cursor-pointer"
                    >
                      + Tópico
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Temporal Planning & Weekly Availability */}
      <section className="laurea-card p-6 sm:p-8">
        <h2 className="font-editorial text-2xl font-semibold text-[#3B323A]">
          Parâmetros Temporais & Disponibilidade Semanal
        </h2>
        <p className="text-xs text-[#7D707B] mt-0.5">
          O algoritmo reserva os últimos {bufferDays} dias antes da prova para Revisão Final & Simulados.
        </p>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="plan-exam-title" className="block text-xs font-semibold text-[#7D707B] mb-1">
              Nome do Projeto / Concurso
            </label>
            <input
              id="plan-exam-title"
              type="text"
              value={examTitle}
              onChange={(e) => setExamTitle(e.target.value)}
              className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-sm font-medium text-[#3B323A]"
            />
          </div>

          <div>
            <label htmlFor="plan-start-date" className="block text-xs font-semibold text-[#7D707B] mb-1">
              Data de Início
            </label>
            <input
              id="plan-start-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="tabular-nums w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-sm text-[#3B323A]"
            />
          </div>

          <div>
            <label htmlFor="plan-horizon-mode" className="block text-xs font-semibold text-[#7D707B] mb-1">
              Horizonte de Estudo
            </label>
            <select
              id="plan-horizon-mode"
              value={horizonMode}
              onChange={(e) => setHorizonMode(e.target.value as HorizonMode)}
              className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-sm text-[#3B323A]"
            >
              <option value="days">Dias</option>
              <option value="months">Meses</option>
              <option value="years">Anos</option>
              <option value="examDate">Data Alvo da Prova</option>
            </select>
          </div>

          <div>
            {horizonMode === 'examDate' ? (
              <>
                <label htmlFor="plan-exam-date" className="block text-xs font-semibold text-[#7D707B] mb-1">
                  Data Alvo da Prova
                </label>
                <input
                  id="plan-exam-date"
                  type="date"
                  value={customExamDate}
                  onChange={(e) => setCustomExamDate(e.target.value)}
                  className="tabular-nums w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-sm text-[#3B323A]"
                />
              </>
            ) : (
              <>
                <label htmlFor="plan-horizon-amt" className="block text-xs font-semibold text-[#7D707B] mb-1">
                  Quantidade ({horizonMode === 'days' ? 'dias' : horizonMode === 'months' ? 'meses' : 'anos'})
                </label>
                <input
                  id="plan-horizon-amt"
                  type="number"
                  min={1}
                  max={horizonMode === 'years' ? 5 : 365}
                  value={horizonAmount}
                  onChange={(e) => setHorizonAmount(Number(e.target.value) || 1)}
                  className="tabular-nums w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-sm text-[#3B323A]"
                />
              </>
            )}
          </div>
        </div>

        {/* Study Intensity & Period Presets */}
        <div className="mt-6 rounded-2xl border border-[#F3EAEF] bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#3B323A] flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#EC4899]" />
              Assistente de Cronograma · Perfis de Intensidade & Tempo
            </span>
            <span className="text-[11px] text-[#7D707B]">
              Selecione um ritmo predefinido ou ajuste manualmente abaixo
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => applyIntensityPreset('intensivo')}
              className="rounded-xl border border-[#F3EAEF] bg-[#FCE7F3]/30 px-3 py-2 text-left hover:border-[#EC4899] cursor-pointer transition"
            >
              <p className="text-xs font-semibold text-[#9D174D]">Intensivo (3 meses)</p>
              <p className="text-[11px] text-[#7D707B] mt-0.5">34h/semana · Foco total</p>
            </button>
            <button
              type="button"
              onClick={() => applyIntensityPreset('moderado')}
              className="rounded-xl border border-[#F3EAEF] bg-[#F3E8FF]/30 px-3 py-2 text-left hover:border-[#9333EA] cursor-pointer transition"
            >
              <p className="text-xs font-semibold text-[#6B21A8]">Moderado (4 meses)</p>
              <p className="text-[11px] text-[#7D707B] mt-0.5">25h/semana · Equilibrado</p>
            </button>
            <button
              type="button"
              onClick={() => applyIntensityPreset('fim_de_semana')}
              className="rounded-xl border border-[#F3EAEF] bg-[#DCFCE7]/30 px-3 py-2 text-left hover:border-[#10B981] cursor-pointer transition"
            >
              <p className="text-xs font-semibold text-[#065F46]">Fim de Semana / Pós-Trabalho</p>
              <p className="text-[11px] text-[#7D707B] mt-0.5">22h/semana · Foco Sáb/Dom</p>
            </button>
          </div>
        </div>

        {/* Granular Weekly Availability */}
        <div className="mt-6">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[#3B323A] flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[#EC4899]" />
              Disponibilidade Semanal Granular (horas por dia)
            </span>
            <span className="tabular-nums text-xs font-semibold text-[#9333EA]">
              Carga semanal: {totalWeeklyHours.toFixed(1)}h
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {WEEKDAY_LABELS.map((day) => (
              <div
                key={day.key}
                className="rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-3 text-center"
              >
                <label
                  htmlFor={`avail-${day.key}`}
                  className="block text-xs font-semibold text-[#7D707B] mb-1.5"
                >
                  {day.label}
                </label>
                <input
                  id={`avail-${day.key}`}
                  type="number"
                  min={0}
                  max={14}
                  step={0.5}
                  value={weeklyHours[day.key]}
                  onChange={(e) =>
                    setWeeklyHours((prev) => ({
                      ...prev,
                      [day.key]: Math.max(0, Math.min(14, Number(e.target.value) || 0)),
                    }))
                  }
                  className="tabular-nums w-full rounded-xl border border-[#F3EAEF] bg-white py-1.5 text-center text-sm font-bold text-[#3B323A]"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Summary & Generate Action */}
        <div className="mt-6 pt-5 border-t border-[#F3EAEF] space-y-4">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-semibold text-[#3B323A]">Modo do Cronograma:</span>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#3B323A]">
              <input
                type="radio"
                name="scheduleMode"
                checked={scheduleMode === 'replace_pending'}
                onChange={() => setScheduleMode('replace_pending')}
                className="accent-[#EC4899]"
              />
              Reorganizar blocos pendentes para este edital (preserva histórico e concluídos)
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#3B323A]">
              <input
                type="radio"
                name="scheduleMode"
                checked={scheduleMode === 'append'}
                onChange={() => setScheduleMode('append')}
                className="accent-[#EC4899]"
              />
              Apenas adicionar novos tópicos ao calendário atual
            </label>
          </div>

          {/* Live Workload Compatibility Card */}
          <div
            className={`rounded-2xl border p-4 space-y-2 text-xs ${
              workloadFit.mode === 'confortavel'
                ? 'border-[#A7F3D0] bg-[#ECFDF5]/60 text-[#065F46]'
                : workloadFit.mode === 'equilibrado'
                ? 'border-[#E9D5FF] bg-[#F3E8FF]/45 text-[#581C87]'
                : workloadFit.mode === 'compacto'
                ? 'border-[#FED7AA] bg-[#FFEDD5]/50 text-[#9A3412]'
                : 'border-[#FBCFE8] bg-[#FCE7F3]/50 text-[#9D174D]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                Adequação Automática à Carga Horária: {workloadFit.modeLabel}
              </span>
              <span className="tabular-nums font-bold">
                {workloadFit.totalAvailableHours}h em {workloadFit.totalStudyDays} dias ·{' '}
                {workloadFit.totalTopics} tópicos (~{workloadFit.minutesPerTopicAvailable} min/tópico)
              </span>
            </div>
            <p className="text-[11px] opacity-90">{workloadFit.description}</p>
          </div>

          {/* Customizable Spaced Repetition Cycles (Default D+7 and D+30, no D+1) */}
          <div className="rounded-2xl border border-[#F3EAEF] bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-semibold text-[#3B323A] flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[#9333EA]" />
                  Ciclos de Revisão Espaçada no Cronograma
                </span>
                <p className="text-[11px] text-[#7D707B] mt-0.5">
                  Padrão D+7 e D+30 (sem D+1). Adicione, remova ou defina os dias exatos que desejar.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSrsCycles([7, 30])}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold border cursor-pointer transition ${
                    srsCycles.length === 2 && srsCycles[0] === 7 && srsCycles[1] === 30
                      ? 'bg-[#F3E8FF] border-[#D8B4FE] text-[#581C87]'
                      : 'bg-[#FFFDFB] border-[#F3EAEF] text-[#7D707B] hover:text-[#3B323A]'
                  }`}
                >
                  D+7 e D+30 (Padrão)
                </button>
                <button
                  type="button"
                  onClick={() => setSrsCycles([7, 15, 30])}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold border cursor-pointer transition ${
                    srsCycles.length === 3 &&
                    srsCycles[0] === 7 &&
                    srsCycles[1] === 15 &&
                    srsCycles[2] === 30
                      ? 'bg-[#F3E8FF] border-[#D8B4FE] text-[#581C87]'
                      : 'bg-[#FFFDFB] border-[#F3EAEF] text-[#7D707B] hover:text-[#3B323A]'
                  }`}
                >
                  D+7, D+15 e D+30
                </button>
                <button
                  type="button"
                  onClick={() => setSrsCycles([7, 15, 30, 60])}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold border cursor-pointer transition ${
                    srsCycles.length === 4 &&
                    srsCycles[0] === 7 &&
                    srsCycles[1] === 15 &&
                    srsCycles[2] === 30 &&
                    srsCycles[3] === 60
                      ? 'bg-[#F3E8FF] border-[#D8B4FE] text-[#581C87]'
                      : 'bg-[#FFFDFB] border-[#F3EAEF] text-[#7D707B] hover:text-[#3B323A]'
                  }`}
                >
                  D+7, D+15, D+30 e D+60
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {srsCycles.map((day) => (
                <span
                  key={day}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9D5FF] bg-[#F3E8FF]/55 px-3 py-1.5 text-xs font-bold text-[#581C87] tabular-nums"
                >
                  D+{day}
                  {srsCycles.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveCycleDay(day)}
                      aria-label={`Remover revisão D+${day}`}
                      className="text-[#9333EA] hover:text-[#EC4899] cursor-pointer font-bold ml-0.5"
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}

              <div className="inline-flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={customCycleInput}
                  onChange={(e) => setCustomCycleInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomCycleDay();
                    }
                  }}
                  placeholder="Ex: 14"
                  aria-label="Adicionar dia de revisão personalizado"
                  className="tabular-nums w-20 rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-2.5 py-1.5 text-xs font-semibold text-[#3B323A]"
                />
                <button
                  type="button"
                  onClick={handleAddCustomCycleDay}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-1.5 text-xs font-semibold text-[#3B323A] hover:border-[#9333EA] cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> Adicionar dia
                </button>
              </div>
            </div>
          </div>

          {/* Interactive Editable Exam Date & Revision Buffer Box */}
          <div className="rounded-2xl border border-[#F3EAEF] bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#3B323A] flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-[#EC4899]" />
                Personalização da Prova & Revisão Final
              </span>
              <span className="text-[11px] text-[#7D707B]">
                Altere livremente a data da prova e os dias de revisão
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#7D707B] mb-1">
                  Data da Prova
                </label>
                <input
                  type="date"
                  value={customExamDate > startDate ? customExamDate : computedExamDate}
                  onChange={(e) => {
                    setCustomExamDate(e.target.value);
                    setHorizonMode('examDate');
                  }}
                  className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-xs font-semibold text-[#3B323A] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#7D707B] mb-1">
                  Dias de Revisão Final
                </label>
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={activeBufferDays}
                  onChange={(e) => setCustomBufferDays(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-xs font-semibold text-[#3B323A] tabular-nums"
                />
              </div>
            </div>
            <p className="text-[11px] text-[#7D707B] tabular-nums pt-1">
              Prova projetada em <strong className="text-[#3B323A]">{formatDatePTBR(computedExamDate)}</strong> · {spanDays} dias totais ({Math.max(0, spanDays - activeBufferDays)} dias de avanço + {activeBufferDays} dias de Revisão Final)
            </p>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={handleGenerate}
              disabled={!isAdmin || drafts.length === 0}
              title={!isAdmin ? 'Apenas administradores podem integrar editais' : undefined}
              className={`inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition-colors shadow-sm shrink-0 ${
                !isAdmin || drafts.length === 0
                  ? 'bg-[#E5D7E1] text-[#7D707B] cursor-not-allowed'
                  : 'bg-[#EC4899] text-white hover:bg-[#DB2777] cursor-pointer'
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              {!isAdmin ? 'Integração Restrita ao Administrador' : 'Integrar Edital & Atualizar Plano'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
