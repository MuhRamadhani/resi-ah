import { flushSync } from "react-dom";

export type ThemePreset = {
  id: string;
  label: string;
  subtitle: string;
  swatches: [string, string, string];
  primaryHex: string;
  mode?: "light" | "dark";
  light?: Record<string, string>;
  dark?: Record<string, string>;
};

export const THEME_ACCENT_STORAGE_KEY = "theme-accent-v2";
export const THEME_PRESET_STORAGE_KEY = "theme-preset-v3";
export const DEFAULT_THEME_PRESET_ID = "tosca";
export const DEFAULT_THEME_ACCENT = "#0f766e";

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: "tosca",
    label: "Tosca Klasik",
    subtitle: "Segar & profesional",
    swatches: ["#ccebe8", "#f3fbfa", "#0f766e"],
    primaryHex: "#0f766e",
    mode: "light",
    light: {
      "--background": "175 22% 97%",
      "--foreground": "175 28% 12%",
      "--surface": "0 0% 100%",
      "--card": "0 0% 100%",
      "--card-foreground": "175 28% 12%",
      "--popover": "0 0% 100%",
      "--popover-foreground": "175 28% 12%",
      "--elevated": "175 20% 95%",
      "--primary": "175 77% 26%",
      "--primary-foreground": "0 0% 100%",
      "--secondary": "175 18% 95%",
      "--secondary-foreground": "175 28% 16%",
      "--muted": "175 16% 95%",
      "--muted-foreground": "175 14% 38%",
      "--accent": "175 48% 93%",
      "--accent-foreground": "175 78% 22%",
      "--border": "175 18% 88%",
      "--input": "175 18% 86%",
      "--ring": "175 77% 26%",
      "--sidebar-background": "175 12% 99%",
      "--sidebar-foreground": "175 18% 28%",
      "--sidebar-border": "175 18% 89%",
      "--sidebar-accent": "175 48% 93%",
      "--sidebar-accent-foreground": "175 78% 22%",
    },
    dark: {
      "--primary": "173 66% 56%",
      "--primary-foreground": "222 47% 9%",
      "--ring": "173 66% 56%",
      "--accent": "175 28% 19%",
      "--accent-foreground": "173 70% 84%",
    },
  },
  {
    id: "samudra",
    label: "Biru Samudra",
    subtitle: "Tenang & tepercaya",
    swatches: ["#cfe2fb", "#f2f7fe", "#1d4ed8"],
    primaryHex: "#1d4ed8",
    mode: "light",
    light: {
      "--background": "218 42% 97%",
      "--foreground": "222 34% 13%",
      "--surface": "0 0% 100%",
      "--card": "0 0% 100%",
      "--card-foreground": "222 34% 13%",
      "--popover": "0 0% 100%",
      "--popover-foreground": "222 34% 13%",
      "--elevated": "218 32% 94%",
      "--primary": "224 76% 48%",
      "--primary-foreground": "0 0% 100%",
      "--secondary": "218 30% 94%",
      "--secondary-foreground": "222 30% 18%",
      "--muted": "218 24% 94%",
      "--muted-foreground": "218 16% 39%",
      "--accent": "218 72% 93%",
      "--accent-foreground": "224 70% 30%",
      "--border": "218 24% 88%",
      "--input": "218 24% 86%",
      "--ring": "224 76% 48%",
      "--sidebar-background": "218 30% 99%",
      "--sidebar-foreground": "220 20% 28%",
      "--sidebar-border": "218 24% 89%",
      "--sidebar-accent": "218 68% 93%",
      "--sidebar-accent-foreground": "224 70% 30%",
    },
    dark: {
      "--primary": "217 91% 72%",
      "--primary-foreground": "224 46% 10%",
      "--ring": "217 91% 72%",
      "--accent": "222 32% 20%",
      "--accent-foreground": "217 88% 86%",
    },
  },
  {
    id: "zamrud",
    label: "Zamrud Finansial",
    subtitle: "Bersih & presisi",
    swatches: ["#c7ebd9", "#f2fbf6", "#047857"],
    primaryHex: "#047857",
    mode: "light",
    light: {
      "--background": "152 34% 97%",
      "--foreground": "156 30% 12%",
      "--surface": "0 0% 100%",
      "--card": "0 0% 100%",
      "--card-foreground": "156 30% 12%",
      "--popover": "0 0% 100%",
      "--popover-foreground": "156 30% 12%",
      "--elevated": "152 26% 94%",
      "--primary": "161 94% 24%",
      "--primary-foreground": "0 0% 100%",
      "--secondary": "152 24% 94%",
      "--secondary-foreground": "156 26% 16%",
      "--muted": "152 20% 94%",
      "--muted-foreground": "154 14% 38%",
      "--accent": "152 50% 92%",
      "--accent-foreground": "160 80% 20%",
      "--border": "152 20% 87%",
      "--input": "152 20% 85%",
      "--ring": "161 94% 24%",
      "--sidebar-background": "152 24% 99%",
      "--sidebar-foreground": "154 18% 28%",
      "--sidebar-border": "152 20% 88%",
      "--sidebar-accent": "152 48% 92%",
      "--sidebar-accent-foreground": "160 80% 20%",
    },
    dark: {
      "--primary": "158 64% 56%",
      "--primary-foreground": "160 44% 9%",
      "--ring": "158 64% 56%",
      "--accent": "158 26% 19%",
      "--accent-foreground": "156 66% 82%",
    },
  },
  {
    id: "indigo",
    label: "Indigo Modern",
    subtitle: "Fokus & elegan",
    swatches: ["#d9d6fe", "#f5f4ff", "#4338ca"],
    primaryHex: "#4338ca",
    mode: "light",
    light: {
      "--background": "244 46% 97%",
      "--foreground": "244 32% 14%",
      "--surface": "0 0% 100%",
      "--card": "0 0% 100%",
      "--card-foreground": "244 32% 14%",
      "--popover": "0 0% 100%",
      "--popover-foreground": "244 32% 14%",
      "--elevated": "244 34% 94%",
      "--primary": "245 58% 51%",
      "--primary-foreground": "0 0% 100%",
      "--secondary": "244 32% 94%",
      "--secondary-foreground": "244 28% 18%",
      "--muted": "244 24% 94%",
      "--muted-foreground": "244 15% 40%",
      "--accent": "244 68% 93%",
      "--accent-foreground": "245 56% 32%",
      "--border": "244 24% 88%",
      "--input": "244 24% 86%",
      "--ring": "245 58% 51%",
      "--sidebar-background": "244 34% 99%",
      "--sidebar-foreground": "244 20% 28%",
      "--sidebar-border": "244 24% 89%",
      "--sidebar-accent": "244 62% 93%",
      "--sidebar-accent-foreground": "245 56% 32%",
    },
    dark: {
      "--primary": "238 86% 76%",
      "--primary-foreground": "238 42% 11%",
      "--ring": "238 86% 76%",
      "--accent": "240 28% 21%",
      "--accent-foreground": "238 84% 88%",
    },
  },
  {
    id: "kopi",
    label: "Kopi Hangat",
    subtitle: "Klasik & nyaman",
    swatches: ["#edd6c4", "#faf5f0", "#9a5b25"],
    primaryHex: "#9a5b25",
    mode: "light",
    light: {
      "--background": "30 38% 97%",
      "--foreground": "26 32% 14%",
      "--surface": "0 0% 100%",
      "--card": "0 0% 100%",
      "--card-foreground": "26 32% 14%",
      "--popover": "0 0% 100%",
      "--popover-foreground": "26 32% 14%",
      "--elevated": "30 30% 94%",
      "--primary": "28 61% 37%",
      "--primary-foreground": "0 0% 100%",
      "--secondary": "30 28% 93%",
      "--secondary-foreground": "26 28% 18%",
      "--muted": "30 22% 93%",
      "--muted-foreground": "26 14% 39%",
      "--accent": "30 50% 91%",
      "--accent-foreground": "28 62% 24%",
      "--border": "30 22% 87%",
      "--input": "30 22% 85%",
      "--ring": "28 61% 37%",
      "--sidebar-background": "30 28% 99%",
      "--sidebar-foreground": "26 20% 28%",
      "--sidebar-border": "30 22% 88%",
      "--sidebar-accent": "30 46% 91%",
      "--sidebar-accent-foreground": "28 62% 24%",
    },
    dark: {
      "--primary": "32 76% 64%",
      "--primary-foreground": "26 46% 10%",
      "--ring": "32 76% 64%",
      "--accent": "28 28% 20%",
      "--accent-foreground": "32 76% 84%",
    },
  },
  {
    id: "koral",
    label: "Koral Cerah",
    subtitle: "Aktif & bersemangat",
    swatches: ["#fdd0d5", "#fff3f4", "#be123c"],
    primaryHex: "#be123c",
    mode: "light",
    light: {
      "--background": "352 52% 97%",
      "--foreground": "348 32% 14%",
      "--surface": "0 0% 100%",
      "--card": "0 0% 100%",
      "--card-foreground": "348 32% 14%",
      "--popover": "0 0% 100%",
      "--popover-foreground": "348 32% 14%",
      "--elevated": "352 38% 94%",
      "--primary": "345 83% 41%",
      "--primary-foreground": "0 0% 100%",
      "--secondary": "352 34% 94%",
      "--secondary-foreground": "348 28% 18%",
      "--muted": "352 24% 94%",
      "--muted-foreground": "348 14% 40%",
      "--accent": "352 66% 93%",
      "--accent-foreground": "345 78% 30%",
      "--border": "352 24% 88%",
      "--input": "352 24% 86%",
      "--ring": "345 83% 41%",
      "--sidebar-background": "352 34% 99%",
      "--sidebar-foreground": "348 20% 28%",
      "--sidebar-border": "352 24% 89%",
      "--sidebar-accent": "352 62% 93%",
      "--sidebar-accent-foreground": "345 78% 30%",
    },
    dark: {
      "--primary": "349 88% 72%",
      "--primary-foreground": "345 46% 10%",
      "--ring": "349 88% 72%",
      "--accent": "348 30% 21%",
      "--accent-foreground": "349 86% 86%",
    },
  },
  {
    id: "malam",
    label: "Malam Tenang",
    subtitle: "Mode gelap minimal",
    swatches: ["#0f131d", "#1e2436", "#5eead4"],
    primaryHex: "#5eead4",
    mode: "dark",
    dark: {
      "--background": "224 28% 7%",
      "--foreground": "220 24% 95%",
      "--surface": "224 24% 11%",
      "--card": "224 24% 11%",
      "--card-foreground": "220 24% 95%",
      "--popover": "224 24% 13%",
      "--popover-foreground": "220 24% 95%",
      "--elevated": "224 22% 15%",
      "--primary": "171 77% 64%",
      "--primary-foreground": "222 47% 9%",
      "--secondary": "224 20% 15%",
      "--secondary-foreground": "220 20% 92%",
      "--muted": "224 19% 15%",
      "--muted-foreground": "220 13% 68%",
      "--accent": "174 26% 18%",
      "--accent-foreground": "171 72% 84%",
      "--border": "224 17% 20%",
      "--input": "224 17% 22%",
      "--ring": "171 77% 64%",
      "--sidebar-background": "224 28% 9%",
      "--sidebar-foreground": "220 14% 75%",
      "--sidebar-border": "224 17% 18%",
      "--sidebar-accent": "174 26% 18%",
      "--sidebar-accent-foreground": "171 72% 84%",
    },
  },
];

