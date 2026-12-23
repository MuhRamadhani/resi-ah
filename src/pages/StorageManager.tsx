import { useEffect, useMemo, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { deleteReceiptFiles, getImageProxyUrl } from "@/lib/deleteStorage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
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
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2,
  Trash2,
  RefreshCw,
  HardDrive,
  Search,
  BarChart2,
  Eye,
  X,
  Database,
  Cloud,
  CheckCircle2,
  AlertTriangle,
  Clock,
  FileImage,
  Calendar,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import AdminSidebar from "@/components/AdminSidebar";
import ThemeToggle from "@/components/ThemeToggle";
import ThemeCustomizer from "@/components/ThemeCustomizer";
import FullscreenToggle from "@/components/FullscreenToggle";
import { MOTION_SPRING } from "@/components/MotionPrimitives";

interface FileRow {
  id: string;
  image_url: string;
  nomor_hp: string;
  status: string;
  created_at: string;
}

interface R2FileRow {
  name: string;
  size: number;
  lastModified: string;
}

interface DailyFileStat {
  date: string;
  label: string;
  count: number;
  ids: string[];
  urls: string[];
}

const fmtBytes = (n: number) => {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
};

const fmtDate = (d: Date) =>
  d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

type Tab = "r2" | "db";

const StorageManager = () => {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [tab, setTab] = useState<Tab>("r2");

  // DB tab state
  const [files, setFiles] = useState<FileRow[]>([]);
  const [loadingDb, setLoadingDb] = useState(false);
  const [deletingDb, setDeletingDb] = useState(false);
  const [search, setSearch] = useState("");

  // R2 tab state
  const [r2Files, setR2Files] = useState<R2FileRow[]>([]);
  const [loadingR2, setLoadingR2] = useState(false);
  const [deletingR2, setDeletingR2] = useState(false);
  const [deleteProgress, setDeleteProgress] = useState<{ done: number; total: number } | null>(null);
  const [r2Search, setR2Search] = useState("");
  const [r2Filter, setR2Filter] = useState<"all" | "linked" | "orphan">("all");
  const [selectedR2, setSelectedR2] = useState<Set<string>>(new Set());

  // Preview modal
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        navigate("/admin/login");
        return;
      }
      fetchR2Files();
      fetchDbFiles();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchDbFiles = async () => {
    setLoadingDb(true);
    try {
      const { data, error } = await supabase
        .from("receipts")
        .select("id, image_url, nomor_hp, status, created_at")
        .not("image_url", "is", null)
        .neq("image_url", "")
        .order("created_at", { ascending: false });
      if (error) throw error;
      setFiles((data || []) as FileRow[]);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Terjadi kesalahan";
      toast({ title: "Gagal memuat DB", description: message, variant: "destructive" });
    }
    setLoadingDb(false);
  };

  const fetchR2Files = async () => {
    setLoadingR2(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      const SUPABASE_URL = (supabase as unknown as { supabaseUrl: string }).supabaseUrl;
      const res = await fetch(`${SUPABASE_URL}/functions/v1/r2-list`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      setR2Files(json.files || []);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Terjadi kesalahan";
      toast({ title: "Gagal memuat R2", description: message, variant: "destructive" });
    }
    setLoadingR2(false);
  };

  // DB stats
  const approvedFiles = useMemo(() => files.filter((f) => f.status === "Approved"), [files]);
  const pendingFiles = useMemo(() => files.filter((f) => f.status === "Pending"), [files]);
  const filteredDb = useMemo(() => {
    if (!search.trim()) return files;
    const q = search.toLowerCase();
    return files.filter(
      (f) => f.nomor_hp?.toLowerCase().includes(q) || f.image_url?.toLowerCase().includes(q)
    );
  }, [files, search]);

  const dailyStats = useMemo<DailyFileStat[]>(() => {
    const map = new Map<string, DailyFileStat>();
    for (const f of files) {
      const dateKey = f.created_at ? f.created_at.slice(0, 10) : "unknown";
      if (!map.has(dateKey)) {
        const d = f.created_at ? new Date(`${dateKey}T00:00:00+07:00`) : new Date();
        map.set(dateKey, { date: dateKey, label: fmtDate(d), count: 0, ids: [], urls: [] });
      }
      const stat = map.get(dateKey)!;
      stat.count++;
      stat.ids.push(f.id);
      stat.urls.push(f.image_url);
    }
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [files]);

  // Set of filenames present in DB
  const dbFileNames = useMemo(() => {
    const s = new Set<string>();
    for (const f of files) {
      if (!f.image_url) continue;
      try {
        const u = new URL(f.image_url);
        const name = u.pathname.replace(/^\/+/, "").split("/").pop() || "";
        if (name) s.add(name);
      } catch {
        // ignore invalid URL
      }
    }
    return s;
  }, [files]);

  // R2 stats
  const totalR2Size = useMemo(() => r2Files.reduce((s, f) => s + f.size, 0), [r2Files]);
  const linkedR2Files = useMemo(
    () => r2Files.filter((f) => dbFileNames.has(f.name)),
    [r2Files, dbFileNames]
  );
  const orphanR2Files = useMemo(
    () => r2Files.filter((f) => !dbFileNames.has(f.name)),
    [r2Files, dbFileNames]
  );

  const filteredR2 = useMemo(() => {
    let base = r2Files;
    if (r2Filter === "linked") base = linkedR2Files;
    else if (r2Filter === "orphan") base = orphanR2Files;
    if (!r2Search.trim()) return base;
    const q = r2Search.toLowerCase();
    return base.filter((f) => f.name.toLowerCase().includes(q));
  }, [r2Files, linkedR2Files, orphanR2Files, r2Filter, r2Search]);

  const deleteDbFiles = async (ids: string[], urls: string[], label: string) => {
    if (urls.length === 0) return;
    setDeletingDb(true);
    try {
      for (let i = 0; i < urls.length; i += 20) {
        await deleteReceiptFiles(urls.slice(i, i + 20));
      }
      for (let i = 0; i < ids.length; i += 500) {
        await supabase.from("receipts").update({ image_url: "" }).in("id", ids.slice(i, i + 500));
      }
      toast({ title: `${urls.length} gambar ${label} berhasil dihapus` });
      fetchDbFiles();
      fetchR2Files();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Terjadi kesalahan";
      toast({ title: "Gagal hapus", description: message, variant: "destructive" });
    }
    setDeletingDb(false);
  };

  const deleteR2ByNames = async (names: string[], label: string) => {
    if (names.length === 0) return;
    setDeletingR2(true);
    setDeleteProgress({ done: 0, total: names.length });
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      const SUPABASE_URL = (supabase as unknown as { supabaseUrl: string }).supabaseUrl;

      const BATCH = 10;
      let totalDeleted = 0;
      for (let i = 0; i < names.length; i += BATCH) {
        const chunk = names.slice(i, i + BATCH);
        const res = await fetch(`${SUPABASE_URL}/functions/v1/r2-list`, {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ names: chunk }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        totalDeleted += json.deleted ?? 0;
        setDeleteProgress({ done: Math.min(i + BATCH, names.length), total: names.length });
      }

      toast({ title: `${totalDeleted} file R2 ${label} berhasil dihapus` });
      setSelectedR2(new Set());
      fetchR2Files();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Terjadi kesalahan";
      toast({ title: "Gagal hapus R2", description: message, variant: "destructive" });
    }
    setDeletingR2(false);
    setDeleteProgress(null);
  };

  const toggleSelectR2 = useCallback((name: string) => {
    setSelectedR2((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }, []);

  const selectAllFilteredR2 = () => {
    setSelectedR2(new Set(filteredR2.map((f) => f.name)));
  };

  const clearSelectionR2 = () => setSelectedR2(new Set());

  const allFilteredSelected =
    filteredR2.length > 0 && filteredR2.every((f) => selectedR2.has(f.name));

  return (
    <div className="min-h-screen bg-background flex overflow-x-hidden">
      <AdminSidebar variant="desktop" />

      <div className="flex-1 lg:ml-56 flex flex-col min-h-screen min-w-0">
        {/* Unified sticky header */}
        <header className="sticky top-0 z-20 bg-card/85 backdrop-blur-lg border-b border-border/80">
          <div className="px-4 py-3 md:px-6 md:py-3.5 flex items-center gap-3">
            <div className="w-9 h-9 md:w-10 md:h-10 rounded-xl bg-primary/10 text-primary border border-primary/15 flex items-center justify-center shrink-0">
              <HardDrive className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <h1 className="text-[15px] md:text-lg font-bold text-foreground tracking-tight truncate">
                Storage
              </h1>
              <p className="text-[11px] md:text-xs text-muted-foreground truncate">
                Kelola gambar resi di Cloudflare R2 &amp; Database
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  fetchR2Files();
                  fetchDbFiles();
                }}
                disabled={loadingR2 || loadingDb}
                className="h-9 rounded-xl border-border bg-secondary/60 hover:bg-secondary text-foreground gap-1.5 px-2.5 sm:px-3"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingR2 || loadingDb ? "animate-spin" : ""}`} />
                <span className="hidden sm:inline text-xs font-medium">Refresh</span>
              </Button>
              <ThemeCustomizer />
              <FullscreenToggle />
              <div className="lg:hidden">
                <ThemeToggle />
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 px-3.5 py-4 pb-24 md:px-6 md:py-6 md:pb-8 max-w-[1440px] w-full mx-auto space-y-4 md:space-y-5 min-w-0">
          {/* Tabs + subtle right info */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex gap-1 bg-card border border-border/80 p-1 rounded-xl shadow-soft">
              {(
                [
                  { id: "r2" as const, label: "R2 Files", count: r2Files.length, Icon: Cloud },
                  { id: "db" as const, label: "DB Records", count: files.length, Icon: Database },
                ] as const
              ).map(({ id, label, count, Icon }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    className={`relative flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      active ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="storage-active-tab-pill"
                        transition={MOTION_SPRING}
                        className="absolute inset-0 rounded-lg bg-primary shadow-sm"
                        aria-hidden="true"
                      />
                    )}
                    <Icon className="relative z-10 w-3.5 h-3.5" />
                    <span className="relative z-10">{label}</span>
                    <span
                      className={`relative z-10 font-mono text-[10px] tabular-nums px-1.5 py-0.5 rounded-md ${
                        active ? "bg-white/20 text-white" : "bg-secondary text-muted-foreground"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {tab === "r2" && orphanR2Files.length > 0 && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={deletingR2}
                    className="h-9 rounded-xl border-destructive/30 bg-destructive/5 text-destructive hover:bg-destructive hover:text-destructive-foreground text-xs font-semibold gap-1.5 shadow-soft"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Bersihkan {orphanR2Files.length} Orphan
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent className="bg-card border-border rounded-2xl">
                  <AlertDialogHeader>
                    <AlertDialogTitle className="text-foreground">
                      Hapus semua file orphan?
                    </AlertDialogTitle>
                    <AlertDialogDescription className="text-muted-foreground">
                      {orphanR2Files.length} file R2 yang tidak terhubung ke database akan dihapus permanen.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel className="rounded-xl">Batal</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() =>
                        deleteR2ByNames(
                          orphanR2Files.map((f) => f.name),
                          "orphan"
                        )
                      }
                      className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      Hapus Orphan
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>

          {/* TAB R2 */}
          {tab === "r2" && (
            <div className="space-y-4">
              {/* Balanced 4 KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
                {[
                  {
                    label: "Total File R2",
                    value: r2Files.length,
                    color: "text-foreground",
                    iconBg: "bg-primary/10 text-primary",
                    Icon: FileImage,
                  },
                  {
                    label: "Total Ukuran",
                    value: fmtBytes(totalR2Size),
                    color: "text-primary",
                    iconBg: "bg-primary/10 text-primary",
                    Icon: Cloud,
                  },
                  {
                    label: "Terhubung DB",
                    value: linkedR2Files.length,
                    color: "text-emerald-600 dark:text-emerald-400",
                    iconBg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
                    Icon: CheckCircle2,
                  },
                  {
                    label: "File Orphan",
                    value: orphanR2Files.length,
                    color: "text-rose-600 dark:text-rose-400",
                    iconBg: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
                    Icon: AlertTriangle,
                  },
                ].map(({ label, value, color, iconBg, Icon }) => (
                  <Card key={label} className="card-elevated-hover">
                    <CardContent className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-muted-foreground">{label}</p>
                        <p className={`font-mono text-xl md:text-2xl font-bold tabular-nums mt-1 truncate ${color}`}>
                          {value}
                        </p>
                      </div>
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconBg}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>

              {/* Animated progress bar when deleting */}
              <AnimatePresence>
                {deleteProgress && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                  >
                    <Card className="card-elevated border-destructive/30">
                      <CardContent className="p-4 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-foreground flex items-center gap-2">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-destructive" />
                            Menghapus file dari R2...
                          </span>
                          <span className="font-mono font-bold text-destructive tabular-nums">
                            {Math.round((deleteProgress.done / deleteProgress.total) * 100)}% ({deleteProgress.done}/{deleteProgress.total})
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-secondary overflow-hidden">
                          <motion.div
                            className="h-full rounded-full bg-gradient-to-r from-primary to-destructive"
                            animate={{ width: `${Math.max(4, (deleteProgress.done / deleteProgress.total) * 100)}%` }}
                            transition={{ ease: "easeOut", duration: 0.25 }}
                          />
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Unified Toolbar */}
              <Card className="card-elevated">
                <CardContent className="p-3 md:p-4 flex flex-col lg:flex-row lg:items-center gap-3">
                  {/* Search */}
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      value={r2Search}
                      onChange={(e) => setR2Search(e.target.value)}
                      placeholder="Cari nama file R2..."
                      className="pl-9 h-9 text-xs md:text-sm rounded-xl bg-secondary/60 border-border text-foreground"
                    />
                  </div>

                  {/* Filter pills */}
                  <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-secondary/50 p-1 shrink-0 self-start lg:self-auto">
                    {(
                      [
                        { id: "all", label: "Semua", count: r2Files.length },
                        { id: "linked", label: "DB", count: linkedR2Files.length },
                        { id: "orphan", label: "Orphan", count: orphanR2Files.length },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setR2Filter(opt.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                          r2Filter === opt.id
                            ? "bg-card text-foreground shadow-sm border border-border/60"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <span>{opt.label}</span>
                        <span className="font-mono text-[10px] tabular-nums opacity-75">
                          {opt.count}
                        </span>
                      </button>
                    ))}
                  </div>

                  {/* Compact right-aligned actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={allFilteredSelected ? clearSelectionR2 : selectAllFilteredR2}
                      disabled={filteredR2.length === 0}
                      className="h-9 rounded-xl text-xs font-medium border-border bg-card hover:bg-secondary"
                    >
                      {allFilteredSelected ? "Batal Pilih" : "Pilih Semua"}
                    </Button>

                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={deletingR2 || selectedR2.size === 0}
                          className="h-9 rounded-xl text-xs font-semibold border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-600 hover:text-white gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus Terpilih ({selectedR2.size})
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent className="bg-card border-border rounded-2xl">
                        <AlertDialogHeader>
                          <AlertDialogTitle className="text-foreground">
                            Hapus {selectedR2.size} file terpilih?
                          </AlertDialogTitle>
                          <AlertDialogDescription className="text-muted-foreground">
                            File akan dihapus permanen dari R2. Tindakan ini tidak bisa dibatalkan.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel className="rounded-xl">Batal</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => deleteR2ByNames([...selectedR2], "terpilih")}
                            className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          >
                            Hapus
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>

                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={deletingR2 || r2Files.length === 0}
                          className="h-9 rounded-xl text-xs font-semibold gap-1.5"
                        >
                          {deletingR2 ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                          Hapus Semua
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent className="bg-card border-border rounded-2xl">
                        <AlertDialogHeader>
                          <AlertDialogTitle className="text-foreground">
                            Hapus SEMUA {r2Files.length} file R2?
                          </AlertDialogTitle>
                          <AlertDialogDescription className="text-muted-foreground">
                            Semua gambar di R2 akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel className="rounded-xl">Batal</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() =>
                              deleteR2ByNames(
                                r2Files.map((f) => f.name),
                                "semua"
                              )
                            }
                            className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          >
                            Hapus Semua
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </CardContent>
              </Card>

              {/* R2 File Table */}
              <Card className="card-elevated overflow-hidden">
                <div className="px-4 py-3 border-b border-border flex items-center justify-between bg-secondary/35">
                  <span className="text-xs font-medium text-muted-foreground">
                    {loadingR2 ? (
                      "Memuat daftar file..."
                    ) : (
                      <>
                        Menampilkan <strong className="text-foreground">{filteredR2.length}</strong> file
                        {selectedR2.size > 0 && (
                          <span className="ml-2 text-primary font-semibold">
                            ({selectedR2.size} dipilih)
                          </span>
                        )}
                      </>
                    )}
                  </span>
                  <span className="text-[11px] text-muted-foreground hidden sm:inline">
                    Klik baris untuk memilih file
                  </span>
                </div>

                {loadingR2 ? (
                  <div className="flex flex-col items-center justify-center gap-2 py-16 text-muted-foreground text-sm">
                    <Loader2 className="w-6 h-6 animate-spin text-primary" />
                    <span>Memuat file R2...</span>
                  </div>
                ) : filteredR2.length === 0 ? (
                  <div className="text-center py-16 text-muted-foreground text-sm">
                    Tidak ada file ditemukan
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border bg-secondary/20">
                          <th className="px-4 py-3 w-10 text-left">
                            <input
                              type="checkbox"
                              checked={allFilteredSelected}
                              onChange={() =>
                                allFilteredSelected ? clearSelectionR2() : selectAllFilteredR2()
                              }
                              aria-label="Pilih semua file"
                              className="w-4 h-4 rounded accent-primary cursor-pointer"
                            />
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground">
                            Nama File
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground">
                            Status
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-semibold text-muted-foreground">
                            Ukuran
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground whitespace-nowrap">
                            Terakhir Diubah
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-semibold text-muted-foreground w-24">
                            Aksi
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/70">
                        {filteredR2.map((f) => {
                          const isOrphan = !dbFileNames.has(f.name);
                          const isSelected = selectedR2.has(f.name);
                          return (
                            <tr
                              key={f.name}
                              onClick={() => toggleSelectR2(f.name)}
                              className={`transition-colors cursor-pointer ${
                                isSelected ? "bg-primary/5" : "hover:bg-secondary/50"
                              }`}
                            >
                              <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleSelectR2(f.name)}
                                  aria-label={`Pilih ${f.name}`}
                                  className="w-4 h-4 rounded accent-primary cursor-pointer"
                                />
                              </td>
                              <td className="px-4 py-3 max-w-[320px]">
                                <span className="text-foreground font-mono text-xs truncate block">
                                  {f.name}
                                </span>
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                {isOrphan ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                                    Orphan
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                    Terhubung
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-muted-foreground text-xs whitespace-nowrap tabular-nums">
                                {fmtBytes(f.size)}
                              </td>
                              <td className="px-4 py-3 text-muted-foreground text-xs whitespace-nowrap tabular-nums">
                                {f.lastModified
                                  ? new Date(f.lastModified).toLocaleString("id-ID", {
                                      day: "numeric",
                                      month: "short",
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })
                                  : "-"}
                              </td>
                              <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewUrl(
                                        `${(supabase as unknown as { supabaseUrl: string }).supabaseUrl}/functions/v1/r2-image?file=${encodeURIComponent(f.name)}`
                                      )
                                    }
                                    className="w-8 h-8 rounded-lg flex items-center justify-center bg-secondary/70 hover:bg-primary/10 hover:text-primary text-muted-foreground border border-border/70 transition-colors"
                                    title="Preview gambar"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                      <button
                                        type="button"
                                        className="w-8 h-8 rounded-lg flex items-center justify-center bg-rose-500/5 hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20 transition-colors"
                                        title="Hapus file"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent className="bg-card border-border rounded-2xl">
                                      <AlertDialogHeader>
                                        <AlertDialogTitle className="text-foreground">
                                          Hapus file ini?
                                        </AlertDialogTitle>
                                        <AlertDialogDescription className="text-muted-foreground">
                                          <span className="font-mono text-xs text-foreground break-all">
                                            {f.name}
                                          </span>{" "}
                                          akan dihapus permanen dari R2.
                                        </AlertDialogDescription>
                                      </AlertDialogHeader>
                                      <AlertDialogFooter>
                                        <AlertDialogCancel className="rounded-xl">Batal</AlertDialogCancel>
                                        <AlertDialogAction
                                          onClick={() => deleteR2ByNames([f.name], "")}
                                          className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                        >
                                          Hapus
                                        </AlertDialogAction>
                                      </AlertDialogFooter>
                                    </AlertDialogContent>
                                  </AlertDialog>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>
          )}

          {/* TAB DB */}
          {tab === "db" && (
            <div className="space-y-4">
              {/* 4 KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
                {[
                  {
                    label: "Total DB",
                    value: files.length,
                    color: "text-foreground",
                    iconBg: "bg-primary/10 text-primary",
                    Icon: Database,
                  },
                  {
                    label: "Approved",
                    value: approvedFiles.length,
                    color: "text-emerald-600 dark:text-emerald-400",
                    iconBg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
                    Icon: CheckCircle2,
                  },
                  {
                    label: "Pending",
                    value: pendingFiles.length,
                    color: "text-amber-600 dark:text-amber-400",
                    iconBg: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
                    Icon: Clock,
                  },
                  {
                    label: "Hari Tercatat",
                    value: dailyStats.length,
                    color: "text-primary",
                    iconBg: "bg-primary/10 text-primary",
                    Icon: Calendar,
                  },
                ].map(({ label, value, color, iconBg, Icon }) => (
                  <Card key={label} className="card-elevated-hover">
                    <CardContent className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-muted-foreground">{label}</p>
                        <p className={`font-mono text-xl md:text-2xl font-bold tabular-nums mt-1 ${color}`}>
                          {value}
                        </p>
                      </div>
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconBg}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-4 items-start">
                {/* Main DB table */}
                <div className="space-y-4 min-w-0">
                  <Card className="card-elevated">
                    <CardContent className="p-3 md:p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                      <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          placeholder="Cari nomor HP atau URL gambar..."
                          className="pl-9 h-9 text-xs md:text-sm rounded-xl bg-secondary/60 border-border text-foreground"
                        />
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={deletingDb || approvedFiles.length === 0}
                              className="h-9 rounded-xl text-xs font-semibold border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600 hover:text-white gap-1.5"
                            >
                              {deletingDb ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                              Hapus Approved ({approvedFiles.length})
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent className="bg-card border-border rounded-2xl">
                            <AlertDialogHeader>
                              <AlertDialogTitle className="text-foreground">
                                Hapus gambar Approved?
                              </AlertDialogTitle>
                              <AlertDialogDescription className="text-muted-foreground">
                                {approvedFiles.length} gambar resi berstatus Approved akan dihapus dari R2.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel className="rounded-xl">Batal</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() =>
                                  deleteDbFiles(
                                    approvedFiles.map((f) => f.id),
                                    approvedFiles.map((f) => f.image_url),
                                    "Approved"
                                  )
                                }
                                className="rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"
                              >
                                Hapus
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>

                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={deletingDb || files.length === 0}
                              className="h-9 rounded-xl text-xs font-semibold gap-1.5"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Hapus Semua
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent className="bg-card border-border rounded-2xl">
                            <AlertDialogHeader>
                              <AlertDialogTitle className="text-foreground">
                                Hapus SEMUA {files.length} gambar?
                              </AlertDialogTitle>
                              <AlertDialogDescription className="text-muted-foreground">
                                Semua gambar di R2 akan dihapus permanen termasuk yang Pending.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel className="rounded-xl">Batal</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() =>
                                  deleteDbFiles(
                                    files.map((f) => f.id),
                                    files.map((f) => f.image_url),
                                    "semua"
                                  )
                                }
                                className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
                              >
                                Hapus Semua
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="card-elevated overflow-hidden">
                    <div className="px-4 py-3 border-b border-border bg-secondary/35">
                      <span className="text-xs font-medium text-muted-foreground">
                        {loadingDb ? (
                          "Memuat..."
                        ) : (
                          <>
                            <strong className="text-foreground">{filteredDb.length}</strong> resi dengan gambar
                          </>
                        )}
                      </span>
                    </div>

                    {loadingDb ? (
                      <div className="flex flex-col items-center justify-center gap-2 py-16 text-muted-foreground text-sm">
                        <Loader2 className="w-6 h-6 animate-spin text-primary" />
                        <span>Memuat data DB...</span>
                      </div>
                    ) : filteredDb.length === 0 ? (
                      <div className="text-center py-16 text-muted-foreground text-sm">
                        Tidak ada gambar ditemukan
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-border bg-secondary/20">
                              <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground">
                                Nomor HP
                              </th>
                              <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground">
                                Tanggal
                              </th>
                              <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground">
                                Status
                              </th>
                              <th className="px-4 py-3 text-right text-xs font-semibold text-muted-foreground w-24">
                                Aksi
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/70">
                            {filteredDb.map((f) => (
                              <tr key={f.id} className="hover:bg-secondary/50 transition-colors">
                                <td className="px-4 py-3 text-foreground font-mono text-xs">
                                  {f.nomor_hp || "-"}
                                </td>
                                <td className="px-4 py-3 text-muted-foreground text-xs whitespace-nowrap tabular-nums">
                                  {f.created_at
                                    ? new Date(f.created_at).toLocaleString("id-ID", {
                                        day: "numeric",
                                        month: "short",
                                        hour: "2-digit",
                                        minute: "2-digit",
                                      })
                                    : "-"}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                                      f.status === "Approved"
                                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                                        : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                                    }`}
                                  >
                                    {f.status}
                                  </span>
                                </td>
                                <td className="px-4 py-3">
                                  <div className="flex items-center justify-end gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setPreviewUrl(getImageProxyUrl(f.image_url))}
                                      className="w-8 h-8 rounded-lg flex items-center justify-center bg-secondary/70 hover:bg-primary/10 hover:text-primary text-muted-foreground border border-border/70 transition-colors"
                                      title="Preview"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                    </button>
                                    <AlertDialog>
                                      <AlertDialogTrigger asChild>
                                        <button
                                          type="button"
                                          className="w-8 h-8 rounded-lg flex items-center justify-center bg-rose-500/5 hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20 transition-colors"
                                          title="Hapus"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </AlertDialogTrigger>
                                      <AlertDialogContent className="bg-card border-border rounded-2xl">
                                        <AlertDialogHeader>
                                          <AlertDialogTitle className="text-foreground">
                                            Hapus gambar ini?
                                          </AlertDialogTitle>
                                          <AlertDialogDescription className="text-muted-foreground">
                                            Gambar resi {f.nomor_hp} akan dihapus permanen dari R2.
                                          </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                          <AlertDialogCancel className="rounded-xl">Batal</AlertDialogCancel>
                                          <AlertDialogAction
                                            onClick={() => deleteDbFiles([f.id], [f.image_url], "")}
                                            className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                          >
                                            Hapus
                                          </AlertDialogAction>
                                        </AlertDialogFooter>
                                      </AlertDialogContent>
                                    </AlertDialog>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </Card>
                </div>

                {/* Right panel: Per Hari cleanup */}
                <Card className="card-elevated overflow-hidden">
                  <div className="px-4 py-3.5 border-b border-border flex items-center justify-between bg-secondary/35">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                        <BarChart2 className="w-4 h-4" />
                      </div>
                      <span className="text-sm font-semibold text-foreground">Hapus Per Hari</span>
                    </div>
                  </div>

                  {loadingDb ? (
                    <div className="flex items-center justify-center py-10">
                      <Loader2 className="w-5 h-5 animate-spin text-primary" />
                    </div>
                  ) : dailyStats.length === 0 ? (
                    <div className="text-center py-10 text-muted-foreground text-xs">
                      Tidak ada data
                    </div>
                  ) : (
                    <div className="divide-y divide-border/70 max-h-[65vh] overflow-y-auto">
                      {dailyStats.map((stat) => (
                        <div key={stat.date} className="px-4 py-3 flex items-center justify-between gap-2 hover:bg-secondary/40 transition-colors">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-foreground truncate">
                              {stat.label}
                            </p>
                            <p className="text-[11px] text-muted-foreground tabular-nums">
                              {stat.count} file gambar
                            </p>
                          </div>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={deletingDb}
                                className="h-8 px-2.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/12 text-xs gap-1 shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Hapus
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent className="bg-card border-border rounded-2xl">
                              <AlertDialogHeader>
                                <AlertDialogTitle className="text-foreground">
                                  Hapus file {stat.label}?
                                </AlertDialogTitle>
                                <AlertDialogDescription className="text-muted-foreground">
                                  {stat.count} gambar akan dihapus permanen dari R2.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel className="rounded-xl">Batal</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() =>
                                    deleteDbFiles(stat.ids, stat.urls, `tanggal ${stat.label}`)
                                  }
                                  className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                >
                                  Hapus
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Preview Modal */}
      <Dialog
        open={!!previewUrl}
        onOpenChange={(open) => {
          if (!open) setPreviewUrl(null);
        }}
      >
        <DialogContent className="max-w-[95vw] sm:max-w-2xl p-0 overflow-hidden [&>button]:hidden bg-transparent border-none shadow-none">
          <DialogTitle className="sr-only">Preview Gambar</DialogTitle>
          <div className="relative bg-card rounded-2xl border border-border shadow-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setPreviewUrl(null)}
              className="absolute right-3 top-3 z-50 rounded-full bg-card/90 border border-border text-foreground p-2 shadow-lg hover:bg-card transition-colors"
              aria-label="Tutup preview"
            >
              <X className="h-4 w-4" />
            </button>
            {previewUrl && (
              <img
                src={previewUrl}
                alt="Preview Resi"
                className="w-full max-h-[80vh] object-contain"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default StorageManager;
