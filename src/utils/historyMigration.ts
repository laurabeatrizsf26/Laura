import {
  ActivityLogEntry,
  PastelTheme,
  StudyImportBatchReport,
  StudyModality,
  StudySessionRecord,
  Subject,
  Topic,
  WorkspaceState,
} from '../types';
import { createTopicFromScratch } from './editalEngine';
import { PASTEL_ORDER, formatSecondsToHMS } from './theme';

export interface RawStudyHistoryRow {
  id_origem: string;
  data: string; // YYYY-MM-DD
  horario_registrado: string; // HH:MM
  duracao_segundos: number;
  modalidade: StudyModality;
  disciplina: string | null;
  conteudo_original: string | null;
  categoria_original: string;
  registro_original: string;
}

export interface StudyHistoryValidationSummary {
  totalActivities: number;
  uniqueStudyDays: number;
  totalSeconds: number;
  byMonth: Array<{
    monthKey: string; // YYYY-MM
    label: string;
    totalSeconds: number;
    studyDays: number;
    activitiesCount: number;
  }>;
  byOriginalCategory: Array<{
    category: string;
    totalSeconds: number;
    activitiesCount: number;
  }>;
  byModality: Array<{
    modality: StudyModality;
    label: string;
    totalSeconds: number;
    activitiesCount: number;
  }>;
}

