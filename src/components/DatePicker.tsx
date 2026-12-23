import * as React from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const ID_MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const ID_MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

const ID_DAYS_SHORT = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

function parseIsoDate(value: string): { year: number; month: number; day: number } | null {
  if (!value) return null;
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function getTodayWib(): { year: number; month: number; day: number; iso: string } {
  const iso = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const parsed = parseIsoDate(iso);
  if (parsed) return { ...parsed, iso };
  const now = new Date();
  return {
    year: now.getFullYear(),
    month: now.getMonth(),
    day: now.getDate(),
    iso: toIsoDate(now.getFullYear(), now.getMonth(), now.getDate()),
  };
}

function shiftIsoDate(baseIso: string, deltaDays: number): string {
  const p = parseIsoDate(baseIso) || getTodayWib();
  const d = new Date(p.year, p.month, p.day + deltaDays);
  return toIsoDate(d.getFullYear(), d.getMonth(), d.getDate());
}

export interface DatePickerProps {
  value: string;
  onChange: (nextIsoDate: string) => void;
  className?: string;
  align?: "start" | "center" | "end";
  disabled?: boolean;
  placeholder?: string;
  allowClear?: boolean;
  compact?: boolean;
}

export function DatePicker({
  value,
  onChange,
  className,
  align = "start",
  disabled = false,
  placeholder = "Pilih tanggal",
  allowClear = false,
  compact = false,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const today = React.useMemo(() => getTodayWib(), []);
  const selected = React.useMemo(() => parseIsoDate(value), [value]);

  const [viewYear, setViewYear] = React.useState(() => selected?.year ?? today.year);
  const [viewMonth, setViewMonth] = React.useState(() => selected?.month ?? today.month);
  const [mode, setMode] = React.useState<"days" | "months">("days");

  React.useEffect(() => {
    if (open) {
      const target = parseIsoDate(value) ?? getTodayWib();
      setViewYear(target.year);
      setViewMonth(target.month);
      setMode("days");
    }
  }, [open, value]);

  const goPrevMonth = () => {
    if (mode === "months") {
      setViewYear((y) => y - 1);
      return;
    }
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (mode === "months") {
      setViewYear((y) => y + 1);
      return;
    }
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const calendarCells = React.useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells: Array<{
      year: number;
      month: number;
      day: number;
      iso: string;
      outside: boolean;
    }> = [];

    // Leading days from previous month
    for (let i = firstWeekday - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      const pm = viewMonth === 0 ? 11 : viewMonth - 1;
      const py = viewMonth === 0 ? viewYear - 1 : viewYear;
      cells.push({ year: py, month: pm, day: d, iso: toIsoDate(py, pm, d), outside: true });
    }

    // Current month days
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        year: viewYear,
        month: viewMonth,
        day: d,
        iso: toIsoDate(viewYear, viewMonth, d),
        outside: false,
      });
    }

    // Trailing days to complete 6 rows (42 cells) for consistent popup height
    const remaining = 42 - cells.length;
    for (let d = 1; d <= remaining; d++) {
      const nm = viewMonth === 11 ? 0 : viewMonth + 1;
      const ny = viewMonth === 11 ? viewYear + 1 : viewYear;
      cells.push({ year: ny, month: nm, day: d, iso: toIsoDate(ny, nm, d), outside: true });
    }

    return cells;
  }, [viewYear, viewMonth]);

  const handleSelectIso = (iso: string) => {
    onChange(iso);
    setOpen(false);
  };

  const displayLabel = selected
    ? compact
      ? `${String(selected.day).padStart(2, "0")}/${String(selected.month + 1).padStart(2, "0")}/${selected.year}`
      : `${selected.day} ${ID_MONTHS_SHORT[selected.month]} ${selected.year}`
    : placeholder;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className={cn(
            "group flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-border bg-secondary/60 px-3 text-sm font-medium text-foreground transition-colors hover:border-primary/45 hover:bg-secondary focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
            !selected && "text-muted-foreground",
            open && "border-primary/60 ring-2 ring-primary/20",
            className,
          )}
        >
          <span className="truncate tabular-nums">{displayLabel}</span>
          <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" />
        </button>
      </PopoverTrigger>

      <PopoverContent
        align={align}
        sideOffset={6}
        className="w-[292px] overflow-hidden rounded-2xl border border-border bg-popover p-0 text-popover-foreground shadow-2xl"
      >
        {/* Top bar: month/year switcher + navigation arrows */}
        <div className="flex items-center justify-between gap-2 border-b border-border/80 bg-accent/45 px-3.5 py-2.5">
          <button
            type="button"
            onClick={() => setMode((m) => (m === "days" ? "months" : "days"))}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-bold text-foreground transition-colors hover:bg-background/70 hover:text-primary"
            title={mode === "days" ? "Pilih bulan & tahun" : "Kembali ke kalender"}
          >
            <span>
              {mode === "days" ? `${ID_MONTHS[viewMonth]} ${viewYear}` : `Tahun ${viewYear}`}
            </span>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label={mode === "days" ? "Bulan sebelumnya" : "Tahun sebelumnya"}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-border/70 bg-card text-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label={mode === "days" ? "Bulan berikutnya" : "Tahun berikutnya"}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-border/70 bg-card text-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body: Day grid OR Month grid */}
        <div className="p-3">
          {mode === "months" ? (
            <div className="grid grid-cols-3 gap-1.5">
              {ID_MONTHS_SHORT.map((label, idx) => {
                const isActive = idx === viewMonth;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      setViewMonth(idx);
                      setMode("days");
                    }}
                    className={cn(
                      "h-10 rounded-xl text-xs font-semibold transition-colors",
                      isActive
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-foreground hover:bg-primary/10 hover:text-primary",
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              <div className="mb-1.5 grid grid-cols-7 text-center">
                {ID_DAYS_SHORT.map((dayName, idx) => (
                  <span
                    key={dayName}
                    className={cn(
                      "py-1 text-[11px] font-semibold tracking-wide",
                      idx === 0 ? "text-rose-500/85 dark:text-rose-400/85" : "text-muted-foreground",
                    )}
                  >
                    {dayName}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-y-1 text-center">
                {calendarCells.map((cell) => {
                  const isSelected = cell.iso === value;
                  const isToday = cell.iso === today.iso;
                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      onClick={() => handleSelectIso(cell.iso)}
                      className={cn(
                        "mx-auto flex h-9 w-9 items-center justify-center rounded-xl text-xs tabular-nums transition-all duration-150",
                        isSelected
                          ? "bg-primary font-bold text-primary-foreground shadow-sm hover:bg-primary/90"
                          : isToday
                            ? "border border-primary/50 bg-primary/10 font-bold text-primary hover:bg-primary/20"
                            : cell.outside
                              ? "font-normal text-muted-foreground/45 hover:bg-secondary hover:text-foreground"
                              : "font-medium text-foreground hover:bg-primary/10 hover:text-primary",
                      )}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Footer quick actions */}
        <div className="flex items-center justify-between gap-2 border-t border-border/80 bg-secondary/35 px-3 py-2">
          <div className="flex items-center gap-1.5">
            {allowClear && value && (
              <button
                type="button"
                onClick={() => handleSelectIso("")}
                className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
              >
                <X className="h-3 w-3" />
                Hapus
              </button>
            )}
            <button
              type="button"
              onClick={() => handleSelectIso(shiftIsoDate(today.iso, -1))}
              className="h-7 rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
            >
              Kemarin
            </button>
          </div>
          <button
            type="button"
            onClick={() => handleSelectIso(today.iso)}
            className="h-7 rounded-lg bg-primary/12 px-3 text-xs font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
          >
            Hari Ini
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default DatePicker;
