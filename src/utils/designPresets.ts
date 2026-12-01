import {
  CardRadiusId,
  CardStyleId,
  DesignSettings,
  DesignThemePresetId,
  EditorialFontId,
  FontSizeScaleId,
  UiFontId,
  WallpaperPresetId,
} from '../types';

export interface DesignThemePreset {
  id: DesignThemePresetId;
  name: string;
  subtitle: string;
  isDark: boolean;
  bgCanvas: string;
  surfaceCard: string;
  surfaceMuted: string;
  textPrimary: string;
  textSecondary: string;
  borderSubtle: string;
  accentPrimary: string;
  accentSecondary: string;
  blobTop: string;
  blobBottom: string;
}

export const DESIGN_THEME_PRESETS: Record<DesignThemePresetId, DesignThemePreset> = {
  classic: {
    id: 'classic',
    name: 'Clássico Läurea',
    subtitle: 'Rosa & Lavanda em papel branco-creme',
    isDark: false,
    bgCanvas: '#FFFDFB',
    surfaceCard: '#FFFFFF',
    surfaceMuted: '#FFF9FC',
    textPrimary: '#3B323A',
    textSecondary: '#7D707B',
    borderSubtle: '#F3EAEF',
    accentPrimary: '#EC4899',
    accentSecondary: '#9333EA',
    blobTop: '#FCE7F3',
    blobBottom: '#F3E8FF',
  },
  botanical: {
    id: 'botanical',
    name: 'Jardim Botânico',
    subtitle: 'Menta & Sálvia com calma orgânica',
    isDark: false,
    bgCanvas: '#F8FCF9',
    surfaceCard: '#FFFFFF',
    surfaceMuted: '#F1FBF4',
    textPrimary: '#24352D',
    textSecondary: '#5F746A',
    borderSubtle: '#E2F2E8',
    accentPrimary: '#10B981',
    accentSecondary: '#0D9488',
    blobTop: '#DCFCE7',
    blobBottom: '#CCFBF1',
  },
  sunset: {
    id: 'sunset',
    name: 'Pôr do Sol Suave',
    subtitle: 'Pêssego & Terracota acolhedor',
    isDark: false,
    bgCanvas: '#FFFBF7',
    surfaceCard: '#FFFFFF',
    surfaceMuted: '#FFF5EC',
    textPrimary: '#3D2C26',
    textSecondary: '#7D665E',
    borderSubtle: '#F6E6DB',
    accentPrimary: '#F97316',
    accentSecondary: '#E11D48',
    blobTop: '#FFEDD5',
    blobBottom: '#FFE4E6',
  },
  lilac: {
    id: 'lilac',
    name: 'Atelier Ametista',
    subtitle: 'Lavanda & Violeta para foco criativo',
    isDark: false,
    bgCanvas: '#FCF9FF',
    surfaceCard: '#FFFFFF',
    surfaceMuted: '#F7F1FF',
    textPrimary: '#33293F',
    textSecondary: '#736584',
    borderSubtle: '#ECE2F8',
    accentPrimary: '#9333EA',
    accentSecondary: '#6366F1',
    blobTop: '#F3E8FF',
    blobBottom: '#E0E7FF',
  },
  parchment: {
    id: 'parchment',
    name: 'Papel Pergaminho',
    subtitle: 'Creme literário & Âmbar clássico',
    isDark: false,
    bgCanvas: '#FBF7EE',
    surfaceCard: '#FFFEFA',
    surfaceMuted: '#F6EFE0',
    textPrimary: '#2F261F',
    textSecondary: '#736558',
    borderSubtle: '#EAE0CD',
    accentPrimary: '#D97706',
    accentSecondary: '#92400E',
    blobTop: '#FEF3C7',
    blobBottom: '#FDE68A',
  },
  plum_dark: {
    id: 'plum_dark',
    name: 'Noturno Ameixa',
    subtitle: 'Fundo escuro suave para estudos à noite',
    isDark: true,
    bgCanvas: '#1A151B',
    surfaceCard: '#251E27',
    surfaceMuted: '#2F2632',
    textPrimary: '#F8EFF6',
    textSecondary: '#C2B3C0',
    borderSubtle: '#3B303E',
    accentPrimary: '#F472B6',
    accentSecondary: '#C084FC',
    blobTop: '#4A1D38',
    blobBottom: '#351D52',
  },
};

