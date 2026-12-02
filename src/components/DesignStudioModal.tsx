import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  Layout,
  Palette,
  RotateCcw,
  Sparkles,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import {
  CardRadiusId,
  CardStyleId,
  DesignSettings,
  DesignThemePresetId,
  EditorialFontId,
  FontSizeScaleId,
  UiFontId,
} from '../types';
import {
  CARD_RADIUS_OPTIONS,
  CARD_STYLE_OPTIONS,
  DEFAULT_DESIGN_SETTINGS,
  DESIGN_THEME_PRESETS,
  EDITORIAL_FONT_OPTIONS,
  FONT_SIZE_OPTIONS,
  getWallpaperCssProps,
  UI_FONT_OPTIONS,
  WALLPAPER_PRESETS,
} from '../utils/designPresets';

export type StudioSection = 'cores' | 'papel' | 'fontes' | 'estilo' | 'capa';

interface DesignStudioModalProps {
  isOpen: boolean;
  initialSection?: StudioSection;
  onClose: () => void;
  settings: DesignSettings;
  onUpdate: (patch: Partial<DesignSettings>) => void;
  onReset: () => void;
}

async function compressImageFileToDataUrl(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Falha ao ler arquivo'));
      }
    };
    reader.onerror = () => reject(new Error('Erro ao carregar imagem'));
    reader.readAsDataURL(file);
  });

  return new Promise<string>((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => {
      const maxDim = 1600;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => reject(new Error('Formato de imagem inválido'));
    img.src = dataUrl;
  });
}

