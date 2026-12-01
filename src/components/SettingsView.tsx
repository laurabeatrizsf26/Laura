import React, { useState } from 'react';
import {
  Settings,
  RefreshCw,
  Smartphone,
  CheckCircle2,
  Laptop,
  Radio,
  Download,
} from 'lucide-react';
import { CLIENT_SESSION_ID, isSupabaseConfigured } from '../lib/supabase';
import { usePWAInstall } from '../hooks/usePWAInstall';

export type ActiveSyncMode = 'cloud' | 'server' | 'local';

interface SettingsViewProps {
  onManualSync: () => Promise<void>;
  lastSyncTime: Date | null;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  syncMode?: ActiveSyncMode;
  onExportBackup?: () => void;
  onImportBackup?: (jsonStr: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  onManualSync,
  lastSyncTime,
  syncStatus,
  syncMode = isSupabaseConfigured ? 'cloud' : 'local',
  onExportBackup,
  onImportBackup,
}) => {
  const [syncingManual, setSyncingManual] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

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

  const syncModeBadge = 'Sincronizado';
  const syncChannelDescription = 'Navegador + Dispositivo em Tempo Real';

  return (
    <div className="space-y-8 max-w-4xl mx-auto pb-12">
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
            Gerencie a sincronização entre seus dispositivos e vincule seu celular ao computador.
          </p>
        </div>
      </section>

      {/* Grid: 2 columns */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Column 1: Realtime bi-directional Sync */}
        <section className="laurea-card p-6">
          <div className="flex items-center justify-between pb-4 border-b border-[#F3EAEF]">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F0FDF4] text-[#16A34A] border border-[#BBF7D0]">
                <Radio className="h-5 w-5 animate-pulse" />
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

        {/* Column 2: PWA Mobile & Desktop Setup Card */}
        <section className="laurea-card p-6">
          <h2 className="font-editorial text-lg font-semibold text-[#3B323A] flex items-center gap-2 pb-3 border-b border-[#F3EAEF]">
            <Smartphone className="h-4 w-4 text-[#EC4899]" />
            Aplicativo Läurea (PWA)
          </h2>

          <div className="mt-4 space-y-3 text-xs text-[#7D707B]">
            <p>
              O Läurea funciona como aplicativo instalável no celular (Android e iOS) e computador.
            </p>

            <div className="space-y-2.5 pt-1">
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
                  Clique no botão de instalação na barra superior ou no ícone na barra de endereço do navegador.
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

        {/* Column 3: Quick Computer <-> Mobile Linking & Transfer */}
        <section className="laurea-card p-6 md:col-span-2">
          <h2 className="font-editorial text-lg font-semibold text-[#3B323A] flex items-center gap-2 pb-3 border-b border-[#F3EAEF]">
            <RefreshCw className="h-4 w-4 text-[#9333EA]" />
            Vinculação Rápida entre Computador e Celular
          </h2>

          <div className="mt-4 space-y-4 text-xs text-[#7D707B]">
            <p className="leading-relaxed">
              Como cada navegador ou aplicativo instalado no celular possui armazenamento local próprio, utilize a transferência rápida de backup abaixo para vincular instantaneamente seu celular ao computador:
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] p-4 space-y-3">
                <h3 className="font-semibold text-[#3B323A] text-sm">1. No Computador (Exportar)</h3>
                <p>Baixe o arquivo de sincronização contendo todas as suas disciplinas, flashcards e progresso atual.</p>
                {onExportBackup && (
                  <button
                    type="button"
                    onClick={onExportBackup}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#3B323A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#524650] transition-colors cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Baixar Arquivo de Sincronização (.json)
                  </button>
                )}
              </div>

              <div className="rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] p-4 space-y-3">
                <h3 className="font-semibold text-[#3B323A] text-sm">2. No Celular (Importar)</h3>
                <p>Abra o Läurea no celular, toque abaixo e selecione o arquivo baixado para espelhar todo o seu progresso.</p>
                {onImportBackup && (
                  <label className="inline-flex items-center gap-2 rounded-xl border border-[#FBCFE8] bg-[#FCE7F3]/60 px-4 py-2.5 text-xs font-semibold text-[#9D174D] hover:bg-[#FCE7F3] transition-colors cursor-pointer">
                    <Smartphone className="h-3.5 w-3.5" />
                    Carregar Arquivo no Celular
                    <input
                      type="file"
                      accept=".json"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = (evt) => {
                          const content = evt.target?.result;
                          if (typeof content === 'string') {
                            onImportBackup(content);
                          }
                        };
                        reader.readAsText(file);
                      }}
                    />
                  </label>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