export interface WallpaperPresetMeta {
  id: WallpaperPresetId;
  name: string;
  description: string;
}

export const WALLPAPER_PRESETS: WallpaperPresetMeta[] = [
  {
    id: 'none',
    name: 'Liso Editorial',
    description: 'Fundo limpo apenas com a cor base',
  },
  {
    id: 'dot_grid',
    name: 'Papel Pontilhado',
    description: 'Pontos suaves estilo bullet journal',
  },
  {
    id: 'lined_paper',
    name: 'Caderno Pautado',
    description: 'Linhas horizontais delicadas de folha',
  },
  {
    id: 'grid_paper',
    name: 'Quadriculado',
    description: 'Grade milimetrada minimalista',
  },
  {
    id: 'linen',
    name: 'Linho Artesanal',
    description: 'Textura orgânica de papel de algodão',
  },
  {
    id: 'botanical_waves',
    name: 'Aquarela Pastel',
    description: 'Gradiente suave em camadas fluidas',
  },
  {
    id: 'terrazzo',
    name: 'Confete Editorial',
    description: 'Pequenos pontos em tons pastéis',
  },
  {
    id: 'custom_image',
    name: 'Imagem / Foto',
    description: 'Envie sua foto ou cole um link',
  },
];

export const EDITORIAL_FONT_OPTIONS: Record<
  EditorialFontId,
  { id: EditorialFontId; name: string; sample: string; family: string; category: string }
> = {
  playfair: {
    id: 'playfair',
    name: 'Playfair Display',
    sample: 'Editorial Clássica',
    family: "'Playfair Display', Georgia, serif",
    category: 'Serifada',
  },
  cormorant: {
    id: 'cormorant',
    name: 'Cormorant Garamond',
    sample: 'Literária Delicada',
    family: "'Cormorant Garamond', Georgia, serif",
    category: 'Serifada',
  },
  lora: {
    id: 'lora',
    name: 'Lora',
    sample: 'Contemporânea Fluida',
    family: "'Lora', Georgia, serif",
    category: 'Serifada',
  },
  dm_serif: {
    id: 'dm_serif',
    name: 'DM Serif Display',
    sample: 'Marcante & Moderna',
    family: "'DM Serif Display', Georgia, serif",
    category: 'Serifada',
  },
  jakarta: {
    id: 'jakarta',
    name: 'Plus Jakarta Sans',
    sample: 'Minimalista Limpa',
    family: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
    category: 'Sem Serifa',
  },
};

export const UI_FONT_OPTIONS: Record<
  UiFontId,
  { id: UiFontId; name: string; subtitle: string; family: string }
> = {
  jakarta: {
    id: 'jakarta',
    name: 'Plus Jakarta Sans',
    subtitle: 'Geométrica suave (padrão)',
    family: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
  },
  inter: {
    id: 'inter',
    name: 'Inter',
    subtitle: 'Precisão analítica e leitura nítida',
    family: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
  },
  dm_sans: {
    id: 'dm_sans',
    name: 'DM Sans',
    subtitle: 'Humanista leve e arejada',
    family: "'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif",
  },
  nunito: {
    id: 'nunito',
    name: 'Nunito',
    subtitle: 'Arredondada e acolhedora',
    family: "'Nunito', -apple-system, BlinkMacSystemFont, sans-serif",
  },
};

export const CARD_RADIUS_OPTIONS: Record<
  CardRadiusId,
  { id: CardRadiusId; label: string; px: string }