// Clean calm neutral-dark base applied for ALL presets when dark mode is enabled
const CALM_DARK_BASE: Record<string, string> = {
  "--background": "224 26% 8%",
  "--foreground": "220 24% 95%",
  "--surface": "224 22% 11%",
  "--card": "224 22% 11%",
  "--card-foreground": "220 24% 95%",
  "--popover": "224 22% 13%",
  "--popover-foreground": "220 24% 95%",
  "--elevated": "224 20% 15%",
  "--secondary": "224 19% 16%",
  "--secondary-foreground": "220 20% 92%",
  "--muted": "224 18% 15%",
  "--muted-foreground": "220 13% 68%",
  "--border": "224 16% 21%",
  "--input": "224 16% 23%",
  "--sidebar-background": "224 28% 9%",
  "--sidebar-foreground": "220 14% 75%",
  "--sidebar-border": "224 16% 18%",
  "--shadow-card": "0 4px 18px -4px rgba(0, 0, 0, 0.45), 0 12px 30px -12px rgba(0, 0, 0, 0.55)",
  "--shadow-card-hover": "0 10px 26px -6px rgba(0, 0, 0, 0.58), 0 18px 36px -12px rgba(0, 0, 0, 0.6)",
};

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
    r = c; g = x;
  } else if (h < 120) {
    r = x; g = c;
  } else if (h < 180) {
    g = c; b = x;
  } else if (h < 240) {
    g = x; b = c;
  } else if (h < 300) {
    r = x; b = c;
  } else {
    r = c; b = x;
  }

  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  };
}

