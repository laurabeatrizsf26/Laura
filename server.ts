import { isPomodoroMode, type PomodoroMode } from './src/utils/pomodoroMode';
import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import type { WorkspaceState } from './src/types.ts';
import { createInitialSeedData } from './src/data/seedData.ts';
import {
  computeStudyHistoryValidation,
  createCleanBaseFromSeed,
  importStudyHistoryIntoWorkspace,
  parseStudyHistoryInput,
  rollbackStudyImportBatch,
} from './src/utils/historyMigration.ts';
import {
  computeQuestionHistoryValidation,
  importQuestionPerformanceIntoWorkspace,
  parseQuestionPerformanceInput,
  rollbackQuestionImportBatch,
} from './src/utils/questionMigration.ts';
import { DEFAULT_OWNER_USER_ID } from './src/utils/questionStats.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(__dirname, '.data');
const DB_PATH = path.join(DATA_DIR, 'laurea_db.json');

const DEFAULT_HISTORY_CSV_PATH = path.resolve(
  __dirname,
  'public/assets/aistudio/historico_estudos_2652f7e5.csv'
);
const DEFAULT_QUESTIONS_CSV_PATH = path.resolve(
  __dirname,
  'public/assets/aistudio/desempenho_questoes_138a7d1c.csv'
);

interface PomodoroSessionRecord {
  id: string;
  subjectId: string;
  subjectName: string;
  topicId?: string;
  topicTitle?: string;
  mode: PomodoroMode;
  focusMinutes: number;
  breakMinutes: number;
  completedAt: string;
  notes?: string;
}

interface DatabaseSchema {
  workspace: Record<string, unknown> | null;
  pomodoroSessions: PomodoroSessionRecord[];
  updatedAt: string;
}

// Open CORS helper for unauthenticated personal workspace sync

const syncClients = new Set<express.Response>();

function broadcastSyncEvent(eventData: Record<string, unknown>): void {
  const payload = `data: ${JSON.stringify(eventData)}\n\n`;
  for (const client of syncClients) {
    try {
      client.write(payload);
    } catch {
      syncClients.delete(client);
    }
  }
}