> = {
  sharp: { id: 'sharp', label: 'Reto (8px)', px: '8px' },
  soft: { id: 'soft', label: 'Suave (16px)', px: '16px' },
  editorial: { id: 'editorial', label: 'Editorial (24px)', px: '24px' },
  organic: { id: 'organic', label: 'Orgânico (32px)', px: '32px' },
};

export const CARD_STYLE_OPTIONS: Record<
  CardStyleId,
  { id: CardStyleId; label: string; description: string }
> = {
  elevated: {
    id: 'elevated',
    label: 'Elevação Suave',
    description: 'Sombra delicada e borda sutil',
  },
  bordered: {
    id: 'bordered',
    label: 'Plano com Borda',
    description: 'Traço limpo sem sombra',
  },
  glass: {
    id: 'glass',
    label: 'Vidro Translúcido',
    description: 'Efeito fosco deixando o papel de fundo aparecer',
  },
};

export const FONT_SIZE_OPTIONS: Record<
  FontSizeScaleId,
  { id: FontSizeScaleId; label: string; px: string }
> = {
  compact: { id: 'compact', label: 'Compacto', px: '14.5px' },
  default: { id: 'default', label: 'Padrão', px: '16px' },
  comfortable: { id: 'comfortable', label: 'Confortável', px: '17.5px' },
};

export const DEFAULT_DESIGN_SETTINGS: DesignSettings = {
  themePreset: 'classic',
  editorialFont: 'playfair',
  uiFont: 'jakarta',
  fontSizeScale: 'default',
  cardRadius: 'editorial',
  cardStyle: 'elevated',
  showAmbientBlobs: true,
  blobIntensity: 'soft',
  heroTagline: 'Foco leve, mente criativa',
  heroTitlePrefix: 'Meu caderno de estudos',
  heroTitleHighlight: 'autoral.',
  showHighlightUnderline: true,
  wallpaperPreset: 'none',
  customWallpaperUrl: '',
  wallpaperOpacity: 0.7,
  wallpaperBlur: 0,
};

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return `rgba(236, 72, 153, ${alpha})`;
  }
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function getWallpaperCssProps(
  settings: DesignSettings,
  preset: DesignThemePreset
): {
  image: string;
  size: string;
  repeat: string;
  position: string;
  opacity: string;
  blur: string;
} {
  const wp = settings.wallpaperPreset ?? 'none';
  const opacity = String(
    typeof settings.wallpaperOpacity === 'number'
      ? Math.min(1, Math.max(0.05, settings.wallpaperOpacity))
      : 0.7
  );
  const blurPx =
    typeof settings.wallpaperBlur === 'number'
      ? Math.min(20, Math.max(0, settings.wallpaperBlur))
      : 0;
  const blur = blurPx > 0 ? `blur(${blurPx}px)` : 'none';

  const accentPrimary = settings.customAccentPrimary?.trim() || preset.accentPrimary;
  const accentSecondary = settings.customAccentSecondary?.trim() || preset.accentSecondary;
  const lineColor = preset.isDark ? 'rgba(255,255,255,0.12)' : 'rgba(59,50,58,0.11)';
  const dotColor = preset.isDark ? 'rgba(255,255,255,0.18)' : 'rgba(59,50,58,0.16)';

  if (wp === 'custom_image' && settings.customWallpaperUrl?.trim()) {
    const safeUrl = settings.customWallpaperUrl.trim().replace(/"/g, '%22');
    return {
      image: `url("${safeUrl}")`,
      size: 'cover',
      repeat: 'no-repeat',
      position: 'center center',
      opacity,
      blur,
    };
  }

  if (wp === 'dot_grid') {
    return {
      image: `radial-gradient(${dotColor} 1.35px, transparent 1.35px)`,
      size: '22px 22px',
      repeat: 'repeat',
      position: '0 0',
      opacity,
      blur,
    };
  }

  if (wp === 'lined_paper') {
    return {
      image: `repeating-linear-gradient(to bottom, transparent 0px, transparent 27px, ${lineColor} 28px)`,
      size: '100% 28px',
      repeat: 'repeat',
      position: '0 0',
      opacity,
      blur,
    };
  }

  if (wp === 'grid_paper') {
    return {
      image: `linear-gradient(to right, ${lineColor} 1px, transparent 1px), linear-gradient(to bottom, ${lineColor} 1px, transparent 1px)`,
      size: '26px 26px',
      repeat: 'repeat',
      position: '0 0',
      opacity,
      blur,
    };
  }

  if (wp === 'linen') {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48"><path d="M0 12h48M0 36h48M12 0v48M36 0v48" stroke="${encodeURIComponent(
      lineColor
    )}" stroke-width="0.6" stroke-dasharray="3 3"/><circle cx="24" cy="24" r="0.8" fill="${encodeURIComponent(
      dotColor
    )}"/></svg>`;
    return {
      image: `url("data:image/svg+xml,${svg}")`,
      size: '48px 48px',
      repeat: 'repeat',
      position: '0 0',
      opacity,
      blur,
    };
  }

  if (wp === 'botanical_waves') {
    return {
      image: `radial-gradient(ellipse at 12% 18%, ${hexToRgba(
        accentPrimary,
        preset.isDark ? 0.28 : 0.22
      )} 0%, transparent 55%), radial-gradient(ellipse at 85% 22%, ${hexToRgba(
        accentSecondary,
        preset.isDark ? 0.26 : 0.18
      )} 0%, transparent 52%), radial-gradient(ellipse at 50% 90%, ${hexToRgba(
        accentPrimary,
        preset.isDark ? 0.2 : 0.16
      )} 0%, transparent 60%)`,
      size: 'cover',
      repeat: 'no-repeat',
      position: 'center',
      opacity,
      blur,
    };
  }

  if (wp === 'terrazzo') {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><circle cx="20" cy="24" r="3.5" fill="${encodeURIComponent(
      hexToRgba(accentPrimary, 0.32)
    )}"/><path d="M72 18l8 5-4 8z" fill="${encodeURIComponent(
      hexToRgba(accentSecondary, 0.28)
    )}"/><circle cx="96" cy="76" r="4" fill="${encodeURIComponent(
      hexToRgba('#10B981', 0.28)
    )}"/><rect x="34" y="78" width="7" height="7" rx="2" transform="rotate(24 37 81)" fill="${encodeURIComponent(
      hexToRgba('#F59E0B', 0.3)
    )}"/><circle cx="62" cy="56" r="2.5" fill="${encodeURIComponent(dotColor)}"/></svg>`;
    return {
      image: `url("data:image/svg+xml,${svg}")`,
      size: '120px 120px',
      repeat: 'repeat',
      position: '0 0',
      opacity,
      blur,
    };
  }

  return {
    image: 'none',
    size: 'auto',
    repeat: 'no-repeat',
    position: 'center',
    opacity: '0',
    blur: 'none',
  };
}

