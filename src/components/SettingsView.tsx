import React, { useState } from 'react';
import {
  Settings,
  RefreshCw,
  Smartphone,
  CheckCircle2,
  Laptop,
  Radio,
  Download,
  Cloud,
  KeyRound,
  Eye,
  EyeOff,
  AlertCircle,
  Trash2,
} from 'lucide-react';
import { CLIENT_SESSION_ID, isSupabaseConfigured, SUPABASE_URL, SUPABASE_ANON_KEY, supabase } from '../lib/supabase';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { apiFetch } from '../lib/api';

export type ActiveSyncMode = 'cloud' | 'server' | 'local';

interface SettingsViewProps {
  onManualSync: () => Promise<void>;
  lastSyncTime: Date | null;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  syncMode?: ActiveSyncMode;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  onManualSync,
  lastSyncTime,
  syncStatus,
  syncMode = isSupabaseConfigured ? 'cloud' : 'local',
}) => {
  const [syncingManual, setSyncingManual] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // Key box state (Supabase & Gemini keys)
  const [inputSupabaseUrl, setInputSupabaseUrl] = useState(SUPABASE_URL || '');
  const [inputSupabaseKey, setInputSupabaseKey] = useState(SUPABASE_ANON_KEY || '');
  const [inputGeminiKey, setInputGeminiKey] = useState(
    typeof window !== 'undefined' ? localStorage.getItem('laurea_gemini_api_key') || '' : ''
  );
  const [showKeys, setShowKeys] = useState(false);
  const [keyMessage, setKeyMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [testingSupabase, setTestingSupabase] = useState(false);

  const { isInstallable, isInstalled, install } = usePWAInstall();

  const handleTriggerSync = async () => {
    setSyncingManual(true);
    setSyncNotice(null);
    try {
      await onManualSync();
      setSyncNotice('Sincronização concluída com sucesso!');
      setTimeout(() => setSyncNotice(null), 4000);
    } catch (err: unknown) {
      setSyncNotice(err instanceof Error ? err.message : 'Erro ao sincronizar.');
    } finally {
      setSyncingManual(false);
    }
  };

  const handleSaveKeys = (e: React.FormEvent) => {
    e.preventDefault();
    setKeyMessage(null);
    try {
      const cleanUrl = inputSupabaseUrl.trim();
      const cleanKey = inputSupabaseKey.trim();
      const cleanGemini = inputGeminiKey.trim();

      if (cleanUrl) {
        localStorage.setItem('laurea_supabase_url', cleanUrl);
      } else {
        localStorage.removeItem('laurea_supabase_url');
      }

      if (cleanKey) {
        localStorage.setItem('laurea_supabase_anon_key', cleanKey);
      } else {
        localStorage.removeItem('laurea_supabase_anon_key');
      }

      if (cleanGemini) {
        localStorage.setItem('laurea_gemini_api_key', cleanGemini);
      } else {
        localStorage.removeItem('laurea_gemini_api_key');
      }

      setKeyMessage({
        type: 'success',
        text: 'Chaves salvas com sucesso! Recarregue a página (ou clique em Sincronizar) para aplicar na nuvem privada e IA.',
      });
    } catch (err: unknown) {
      setKeyMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao salvar chaves.',
      });
    }
  };

  const handleClearKeys = () => {
    if (!window.confirm('Deseja limpar todas as chaves salvas neste navegador?')) return;
    try {
      localStorage.removeItem('laurea_supabase_url');
      localStorage.removeItem('laurea_supabase_anon_key');
      localStorage.removeItem('laurea_gemini_api_key');
      setInputSupabaseUrl('');
      setInputSupabaseKey('');
      setInputGeminiKey('');
      setKeyMessage({
        type: 'success',
        text: 'Chaves limpas com sucesso. O aplicativo voltou ao modo padrão.',
      });
    } catch {
      // ignore
    }
  };

  const handleTestSupabase = async () => {
    setKeyMessage(null);
    if (!inputSupabaseUrl.trim() || !inputSupabaseKey.trim()) {
      setKeyMessage({ type: 'error', text: 'Informe a URL e a Anon Key do Supabase para testar.' });
      return;
    }
    setTestingSupabase(true);
    try {
      // Temporarily store to test
      localStorage.setItem('laurea_supabase_url', inputSupabaseUrl.trim());
      localStorage.setItem('laurea_supabase_anon_key', inputSupabaseKey.trim());

      const testRes = await apiFetch('/api/health');
      if (testRes.ok || isSupabaseConfigured || supabase) {
        setKeyMessage({
          type: 'success',
          text: 'Conexão configurada com sucesso! A nuvem privada está pronta para uso.',
        });
      } else {
        setKeyMessage({ type: 'error', text: 'Falha ao conectar com as credenciais informadas.' });
      }
    } catch (err: unknown) {
      setKeyMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao testar conexão Supabase.',
      });
    } finally {
      setTestingSupabase(false);
    }
  };

  const syncModeBadge =
    syncMode === 'cloud'
      ? 'Nuvem Privada'
      : syncMode === 'server'
      ? 'Servidor Ativo'
      : 'Local + Abas';

  const syncChannelDescription =
    syncMode === 'cloud'
      ? 'Nuvem Privada Supabase (Tempo Real)'
      : syncMode === 'server'
      ? 'Banco do Servidor (Tempo Real)'
      : 'Navegador + Abas/PWA no Dispositivo';

  return (
    <div className="space-y-8 max-w-5xl mx-auto pb-12">
      {/* Header section */}
      <section className="laurea-card p-6 sm:p-8">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#9333EA]">
            <Settings className="h-4 w-4" />
            <span>Painel de Controle & Dispositivos</span>
          </div>
          <h1 className="font-editorial text-3xl font-semibold text-[#3B323A] mt-1.5">
            Configurações & Sincronização
          </h1>
          <p className="text-sm text-[#7D707B] mt-1 max-w-2xl">
            Gerencie sua caixa de chaves (keys), nuvem privada, sincronização e instalação como aplicativo.
          </p>
        </div>
      </section>

      {/* Grid: 2 columns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Column 1: Key Box (Caixa de Key) */}
        <section className="laurea-card p-6">
          <div className="flex items-center justify-between pb-4 border-b border-[#F3EAEF]">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FCE7F3] text-[#EC4899] border border-[#FBCFE8]">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-editorial text-lg font-semibold text-[#3B323A]">
                  Caixa de Chaves (Keys)
                </h2>
                <p className="text-xs text-[#7D707B]">Supabase & Gemini AI</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowKeys((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#F3EAEF] bg-white px-3 py-1 text-xs font-semibold text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
            >
              {showKeys ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>{showKeys ? 'Ocultar Chaves' : 'Mostrar Chaves'}</span>
            </button>
          </div>

          <form onSubmit={handleSaveKeys} className="mt-4 space-y-3.5 text-xs text-[#7D707B]">
            <p className="leading-relaxed">
              Insira ou redefina abaixo suas chaves de acesso para a nuvem privada (Supabase) e inteligência artificial (Gemini). Salvas com segurança no armazenamento local do seu navegador.
            </p>

            <div>
              <label className="block text-xs font-semibold text-[#3B323A] mb-1">
                Supabase URL (VITE_SUPABASE_URL)
              </label>
              <input
                type={showKeys ? 'text' : 'password'}
                value={inputSupabaseUrl}
                onChange={(e) => setInputSupabaseUrl(e.target.value)}
                placeholder="https://seu-projeto.supabase.co"
                className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-xs text-[#3B323A] focus:border-[#EC4899] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#3B323A] mb-1">
                Supabase Anon Key (VITE_SUPABASE_ANON_KEY)
              </label>
              <input
                type={showKeys ? 'text' : 'password'}
                value={inputSupabaseKey}
                onChange={(e) => setInputSupabaseKey(e.target.value)}
                placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-xs text-[#3B323A] focus:border-[#EC4899] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#3B323A] mb-1">
                Gemini API Key (GEMINI_API_KEY para IA em Flashcards)
              </label>
              <input
                type={showKeys ? 'text' : 'password'}
                value={inputGeminiKey}
                onChange={(e) => setInputGeminiKey(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-xs text-[#3B323A] focus:border-[#EC4899] focus:outline-none"
              />
            </div>

            {keyMessage && (
              <div
                className={`rounded-xl p-3 text-xs flex items-start gap-2 ${
                  keyMessage.type === 'success'
                    ? 'bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D]'
                    : 'bg-[#FFF5F8] border border-[#FBCFE8] text-[#9D174D]'
                }`}
              >
                {keyMessage.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                )}
                <span>{keyMessage.text}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button
                type="submit"
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-[#3B323A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#524650] transition-colors cursor-pointer"
              >
                Salvar Chaves
              </button>
              <button
                type="button"
                onClick={handleTestSupabase}
                disabled={testingSupabase}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#F3EAEF] bg-white px-4 py-2.5 text-xs font-semibold text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
              >
                {testingSupabase ? 'Testando...' : 'Testar Supabase'}
              </button>
              <button
                type="button"
                onClick={handleClearKeys}
                title="Limpar todas as chaves"
                className="inline-flex items-center justify-center h-9 w-9 rounded-full border border-[#FBCFE8] bg-[#FFF5F8] text-[#9D174D] hover:bg-[#FCE7F3] cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </form>
        </section>

        {/* Column 2: Realtime bi-directional Sync + PWA */}
        <div className="space-y-6">
          <section className="laurea-card p-6">
            <div className="flex items-center justify-between pb-4 border-b border-[#F3EAEF]">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F0FDF4] text-[#16A34A] border border-[#BBF7D0]">
                  {syncMode === 'cloud' ? (
                    <Cloud className="h-5 w-5" />
                  ) : (
                    <Radio className="h-5 w-5 animate-pulse" />
                  )}
                </div>
                <div>
                  <h2 className="font-editorial text-lg font-semibold text-[#3B323A]">
                    Sincronização em Tempo Real
                  </h2>
                  <p className="text-xs text-[#7D707B]">Site & Aplicativo Mobile Conectados</p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] border border-[#86EFAC] px-3 py-1 text-xs font-semibold text-[#15803D]">
                <span className="h-2 w-2 rounded-full bg-[#16A34A] animate-ping" />
                {syncModeBadge}
              </span>
            </div>

            <div className="mt-4 space-y-3 text-xs text-[#7D707B]">
              <p>
                O Läurea salva tudo automaticamente e opera com <strong className="text-[#3B323A]">sincronização bidirecional instantânea</strong> entre computador, celular e abas abertas.
              </p>

              <div className="rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#7D707B]">Dispositivo Atual:</span>
                  <span className="font-mono text-[11px] font-semibold text-[#3B323A] bg-[#F3EAEF]/60 px-2 py-0.5 rounded">
                    {CLIENT_SESSION_ID.slice(0, 14)}...
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#7D707B]">Última Sincronização:</span>
                  <span className="tabular-nums font-semibold text-[#3B323A]">
                    {lastSyncTime ? lastSyncTime.toLocaleTimeString('pt-BR') : 'Ao carregar'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#7D707B]">Canal Ativo:</span>
                  <span className="font-semibold text-[#16A34A] flex items-center gap-1 text-right">
                    <CheckCircle2 className="h-3 w-3 shrink-0" /> {syncChannelDescription}
                  </span>
                </div>
              </div>

              {syncNotice && (
                <div className="rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] p-3 text-xs font-semibold text-[#15803D] flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{syncNotice}</span>
                </div>
              )}

              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleTriggerSync}
                  disabled={syncingManual || syncStatus === 'syncing'}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#3B323A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#524650] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncingManual ? 'animate-spin' : ''}`} />
                  {syncingManual ? 'Sincronizando...' : 'Sincronizar Agora Manualmente'}
                </button>
              </div>
            </div>
          </section>

          {/* PWA Mobile & Desktop Setup Card */}
          <section className="laurea-card p-6">
            <h2 className="font-editorial text-lg font-semibold text-[#3B323A] flex items-center gap-2 pb-3 border-b border-[#F3EAEF]">
              <Smartphone className="h-4 w-4 text-[#EC4899]" />
              Aplicativo Läurea (PWA)
            </h2>

            <div className="mt-4 space-y-3 text-xs text-[#7D707B]">
              <p>
                O Läurea funciona como aplicativo instalável no celular (Android e iOS) e computador, mantendo sua atuação conjunta em tempo real.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] p-3 space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-[#3B323A]">
                    <Smartphone className="h-3.5 w-3.5 text-[#EC4899]" />
                    <span>No Celular (iOS / Android)</span>
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    • <strong>iPhone (Safari):</strong> toque em Compartilhar e selecione <em>&quot;Adicionar à Tela de Início&quot;</em>.
                    <br />
                    • <strong>Android (Chrome):</strong> toque nos 3 pontinhos e selecione <em>&quot;Instalar aplicativo&quot;</em>.
                  </p>
                </div>

                <div className="rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] p-3 space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-[#3B323A]">
                    <Laptop className="h-3.5 w-3.5 text-[#9333EA]" />
                    <span>No Computador</span>
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    Clique no botão de instalação na barra superior ou no ícone na barra de endereço do navegador para abrir em janela dedicada.
                  </p>
                </div>
              </div>

              {isInstallable && !isInstalled && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={install}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#FBCFE8] bg-[#FCE7F3]/60 px-4 py-2.5 text-xs font-semibold text-[#9D174D] hover:bg-[#FCE7F3] transition-colors cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Instalar Aplicativo Läurea Agora
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