export function getSavedThemePresetId(): string {
  if (typeof window === "undefined") return DEFAULT_THEME_PRESET_ID;
  const stored = localStorage.getItem(THEME_PRESET_STORAGE_KEY);
  if (stored === "custom" || THEME_PRESETS.some((p) => p.id === stored)) {
    return stored;
  }
  return DEFAULT_THEME_PRESET_ID;
}

export function getSavedThemeAccent(): string {
  if (typeof window === "undefined") return DEFAULT_THEME_ACCENT;
  const stored = localStorage.getItem(THEME_ACCENT_STORAGE_KEY);
  return stored && isValidHex(stored) ? normalizeHex(stored) : DEFAULT_THEME_ACCENT;
}

function setRootVars(vars: Record<string, string>) {
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries(vars)) {
    root.setProperty(k, v);
  }
}

export function applyThemePresetOrCustom(
  presetId: string,
  hexInput: string,
  isDark?: boolean,
) {
  if (typeof document === "undefined") return;
  const dark = isDark ?? document.documentElement.classList.contains("dark");
  const preset = THEME_PRESETS.find((p) => p.id === presetId);
  const root = document.documentElement.style;

  if (preset) {
    if (dark) {
      setRootVars(CALM_DARK_BASE);
      if (preset.dark) setRootVars(preset.dark);
      const pVal = preset.dark?.["--primary"] || "171 77% 64%";
      const pFg = preset.dark?.["--primary-foreground"] || "222 47% 9%";
      const aVal = preset.dark?.["--accent"] || "174 26% 18%";
      const aFg = preset.dark?.["--accent-foreground"] || "171 72% 84%";
      root.setProperty("--sidebar-primary", pVal);
      root.setProperty("--sidebar-primary-foreground", pFg);
      root.setProperty("--sidebar-accent", aVal);
      root.setProperty("--sidebar-accent-foreground", aFg);
      root.setProperty("--sidebar-ring", pVal);
    } else {
      const lightPreset =
        preset.light ? preset : THEME_PRESETS.find((p) => p.id === DEFAULT_THEME_PRESET_ID)!;
      const vars = lightPreset.light!;
      setRootVars(vars);
      const rgb = hexToRgb(lightPreset.primaryHex);
      const { h } = rgbToHsl(rgb.r, rgb.g, rgb.b);
      root.setProperty(
        "--shadow-card",
        `0 1px 2px hsla(${h}, 24%, 18%, 0.04), 0 6px 18px -6px hsla(${h}, 32%, 22%, 0.08)`,
      );
      root.setProperty(
        "--shadow-card-hover",
        `0 2px 6px hsla(${h}, 26%, 18%, 0.06), 0 12px 28px -8px hsla(${h}, 38%, 26%, 0.13)`,
      );
      root.setProperty("--sidebar-primary", vars["--primary"]);
      root.setProperty("--sidebar-primary-foreground", vars["--primary-foreground"]);
      root.setProperty("--sidebar-ring", vars["--ring"]);
    }

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", dark ? "#141824" : preset.primaryHex);
    }
    return;
  }

  // Custom hex theme
  const hex = normalizeHex(hexInput);
  const { r, g, b } = hexToRgb(hex);
  const { h, s, l } = rgbToHsl(r, g, b);
  const isNeutral = s < 16;

  const primaryL = dark ? Math.max(58, Math.min(72, l + 16)) : Math.max(26, Math.min(44, l));
  const primaryS = Math.min(82, s);
  const primaryRgb = hslToRgb(h, primaryS, primaryL);
  const lum = relativeLuminance(primaryRgb.r, primaryRgb.g, primaryRgb.b);

  const primaryStr = `${h} ${primaryS}% ${primaryL}%`;
  const primaryFg = lum > 0.48 ? "224 36% 10%" : "0 0% 100%";

  const accentStr = dark
    ? `${h} ${isNeutral ? 14 : Math.min(34, Math.max(18, primaryS - 24))}% 20%`
    : `${h} ${isNeutral ? 18 : Math.min(54, Math.max(28, primaryS - 8))}% 93%`;
  const accentFg = dark
    ? `${h} ${isNeutral ? 22 : Math.min(84, Math.max(48, primaryS))}% 86%`
    : `${h} ${isNeutral ? 30 : Math.min(80, Math.max(36, primaryS))}% 22%`;

  if (dark) {
    setRootVars(CALM_DARK_BASE);
  } else {
    const lightBgSat = isNeutral ? 10 : Math.min(28, Math.max(14, Math.round(s * 0.34)));
    const lightBorderSat = isNeutral ? 12 : Math.min(24, Math.max(14, Math.round(s * 0.28)));
    setRootVars({
      "--background": `${h} ${lightBgSat}% 97%`,
      "--foreground": `${h} 26% 13%`,
      "--surface": "0 0% 100%",
      "--card": "0 0% 100%",
      "--card-foreground": `${h} 26% 13%`,
      "--popover": "0 0% 100%",
      "--popover-foreground": `${h} 26% 13%`,
      "--elevated": `${h} ${Math.max(12, lightBgSat)}% 94%`,
      "--secondary": `${h} ${Math.max(10, lightBgSat - 2)}% 94%`,
      "--secondary-foreground": `${h} 26% 16%`,
      "--muted": `${h} ${Math.max(10, lightBgSat - 4)}% 94%`,
      "--muted-foreground": `${h} 14% 39%`,
      "--border": `${h} ${lightBorderSat}% 88%`,
      "--input": `${h} ${lightBorderSat}% 86%`,
      "--sidebar-background": `${h} ${Math.max(8, lightBgSat - 6)}% 99%`,
      "--sidebar-foreground": `${h} 18% 28%`,
      "--sidebar-border": `${h} ${lightBorderSat}% 89%`,
      "--shadow-card": `0 1px 2px hsla(${h}, 22%, 18%, 0.04), 0 6px 18px -6px hsla(${h}, 28%, 22%, 0.08)`,
      "--shadow-card-hover": `0 3px 8px hsla(${h}, 24%, 18%, 0.07), 0 14px 28px -8px hsla(${h}, 34%, 24%, 0.13)`,
    });
  }

  setRootVars({
    "--primary": primaryStr,
    "--primary-foreground": primaryFg,
    "--ring": primaryStr,
    "--accent": accentStr,
    "--accent-foreground": accentFg,
    "--sidebar-primary": primaryStr,
    "--sidebar-primary-foreground": primaryFg,
    "--sidebar-accent": accentStr,
    "--sidebar-accent-foreground": accentFg,
    "--sidebar-ring": primaryStr,
  });

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", dark ? "#141824" : hex);
  }
}