export function normalizeTextKey(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const DISCIPLINE_EQUIVALENCE: Record<string, string> = {
  'processo civil': 'direito processual civil',
  'direito processual civil': 'direito processual civil',
  'direito constitucional': 'direito constitucional',
  'direito administrativo': 'direito administrativo',
  'direito civil': 'direito civil',
  'direito penal': 'direito penal',
  'direito processual penal': 'direito processual penal',
  'direito do trabalho': 'direito do trabalho',
  'direito processual do trabalho': 'direito processual do trabalho',
  'direito tributario': 'direito tributario',
  'direito financeiro': 'direito financeiro',
  'direito digital': 'direito digital',
  'direito ambiental': 'direito ambiental',
  'direito previdenciario': 'direito previdenciario',
  'lingua portuguesa': 'lingua portuguesa',
  'legislacao especifica': 'legislacao especifica',
  'nocoes de primeiros socorros': 'nocoes de primeiros socorros',
};

const CANONICAL_DISCIPLINE_META: Record<
  string,
  { id: string; name: string; color: PastelTheme; weight: number }
> = {
  'direito administrativo': {
    id: 'sub_adm',
    name: 'Direito Administrativo',
    color: 'lavender',
    weight: 5,
  },
  'direito constitucional': {
    id: 'sub_const',
    name: 'Direito Constitucional',
    color: 'pink',
    weight: 5,
  },
  'direito civil': {
    id: 'sub_civil',
    name: 'Direito Civil',
    color: 'butter',
    weight: 4,
  },
  'direito processual civil': {
    id: 'sub_proc_civil',
    name: 'Direito Processual Civil',
    color: 'mint',
    weight: 5,
  },
  'direito penal': {
    id: 'sub_penal',
    name: 'Direito Penal',
    color: 'peach',
    weight: 4,
  },
  'direito processual penal': {
    id: 'sub_proc_penal',
    name: 'Direito Processual Penal',
    color: 'peach',
    weight: 3,
  },
  'direito do trabalho': {
    id: 'sub_trabalho',
    name: 'Direito do Trabalho',
    color: 'mint',
    weight: 3,
  },
  'direito processual do trabalho': {
    id: 'sub_proc_trabalho',
    name: 'Direito Processual do Trabalho',
    color: 'mint',
    weight: 2,
  },
  'direito tributario': {
    id: 'sub_tributario',
    name: 'Direito Tributário',
    color: 'butter',
    weight: 3,
  },
  'direito financeiro': {
    id: 'sub_financeiro',
    name: 'Direito Financeiro',
    color: 'lavender',
    weight: 4,
  },
  'direito digital': {
    id: 'sub_digital',
    name: 'Direito Digital',
    color: 'pink',
    weight: 3,
  },
  'direito ambiental': {
    id: 'sub_ambiental',
    name: 'Direito Ambiental',
    color: 'mint',
    weight: 2,
  },
  'direito previdenciario': {
    id: 'sub_previdenciario',
    name: 'Direito Previdenciário',
    color: 'butter',
    weight: 2,
  },
  'lingua portuguesa': {
    id: 'sub_portugues',
    name: 'Língua Portuguesa',
    color: 'pink',
    weight: 4,
  },
  'legislacao especifica': {
    id: 'sub_leg_especifica',
    name: 'Legislação Específica',
    color: 'lavender',
    weight: 4,
  },
  'nocoes de primeiros socorros': {
    id: 'sub_primeiros_socorros',
    name: 'Noções de Primeiros Socorros',
    color: 'peach',
    weight: 2,
  },
};

function getCanonicalDisciplineKey(name: string): string {
  const n = normalizeTextKey(name);
  return DISCIPLINE_EQUIVALENCE[n] ?? n;
}

function findMatchingSubject(subjects: Subject[], rawName: string): Subject | undefined {
  const targetKey = getCanonicalDisciplineKey(rawName);
  return subjects.find((s) => getCanonicalDisciplineKey(s.name) === targetKey);
}

interface ResolvedTopicMapping {
  primaryTitle: string | null;
  extraTitles: string[];
  complementaryNotes?: string;
  leiArticles?: string;
}

function resolveTopicAndNotes(
  disciplineCanonicalKey: string,
  rawContent: string | null
): ResolvedTopicMapping {
  if (!rawContent || !rawContent.trim()) {
    return { primaryTitle: null, extraTitles: [] };
  }

  const trimmed = rawContent.trim();
  const norm = normalizeTextKey(trimmed);

  // Direito Penal
  if (disciplineCanonicalKey === 'direito penal') {
    if (norm === 'teoria do crime e erro de tipo') {
      return {
        primaryTitle: '1. Teoria do Crime: Tipicidade, Ilicitude e Culpabilidade',
        extraTitles: [],
        complementaryNotes: 'Inclui Erro de Tipo.',
      };
    }
    if (norm === 'teoria do crime' || norm === 'ilicitude e culpabilidade') {
      return {
        primaryTitle: '1. Teoria do Crime: Tipicidade, Ilicitude e Culpabilidade',
        extraTitles: [],
      };
    }
    if (norm === 'crime, elementos e classificacoes. concurso de pessoas') {
      return {
        primaryTitle: '1. Teoria do Crime: Tipicidade, Ilicitude e Culpabilidade',
        extraTitles: ['2. Dosimetria da Pena e Concurso de Pessoas'],
      };
    }
    if (norm === 'aplicacao da lei penal e teoria do crime') {
      return {
        primaryTitle: 'Princípios, Fontes e Aplicação da Lei Penal',
        extraTitles: ['1. Teoria do Crime: Tipicidade, Ilicitude e Culpabilidade'],
      };
    }
    if (norm === 'teoria geral da pens') {
      return {
        primaryTitle: 'Teoria Geral da Pena',
        extraTitles: [],
      };
    }
    if (norm === 'acao penal') {
      return {
        primaryTitle: 'Ação Penal',
        extraTitles: [],
      };
    }
    if (norm === 'aplicacao da lei penal ate o art. 12 do cp') {
      return {
        primaryTitle: 'Princípios, Fontes e Aplicação da Lei Penal',
        extraTitles: [],
        complementaryNotes: 'Leitura da lei até o art. 12 do CP.',
        leiArticles: 'Arts. 1º a 12 do Código Penal',
      };
    }
    if (norm === 'iniciei principios, rever') {
      return {
        primaryTitle: 'Princípios, Fontes e Aplicação da Lei Penal',
        extraTitles: [],
        complementaryNotes: 'Iniciou princípios; conteúdo marcado para retomada/revisão.',
      };
    }
    if (norm.startsWith('principios, fontes')) {
      return {
        primaryTitle: 'Princípios, Fontes e Aplicação da Lei Penal',
        extraTitles: [],
      };
    }
  }

  // Direito Constitucional
  if (disciplineCanonicalKey === 'direito constitucional') {
    if (norm === 'organizacao dos poderes, executivo e judiciario ate art. 96') {
      return {
        primaryTitle: '4. Organização dos Poderes e Processo Legislativo',
        extraTitles: [],
        complementaryNotes: 'Executivo e Judiciário: leitura até o art. 96 da CF/88.',
        leiArticles: 'CF/88 até art. 96',
      };
    }
    if (norm === 'organizacao dos poderes parei no art 96') {
      return {
        primaryTitle: '4. Organização dos Poderes e Processo Legislativo',
        extraTitles: [],
        complementaryNotes: 'Ponto de parada: art. 96 da CF/88.',
        leiArticles: 'CF/88 até art. 96',
      };
    }
    if (norm === 'poder judiciario') {
      return {
        primaryTitle: '4. Organização dos Poderes e Processo Legislativo',
        extraTitles: [],
        complementaryNotes: 'Foco em Poder Judiciário.',
      };
    }
    if (norm === 'controle de constitucionalidade') {
      return {
        primaryTitle: '3. Controle de Constitucionalidade (ADI, ADC, ADPF)',
        extraTitles: [],
      };
    }
    if (
      norm === 'remedios constitucionais' ||
      norm === 'direitos sociais' ||
      norm === 'direitos e garantias fundamentais e direitos sociais'
    ) {
      return {
        primaryTitle: '2. Direitos e Garantias Fundamentais (Art. 5º e Remédios)',
        extraTitles: [],
      };
    }
    if (
      norm === 'poder constituinte' ||
      norm === 'poder constituinte originario, derivado e difuso'
    ) {
      return {
        primaryTitle: '1. Poder Constituinte e Mutação Constitucional',
        extraTitles: [],
      };
    }
    if (norm === 'aplicabilidade das normas') {
      return {
        primaryTitle: 'Aplicabilidade das Normas Constitucionais',
        extraTitles: [],
      };
    }
    if (norm === 'nacionalidade, partidos politicos e iniciei a parte de organizacao do estado') {
      return {
        primaryTitle: 'Organização do Estado, Nacionalidade e Partidos Políticos',
        extraTitles: [],
        complementaryNotes: 'Iniciou a parte de Organização do Estado.',
      };
    }
    if (
      norm === 'organizacao do estado' ||
      norm === 'organizacao politica administrativa'
    ) {
      return {
        primaryTitle: 'Organização do Estado, Nacionalidade e Partidos Políticos',
        extraTitles: [],
      };
    }
    if (norm === 'organizacao politica administrativa e administracao publica') {
      return {
        primaryTitle: 'Organização do Estado, Nacionalidade e Partidos Políticos',
        extraTitles: ['Administração Pública e Poder Executivo'],
      };
    }
    if (
      norm === 'administracao publica' ||
      norm.startsWith('administracao publica, servidor publico')
    ) {
      return {
        primaryTitle: 'Administração Pública e Poder Executivo',
        extraTitles: [],
      };
    }
    if (norm === 'funcoes essenciais a justica') {
      return {
        primaryTitle: 'Funções Essenciais à Justiça',
        extraTitles: [],
      };
    }
    if (norm === 'conceitos iniciais e direito do trabalho constitucional') {
      return {
        primaryTitle: 'Conceitos Iniciais e Direito do Trabalho Constitucional',
        extraTitles: [],
      };
    }
  }

  // Direito Administrativo
  if (disciplineCanonicalKey === 'direito administrativo') {
    if (norm === 'licitacoes') {
      return {
        primaryTitle: '2. Nova Lei de Licitações e Contratos (Lei 14.133/2021)',
        extraTitles: [],
      };
    }
    if (norm.startsWith('lei de improbidade administrativa')) {
      return {
        primaryTitle: '3. Improbidade Administrativa (Lei 8.429/92 atualizada pela 14.230/21)',
        extraTitles: [],
        complementaryNotes: 'Inclui alterações recentes e entendimento do STF.',
      };
    }
    if (norm === 'introducao principios e adm publica' || norm === 'parte introdutoria livro') {
      return {
        primaryTitle: '1. Regime Jurídico Administrativo e Princípios (LIMPE)',
        extraTitles: [],
        complementaryNotes: norm === 'parte introdutoria livro' ? 'Leitura da parte introdutória do livro.' : undefined,
      };
    }
    if (norm === 'lei 8.112 ate art. 60') {
      return {
        primaryTitle: 'Lei 8.112/1990 (Regime Jurídico dos Servidores)',
        extraTitles: [],
        complementaryNotes: 'Leitura da Lei 8.112/1990 até o art. 60.',
        leiArticles: 'Lei 8.112/1990 até art. 60',
      };
    }
    if (norm === 'atos administrativos' || norm === 'poderes e atos administrativos') {
      return {
        primaryTitle: 'Poderes e Atos Administrativos',
        extraTitles: [],
      };
    }
    if (norm.startsWith('poderes administrativos, abuso de poder')) {
      return {
        primaryTitle: 'Poderes e Atos Administrativos',
        extraTitles: ['Organização Administrativa e Administração Indireta'],
      };
    }
    if (
      norm === 'organizacao administrativa' ||
      norm === 'administracao indireta' ||
      norm.startsWith('descentralizacao e desconcentracao')
    ) {
      return {
        primaryTitle: 'Organização Administrativa e Administração Indireta',
        extraTitles: [],
      };
    }
    if (norm.startsWith('agencias reguladoras')) {
      return {
        primaryTitle: 'Agências Reguladoras, Executivas e Terceiro Setor',
        extraTitles: [],
      };
    }
    if (norm.startsWith('lei do processo administrativo')) {
      return {
        primaryTitle: 'Processo Administrativo (Lei 9.784/99 e DF)',
        extraTitles: [],
        leiArticles: 'Lei 9.784/1999',
      };
    }
    if (norm === 'controle da administracao publica') {
      return {
        primaryTitle: 'Controle da Administração Pública',
        extraTitles: [],
      };
    }
    if (norm === 'lai e lgpd') {
      return {
        primaryTitle: 'Lei de Acesso à Informação (LAI) e LGPD',
        extraTitles: [],
      };
    }
  }

  // Direito Civil
  if (disciplineCanonicalKey === 'direito civil') {
    if (norm === 'obrigacoes e adimplemento' || norm === 'obrigacoes') {
      return {
        primaryTitle: 'Obrigações e Adimplemento',
        extraTitles: [],
      };
    }
    if (
      norm === 'fatos juridicos' ||
      norm === 'fatos juridicos, prescricao e decadencia' ||
      norm === 'prescricao e decadencia e provas'
    ) {
      return {
        primaryTitle: '1. Negócio Jurídico, Prescrição e Decadência',
        extraTitles: [],
      };
    }
    if (norm === 'fatos juridicos todo o conteudo do cc') {
      return {
        primaryTitle: '1. Negócio Jurídico, Prescrição e Decadência',
        extraTitles: [],
        complementaryNotes: 'Leitura completa de Fatos Jurídicos no Código Civil.',
      };
    }
    if (norm.startsWith('contratos e responsabilidade civil')) {
      return {
        primaryTitle: '2. Teoria Geral dos Contratos e Responsabilidade Civil',
        extraTitles: [],
        complementaryNotes:
          'Leitura de compra e venda, prestação de serviços e integralidade da parte de responsabilidade civil.',
      };
    }
    if (norm === 'contratos e vi sobre locacao') {
      return {
        primaryTitle: '2. Teoria Geral dos Contratos e Responsabilidade Civil',
        extraTitles: [],
        complementaryNotes: 'Inclui estudo sobre contrato de locação.',
      };
    }
    if (norm === 'pessoas juridicas' || norm.startsWith('direitos de personalidade')) {
      return {
        primaryTitle: 'Personalidade, Capacidade e Pessoas Jurídicas',
        extraTitles: [],
      };
    }
    if (norm === 'lindb') {
      return {
        primaryTitle: 'Lei de Introdução às Normas do Direito Brasileiro (LINDB)',
        extraTitles: [],
      };
    }
    if (norm === 'introducao') {
      return {
        primaryTitle: 'Introdução ao Direito Civil',
        extraTitles: [],
      };
    }
  }

  // Direito Processual Civil
  if (disciplineCanonicalKey === 'direito processual civil') {
    if (norm.startsWith('tutela provisoria')) {
      return {
        primaryTitle: '1. Tutelas Provisórias (Urgência e Evidência)',
        extraTitles: [],
        complementaryNotes:
          'Tutela provisória, formação, suspensão e extinção do processo e procedimento comum até o art. 368 do CPC.',
        leiArticles: 'CPC até art. 368',
      };
    }
    if (
      norm === 'litisconsorcio - intervencao de terceiro - juiz' ||
      norm === 'partes, procuradores, litisconsorcio, intervencao de terceiros' ||
      norm === 'partes'
    ) {
      return {
        primaryTitle: 'Partes, Procuradores, Litisconsórcio e Intervenção de Terceiros',
        extraTitles: [],
      };
    }
    if (norm === 'atos processuais, litisconsorcio, preliminares, merito e afins') {
      return {
        primaryTitle: 'Atos Processuais',
        extraTitles: ['Partes, Procuradores, Litisconsórcio e Intervenção de Terceiros'],
        complementaryNotes: 'Inclui preliminares, mérito e afins.',
      };
    }
    if (norm === 'atos processuais') {
      return {
        primaryTitle: 'Atos Processuais',
        extraTitles: [],
      };
    }
    if (norm === 'cooperacao judiciaria e competencias') {
      return {
        primaryTitle: 'Cooperação Judiciária e Competências',
        extraTitles: [],
      };
    }
    if (norm === 'introducao e principios' || norm === 'jurisdicao') {
      return {
        primaryTitle: 'Normas Fundamentais, Jurisdição e Competência',
        extraTitles: [],
      };
    }
    if (norm === 'ate art 41 cpc') {
      return {
        primaryTitle: 'Normas Fundamentais, Jurisdição e Competência',
        extraTitles: [],
        complementaryNotes: 'Leitura do Código de Processo Civil até o art. 41.',
        leiArticles: 'CPC até art. 41',
      };
    }
  }

  // Direito Processual Penal
  if (disciplineCanonicalKey === 'direito processual penal') {
    if (norm === 'acao penal') {
      return { primaryTitle: 'Ação Penal', extraTitles: [] };
    }
    if (norm === 'inquerito penal') {
      return { primaryTitle: 'Inquérito Policial', extraTitles: [] };
    }
    if (norm === 'aplicacao da lei processual ate art. 3°' || norm === 'aplicacao da lei processual ate art. 3') {
      return {
        primaryTitle: 'Princípios, Fontes, Sistemas e Aplicação da Lei Processual Penal',
        extraTitles: [],
        complementaryNotes: 'Leitura da lei processual até o art. 3º do CPP.',
        leiArticles: 'CPP até art. 3º',
      };
    }
    if (
      norm.startsWith('principios') ||
      norm === 'parte introdutoria'
    ) {
      return {
        primaryTitle: 'Princípios, Fontes, Sistemas e Aplicação da Lei Processual Penal',
        extraTitles: [],
      };
    }
  }

  // Direito Digital
  if (disciplineCanonicalKey === 'direito digital') {
    if (norm === 'lgpd revisao') {
      return {
        primaryTitle: 'Lei Geral de Proteção de Dados (LGPD)',
        extraTitles: [],
        complementaryNotes: 'Sessão focada em revisão da LGPD.',
      };
    }
    if (norm === 'lgpd ate art. 40') {
      return {
        primaryTitle: 'Lei Geral de Proteção de Dados (LGPD)',
        extraTitles: [],
        complementaryNotes: 'Leitura da LGPD até o art. 40.',
        leiArticles: 'LGPD (Lei 13.709/2018) até art. 40',
      };
    }
  }

  // Língua Portuguesa
  if (disciplineCanonicalKey === 'lingua portuguesa') {
    if (norm.startsWith('fonetica')) {
      return { primaryTitle: 'Fonética e Fonologia', extraTitles: [] };
    }
    if (
      norm === 'interpretacao e tipos textuais' ||
      norm === 'interpretacao de texto e textualidadr' ||
      norm === 'significacao das palavras e interpretacao de texto'
    ) {
      return { primaryTitle: 'Interpretação de Textos e Semântica', extraTitles: [] };
    }
    if (norm === 'periodo composto') {
      return { primaryTitle: 'Sintaxe do Período Composto', extraTitles: [] };
    }
    if (norm.startsWith('sintaxe - sujeito')) {
      return {
        primaryTitle: 'Sintaxe: Sujeito',
        extraTitles: [],
        complementaryNotes: 'Aulas do Prof. Elias (aulas 14 a 18).',
      };
    }
    if (norm === 'sintaxe - predicado') {
      return { primaryTitle: 'Sintaxe: Predicado', extraTitles: [] };
    }
    if (norm.startsWith('sintaxe - adj adnominal')) {
      return {
        primaryTitle: 'Sintaxe: Adjunto Adnominal e Complemento Nominal',
        extraTitles: [],
      };
    }
  }

  // Direito Tributário
  if (disciplineCanonicalKey === 'direito tributario') {
    if (norm.startsWith('cobceitos iniciais') || norm === 'nocoes introdutorias') {
      return {
        primaryTitle: 'Conceitos Iniciais, Espécies Tributárias e Fato Gerador',
        extraTitles: [],
      };
    }
  }

  // Direito Financeiro
  if (disciplineCanonicalKey === 'direito financeiro') {
    if (norm === 'receita e despesa') {
      return { primaryTitle: 'Receita e Despesa Pública', extraTitles: [] };
    }
    if (norm === 'ppa' || norm === 'ppa, ldo e loa') {
      return { primaryTitle: 'Orçamento Público: PPA, LDO e LOA', extraTitles: [] };
    }
    if (norm.startsWith('revisao de principios')) {
      return {
        primaryTitle: 'Princípios, Funções e Ciclo Orçamentário',
        extraTitles: [],
        complementaryNotes: 'Sessão de revisão de princípios, tipos, funções e ciclo orçamentário.',
      };
    }
    if (norm === 'conceitos, principios' || norm === 'conceitos, funcoes e modelos') {
      return { primaryTitle: 'Princípios, Funções e Ciclo Orçamentário', extraTitles: [] };
    }
  }

  // Direito do Trabalho
  if (disciplineCanonicalKey === 'direito do trabalho') {
    if (norm === 'trabalho intermitente') {
      return { primaryTitle: 'Trabalho Intermitente e Modalidades Contratuais', extraTitles: [] };
    }
    if (norm === 'relacao de emprego x de trabalho') {
      return { primaryTitle: 'Relação de Trabalho e Relação de Emprego', extraTitles: [] };
    }
    if (norm.startsWith('fontes, principios')) {
      return {
        primaryTitle: 'Fontes, Princípios e Estrutura da Justiça do Trabalho',
        extraTitles: [],
        complementaryNotes: 'Inclui arts. 1º a 10 da CLT.',
        leiArticles: 'Arts. 1º a 10 da CLT',
      };
    }
  }

  // Direito Processual do Trabalho
  if (disciplineCanonicalKey === 'direito processual do trabalho') {
    if (norm === 'partes') {
      return { primaryTitle: 'Partes e Procuradores no Processo do Trabalho', extraTitles: [] };
    }
  }

  // Direito Ambiental
  if (disciplineCanonicalKey === 'direito ambiental') {
    if (norm.startsWith('direito ambiental constitucional')) {
      return {
        primaryTitle: 'Direito Ambiental Constitucional e Competências',
        extraTitles: [],
      };
    }
  }

  // Direito Previdenciário
  if (disciplineCanonicalKey === 'direito previdenciario') {
    if (norm.startsWith('origem e contexto historico')) {
      return {
        primaryTitle: 'Origem e Contexto Histórico da Seguridade Social',
        extraTitles: [],
      };
    }
  }

  // Legislação Específica
  if (disciplineCanonicalKey === 'legislacao especifica') {
    if (norm === 'plano distrital de politicas para mulheres') {
      return { primaryTitle: 'Plano Distrital de Políticas para Mulheres (PDPM)', extraTitles: [] };
    }
    if (norm.startsWith('politica nacional de enfrentamento')) {
      return {
        primaryTitle: 'Política Nacional de Enfrentamento à Violência contra a Mulher',
        extraTitles: [],
      };
    }
    if (norm === 'maria da penha + questoes') {
      return {
        primaryTitle: 'Lei Maria da Penha (Lei 11.340/2006)',
        extraTitles: [],
        complementaryNotes: 'Estudo combinado com resolução de questões.',
      };
    }
    if (norm === 'politica nacional do idoso' || norm === 'estatuto da pessoa idosa') {
      return { primaryTitle: 'Estatuto e Política Nacional da Pessoa Idosa', extraTitles: [] };
    }
    if (norm === 'sinase') {
      return { primaryTitle: 'SINASE (Sistema Nacional de Atendimento Socioeducativo)', extraTitles: [] };
    }
    if (norm === 'eca digital' || norm === 'eca digital e eca') {
      return { primaryTitle: 'ECA e ECA Digital', extraTitles: [] };
    }
    if (norm.startsWith('cadunico')) {
      return { primaryTitle: 'CadÚnico, Programas Sociais e MROSC', extraTitles: [] };
    }
    if (norm.startsWith('nob sus')) {
      return {
        primaryTitle: 'NOB/SUAS e Tipificação Nacional de Serviços Socioassistenciais',
        extraTitles: [],
      };
    }
    if (norm.startsWith('loas')) {
      return { primaryTitle: 'LOAS, PNAS e Serviços Socioassistenciais', extraTitles: [] };
    }
    if (norm.startsWith('lodf')) {
      return {
        primaryTitle: 'Lei Orgânica do Distrito Federal (LODF)',
        extraTitles: [],
        complementaryNotes: 'Leitura da LODF até o art. 270.',
        leiArticles: 'LODF até art. 270',
      };
    }
    if (norm === 'conhecimentos do df finalizei') {
      return {
        primaryTitle: 'Conhecimentos do Distrito Federal',
        extraTitles: [],
        complementaryNotes: 'Conteúdo expressamente indicado como finalizado no registro original.',
      };
    }
    if (norm === 'conhecimentos do df via ate geografia iii') {
      return {
        primaryTitle: 'Conhecimentos do Distrito Federal',
        extraTitles: [],
        complementaryNotes: 'Videoaula assistida até Geografia III.',
      };
    }
    if (norm.startsWith('direitos sociais e violacoes')) {
      return {
        primaryTitle: 'Direitos Sociais e Violações de Vulnerabilidades',
        extraTitles: [],
        complementaryNotes:
          'Leitura do Plano Nacional para População em Situação de Rua, Política Nacional de Trabalho Digno e Cidadania para População de Rua, PDF Estratégia aula 08 + 16 questões mencionadas.',
      };
    }
    if (norm.startsWith('cartao gas e beneficios eventuais')) {
      return {
        primaryTitle: 'Benefícios Eventuais do DF e Cartão Gás',
        extraTitles: [],
        complementaryNotes:
          'Leitura da Lei 6.938/21, Lei 5.165/13 e Decretos 42.376/21 e 35.191/14.',
        leiArticles: 'Leis DF 6.938/21 e 5.165/13; Decretos 42.376/21 e 35.191/14',
      };
    }
  }

  return { primaryTitle: trimmed, extraTitles: [] };
}

function resolveRelatedSubjects(
  rawContent: string | null,
  subjects: Subject[]
): string[] {
  if (!rawContent || !rawContent.trim()) return [];
  const norm = normalizeTextKey(rawContent);
  const matchedIds = new Set<string>();

  const addByKey = (canonicalKey: string) => {
    const found = findMatchingSubject(subjects, canonicalKey);
    if (found) matchedIds.add(found.id);
  };

  if (norm.includes('administrativo')) addByKey('direito administrativo');
  if (norm.includes('constitucional')) addByKey('direito constitucional');
  if (norm.includes('processo civil') || norm.includes('processual civil')) {
    addByKey('direito processual civil');
  }
  if (norm.includes('civil') && !norm.includes('processo civil') && !norm.includes('processual civil')) {
    addByKey('direito civil');
  } else if (norm.includes('direito civil')) {
    addByKey('direito civil');
  }
  if (norm.includes('processo penal') || norm.includes('processual penal')) {
    addByKey('direito processual penal');
  }
  if (norm.includes('penal') && !norm.replace(/processo penal|processual penal/g, '').trim().length) {
    // only processual penal
  } else if (norm.includes('penal')) {
    addByKey('direito penal');
  }
  if (norm.includes('trabalho') || norm.includes('trbalho')) addByKey('direito do trabalho');
  if (norm.includes('tributario')) addByKey('direito tributario');
  if (norm.includes('financeiro')) addByKey('direito financeiro');
  if (norm.includes('portuguesa')) addByKey('lingua portuguesa');
  if (norm.includes('lgpd')) addByKey('direito digital');
  if (
    norm.includes('eca') ||
    norm.includes('maria da penha') ||
    norm.includes('df') ||
    norm.includes('pdpm') ||
    norm.includes('assistencia social') ||
    norm.includes('suas')
  ) {
    addByKey('legislacao especifica');
  }
  if (norm === 'lai') {
    addByKey('direito administrativo');
  }

  return Array.from(matchedIds);
}

function parseCSVLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

export function parseStudyHistoryInput(
  rawContent: string,
  hintFormat?: 'json' | 'csv'
): { rows: RawStudyHistoryRow[]; parseErrors: string[] } {
  const cleaned = rawContent.replace(/^\uFEFF/, '').trim();
  const parseErrors: string[] = [];

  if (!cleaned) {
    return { rows: [], parseErrors: ['Arquivo ou conteúdo vazio.'] };
  }

  const looksJson = hintFormat === 'json' || cleaned.startsWith('{') || cleaned.startsWith('[');
  if (looksJson) {
    try {
      const parsed = JSON.parse(cleaned) as
        | { atividades?: unknown[] }
        | unknown[];
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.atividades)
          ? parsed.atividades
          : null;
      if (!list) {
        return { rows: [], parseErrors: ['JSON inválido: propriedade "atividades" não encontrada.'] };
      }

      const rows: RawStudyHistoryRow[] = [];
      list.forEach((item, idx) => {
        if (!item || typeof item !== 'object') {
          parseErrors.push(`Registro #${idx + 1} inválido.`);
          return;
        }
        const r = item as Record<string, unknown>;
        const idOrigem = String(r.id_origem ?? '').trim();
        const data = String(r.data ?? '').trim();
        const horario = String(r.horario_registrado ?? '').trim() || '00:00';
        const duracao = Number(r.duracao_segundos);
        const modalidade = String(r.modalidade ?? '').trim().toLowerCase() as StudyModality;

        if (!idOrigem || !/^\d{4}-\d{2}-\d{2}$/.test(data) || !Number.isFinite(duracao) || duracao < 0) {
          parseErrors.push(`Registro #${idx + 1} (${idOrigem || 'sem id'}) com campos inválidos.`);
          return;
        }
        if (!['estudo', 'questoes', 'revisao', 'discursiva'].includes(modalidade)) {
          parseErrors.push(`Registro ${idOrigem} com modalidade inválida: ${modalidade}.`);
          return;
        }

        rows.push({
          id_origem: idOrigem,
          data,
          horario_registrado: horario,
          duracao_segundos: Math.round(duracao),
          modalidade,
          disciplina: r.disciplina ? String(r.disciplina).trim() : null,
          conteudo_original: r.conteudo_original ? String(r.conteudo_original).trim() : null,
          categoria_original: String(r.categoria_original ?? '').trim() || 'Geral',
          registro_original: String(r.registro_original ?? '').trim(),
        });
      });

      return { rows, parseErrors };
    } catch {
      return { rows: [], parseErrors: ['Falha ao interpretar o JSON fornecido.'] };
    }
  }

  // CSV parsing
  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return { rows: [], parseErrors: ['CSV sem linhas de dados.'] };
  }
  const delimiter = lines[0].includes(';') ? ';' : ',';
  const headers = parseCSVLine(lines[0], delimiter).map((h) => h.trim());
  const rows: RawStudyHistoryRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCSVLine(lines[i], delimiter);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = (cols[idx] ?? '').trim();
    });

    const idOrigem = obj.id_origem ?? '';
    const data = obj.data ?? '';
    const horario = obj.horario_registrado || '00:00';
    const duracao = Number(obj.duracao_segundos);
    const modalidade = (obj.modalidade || '').toLowerCase() as StudyModality;

    if (!idOrigem || !/^\d{4}-\d{2}-\d{2}$/.test(data) || !Number.isFinite(duracao) || duracao < 0) {
      parseErrors.push(`Linha ${i + 1} (${idOrigem || 'sem id'}) com data ou duração inválida.`);
      continue;
    }
    if (!['estudo', 'questoes', 'revisao', 'discursiva'].includes(modalidade)) {
      parseErrors.push(`Linha ${i + 1} (${idOrigem}) com modalidade inválida.`);
      continue;
    }

    rows.push({
      id_origem: idOrigem,
      data,
      horario_registrado: horario,
      duracao_segundos: Math.round(duracao),
      modalidade,
      disciplina: obj.disciplina ? obj.disciplina : null,
      conteudo_original: obj.conteudo_original ? obj.conteudo_original : null,
      categoria_original: obj.categoria_original || 'Geral',
      registro_original: obj.registro_original || '',
    });
  }

  return { rows, parseErrors };
}

