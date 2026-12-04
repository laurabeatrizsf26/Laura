import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  RotateCw,
  Plus,
  Sparkles,
  Scale,
  CheckCircle2,
  Pencil,
  Trash2,
  X,
  Layers,
  Wand2,
  Loader2,
  Play,
  AlertCircle,
  CheckSquare,
  Square,
  Upload,
} from 'lucide-react';
import {
  Flashcard,
  FlashcardDraftItem,
  FlashcardRating,
  FlashcardType,
  SessionResumeState,
  Subject,
} from '../types';
import { getThemePalette } from '../utils/theme';
import { apiFetch } from '../lib/api';

interface FlashcardsViewProps {
  subjects: Subject[];
  onRenameDeck: (id: string, name: string) => void;
  onDeleteDeck: (id: string) => void;
  flashcards: Flashcard[];
  savedSession?: SessionResumeState['flashcards'];
  onUpdateSession?: (
    patch: Partial<NonNullable<SessionResumeState['flashcards']>>
  ) => void;
  onAddFlashcard: (card: Omit<Flashcard, 'id' | 'nextReviewAt' | 'reviewsCount' | 'createdAt'>) => void;
  onAddFlashcardsBatch: (
    cards: Array<Omit<Flashcard, 'id' | 'nextReviewAt' | 'reviewsCount' | 'createdAt'>>,
    sourceLabel?: string
  ) => Flashcard[];
  onUpdateFlashcard: (id: string, patch: Partial<Flashcard>) => void;
  onDeleteFlashcard: (id: string) => void;
  onRateFlashcard: (id: string, rating: FlashcardRating, elapsedSeconds: number) => void;
  onResetDeckReviewsToday: (subjectId: string | 'all', cardIds?: string[]) => void;
  isAdmin?: boolean;
}

type AIDraftCard = FlashcardDraftItem;