function ensureDatabase(): DatabaseSchema {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const seed = createInitialSeedData();
    const initial: DatabaseSchema = {
      workspace: seed.workspace as unknown as Record<string, unknown>,
      pomodoroSessions: seed.pomodoroSessions,
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    if (!parsed.workspace) {
      const seed = createInitialSeedData();
      parsed.workspace = seed.workspace as unknown as Record<string, unknown>;
      parsed.pomodoroSessions = seed.pomodoroSessions;
    }
    return {
      workspace: parsed.workspace ?? null,
      pomodoroSessions: Array.isArray(parsed.pomodoroSessions) ? parsed.pomodoroSessions : [],
      updatedAt: parsed.updatedAt ?? new Date().toISOString(),
    };
  } catch {
    const seed = createInitialSeedData();
    const fallback: DatabaseSchema = {
      workspace: seed.workspace as unknown as Record<string, unknown>,
      pomodoroSessions: seed.pomodoroSessions,
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(DB_PATH, JSON.stringify(fallback, null, 2), 'utf-8');
    return fallback;
  }
}

function writeDatabase(data: DatabaseSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, DB_PATH);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

  // Open cross-domain CORS support for unauthenticated personal workspace endpoints
  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, X-Requested-With, x-client-id, x-user-id'
    );
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'laurea-db', timestamp: new Date().toISOString() });
  });

  // Real-time Server-Sent Events stream for instant Desktop <-> Mobile sync
  app.get('/api/sync/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    syncClients.add(res);
    res.write(`data: ${JSON.stringify({ type: 'connected', timestamp: new Date().toISOString() })}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepAlive);
        syncClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      syncClients.delete(res);
    });
  });

  // Get full persisted workspace
  app.get('/api/workspace', (_req, res) => {
    const db = ensureDatabase();
    res.json({
      workspace: db.workspace,
      pomodoroSessions: db.pomodoroSessions,
      updatedAt: db.updatedAt,
    });
  });

  // Save full workspace state
  app.put('/api/workspace', (req, res) => {
    const body = req.body as {
      workspace?: Record<string, unknown>;
      pomodoroSessions?: PomodoroSessionRecord[];
    };
    if (!body || typeof body.workspace !== 'object' || body.workspace === null) {
      res.status(400).json({ error: 'Payload inválido para workspace.' });
      return;
    }
    const db = ensureDatabase();
    db.workspace = body.workspace;
    if (Array.isArray(body.pomodoroSessions)) {
      db.pomodoroSessions = body.pomodoroSessions.slice(0, 500);
    }
    db.updatedAt = new Date().toISOString();
    writeDatabase(db);
    broadcastSyncEvent({
      type: 'workspace_updated',
      workspace: db.workspace,
      pomodoroSessions: db.pomodoroSessions,
      updatedAt: db.updatedAt,
      sourceClientId: req.headers['x-client-id'] || null,
    });
    res.json({ ok: true, updatedAt: db.updatedAt });
  });

  // Get all Pomodoro sessions
  app.get('/api/pomodoro-sessions', (_req, res) => {
    const db = ensureDatabase();
    res.json({ sessions: db.pomodoroSessions });
  });

  // Log a completed Pomodoro session to the database
  app.post('/api/pomodoro-sessions', (req, res) => {
    const payload = req.body as Partial<PomodoroSessionRecord>;
    if (
      !payload ||
      typeof payload.subjectId !== 'string' ||
      typeof payload.subjectName !== 'string' ||
      typeof payload.focusMinutes !== 'number' ||
      payload.focusMinutes <= 0
    ) {
      res.status(400).json({ error: 'Dados da sessão Pomodoro inválidos.' });
      return;
    }

    const db = ensureDatabase();
    const record: PomodoroSessionRecord = {
      id: typeof payload.id === 'string' && payload.id ? payload.id : `pom_${Date.now()}`,
      subjectId: payload.subjectId,
      subjectName: payload.subjectName.slice(0, 140),
      topicId: typeof payload.topicId === 'string' ? payload.topicId : undefined,
      topicTitle: typeof payload.topicTitle === 'string' ? payload.topicTitle.slice(0, 200) : undefined,
      mode: isPomodoroMode(payload.mode) ? payload.mode : '25/5',
      focusMinutes: Math.min(240, Math.max(1, Math.round(payload.focusMinutes))),
      breakMinutes: typeof payload.breakMinutes === 'number' ? Math.round(payload.breakMinutes) : 5,
      completedAt:
        typeof payload.completedAt === 'string' ? payload.completedAt : new Date().toISOString(),
      notes: typeof payload.notes === 'string' ? payload.notes.slice(0, 1000) : undefined,
    };

    db.pomodoroSessions = [
      record,
      ...db.pomodoroSessions.filter((s) => s.id !== record.id),
    ].slice(0, 500);
    db.updatedAt = new Date().toISOString();
    writeDatabase(db);
    broadcastSyncEvent({
      type: 'workspace_updated',
      workspace: db.workspace,
      pomodoroSessions: db.pomodoroSessions,
      updatedAt: db.updatedAt,
      sourceClientId: req.headers['x-client-id'] || null,
    });

    res.status(201).json({ ok: true, session: record, totalSessions: db.pomodoroSessions.length });
  });

  // Update an existing Pomodoro session
  app.put('/api/pomodoro-sessions/:id', (req, res) => {
    const { id } = req.params;
    const payload = req.body as Partial<PomodoroSessionRecord>;
    const db = ensureDatabase();
    const idx = db.pomodoroSessions.findIndex((s) => s.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Sessão não encontrada.' });
      return;
    }
    const existing = db.pomodoroSessions[idx];
    const updated: PomodoroSessionRecord = {
      ...existing,
      subjectId: typeof payload.subjectId === 'string' ? payload.subjectId : existing.subjectId,
      subjectName: typeof payload.subjectName === 'string' ? payload.subjectName.slice(0, 140) : existing.subjectName,
      topicId: typeof payload.topicId === 'string' ? payload.topicId : existing.topicId,
      topicTitle: typeof payload.topicTitle === 'string' ? payload.topicTitle.slice(0, 200) : existing.topicTitle,
      mode: isPomodoroMode(payload.mode) ? payload.mode : existing.mode,
      focusMinutes:
        typeof payload.focusMinutes === 'number' && payload.focusMinutes > 0
          ? Math.min(360, Math.round(payload.focusMinutes))
          : existing.focusMinutes,
      notes: typeof payload.notes === 'string' ? payload.notes.slice(0, 1000) : existing.notes,
    };
    db.pomodoroSessions[idx] = updated;
    db.updatedAt = new Date().toISOString();
    writeDatabase(db);
    broadcastSyncEvent({
      type: 'workspace_updated',
      workspace: db.workspace,
      pomodoroSessions: db.pomodoroSessions,
      updatedAt: db.updatedAt,
      sourceClientId: req.headers['x-client-id'] || null,
    });
    res.json({ ok: true, session: updated });
  });

  // Delete a Pomodoro session
  app.delete('/api/pomodoro-sessions/:id', (req, res) => {
    const { id } = req.params;
    const db = ensureDatabase();
    db.pomodoroSessions = db.pomodoroSessions.filter((s) => s.id !== id);
    db.updatedAt = new Date().toISOString();
    writeDatabase(db);
    broadcastSyncEvent({
      type: 'workspace_updated',
      workspace: db.workspace,
      pomodoroSessions: db.pomodoroSessions,
      updatedAt: db.updatedAt,
      sourceClientId: req.headers['x-client-id'] || null,
    });
    res.json({ ok: true });
  });

  // Import study history (JSON or CSV) with idempotency and atomic persistence
  app.post('/api/study-history/import', (req, res) => {
    const body = req.body as {
      content?: string;
      format?: 'json' | 'csv';
      fileName?: string;
      source?: 'bundled_csv';
    };

    let rawContent = typeof body?.content === 'string' ? body.content : '';
    let format = body?.format;
    let fileName = typeof body?.fileName === 'string' && body.fileName ? body.fileName : 'historico_estudos';

    if (body?.source === 'bundled_csv') {
      if (!fs.existsSync(DEFAULT_HISTORY_CSV_PATH)) {
        res.status(404).json({ error: 'Arquivo oficial de histórico não encontrado no servidor.' });
        return;
      }
      rawContent = fs.readFileSync(DEFAULT_HISTORY_CSV_PATH, 'utf-8');
      format = 'csv';
      fileName = 'historico_estudos_2652f7e5.csv';
    }

    if (!rawContent.trim()) {
      res.status(400).json({ error: 'Conteúdo de importação vazio.' });
      return;
    }

    const { rows, parseErrors } = parseStudyHistoryInput(rawContent, format);
    if (rows.length === 0) {
      res.status(400).json({
        error: parseErrors[0] || 'Nenhum registro válido encontrado no arquivo.',
        parseErrors,
      });
      return;
    }

    const db = ensureDatabase();
    const baseWorkspace: WorkspaceState =
      db.workspace && Array.isArray((db.workspace as Partial<WorkspaceState>).subjects)
        ? (db.workspace as unknown as WorkspaceState)
        : createCleanBaseFromSeed(createInitialSeedData().workspace);

    const { workspace: updatedWorkspace, report } = importStudyHistoryIntoWorkspace(
      baseWorkspace,
      rows,
      {
        sourceFileName: fileName,
      }
    );
    report.errors = [...parseErrors, ...report.errors];

    db.workspace = updatedWorkspace as unknown as Record<string, unknown>;
    db.updatedAt = new Date().toISOString();
    writeDatabase(db);
    broadcastSyncEvent({
      type: 'workspace_updated',
      workspace: db.workspace,
      pomodoroSessions: db.pomodoroSessions,
      updatedAt: db.updatedAt,
      sourceClientId: req.headers['x-client-id'] || null,
    });

    res.json({
      ok: true,
      workspace: updatedWorkspace,
      report,
      validation: computeStudyHistoryValidation(updatedWorkspace.studySessions ?? []),
    });
  });

  // Safe rollback for a specific imported batch
  app.post('/api/study-history/rollback/:batchId', (req, res) => {
    const { batchId } = req.params;
    const db = ensureDatabase();
    if (!db.workspace || !Array.isArray((db.workspace as Partial<WorkspaceState>).subjects)) {
      res.status(404).json({ error: 'Workspace não encontrado.' });
      return;
    }

    const currentWorkspace = db.workspace as unknown as WorkspaceState;
    const { workspace: rolledBack, removedCount } = rollbackStudyImportBatch(
      currentWorkspace,
      batchId
    );

    db.workspace = rolledBack as unknown as Record<string, unknown>;
    db.updatedAt = new Date().toISOString();
    writeDatabase(db);
    broadcastSyncEvent({
      type: 'workspace_updated',
      workspace: db.workspace,
      pomodoroSessions: db.pomodoroSessions,
      updatedAt: db.updatedAt,
      sourceClientId: req.headers['x-client-id'] || null,
    });

    res.json({
      ok: true,
      removedCount,
      workspace: rolledBack,
      validation: computeStudyHistoryValidation(rolledBack.studySessions ?? []),
    });
  });

  // Validation metrics computed dynamically from stored records
  app.get('/api/study-history/validation', (_req, res) => {
    const db = ensureDatabase();
    const ws = (db.workspace as unknown as WorkspaceState | null) ?? null;
    const sessions = ws?.studySessions ?? [];
    res.json({
      ok: true,
      validation: computeStudyHistoryValidation(sessions),
      batches: ws?.importBatches ?? [],
    });
  });

  // Import consolidated question performance history (JSON or CSV) with idempotency & user isolation
  app.post('/api/question-history/import', (req, res) => {
    const body = req.body as {
      content?: string;
      format?: 'json' | 'csv';
      fileName?: string;
      source?: 'bundled_csv';
      userId?: string;
    };

    const db = ensureDatabase();
    const existingWs =
      db.workspace && Array.isArray((db.workspace as Partial<WorkspaceState>).subjects)
        ? (db.workspace as unknown as WorkspaceState)
        : null;
    const workspaceOwner = existingWs?.ownerUserId || DEFAULT_OWNER_USER_ID;
    const requestedUserId =
      (typeof req.headers['x-user-id'] === 'string' && req.headers['x-user-id'].trim()) ||
      (typeof body?.userId === 'string' && body.userId.trim()) ||
      workspaceOwner;

    let rawContent = typeof body?.content === 'string' ? body.content : '';
    let format = body?.format;
    let fileName =
      typeof body?.fileName === 'string' && body.fileName
        ? body.fileName
        : 'desempenho_questoes';

    if (body?.source === 'bundled_csv') {
      if (!fs.existsSync(DEFAULT_QUESTIONS_CSV_PATH)) {
        res.status(404).json({
          error: 'Arquivo oficial de desempenho de questões não encontrado no servidor.',
        });
        return;
      }
      rawContent = fs.readFileSync(DEFAULT_QUESTIONS_CSV_PATH, 'utf-8');
      format = 'csv';
      fileName = 'desempenho_questoes_138a7d1c.csv';
    }

    if (!rawContent.trim()) {
      res.status(400).json({ error: 'Conteúdo de importação de questões vazio.' });
      return;
    }

    const { rows, parseErrors } = parseQuestionPerformanceInput(rawContent, format);
    if (rows.length === 0) {
      res.status(400).json({
        error: parseErrors[0] || 'Nenhum registro válido encontrado no arquivo.',
        parseErrors,
      });
      return;
    }

    const baseWorkspace: WorkspaceState =
      existingWs ?? createCleanBaseFromSeed(createInitialSeedData().workspace);

    const { workspace: updatedWorkspace, report } =
      importQuestionPerformanceIntoWorkspace(baseWorkspace, rows, {
        sourceFileName: fileName,
        userId: requestedUserId,
      });
    report.errors = [...parseErrors, ...report.errors];

    db.workspace = updatedWorkspace as unknown as Record<string, unknown>;
    db.updatedAt = new Date().toISOString();
    writeDatabase(db);
    broadcastSyncEvent({
      type: 'workspace_updated',
      workspace: db.workspace,
      pomodoroSessions: db.pomodoroSessions,
      updatedAt: db.updatedAt,
      sourceClientId: req.headers['x-client-id'] || null,
    });

    res.json({
      ok: true,
      workspace: updatedWorkspace,
      report,
      validation: computeQuestionHistoryValidation(updatedWorkspace),
    });
  });

  // Safe rollback for a specific imported question performance batch
  app.post('/api/question-history/rollback/:batchId', (req, res) => {
    const { batchId } = req.params;
    const db = ensureDatabase();
    if (!db.workspace || !Array.isArray((db.workspace as Partial<WorkspaceState>).subjects)) {
      res.status(404).json({ error: 'Workspace não encontrado.' });
      return;
    }

    const currentWorkspace = db.workspace as unknown as WorkspaceState;
    const targetBatch = (currentWorkspace.questionImportBatches ?? []).find(
      (b) => b.batchId === batchId
    );
    if (!targetBatch) {
      res.status(404).json({ error: 'Lote de questões não encontrado.' });
      return;
    }

    const { workspace: rolledBack, removedCount } = rollbackQuestionImportBatch(
      currentWorkspace,
      batchId
    );

    db.workspace = rolledBack as unknown as Record<string, unknown>;
    db.updatedAt = new Date().toISOString();
    writeDatabase(db);
    broadcastSyncEvent({
      type: 'workspace_updated',
      workspace: db.workspace,
      pomodoroSessions: db.pomodoroSessions,
      updatedAt: db.updatedAt,
      sourceClientId: req.headers['x-client-id'] || null,
    });

    res.json({
      ok: true,
      removedCount,
      workspace: rolledBack,
      validation: computeQuestionHistoryValidation(rolledBack),
    });
  });

  // Dynamic validation metrics for question performance history
  app.get('/api/question-history/validation', (_req, res) => {
    const db = ensureDatabase();
    const ws = (db.workspace as unknown as WorkspaceState | null) ?? null;
    if (!ws) {
      res.json({ ok: true, validation: null, batches: [] });
      return;
    }
    res.json({
      ok: true,
      validation: computeQuestionHistoryValidation(ws),
      batches: ws.questionImportBatches ?? [],
    });
  });

  // Generate Flashcards automatically from pasted study material using Gemini API
  app.post('/api/flashcards/generate', async (req, res) => {
    const headerKey = typeof req.headers['x-gemini-key'] === 'string' ? req.headers['x-gemini-key'].trim() : '';
    const apiKey = headerKey || process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(500).json({
        ok: false,
        error:
          'Chave GEMINI_API_KEY não configurada. Defina a chave na Caixa de Key nas Configurações do App ou nas variáveis de ambiente.',
      });
      return;
    }

    const body = req.body as {
      content?: string;
      subjectName?: string;
      topicTitle?: string;
      cardFormat?: 'mixed' | 'basic' | 'cloze';
      count?: number;
    };

    const rawContent = typeof body?.content === 'string' ? body.content.trim() : '';
    const topicTitle = typeof body?.topicTitle === 'string' ? body.topicTitle.trim().slice(0, 500) : '';
    if (!topicTitle && rawContent.length < 20) {
      res.status(400).json({
        ok: false,
        error: 'Cole um trecho de material de estudo com pelo menos 20 caracteres.',
      });
      return;
    }

    const truncatedContent = rawContent.slice(0, 45000);
    const subjectName =
      typeof body?.subjectName === 'string' && body.subjectName.trim()
        ? body.subjectName.trim().slice(0, 120)
        : 'Estudos Jurídicos / Concursos';
    const cardFormat =
      body?.cardFormat === 'basic' || body?.cardFormat === 'cloze' ? body.cardFormat : 'mixed';
    const count = Math.min(20, Math.max(3, Math.round(Number(body?.count) || 8)));

    const formatInstruction =
      cardFormat === 'cloze'
        ? 'Gere EXCLUSIVAMENTE flashcards do tipo "cloze" (Omissão de Palavras), usando exatamente a sintaxe {{termo omitido}} no campo "front" para ocultar prazos, exceções, requisitos ou palavras-chave decisivas de prova.'
        : cardFormat === 'basic'
        ? 'Gere EXCLUSIVAMENTE flashcards do tipo "basic" (Frente e Verso), com uma pergunta objetiva e direta em "front" e a resposta precisa em "back".'
        : 'Alterne de forma inteligente entre cartões "basic" (pergunta objetiva -> resposta precisa) e cartões "cloze" (frase/artigo de lei com {{trecho omitido}} em "front" e comentário objetivo em "back").';

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const systemInstruction = `Você é um especialista em engenharia de memorização ativa (estilo Anki) para concursos públicos e exames jurídicos no Brasil.
Sua tarefa é elaborar exatamente ${count} flashcards de alta densidade e alto rendimento em provas.
Regras obrigatórias:
1. Idioma: Português do Brasil.
2. ${formatInstruction}
3. Em cartões "cloze", o campo "front" DEVE conter ao menos uma marcação {{...}} envolvendo o termo-chave, prazo, quórum, exceção ou palavra decisiva; e o campo "back" deve trazer uma breve observação de prova ou explicação complementar.
4. Em cartões "basic", o campo "front" deve ser uma pergunta clara e focada em um único conceito testável; o campo "back" deve ser objetivo, preciso e completo.
5. No campo "legalCitation", informe o artigo de lei, súmula ou julgado mencionado no texto (ou relacionado diretamente ao ponto citado), ou "" se não houver referência normativa.
6. Se houver subtópico, limite os cartões ao recorte informado. Use fielmente o material quando disponível. Sem material, priorize conceitos consolidados do subtópico e omita referências, prazos ou exceções sobre os quais não tiver segurança.`;

    const promptText = `Disciplina de referência: ${subjectName}\nSubtópico: ${topicTitle || 'Livre'}\n\nMaterial de estudo:\n"""\n${truncatedContent}\n"""`;

    let lastError: unknown = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: promptText,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                cards: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      type: {
                        type: Type.STRING,
                        description: 'Must be either "basic" or "cloze".',
                      },
                      front: {
                        type: Type.STRING,
                        description:
                          'Question or cloze sentence using {{omitted text}} markers.',
                      },
                      back: {
                        type: Type.STRING,
                        description: 'Direct objective answer or exam commentary.',
                      },
                      legalCitation: {
                        type: Type.STRING,
                        description: 'Law article, Súmula, or empty string.',
                      },
                    },
                    required: ['type', 'front', 'back', 'legalCitation'],
                  },
                },
              },
              required: ['cards'],
            },
          },
        });

        const rawJson = (response.text ?? '{}').trim();
        const parsed = JSON.parse(rawJson) as {
          cards?: Array<{
            type?: string;
            front?: string;
            back?: string;
            legalCitation?: string;
          }>;
        };

        const rawCards = Array.isArray(parsed.cards) ? parsed.cards : [];
        const sanitizedCards = rawCards
          .map((c) => {
            const front = typeof c.front === 'string' ? c.front.trim() : '';
            const back = typeof c.back === 'string' ? c.back.trim() : '';
            const legalCitation =
              typeof c.legalCitation === 'string' ? c.legalCitation.trim() : '';
            let type: 'basic' | 'cloze' = c.type === 'cloze' ? 'cloze' : 'basic';
            if (type === 'cloze' && !/\{\{.+?\}\}/.test(front)) {
              type = 'basic';
            }
            return {
              type,
              front,
              back:
                back ||
                (type === 'cloze'
                  ? 'Texto completo revelado acima.'
                  : ''),
              legalCitation,
            };
          })
          .filter((c) => c.front.length > 0 && (c.type === 'cloze' || c.back.length > 0));

        if (sanitizedCards.length === 0) {
          res.status(502).json({
            ok: false,
            error:
              'A IA não conseguiu estruturar flashcards válidos a partir deste trecho. Tente colar um texto mais completo.',
          });
          return;
        }

        res.json({ ok: true, cards: sanitizedCards });
        return;
      } catch (err: unknown) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isTransient =
          msg.includes('503') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('429');
        if (isTransient && attempt < 2) {
          await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
          continue;
        }
        break;
      }
    }

    const errMsg = lastError instanceof Error ? lastError.message : 'Erro desconhecido na API Gemini.';
    let status = 500;
    let userMessage = `Falha ao gerar flashcards com IA: ${errMsg}`;
    if (errMsg.includes('PERMISSION_DENIED') || errMsg.includes('403') || errMsg.includes('API_KEY_INVALID')) {
      status = 403;
      userMessage =
        'Chave da API Gemini inválida ou sem permissão. Verifique a configuração em Settings > Secrets.';
    } else if (errMsg.includes('RESOURCE_EXHAUSTED') || errMsg.includes('429')) {
      status = 429;
      userMessage =
        'Limite de requisições da API Gemini atingido no momento. Aguarde alguns instantes ou verifique Settings > Secrets.';
    }

    res.status(status).json({ ok: false, error: userMessage });
  });

  // Reset database
  app.delete('/api/workspace', (_req, res) => {
    const fresh: DatabaseSchema = {
      workspace: null,
      pomodoroSessions: [],
      updatedAt: new Date().toISOString(),
    };
    writeDatabase(fresh);
    res.json({ ok: true });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Läurea server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Läurea server:', err);
  process.exit(1);
});
