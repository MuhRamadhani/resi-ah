import { useState, useEffect, useCallback } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import {
  Menu, RefreshCw, Loader2, ArrowUpDown, ArrowUp, ArrowDown,
  CheckCircle2, Clock, AlertTriangle, XCircle, Search, ListFilter,
  Trash2, ChevronDown, BarChart2, TrendingUp,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import AdminSidebar from "@/components/AdminSidebar";
import ThemeToggle from "@/components/ThemeToggle";
import FullscreenToggle from "@/components/FullscreenToggle";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface Transaction {
  id: string;
  nominal: number;
  transaction_date: string;
  transaction_time: string;
  kode_transaksi: string | null;
  video_id: string | null;
  status_match: string | null;
}

interface DailyStats {
  date: string;   // "2026-08-31"
  label: string;  // "31 Agu 2026"
  matched: number;
  unmatched: number;
  total: number;
}

type SortField = "transaction_time" | "nominal" | "status_match";
type SortDir = "asc" | "desc";

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: any }> = {
  matched:   { label: "Matched",   color: "text-emerald-600 dark:text-emerald-400 bg-green-500/10 border-green-500/20",   icon: CheckCircle2 },
  unmatched: { label: "Unmatched", color: "text-rose-600 dark:text-rose-400 bg-red-500/10 border-red-500/20",         icon: XCircle },
  review:    { label: "Review",    color: "text-amber-600 dark:text-amber-400 bg-orange-500/10 border-orange-500/20", icon: AlertTriangle },
  null:      { label: "Baru",      color: "text-muted-foreground bg-secondary/70 border-border",              icon: Clock },
};