export function mergeWithDefaultDesignSettings(
  partial?: Partial<DesignSettings> | null
): DesignSettings {
  return {
    ...DEFAULT_DESIGN_SETTINGS,
    ...(partial ?? {}),
  };
}

export function applyDesignSettingsToDocument(raw?: DesignSettings | null): void {
  if (typeof document === 'undefined') return;
  const settings = mergeWithDefaultDesignSettings(raw);
  const preset = DESIGN_THEME_PRESETS[settings.themePreset] ?? DESIGN_THEME_PRESETS.classic;

  const bgCanvas = settings.customBgCanvas?.trim() || preset.bgCanvas;
  const accentPrimary = settings.customAccentPrimary?.trim() || preset.accentPrimary;
  const accentSecondary = settings.customAccentSecondary?.trim() || preset.accentSecondary;

  const editorialFont =
    EDITORIAL_FONT_OPTIONS[settings.editorialFont]?.family ??
    EDITORIAL_FONT_OPTIONS.playfair.family;
  const uiFont = UI_FONT_OPTIONS[settings.uiFont]?.family ?? UI_FONT_OPTIONS.jakarta.family;
  const radiusPx = CARD_RADIUS_OPTIONS[settings.cardRadius]?.px ?? '24px';
  const fontSizePx = FONT_SIZE_OPTIONS[settings.fontSizeScale]?.px ?? '16px';

  let cardSurface = preset.surfaceCard;
  let cardShadow = preset.isDark
    ? '0 8px 28px -10px rgba(0, 0, 0, 0.45)'
    : '0 4px 20px -8px rgba(59, 50, 58, 0.05)';
  let cardBackdrop = 'none';

  if (settings.cardStyle === 'bordered') {
    cardShadow = 'none';
  } else if (settings.cardStyle === 'glass') {
    cardSurface = preset.isDark ? 'rgba(37, 30, 39, 0.78)' : 'rgba(255, 255, 255, 0.78)';
    cardBackdrop = 'blur(14px)';
  }

  const blobOpacity = !settings.showAmbientBlobs
    ? '0'
    : settings.blobIntensity === 'vibrant'
      ? preset.isDark
        ? '0.72'
        : '0.88'
      : preset.isDark
        ? '0.45'
        : '0.6';

  const blobTop = settings.customAccentPrimary?.trim()
    ? hexToRgba(accentPrimary, preset.isDark ? 0.35 : 0.24)
    : preset.blobTop;
  const blobBottom = settings.customAccentSecondary?.trim()
    ? hexToRgba(accentSecondary, preset.isDark ? 0.35 : 0.22)
    : preset.blobBottom;

  const highlightBg = settings.showHighlightUnderline
    ? `linear-gradient(120deg, ${hexToRgba(accentPrimary, preset.isDark ? 0.32 : 0.2)} 0%, ${hexToRgba(
        accentSecondary,
        preset.isDark ? 0.32 : 0.2
      )} 100%)`
    : 'transparent';

  const wallpaper = getWallpaperCssProps(settings, preset);

  const root = document.documentElement;
  root.style.setProperty('--bg-canvas', bgCanvas);
  root.style.setProperty('--surface-card', cardSurface);
  root.style.setProperty('--surface-card-solid', preset.surfaceCard);
  root.style.setProperty('--surface-muted', preset.surfaceMuted);
  root.style.setProperty('--text-primary', preset.textPrimary);
  root.style.setProperty('--text-secondary', preset.textSecondary);
  root.style.setProperty('--border-subtle', preset.borderSubtle);
  root.style.setProperty('--accent-primary', accentPrimary);
  root.style.setProperty('--accent-secondary', accentSecondary);
  root.style.setProperty('--blob-top', blobTop);
  root.style.setProperty('--blob-bottom', blobBottom);
  root.style.setProperty('--blob-opacity', blobOpacity);
  root.style.setProperty('--highlight-bg', highlightBg);
  root.style.setProperty('--font-editorial', editorialFont);
  root.style.setProperty('--font-ui', uiFont);
  root.style.setProperty('--card-radius', radiusPx);
  root.style.setProperty('--card-shadow', cardShadow);
  root.style.setProperty('--card-backdrop', cardBackdrop);
  root.style.setProperty('--ui-font-size', fontSizePx);

  root.style.setProperty('--wallpaper-image', wallpaper.image);
  root.style.setProperty('--wallpaper-size', wallpaper.size);
  root.style.setProperty('--wallpaper-repeat', wallpaper.repeat);
  root.style.setProperty('--wallpaper-position', wallpaper.position);
  root.style.setProperty('--wallpaper-opacity', wallpaper.opacity);
  root.style.setProperty('--wallpaper-blur', wallpaper.blur);

  root.dataset.laureaTheme = preset.id;
  root.dataset.laureaDark = preset.isDark ? 'true' : 'false';
  const isCustom =
    settings.themePreset !== 'classic' ||
    Boolean(settings.customBgCanvas) ||
    Boolean(settings.customAccentPrimary) ||
    Boolean(settings.customAccentSecondary) ||
    settings.cardStyle !== 'elevated';
  root.dataset.laureaCustomized = isCustom ? 'true' : 'false';
}
