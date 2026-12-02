import { useState, type FormEvent } from 'react';
import { addDaysISO, formatISODate, getTodayISO } from '../data/seedData';
import type { WorkspaceState } from '../types';

export type LogQuestions = (subjectId: string, topicId: string, total: number, correct: number, date: string) => void;

type Period = 'total' | 'dia' | 'semana' | 'mes' | 'intervalo';

const field = 'mt-1 block w-full rounded-xl border border-[#F3EAEF] bg-white px-3 py-2 text-sm text-[#3B323A]';
const button = 'rounded-xl bg-[#3B323A] px-4 py-2 text-sm font-semibold text-white';

function periodBounds(period: Period, day: string, start: string, end: string) {
  if (period === 'total') return null;
  if (period === 'intervalo') return { start, end };
  if (period === 'dia') return { start: day, end: day };
  const [year, month, date] = day.split('-').map(Number);
  if (period === 'semana') {
    const monday = addDaysISO(day, -((new Date(year, month - 1, date).getDay() + 6) % 7));
    return { start: monday, end: addDaysISO(monday, 6) };
  }
  return {
    start: formatISODate(new Date(year, month - 1, 1)),
    end: formatISODate(new Date(year, month, 0)),
  };
}

interface Props {
  workspace: WorkspaceState;
  onLogQuestions: LogQuestions;
  canLog: boolean;
}

export function QuestionMovements({ workspace, onLogQuestions, canLog }: Props) {
  const [showForm, setShowForm] = useState(false);
  const [entrySubject, setEntrySubject] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [topicFilter, setTopicFilter] = useState('');
  const [period, setPeriod] = useState<Period>('total');
  const [day, setDay] = useState(getTodayISO);
  const [start, setStart] = useState(getTodayISO);
  const [end, setEnd] = useState(getTodayISO);
  const [error, setError] = useState('');

  const entryTopics = workspace.subjects.find((subject) => subject.id === entrySubject)?.topics ?? [];
  const filterSubject = workspace.subjects.find((subject) => subject.id === subjectFilter);
  const filterTopic = filterSubject?.topics.find((topic) => topic.id === topicFilter);
  const bounds = periodBounds(period, day, start, end);
  const validRange = !bounds || Boolean(bounds.start && bounds.end && bounds.start <= bounds.end);
  const movements = (workspace.activityLogs ?? [])
    .filter((item) => item.category === 'questoes')
    .map((item) => ({ ...item, date: item.dateISO || formatISODate(new Date(item.timestamp)) }))
    .filter((item) => validRange &&
      (!subjectFilter || item.subjectId === subjectFilter) &&
      (!filterTopic || item.topicId === filterTopic.id ||
        (!item.topicId && item.details === `${item.subjectName ?? filterSubject?.name} · ${filterTopic.title}`)) &&
      (!bounds || (item.date >= bounds.start && item.date <= bounds.end)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.timestamp.localeCompare(a.timestamp));

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const topicId = String(data.get('topic') ?? '');
    const total = Number(data.get('total'));
    const correct = Number(data.get('correct'));
    const date = String(data.get('date') ?? '');
    if (!entryTopics.some((topic) => topic.id === topicId) || !date || date > getTodayISO() ||
      !Number.isSafeInteger(total) || total < 1 ||
      !Number.isSafeInteger(correct) || correct < 0 || correct > total) {
      setError('Selecione disciplina e tópico, informe uma data até hoje e confira o total e os acertos.');
      return;
    }
    onLogQuestions(entrySubject, topicId, total, correct, date);
    setShowForm(false);
    setError('');
  };

  return (
    <section className="laurea-card space-y-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-editorial text-xl font-semibold text-[#3B323A]">Movimentações de questões</h2>
        {canLog && (
          <button type="button" className={button} aria-expanded={showForm} onClick={() => {
            setError('');
            setShowForm(!showForm);
          }}>
            {showForm ? 'Cancelar registro' : 'Registrar questões'}
          </button>
        )}
      </div>

      {showForm && (
        <form onSubmit={save} className="grid gap-3 rounded-xl border border-[#F3EAEF] p-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <label>Disciplina
            <select required className={field} value={entrySubject} onChange={(event) => setEntrySubject(event.target.value)}>
              <option value="">Selecione a disciplina</option>
              {workspace.subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
            </select>
          </label>
          <label>Tópico
            <select key={entrySubject} name="topic" required className={field} defaultValue="" disabled={!entryTopics.length}>
              <option value="">{entrySubject && !entryTopics.length ? 'Nenhum tópico cadastrado' : 'Selecione o tópico'}</option>
              {entryTopics.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}
            </select>
          </label>
          <label>Data do registro
            <input type="date" name="date" required defaultValue={getTodayISO()} max={getTodayISO()} className={field} />
          </label>
          <label>Questões resolvidas
            <input type="number" name="total" min={1} required className={field} />
          </label>
          <label>Acertos
            <input type="number" name="correct" min={0} required className={field} />
          </label>
          <div className="self-end">
            <button type="submit" disabled={!entryTopics.length} className={`${button} disabled:opacity-50`}>Salvar registro</button>
          </div>
          {error && <p role="alert" className="text-[#9D174D] sm:col-span-2 lg:col-span-3">{error}</p>}
        </form>
      )}

      <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <label>Período
          <select className={field} value={period} onChange={(event) => setPeriod(event.target.value as Period)}>
            <option value="total">Todo o histórico</option>
            <option value="dia">Dia</option>
            <option value="semana">Semana</option>
            <option value="mes">Mês</option>
            <option value="intervalo">Intervalo</option>
          </select>
        </label>
        <label>Filtrar por disciplina
          <select className={field} value={subjectFilter} onChange={(event) => {
            setSubjectFilter(event.target.value);
            setTopicFilter('');
          }}>
            <option value="">Todas as disciplinas</option>
            {workspace.subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
          </select>
        </label>
        {filterSubject && filterSubject.topics.length > 0 && (
          <label>Filtrar por tópico
            <select className={field} value={topicFilter} onChange={(event) => setTopicFilter(event.target.value)}>
              <option value="">Todos os tópicos</option>
              {filterSubject.topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}
            </select>
          </label>
        )}
        {period === 'intervalo' ? (
          <>
            <label>De<input type="date" className={field} value={start} onChange={(event) => setStart(event.target.value)} /></label>
            <label>Até<input type="date" className={field} value={end} onChange={(event) => setEnd(event.target.value)} /></label>
          </>
        ) : period !== 'total' && (
          <label>Data de referência
            <input type="date" className={field} value={day} onChange={(event) => setDay(event.target.value)} />
          </label>
        )}
      </div>

      {!validRange && <p className="text-sm text-[#9D174D]">Selecione um período válido.</p>}
      {validRange && movements.length === 0 && <p className="text-sm text-[#7D707B]">Nenhuma movimentação para os filtros selecionados.</p>}
      {movements.length > 0 && (
        <ul className="max-h-80 divide-y divide-[#F3EAEF] overflow-y-auto text-sm">
          {movements.map((item) => (
            <li key={item.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
              <div>
                <p className="font-semibold text-[#3B323A]">{item.details || item.action}</p>
                <time className="text-[#7D707B]" dateTime={item.date}>{item.date.split('-').reverse().join('/')}</time>
              </div>
              {item.metricLabel && <span className="text-[#581C87]">{item.metricLabel}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
