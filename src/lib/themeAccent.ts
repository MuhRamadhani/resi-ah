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

  // Neutral hexes (e.g. Slate) keep subtle monochrome saturation
  const isNeutral = s < 16;

  // Adjust lightness for crisp readability in both light and dark modes
  const primaryL = dark ? Math.max(50, Math.min(64, l + 10)) : Math.max(26, Math.min(44, l));
  const primaryS = Math.min(86, s);
  const primaryRgb = hslToRgb(h, primaryS, primaryL);
  const lum = relativeLuminance(primaryRgb.r, primaryRgb.g, primaryRgb.b);

  const primaryStr = `${h} ${primaryS}% ${primaryL}%`;
  const primaryFg = lum > 0.48 ? "222 47% 11%" : "0 0% 100%";

  const accentStr = dark
    ? `${h} ${isNeutral ? 14 : Math.min(42, Math.max(22, primaryS - 22))}% 19%`
    : `${h} ${isNeutral ? 18 : Math.min(54, Math.max(28, primaryS - 8))}% 93%`;
  const accentFg = dark
    ? `${h} ${isNeutral ? 22 : Math.min(85, Math.max(48, primaryS))}% 84%`
    : `${h} ${isNeutral ? 30 : Math.min(80, Math.max(36, primaryS))}% 22%`;

  // Harmonized full-theme surface palette
  const lightBgSat = isNeutral ? 14 : Math.min(28, Math.max(16, Math.round(s * 0.34)));
  const lightBorderSat = isNeutral ? 14 : Math.min(24, Math.max(14, Math.round(s * 0.28)));

  const darkBgSat = isNeutral ? 14 : Math.min(28, Math.max(18, Math.round(s * 0.34)));
  const darkSurfaceSat = isNeutral ? 14 : Math.min(24, Math.max(14, Math.round(s * 0.28)));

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

  if (dark) {
    root.setProperty("--background", `${h} ${darkBgSat}% 7%`);
    root.setProperty("--foreground", `${h} 18% 96%`);
    root.setProperty("--surface", `${h} ${darkSurfaceSat}% 11%`);
    root.setProperty("--card", `${h} ${darkSurfaceSat}% 11%`);
    root.setProperty("--card-foreground", `${h} 18% 96%`);
    root.setProperty("--popover", `${h} ${darkSurfaceSat}% 13%`);
    root.setProperty("--popover-foreground", `${h} 18% 96%`);
    root.setProperty("--elevated", `${h} ${darkSurfaceSat}% 15%`);
    root.setProperty("--secondary", `${h} ${darkSurfaceSat}% 16%`);
    root.setProperty("--secondary-foreground", `${h} 18% 93%`);
    root.setProperty("--muted", `${h} ${darkSurfaceSat}% 15%`);
    root.setProperty("--muted-foreground", `${h} 14% 68%`);
    root.setProperty("--border", `${h} ${Math.max(10, darkSurfaceSat - 4)}% 22%`);
    root.setProperty("--input", `${h} ${Math.max(10, darkSurfaceSat - 4)}% 24%`);
    root.setProperty("--sidebar-background", `${h} ${darkBgSat}% 9%`);
    root.setProperty("--sidebar-foreground", `${h} 15% 74%`);
    root.setProperty("--sidebar-border", `${h} ${Math.max(10, darkSurfaceSat - 4)}% 19%`);
    root.setProperty(
      "--shadow-card",
      "0 4px 16px -4px rgba(0, 0, 0, 0.42), 0 12px 32px -12px rgba(0, 0, 0, 0.55)"
    );
    root.setProperty(
      "--shadow-card-hover",
      `0 8px 24px -6px rgba(0, 0, 0, 0.52), 0 16px 38px -12px hsla(${h}, ${Math.min(60, primaryS)}%, 40%, 0.16)`
    );
  } else {
    root.setProperty("--background", `${h} ${lightBgSat}% 97%`);
    root.setProperty("--foreground", `${h} 28% 12%`);
    root.setProperty("--surface", "0 0% 100%");
    root.setProperty("--card", "0 0% 100%");
    root.setProperty("--card-foreground", `${h} 28% 12%`);
    root.setProperty("--popover", "0 0% 100%");
    root.setProperty("--popover-foreground", `${h} 28% 12%`);
    root.setProperty("--elevated", `${h} ${Math.max(12, lightBgSat)}% 95%`);
    root.setProperty("--secondary", `${h} ${Math.max(12, lightBgSat - 2)}% 95%`);
    root.setProperty("--secondary-foreground", `${h} 28% 16%`);
    root.setProperty("--muted", `${h} ${Math.max(10, lightBgSat - 4)}% 95%`);
    root.setProperty("--muted-foreground", `${h} 14% 38%`);
    root.setProperty("--border", `${h} ${lightBorderSat}% 88%`);
    root.setProperty("--input", `${h} ${lightBorderSat}% 86%`);
    root.setProperty("--sidebar-background", `${h} ${Math.max(8, lightBgSat - 8)}% 99%`);
    root.setProperty("--sidebar-foreground", `${h} 18% 28%`);
    root.setProperty("--sidebar-border", `${h} ${lightBorderSat}% 89%`);
    root.setProperty(
      "--shadow-card",
      `0 1px 2px hsla(${h}, 24%, 18%, 0.04), 0 6px 18px -6px hsla(${h}, 32%, 22%, 0.08)`
    );
    root.setProperty(
      "--shadow-card-hover",
      `0 2px 6px hsla(${h}, 26%, 18%, 0.06), 0 12px 28px -8px hsla(${h}, 38%, 26%, 0.13)`
    );
  }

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
