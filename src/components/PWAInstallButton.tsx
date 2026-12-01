import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // If already running as an installed PWA, hide the button
  if (isInstalled) {
    return null;
  }

  // Chromium / Android / Desktop flow
  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        title="Instalar Läurea como aplicativo nativo"
        className="inline-flex items-center gap-1.5 rounded-full border border-[#F3EAEF] bg-white px-3 py-1.5 text-xs font-semibold text-[#3B323A] shadow-sm hover:border-[#EC4899] hover:text-[#EC4899] transition cursor-pointer"
      >
        <Download className="h-3.5 w-3.5 text-[#EC4899]" />
        <span>Instalar App</span>
      </button>
    );
  }

  // iOS Safari flow
  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Como instalar Läurea no iPhone / iPad"
          className="inline-flex items-center gap-1.5 rounded-full border border-[#F3EAEF] bg-white px-3 py-1.5 text-xs font-semibold text-[#3B323A] shadow-sm hover:border-[#9333EA] hover:text-[#9333EA] transition cursor-pointer"
        >
          <Smartphone className="h-3.5 w-3.5 text-[#9333EA]" />
          <span>Instalar no iOS</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B323A]/40 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-sm rounded-[24px] border border-[#F3EAEF] bg-white p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#F3EAEF]">
                <h3 className="font-editorial text-lg font-semibold text-[#3B323A]">
                  Instalar Läurea no iOS
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="rounded-full p-1.5 text-[#7D707B] hover:bg-[#FFFDFB] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-3 text-xs text-[#7D707B] leading-relaxed">
                <p>
                  Para ter a melhor experiência de aplicativo nativo sem barra de navegação no iPhone ou iPad:
                </p>
                <ol className="list-decimal pl-4 space-y-2 text-[#3B323A] font-medium">
                  <li>
                    Toque no botão <strong className="text-[#EC4899]">Compartilhar</strong> (ícone de quadrado com seta para cima) na barra do Safari.
                  </li>
                  <li>
                    Role para baixo e selecione <strong className="text-[#EC4899]">Adicionar à Tela de Início</strong>.
                  </li>
                  <li>
                    Confirme em <strong className="text-[#EC4899]">Adicionar</strong> no canto superior direito.
                  </li>
                </ol>
                <p className="text-[11px] text-[#7D707B] italic">
                  O Läurea será instalado diretamente na sua tela inicial com ícone e acesso instantâneo aos seus cadernos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-full bg-[#3B323A] py-2.5 text-xs font-semibold text-white hover:bg-[#524651] transition cursor-pointer"
              >
                Entendi
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
