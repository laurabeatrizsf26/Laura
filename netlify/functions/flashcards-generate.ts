import { GoogleGenAI, Type } from '@google/genai';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Requested-With, x-client-id, x-user-id, x-gemini-key',
  'Content-Type': 'application/json; charset=utf-8',
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: CORS_HEADERS,
  });
}

export default async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Método não permitido.' }, 405);
  }

  const headerKey = req.headers.get('x-gemini-key');
  const apiKey = (headerKey && headerKey.trim()) || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return jsonResponse(
      {
        ok: false,
        error:
          'Chave GEMINI_API_KEY não configurada. Defina a chave nas Configurações do App (Caixa de Key) ou nas variáveis de ambiente do Netlify.',
      },
      500
    );
  }

  let body: {
    content?: string;
    subjectName?: string;
    topicTitle?: string;
    cardFormat?: 'mixed' | 'basic' | 'cloze';
    count?: number;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return jsonResponse({ ok: false, error: 'Corpo JSON inválido.' }, 400);
  }

  const rawContent = typeof body?.content === 'string' ? body.content.trim() : '';
  const topicTitle = typeof body?.topicTitle === 'string' ? body.topicTitle.trim().slice(0, 500) : '';
  if (!topicTitle && rawContent.length < 20) {
    return jsonResponse(
      {
        ok: false,
        error: 'Cole um trecho de material de estudo com pelo menos 20 caracteres.',
      },
      400
    );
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

  const ai = new GoogleGenAI({ apiKey });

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
            back: back || (type === 'cloze' ? 'Texto completo revelado acima.' : ''),
            legalCitation,
          };
        })
        .filter((c) => c.front.length > 0 && (c.type === 'cloze' || c.back.length > 0));

      if (sanitizedCards.length === 0) {
        return jsonResponse(
          {
            ok: false,
            error:
              'A IA não conseguiu estruturar flashcards válidos a partir deste trecho. Tente colar um texto mais completo.',
          },
          502
        );
      }

      return jsonResponse({ ok: true, cards: sanitizedCards }, 200);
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

  const errMsg =
    lastError instanceof Error ? lastError.message : 'Erro desconhecido na API Gemini.';
  let status = 500;
  let userMessage = `Falha ao gerar flashcards com IA: ${errMsg}`;
  if (
    errMsg.includes('PERMISSION_DENIED') ||
    errMsg.includes('403') ||
    errMsg.includes('API_KEY_INVALID')
  ) {
    status = 403;
    userMessage =
      'Chave da API Gemini inválida ou sem permissão. Verifique a chave nas Configurações do App ou nas variáveis do Netlify.';
  } else if (errMsg.includes('RESOURCE_EXHAUSTED') || errMsg.includes('429')) {
    status = 429;
    userMessage =
      'Limite de requisições da API Gemini atingido no momento. Aguarde alguns instantes.';
  }

  return jsonResponse({ ok: false, error: userMessage }, status);
};
