# Läurea — Meu caderno de estudos autoral

Plataforma editorial de estudos jurídicos com análise de edital, repetição espaçada adaptativa, Pomodoro, flashcards com IA e sincronização em tempo real entre computador, navegador e aplicativo instalado (PWA).

## Deploy no GitHub + Netlify (Nuvem Privada)

1. **Suba o repositório para o GitHub** e importe o projeto no **Netlify**.
   - O arquivo `netlify.toml` já configura `npm run build`, pasta `dist`, fallback de rotas SPA, cabeçalhos PWA e função serverless para geração de flashcards com IA (`/api/flashcards/generate`).

2. **Banco de sincronização em nuvem privada (Supabase)**:
   - Crie um projeto privado no Supabase e execute o script `supabase/schema.sql` no **SQL Editor** para criar a tabela `laurea_workspace` com sincronização em tempo real habilitada.
   - No painel do Netlify (**Site configuration → Environment variables**), adicione:
     - `VITE_SUPABASE_URL` — URL do seu projeto Supabase
     - `VITE_SUPABASE_ANON_KEY` — Chave pública (`anon`) do seu projeto Supabase
     - `GEMINI_API_KEY` — *(Opcional)* Chave da API Gemini para geração automática de flashcards com IA no Netlify

3. **Backup & Migração de dados**:
   - Caso queira transferir seu histórico atual para a nova nuvem privada, use **Raio-X & Simulados → Exportar Backup JSON** antes da migração e importe-o no site publicado no Netlify.

## Desenvolvimento local

```bash
npm install
npm run dev
```