function findMatchingTopic(topics: Topic[], canonicalTitle: string): Topic | undefined {
  const target = normalizeTextKey(canonicalTitle).replace(/^\d+\.\s*/, '');
  return topics.find((t) => {
    const tNorm = normalizeTextKey(t.title).replace(/^\d+\.\s*/, '');
    return tNorm === target || normalizeTextKey(t.title) === normalizeTextKey(canonicalTitle);
  });
}

export function importStudyHistoryIntoWorkspace(
  workspace: WorkspaceState,
  rows: RawStudyHistoryRow[],
  options?: { batchId?: string; sourceFileName?: string }
): { workspace: WorkspaceState; report: StudyImportBatchReport } {
  const importedAt = new Date().toISOString();
  const batchId = options?.batchId || `lote_${Date.now()}`;
  const sourceFileName = options?.sourceFileName || 'historico_estudos';

  const existingSessions = [...(workspace.studySessions ?? [])];
  const existingOriginIds = new Set(
    existingSessions.map((s) => s.originId).filter((id): id is string => Boolean(id))
  );

  // Clone subjects deeply enough to mutate safely
  const nextSubjects: Subject[] = workspace.subjects.map((sub) => ({
    ...sub,
    topics: sub.topics.map((t) => ({
      ...t,
      errorNotebook: { ...t.errorNotebook },
      srs: { ...t.srs, history: [...t.srs.history] },
    })),
  }));

  const initialExistingSubjectIds = new Set(workspace.subjects.map((s) => s.id));
  const initialExistingTopicIds = new Set(
    workspace.subjects.flatMap((s) => s.topics.map((t) => t.id))
  );

  const reusedSubjectIds = new Set<string>();
  const createdSubjectIds: string[] = [];
  const associatedTopicIds = new Set<string>();
  const createdTopicIds: string[] = [];
  const errors: string[] = [];

  const ensureSubjectByName = (rawName: string): Subject => {
    const canonicalKey = getCanonicalDisciplineKey(rawName);
    const existing = findMatchingSubject(nextSubjects, rawName);
    if (existing) {
      if (initialExistingSubjectIds.has(existing.id)) {
        reusedSubjectIds.add(existing.id);
      }
      return existing;
    }

    const meta = CANONICAL_DISCIPLINE_META[canonicalKey];
    const newSub: Subject = {
      id: meta?.id || `sub_${canonicalKey.replace(/[^a-z0-9]+/g, '_')}`,
      name: meta?.name || rawName.trim(),
      color: meta?.color || PASTEL_ORDER[nextSubjects.length % PASTEL_ORDER.length],
      weight: meta?.weight ?? 3,
      difficulty: 'media',
      topics: [],
    };
    nextSubjects.push(newSub);
    createdSubjectIds.push(newSub.id);
    return newSub;
  };

  const ensureTopicInSubject = (
    subject: Subject,
    canonicalTitle: string,
    activityDate: string,
    notes?: string,
    leiArticles?: string
  ): Topic => {
    const existing = findMatchingTopic(subject.topics, canonicalTitle);
    if (existing) {
      if (initialExistingTopicIds.has(existing.id)) {
        associatedTopicIds.add(existing.id);
      }
      if (existing.status === 'nao_iniciado') {
        existing.status = 'em_andamento';
      }
      if (!existing.dataInicio || activityDate < existing.dataInicio) {
        existing.dataInicio = activityDate;
      }
      if (notes && !existing.errorNotebook.notes.includes(notes)) {
        existing.errorNotebook.notes = existing.errorNotebook.notes
          ? `${existing.errorNotebook.notes}\n• ${notes}`
          : notes;
      }
      if (leiArticles && !existing.errorNotebook.leiArticles.includes(leiArticles)) {
        existing.errorNotebook.leiArticles = existing.errorNotebook.leiArticles
          ? `${existing.errorNotebook.leiArticles}; ${leiArticles}`
          : leiArticles;
      }
      return existing;
    }

    const newTopic = createTopicFromScratch(canonicalTitle);
    newTopic.id = `top_imp_${subject.id}_${subject.topics.length + 1}_${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    newTopic.status = 'em_andamento';
    newTopic.dataInicio = activityDate;
    if (notes) newTopic.errorNotebook.notes = notes;
    if (leiArticles) newTopic.errorNotebook.leiArticles = leiArticles;

    subject.topics.push(newTopic);
    createdTopicIds.push(newTopic.id);
    return newTopic;
  };

  // Pre-register all 16 official subjects only if referenced or check existing,
  // and resolve multi-subject links against all available subjects.
  let importedCount = 0;
  let skippedDuplicatesCount = 0;
  let unspecifiedContentCount = 0;
  let importedSeconds = 0;
  let originalTotalSeconds = 0;
  const importedDatesSet = new Set<string>();
  const newSessions: StudySessionRecord[] = [];

  for (const row of rows) {
    originalTotalSeconds += row.duracao_segundos;
    if (existingOriginIds.has(row.id_origem)) {
      skippedDuplicatesCount++;
      continue;
    }
    existingOriginIds.add(row.id_origem);

    let primarySubject: Subject | undefined;
    let primaryTopic: Topic | undefined;
    const relatedTopicIds: string[] = [];
    let complementaryNotes: string | undefined;

    if (row.disciplina) {
      primarySubject = ensureSubjectByName(row.disciplina);
      const canonicalKey = getCanonicalDisciplineKey(row.disciplina);
      const resolved = resolveTopicAndNotes(canonicalKey, row.conteudo_original);
      complementaryNotes = resolved.complementaryNotes;

      if (resolved.primaryTitle) {
        primaryTopic = ensureTopicInSubject(
          primarySubject,
          resolved.primaryTitle,
          row.data,
          resolved.complementaryNotes,
          resolved.leiArticles
        );
        for (const extraTitle of resolved.extraTitles) {
          const extraTop = ensureTopicInSubject(primarySubject, extraTitle, row.data);
          if (extraTop.id !== primaryTopic.id) {
            relatedTopicIds.push(extraTop.id);
          }
        }
      } else {
        unspecifiedContentCount++;
      }
    } else if (!row.conteudo_original) {
      unspecifiedContentCount++;
    }

    const relatedSubjectIds = primarySubject
      ? [primarySubject.id]
      : resolveRelatedSubjects(row.conteudo_original, nextSubjects);

    const session: StudySessionRecord = {
      id: `imp_${row.id_origem}`,
      originId: row.id_origem,
      importBatchId: batchId,
      importedAt,
      date: row.data,
      recordedTime: row.horario_registrado || '00:00',
      durationSeconds: row.duracao_segundos,
      modality: row.modalidade,
      subjectId: primarySubject?.id,
      relatedSubjectIds: relatedSubjectIds.length > 0 ? relatedSubjectIds : undefined,
      topicId: primaryTopic?.id,
      relatedTopicIds: relatedTopicIds.length > 0 ? relatedTopicIds : undefined,
      originalSubjectName: row.disciplina,
      originalContent: row.conteudo_original,
      originalCategory: row.categoria_original,
      originalRecordText: row.registro_original,
      complementaryNotes,
      isImported: true,
    };

    newSessions.push(session);
    importedCount++;
    importedSeconds += row.duracao_segundos;
    importedDatesSet.add(row.data);
  }

  const allSessions = [...newSessions, ...existingSessions];

  const report: StudyImportBatchReport = {
    batchId,
    importedAt,
    sourceFileName,
    totalIdentified: rows.length,
    importedCount,
    skippedDuplicatesCount,
    reusedSubjectsCount: reusedSubjectIds.size,
    createdSubjectsCount: createdSubjectIds.length,
    associatedTopicsCount: associatedTopicIds.size,
    createdTopicsCount: createdTopicIds.length,
    unspecifiedContentCount,
    errors,
    importedSeconds,
    originalTotalSeconds,
    uniqueStudyDays: importedDatesSet.size,
    createdSubjectIds,
    createdTopicIds,
  };

  const migrationLog: ActivityLogEntry | null =
    importedCount > 0
      ? {
          id: `log_import_${Date.now()}`,
          timestamp: importedAt,
          category: 'sistema',
          action: 'Histórico de estudos importado',
          details: `${importedCount} atividades individuais integradas (${formatSecondsToHMS(importedSeconds)} · ${importedDatesSet.size} dias)`,
          metricLabel: `${importedCount} registros`,
          importBatchId: batchId,
        }
      : null;

  return {
    workspace: {
      ...workspace,
      subjects: nextSubjects,
      studySessions: allSessions,
      importBatches: [report, ...(workspace.importBatches ?? [])],
      activityLogs: migrationLog
        ? [migrationLog, ...(workspace.activityLogs ?? [])].slice(0, 600)
        : workspace.activityLogs,
    },
    report,
  };
}

export function rollbackStudyImportBatch(
  workspace: WorkspaceState,
  batchId: string
): { workspace: WorkspaceState; removedCount: number } {
  const targetReport = (workspace.importBatches ?? []).find((b) => b.batchId === batchId);
  const currentSessions = workspace.studySessions ?? [];
  const remainingSessions = currentSessions.filter((s) => s.importBatchId !== batchId);
  const removedCount = currentSessions.length - remainingSessions.length;

  const createdTopicSet = new Set(targetReport?.createdTopicIds ?? []);
  const createdSubjectSet = new Set(targetReport?.createdSubjectIds ?? []);

  // Only remove topics/subjects created by this batch if they have no remaining study sessions or user questions
  const usedTopicIds = new Set<string>();
  const usedSubjectIds = new Set<string>();
  for (const s of remainingSessions) {
    if (s.topicId) usedTopicIds.add(s.topicId);
    if (s.subjectId) usedSubjectIds.add(s.subjectId);
    s.relatedSubjectIds?.forEach((id) => usedSubjectIds.add(id));
    s.relatedTopicIds?.forEach((id) => usedTopicIds.add(id));
  }

  const cleanedSubjects = workspace.subjects
    .map((sub) => ({
      ...sub,
      topics: sub.topics.filter((t) => {
        if (!createdTopicSet.has(t.id)) return true;
        if (usedTopicIds.has(t.id)) return true;
        if (t.questionsTotal > 0 || t.studyMinutes > 0 || t.srs.history.length > 0) return true;
        return false;
      }),
    }))
    .filter((sub) => {
      if (!createdSubjectSet.has(sub.id)) return true;
      if (usedSubjectIds.has(sub.id)) return true;
      if (sub.topics.length > 0) return true;
      return false;
    });

  return {
    workspace: {
      ...workspace,
      subjects: cleanedSubjects,
      studySessions: remainingSessions,
      importBatches: (workspace.importBatches ?? []).filter((b) => b.batchId !== batchId),
      activityLogs: (workspace.activityLogs ?? []).filter((l) => l.importBatchId !== batchId),
    },
    removedCount,
  };
}

export function computeStudyHistoryValidation(
  sessions: StudySessionRecord[]
): StudyHistoryValidationSummary {
  const monthNames = [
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
  const modalityLabels: Record<StudyModality, string> = {
    estudo: 'Estudo por disciplina',
    questoes: 'Questões',
    revisao: 'Revisão',
    discursiva: 'Discursiva',
  };

  let totalSeconds = 0;
  const daysSet = new Set<string>();
  const monthMap = new Map<string, { sec: number; days: Set<string>; count: number }>();
  const catMap = new Map<string, { sec: number; count: number }>();
  const modMap = new Map<StudyModality, { sec: number; count: number }>([
    ['estudo', { sec: 0, count: 0 }],
    ['questoes', { sec: 0, count: 0 }],
    ['revisao', { sec: 0, count: 0 }],
    ['discursiva', { sec: 0, count: 0 }],
  ]);

  for (const s of sessions) {
    totalSeconds += s.durationSeconds;
    daysSet.add(s.date);

    const mk = s.date.slice(0, 7);
    const mEntry = monthMap.get(mk) ?? { sec: 0, days: new Set<string>(), count: 0 };
    mEntry.sec += s.durationSeconds;
    mEntry.days.add(s.date);
    mEntry.count += 1;
    monthMap.set(mk, mEntry);

    const cat = s.originalCategory || s.originalSubjectName || 'Geral';
    const cEntry = catMap.get(cat) ?? { sec: 0, count: 0 };
    cEntry.sec += s.durationSeconds;
    cEntry.count += 1;
    catMap.set(cat, cEntry);

    const modEntry = modMap.get(s.modality) ?? { sec: 0, count: 0 };
    modEntry.sec += s.durationSeconds;
    modEntry.count += 1;
    modMap.set(s.modality, modEntry);
  }

  const byMonth = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, val]) => {
      const [y, m] = monthKey.split('-').map(Number);
      const mName = monthNames[(m || 1) - 1] ?? monthKey;
      return {
        monthKey,
        label: `${mName}/${y}`,
        totalSeconds: val.sec,
        studyDays: val.days.size,
        activitiesCount: val.count,
      };
    });

  const byOriginalCategory = Array.from(catMap.entries())
    .sort((a, b) => b[1].sec - a[1].sec)
    .map(([category, val]) => ({
      category,
      totalSeconds: val.sec,
      activitiesCount: val.count,
    }));

  const byModality = (['estudo', 'questoes', 'revisao', 'discursiva'] as StudyModality[]).map(
    (modality) => {
      const val = modMap.get(modality) ?? { sec: 0, count: 0 };
      return {
        modality,
        label: modalityLabels[modality],
        totalSeconds: val.sec,
        activitiesCount: val.count,
      };
    }
  );

  return {
    totalActivities: sessions.length,
    uniqueStudyDays: daysSet.size,
    totalSeconds,
    byMonth,
    byOriginalCategory,
    byModality,
  };
}

/**
 * Strips fictional demo metrics (studyMinutes, fake questions, fake simulados) when initializing
 * an empty database for official history migration, while preserving the 6 legal disciplines,
 * syllabus structure, flashcards, planningConfig, and design settings.
 */
export function createCleanBaseFromSeed(seedWorkspace: WorkspaceState): WorkspaceState {
  return {
    ...seedWorkspace,
    streakDays: 0,
    todayQuestionsDone: 0,
    simulados: [],
    activityLogs: [],
    questionHistoryRecords: [],
    questionImportBatches: [],
    calendarEvents: seedWorkspace.calendarEvents.filter((ev) => ev.type === 'prova'),
    subjects: seedWorkspace.subjects.map((sub) => ({
      ...sub,
      topics: sub.topics.map((t) => ({
        ...t,
        status: 'nao_iniciado',
        dataInicio: null,
        dataConclusao: null,
        pillars: { doutrina: false, leiSeca: false, jurisprudencia: false },
        questionsTotal: 0,
        questionsCorrect: 0,
        studyMinutes: 0,
        srs: {
          stageIndex: 0,
          nextReviewDate: null,
          lastReviewDate: null,
          redAlert: false,
          history: [],
        },
      })),
    })),
  };
}