export function applyThemeAccent(hexInput: string, isDark?: boolean) {
  applyThemePresetOrCustom(getSavedThemePresetId(), hexInput, isDark);
}

/**
 * Triggers a smooth circular reveal animation expanding outward from the
 * clicked button/element center using the View Transitions API.
 */
export function runThemeCircularTransition(
  originEl: HTMLElement | null,
  updateDom: () => void,
) {
  if (typeof window === "undefined" || typeof document === "undefined") {
    updateDom();
    return;
  }

  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const docAny = document as Document & {
    startViewTransition?: (cb: () => void) => {
      ready: Promise<void>;
      finished: Promise<void>;
    };
  };

  if (!docAny.startViewTransition || prefersReduced || !originEl) {
    updateDom();
    return;
  }

  const rect = originEl.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );

  const transition = docAny.startViewTransition(() => {
    flushSync(() => {
      updateDom();
    });
  });

  transition.ready
    .then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 520,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    })
    .catch(() => {
      // Transition aborted or unsupported pseudo-element
    });
}

export function setThemeModeAndEmit(nextDark: boolean, originEl?: HTMLElement | null) {
  const apply = () => {
    document.documentElement.classList.toggle("dark", nextDark);
    localStorage.setItem("theme-v2", nextDark ? "dark" : "light");
    applyThemePresetOrCustom(getSavedThemePresetId(), getSavedThemeAccent(), nextDark);
    window.dispatchEvent(new CustomEvent("theme-mode-change", { detail: nextDark }));
  };

  runThemeCircularTransition(originEl ?? null, apply);
}

