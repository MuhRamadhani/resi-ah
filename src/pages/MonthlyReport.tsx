import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { deleteReceiptFiles } from "@/lib/deleteStorage";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2,
  Trash2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  CheckCircle2,
  XCircle,
  Wallet,
  RefreshCw,
} from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import ThemeCustomizer from "@/components/ThemeCustomizer";
import FullscreenToggle from "@/components/FullscreenToggle";
import AdminSidebar from "@/components/AdminSidebar";

interface Row {
  date: string;
  approved: number;
  rejected: number;
  pending: number;
  nominal: number;
}

interface DeleteProgress {
  label: string;
  phase: string;
  done: number;
  total: number;
}

const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

function getWibCurrentMonth(): string {
  const wib = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 7);
}

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTH_NAMES[(m || 1) - 1] || ""} ${y}`;
}

function formatDateWib(dateStr: string): string {
  const parsed = new Date(`${dateStr}T00:00:00+07:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

async function runInPool<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>
) {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      await worker(items[idx]);
    }
  });
  await Promise.all(runners);
}

const MonthlyReport = () => {
  const { toast } = useToast();

  const [month, setMonth] = useState<string>(() => getWibCurrentMonth());
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deletingDate, setDeletingDate] = useState<string | null>(null);
  const [deleteProgress, setDeleteProgress] = useState<DeleteProgress | null>(null);

  const range = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    const start = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-01T00:00:00+07:00`;
    const nextMonth = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
    const end = `${nextMonth}-01T00:00:00+07:00`;
    return { start, end };
  }, [month]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const PAGE = 1000;
      let from = 0;
      const all: { created_at: string; status: string; nominal: number | null }[] = [];
      while (true) {
        const { data, error } = await supabase
          .from("receipts")
          .select("created_at,status,nominal")
          .gte("created_at", range.start)
          .lt("created_at", range.end)
          .order("created_at", { ascending: true })
          .range(from, from + PAGE - 1);
        if (error) throw error;
        const chunk = data || [];
        all.push(...chunk);
        if (chunk.length < PAGE) break;
        from += PAGE;
      }

      const map = new Map<string, Row>();
      for (const r of all) {
        const wibDate = new Date(new Date(r.created_at).getTime() + 7 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 10);
        const row = map.get(wibDate) || {
          date: wibDate,
          approved: 0,
          rejected: 0,
          pending: 0,
          nominal: 0,
        };
        if (r.status === "Approved") {
          row.approved++;
          row.nominal += Number(r.nominal || 0);
        } else if (r.status === "Rejected") {
          row.rejected++;
        } else {
          row.pending++;
        }
        map.set(wibDate, row);
      }

      setRows(Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date)));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Terjadi kesalahan saat memuat laporan.";
      toast({ title: "Gagal memuat", description: message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month]);

  const totals = useMemo(
    () =>
      rows.reduce(
        (acc, r) => ({
          approved: acc.approved + r.approved,
          rejected: acc.rejected + r.rejected,
          pending: acc.pending + r.pending,
          nominal: acc.nominal + r.nominal,
        }),
        { approved: 0, rejected: 0, pending: 0, nominal: 0 }
      ),
    [rows]
  );

  const totalReceipts = totals.pending + totals.approved + totals.rejected;
  const formatRp = (n: number) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      minimumFractionDigits: 0,
    }).format(n);

  const executeOptimizedDelete = async (
    startIso: string,
    endIso: string,
    inclusiveEnd: boolean,
    label: string
  ) => {
    setDeleteProgress({ label, phase: "Mengumpulkan data resi...", done: 0, total: 1 });

    // 1. Collect IDs & image URLs
    const PAGE = 1000;
    let from = 0;
    const list: { id: string; image_url: string | null }[] = [];
    while (true) {
      let query = supabase
        .from("receipts")
        .select("id,image_url")
        .gte("created_at", startIso)
        .order("created_at", { ascending: true })
        .range(from, from + PAGE - 1);
      query = inclusiveEnd ? query.lte("created_at", endIso) : query.lt("created_at", endIso);

      const { data, error: listErr } = await query;
      if (listErr) throw listErr;
      const chunk = (data || []) as { id: string; image_url: string | null }[];
      list.push(...chunk);
      if (chunk.length < PAGE) break;
      from += PAGE;
    }

    const ids = list.map((r) => r.id);
    if (ids.length === 0) {
      toast({ title: `Tidak ada data untuk ${label}` });
      return;
    }

    const imageUrls = Array.from(
      new Set(list.map((r) => r.image_url).filter((u): u is string => Boolean(u && u.trim())))
    );

    const STORAGE_CHUNK = 25;
    const storageBatches: string[][] = [];
    for (let i = 0; i < imageUrls.length; i += STORAGE_CHUNK) {
      storageBatches.push(imageUrls.slice(i, i + STORAGE_CHUNK));
    }

    const DB_CHUNK = 200;
    const dbBatches: string[][] = [];
    for (let i = 0; i < ids.length; i += DB_CHUNK) {
      dbBatches.push(ids.slice(i, i + DB_CHUNK));
    }

    const totalWork = imageUrls.length + ids.length;
    let completed = 0;
    let storageErrors = 0;

    // 2. Delete images in bounded parallel pool (much faster than sequential)
    if (storageBatches.length > 0) {
      setDeleteProgress({
        label,
        phase: "Menghapus gambar dari storage...",
        done: 0,
        total: totalWork,
      });

      await runInPool(storageBatches, 3, async (batch) => {
        try {
          await deleteReceiptFiles(batch);
        } catch {
          storageErrors += batch.length;
        } finally {
          completed += batch.length;
          setDeleteProgress({
            label,
            phase: "Menghapus gambar dari storage...",
            done: Math.min(completed, totalWork),
            total: totalWork,
          });
        }
      });
    }

    // 3. Delete WA message relations & receipts from DB in parallel batches
    setDeleteProgress({
      label,
      phase: "Menghapus data dari database...",
      done: Math.min(completed, totalWork),
      total: totalWork,
    });

    await runInPool(dbBatches, 3, async (batch) => {
      const { error: waErr } = await supabase
        .from("receipt_wa_messages")
        .delete()
        .in("receipt_id", batch);
      if (waErr) {
        console.warn("WA message delete warning:", waErr.message);
      }
      const { error: rErr } = await supabase.from("receipts").delete().in("id", batch);
      if (rErr) throw rErr;

      completed += batch.length;
      setDeleteProgress({
        label,
        phase: "Menghapus data dari database...",
        done: Math.min(completed, totalWork),
        total: totalWork,
      });
    });

    const storageNote =
      storageErrors > 0 ? ` (${storageErrors} file gambar gagal dihapus dari storage)` : "";
    toast({
      title: `${ids.length} resi ${label} berhasil dihapus`,
      description: storageNote ? storageNote.trim() : undefined,
    });

    await fetchData();
  };

  const deleteAllMonth = async () => {
    setDeleting(true);
    try {
      await executeOptimizedDelete(range.start, range.end, false, `bulan ${formatMonthLabel(month)}`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Gagal menghapus data bulan ini.";
      toast({ title: "Gagal hapus", description: message, variant: "destructive" });
    } finally {
      setDeleting(false);
      setDeleteProgress(null);
    }
  };

  const deleteDate = async (date: string) => {
    setDeletingDate(date);
    try {
      const startDate = `${date}T00:00:00+07:00`;
      const endDate = `${date}T23:59:59.999+07:00`;
      await executeOptimizedDelete(startDate, endDate, true, `tanggal ${formatDateWib(date)}`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Gagal menghapus data tanggal ini.";
      toast({ title: "Gagal hapus", description: message, variant: "destructive" });
    } finally {
      setDeletingDate(null);
      setDeleteProgress(null);
    }
  };

  const isBusyDeleting = deleting || Boolean(deletingDate);
  const progressPct =
    deleteProgress && deleteProgress.total > 0
      ? Math.round((deleteProgress.done / deleteProgress.total) * 100)
      : 0;

  return (
    <div className="min-h-screen bg-background flex overflow-x-hidden">
      <AdminSidebar />

      <div className="flex-1 min-w-0 lg:ml-56 flex flex-col">
        {/* Header */}
        <header className="bg-card/85 backdrop-blur-lg border-b border-border/80 sticky top-0 z-20">
          <div className="px-4 py-3 md:px-6 md:py-3.5 flex items-center gap-3">
            <div className="w-9 h-9 md:w-10 md:h-10 rounded-xl bg-primary/10 text-primary border border-primary/15 flex items-center justify-center shrink-0">
              <CalendarDays className="w-5 h-5" />
            </div>

            <div className="flex-1 min-w-0">
              <h1 className="text-[15px] md:text-lg font-bold text-foreground tracking-tight truncate">
                Laporan Bulanan
              </h1>
              <p className="text-[11px] md:text-xs text-muted-foreground truncate">
                Ringkasan statistik &amp; pembersihan data per bulan
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="icon"
                onClick={fetchData}
                disabled={loading || isBusyDeleting}
                aria-label="Refresh laporan"
                className="w-9 h-9 rounded-xl border-border bg-secondary/60 hover:bg-secondary text-foreground"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              </Button>
              <ThemeCustomizer />
              <FullscreenToggle />
              <div className="lg:hidden">
                <ThemeToggle />
              </div>
            </div>
          </div>
        </header>

        <main className="px-3.5 py-4 pb-24 md:px-6 md:py-6 md:pb-8 max-w-[1440px] w-full mx-auto space-y-4 md:space-y-5">
          {/* Controls card */}
          <Card className="card-elevated">
            <CardContent className="p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {/* Month stepper + native fallback */}
              <div className="flex items-center gap-2 flex-wrap">
                <div className="inline-flex items-center rounded-xl border border-border bg-secondary/60 p-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={isBusyDeleting}
                    onClick={() => setMonth((prev) => shiftMonth(prev, -1))}
                    aria-label="Bulan sebelumnya"
                    className="h-8 w-8 rounded-lg hover:bg-card text-foreground"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                  <div className="px-3 min-w-[142px] text-center text-sm font-semibold text-foreground select-none">
                    {formatMonthLabel(month)}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={isBusyDeleting}
                    onClick={() => setMonth((prev) => shiftMonth(prev, 1))}
                    aria-label="Bulan berikutnya"
                    className="h-8 w-8 rounded-lg hover:bg-card text-foreground"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isBusyDeleting || month === getWibCurrentMonth()}
                  onClick={() => setMonth(getWibCurrentMonth())}
                  className="h-10 rounded-xl border-border bg-card hover:bg-secondary text-xs font-medium px-3"
                >
                  Bulan Ini
                </Button>

                <span className="text-xs text-muted-foreground hidden md:inline ml-1 tabular-nums">
                  {totalReceipts} resi tercatat
                </span>
              </div>

              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="destructive"
                    className="w-full sm:w-auto h-10 rounded-xl text-xs md:text-sm font-semibold shadow-sm"
                    disabled={isBusyDeleting || rows.length === 0}
                  >
                    {deleting ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4 mr-2" />
                    )}
                    {deleting ? "Menghapus..." : "Hapus Semua Bulan Ini"}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent className="bg-card border-border rounded-2xl">
                  <AlertDialogHeader>
                    <AlertDialogTitle className="text-foreground">
                      Hapus semua resi {formatMonthLabel(month)}?
                    </AlertDialogTitle>
                    <AlertDialogDescription className="text-muted-foreground">
                      Semua {totalReceipts} resi (Approved, Rejected, Pending) beserta gambarnya akan dihapus permanen.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel className="rounded-xl border-border text-foreground hover:bg-secondary">
                      Batal
                    </AlertDialogCancel>
                    <AlertDialogAction
                      onClick={deleteAllMonth}
                      className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      Hapus Semua
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </CardContent>
          </Card>

          {/* Animated Delete Progress Banner */}
          <AnimatePresence>
            {deleteProgress && (
              <motion.div
                initial={{ opacity: 0, y: -10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.98 }}
                transition={{ duration: 0.22 }}
              >
                <Card className="card-elevated border-destructive/30 bg-card overflow-hidden">
                  <CardContent className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-destructive/10 text-destructive flex items-center justify-center shrink-0">
                          <Loader2 className="w-4 h-4 animate-spin" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">
                            Menghapus data {deleteProgress.label}
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            {deleteProgress.phase}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold text-destructive tabular-nums shrink-0">
                        {progressPct}%
                      </span>
                    </div>

                    <div className="w-full h-2.5 rounded-full bg-secondary overflow-hidden">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-destructive via-rose-500 to-amber-500"
                        initial={{ width: "4%" }}
                        animate={{ width: `${Math.max(4, progressPct)}%` }}
                        transition={{ ease: "easeOut", duration: 0.28 }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                      <span>Mohon jangan tutup halaman ini</span>
                      <span>
                        {deleteProgress.done} / {deleteProgress.total} item diproses
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>

          {/* KPI Stat Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
            {[
              {
                label: "Pending",
                value: totals.pending,
                color: "text-amber-600 dark:text-amber-400",
                bg: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
                Icon: Clock,
              },
              {
                label: "Approved",
                value: totals.approved,
                color: "text-emerald-600 dark:text-emerald-400",
                bg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
                Icon: CheckCircle2,
              },
              {
                label: "Rejected",
                value: totals.rejected,
                color: "text-rose-600 dark:text-rose-400",
                bg: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
                Icon: XCircle,
              },
              {
                label: "Total Approved",
                value: formatRp(totals.nominal),
                color: "text-primary",
                bg: "bg-primary/10 text-primary",
                Icon: Wallet,
                compact: true,
              },
            ].map(({ label, value, color, bg, Icon, compact }) => (
              <Card key={label} className="card-elevated-hover">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-muted-foreground">{label}</p>
                    <p
                      className={`font-mono font-bold tabular-nums mt-1 truncate ${
                        compact ? "text-base md:text-lg" : "text-2xl md:text-[26px]"
                      } ${color}`}
                    >
                      {value}
                    </p>
                  </div>
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${bg}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Table Card */}
          <Card className="card-elevated overflow-hidden">
            <CardHeader className="px-4 py-3.5 md:px-5 border-b border-border flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="text-sm md:text-base font-semibold text-foreground">
                  Rincian per Tanggal
                </CardTitle>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {rows.length} hari aktif pada {formatMonthLabel(month)}
                </p>
              </div>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {loading ? (
                <div className="flex flex-col items-center justify-center gap-2 py-14 text-muted-foreground text-sm">
                  <Loader2 className="w-5 h-5 animate-spin text-primary" />
                  <span>Memuat laporan bulanan...</span>
                </div>
              ) : rows.length === 0 ? (
                <div className="py-14 text-center text-muted-foreground text-sm">
                  Tidak ada data pada {formatMonthLabel(month)}
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="bg-secondary/60 hover:bg-secondary/60 border-b border-border">
                      <TableHead className="text-muted-foreground font-semibold text-[11px] md:text-xs px-3.5 md:px-5 whitespace-nowrap">
                        Tanggal
                      </TableHead>
                      <TableHead className="text-center text-muted-foreground font-semibold text-[11px] md:text-xs px-2 md:px-4">
                        Pending
                      </TableHead>
                      <TableHead className="text-center text-muted-foreground font-semibold text-[11px] md:text-xs px-2 md:px-4">
                        Approved
                      </TableHead>
                      <TableHead className="text-center text-muted-foreground font-semibold text-[11px] md:text-xs px-2 md:px-4">
                        Rejected
                      </TableHead>
                      <TableHead className="text-right text-muted-foreground font-semibold text-[11px] md:text-xs px-3 md:px-5 whitespace-nowrap">
                        Nominal Approved
                      </TableHead>
                      <TableHead className="text-center text-muted-foreground font-semibold text-[11px] md:text-xs px-3 md:px-4 w-20">
                        Aksi
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r) => {
                      const isRowDeleting = deletingDate === r.date;
                      return (
                        <TableRow
                          key={r.date}
                          className={`border-b border-border/70 transition-colors ${
                            isRowDeleting
                              ? "bg-destructive/5"
                              : "hover:bg-secondary/50"
                          }`}
                        >
                          <TableCell className="font-semibold text-foreground text-xs md:text-sm px-3.5 md:px-5 whitespace-nowrap">
                            {formatDateWib(r.date)}
                          </TableCell>
                          <TableCell className="text-center font-mono font-semibold text-amber-600 dark:text-amber-400 text-xs md:text-sm px-2 md:px-4 tabular-nums">
                            {r.pending}
                          </TableCell>
                          <TableCell className="text-center font-mono font-semibold text-emerald-600 dark:text-emerald-400 text-xs md:text-sm px-2 md:px-4 tabular-nums">
                            {r.approved}
                          </TableCell>
                          <TableCell className="text-center font-mono font-semibold text-rose-600 dark:text-rose-400 text-xs md:text-sm px-2 md:px-4 tabular-nums">
                            {r.rejected}
                          </TableCell>
                          <TableCell className="text-right font-mono font-semibold text-foreground text-xs md:text-sm px-3 md:px-5 tabular-nums whitespace-nowrap">
                            {formatRp(r.nominal)}
                          </TableCell>
                          <TableCell className="text-center px-3 md:px-4">
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  disabled={isBusyDeleting}
                                  className="h-8 w-8 p-0 rounded-lg text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-500/12"
                                  title={`Hapus data ${formatDateWib(r.date)}`}
                                >
                                  {isRowDeleting ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <Trash2 className="h-4 w-4" />
                                  )}
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent className="bg-card border-border rounded-2xl">
                                <AlertDialogHeader>
                                  <AlertDialogTitle className="text-foreground">
                                    Hapus semua resi tanggal {formatDateWib(r.date)}?
                                  </AlertDialogTitle>
                                  <AlertDialogDescription className="text-muted-foreground">
                                    Semua {r.pending + r.approved + r.rejected} resi (Pending, Approved, Rejected) beserta gambarnya akan dihapus permanen.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel className="rounded-xl">Batal</AlertDialogCancel>
                                  <AlertDialogAction
                                    onClick={() => deleteDate(r.date)}
                                    className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                  >
                                    Hapus
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </main>
      </div>
    </div>
  );
};

export default MonthlyReport;
