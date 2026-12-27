import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Palette, Check, Plus, X, RotateCcw } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  DEFAULT_THEME_PRESET_ID,
  THEME_PRESETS,
  getSavedThemeAccent,
  getSavedThemePresetId,
  normalizeHex,
  resetThemeAccent,
  setThemeAccent,
  setThemePreset,
} from "@/lib/themeAccent";

export default function ThemeCustomizer() {
  const [presetId, setPresetId] = useState<string>(() => getSavedThemePresetId());
  const [accent, setAccent] = useState<string>(() => getSavedThemeAccent());
  const [hexDraft, setHexDraft] = useState<string>(() => getSavedThemeAccent());
  const [showCustom, setShowCustom] = useState(false);

  useEffect(() => {
    const sync = (e: Event) => {
      const detail = (e as CustomEvent<{ presetId?: string; hex?: string } | string>).detail;
      if (detail && typeof detail === "object") {
        setPresetId(detail.presetId || getSavedThemePresetId());
        if (detail.hex) {
          setAccent(detail.hex);
          setHexDraft(detail.hex);
        }
      } else {
        setPresetId(getSavedThemePresetId());
        const nextHex = typeof detail === "string" ? detail : getSavedThemeAccent();
        setAccent(nextHex);
        setHexDraft(nextHex);
      }
    };
    window.addEventListener("theme-accent-change", sync);
    return () => window.removeEventListener("theme-accent-change", sync);
  }, []);

  const handleSelectPreset = (id: string, e: React.MouseEvent<HTMLButtonElement>) => {
    const preset = THEME_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setPresetId(preset.id);
    setAccent(preset.primaryHex);
    setHexDraft(preset.primaryHex);
    setShowCustom(false);
    setThemePreset(preset.id, e.currentTarget);
  };

  const handleSelectCustom = (hex: string) => {
    const normalized = normalizeHex(hex);
    setPresetId("custom");
    setAccent(normalized);
    setHexDraft(normalized);
    setThemeAccent(normalized);
  };

  const handleHexInput = (val: string) => {
    setHexDraft(val);
    if (/^#?([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.test(val.trim())) {
      const withHash = val.trim().startsWith("#") ? val.trim() : `#${val.trim()}`;
      handleSelectCustom(withHash);
    }
  };

  const handleReset = () => {
    resetThemeAccent();
    setShowCustom(false);
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <motion.button
          type="button"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.93 }}
          aria-label="Pilihan tema"
          title="Pilihan tema"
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
        className="w-[332px] sm:w-[360px] p-4 rounded-2xl border border-border bg-popover text-popover-foreground shadow-xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <h3 className="text-sm font-bold text-foreground tracking-tight">Pilihan Tema</h3>
          <div className="flex items-center gap-1.5">
            {presetId !== DEFAULT_THEME_PRESET_ID && (
              <button
                type="button"
                onClick={handleReset}
                title="Reset ke tema default"
                aria-label="Reset tema"
                className="inline-flex items-center justify-center w-7 h-7 rounded-full border border-border text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowCustom((prev) => !prev)}
              className="inline-flex items-center gap-1 h-7 px-3 rounded-full border border-primary/25 bg-accent/70 hover:bg-accent text-accent-foreground text-xs font-semibold transition-colors"
            >
              {showCustom ? (
                <>
                  <X className="w-3 h-3" />
                  <span>Tutup</span>
                </>
              ) : (
                <>
                  <Plus className="w-3 h-3" />
                  <span>Buat Tema</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Custom color drawer */}
        <AnimatePresence initial={false}>
          {showCustom && (
            <motion.div
              key="custom-theme-panel"
              initial={{ opacity: 0, height: 0, marginBottom: 0 }}
              animate={{ opacity: 1, height: "auto", marginBottom: 12 }}
              exit={{ opacity: 0, height: 0, marginBottom: 0 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden"
            >
              <div className="p-3 rounded-xl border border-border bg-secondary/50 space-y-2">
                <p className="text-[11px] font-semibold text-foreground">
                  Warna Tema Kustom
                </p>
                <div className="flex items-center gap-2">
                  <label
                    className="relative w-9 h-9 rounded-xl border border-border overflow-hidden cursor-pointer shrink-0 shadow-sm"
                    style={{ backgroundColor: accent }}
                    title="Pilih warna kustom"
                  >
                    <input
                      type="color"
                      value={accent}
                      onChange={(e) => handleSelectCustom(e.target.value)}
                      aria-label="Pilih warna kustom"
                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                    />
                  </label>
                  <Input
                    value={hexDraft}
                    onChange={(e) => handleHexInput(e.target.value)}
                    placeholder="#0f766e"
                    maxLength={7}
                    className="h-9 rounded-xl font-mono text-xs bg-card border-border uppercase"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleSelectCustom(hexDraft)}
                    className="h-9 px-3 rounded-xl text-xs font-semibold shrink-0"
                  >
                    Pakai
                  </Button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 2-column preset card grid */}
        <div className="grid grid-cols-2 gap-2.5 max-h-[360px] overflow-y-auto pr-0.5">
          {THEME_PRESETS.map((preset) => {
            const active = presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={(e) => handleSelectPreset(preset.id, e)}
                aria-pressed={active}
                className={`group text-left p-3 rounded-2xl border transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  active
                    ? "border-2 border-primary bg-accent/60 shadow-sm"
                    : "border border-border bg-secondary/45 hover:bg-secondary/80 hover:border-primary/40"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center">
                    {preset.swatches.map((swatch, idx) => (
                      <span
                        key={`${preset.id}-${idx}`}
                        className={`w-5 h-5 rounded-full border border-black/15 dark:border-white/15 shrink-0 ${
                          idx > 0 ? "-ml-1.5" : ""
                        }`}
                        style={{ backgroundColor: swatch }}
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                  {active && (
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-primary text-primary-foreground shrink-0">
                      <Check className="w-3 h-3" strokeWidth={3} />
                    </span>
                  )}
                </div>
                <p className="text-[12.5px] font-bold text-foreground leading-tight truncate">
                  {preset.label}
                </p>
                <p className="text-[11px] text-muted-foreground leading-snug mt-0.5 truncate">
                  {preset.subtitle}
                </p>
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
