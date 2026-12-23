import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Palette, Check, RotateCcw } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  DEFAULT_THEME_ACCENT,
  THEME_ACCENT_PRESETS,
  getSavedThemeAccent,
  normalizeHex,
  resetThemeAccent,
  setThemeAccent,
} from "@/lib/themeAccent";

export default function ThemeCustomizer() {
  const [accent, setAccent] = useState<string>(() => getSavedThemeAccent());
  const [hexDraft, setHexDraft] = useState<string>(() => getSavedThemeAccent());

  useEffect(() => {
    const sync = (e: Event) => {
      const next = (e as CustomEvent<string>).detail || getSavedThemeAccent();
      setAccent(next);
      setHexDraft(next);
    };
    window.addEventListener("theme-accent-change", sync);
    return () => window.removeEventListener("theme-accent-change", sync);
  }, []);

  const handleSelect = (hex: string) => {
    const normalized = normalizeHex(hex);
    setAccent(normalized);
    setHexDraft(normalized);
    setThemeAccent(normalized);
  };

  const handleHexInput = (val: string) => {
    setHexDraft(val);
    if (/^#?([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.test(val.trim())) {
      const withHash = val.trim().startsWith("#") ? val.trim() : `#${val.trim()}`;
      const normalized = normalizeHex(withHash);
      setAccent(normalized);
      setThemeAccent(normalized);
    }
  };

  const handleReset = () => {
    setAccent(DEFAULT_THEME_ACCENT);
    setHexDraft(DEFAULT_THEME_ACCENT);
    resetThemeAccent();
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <motion.button
          type="button"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.93 }}
          aria-label="Ubah warna tema"
          title="Custom warna tema"
          className="relative inline-flex items-center justify-center w-9 h-9 rounded-xl border border-border bg-secondary/75 hover:bg-secondary text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring shrink-0"
        >
          <Palette className="w-4 h-4 text-primary" />
          <span
            className="absolute bottom-1.5 right-1.5 w-2 h-2 rounded-full ring-1 ring-card"
            style={{ backgroundColor: accent }}
            aria-hidden="true"
          />
        </motion.button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-64 p-3.5 rounded-2xl border border-border bg-popover text-popover-foreground shadow-xl"
      >
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-xs font-bold text-foreground">Warna Tema</h3>
            <p className="text-[11px] text-muted-foreground">Mengubah tombol, latar &amp; aksen</p>
          </div>
          {accent !== DEFAULT_THEME_ACCENT && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleReset}
              className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground gap-1 rounded-lg"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </Button>
          )}
        </div>

        {/* Curated preset swatches */}
        <div className="grid grid-cols-7 gap-1.5 mb-3.5">
          {THEME_ACCENT_PRESETS.map((preset) => {
            const active = accent === preset.hex;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelect(preset.hex)}
                title={preset.label}
                aria-label={`Pilih warna ${preset.label}`}
                className={`relative h-7 w-7 rounded-lg flex items-center justify-center transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  active ? "ring-2 ring-offset-2 ring-offset-popover ring-foreground/60 scale-105" : ""
                }`}
                style={{ backgroundColor: preset.hex }}
              >
                {active && <Check className="w-3.5 h-3.5 text-white drop-shadow" strokeWidth={3} />}
              </button>
            );
          })}
        </div>

        {/* Custom color picker + hex code */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-medium text-muted-foreground block">
            Pilih warna bebas (Custom)
          </label>
          <div className="flex items-center gap-2">
            <label
              className="relative w-9 h-9 rounded-xl border border-border overflow-hidden cursor-pointer shrink-0 shadow-sm"
              style={{ backgroundColor: accent }}
              title="Buka pemilih warna"
            >
              <input
                type="color"
                value={accent}
                onChange={(e) => handleSelect(e.target.value)}
                aria-label="Pilih warna kustom"
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              />
            </label>
            <Input
              value={hexDraft}
              onChange={(e) => handleHexInput(e.target.value)}
              placeholder="#0f766e"
              maxLength={7}
              className="h-9 rounded-xl font-mono text-xs bg-secondary/60 border-border uppercase"
            />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