export function setThemePreset(presetId: string, originEl?: HTMLElement | null) {
  const preset = THEME_PRESETS.find((p) => p.id === presetId);
  if (!preset) return;

  const targetDark =
    preset.mode === "dark"
      ? true
      : preset.mode === "light"
      ? false
      : document.documentElement.classList.contains("dark");

  const apply = () => {
    localStorage.setItem(THEME_PRESET_STORAGE_KEY, preset.id);
    localStorage.setItem(THEME_ACCENT_STORAGE_KEY, preset.primaryHex);
    document.documentElement.classList.toggle("dark", targetDark);
    localStorage.setItem("theme-v2", targetDark ? "dark" : "light");
    applyThemePresetOrCustom(preset.id, preset.primaryHex, targetDark);
    window.dispatchEvent(new CustomEvent("theme-mode-change", { detail: targetDark }));
    window.dispatchEvent(
      new CustomEvent("theme-accent-change", { detail: { presetId: preset.id, hex: preset.primaryHex } }),
    );
  };

  const currentDark = document.documentElement.classList.contains("dark");
  if (currentDark !== targetDark) {
    runThemeCircularTransition(originEl ?? null, apply);
  } else {
    apply();
  }
}

export function setThemeAccent(hexInput: string) {
  const hex = normalizeHex(hexInput);
  if (typeof window !== "undefined") {
    localStorage.setItem(THEME_PRESET_STORAGE_KEY, "custom");
    localStorage.setItem(THEME_ACCENT_STORAGE_KEY, hex);
    window.dispatchEvent(
      new CustomEvent("theme-accent-change", { detail: { presetId: "custom", hex } }),
    );
  }
  applyThemePresetOrCustom("custom", hex);
}

export function resetThemeAccent() {
  setThemePreset(DEFAULT_THEME_PRESET_ID);
}