function renderClozeFront(text: string, accentColor: string, surfaceColor: string): React.ReactNode {
  const parts = text.split(/(\{\{.*?\}\})/g);
  return parts.map((part, idx) => {
    if (part.startsWith('{{') && part.endsWith('}}')) {
      return (
        <span
          key={idx}
          className="inline-block rounded-lg px-2.5 py-0.5 mx-0.5 font-sans-ui text-base font-bold align-baseline border"
          style={{
            backgroundColor: surfaceColor,
            color: accentColor,
            borderColor: accentColor,
          }}
        >
          [ &middot;&middot;&middot; ]
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderClozeRevealed(text: string): React.ReactNode {
  const parts = text.split(/(\{\{.*?\}\})/g);
  return parts.map((part, idx) => {
    if (part.startsWith('{{') && part.endsWith('}}')) {
      const inner = part.slice(2, -2);
      return (
        <span
          key={idx}
          className="inline-block rounded-md bg-[#FEF9C3] px-1.5 py-0.5 font-semibold text-[#713F12]"
        >
          {inner}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

interface ParsedAnkiCard {
  type: FlashcardType;
  front: string;
  back: string;
  legalCitation?: string;
}

const ANKI_SEPARATORS: Record<string, string> = {
  tab: '\t',
  comma: ',',
  semicolon: ';',
  pipe: '|',
  space: ' ',
  colon: ':',
};

/** Splits delimited text into rows/fields, honoring "quoted" fields (with "" escapes and line breaks). */
function splitDelimited(text: string, sep: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"' && field === '') {
      inQuotes = true;
    } else if (ch === sep) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** Converts an Anki HTML field into plain text with line breaks. */
function cleanAnkiField(value: string): string {
  return value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(div|p|li)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/gi, '&')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Parses Anki "Notes in Plain Text" exports (.txt) and CSV files.
 * Understands Anki 2.1.55+ header lines (#separator, #html, #guid/#notetype/#deck/#tags column)
 * and converts {{c1::cloze}} notes into the app's {{cloze}} format.
 */
function parseAnkiText(text: string): ParsedAnkiCard[] {
  const normalized = text.replace(/^﻿/, '');
  const lines = normalized.split(/\r?\n/);

  let separator: string | null = null;
  const metaColumns = new Set<number>();
  let bodyStart = 0;
  for (; bodyStart < lines.length; bodyStart++) {
    const line = lines[bodyStart].trim();
    if (!line) continue;
    if (!line.startsWith('#')) break;
    const match = line.match(/^#([a-z ]+):(.*)$/i);
    if (!match) continue;
    const key = match[1].trim().toLowerCase();
    const value = match[2].trim();
    if (key === 'separator') {
      separator = ANKI_SEPARATORS[value.toLowerCase()] ?? (value.length === 1 ? value : null);
    } else if (/^(guid|notetype|deck|tags) column$/.test(key)) {
      const col = Number(value);
      if (Number.isInteger(col) && col > 0) metaColumns.add(col - 1);
    }
  }

  const body = lines.slice(bodyStart).join('\n');
  if (!separator) {
    const firstLine = body.split('\n').find((l) => l.trim() && !l.trim().startsWith('#')) ?? '';
    separator = firstLine.includes('\t') ? '\t' : firstLine.includes(';') ? ';' : ',';
  }

  const results: ParsedAnkiCard[] = [];
  for (const rawRow of splitDelimited(body, separator)) {
    const fields = rawRow.filter((_, idx) => !metaColumns.has(idx));
    if (!fields.length || !fields.some((f) => f.trim())) continue;
    if ((fields[0] || '').trim().startsWith('#')) continue;

    let front = cleanAnkiField(fields[0] || '');
    let back = cleanAnkiField(fields[1] || '');
    const citation = cleanAnkiField(fields[2] || '');
    let type: FlashcardType = 'basic';

    if (/\{\{c\d+::/.test(front)) {
      type = 'cloze';
      front = front.replace(/\{\{c\d+::([\s\S]*?)(?:::[\s\S]*?)?\}\}/g, '{{$1}}');
      if (!back) back = 'Texto completo revelado acima.';
    }

    if (front && back) {
      results.push({ type, front, back, legalCitation: citation || undefined });
    }
  }
  return results;
}

function csvEscape(value: string): string {
  const safe = value.replace(/\r?\n/g, '<br>');
  return `"${safe.replace(/"/g, '""')}"`;
}

export const FlashcardsView: React.FC<FlashcardsViewProps> = ({
  subjects,
  onRenameDeck,
  onDeleteDeck,
  flashcards,
  savedSession,
  onUpdateSession,
  onAddFlashcard,
  onAddFlashcardsBatch,
  onUpdateFlashcard,
  onDeleteFlashcard,
  onRateFlashcard,
  onResetDeckReviewsToday,
  isAdmin = true,
}) => {
  const selectedDeckId: string | 'all' =
    savedSession?.selectedDeckId &&
    (savedSession.selectedDeckId === 'all' ||
      subjects.some((s) => s.id === savedSession.selectedDeckId))
      ? savedSession.selectedDeckId
      : 'all';
  const creatorMode: 'manual' | 'ai' | 'anki' = savedSession?.creatorMode ?? 'ai';
  const formSubjectId: string =
    savedSession?.formSubjectId && subjects.some((s) => s.id === savedSession.formSubjectId)
      ? savedSession.formSubjectId
      : subjects[0]?.id ?? 'sub_const';

  const setSelectedDeckId = (val: string | 'all') => onUpdateSession?.({ selectedDeckId: val });
  const setCreatorMode = (val: 'manual' | 'ai' | 'anki') => onUpdateSession?.({ creatorMode: val });
  const setFormSubjectId = (val: string) =>
    onUpdateSession?.({ formSubjectId: val, formTopicId: undefined });
  const formTopics = subjects.find((subject) => subject.id === formSubjectId)?.topics ?? [];
  const formTopic = formTopics.find((topic) => topic.id === savedSession?.formTopicId);
  const [topicSearch, setTopicSearch] = useState('');
  const [deckTopicSearch, setDeckTopicSearch] = useState('');
  const [deckSubjects, setDeckSubjects] = useState<string[]>([]);
  const [deckTopics, setDeckTopics] = useState<string[]>([]);
  const [shuffleDeck, setShuffleDeck] = useState(false);
  const [showDeckFilters, setShowDeckFilters] = useState(false);
  const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
  const toggleSelection = (values: string[], id: string) =>
    values.includes(id) ? values.filter((value) => value !== id) : [...values, id];

  // Anki import state
  const [ankiText, setAnkiText] = useState('');
  const [ankiTopicId, setAnkiTopicId] = useState('');
  const ankiTopic = formTopics.find((topic) => topic.id === ankiTopicId);
  const [ankiImportMsg, setAnkiImportMsg] = useState<
    { count: number; error?: string; notice?: string } | null
  >(null);
  const studioRef = useRef<HTMLDivElement>(null);
  const headerAnkiInputRef = useRef<HTMLInputElement>(null);

  const loadAnkiFile = (file: File, fromHeader = false) => {
    const reader = new FileReader();
    reader.onload = (evt) => {
      const content = evt.target?.result;
      if (typeof content !== 'string') return;
      setAnkiText(content);
      setCreatorMode('anki');
      const found = parseAnkiText(content).length;
      setAnkiImportMsg(
        found > 0
          ? {
              count: found,
              notice: `"${file.name}" carregado: ${found} cartão(ões) encontrados. Confira a disciplina, selecione um subtópico se quiser e clique em Processar e Importar.`,
            }
          : {
              count: 0,
              error: `Nenhum cartão válido encontrado em "${file.name}". No Anki, exporte como "Notas em Texto Simples (.txt)".`,
            }
      );
      if (fromHeader) {
        window.setTimeout(
          () => studioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
          50
        );
      }
    };
    reader.readAsText(file);
  };

  const handleImportAnki = () => {
    if (!ankiText.trim()) {
      setAnkiImportMsg({ count: 0, error: 'Cole ou carregue o conteúdo do Anki primeiro.' });
      return;
    }
    const parsed = parseAnkiText(ankiText);
    if (parsed.length === 0) {
      setAnkiImportMsg({
        count: 0,
        error: 'Nenhum cartão válido encontrado. Verifique o formato (Frente [Tab] Verso).',
      });
      return;
    }
    onAddFlashcardsBatch(
      parsed.map((item) => ({
        subjectId: formSubjectId,
        topicId: ankiTopic?.id,
        type: item.type,
        front: item.front,
        back: item.back,
        legalCitation: item.legalCitation || 'Importação Direta Anki',
      })),
      'Importação Anki'
    );
    setAnkiImportMsg({ count: parsed.length });
    setAnkiText('');
    window.setTimeout(() => setAnkiImportMsg(null), 5000);
  };

  // Creator form state (manual)
  const [formType, setFormType] = useState<FlashcardType>('basic');
  const [formFront, setFormFront] = useState('');
  const [formBack, setFormBack] = useState('');
  const [formCitation, setFormCitation] = useState('');
  const frontInputRef = useRef<HTMLTextAreaElement>(null);

  // AI Generator state (synced across accesses & devices)
  const aiContent = savedSession?.aiContent ?? '';
  const aiFormat: 'mixed' | 'basic' | 'cloze' = savedSession?.aiFormat ?? 'mixed';
  const aiCount = savedSession?.aiCount ?? 8;
  const aiDrafts: AIDraftCard[] = savedSession?.aiDrafts ?? [];

  const setAiContent = (val: string) => onUpdateSession?.({ aiContent: val });
  const setAiFormat = (val: 'mixed' | 'basic' | 'cloze') => onUpdateSession?.({ aiFormat: val });
  const setAiCount = (val: number) => onUpdateSession?.({ aiCount: val });
  const setAiDrafts = (
    updater: AIDraftCard[] | ((prev: AIDraftCard[]) => AIDraftCard[])
  ) => {
    const next = typeof updater === 'function' ? updater(aiDrafts) : updater;
    onUpdateSession?.({ aiDrafts: next });
  };

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Active study battery state (loaded right after generating/selecting flashcards)
  const activeBatteryIds: string[] | null = savedSession?.activeBatteryIds ?? null;
  const activeBatteryLabel: string | null = savedSession?.activeBatteryLabel ?? null;
  const batteryReviewedIds = savedSession?.batteryReviewedIds;
  const reviewStageRef = useRef<HTMLDivElement>(null);

  // Review stage state
  const [isFlipped, setIsFlipped] = useState(false);
  const [showDeckManager, setShowDeckManager] = useState(false);
  const [editingCard, setEditingCard] = useState<Flashcard | null>(null);

  // Filter due cards (due now or within the < 1 min "Errei" learning window)
  const nowMs = Date.now();
  const isDueToday = (card: Flashcard) => new Date(card.nextReviewAt).getTime() <= nowMs + 60000;

  const filteredCards = useMemo(() => {
    if (selectedDeckId === 'all') return flashcards;
    return flashcards.filter((c) => c.subjectId === selectedDeckId);
  }, [flashcards, selectedDeckId]);

  const activeBatteryCards = useMemo(() => {
    if (!activeBatteryIds) return [];
    const byId = new Map(flashcards.map((card) => [card.id, card]));
    return activeBatteryIds.flatMap((id) => {
      const card = byId.get(id);
      return card ? [card] : [];
    });
  }, [flashcards, activeBatteryIds]);

  const dueQueue = useMemo(() => {
    if (activeBatteryIds !== null) {
      if (batteryReviewedIds) {
        const reviewed = new Set(batteryReviewedIds);
        return activeBatteryCards.filter((card) => !reviewed.has(card.id));
      }
      return activeBatteryCards
        .filter(isDueToday)
        .sort((a, b) => a.nextReviewAt.localeCompare(b.nextReviewAt));
    }
    return filteredCards
      .filter(isDueToday)
      .sort((a, b) => a.nextReviewAt.localeCompare(b.nextReviewAt));
  }, [activeBatteryIds, activeBatteryCards, batteryReviewedIds, filteredCards]);

  const currentCard: Flashcard | undefined = dueQueue[0];

  const reviewClock = useRef({ startedAt: null as number | null, elapsedMs: 0, submitted: false });
  const [reviewSeconds, setReviewSeconds] = useState(0);

  useEffect(() => {
    setIsFlipped(false);
    setReviewSeconds(0);
    const clock = { startedAt: null as number | null, elapsedMs: 0, submitted: false };
    reviewClock.current = clock;
    const stage = reviewStageRef.current;
    if (!currentCard?.id || !isAdmin || !stage) return;

    let isOnScreen = false;
    const syncClock = () => {
      const now = performance.now();
      if (isOnScreen && !document.hidden && !clock.submitted) {
        clock.startedAt ??= now;
      } else if (clock.startedAt !== null) {
        clock.elapsedMs += now - clock.startedAt;
        clock.startedAt = null;
      }
      const runningMs = clock.startedAt === null ? 0 : now - clock.startedAt;
      setReviewSeconds(Math.floor((clock.elapsedMs + runningMs) / 1000));
    };
    const observer = new IntersectionObserver(([entry]) => {
      isOnScreen = entry.isIntersecting;
      syncClock();
    });
    observer.observe(stage);
    document.addEventListener('visibilitychange', syncClock);
    const interval = window.setInterval(syncClock, 1000);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', syncClock);
      window.clearInterval(interval);
    };
  }, [currentCard?.id, currentCard?.reviewsCount, isAdmin]);

  // Spacebar shortcut to flip card (ignoring inputs/textareas)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const target = e.target as HTMLElement | null;
      const tagName = target?.tagName?.toLowerCase();
      if (
        tagName === 'input' ||
        tagName === 'textarea' ||
        tagName === 'select' ||
        target?.isContentEditable
      ) {
        return;
      }
      if (!currentCard) return;
      e.preventDefault();
      setIsFlipped((prev) => !prev);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentCard]);

  const handleWrapClozeSelection = () => {
    const el = frontInputRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (start === end) {
      const insertion = '{{trecho omitido}}';
      const nextVal = formFront.slice(0, start) + insertion + formFront.slice(end);
      setFormFront(nextVal);
      return;
    }
    const selected = formFront.slice(start, end);
    const nextVal = formFront.slice(0, start) + `{{${selected}}}` + formFront.slice(end);
    setFormFront(nextVal);
  };

  const handleSaveNewCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formFront.trim()) return;
    if (formType === 'basic' && !formBack.trim()) return;

    onAddFlashcard({
      subjectId: formSubjectId,
      topicId: formTopic?.id,
      type: formType,
      front: formFront.trim(),
      back:
        formBack.trim() ||
        (formType === 'cloze'
          ? 'Texto legal completo revelado acima.'
          : ''),
      legalCitation: formCitation.trim(),
    });

    setFormFront('');
    setFormBack('');
    setFormCitation('');
  };

  const handleRate = (rating: FlashcardRating) => {
    const clock = reviewClock.current;
    if (!currentCard || clock.submitted) return;
    const runningMs = clock.startedAt === null ? 0 : performance.now() - clock.startedAt;
    clock.elapsedMs += runningMs;
    clock.startedAt = null;
    clock.submitted = true;
    setIsFlipped(false);
    onRateFlashcard(currentCard.id, rating, clock.elapsedMs / 1000);
    if (batteryReviewedIds) {
      onUpdateSession?.({ batteryReviewedIds: [...batteryReviewedIds, currentCard.id] });
    }
  };

  const handleGenerateAIFlashcards = async () => {
    const trimmed = aiContent.trim();
    if (!formTopic && trimmed.length < 20) {
      setAiError('Cole um trecho do seu material de estudos com pelo menos 20 caracteres.');
      return;
    }

    const targetSub = subjects.find((s) => s.id === formSubjectId) ?? subjects[0];
    setAiLoading(true);
    setAiError(null);

    try {
      const res = await apiFetch('/api/flashcards/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: trimmed,
          topicTitle: formTopic?.title,
          subjectName: targetSub?.name ?? 'Estudos Jurídicos / Concursos',
          cardFormat: aiFormat,
          count: aiCount,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        cards?: Array<{
          type: 'basic' | 'cloze';
          front: string;
          back: string;
          legalCitation?: string;
        }>;
      };

      if (!res.ok || !data.ok || !Array.isArray(data.cards)) {
        setAiError(
          data.error || 'Não foi possível gerar os flashcards no momento. Tente novamente.'
        );
        return;
      }

      const nowStamp = Date.now();
      setAiDrafts(
        data.cards.map((c, idx) => ({
          draftId: `draft_${nowStamp}_${idx}`,
          subjectId: targetSub?.id,
          topicId: formTopic?.id,
          selected: true,
          type: c.type === 'cloze' ? 'cloze' : 'basic',
          front: c.front,
          back: c.back,
          legalCitation: c.legalCitation ?? '',
        }))
      );
    } catch {
      setAiError('Erro de conexão ao gerar flashcards com IA. Verifique se o servidor está ativo.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleLoadAIBattery = () => {
    const selectedDrafts = aiDrafts.filter(
      (d) =>
        d.selected &&
        d.front.trim().length > 0 &&
        (d.type === 'cloze' || d.back.trim().length > 0)
    );
    if (selectedDrafts.length === 0) return;

    const draftSubjectId = selectedDrafts[0].subjectId ?? formSubjectId;
    const targetSub = subjects.find((s) => s.id === draftSubjectId) ?? subjects[0];
    const targetSubId = targetSub?.id ?? formSubjectId;

    const created = onAddFlashcardsBatch(
      selectedDrafts.map((d) => ({
        subjectId: d.subjectId ?? targetSubId,
        topicId: d.subjectId ? d.topicId : formTopic?.id,
        type: d.type,
        front: d.front.trim(),
        back:
          d.back.trim() ||
          (d.type === 'cloze' ? 'Texto completo revelado acima.' : ''),
        legalCitation: d.legalCitation.trim(),
      })),
      targetSub?.name
    );

    if (created.length > 0) {
      onUpdateSession?.({
        selectedDeckId: created[0].subjectId,
        batteryReviewedIds: undefined,
        activeBatteryIds: created.map((c) => c.id),
        activeBatteryLabel: [
          'Bateria IA',
          subjects.find((subject) => subject.id === created[0].subjectId)?.name,
          subjects.find((subject) => subject.id === created[0].subjectId)?.topics
            .find((topic) => topic.id === created[0].topicId)?.title,
        ].filter(Boolean).join(' · '),
        aiDrafts: [],
        aiContent: '',
      });
      setIsFlipped(false);
      setAiError(null);
      window.setTimeout(() => {
        reviewStageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const handleExportAnkiCSV = () => {
    const rows = filteredCards.map((card) => {
      const sub = subjects.find((s) => s.id === card.subjectId);
      const deckTag = (sub?.name ?? 'Direito').replace(/\s+/g, '_');
      const frontText =
        card.type === 'cloze'
          ? card.front.replace(/\{\{(.*?)\}\}/g, '{{c1::$1}}')
          : card.front;
      const backText = card.legalCitation
        ? `${card.back} — [${card.legalCitation}]`
        : card.back;
      return [csvEscape(frontText), csvEscape(backText), csvEscape(deckTag)].join(',');
    });

    const csvContent = '\uFEFF' + rows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `laurea-flashcards-anki.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeCardSubject = currentCard
    ? subjects.find((s) => s.id === currentCard.subjectId) ?? subjects[0]
    : undefined;
  const activeCardPalette = activeCardSubject
    ? getThemePalette(activeCardSubject.color)
    : getThemePalette('pink');

  const totalDueCount = flashcards.filter(isDueToday).length;
  const selectedDeck = subjects.find((subject) => subject.id === selectedDeckId);
  const deckDialog = useRef<HTMLDialogElement>(null);
  const [deckAction, setDeckAction] = useState<'rename' | 'delete' | null>(null);
  const [deckName, setDeckName] = useState('');
  const openDeckDialog = (action: 'rename' | 'delete') => {
    if (!selectedDeck) return;
    setDeckName(selectedDeck.name);
    setDeckAction(action);
    deckDialog.current?.showModal();
  };
  const renderDestination = (label: string) => (
    <label className="block text-xs font-semibold text-[#7D707B]">
      {label}
      <select
        className="mt-2 block w-full max-w-md rounded-xl border border-[#F3EAEF] bg-white px-3 py-2"
        value={formSubjectId}
        onChange={(event) => { setFormSubjectId(event.target.value); setTopicSearch(''); setAnkiTopicId(''); }}
      >
        {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
      </select>
    </label>
  );

  const renderTopic = (
    selectedTopicId = formTopic?.id,
    onSelectTopic = (id: string) => onUpdateSession?.({ formTopicId: id || undefined }),
  ) => (
    <div className="space-y-2">
      <label className="block text-xs font-semibold text-[#7D707B]">
        Buscar subtópico
        <input type="search" value={topicSearch} onChange={(event) => setTopicSearch(event.target.value)}
          className="mt-1 block w-full rounded-xl border border-[#F3EAEF] bg-white px-3 py-2" />
      </label>
      <label className="block text-xs font-semibold text-[#7D707B]">
        Subtópico
        <select value={selectedTopicId ?? ''} onChange={(event) => onSelectTopic(event.target.value)}
          className="mt-1 block w-full rounded-xl border border-[#F3EAEF] bg-white px-3 py-2">
          <option value="">Qualquer subtópico</option>
          {formTopics.filter((topic) => topic.id === selectedTopicId || normalize(topic.title).includes(normalize(topicSearch)))
            .map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}
        </select>
      </label>
    </div>
  );

  const matchingDeckCards = flashcards.filter((card) =>
    (!deckSubjects.length || deckSubjects.includes(card.subjectId)) &&
    (!deckTopics.length || deckTopics.includes(JSON.stringify([card.subjectId, card.topicId])))
  );
  const loadFilteredDeck = () => {
    const ids = matchingDeckCards.map((card) => card.id);
    if (shuffleDeck) {
      for (let index = ids.length - 1; index > 0; index--) {
        const next = Math.floor(Math.random() * (index + 1));
        [ids[index], ids[next]] = [ids[next], ids[index]];
      }
    }
    onUpdateSession?.({
      selectedDeckId: deckSubjects.length === 1 ? deckSubjects[0] : 'all',
      activeBatteryIds: ids,
      activeBatteryLabel: shuffleDeck ? 'Baralho aleatório' : 'Baralho filtrado',
      batteryReviewedIds: [],
    });
    setShowDeckFilters(false);
    reviewStageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-8">
      {/* 1. Topo da Aba */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#9333EA] flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" />
            Estúdio de Memorização Ativa · Estilo Anki
          </p>
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#3B323A] mt-1">
            Baralhos & Revisão Ativa
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowDeckManager((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#F3EAEF] bg-white px-4 py-2.5 text-xs font-semibold text-[#3B323A] hover:bg-[#F9F4F7] transition-colors cursor-pointer"
          >
            <Layers className="h-3.5 w-3.5 text-[#7D707B]" />
            Gerenciar Cartões ({filteredCards.length})
          </button>

          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => headerAnkiInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#BAE6FD] bg-[#E0F2FE] px-4 py-2.5 text-xs font-semibold text-[#0369A1] hover:bg-[#BAE6FD]/60 transition-colors cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                Importar do Anki (.csv / .txt)
              </button>
              <input
                ref={headerAnkiInputRef}
                type="file"
                accept=".csv,.txt,text/csv,text/plain"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) loadAnkiFile(file, true);
                  e.target.value = '';
                }}
              />
            </>
          )}

          <button
            type="button"
            onClick={handleExportAnkiCSV}
            disabled={filteredCards.length === 0}
            className="inline-flex items-center gap-2 rounded-full bg-[#3B323A] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#524650] disabled:opacity-40 transition-colors shadow-sm cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#FCE7F3]" />
            Exportar para Anki (.csv)
          </button>
        </div>
      </section>

      {/* 2. Baralhos por Matéria */}
      <section aria-label="Baralhos por matéria" className="laurea-card flex flex-wrap items-end gap-3 p-4">
        <label className="min-w-0 flex-1 text-xs font-semibold text-[#7D707B]">
          Disciplina
          <select
            className="mt-1 block w-full rounded-xl border border-[#F3EAEF] bg-white px-3 py-2"
            value={selectedDeckId}
            onChange={(event) => {
              const id = event.target.value;
              onUpdateSession?.({
                selectedDeckId: id,
                ...(id === 'all' ? {} : { formSubjectId: id }),
                activeBatteryIds: null,
                activeBatteryLabel: null,
              });
            }}
          >
            <option value="all">Todos os baralhos ({totalDueCount} para revisar)</option>
            {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
          </select>
        </label>
        {selectedDeck && isAdmin && (
          <div className="flex gap-2">
            <button type="button" onClick={() => openDeckDialog('rename')} className="rounded-xl border px-3 py-2 text-xs">Editar</button>
            <button type="button" onClick={() => openDeckDialog('delete')} className="rounded-xl border px-3 py-2 text-xs text-rose-700">Excluir</button>
          </div>
        )}
        <button type="button" onClick={() => setShowDeckFilters(!showDeckFilters)} aria-expanded={showDeckFilters}
          className="rounded-xl border border-[#F3EAEF] bg-white px-3 py-2 text-xs font-semibold">
          Carregar baralho
        </button>
        {showDeckFilters && (
          <div className="w-full space-y-3 rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] p-4 text-sm">
            <fieldset>
              <legend className="font-semibold">Disciplinas</legend>
              <div className="mt-2 flex max-h-32 flex-wrap gap-x-4 gap-y-2 overflow-auto">
                {subjects.map((subject) => (
                  <label key={subject.id} className="flex items-center gap-2">
                    <input type="checkbox" checked={deckSubjects.includes(subject.id)} onChange={() => {
                      const next = toggleSelection(deckSubjects, subject.id);
                      setDeckSubjects(next);
                      if (next.length) setDeckTopics(deckTopics.filter((key) => next.includes(JSON.parse(key)[0])));
                    }} />
                    {subject.name}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="font-semibold">Subtópicos</legend>
              <input aria-label="Buscar subtópicos para o baralho" type="search" value={deckTopicSearch}
                onChange={(event) => setDeckTopicSearch(event.target.value)} placeholder="Buscar subtópicos"
                className="my-2 w-full rounded-xl border border-[#F3EAEF] bg-white px-3 py-2" />
              <div className="max-h-40 space-y-2 overflow-auto">
                {subjects.filter((subject) => !deckSubjects.length || deckSubjects.includes(subject.id)).flatMap((subject) =>
                  subject.topics.filter((topic) => normalize(topic.title).includes(normalize(deckTopicSearch))).map((topic) => {
                    const key = JSON.stringify([subject.id, topic.id]);
                    return (
                      <label key={key} className="flex items-start gap-2">
                        <input type="checkbox" className="mt-1" checked={deckTopics.includes(key)}
                          onChange={() => setDeckTopics(toggleSelection(deckTopics, key))} />
                        <span>{subject.name} · {topic.title}</span>
                      </label>
                    );
                  })
                )}
              </div>
            </fieldset>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={shuffleDeck} onChange={(event) => setShuffleDeck(event.target.checked)} />
              Misto / ordem aleatória
            </label>
            <p className="text-xs text-[#7D707B]">Sem seleção, entram todos os cartões. Cartões sem subtópico entram no filtro por disciplina.</p>
            <button type="button" disabled={!matchingDeckCards.length} onClick={loadFilteredDeck}
              className="rounded-full bg-[#9333EA] px-4 py-2 text-xs font-semibold text-white disabled:opacity-45">
              Carregar {matchingDeckCards.length} cartão(ões)
            </button>
          </div>
        )}
        <dialog ref={deckDialog} aria-labelledby="deck-dialog-title" onClose={() => setDeckAction(null)} className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-[#F3EAEF] bg-white p-5 text-[#3B323A] backdrop:bg-black/40">
          <form onSubmit={(event) => {
            event.preventDefault();
            if (!selectedDeck || !deckAction) return;
            if (deckAction === 'rename') {
              const name = deckName.trim();
              if (!name) return;
              onRenameDeck(selectedDeck.id, name);
            } else {
              onDeleteDeck(selectedDeck.id);
            }
            deckDialog.current?.close();
          }} className="space-y-4">
            <h2 id="deck-dialog-title" className="font-editorial text-xl">
              {deckAction === 'rename' ? 'Renomear disciplina' : 'Excluir disciplina dos Flashcards'}
            </h2>
            {deckAction === 'rename' ? (
              <label className="block text-sm">
                Nome da disciplina
                <input required value={deckName} onChange={(event) => setDeckName(event.target.value)} className="mt-1 block w-full rounded-xl border px-3 py-2" />
              </label>
            ) : (
              <p className="text-sm">O baralho de {selectedDeck?.name} e seus cartões serão excluídos. O edital e o histórico de estudos serão preservados.</p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" autoFocus onClick={() => deckDialog.current?.close()} className="rounded-xl border px-3 py-2 text-xs">Cancelar</button>
              <button type="submit" className="rounded-xl bg-[#3B323A] px-3 py-2 text-xs text-white">
                {deckAction === 'rename' ? 'Salvar' : 'Confirmar exclusão'}
              </button>
            </div>
          </form>
        </dialog>
      </section>

      {/* 3. Área Dividida em Duas Colunas */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Criador de Cartões (IA + Anki + Manual) */}
        <div ref={studioRef} className="lg:col-span-5 laurea-card p-6 scroll-mt-24">
          {isAdmin && !subjects.length ? (
            <p className="text-sm text-[#7D707B]">Nenhuma disciplina disponível para criar cartões.</p>
          ) : isAdmin ? (
            <>
              <div className="pb-4 border-b border-[#F3EAEF] space-y-3">
                <div>
                  <h2 className="font-editorial text-2xl font-semibold text-[#3B323A]">
                    Estúdio de Criação
                  </h2>
                  <p className="text-xs text-[#7D707B] mt-0.5">
                    Gere por IA a partir do seu material, importe do Anki ou crie manualmente.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-[#FFFDFB] border border-[#F3EAEF]">
                  <button
                    type="button"
                    onClick={() => setCreatorMode('ai')}
                    className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      creatorMode === 'ai'
                        ? 'bg-[#F3E8FF] text-[#581C87]'
                        : 'text-[#7D707B] hover:text-[#3B323A]'
                    }`}
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    Gerar com IA
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreatorMode('anki')}
                    className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      creatorMode === 'anki'
                        ? 'bg-[#E0F2FE] text-[#0369A1]'
                        : 'text-[#7D707B] hover:text-[#3B323A]'
                    }`}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Importar Anki
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreatorMode('manual')}
                    className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      creatorMode === 'manual'
                        ? 'bg-[#FCE7F3] text-[#9D174D]'
                        : 'text-[#7D707B] hover:text-[#3B323A]'
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Criar Manual
                  </button>
                </div>
              </div>

              {creatorMode === 'ai' ? (
                <div className="mt-5 space-y-4">
                  {/* Disciplina de destino */}
                  <div>
                    {renderDestination("Matéria de Destino da Bateria")}
                    {renderTopic()}
                  </div>

                  {/* Formato e Quantidade */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="ai-fc-format"
                        className="block text-xs font-semibold text-[#7D707B] mb-1.5"
                      >
                        Formato dos Cartões
                      </label>
                      <select
                        id="ai-fc-format"
                        value={aiFormat}
                        onChange={(e) =>
                          setAiFormat(e.target.value as 'mixed' | 'basic' | 'cloze')
                        }
                        className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-xs font-semibold text-[#3B323A]"
                      >
                        <option value="mixed">Misto (Frente/Verso + Omissão)</option>
                        <option value="basic">Somente Frente e Verso</option>
                        <option value="cloze">Somente Omissão {'{{...}}'}</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="ai-fc-count"
                        className="block text-xs font-semibold text-[#7D707B] mb-1.5"
                      >
                        Quantidade na Bateria
                      </label>
                      <select
                        id="ai-fc-count"
                        value={aiCount}
                        onChange={(e) => setAiCount(Number(e.target.value))}
                        className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-xs font-semibold text-[#3B323A] tabular-nums"
                      >
                        <option value={5}>5 flashcards</option>
                        <option value={8}>8 flashcards</option>
                        <option value={12}>12 flashcards</option>
                        <option value={15}>15 flashcards</option>
                      </select>
                    </div>
                  </div>

                  {/* Material de estudo colado */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="ai-fc-source"
                        className="text-xs font-semibold text-[#7D707B]"
                      >
                        {formTopic ? 'Material de estudos (opcional)' : 'Cole seu material de estudos'}
                      </label>
                      <span className="tabular-nums text-[11px] text-[#7D707B]">
                        {aiContent.trim().length} caracteres
                      </span>
                    </div>
                    <textarea
                      id="ai-fc-source"
                      rows={6}
                      value={aiContent}
                      onChange={(e) => setAiContent(e.target.value)}
                      placeholder="Cole aqui resumos, trechos de PDF, artigos de lei seca, informativos ou anotações da aula..."
                      className="w-full rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-3.5 text-sm text-[#3B323A] placeholder:text-[#7D707B]/60 focus:outline-none focus:ring-2 focus:ring-[#9333EA]/40"
                    />
                  </div>

                  {aiError && (
                    <div className="rounded-xl border border-[#FBCFE8] bg-[#FCE7F3]/50 px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#9D174D]">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{aiError}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleGenerateAIFlashcards}
                    disabled={aiLoading || (!formTopic && aiContent.trim().length < 20)}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#9333EA] py-3 text-sm font-semibold text-white hover:bg-[#7E22CE] disabled:opacity-45 transition-colors shadow-sm cursor-pointer"
                  >
                    {aiLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Gerando flashcards com IA...
                      </>
                    ) : (
                      <>
                        <Wand2 className="h-4 w-4" />
                        Gerar Flashcards com IA
                      </>
                    )}
                  </button>

                  {/* Preview e Edição da Bateria Gerada */}
                  {aiDrafts.length > 0 && (
                    <div className="pt-4 border-t border-[#F3EAEF] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-xs font-bold text-[#3B323A]">
                            Prévia Gerada ({aiDrafts.filter((d) => d.selected).length}/
                            {aiDrafts.length} selecionado(s))
                          </h3>
                          <p className="text-[11px] text-[#7D707B]">
                            Revise ou edite antes de carregar para uso.
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const allSelected = aiDrafts.every((d) => d.selected);
                              setAiDrafts((prev) =>
                                prev.map((d) => ({ ...d, selected: !allSelected }))
                              );
                            }}
                            className="text-[11px] font-semibold text-[#9333EA] hover:underline cursor-pointer"
                          >
                            {aiDrafts.every((d) => d.selected) ? 'Desmarcar' : 'Marcar todos'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setAiDrafts([])}
                            className="text-[11px] font-semibold text-[#7D707B] hover:text-[#9D174D] cursor-pointer"
                          >
                            Limpar
                          </button>
                        </div>
                      </div>

                      <div className="max-h-[340px] overflow-y-auto space-y-2.5 pr-1">
                        {aiDrafts.map((draft, idx) => (
                          <div
                            key={draft.draftId}
                            className={`rounded-2xl border p-3 space-y-2 transition-colors ${
                              draft.selected
                                ? 'border-[#E9D5FF] bg-[#FFFDFB]'
                                : 'border-[#F3EAEF] bg-[#F9F4F7]/50 opacity-65'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setAiDrafts((prev) =>
                                    prev.map((d) =>
                                      d.draftId === draft.draftId
                                        ? { ...d, selected: !d.selected }
                                        : d
                                    )
                                  )
                                }
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3B323A] cursor-pointer"
                              >
                                {draft.selected ? (
                                  <CheckSquare className="h-4 w-4 text-[#9333EA]" />
                                ) : (
                                  <Square className="h-4 w-4 text-[#7D707B]" />
                                )}
                                Cartão #{idx + 1}
                              </button>

                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    draft.type === 'cloze'
                                      ? 'bg-[#F3E8FF] text-[#581C87]'
                                      : 'bg-[#FCE7F3] text-[#9D174D]'
                                  }`}
                                >
                                  {draft.type === 'cloze' ? 'Omissão' : 'Frente/Verso'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAiDrafts((prev) =>
                                      prev.filter((d) => d.draftId !== draft.draftId)
                                    )
                                  }
                                  aria-label="Remover rascunho"
                                  className="p-1 text-[#7D707B] hover:text-[#9D174D] cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            <textarea
                              rows={2}
                              value={draft.front}
                              onChange={(e) =>
                                setAiDrafts((prev) =>
                                  prev.map((d) =>
                                    d.draftId === draft.draftId
                                      ? { ...d, front: e.target.value }
                                      : d
                                  )
                                )
                              }
                              aria-label={`Frente do cartão ${idx + 1}`}
                              className="w-full rounded-xl border border-[#F3EAEF] bg-white px-2.5 py-1.5 text-xs font-medium text-[#3B323A]"
                            />

                            <textarea
                              rows={2}
                              value={draft.back}
                              onChange={(e) =>
                                setAiDrafts((prev) =>
                                  prev.map((d) =>
                                    d.draftId === draft.draftId
                                      ? { ...d, back: e.target.value }
                                      : d
                                  )
                                )
                              }
                              aria-label={`Verso do cartão ${idx + 1}`}
                              className="w-full rounded-xl border border-[#F3EAEF] bg-white px-2.5 py-1.5 text-xs text-[#7D707B]"
                            />

                            <input
                              type="text"
                              value={draft.legalCitation}
                              onChange={(e) =>
                                setAiDrafts((prev) =>
                                  prev.map((d) =>
                                    d.draftId === draft.draftId
                                      ? { ...d, legalCitation: e.target.value }
                                      : d
                                  )
                                )
                              }
                              placeholder="Artigo de lei / Súmula (opcional)"
                              className="w-full rounded-lg border border-[#FEF08A] bg-[#FEF9C3]/45 px-2.5 py-1 text-[11px] font-medium text-[#713F12]"
                            />
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={handleLoadAIBattery}
                        disabled={aiDrafts.filter((d) => d.selected).length === 0}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#3B323A] py-3 text-sm font-semibold text-white hover:bg-[#524650] disabled:opacity-40 transition-colors shadow-sm cursor-pointer"
                      >
                        <Play className="h-4 w-4 text-[#FCE7F3]" />
                        Carregar Bateria para Uso ({aiDrafts.filter((d) => d.selected).length}{' '}
                        cartões)
                      </button>
                    </div>
                  )}
                </div>
              ) : creatorMode === 'anki' ? (
                <div className="mt-5 space-y-4">
                  <div>
                    {renderDestination("Disciplina de destino")}
                    {renderTopic(ankiTopic?.id ?? '', setAnkiTopicId)}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5 gap-2">
                      <label htmlFor="anki-textarea" className="text-xs font-semibold text-[#7D707B]">
                        Cole seu conteúdo exportado do Anki (CSV / TXT)
                      </label>
                      <label className="text-[11px] font-semibold text-[#0369A1] hover:underline cursor-pointer shrink-0">
                        Carregar arquivo
                        <input
                          type="file"
                          accept=".csv,.txt,text/csv,text/plain"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) loadAnkiFile(file);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                    <textarea
                      id="anki-textarea"
                      rows={8}
                      value={ankiText}
                      onChange={(e) => setAnkiText(e.target.value)}
                      placeholder="Frente [Tab] Verso [Tab] Fundamentação (opcional)&#10;Ex: O que é ato administrativo? [Tab] Declaração unilateral..."
                      className="w-full rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-3.5 font-mono text-xs text-[#3B323A] placeholder:text-[#7D707B]/55 focus:outline-none focus:ring-2 focus:ring-[#0369A1]/40"
                    />
                    <p className="text-[11px] text-[#7D707B] mt-1.5">
                      No Anki: Arquivo → Exportar → "Notas em Texto Simples (.txt)". Cada nota vira um cartão; cartões de omissão ({'{{c1::...}}'}) são reconhecidos.
                    </p>
                  </div>

                  {ankiImportMsg && (
                    <div
                      className={`rounded-xl p-3 text-xs flex items-start gap-2 ${
                        ankiImportMsg.error
                          ? 'bg-[#FCE7F3] border border-[#FBCFE8] text-[#9D174D]'
                          : 'bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D]'
                      }`}
                    >
                      {ankiImportMsg.error ? (
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                      )}
                      <span>
                        {ankiImportMsg.error ??
                          ankiImportMsg.notice ??
                          `${ankiImportMsg.count} cartão(ões) do Anki importados com sucesso!`}
                      </span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleImportAnki}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0369A1] px-4 py-3 text-xs font-semibold text-white hover:bg-[#0284C7] transition-colors cursor-pointer shadow-sm"
                  >
                    <Upload className="h-4 w-4" />
                    Processar e Importar {parseAnkiText(ankiText).length} Cartões do Anki
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSaveNewCard} className="mt-5 space-y-4">
            {/* Subject Color Buttons */}
            <div>
              {renderDestination("Matéria do Direito")}
              {renderTopic()}
            </div>

            {/* Card Type Switcher */}
            <div>
              <span className="block text-xs font-semibold text-[#7D707B] mb-2">
                Formato do Cartão
              </span>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#FFFDFB] border border-[#F3EAEF]">
                <button
                  type="button"
                  onClick={() => setFormType('basic')}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    formType === 'basic'
                      ? 'bg-[#FCE7F3] text-[#9D174D]'
                      : 'text-[#7D707B] hover:text-[#3B323A]'
                  }`}
                >
                  Frente e Verso
                </button>
                <button
                  type="button"
                  onClick={() => setFormType('cloze')}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    formType === 'cloze'
                      ? 'bg-[#F3E8FF] text-[#581C87]'
                      : 'text-[#7D707B] hover:text-[#3B323A]'
                  }`}
                >
                  Omissão de Palavras
                </button>
              </div>
            </div>

            {/* Front / Question / Law Article */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="fc-front"
                  className="text-xs font-semibold text-[#7D707B]"
                >
                  {formType === 'cloze'
                    ? 'Artigo de Lei (use {{palavra}} para omitir)'
                    : 'Pergunta ou Enunciado Jurídico'}
                </label>
                {formType === 'cloze' && (
                  <button
                    type="button"
                    onClick={handleWrapClozeSelection}
                    className="text-[11px] font-semibold text-[#9333EA] hover:underline cursor-pointer"
                  >
                    + Omitir seleção {'{{...}}'}
                  </button>
                )}
              </div>
              <textarea
                ref={frontInputRef}
                id="fc-front"
                rows={3}
                value={formFront}
                onChange={(e) => setFormFront(e.target.value)}
                placeholder={
                  formType === 'cloze'
                    ? 'Ex: A casa é asilo inviolável do indivíduo, ninguém nela podendo penetrar sem consentimento do morador, salvo em caso de {{flagrante delito}} ou desastre...'
                    : 'Ex: Qual é a diferença entre nulidade absoluta e relativa no processo penal?'
                }
                className="w-full rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-3.5 text-sm text-[#3B323A] placeholder:text-[#7D707B]/60 focus:outline-none focus:ring-2 focus:ring-[#EC4899]/40"
              />
            </div>

            {/* Back / Answer */}
            <div>
              <label htmlFor="fc-back" className="block text-xs font-semibold text-[#7D707B] mb-1.5">
                {formType === 'cloze'
                  ? 'Comentário / Observação de Prova (opcional)'
                  : 'Resposta Objetiva'}
              </label>
              <textarea
                id="fc-back"
                rows={3}
                value={formBack}
                onChange={(e) => setFormBack(e.target.value)}
                placeholder={
                  formType === 'cloze'
                    ? 'Ex: Durante a noite, somente com consentimento, flagrante, desastre ou socorro (ordem judicial apenas durante o dia).'
                    : 'Explique a tese jurídica ou resposta direta...'
                }
                className="w-full rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-3.5 text-sm text-[#3B323A] placeholder:text-[#7D707B]/60 focus:outline-none focus:ring-2 focus:ring-[#EC4899]/40"
              />
            </div>

            {/* Legal Citation for #FEF9C3 highlight */}
            <div>
              <label
                htmlFor="fc-citation"
                className="block text-xs font-semibold text-[#7D707B] mb-1.5"
              >
                Artigo de Lei ou Súmula (destaque amarelo no verso)
              </label>
              <input
                id="fc-citation"
                type="text"
                value={formCitation}
                onChange={(e) => setFormCitation(e.target.value)}
                placeholder="Ex: Art. 5º, XI, CF/88 · Súmula Vinculante 11 STF"
                className="w-full rounded-xl border border-[#FDE047]/70 bg-[#FEF9C3]/45 px-3.5 py-2.5 text-xs font-medium text-[#713F12] placeholder:text-[#713F12]/50 focus:outline-none focus:ring-2 focus:ring-[#EAB308]/40"
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#EC4899] py-3 text-sm font-semibold text-white hover:bg-[#DB2777] transition-colors shadow-sm cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Salvar Flashcard no Baralho
            </button>
              </form>
              )}
            </>
          ) : (
            <div>
              <div className="pb-4 border-b border-[#F3EAEF]">
                <h2 className="font-editorial text-2xl font-semibold text-[#3B323A]">
                  Baralhos & Revisão
                </h2>
                <p className="text-xs text-[#7D707B] mt-0.5">
                  Modo Visualização (Somente Leitura)
                </p>
              </div>
              <div className="mt-5 space-y-3 text-xs text-[#7D707B] leading-relaxed">
                <p>
                  Você pode navegar pelos baralhos, revisar todos os cartões cadastrados e praticar a memorização livremente.
                </p>
                <div className="rounded-xl bg-[#FFFDFB] border border-[#F3EAEF] p-3 text-[#3B323A]">
                  💡 A adição, edição, exclusão e os ciclos de retenção SRS são gerenciados exclusivamente pelo administrador.
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Palco de Revisão */}
        <div ref={reviewStageRef} className="lg:col-span-7 space-y-5">
          {activeBatteryIds !== null && (
            <div className="rounded-2xl border border-[#E9D5FF] bg-[#F3E8FF]/65 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#9333EA] text-white">
                  <Sparkles className="h-3.5 w-3.5" />
                </span>
                <div>
                  <p className="text-xs font-bold text-[#581C87]">
                    {activeBatteryLabel ?? 'Bateria de Flashcards em Uso'}
                  </p>
                  <p className="tabular-nums text-[11px] text-[#6B21A8]">
                    {dueQueue.length} restante(s) de {activeBatteryCards.length} cartão(ões) desta bateria
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onUpdateSession?.({
                    activeBatteryIds: null,
                    activeBatteryLabel: null,
                  });
                }}
                className="rounded-full border border-[#D8B4FE] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#581C87] hover:bg-[#FAF5FF] cursor-pointer"
              >
                Voltar para Fila Completa
              </button>
            </div>
          )}

          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-[#7D707B]">
              {activeBatteryIds !== null ? 'Bateria Carregada · ' : 'Palco de Revisão · '}
              <span className="tabular-nums text-[#3B323A]">
                {dueQueue.length} carta(s) restante(s) {activeBatteryIds !== null ? 'na bateria' : 'hoje'}
              </span>
              {currentCard && isAdmin && (
                <span className="ml-2 text-xs tabular-nums text-[#7D707B]" role="timer" aria-label="Tempo do cartão">
                  {Math.floor(reviewSeconds / 60)}:{String(reviewSeconds % 60).padStart(2, '0')}
                </span>
              )}
            </span>
            <span className="text-xs text-[#7D707B]">
              Clique no cartão ou aperte <kbd className="rounded border border-[#F3EAEF] bg-white px-1.5 py-0.5 text-[11px] font-semibold">Espaço</kbd> para virar
            </span>
          </div>

          {currentCard ? (
            <div className="space-y-5">
              {/* 3D Flip Card */}
              <div
                className="flashcard-perspective w-full h-[380px] sm:h-[400px] cursor-pointer"
                onClick={() => setIsFlipped((prev) => !prev)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    setIsFlipped((prev) => !prev);
                  }
                }}
                aria-label="Virar flashcard"
              >
                <div className={`flashcard-inner ${isFlipped ? 'is-flipped' : ''}`}>
                  {/* FRONT FACE */}
                  <div className="flashcard-face laurea-card p-6 sm:p-10 flex flex-col justify-between bg-white">
                    <div className="flex items-center justify-between text-xs">
                      <span
                        className="font-semibold"
                        style={{ color: activeCardPalette.accent }}
                      >
                        {activeCardSubject?.name ?? 'Direito'} ·{' '}
                        {currentCard.type === 'cloze' ? 'Omissão de Palavras' : 'Frente e Verso'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#7D707B]">
                        <RotateCw className="h-3.5 w-3.5" /> Frente
                      </span>
                    </div>

                    <div className="my-auto py-4 text-center">
                      <p className="font-editorial text-2xl sm:text-[26px] font-semibold text-[#3B323A] leading-relaxed text-balance">
                        {currentCard.type === 'cloze'
                          ? renderClozeFront(
                              currentCard.front,
                              activeCardPalette.accent,
                              activeCardPalette.surface
                            )
                          : currentCard.front}
                      </p>
                    </div>

                    <div className="text-center text-xs text-[#7D707B]">
                      Toque para revelar a resposta
                    </div>
                  </div>

                  {/* BACK FACE */}
                  <div className="flashcard-face flashcard-face-back laurea-card p-6 sm:p-9 flex flex-col justify-between bg-white">
                    <div className="flex items-center justify-between text-xs">
                      <span
                        className="font-semibold"
                        style={{ color: activeCardPalette.accent }}
                      >
                        {activeCardSubject?.name ?? 'Direito'} · Verso
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#7D707B]">
                        <RotateCw className="h-3.5 w-3.5" /> Resposta
                      </span>
                    </div>

                    <div className="my-auto space-y-4 overflow-y-auto max-h-[240px] pr-1">
                      {currentCard.type === 'cloze' && (
                        <p className="font-editorial text-lg font-semibold text-[#3B323A] leading-relaxed">
                          {renderClozeRevealed(currentCard.front)}
                        </p>
                      )}

                      {currentCard.back && (
                        <p className="text-sm sm:text-base text-[#3B323A] leading-relaxed">
                          {currentCard.back}
                        </p>
                      )}

                      {currentCard.legalCitation && (
                        <div
                          className="rounded-2xl border border-[#FEF08A] px-4 py-3 flex items-start gap-2.5"
                          style={{ backgroundColor: '#FEF9C3' }}
                        >
                          <Scale className="h-4 w-4 text-[#A16207] mt-0.5 shrink-0" />
                          <div>
                            <p className="text-[11px] font-semibold text-[#A16207]">
                              Fundamento Legal / Súmula
                            </p>
                            <p className="text-xs sm:text-sm font-semibold text-[#713F12] mt-0.5">
                              {currentCard.legalCitation}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="text-center text-[11px] text-[#7D707B]">
                      Avalie sua lembrança abaixo para agendar a próxima revisão
                    </div>
                  </div>
                </div>
              </div>

              {/* 4. Botões de Repetição Espaçada (aparecem ao virar) */}
              {isFlipped ? (
                isAdmin ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <button
                      type="button"
                      onClick={() => handleRate('errei')}
                      className="rounded-2xl border border-[#FBCFE8] bg-[#FCE7F3] px-4 py-3 text-center transition-transform hover:-translate-y-0.5 cursor-pointer"
                    >
                      <p className="text-sm font-bold text-[#9D174D]">Errei</p>
                      <p className="tabular-nums text-[11px] font-semibold text-[#EC4899] mt-0.5">
                        &lt; 1 min
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRate('dificil')}
                      className="rounded-2xl border border-[#FED7AA] bg-[#FFEDD5] px-4 py-3 text-center transition-transform hover:-translate-y-0.5 cursor-pointer"
                    >
                      <p className="text-sm font-bold text-[#9A3412]">Difícil</p>
                      <p className="tabular-nums text-[11px] font-semibold text-[#F97316] mt-0.5">
                        12h
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRate('bom')}
                      className="rounded-2xl border border-[#E9D5FF] bg-[#F3E8FF] px-4 py-3 text-center transition-transform hover:-translate-y-0.5 cursor-pointer"
                    >
                      <p className="text-sm font-bold text-[#581C87]">Bom</p>
                      <p className="tabular-nums text-[11px] font-semibold text-[#9333EA] mt-0.5">
                        1 dia
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRate('facil')}
                      className="rounded-2xl border border-[#BBF7D0] bg-[#DCFCE7] px-4 py-3 text-center transition-transform hover:-translate-y-0.5 cursor-pointer"
                    >
                      <p className="text-sm font-bold text-[#065F46]">Fácil</p>
                      <p className="tabular-nums text-[11px] font-semibold text-[#10B981] mt-0.5">
                        4 dias
                      </p>
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsFlipped(false)}
                      className="rounded-full bg-[#3B323A] px-6 py-2.5 text-xs font-semibold text-white hover:bg-[#524650] cursor-pointer"
                    >
                      Desvirar Cartão
                    </button>
                    <span className="text-[11px] text-[#7D707B]">
                      Modo Visualização: Repetições registradas apenas pelo administrador.
                    </span>
                  </div>
                )
              ) : (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => setIsFlipped(true)}
                    className="rounded-full border border-[#F3EAEF] bg-white px-6 py-2.5 text-xs font-semibold text-[#3B323A] hover:bg-[#FCE7F3]/50 transition-colors cursor-pointer"
                  >
                    Mostrar Resposta (Espaço)
                  </button>
                </div>
              )}
            </div>
          ) : activeBatteryIds !== null ? (
            <div className="laurea-card p-10 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#DCFCE7] text-[#10B981]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h3 className="font-editorial text-2xl font-semibold text-[#3B323A]">
                Bateria Concluída!
              </h3>
              <p className="text-sm text-[#7D707B] max-w-md mx-auto">
                Você revisou todos os {activeBatteryCards.length} cartão(ões) desta bateria e os intervalos SRS já foram salvos no seu baralho.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                {activeBatteryCards.length > 0 && isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      if (batteryReviewedIds) onUpdateSession?.({ batteryReviewedIds: [] });
                      else onResetDeckReviewsToday(selectedDeckId, activeBatteryIds);
                    }}
                    className="inline-flex items-center gap-2 rounded-full bg-[#F3E8FF] px-5 py-2.5 text-xs font-semibold text-[#581C87] hover:bg-[#E9D5FF] cursor-pointer"
                  >
                    <RotateCw className="h-3.5 w-3.5" /> Praticar Bateria Novamente
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onUpdateSession?.({
                      activeBatteryIds: null,
                      activeBatteryLabel: null,
                    });
                  }}
                  className="inline-flex items-center gap-2 rounded-full border border-[#F3EAEF] bg-white px-5 py-2.5 text-xs font-semibold text-[#3B323A] hover:bg-[#F9F4F7] cursor-pointer"
                >
                  Ir para Todos os Cartões do Baralho
                </button>
              </div>
            </div>
          ) : (
            <div className="laurea-card p-10 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#DCFCE7] text-[#10B981]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h3 className="font-editorial text-2xl font-semibold text-[#3B323A]">
                Baralho em dia!
              </h3>
              <p className="text-sm text-[#7D707B] max-w-md mx-auto">
                Você concluiu todas as revisões programadas para hoje neste baralho. Cole um novo
                conteúdo ao lado para gerar outra bateria ou pratique novamente.
              </p>
              {filteredCards.length > 0 && isAdmin && (
                <button
                  type="button"
                  onClick={() => onResetDeckReviewsToday(selectedDeckId)}
                  className="inline-flex items-center gap-2 rounded-full bg-[#F3E8FF] px-5 py-2.5 text-xs font-semibold text-[#581C87] hover:bg-[#E9D5FF] cursor-pointer"
                >
                  <RotateCw className="h-3.5 w-3.5" /> Revisar Todas Novamente Agora
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Deck Manager Drawer / List (Edit & Delete Cards) */}
      {showDeckManager && (
        <section className="laurea-card p-6">
          <div className="flex items-center justify-between pb-4 border-b border-[#F3EAEF]">
            <h2 className="font-editorial text-xl font-semibold text-[#3B323A]">
              Cartões no Baralho Selecionado ({filteredCards.length})
            </h2>
            <button
              type="button"
              onClick={() => setShowDeckManager(false)}
              className="text-xs font-semibold text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
            >
              Ocultar
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredCards.map((card) => {
              const sub = subjects.find((s) => s.id === card.subjectId);
              const palette = sub ? getThemePalette(sub.color) : getThemePalette('pink');
              return (
                <div
                  key={card.id}
                  className="rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold" style={{ color: palette.accent }}>
                        {sub?.name ?? 'Direito'} ·{' '}
                        {card.type === 'cloze' ? 'Omissão' : 'Frente/Verso'}
                      </span>
                      <span className="tabular-nums text-[#7D707B]">
                        Revisões: {card.reviewsCount}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#3B323A] mt-1 line-clamp-2">
                      {card.front}
                    </p>
                    {card.legalCitation && (
                      <p className="mt-1.5 inline-block rounded-md bg-[#FEF9C3] px-2 py-0.5 text-[11px] font-medium text-[#713F12]">
                        {card.legalCitation}
                      </p>
                    )}
                  </div>

                  {isAdmin && (
                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#F3EAEF]">
                      <button
                        type="button"
                        onClick={() => setEditingCard(card)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#F3EAEF] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" /> Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteFlashcard(card.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#FBCFE8] bg-[#FCE7F3]/40 px-2.5 py-1 text-[11px] font-semibold text-[#9D174D] hover:bg-[#FCE7F3] cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" /> Excluir
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Edit Flashcard Modal */}
      {editingCard && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B323A]/30 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onUpdateFlashcard(editingCard.id, {
                subjectId: editingCard.subjectId,
                topicId: editingCard.topicId,
                type: editingCard.type,
                front: editingCard.front,
                back: editingCard.back,
                legalCitation: editingCard.legalCitation,
              });
              setEditingCard(null);
            }}
            className="w-full max-w-lg rounded-[24px] border border-[#F3EAEF] bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#F3EAEF]">
              <h3 className="font-editorial text-xl font-semibold text-[#3B323A]">
                Editar Flashcard
              </h3>
              <button
                type="button"
                onClick={() => setEditingCard(null)}
                className="p-1 text-[#7D707B] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#7D707B] mb-1">Matéria</label>
                <select
                  value={editingCard.subjectId}
                  onChange={(e) =>
                    setEditingCard({ ...editingCard, subjectId: e.target.value, topicId: undefined })
                  }
                  className="w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-xs"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#7D707B] mb-1">Formato</label>
                <select
                  value={editingCard.type}
                  onChange={(e) =>
                    setEditingCard({
                      ...editingCard,
                      type: e.target.value as FlashcardType,
                    })
                  }
                  className="w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-xs"
                >
                  <option value="basic">Frente e Verso</option>
                  <option value="cloze">Omissão de Palavras</option>
                </select>
              </div>
            </div>

            <label className="block text-xs font-semibold text-[#7D707B]">
              Subtópico
              <select value={editingCard.topicId ?? ''}
                onChange={(event) => setEditingCard({ ...editingCard, topicId: event.target.value || undefined })}
                className="mt-1 block w-full rounded-xl border border-[#F3EAEF] bg-white px-3 py-2">
                <option value="">Sem subtópico</option>
                {subjects.find((subject) => subject.id === editingCard.subjectId)?.topics.map((topic) =>
                  <option key={topic.id} value={topic.id}>{topic.title}</option>
                )}
              </select>
            </label>

            <div>
              <label className="block text-xs font-semibold text-[#7D707B] mb-1">
                Frente / Artigo
              </label>
              <textarea
                rows={3}
                value={editingCard.front}
                onChange={(e) => setEditingCard({ ...editingCard, front: e.target.value })}
                className="w-full rounded-xl border border-[#F3EAEF] p-2.5 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#7D707B] mb-1">
                Verso / Resposta
              </label>
              <textarea
                rows={3}
                value={editingCard.back}
                onChange={(e) => setEditingCard({ ...editingCard, back: e.target.value })}
                className="w-full rounded-xl border border-[#F3EAEF] p-2.5 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#7D707B] mb-1">
                Citação Legal / Súmula (#FEF9C3)
              </label>
              <input
                type="text"
                value={editingCard.legalCitation}
                onChange={(e) =>
                  setEditingCard({ ...editingCard, legalCitation: e.target.value })
                }
                className="w-full rounded-xl border border-[#FEF08A] bg-[#FEF9C3]/50 px-3 py-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCard(null)}
                className="rounded-full border border-[#F3EAEF] px-4 py-2 text-xs font-semibold text-[#7D707B] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-full bg-[#3B323A] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Salvar Cartão
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
