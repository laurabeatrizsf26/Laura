import { ActivityLogEntry, Flashcard, PomodoroSession, WorkspaceState } from '../types';
import { DEFAULT_DESIGN_SETTINGS } from '../utils/designPresets';

export function createInitialActivityLogs(): ActivityLogEntry[] {
  const now = Date.now();
  return [
    {
      id: 'log_seed_1',
      timestamp: new Date(now - 2 * 3600 * 1000).toISOString(),
      category: 'pomodoro',
      action: 'Sessão Pomodoro concluída',
      details: 'Direito Administrativo · 2. Nova Lei de Licitações e Contratos (Lei 14.133/2021)',
      subjectId: 'sub_adm',
      subjectName: 'Direito Administrativo',
      metricLabel: '+25 min (Ciclo 25/5)',
    },
    {
      id: 'log_seed_2',
      timestamp: new Date(now - 5 * 3600 * 1000).toISOString(),
      category: 'questoes',
      action: 'Bateria de questões registrada',
      details: 'Direito Constitucional · 3. Controle de Constitucionalidade (ADI, ADC, ADPF)',
      subjectId: 'sub_const',
      subjectName: 'Direito Constitucional',
      metricLabel: '18/34 acertos (53%)',
    },
    {
      id: 'log_seed_3',
      timestamp: new Date(now - 24 * 3600 * 1000).toISOString(),
      category: 'pomodoro',
      action: 'Sessão Pomodoro concluída',
      details: 'Direito Constitucional · 3. Controle de Constitucionalidade (ADI, ADC, ADPF)',
      subjectId: 'sub_const',
      subjectName: 'Direito Constitucional',
      metricLabel: '+50 min (Ciclo 50/10)',
    },
    {
      id: 'log_seed_4',
      timestamp: new Date(now - 48 * 3600 * 1000).toISOString(),
      category: 'simulado',
      action: 'Simulado completo registrado',
      details: 'Simulado Consolidado #03 · Banca FCC',
      metricLabel: '61/80 acertos (76%)',
    },
    {
      id: 'log_seed_5',
      timestamp: new Date(now - 72 * 3600 * 1000).toISOString(),
      category: 'srs',
      action: 'Revisão Espaçada (SRS) concluída',
      details: 'Direito Constitucional · 2. Direitos e Garantias Fundamentais',
      subjectId: 'sub_const',
      subjectName: 'Direito Constitucional',
      metricLabel: '75% · Próxima D+7',
    },
  ];
}

export function createInitialFlashcards(): Flashcard[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'fc_seed_const',
      subjectId: 'sub_const',
      type: 'cloze',
      front:
        'O direito de impetrar mandado de segurança extinguir-se-á decorridos {{120 dias}}, contados da ciência, pelo interessado, do ato impugnado.',
      back: 'Prazo decadencial de 120 dias (não se suspende nem se interrompe).',
      legalCitation: 'Art. 23 da Lei nº 12.016/2009 · Súmula 632 do STF',
      nextReviewAt: now,
      reviewsCount: 0,
      createdAt: now,
    },
    {
      id: 'fc_seed_adm',
      subjectId: 'sub_adm',
      type: 'basic',
      front:
        'A Administração Pública pode anular e revogar seus próprios atos? Em que hipóteses e com qual limite temporal?',
      back: 'Sim (princípio da autotutela). Deve ANULAR os atos eivados de vícios ilegais (efeitos ex tunc) e pode REVOGAR os atos válidos por conveniência ou oportunidade (efeitos ex nunc), respeitados os direitos adquiridos e a decadência de 5 anos no âmbito federal.',
      legalCitation: 'Súmula 473 do STF · Art. 53 e 54 da Lei nº 9.784/1999',
      nextReviewAt: now,
      reviewsCount: 0,
      createdAt: now,
    },
    {
      id: 'fc_seed_pc',
      subjectId: 'sub_proc_civil',
      type: 'basic',
      front:
        'Quais são os dois requisitos cumulativos exigidos pelo CPC para a concessão da tutela provisória de urgência?',
      back: '1) Probabilidade do direito (fumus boni iuris); e 2) Perigo de dano ou o risco ao resultado útil do processo (periculum in mora). Pode ser concedida liminarmente ou após justificação prévia.',
      legalCitation: 'Art. 300, caput e § 2º, do Código de Processo Civil (CPC)',
      nextReviewAt: now,
      reviewsCount: 0,
      createdAt: now,
    },
  ];
}

