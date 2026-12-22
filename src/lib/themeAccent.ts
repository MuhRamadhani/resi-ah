export type ThemeAccentPreset = {
  id: string;
  label: string;
  hex: string;
};

export const THEME_ACCENT_STORAGE_KEY = "theme-accent-v1";
export const DEFAULT_THEME_ACCENT = "#0f766e";

export const THEME_ACCENT_PRESETS: ThemeAccentPreset[] = [
  { id: "teal", label: "Teal", hex: "#0f766e" },
  { id: "emerald", label: "Emerald", hex: "#059669" },
  { id: "blue", label: "Ocean", hex: "#2563eb" },
  { id: "indigo", label: "Indigo", hex: "#4f46e5" },
  { id: "amber", label: "Amber", hex: "#d97706" },
  { id: "rose", label: "Rose", hex: "#e11d48" },
  { id: "slate", label: "Slate", hex: "#334155" },
];

function isValidHex(input: string): boolean {
  return /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.test(input.trim());
}

export function normalizeHex(input: string): string {
  const clean = input.trim();
  if (!isValidHex(clean)) return DEFAULT_THEME_ACCENT;
  if (clean.length === 4) {
    const r = clean[1];
    const g = clean[2];
    const b = clean[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return clean.toLowerCase();
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const n = normalizeHex(hex).slice(1);
  return {
    r: parseInt(n.slice(0, 2), 16),
    g: parseInt(n.slice(2, 4), 16),
    b: parseInt(n.slice(4, 6), 16),
  };
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

function relativeLuminance(r: number, g: number, b: number): number {
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  const sn = s / 100;
  const ln = l / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = ln - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;

  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }

  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  };
}

export function getSavedThemeAccent(): string {
  if (typeof window === "undefined") return DEFAULT_THEME_ACCENT;
  const stored = localStorage.getItem(THEME_ACCENT_STORAGE_KEY);
  return stored && isValidHex(stored) ? normalizeHex(stored) : DEFAULT_THEME_ACCENT;
}

export function applyThemeAccent(hexInput: string, isDark?: boolean) {
  if (typeof document === "undefined") return;
  const hex = normalizeHex(hexInput);
  const dark = isDark ?? document.documentElement.classList.contains("dark");
  const { r, g, b } = hexToRgb(hex);
  const { h, s, l } = rgbToHsl(r, g, b);

  // Adjust lightness slightly for crisp readability in both light and dark modes
  const primaryL = dark ? Math.max(48, Math.min(64, l + 10)) : Math.max(24, Math.min(44, l));
  const primaryS = Math.min(86, s);
  const primaryRgb = hslToRgb(h, primaryS, primaryL);
  const lum = relativeLuminance(primaryRgb.r, primaryRgb.g, primaryRgb.b);

  const primaryStr = `${h} ${primaryS}% ${primaryL}%`;
  const primaryFg = lum > 0.48 ? "222 47% 11%" : "0 0% 100%";

  const accentStr = dark ? `${h} ${Math.min(42, Math.max(20, primaryS - 24))}% 20%` : `${h} ${Math.min(58, Math.max(24, primaryS))}% 91%`;
  const accentFg = dark ? `${h} ${Math.min(85, Math.max(40, primaryS))}% 82%` : `${h} ${Math.min(82, Math.max(30, primaryS))}% 20%`;

  const root = document.documentElement.style;
  root.setProperty("--primary", primaryStr);
  root.setProperty("--primary-foreground", primaryFg);
  root.setProperty("--ring", primaryStr);
  root.setProperty("--accent", accentStr);
  root.setProperty("--accent-foreground", accentFg);
  root.setProperty("--sidebar-primary", primaryStr);
  root.setProperty("--sidebar-primary-foreground", primaryFg);
  root.setProperty("--sidebar-accent", accentStr);
  root.setProperty("--sidebar-accent-foreground", accentFg);
  root.setProperty("--sidebar-ring", primaryStr);

  // Sync browser theme-color meta tag
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", hex);
  }
}

export function setThemeAccent(hexInput: string) {
  const hex = normalizeHex(hexInput);
  if (typeof window !== "undefined") {
    localStorage.setItem(THEME_ACCENT_STORAGE_KEY, hex);
    window.dispatchEvent(new CustomEvent("theme-accent-change", { detail: hex }));
  }
  applyThemeAccent(hex);
}

export function resetThemeAccent() {
  setThemeAccent(DEFAULT_THEME_ACCENT);
}