const MONTHS_ID = ["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];

const formatCurrency = (v: number) => `Rp ${Number(v || 0).toLocaleString("id-ID")}`;
const todayWib = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

const Transactions = () => {
  const { toast } = useToast();
  const location = useLocation();

  const [date, setDate] = useState(() => {
    const params = new URLSearchParams(location.search);
    return params.get("date") || todayWib();
  });
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState(() => {
    const params = new URLSearchParams(location.search);
    return params.get("q") || "";
  });
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [sortField, setSortField] = useState<SortField>("transaction_time");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  // Daily stats
  const [dailyStats, setDailyStats] = useState<DailyStats[]>([]);
  const [dailyLoading, setDailyLoading] = useState(false);

  // Delete state
  const [deleting, setDeleting] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    title: string;
    description: string;
    onConfirm: () => void;
  }>({ open: false, title: "", description: "", onConfirm: () => {} });

  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("transactions")
        .select("id, nominal, kode_transaksi, transaction_time, transaction_date, status_match, ocr_confidence, created_at")
        .eq("transaction_date", date)
        .order("transaction_time", { ascending: true })
        .limit(500);
      if (error) throw error;
      setTransactions((data || []) as Transaction[]);
    } catch (e: any) {
      toast({ title: "Gagal load transaksi", description: e?.message || "Error", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [date, toast]);

  const fetchDailyStats = useCallback(async () => {
    setDailyLoading(true);
    try {
      // Ambil hanya 60 hari terakhir untuk reduce egress
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - 60);
      const cutoff = cutoffDate.toISOString().split('T')[0];

      const { data, error } = await supabase
        .from("transactions")
        .select("transaction_date, status_match")
        .gte("transaction_date", cutoff)
        .order("transaction_date", { ascending: false })
        .limit(5000);

      if (error) throw error;

      // Group by tanggal
      const map: Record<string, { matched: number; unmatched: number; total: number }> = {};
      (data || []).forEach((tx: any) => {
        const d = tx.transaction_date;
        if (!d) return;
        if (!map[d]) map[d] = { matched: 0, unmatched: 0, total: 0 };
        map[d].total++;
        if (tx.status_match === "matched") map[d].matched++;
        else map[d].unmatched++;
      });

      const stats: DailyStats[] = Object.entries(map)
        .sort(([a], [b]) => b.localeCompare(a)) // newest first
        .map(([date, s]) => {
          const d = new Date(date + "T00:00:00");
          const label = `${d.getDate()} ${MONTHS_ID[d.getMonth()]} ${d.getFullYear()}`;
          return { date, label, ...s };
        });

      setDailyStats(stats);
    } catch (e: any) {
      console.error("Failed to load daily stats:", e?.message);
    } finally {
      setDailyLoading(false);
    }
  }, []);

  useEffect(() => { fetchTransactions(); }, [fetchTransactions]);
  useEffect(() => { fetchDailyStats(); }, [fetchDailyStats]);

  const filtered = transactions
    .filter((tx) => {
      if (filterStatus !== "all") {
        const s = tx.status_match ?? "null";
        if (s !== filterStatus) return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const numOnly = search.replace(/[^\d]/g, ""); // angka saja tanpa titik/koma
        return (
          formatCurrency(tx.nominal).toLowerCase().includes(q) ||
          (numOnly && String(tx.nominal).includes(numOnly)) || // cek angka mentah
          (tx.kode_transaksi || "").toLowerCase().includes(q) ||
          (tx.transaction_time || "").includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => {
      let va: any, vb: any;
      if (sortField === "nominal") { va = a.nominal; vb = b.nominal; }
      else if (sortField === "transaction_time") { va = a.transaction_time; vb = b.transaction_time; }
      else { va = a.status_match || ""; vb = b.status_match || ""; }
      if (va < vb) return sortDir === "asc" ? -1 : 1;
      if (va > vb) return sortDir === "asc" ? 1 : -1;
      return 0;
    });

  const toggleSort = (field: SortField) => {
    if (sortField === field) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortField(field); setSortDir("asc"); }
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ArrowUpDown className="w-3 h-3 opacity-40" />;
    return sortDir === "asc" ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />;
  };

  const stats = {
    total: filtered.length,
    matched: filtered.filter(t => t.status_match === "matched").length,
    unmatched: filtered.filter(t => !t.status_match || t.status_match === "unmatched").length,
    review: filtered.filter(t => t.status_match === "review").length,
  };

  // ── Delete helpers ──────────────────────────────────────────────
  const showConfirm = (title: string, description: string, onConfirm: () => void) => {
    setConfirmDialog({ open: true, title, description, onConfirm });
  };

  const deleteIds = async (ids: string[]) => {
    if (ids.length === 0) return;
    setDeleting(true);
    try {
      const { error } = await supabase.from("transactions").delete().in("id", ids);
      if (error) throw error;
      setTransactions(prev => prev.filter(tx => !ids.includes(tx.id)));
      toast({ title: `${ids.length} transaksi dihapus`, description: "Data berhasil dihapus." });
      fetchDailyStats();
    } catch (e: any) {
      toast({ title: "Gagal hapus", description: e?.message || "Error", variant: "destructive" });
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteOne = (tx: Transaction) => {
    showConfirm(
      "Hapus Transaksi",
      `Hapus transaksi ${formatCurrency(tx.nominal)} jam ${tx.transaction_time?.slice(0, 5) ?? "—"}?`,
      () => deleteIds([tx.id])
    );
  };

  const handleDeleteFiltered = () => {
    const ids = filtered.map(tx => tx.id);
    const label = filterStatus === "all" ? "semua" : STATUS_CONFIG[filterStatus]?.label ?? filterStatus;
    showConfirm(
      "Hapus Semua Terlihat",
      `Hapus ${ids.length} transaksi (${label}) pada tanggal ${date}? Tindakan ini tidak bisa dibatalkan.`,
      () => deleteIds(ids)
    );
  };

  const deleteByMonth = async (month: string, statusMatch: string | null) => {
    setDeleting(true);
    try {
      const fromDate = `${month}-01`;
      const [y, m] = month.split("-").map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      const toDate = `${month}-${String(lastDay).padStart(2, "0")}`;

      let query = supabase
        .from("transactions")
        .delete()
        .gte("transaction_date", fromDate)
        .lte("transaction_date", toDate);

      if (statusMatch !== null) query = query.eq("status_match", statusMatch);

      const { error } = await query;
      if (error) throw error;

      const label = statusMatch ? `matched bulan ${month}` : `bulan ${month}`;
      toast({ title: `Transaksi ${label} dihapus`, description: "Data berhasil dihapus." });
      fetchDailyStats();
      if (date.startsWith(month)) fetchTransactions();
    } catch (e: any) {
      toast({ title: "Gagal hapus", description: e?.message || "Error", variant: "destructive" });
    } finally {
      setDeleting(false);
    }
  };

  const deleteByDate = async (targetDate: string, statusMatch: string | null) => {
    setDeleting(true);
    try {
      let query = supabase
        .from("transactions")
        .delete()
        .eq("transaction_date", targetDate);

      if (statusMatch !== null) query = query.eq("status_match", statusMatch);

      const { error } = await query;
      if (error) throw error;

      const label = statusMatch ? `matched tanggal ${targetDate}` : `tanggal ${targetDate}`;
      toast({ title: `Transaksi ${label} dihapus`, description: "Data berhasil dihapus." });
      fetchDailyStats();
      if (date === targetDate) fetchTransactions();
    } catch (e: any) {
      toast({ title: "Gagal hapus", description: e?.message || "Error", variant: "destructive" });
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteByStatus = (status: string) => {
    const ids = transactions
      .filter(tx => (tx.status_match ?? "null") === status)
      .map(tx => tx.id);
    if (ids.length === 0) {
      toast({ title: "Tidak ada data", description: `Tidak ada transaksi dengan status ${STATUS_CONFIG[status]?.label ?? status}.` });
      return;
    }
    showConfirm(
      `Hapus Semua ${STATUS_CONFIG[status]?.label ?? status}`,
      `Hapus ${ids.length} transaksi berstatus "${STATUS_CONFIG[status]?.label ?? status}" pada tanggal ${date}?`,
      () => deleteIds(ids)
    );
  };

  // ── Render ───────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar variant="desktop" />

      <div className="flex-1 lg:ml-56 flex flex-col min-h-screen min-w-0 overflow-x-hidden">

        {/* Mobile header (unified style — menu is in bottom dock) */}
        <header className="sticky top-0 z-20 bg-card/90 backdrop-blur-lg border-b border-border/80 px-4 h-14 flex items-center justify-between gap-3 lg:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shrink-0 shadow-sm shadow-primary/20">
              <ListFilter className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[15px] font-bold text-foreground truncate leading-tight">Transaksi Masuk</h1>
              <p className="text-[11px] text-muted-foreground truncate leading-tight mt-0.5">Data dari webhook notifikasi HP</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="icon"
              onClick={fetchTransactions}
              disabled={loading}
              aria-label="Refresh"
              className="w-9 h-9 rounded-xl border-border bg-secondary/75 hover:bg-secondary text-foreground"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
            <FullscreenToggle />
            <ThemeToggle />
          </div>
        </header>

        <main className="flex-1 p-3.5 pb-24 md:p-6 md:pb-6 w-full min-w-0">

          {/* Desktop header */}
          <div className="hidden lg:flex items-center gap-3 mb-4">
            <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
              <ListFilter className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-foreground">Transaksi Masuk</h1>
              <p className="text-xs text-muted-foreground">Data dari webhook notifikasi HP</p>
            </div>
          </div>

          {/* 2-column layout: kiri = tabel harian, kanan = laporan bulanan */}
          <div className="flex flex-col xl:flex-row gap-4 items-stretch xl:items-start w-full min-w-0">

            {/* ── KIRI: Tabel Harian ── */}
            <div className="w-full flex-1 min-w-0 space-y-3 order-last xl:order-first">

              {/* Filter card */}
              <Card className="bg-card border-border/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:shadow-none">
                <CardContent className="p-3 md:p-4 space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">Tanggal</label>
                      <Input
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        className="h-9 text-xs bg-secondary border-border text-foreground dark:[&::-webkit-calendar-picker-indicator]:invert [&::-webkit-calendar-picker-indicator]:opacity-70"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">Status</label>
                      <select
                        value={filterStatus}
                        onChange={(e) => setFilterStatus(e.target.value)}
                        className="h-9 w-full text-xs rounded-md bg-secondary border border-border text-foreground px-2 focus:outline-none"
                      >
                        <option value="all">Semua</option>
                        <option value="matched">Matched</option>
                        <option value="unmatched">Unmatched</option>
                        <option value="review">Review</option>
                        <option value="null">Baru</option>
                      </select>
                    </div>
                  </div>
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground/80" />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Cari nominal, kode, jam..."
                      className="h-9 pl-8 text-xs bg-secondary border-border text-foreground placeholder:text-muted-foreground/70"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="text-xs px-2 py-0.5 rounded-full bg-secondary/70 border border-border text-muted-foreground">
                      Total: <span className="text-foreground font-semibold">{stats.total}</span>
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-green-500/10 border border-green-500/20 text-emerald-600 dark:text-emerald-400">
                      Matched: <span className="font-semibold">{stats.matched}</span>
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-red-500/10 border border-red-500/20 text-rose-600 dark:text-rose-400">
                      Unmatched: <span className="font-semibold">{stats.unmatched}</span>
                    </span>
                    {stats.review > 0 && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-orange-500/10 border border-orange-500/20 text-amber-600 dark:text-amber-400">
                        Review: <span className="font-semibold">{stats.review}</span>
                      </span>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Tabel */}
              <Card className="bg-card border-border/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:shadow-none overflow-hidden">
                <div className="px-4 py-2.5 border-b border-border flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">
                    {loading ? "Memuat..." : <><span className="text-foreground font-semibold">{filtered.length}</span> transaksi</>}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost" size="sm"
                      onClick={fetchTransactions} disabled={loading}
                      className="hidden lg:flex h-7 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                    >
                      <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
                      Refresh
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost" size="sm"
                          disabled={deleting || filtered.length === 0}
                          className="h-7 gap-1.5 text-xs text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-500/12"
                        >
                          {deleting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                          Hapus
                          <ChevronDown className="w-3 h-3" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="bg-popover border-border text-popover-foreground min-w-[210px]">
                        <DropdownMenuItem
                          className="text-xs text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 focus:text-rose-700 dark:focus:text-rose-300 focus:bg-rose-500/12 cursor-pointer"
                          onClick={handleDeleteFiltered}
                        >
                          <Trash2 className="w-3.5 h-3.5 mr-2" />
                          Hapus yang Terlihat ({filtered.length})
                        </DropdownMenuItem>
                        <DropdownMenuSeparator className="bg-border" />
                        <DropdownMenuItem
                          className="text-xs text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 focus:text-emerald-800 dark:focus:text-emerald-300 focus:bg-emerald-500/12 cursor-pointer"
                          onClick={() => handleDeleteByStatus("matched")}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 mr-2" />
                          Hapus Semua Matched
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-xs text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 focus:text-rose-700 dark:focus:text-rose-300 focus:bg-rose-500/12 cursor-pointer"
                          onClick={() => handleDeleteByStatus("unmatched")}
                        >
                          <XCircle className="w-3.5 h-3.5 mr-2" />
                          Hapus Semua Unmatched
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-xs text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 focus:text-amber-800 dark:focus:text-amber-300 focus:bg-amber-500/12 cursor-pointer"
                          onClick={() => handleDeleteByStatus("review")}
                        >
                          <AlertTriangle className="w-3.5 h-3.5 mr-2" />
                          Hapus Semua Review
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-xs text-muted-foreground hover:text-foreground/85 focus:text-foreground/85 focus:bg-secondary/70 cursor-pointer"
                          onClick={() => handleDeleteByStatus("null")}
                        >
                          <Clock className="w-3.5 h-3.5 mr-2" />
                          Hapus Semua Baru
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                {loading ? (
                  <div className="flex items-center justify-center py-16">
                    <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                  </div>
                ) : filtered.length === 0 ? (
                  <div className="text-center py-16 text-muted-foreground/80 text-sm">
                    Tidak ada transaksi ditemukan
                  </div>
                ) : (
                  <>
                    {/* Mobile card list */}
                    <div className="lg:hidden divide-y divide-border">
                      {filtered.map((tx) => {
                        const statusKey = tx.status_match ?? "null";
                        const cfg = STATUS_CONFIG[statusKey] || STATUS_CONFIG["null"];
                        const StatusIcon = cfg.icon;
                        return (
                          <div key={tx.id} className="px-4 py-3 flex items-center">
                            <span className="text-foreground font-semibold text-sm w-24 shrink-0 tabular-nums">{formatCurrency(tx.nominal)}</span>
                            <span className="text-muted-foreground/80 font-mono text-xs w-10 shrink-0">
                              {tx.transaction_time ? tx.transaction_time.slice(0, 5) : "—"}
                            </span>
                            {tx.kode_transaksi && (
                              <span className="text-muted-foreground/80 font-mono text-xs flex-1 truncate px-2">{tx.kode_transaksi}</span>
                            )}
                            <span className={`inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full border whitespace-nowrap ml-auto ${cfg.color}`}>
                              <StatusIcon className="w-3 h-3 shrink-0" />
                              {cfg.label}
                            </span>
                            <button
                              onClick={() => handleDeleteOne(tx)}
                              disabled={deleting}
                              className="shrink-0 w-7 h-7 flex items-center justify-center rounded-md text-muted-foreground/70 hover:text-rose-600 dark:text-rose-400 hover:bg-red-500/10 transition-colors disabled:opacity-40 ml-2"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {/* Desktop table */}
                    <div className="hidden lg:block overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border">
                            {([
                              { label: "Jam",            field: "transaction_time" as SortField },
                              { label: "Nominal",        field: "nominal" as SortField },
                              { label: "Kode Transaksi", field: null },
                              { label: "Status",         field: "status_match" as SortField },
                              { label: "",               field: null },
                            ] as { label: string; field: SortField | null }[]).map(({ label, field }, i) => (
                              <th
                                key={i}
                                className={`px-4 py-3 text-left text-xs font-medium text-muted-foreground/80 whitespace-nowrap ${field ? "cursor-pointer hover:text-foreground/85 select-none" : ""}`}
                                onClick={() => field && toggleSort(field)}
                              >
                                <div className="flex items-center gap-1">
                                  {label}
                                  {field && <SortIcon field={field} />}
                                </div>
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {filtered.map((tx) => {
                            const statusKey = tx.status_match ?? "null";
                            const cfg = STATUS_CONFIG[statusKey] || STATUS_CONFIG["null"];
                            const StatusIcon = cfg.icon;
                            return (
                              <tr key={tx.id} className="hover:bg-secondary/50 transition-colors group">
                                <td className="px-4 py-3 text-foreground/85 font-mono text-xs whitespace-nowrap">
                                  {tx.transaction_time ? tx.transaction_time.slice(0, 5) : "—"}
                                </td>
                                <td className="px-4 py-3 text-foreground font-semibold whitespace-nowrap tabular-nums">
                                  {formatCurrency(tx.nominal)}
                                </td>
                                <td className="px-4 py-3 text-muted-foreground text-xs font-mono max-w-[160px] truncate">
                                  {tx.kode_transaksi || "—"}
                                </td>
                                <td className="px-4 py-3">
                                  <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border ${cfg.color}`}>
                                    <StatusIcon className="w-3 h-3" />
                                    {cfg.label}
                                  </span>
                                </td>
                                <td className="px-4 py-3 w-10">
                                  <button
                                    onClick={() => handleDeleteOne(tx)}
                                    disabled={deleting}
                                    className="w-7 h-7 flex items-center justify-center rounded-md text-muted-foreground/60 lg:text-muted-foreground/40 lg:group-hover:text-muted-foreground hover:!text-rose-600 dark:hover:!text-rose-400 hover:bg-rose-500/10 transition-colors disabled:opacity-40"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </Card>
            </div>

            {/* ── KANAN: Laporan Harian ── */}
            <div className="w-full xl:w-72 shrink-0 min-w-0 space-y-3 order-first xl:order-last overflow-hidden">
              <Card className="bg-card border-border/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:shadow-none overflow-hidden">
                <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-blue-500/10 flex items-center justify-center">
                      <BarChart2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    </div>
                    <span className="text-sm font-semibold text-foreground">Laporan Harian</span>
                  </div>
                  <button
                    onClick={fetchDailyStats}
                    disabled={dailyLoading}
                    className="w-7 h-7 flex items-center justify-center rounded-md text-muted-foreground/80 hover:text-foreground hover:bg-secondary/70 transition-colors"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${dailyLoading ? "animate-spin" : ""}`} />
                  </button>
                </div>
                <CardContent className="p-0">
                  {dailyLoading ? (
                    <div className="flex items-center justify-center py-10">
                      <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                    </div>
                  ) : dailyStats.length === 0 ? (
                    <div className="text-center py-10 text-muted-foreground/80 text-xs">Belum ada data</div>
                  ) : (
                    <div className="divide-y divide-border max-h-[600px] overflow-y-auto">
                      {dailyStats.map((s) => {
                        const matchPct = s.total > 0 ? Math.round((s.matched / s.total) * 100) : 0;
                        const isActive = date === s.date;
                        return (
                          <div
                            key={s.date}
                            className={`px-4 py-3 space-y-2 ${isActive ? "bg-primary/6 border-l-2 border-primary/50" : ""}`}
                          >
                            {/* Tanggal + total */}
                            <div className="flex items-center justify-between">
                              <button
                                className="flex items-center gap-1.5 hover:opacity-80 transition-opacity"
                                onClick={() => setDate(s.date)}
                                title="Klik untuk lihat transaksi tanggal ini"
                              >
                                <TrendingUp className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                                <span className={`text-xs font-semibold ${isActive ? "text-primary" : "text-foreground"}`}>
                                  {s.label}
                                </span>
                              </button>
                              <span className="text-xs text-muted-foreground/80">{s.total} tx</span>
                            </div>
                            {/* Progress bar */}
                            <div className="h-1.5 rounded-full bg-secondary overflow-hidden">
                              <div
                                className="h-full rounded-full bg-primary transition-all"
                                style={{ width: `${matchPct}%` }}
                              />
                            </div>
                            {/* Matched / Unmatched */}
                            <div className="flex items-center gap-1.5 text-[10px]">
                              <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="w-2.5 h-2.5" />
                                <span className="font-semibold">{s.matched}</span> matched
                              </span>
                              <span className="text-muted-foreground/70">·</span>
                              <span className="flex items-center gap-1 text-rose-600 dark:text-rose-400">
                                <XCircle className="w-2.5 h-2.5" />
                                <span className="font-semibold">{s.unmatched}</span> unmatched
                              </span>
                              <span className="ml-auto font-semibold" style={{
                                color: matchPct >= 80 ? "#4ade80" : matchPct >= 50 ? "#fb923c" : "#f87171"
                              }}>
                                {matchPct}%
                              </span>
                            </div>
                            {/* Delete buttons */}
                            <div className="flex items-center gap-1.5 pt-0.5">
                              <button
                                onClick={() => showConfirm(
                                  `Hapus Semua — ${s.label}`,
                                  `Hapus ${s.total} transaksi tanggal ${s.label}? Tidak bisa dibatalkan.`,
                                  () => deleteByDate(s.date, null)
                                )}
                                disabled={deleting || s.total === 0}
                                className="flex-1 flex items-center justify-center gap-1 h-6 rounded text-[10px] text-rose-600 dark:text-rose-400 border border-red-500/20 bg-red-500/5 hover:bg-red-500/15 transition-colors disabled:opacity-40"
                              >
                                <Trash2 className="w-2.5 h-2.5" />
                                Hapus Hari Ini
                              </button>
                              <button
                                onClick={() => showConfirm(
                                  `Hapus Matched — ${s.label}`,
                                  `Hapus ${s.matched} transaksi matched tanggal ${s.label}? Tidak bisa dibatalkan.`,
                                  () => deleteByDate(s.date, "matched")
                                )}
                                disabled={deleting || s.matched === 0}
                                className="flex-1 flex items-center justify-center gap-1 h-6 rounded text-[10px] text-amber-600 dark:text-amber-400 border border-orange-500/20 bg-orange-500/5 hover:bg-orange-500/15 transition-colors disabled:opacity-40"
                              >
                                <Trash2 className="w-2.5 h-2.5" />
                                Hapus Matched
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

          </div>
        </main>
      </div>

      {/* Confirm Dialog */}
      <AlertDialog open={confirmDialog.open} onOpenChange={(open) => setConfirmDialog(prev => ({ ...prev, open }))}>
        <AlertDialogContent className="bg-card border-border/80 text-foreground rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-foreground">{confirmDialog.title}</AlertDialogTitle>
            <AlertDialogDescription className="text-muted-foreground">
              {confirmDialog.description}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="bg-secondary/70 border-border text-foreground/85 hover:bg-secondary hover:text-foreground">
              Batal
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700 text-white border-0"
              onClick={() => {
                setConfirmDialog(prev => ({ ...prev, open: false }));
                confirmDialog.onConfirm();
              }}
            >
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Transactions;