export function formatISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysISO(baseDateStr: string, days: number): string {
  const [y, m, d] = baseDateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return formatISODate(dt);
}

export function getTodayISO(): string {
  return formatISODate(new Date());
}

export function createInitialSeedData(): {
  workspace: WorkspaceState;
  pomodoroSessions: PomodoroSession[];
} {
  const today = getTodayISO();
  const yesterday = addDaysISO(today, -1);
  const twoDaysAgo = addDaysISO(today, -2);
  const fiveDaysAgo = addDaysISO(today, -5);
  const sevenDaysAgo = addDaysISO(today, -7);
  const tenDaysAgo = addDaysISO(today, -10);
  const fifteenDaysAgo = addDaysISO(today, -15);
  const twentyDaysAgo = addDaysISO(today, -20);

  const tomorrow = addDaysISO(today, 1);
  const inTwoDays = addDaysISO(today, 2);
  const inThreeDays = addDaysISO(today, 3);
  const inFourDays = addDaysISO(today, 4);
  const inFiveDays = addDaysISO(today, 5);
  const inSixDays = addDaysISO(today, 6);
  const examDate = addDaysISO(today, 58);

  const workspace: WorkspaceState = {
    planningConfig: {
      examTitle: 'Concursos',
      startDate: twentyDaysAgo,
      examDate,
      weeklyHours: {
        mon: 3.5,
        tue: 3.5,
        wed: 3.5,
        thu: 3.5,
        fri: 3.5,
        sat: 5,
        sun: 2.5,
      },
      dailyQuestionGoal: 40,
      srsCycles: [7, 30],
    },
    streakDays: 12,
    todayQuestionsDone: 28,
    lastActiveDate: today,
    scratchpadContent:
      '• Art. 37, § 6º CF/88 — Responsabilidade objetiva do Estado (teoria do risco administrativo) abrange pessoas jurídicas de direito público e privado prestadoras de serviço público.\n• Súmula Vinculante 13 — Nepotismo não alcança cargos de natureza estritamente política (salvo fraude à lei / ausência de qualificação técnica).\n• Art. 14, § 1º CP — Crime consumado vs. tentado: diminuição de 1/3 a 2/3 conforme o iter criminis percorrido.',
    scratchpadSnippets: [
      {
        id: 'snip_1',
        tag: 'Súmula Vinculante',
        text: 'SV 44: Só por lei se pode sujeitar a exame psicotécnico a habilitação de candidato a cargo público.',
        createdAt: twoDaysAgo,
      },
      {
        id: 'snip_2',
        tag: 'Art. de Lei',
        text: 'Art. 300 CPC: Tutela de urgência exige probabilidade do direito + perigo de dano ou risco ao resultado útil.',
        createdAt: fiveDaysAgo,
      },
    ],
    notificationSettings: {
      browserEnabled: false,
      soundEnabled: true,
      dailyReminderEnabled: true,
      dailyReminderTime: '08:00',
      lastReminderTriggeredDate: null,
    },
    subjects: [
      {
        id: 'sub_const',
        name: 'Direito Constitucional',
        color: 'pink',
        weight: 5,
        difficulty: 'media',
        topics: [
          {
            id: 'top_const_1',
            title: '1. Poder Constituinte e Mutação Constitucional',
            status: 'concluido',
            dataInicio: fifteenDaysAgo,
            dataConclusao: tenDaysAgo,
            pillars: { doutrina: true, leiSeca: true, jurisprudencia: true },
            questionsTotal: 45,
            questionsCorrect: 40, // 88.9% -> Domínio
            studyMinutes: 175,
            errorNotebook: {
              leiArticles: 'Art. 60, §§ 1º a 5º da CF/88',
              examTraps: 'FGV costuma confundir limitação circunstancial com limitação material explícita (cláusulas pétreas).',
              materialLinks: 'Informativo STF 1084 — Limites ao poder reformador',
              notes: 'Mutação constitucional ocorre sem alteração do texto formal, via interpretação do STF.',
            },
            srs: {
              stageIndex: 2,
              nextReviewDate: today, // Due today!
              lastReviewDate: sevenDaysAgo,
              redAlert: false,
              history: [
                {
                  id: 'rev_c1',
                  date: sevenDaysAgo,
                  accuracyPct: 88,
                  questionsTotal: 16,
                  questionsCorrect: 14,
                  intervalAppliedDays: 7,
                  outcome: 'avancou',
                },
              ],
            },
          },
          {
            id: 'top_const_2',
            title: '2. Direitos e Garantias Fundamentais (Art. 5º e Remédios)',
            status: 'concluido',
            dataInicio: tenDaysAgo,
            dataConclusao: fiveDaysAgo,
            pillars: { doutrina: true, leiSeca: true, jurisprudencia: false },
            questionsTotal: 52,
            questionsCorrect: 38, // 73.1% -> Atenção
            studyMinutes: 200,
            errorNotebook: {
              leiArticles: 'Art. 5º, LXVIII a LXXIII CF/88; Lei 12.016/2009',
              examTraps: 'Cebraspe cobra prazo decadencial de 120 dias do Mandado de Segurança e legitimidade do MP na Ação Popular (não tem legitimidade ativa, apenas fiscal).',
              materialLinks: 'Súmulas 625, 629 e 632 do STF',
              notes: 'Revisar distinção entre Habeas Data e direito de certidão (art. 5º, XXXIV).',
            },
            srs: {
              stageIndex: 1,
              nextReviewDate: inTwoDays,
              lastReviewDate: twoDaysAgo,
              redAlert: false,
              history: [
                {
                  id: 'rev_c2',
                  date: twoDaysAgo,
                  accuracyPct: 75,
                  questionsTotal: 12,
                  questionsCorrect: 9,
                  intervalAppliedDays: 7,
                  outcome: 'mantido',
                },
              ],
            },
          },
          {
            id: 'top_const_3',
            title: '3. Controle de Constitucionalidade (ADI, ADC, ADPF)',
            status: 'em_andamento',
            dataInicio: twoDaysAgo,
            dataConclusao: null,
            pillars: { doutrina: true, leiSeca: false, jurisprudencia: false },
            questionsTotal: 34,
            questionsCorrect: 18, // 52.9% -> Crítico
            studyMinutes: 100,
            errorNotebook: {
              leiArticles: 'Art. 102, I, a e Art. 103 CF/88; Lei 9.868/99; Lei 9.882/99',
              examTraps: 'Pertinência temática: Governador, Mesa da AL, Confederação Sindical e Entidade de Classe precisam comprovar; PGR, Presidente, Mesas Câmara/Senado, OAB e Partido com representação não precisam.',
              materialLinks: '',
              notes: 'Atenção à modulação de efeitos (quórum de 2/3 dos Ministros).',
            },
            srs: {
              stageIndex: 0,
              nextReviewDate: yesterday, // Overdue SRS!
              lastReviewDate: fiveDaysAgo,
              redAlert: true,
              history: [
                {
                  id: 'rev_c3',
                  date: fiveDaysAgo,
                  accuracyPct: 55,
                  questionsTotal: 20,
                  questionsCorrect: 11,
                  intervalAppliedDays: 3,
                  outcome: 'encurtado_alerta',
                },
              ],
            },
          },
          {
            id: 'top_const_4',
            title: '4. Organização dos Poderes e Processo Legislativo',
            status: 'nao_iniciado',
            dataInicio: null,
            dataConclusao: null,
            pillars: { doutrina: false, leiSeca: false, jurisprudencia: false },
            questionsTotal: 0,
            questionsCorrect: 0,
            studyMinutes: 0,
            errorNotebook: { leiArticles: '', examTraps: '', materialLinks: '', notes: '' },
            srs: { stageIndex: 0, nextReviewDate: null, lastReviewDate: null, redAlert: false, history: [] },
          },
        ],
      },
      {
        id: 'sub_adm',
        name: 'Direito Administrativo',
        color: 'lavender',
        weight: 5,
        difficulty: 'alta',
        topics: [
          {
            id: 'top_adm_1',
            title: '1. Regime Jurídico Administrativo e Princípios (LIMPE)',
            status: 'concluido',
            dataInicio: twentyDaysAgo,
            dataConclusao: fifteenDaysAgo,
            pillars: { doutrina: true, leiSeca: true, jurisprudencia: true },
            questionsTotal: 40,
            questionsCorrect: 35, // 87.5% -> Domínio
            studyMinutes: 150,
            errorNotebook: {
              leiArticles: 'Art. 37 caput CF/88; Lei 9.784/99 art. 2º',
              examTraps: 'Diferença entre autotutela (Súmula 473 STF) e tutela/controle ministerial.',
              materialLinks: 'Súmula 473 STF',
              notes: '',
            },
            srs: {
              stageIndex: 3,
              nextReviewDate: inFiveDays,
              lastReviewDate: tenDaysAgo,
              redAlert: false,
              history: [],
            },
          },
          {
            id: 'top_adm_2',
            name: undefined,
            title: '2. Nova Lei de Licitações e Contratos (Lei 14.133/2021)',
            status: 'em_andamento',
            dataInicio: fiveDaysAgo,
            dataConclusao: null,
            pillars: { doutrina: true, leiSeca: false, jurisprudencia: false },
            questionsTotal: 42,
            questionsCorrect: 23, // 54.8% -> Crítico
            studyMinutes: 125,
            errorNotebook: {
              leiArticles: 'Arts. 28 a 33 e Art. 75 da Lei 14.133/2021',
              examTraps: 'Modalidade Diálogo Competitivo exige comissão de pelo menos 3 servidores efetivos; tomada de preços e convite foram extintas.',
              materialLinks: 'Quadro comparativo 8.666 vs 14.133',
              notes: 'Decorar limites de dispensa por valor (art. 75, I e II) atualizados por decreto.',
            },
            srs: {
              stageIndex: 0,
              nextReviewDate: today, // Due today!
              lastReviewDate: twoDaysAgo,
              redAlert: true,
              history: [],
            },
          } as any,
          {
            id: 'top_adm_3',
            title: '3. Improbidade Administrativa (Lei 8.429/92 atualizada pela 14.230/21)',
            status: 'em_andamento',
            dataInicio: twoDaysAgo,
            dataConclusao: null,
            pillars: { doutrina: true, leiSeca: true, jurisprudencia: false },
            questionsTotal: 30,
            questionsCorrect: 21, // 70.0% -> Atenção
            studyMinutes: 90,
            errorNotebook: {
              leiArticles: 'Arts. 9º, 10, 11 e 23 da Lei 8.429/92',
              examTraps: 'Não existe mais improbidade culposa — exige-se dolo específico; rol do art. 11 passou a ser taxativo.',
              materialLinks: 'Tema 1199 STF',
              notes: '',
            },
            srs: { stageIndex: 0, nextReviewDate: inThreeDays, lastReviewDate: null, redAlert: false, history: [] },
          },
          {
            id: 'top_adm_4',
            title: '4. Responsabilidade Civil do Estado e Agentes Públicos',
            status: 'nao_iniciado',
            dataInicio: null,
            dataConclusao: null,
            pillars: { doutrina: false, leiSeca: false, jurisprudencia: false },
            questionsTotal: 0,
            questionsCorrect: 0,
            studyMinutes: 0,
            errorNotebook: { leiArticles: '', examTraps: '', materialLinks: '', notes: '' },
            srs: { stageIndex: 0, nextReviewDate: null, lastReviewDate: null, redAlert: false, history: [] },
          },
        ],
      },
      {
        id: 'sub_penal',
        name: 'Direito Penal',
        color: 'peach',
        weight: 4,
        difficulty: 'media',
        topics: [
          {
            id: 'top_pen_1',
            title: '1. Teoria do Crime: Tipicidade, Ilicitude e Culpabilidade',
            status: 'concluido',
            dataInicio: fifteenDaysAgo,
            dataConclusao: sevenDaysAgo,
            pillars: { doutrina: true, leiSeca: true, jurisprudencia: true },
            questionsTotal: 50,
            questionsCorrect: 42, // 84% -> Domínio
            studyMinutes: 180,
            errorNotebook: {
              leiArticles: 'Arts. 13 a 28 do Código Penal',
              examTraps: 'Erro de tipo essencial invencível exclui dolo e culpa; erro de proibição inevitável isenta de pena (exclui culpabilidade).',
              materialLinks: '',
              notes: '',
            },
            srs: {
              stageIndex: 2,
              nextReviewDate: inFourDays,
              lastReviewDate: sevenDaysAgo,
              redAlert: false,
              history: [],
            },
          },
          {
            id: 'top_pen_2',
            title: '2. Dosimetria da Pena e Concurso de Pessoas',
            status: 'em_andamento',
            dataInicio: fiveDaysAgo,
            dataConclusao: null,
            pillars: { doutrina: true, leiSeca: true, jurisprudencia: false },
            questionsTotal: 32,
            questionsCorrect: 21, // 65.6% -> Atenção
            studyMinutes: 110,
            errorNotebook: {
              leiArticles: 'Arts. 59, 68 e 29 a 31 CP; Súmula 231 STJ',
              examTraps: 'Na 2ª fase (atenuantes/agravantes), a pena NÃO pode ficar aquém do mínimo nem além do máximo legal (Súmula 231 STJ).',
              materialLinks: 'Súmula 444 STJ (inquéritos em curso)',
              notes: '',
            },
            srs: { stageIndex: 0, nextReviewDate: tomorrow, lastReviewDate: null, redAlert: false, history: [] },
          },
          {
            id: 'top_pen_3',
            title: '3. Crimes contra a Administração Pública',
            status: 'nao_iniciado',
            dataInicio: null,
            dataConclusao: null,
            pillars: { doutrina: false, leiSeca: false, jurisprudencia: false },
            questionsTotal: 0,
            questionsCorrect: 0,
            studyMinutes: 0,
            errorNotebook: { leiArticles: '', examTraps: '', materialLinks: '', notes: '' },
            srs: { stageIndex: 0, nextReviewDate: null, lastReviewDate: null, redAlert: false, history: [] },
          },
        ],
      },
      {
        id: 'sub_proc_civil',
        name: 'Processo Civil',
        color: 'mint',
        weight: 5,
        difficulty: 'alta',
        topics: [
          {
            id: 'top_pc_1',
            title: '1. Tutelas Provisórias (Urgência e Evidência)',
            status: 'concluido',
            dataInicio: tenDaysAgo,
            dataConclusao: fiveDaysAgo,
            pillars: { doutrina: true, leiSeca: true, jurisprudencia: false },
            questionsTotal: 36,
            questionsCorrect: 29, // 80.6% -> Domínio
            studyMinutes: 145,
            errorNotebook: {
              leiArticles: 'Arts. 294 a 311 CPC',
              examTraps: 'Estabilização da tutela antecipada antecedente ocorre se não houver recurso; ação revisional em 2 anos.',
              materialLinks: '',
              notes: '',
            },
            srs: {
              stageIndex: 1,
              nextReviewDate: today, // Due today!
              lastReviewDate: fiveDaysAgo,
              redAlert: false,
              history: [],
            },
          },
          {
            id: 'top_pc_2',
            title: '2. Recursos no CPC (Apelação, Agravo de Instrumento e IRDR)',
            status: 'em_andamento',
            dataInicio: twoDaysAgo,
            dataConclusao: null,
            pillars: { doutrina: true, leiSeca: false, jurisprudencia: false },
            questionsTotal: 28,
            questionsCorrect: 15, // 53.6% -> Crítico
            studyMinutes: 85,
            errorNotebook: {
              leiArticles: 'Arts. 994 a 1.044 CPC; Tema 988 STJ (taxatividade mitigada)',
              examTraps: 'Agravo de instrumento possui rol do art. 1.015 com taxatividade mitigada segundo o STJ.',
              materialLinks: 'Tema 988 STJ',
              notes: 'Praticar 30 questões da FCC e FGV esta semana.',
            },
            srs: { stageIndex: 0, nextReviewDate: null, lastReviewDate: null, redAlert: false, history: [] },
          },
          {
            id: 'top_pc_3',
            title: '3. Cumprimento de Sentença e Processo de Execução',
            status: 'nao_iniciado',
            dataInicio: null,
            dataConclusao: null,
            pillars: { doutrina: false, leiSeca: false, jurisprudencia: false },
            questionsTotal: 0,
            questionsCorrect: 0,
            studyMinutes: 0,
            errorNotebook: { leiArticles: '', examTraps: '', materialLinks: '', notes: '' },
            srs: { stageIndex: 0, nextReviewDate: null, lastReviewDate: null, redAlert: false, history: [] },
          },
        ],
      },
      {
        id: 'sub_civil',
        name: 'Direito Civil',
        color: 'butter',
        weight: 4,
        difficulty: 'media',
        topics: [
          {
            id: 'top_civ_1',
            title: '1. Negócio Jurídico, Prescrição e Decadência',
            status: 'concluido',
            dataInicio: fifteenDaysAgo,
            dataConclusao: tenDaysAgo,
            pillars: { doutrina: true, leiSeca: true, jurisprudencia: true },
            questionsTotal: 40,
            questionsCorrect: 33, // 82.5% -> Domínio
            studyMinutes: 140,
            errorNotebook: {
              leiArticles: 'Arts. 104 a 211 CC',
              examTraps: 'Prazos prescricionais estão apenas no art. 205 (10 anos) e 206 CC; todos os demais prazos do CC são decadenciais.',
              materialLinks: '',
              notes: '',
            },
            srs: { stageIndex: 2, nextReviewDate: inSixDays, lastReviewDate: sevenDaysAgo, redAlert: false, history: [] },
          },
          {
            id: 'top_civ_2',
            title: '2. Teoria Geral dos Contratos e Responsabilidade Civil',
            status: 'em_andamento',
            dataInicio: fiveDaysAgo,
            dataConclusao: null,
            pillars: { doutrina: true, leiSeca: false, jurisprudencia: false },
            questionsTotal: 25,
            questionsCorrect: 17, // 68% -> Atenção
            studyMinutes: 75,
            errorNotebook: {
              leiArticles: 'Arts. 421 a 480 e 927 CC',
              examTraps: 'Cláusula de não indenizar é nula em relações de consumo (art. 51, I CDC).',
              materialLinks: '',
              notes: '',
            },
            srs: { stageIndex: 0, nextReviewDate: null, lastReviewDate: null, redAlert: false, history: [] },
          },
          {
            id: 'top_civ_3',
            title: '3. Direitos Reais, Posse e Usucapião',
            status: 'nao_iniciado',
            dataInicio: null,
            dataConclusao: null,
            pillars: { doutrina: false, leiSeca: false, jurisprudencia: false },
            questionsTotal: 0,
            questionsCorrect: 0,
            studyMinutes: 0,
            errorNotebook: { leiArticles: '', examTraps: '', materialLinks: '', notes: '' },
            srs: { stageIndex: 0, nextReviewDate: null, lastReviewDate: null, redAlert: false, history: [] },
          },
        ],
      },
      {
        id: 'sub_leg',
        name: 'Legislação Especial',
        color: 'pink',
        weight: 3,
        difficulty: 'baixa',
        topics: [
          {
            id: 'top_leg_1',
            title: '1. Lei de Drogas (Lei 11.343/2006)',
            status: 'concluido',
            dataInicio: tenDaysAgo,
            dataConclusao: sevenDaysAgo,
            pillars: { doutrina: false, leiSeca: true, jurisprudencia: true },
            questionsTotal: 30,
            questionsCorrect: 26, // 86.7% -> Domínio
            studyMinutes: 90,
            errorNotebook: {
              leiArticles: 'Arts. 28, 33, § 4º e 40 da Lei 11.343/06',
              examTraps: 'Tráfico privilegiado não tem natureza hedionda (Súmula 512 STJ cancelada / Tema STF).',
              materialLinks: '',
              notes: '',
            },
            srs: { stageIndex: 1, nextReviewDate: inThreeDays, lastReviewDate: fiveDaysAgo, redAlert: false, history: [] },
          },
          {
            id: 'top_leg_2',
            title: '2. Lei Maria da Penha (Lei 11.340/2006)',
            status: 'nao_iniciado',
            dataInicio: null,
            dataConclusao: null,
            pillars: { doutrina: false, leiSeca: false, jurisprudencia: false },
            questionsTotal: 0,
            questionsCorrect: 0,
            studyMinutes: 0,
            errorNotebook: { leiArticles: '', examTraps: '', materialLinks: '', notes: '' },
            srs: { stageIndex: 0, nextReviewDate: null, lastReviewDate: null, redAlert: false, history: [] },
          },
          {
            id: 'top_leg_3',
            title: '3. Pacote Anticrime e Juizados Especiais (Lei 9.099/95)',
            status: 'nao_iniciado',
            dataInicio: null,
            dataConclusao: null,
            pillars: { doutrina: false, leiSeca: false, jurisprudencia: false },
            questionsTotal: 0,
            questionsCorrect: 0,
            studyMinutes: 0,
            errorNotebook: { leiArticles: '', examTraps: '', materialLinks: '', notes: '' },
            srs: { stageIndex: 0, nextReviewDate: null, lastReviewDate: null, redAlert: false, history: [] },
          },
        ],
      },
    ],
    calendarEvents: [
      {
        id: 'ev_past_1',
        date: twoDaysAgo,
        title: 'Estudo Teórico: Controle de Constitucionalidade',
        type: 'estudo',
        subjectId: 'sub_const',
        topicId: 'top_const_3',
        durationMinutes: 60,
        completed: true,
      },
      {
        id: 'ev_past_overdue_1',
        date: yesterday,
        title: 'Questões: Nova Lei de Licitações (Lei 14.133/2021)',
        type: 'questoes',
        subjectId: 'sub_adm',
        topicId: 'top_adm_2',
        durationMinutes: 50,
        completed: false,
      },
      {
        id: 'ev_past_overdue_2',
        date: yesterday,
        title: 'Estudo: Recursos no CPC (Agravo & IRDR)',
        type: 'estudo',
        subjectId: 'sub_proc_civil',
        topicId: 'top_pc_2',
        durationMinutes: 60,
        completed: false,
      },
      {
        id: 'ev_today_1',
        date: today,
        title: 'Nova Lei de Licitações — Lei Seca (Arts. 28 a 75)',
        type: 'estudo',
        subjectId: 'sub_adm',
        topicId: 'top_adm_2',
        durationMinutes: 50,
        completed: false,
      },
      {
        id: 'ev_today_2',
        date: today,
        title: 'Recursos no CPC — Bateria de Questões FGV/FCC',
        type: 'questoes',
        subjectId: 'sub_proc_civil',
        topicId: 'top_pc_2',
        durationMinutes: 50,
        completed: false,
      },
      {
        id: 'ev_today_3',
        date: today,
        title: 'Revisão Espaçada D+7: Poder Constituinte',
        type: 'revisao',
        subjectId: 'sub_const',
        topicId: 'top_const_1',
        durationMinutes: 30,
        completed: false,
      },
      {
        id: 'ev_tom_1',
        date: tomorrow,
        title: 'Dosimetria da Pena & Súmula 231 STJ',
        type: 'estudo',
        subjectId: 'sub_penal',
        topicId: 'top_pen_2',
        durationMinutes: 50,
        completed: false,
      },
      {
        id: 'ev_d2_1',
        date: inTwoDays,
        title: 'Improbidade Administrativa (Lei 14.230/21)',
        type: 'estudo',
        subjectId: 'sub_adm',
        topicId: 'top_adm_3',
        durationMinutes: 60,
        completed: false,
      },
      {
        id: 'ev_d3_1',
        date: inThreeDays,
        title: 'Teoria Geral dos Contratos — Lei Seca',
        type: 'estudo',
        subjectId: 'sub_civil',
        topicId: 'top_civ_2',
        durationMinutes: 50,
        completed: false,
      },
      {
        id: 'ev_d4_1',
        date: inFourDays,
        title: 'Simulado Completo #04 — Estilo Concursos',
        type: 'simulado',
        durationMinutes: 240,
        completed: false,
      },
      {
        id: 'ev_d5_1',
        date: inFiveDays,
        title: 'Lei Maria da Penha — Lei Seca & Súmulas',
        type: 'estudo',
        subjectId: 'sub_leg',
        topicId: 'top_leg_2',
        durationMinutes: 50,
        completed: false,
      },
      {
        id: 'ev_exam',
        date: examDate,
        title: 'Dia da Prova — Concursos',
        type: 'prova',
        durationMinutes: 300,
        completed: false,
      },
    ],
    simulados: [
      {
        id: 'sim_1',
        title: 'Simulado Diagnóstico #01',
        banca: 'FGV',
        date: twentyDaysAgo,
        durationMinutes: 240,
        netScore: 61,
        totalQuestions: 80,
        correctQuestions: 49,
        bySubject: [
          { subjectId: 'sub_const', subjectName: 'Direito Constitucional', total: 15, correct: 10 },
          { subjectId: 'sub_adm', subjectName: 'Direito Administrativo', total: 15, correct: 8 },
          { subjectId: 'sub_penal', subjectName: 'Direito Penal', total: 15, correct: 10 },
          { subjectId: 'sub_proc_civil', subjectName: 'Processo Civil', total: 15, correct: 8 },
          { subjectId: 'sub_civil', subjectName: 'Direito Civil', total: 12, correct: 8 },
          { subjectId: 'sub_leg', subjectName: 'Legislação Especial', total: 8, correct: 5 },
        ],
      },
      {
        id: 'sim_2',
        title: 'Simulado Intermediário #02',
        banca: 'Cebraspe',
        date: tenDaysAgo,
        durationMinutes: 235,
        netScore: 69,
        totalQuestions: 80,
        correctQuestions: 55,
        bySubject: [
          { subjectId: 'sub_const', subjectName: 'Direito Constitucional', total: 15, correct: 12 },
          { subjectId: 'sub_adm', subjectName: 'Direito Administrativo', total: 15, correct: 9 },
          { subjectId: 'sub_penal', subjectName: 'Direito Penal', total: 15, correct: 11 },
          { subjectId: 'sub_proc_civil', subjectName: 'Processo Civil', total: 15, correct: 9 },
          { subjectId: 'sub_civil', subjectName: 'Direito Civil', total: 12, correct: 9 },
          { subjectId: 'sub_leg', subjectName: 'Legislação Especial', total: 8, correct: 5 },
        ],
      },
      {
        id: 'sim_3',
        title: 'Simulado Consolidado #03',
        banca: 'FCC',
        date: twoDaysAgo,
        durationMinutes: 225,
        netScore: 76,
        totalQuestions: 80,
        correctQuestions: 61,
        bySubject: [
          { subjectId: 'sub_const', subjectName: 'Direito Constitucional', total: 15, correct: 13 },
          { subjectId: 'sub_adm', subjectName: 'Direito Administrativo', total: 15, correct: 10 },
          { subjectId: 'sub_penal', subjectName: 'Direito Penal', total: 15, correct: 12 },
          { subjectId: 'sub_proc_civil', subjectName: 'Processo Civil', total: 15, correct: 10 },
          { subjectId: 'sub_civil', subjectName: 'Direito Civil', total: 12, correct: 9 },
          { subjectId: 'sub_leg', subjectName: 'Legislação Especial', total: 8, correct: 7 },
        ],
      },
    ],
    flashcards: createInitialFlashcards(),
    activityLogs: createInitialActivityLogs(),
    designSettings: DEFAULT_DESIGN_SETTINGS,
  };

  const pomodoroSessions: PomodoroSession[] = [
    {
      id: 'pom_seed_1',
      subjectId: 'sub_const',
      subjectName: 'Direito Constitucional',
      topicId: 'top_const_3',
      topicTitle: '3. Controle de Constitucionalidade (ADI, ADC, ADPF)',
      mode: '50/10',
      focusMinutes: 50,
      breakMinutes: 10,
      completedAt: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: 'pom_seed_2',
      subjectId: 'sub_adm',
      subjectName: 'Direito Administrativo',
      topicId: 'top_adm_2',
      topicTitle: '2. Nova Lei de Licitações e Contratos (Lei 14.133/2021)',
      mode: '25/5',
      focusMinutes: 25,
      breakMinutes: 5,
      completedAt: new Date(Date.now() - 43200000).toISOString(),
    },
  ];

  return { workspace, pomodoroSessions };
}