export const DesignStudioModal: React.FC<DesignStudioModalProps> = ({
  isOpen,
  initialSection = 'cores',
  onClose,
  settings,
  onUpdate,
  onReset,
}) => {
  const [section, setSection] = useState<StudioSection>(initialSection);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSection(initialSection);
    }
  }, [isOpen, initialSection]);

  if (!isOpen) return null;

  const activePreset =
    DESIGN_THEME_PRESETS[settings.themePreset] ?? DESIGN_THEME_PRESETS.classic;
  const activeWallpaper = settings.wallpaperPreset ?? 'none';

  const handleUploadWallpaperFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Selecione um arquivo de imagem válido (JPG, PNG, WEBP).');
      return;
    }
    setUploadError(null);
    setUploadingImage(true);
    try {
      const compressed = await compressImageFileToDataUrl(file);
      onUpdate({
        wallpaperPreset: 'custom_image',
        customWallpaperUrl: compressed,
      });
    } catch {
      setUploadError('Não foi possível processar esta imagem. Tente outro arquivo.');
    } finally {
      setUploadingImage(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#3B323A]/25 pb-[calc(4.75rem+env(safe-area-inset-bottom))] pt-2 backdrop-blur-[2px] sm:pr-2"
      role="dialog"
      aria-modal="true"
      aria-label="Estúdio de Aparência e Design"
    >
      {/* Click outside backdrop to close */}
      <div className="flex-1" onClick={onClose} aria-hidden="true" />

      <aside className="relative flex h-full min-h-0 w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[#F3EAEF] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#F3EAEF] px-6 py-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#EC4899]">
              Estúdio Visual
            </p>
            <h2 className="font-editorial text-xl font-semibold text-[#3B323A]">
              Personalizar Design
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar personalização"
            className="rounded-full p-2 text-[#7D707B] hover:bg-[#F9F4F7] hover:text-[#3B323A] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="grid grid-cols-5 gap-1 border-b border-[#F3EAEF] px-3 py-2.5 bg-[#FFFDFB]">
          {(
            [
              { id: 'cores', label: 'Cores', icon: Palette },
              { id: 'papel', label: 'Fundo', icon: ImageIcon },
              { id: 'fontes', label: 'Fontes', icon: Type },
              { id: 'estilo', label: 'Design', icon: Layout },
              { id: 'capa', label: 'Capa', icon: Sparkles },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-[#3B323A] text-white'
                    : 'text-[#7D707B] hover:text-[#3B323A]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5 space-y-6">
          {section === 'cores' && (
            <>
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7D707B] mb-3">
                  Paletas Autorais
                </h3>
                <div className="grid grid-cols-1 gap-2.5">
                  {(Object.keys(DESIGN_THEME_PRESETS) as DesignThemePresetId[]).map((presetId) => {
                    const preset = DESIGN_THEME_PRESETS[presetId];
                    const selected = settings.themePreset === presetId;
                    return (
                      <button
                        key={presetId}
                        type="button"
                        onClick={() =>
                          onUpdate({
                            themePreset: presetId,
                            customBgCanvas: undefined,
                            customAccentPrimary: undefined,
                            customAccentSecondary: undefined,
                          })
                        }
                        className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                          selected
                            ? 'border-[#EC4899] ring-1 ring-[#EC4899]/30'
                            : 'border-[#F3EAEF] hover:border-[#D9C8D3]'
                        }`}
                        style={{ backgroundColor: preset.bgCanvas }}
                      >
                        <div className="min-w-0">
                          <p
                            className="text-sm font-semibold"
                            style={{ color: preset.textPrimary }}
                          >
                            {preset.name}
                          </p>
                          <p
                            className="text-[11px] truncate"
                            style={{ color: preset.textSecondary }}
                          >
                            {preset.subtitle}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className="h-5 w-5 rounded-full border border-black/10"
                            style={{ backgroundColor: preset.accentPrimary }}
                          />
                          <span
                            className="h-5 w-5 rounded-full border border-black/10"
                            style={{ backgroundColor: preset.accentSecondary }}
                          />
                          <span
                            className="h-5 w-5 rounded-full border border-black/10"
                            style={{ backgroundColor: preset.blobTop }}
                          />
                          {selected && (
                            <span
                              className="ml-1 flex h-5 w-5 items-center justify-center rounded-full text-white"
                              style={{ backgroundColor: preset.accentPrimary }}
                            >
                              <Check className="h-3 w-3" />
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[#F3EAEF] pt-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7D707B]">
                    Ajuste Fino de Cores
                  </h3>
                  {(settings.customBgCanvas ||
                    settings.customAccentPrimary ||
                    settings.customAccentSecondary) && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdate({
                          customBgCanvas: undefined,
                          customAccentPrimary: undefined,
                          customAccentSecondary: undefined,
                        })
                      }
                      className="text-[11px] font-semibold text-[#EC4899] hover:underline cursor-pointer"
                    >
                      Usar cores da paleta
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <label className="rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] p-2.5 cursor-pointer">
                    <span className="block text-[11px] font-medium text-[#7D707B] mb-1.5">
                      Fundo
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.customBgCanvas || activePreset.bgCanvas}
                        onChange={(e) => onUpdate({ customBgCanvas: e.target.value })}
                        className="h-7 w-7 cursor-pointer rounded-md border-0 bg-transparent p-0"
                      />
                      <span className="text-[11px] font-mono text-[#3B323A] uppercase">
                        {(settings.customBgCanvas || activePreset.bgCanvas).slice(0, 7)}
                      </span>
                    </div>
                  </label>

                  <label className="rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] p-2.5 cursor-pointer">
                    <span className="block text-[11px] font-medium text-[#7D707B] mb-1.5">
                      Principal
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.customAccentPrimary || activePreset.accentPrimary}
                        onChange={(e) => onUpdate({ customAccentPrimary: e.target.value })}
                        className="h-7 w-7 cursor-pointer rounded-md border-0 bg-transparent p-0"
                      />
                      <span className="text-[11px] font-mono text-[#3B323A] uppercase">
                        {(settings.customAccentPrimary || activePreset.accentPrimary).slice(0, 7)}
                      </span>
                    </div>
                  </label>

                  <label className="rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] p-2.5 cursor-pointer">
                    <span className="block text-[11px] font-medium text-[#7D707B] mb-1.5">
                      Secundária
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.customAccentSecondary || activePreset.accentSecondary}
                        onChange={(e) => onUpdate({ customAccentSecondary: e.target.value })}
                        className="h-7 w-7 cursor-pointer rounded-md border-0 bg-transparent p-0"
                      />
                      <span className="text-[11px] font-mono text-[#3B323A] uppercase">
                        {(settings.customAccentSecondary || activePreset.accentSecondary).slice(
                          0,
                          7
                        )}
                      </span>
                    </div>
                  </label>
                </div>
              </div>
            </>
          )}

          {section === 'papel' && (
            <>
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7D707B] mb-1">
                  Papel de Fundo & Texturas
                </h3>
                <p className="text-[11px] text-[#7D707B] mb-3">
                  Escolha uma textura de caderno ou envie uma imagem própria para o fundo do site.
                </p>

                <div className="grid grid-cols-2 gap-2.5">
                  {WALLPAPER_PRESETS.map((wp) => {
                    const selected = activeWallpaper === wp.id;
                    const previewCss = getWallpaperCssProps(
                      {
                        ...settings,
                        wallpaperPreset: wp.id,
                        wallpaperOpacity: wp.id === 'none' ? 0 : 0.9,
                        wallpaperBlur: 0,
                      },
                      activePreset
                    );
                    const hasCustomImage =
                      wp.id === 'custom_image' && Boolean(settings.customWallpaperUrl?.trim());

                    return (
                      <button
                        key={wp.id}
                        type="button"
                        onClick={() => onUpdate({ wallpaperPreset: wp.id })}
                        className={`group rounded-2xl border p-2.5 text-left transition cursor-pointer ${
                          selected
                            ? 'border-[#EC4899] bg-[#FCE7F3]/20 ring-1 ring-[#EC4899]/30'
                            : 'border-[#F3EAEF] bg-[#FFFDFB] hover:border-[#D9C8D3]'
                        }`}
                      >
                        <div
                          className="relative mb-2 h-14 w-full overflow-hidden rounded-xl border border-[#F3EAEF]"
                          style={{ backgroundColor: settings.customBgCanvas || activePreset.bgCanvas }}
                        >
                          {wp.id === 'custom_image' && !hasCustomImage ? (
                            <div className="flex h-full w-full items-center justify-center bg-[#F9F4F7] text-[#7D707B]">
                              <ImageIcon className="h-5 w-5" />
                            </div>
                          ) : (
                            <div
                              className="h-full w-full"
                              style={{
                                backgroundImage: previewCss.image,
                                backgroundSize:
                                  wp.id === 'custom_image' ? 'cover' : previewCss.size,
                                backgroundRepeat: previewCss.repeat,
                                backgroundPosition: previewCss.position,
                                opacity: Number(previewCss.opacity) || 0.9,
                              }}
                            />
                          )}
                          {selected && (
                            <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#EC4899] text-white shadow-sm">
                              <Check className="h-3 w-3" />
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-[#3B323A] truncate">
                          {wp.name}
                        </p>
                        <p className="text-[10px] text-[#7D707B] line-clamp-1">
                          {wp.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Image Uploader & URL */}
              <div className="border-t border-[#F3EAEF] pt-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7D707B]">
                    Imagem Personalizada
                  </h3>
                  {settings.customWallpaperUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdate({
                          wallpaperPreset:
                            activeWallpaper === 'custom_image' ? 'none' : activeWallpaper,
                          customWallpaperUrl: '',
                        })
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      Remover imagem
                    </button>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadWallpaperFile}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingImage}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[#D9C8D3] bg-[#FFFDFB] px-4 py-3 text-xs font-semibold text-[#3B323A] hover:border-[#EC4899] hover:bg-[#FCE7F3]/20 transition cursor-pointer disabled:opacity-60"
                >
                  <Upload className="h-4 w-4 text-[#EC4899]" />
                  {uploadingImage
                    ? 'Processando imagem...'
                    : 'Enviar foto ou papel de parede do dispositivo'}
                </button>

                {uploadError && (
                  <p className="text-[11px] font-medium text-rose-600">{uploadError}</p>
                )}

                <div>
                  <label className="block text-[11px] font-medium text-[#7D707B] mb-1">
                    Ou cole o link (URL) de uma imagem
                  </label>
                  <input
                    type="url"
                    value={
                      settings.customWallpaperUrl?.startsWith('data:')
                        ? ''
                        : settings.customWallpaperUrl || ''
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      onUpdate({
                        customWallpaperUrl: val,
                        wallpaperPreset: val.trim() ? 'custom_image' : activeWallpaper,
                      });
                    }}
                    placeholder="https://exemplo.com/papel-de-parede.jpg"
                    className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-xs text-[#3B323A]"
                  />
                </div>
              </div>

              {/* Opacity & Blur + Glass Tip */}
              {activeWallpaper !== 'none' && (
                <div className="border-t border-[#F3EAEF] pt-5 space-y-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7D707B]">
                    Ajustes do Papel de Fundo
                  </h3>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-medium text-[#3B323A]">Intensidade / Opacidade</span>
                      <span className="font-semibold tabular-nums text-[#7D707B]">
                        {Math.round((settings.wallpaperOpacity ?? 0.7) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={settings.wallpaperOpacity ?? 0.7}
                      onChange={(e) =>
                        onUpdate({ wallpaperOpacity: parseFloat(e.target.value) })
                      }
                      className="w-full accent-[#EC4899] cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-medium text-[#3B323A]">Desfoque suave (Blur)</span>
                      <span className="font-semibold tabular-nums text-[#7D707B]">
                        {settings.wallpaperBlur ?? 0}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={16}
                      step={1}
                      value={settings.wallpaperBlur ?? 0}
                      onChange={(e) =>
                        onUpdate({ wallpaperBlur: parseInt(e.target.value, 10) })
                      }
                      className="w-full accent-[#9333EA] cursor-pointer"
                    />
                  </div>

                  <div className="rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-3.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#3B323A]">
                        {settings.cardStyle === 'glass'
                          ? 'Cartões translúcidos ativos'
                          : 'Deixar o fundo aparecer nos cartões'}
                      </p>
                      <p className="text-[11px] text-[#7D707B]">
                        {settings.cardStyle === 'glass'
                          ? 'Efeito vidro fosco aplicado mantendo a leitura nítida.'
                          : 'Ative o efeito vidro nos cartões para integrar melhor ao fundo.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdate({
                          cardStyle: settings.cardStyle === 'glass' ? 'elevated' : 'glass',
                        })
                      }
                      className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                        settings.cardStyle === 'glass'
                          ? 'bg-[#FCE7F3] text-[#BE185D]'
                          : 'bg-[#3B323A] text-white'
                      }`}
                    >
                      {settings.cardStyle === 'glass' ? 'Voltar ao sólido' : 'Ativar vidro'}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {section === 'fontes' && (
            <>
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7D707B] mb-3">
                  Fonte dos Títulos (Editorial)
                </h3>
                <div className="space-y-2">
                  {(Object.keys(EDITORIAL_FONT_OPTIONS) as EditorialFontId[]).map((fontId) => {
                    const f = EDITORIAL_FONT_OPTIONS[fontId];
                    const active = settings.editorialFont === fontId;
                    return (
                      <button
                        key={fontId}
                        type="button"
                        onClick={() => onUpdate({ editorialFont: fontId })}
                        className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition cursor-pointer ${
                          active
                            ? 'border-[#EC4899] bg-[#FCE7F3]/25'
                            : 'border-[#F3EAEF] bg-[#FFFDFB] hover:border-[#D9C8D3]'
                        }`}
                      >
                        <div>
                          <p
                            className="text-lg font-semibold text-[#3B323A]"
                            style={{ fontFamily: f.family }}
                          >
                            {f.name}
                          </p>
                          <p className="text-[11px] text-[#7D707B]">
                            {f.category} · {f.sample}
                          </p>
                        </div>
                        {active && <Check className="h-4 w-4 text-[#EC4899]" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[#F3EAEF] pt-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7D707B] mb-3">
                  Fonte da Interface & Tabelas
                </h3>
                <div className="grid grid-cols-1 gap-2">
                  {(Object.keys(UI_FONT_OPTIONS) as UiFontId[]).map((fontId) => {
                    const f = UI_FONT_OPTIONS[fontId];
                    const active = settings.uiFont === fontId;
                    return (
                      <button
                        key={fontId}
                        type="button"
                        onClick={() => onUpdate({ uiFont: fontId })}
                        className={`flex w-full items-center justify-between rounded-2xl border px-4 py-2.5 text-left transition cursor-pointer ${
                          active
                            ? 'border-[#9333EA] bg-[#F3E8FF]/30'
                            : 'border-[#F3EAEF] bg-[#FFFDFB] hover:border-[#D9C8D3]'
                        }`}
                      >
                        <div style={{ fontFamily: f.family }}>
                          <p className="text-sm font-semibold text-[#3B323A]">{f.name}</p>
                          <p className="text-[11px] text-[#7D707B]">{f.subtitle}</p>
                        </div>
                        {active && <Check className="h-4 w-4 text-[#9333EA]" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[#F3EAEF] pt-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7D707B] mb-3">
                  Tamanho Geral do Texto
                </h3>
                <div className="grid grid-cols-3 gap-2">
                  {(Object.keys(FONT_SIZE_OPTIONS) as FontSizeScaleId[]).map((sizeId) => {
                    const opt = FONT_SIZE_OPTIONS[sizeId];
                    const active = settings.fontSizeScale === sizeId;
                    return (
                      <button
                        key={sizeId}
                        type="button"
                        onClick={() => onUpdate({ fontSizeScale: sizeId })}
                        className={`rounded-xl border py-2.5 text-xs font-semibold transition cursor-pointer ${
                          active
                            ? 'border-[#3B323A] bg-[#3B323A] text-white'
                            : 'border-[#F3EAEF] bg-[#FFFDFB] text-[#7D707B] hover:text-[#3B323A]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {section === 'estilo' && (
            <>
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7D707B] mb-3">
                  Estilo dos Cartões
                </h3>
                <div className="space-y-2">
                  {(Object.keys(CARD_STYLE_OPTIONS) as CardStyleId[]).map((styleId) => {
                    const opt = CARD_STYLE_OPTIONS[styleId];
                    const active = settings.cardStyle === styleId;
                    return (
                      <button
                        key={styleId}
                        type="button"
                        onClick={() => onUpdate({ cardStyle: styleId })}
                        className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition cursor-pointer ${
                          active
                            ? 'border-[#EC4899] bg-[#FCE7F3]/25'
                            : 'border-[#F3EAEF] bg-[#FFFDFB] hover:border-[#D9C8D3]'
                        }`}
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#3B323A]">{opt.label}</p>
                          <p className="text-[11px] text-[#7D707B]">{opt.description}</p>
                        </div>
                        {active && <Check className="h-4 w-4 text-[#EC4899]" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[#F3EAEF] pt-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7D707B] mb-3">
                  Arredondamento das Bordas
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(CARD_RADIUS_OPTIONS) as CardRadiusId[]).map((radId) => {
                    const opt = CARD_RADIUS_OPTIONS[radId];
                    const active = settings.cardRadius === radId;
                    return (
                      <button
                        key={radId}
                        type="button"
                        onClick={() => onUpdate({ cardRadius: radId })}
                        className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition cursor-pointer ${
                          active
                            ? 'border-[#3B323A] bg-[#3B323A] text-white'
                            : 'border-[#F3EAEF] bg-[#FFFDFB] text-[#7D707B] hover:text-[#3B323A]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[#F3EAEF] pt-5 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7D707B]">
                  Fundo Ambiente & Destaques
                </h3>

                <label className="flex items-center justify-between rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] px-4 py-3 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-[#3B323A]">
                      Blobs de cor desfocados no fundo
                    </p>
                    <p className="text-[11px] text-[#7D707B]">
                      Efeito aquarela suave nos cantos da tela
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.showAmbientBlobs}
                    onChange={(e) => onUpdate({ showAmbientBlobs: e.target.checked })}
                    className="laurea-checkbox"
                  />
                </label>

                {settings.showAmbientBlobs && (
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'soft', label: 'Intensidade Suave' },
                        { id: 'vibrant', label: 'Intensidade Vibrante' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdate({ blobIntensity: opt.id })}
                        className={`rounded-xl border py-2 text-xs font-semibold cursor-pointer ${
                          settings.blobIntensity === opt.id
                            ? 'border-[#9333EA] bg-[#F3E8FF]/50 text-[#581C87]'
                            : 'border-[#F3EAEF] bg-[#FFFDFB] text-[#7D707B]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                <label className="flex items-center justify-between rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] px-4 py-3 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-[#3B323A]">
                      Marca-texto pastel no título
                    </p>
                    <p className="text-[11px] text-[#7D707B]">
                      Destaque colorido atrás da palavra final da capa
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.showHighlightUnderline}
                    onChange={(e) => onUpdate({ showHighlightUnderline: e.target.checked })}
                    className="laurea-checkbox"
                  />
                </label>
              </div>
            </>
          )}

          {section === 'capa' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7D707B] mb-1">
                  Textos da Página Inicial
                </h3>
                <p className="text-xs text-[#7D707B]">
                  Personalize o cabeçalho da sua página inicial para refletir seu objetivo atual.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3B323A] mb-1">
                  Frase de inspiração (topo)
                </label>
                <input
                  type="text"
                  value={settings.heroTagline}
                  onChange={(e) => onUpdate({ heroTagline: e.target.value })}
                  placeholder={DEFAULT_DESIGN_SETTINGS.heroTagline}
                  className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-sm text-[#3B323A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3B323A] mb-1">
                  Título principal
                </label>
                <input
                  type="text"
                  value={settings.heroTitlePrefix}
                  onChange={(e) => onUpdate({ heroTitlePrefix: e.target.value })}
                  placeholder={DEFAULT_DESIGN_SETTINGS.heroTitlePrefix}
                  className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-sm text-[#3B323A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3B323A] mb-1">
                  Palavra em destaque (itálico)
                </label>
                <input
                  type="text"
                  value={settings.heroTitleHighlight}
                  onChange={(e) => onUpdate({ heroTitleHighlight: e.target.value })}
                  placeholder={DEFAULT_DESIGN_SETTINGS.heroTitleHighlight}
                  className="w-full rounded-xl border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-2 text-sm text-[#3B323A]"
                />
              </div>

              <div className="rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-4">
                <p className="text-[11px] font-medium text-[#7D707B] mb-1">Pré-visualização:</p>
                <p className="font-editorial text-xl font-semibold text-[#3B323A]">
                  {settings.heroTitlePrefix || DEFAULT_DESIGN_SETTINGS.heroTitlePrefix}{' '}
                  <span className="editorial-highlight italic">
                    {settings.heroTitleHighlight || DEFAULT_DESIGN_SETTINGS.heroTitleHighlight}
                  </span>
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#F3EAEF] px-4 py-3 bg-[#FFFDFB] sm:px-6">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#F3EAEF] bg-white px-3.5 py-2 text-xs font-semibold text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restaurar padrão
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#3B323A] px-5 py-2 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" />
            Concluir
          </button>
        </div>
      </aside>
    </div>
  );
};
