import { useState, useEffect, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  Loader2,
  ArrowLeft,
  ArrowLeftRight,
  Eye,
  X,
  XCircle,
  AlertCircle,
  Download,
  ChevronDown,
  FileText,
  Image as ImageIcon,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getImageProxyUrl } from "@/lib/deleteStorage";
import {
  exportCocokkanToPdf,
  type CocokkanExportScope,
} from "@/lib/exportReceiptsPdf";
import { exportCocokkanToJpeg } from "@/lib/exportCocokkanJpeg";
import { useToast } from "@/hooks/use-toast";
import AdminSidebar from "@/components/AdminSidebar";
import ThemeToggle from "@/components/ThemeToggle";
import ThemeCustomizer from "@/components/ThemeCustomizer";
import FullscreenToggle from "@/components/FullscreenToggle";
import { DatePicker } from "@/components/DatePicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AnimatedNumber,
  MOTION_EASE,
  SmoothSegmentedTabs,
} from "@/components/MotionPrimitives";

interface PendingReceipt {
  id: string;
  nama: string | null;
  nomor_hp: string | null;
  nominal: number;
  jam_transfer: string | null;
  keterangan: string | null;
  status: string;
  created_at: string;
  receipt_wa_messages?: { group_name: string | null }[];
}

interface IncomingTx {
  id: string;
  nominal: number;
  transaction_date: string;
  transaction_time: string | null;
  kode_transaksi: string | null;
  status_match: string | null;
}

interface GroupedMatch {
  key: string;
  nama: string;
  nomorHp: string;
  groupName: string;
  nominal: number;
  receipts: PendingReceipt[];
  jamResiList: string[];
  primaryJamResi: string;
  matchingTx: IncomingTx[];
  txTimes: string[];
}

const formatRupiah = (n: number) => `Rp ${Number(n || 0).toLocaleString("id-ID")}`;

const formatTimeShort = (t: string | null | undefined): string => {
  if (!t) return "";
  const str = String(t).trim();
  const m = str.match(/(\d{1,2}:\d{2})/);
  return m ? m[1].padStart(5, "0") : str.slice(0, 5);
};

const todayWib = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

const formatDateId = (isoDate: string) => {
  try {
    const [y, m, d] = isoDate.split("-").map(Number);
    return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  } catch {
    return isoDate;
  }
};

const getGroupName = (r: PendingReceipt) => {
  const fromWa = r.receipt_wa_messages?.[0]?.group_name;
  const raw = fromWa || r.keterangan || "";
  const match = raw.match(/K\.?\s*AH\s*\d+/i);
  if (match) return match[0].replace(/\s+/g, "").replace(/^k\.?ah/i, "K.AH");
  return raw.trim() || "-";
};

export default function CocokkanPending() {
  const location = useLocation();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [date, setDate] = useState(() => {
    const params = new URLSearchParams(location.search);
    return params.get("date") || todayWib();
  });
  const [userId, setUserId] = useState<string | null>(null);
  const [pendingReceipts, setPendingReceipts] = useState<PendingReceipt[]>([]);
  const [transactions, setTransactions] = useState<IncomingTx[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [matchFilter, setMatchFilter] = useState<"all" | "matched" | "unmatched">("all");
  const [sortBy, setSortBy] = useState<"default" | "nominal" | "jam" | "nama">("default");
  const [processingKey, setProcessingKey] = useState<string | null>(null);
  const [detailGroup, setDetailGroup] = useState<GroupedMatch | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState<string | null>(null);
  const [detailImageUrl, setDetailImageUrl] = useState<string | null>(null);
  const [detailImageLoading, setDetailImageLoading] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user?.id) setUserId(session.user.id);
    });
  }, []);

  // Esc closes detail popup or image preview
  useEffect(() => {
    if (!detailGroup && !previewUrl) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (previewUrl) setPreviewUrl(null);
        else setDetailGroup(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [detailGroup, previewUrl]);

  // Auto-load 1 representative receipt image when Detail modal opens (for duplicates, pick the first one)
  const firstDetailReceiptId = detailGroup?.receipts[0]?.id ?? null;
  useEffect(() => {
    if (!firstDetailReceiptId) {
      setDetailImageUrl(null);
      setDetailImageLoading(false);
      return;
    }
    let cancelled = false;
    setDetailImageUrl(null);
    setDetailImageLoading(true);
    supabase
      .from("receipts")
      .select("image_url")
      .eq("id", firstDetailReceiptId)
      .single()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (!error && data?.image_url) {
          setDetailImageUrl(getImageProxyUrl(data.image_url));
        } else {
          setDetailImageUrl(null);
        }
        setDetailImageLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [firstDetailReceiptId]);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      // Fetch all pending receipts for selected WIB date (paginated)
      const allPending: PendingReceipt[] = [];
      const PAGE = 500;
      let offset = 0;
      while (true) {
        const { data, error } = await supabase
          .from("receipts")
          .select(
            "id, nama, nomor_hp, nominal, jam_transfer, keterangan, status, created_at, receipt_wa_messages(group_name)"
          )
          .eq("status", "Pending")
          .gte("created_at", `${date}T00:00:00+07:00`)
          .lt("created_at", `${date}T23:59:59.999+07:00`)
          .order("created_at", { ascending: false })
          .range(offset, offset + PAGE - 1);

        if (error) throw error;
        const rows = (data || []) as PendingReceipt[];
        allPending.push(...rows);
        if (rows.length < PAGE) break;
        offset += PAGE;
      }

      // Fetch all incoming transactions for selected date (paginated)
      const allTx: IncomingTx[] = [];
      offset = 0;
      while (true) {
        const { data, error } = await supabase
          .from("transactions")
          .select("id, nominal, transaction_date, transaction_time, kode_transaksi, status_match")
          .eq("transaction_date", date)
          .order("transaction_time", { ascending: true })
          .range(offset, offset + PAGE - 1);

        if (error) throw error;
        const rows = (data || []) as IncomingTx[];
        allTx.push(...rows);
        if (rows.length < PAGE) break;
        offset += PAGE;
      }

      setPendingReceipts(allPending);
      setTransactions(allTx);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Terjadi kesalahan.";
      toast({
        title: "Gagal memuat data pencocokan",
        description: msg,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [date, toast]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Index transactions by exact nominal value (all timestamps preserved even if many)
  const txByNominal = useMemo(() => {
    const map = new Map<number, IncomingTx[]>();
    for (const tx of transactions) {
      const nom = Math.round(Number(tx.nominal) || 0);
      if (nom <= 0) continue;
      const list = map.get(nom);
      if (list) list.push(tx);
      else map.set(nom, [tx]);
    }
    // Sort each nominal bucket chronologically
    for (const [, list] of map) {
      list.sort((a, b) => formatTimeShort(a.transaction_time).localeCompare(formatTimeShort(b.transaction_time)));
    }
    return map;
  }, [transactions]);

  // Group pending receipts by nama + nominal (preserving receipt list order)
  const groupedMatches = useMemo<GroupedMatch[]>(() => {
    const map = new Map<string, GroupedMatch>();
    for (const r of pendingReceipts) {
      const cleanName = (r.nama || "").trim() || "Tanpa Nama";
      const nom = Math.round(Number(r.nominal) || 0);
      const key = `${cleanName.toLowerCase()}|${nom}`;
      const existing = map.get(key);
      const jam = formatTimeShort(r.jam_transfer);

      if (existing) {
        existing.receipts.push(r);
        if (existing.groupName === "-") {
          const gName = getGroupName(r);
          if (gName !== "-") existing.groupName = gName;
        }
        if (jam && !existing.jamResiList.includes(jam)) {
          existing.jamResiList.push(jam);
        }
      } else {
        const matchingTx = nom > 0 ? txByNominal.get(nom) || [] : [];
        const uniqueTimes: string[] = [];
        for (const t of matchingTx) {
          const tt = formatTimeShort(t.transaction_time);
          if (tt && !uniqueTimes.includes(tt)) uniqueTimes.push(tt);
        }
        map.set(key, {
          key,
          nama: cleanName,
          nomorHp: r.nomor_hp || "",
          groupName: getGroupName(r),
          nominal: nom,
          receipts: [r],
          jamResiList: jam ? [jam] : [],
          primaryJamResi: jam || "-",
          matchingTx,
          txTimes: uniqueTimes,
        });
      }
    }
    return Array.from(map.values());
  }, [pendingReceipts, txByNominal]);

  const txStats = useMemo(() => {
    let matched = 0;
    let unmatched = 0;
    for (const tx of transactions) {
      if (tx.status_match === "matched") matched += 1;
      else unmatched += 1;
    }
    return { total: transactions.length, matched, unmatched };
  }, [transactions]);

  const groupCounts = useMemo(() => {
    let matched = 0;
    let unmatched = 0;
    for (const g of groupedMatches) {
      if (g.matchingTx.length > 0) matched += 1;
      else unmatched += 1;
    }
    return { all: groupedMatches.length, matched, unmatched };
  }, [groupedMatches]);

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, "");
    let list = groupedMatches.filter((g) => {
      if (matchFilter === "matched" && g.matchingTx.length === 0) return false;
      if (matchFilter === "unmatched" && g.matchingTx.length > 0) return false;
      if (!q) return true;
      return (
        g.nama.toLowerCase().includes(q) ||
        g.groupName.toLowerCase().includes(q) ||
        g.nomorHp.toLowerCase().includes(q) ||
        g.jamResiList.some((j) => j.includes(q)) ||
        g.txTimes.some((t) => t.includes(q)) ||
        (qDigits.length > 0 && String(g.nominal).includes(qDigits))
      );
    });

    if (sortBy === "nominal") {
      list = [...list].sort((a, b) => b.nominal - a.nominal);
    } else if (sortBy === "jam") {
      list = [...list].sort((a, b) => a.primaryJamResi.localeCompare(b.primaryJamResi));
    } else if (sortBy === "nama") {
      list = [...list].sort((a, b) => a.nama.localeCompare(b.nama, "id"));
    }
    return list;
  }, [groupedMatches, matchFilter, search, sortBy]);

  // Keep open detail modal synced after approve/reject removes items
  useEffect(() => {
    if (!detailGroup) return;
    const updated = groupedMatches.find((g) => g.key === detailGroup.key) || null;
    setDetailGroup(updated);
  }, [groupedMatches, detailGroup]);

  const sendWaNotifications = useCallback((status: "Approved" | "Rejected", ids: string[]) => {
    const CHUNK_SIZE = 20;
    for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
      const chunk = ids.slice(i, i + CHUNK_SIZE);
      const delayMs = (i / CHUNK_SIZE) * 2000;
      window.setTimeout(() => {
        supabase.functions
          .invoke("send-wa-notification", {
            body: { status, receipt_ids: chunk },
          })
          .then(({ error }) => {
            if (error) console.error("WA notification failed", error);
          });
      }, delayMs);
    }
  }, []);

  const updateReceiptsStatus = async (
    ids: string[],
    status: "Approved" | "Rejected",
    busyKey: string,
    label: string
  ) => {
    if (ids.length === 0) return;
    setProcessingKey(busyKey);
    try {
      const payload = {
        status,
        approved_by: userId,
        approved_at: new Date().toISOString(),
      };
      const { error } = await supabase.from("receipts").update(payload).in("id", ids);
      if (error) throw error;

      const idSet = new Set(ids);
      setPendingReceipts((prev) => prev.filter((r) => !idSet.has(r.id)));
      sendWaNotifications(status, ids);
      toast({
        title: `${ids.length > 1 ? `${ids.length} resi` : "Resi"} ${status}`,
        description: label,
      });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Terjadi kesalahan.";
      toast({
        title: `Gagal ${status === "Approved" ? "approve" : "reject"}`,
        description: msg,
        variant: "destructive",
      });
    } finally {
      setProcessingKey(null);
    }
  };

  const handleOpenImage = async (receiptId: string) => {
    setPreviewLoading(receiptId);
    try {
      const { data, error } = await supabase
        .from("receipts")
        .select("image_url")
        .eq("id", receiptId)
        .single();
      if (error || !data?.image_url) {
        toast({ title: "Gambar tidak tersedia", variant: "destructive" });
        return;
      }
      setPreviewUrl(getImageProxyUrl(data.image_url));
    } catch {
      toast({ title: "Gagal membuka gambar", variant: "destructive" });
    } finally {
      setPreviewLoading(null);
    }
  };

  const handleExport = async (format: "pdf" | "jpeg", scope: CocokkanExportScope) => {
    const source =
      scope === "matched"
        ? groupedMatches.filter((g) => g.matchingTx.length > 0)
        : scope === "unmatched"
          ? groupedMatches.filter((g) => g.matchingTx.length === 0)
          : groupedMatches;

    const label =
      scope === "matched"
        ? "Ada Cocok"
        : scope === "unmatched"
          ? "Kosong"
          : "Semua";

    const fmtLabel = format === "pdf" ? "PDF" : "JPEG";

    if (source.length === 0) {
      toast({
        title: `Tidak ada data ${label}`,
        description: `Belum ada kelompok resi untuk kategori ${label} pada ${formatDateId(date)}.`,
        variant: "destructive",
      });
      return;
    }

    const totalPendingInScope = source.reduce((acc, g) => acc + g.receipts.length, 0);
    const payload = {
      rows: source.map((g) => ({
        nama: g.nama,
        groupName: g.groupName,
        count: g.receipts.length,
        nominal: g.nominal,
        jamResi: g.jamResiList.length > 0 ? g.jamResiList.join(", ") : "-",
        jamTransaksi: g.txTimes.length > 0 ? g.txTimes.join(", ") : "-",
      })),
      date,
      totalPending: totalPendingInScope,
      totalGroups: source.length,
      txTotal: txStats.total,
      txMatched: txStats.matched,
      txUnmatched: txStats.unmatched,
      scope,
    };

    try {
      const filename =
        format === "pdf"
          ? exportCocokkanToPdf(payload)
          : await exportCocokkanToJpeg(payload);
      toast({
        title: `${fmtLabel} ${label} berhasil diunduh`,
        description: `${source.length} kelompok (${totalPendingInScope} resi) | ${filename}`,
      });
    } catch (e: unknown) {
      const msg =
        e instanceof Error
          ? e.message
          : `Terjadi kesalahan saat membuat ${fmtLabel}.`;
      toast({
        title: `Gagal export ${fmtLabel}`,
        description: msg,
        variant: "destructive",
      });
    }
  };

  const renderExportMenuContent = () => (
    <DropdownMenuContent align="end" className="w-60">
      <DropdownMenuLabel className="text-[11px] font-semibold text-muted-foreground">
        Export PDF
      </DropdownMenuLabel>
      <DropdownMenuItem
        onClick={() => handleExport("pdf", "all")}
        disabled={groupCounts.all === 0}
        className="cursor-pointer justify-between gap-2 text-xs font-medium"
      >
        <span className="flex items-center gap-2">
          <FileText className="w-3.5 h-3.5 text-primary" />
          PDF Semua
        </span>
        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
          {groupCounts.all}
        </span>
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={() => handleExport("pdf", "matched")}
        disabled={groupCounts.matched === 0}
        className="cursor-pointer justify-between gap-2 text-xs font-medium"
      >
        <span className="flex items-center gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          PDF Ada Cocok
        </span>
        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
          {groupCounts.matched}
        </span>
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={() => handleExport("pdf", "unmatched")}
        disabled={groupCounts.unmatched === 0}
        className="cursor-pointer justify-between gap-2 text-xs font-medium"
      >
        <span className="flex items-center gap-2">
          <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
          PDF Kosong
        </span>
        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
          {groupCounts.unmatched}
        </span>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuLabel className="text-[11px] font-semibold text-muted-foreground">
        Export JPEG
      </DropdownMenuLabel>
      <DropdownMenuItem
        onClick={() => handleExport("jpeg", "all")}
        disabled={groupCounts.all === 0}
        className="cursor-pointer justify-between gap-2 text-xs font-medium"
      >
        <span className="flex items-center gap-2">
          <ImageIcon className="w-3.5 h-3.5 text-primary" />
          JPEG Semua
        </span>
        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
          {groupCounts.all}
        </span>
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={() => handleExport("jpeg", "matched")}
        disabled={groupCounts.matched === 0}
        className="cursor-pointer justify-between gap-2 text-xs font-medium"
      >
        <span className="flex items-center gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          JPEG Ada Cocok
        </span>
        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
          {groupCounts.matched}
        </span>
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={() => handleExport("jpeg", "unmatched")}
        disabled={groupCounts.unmatched === 0}
        className="cursor-pointer justify-between gap-2 text-xs font-medium"
      >
        <span className="flex items-center gap-2">
          <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
          JPEG Kosong
        </span>
        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
          {groupCounts.unmatched}
        </span>
      </DropdownMenuItem>
    </DropdownMenuContent>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <AdminSidebar />

      <div className="flex-1 flex flex-col lg:ml-56 min-w-0">
        {/* Mobile header */}
        <header className="lg:hidden sticky top-0 z-20 flex items-center justify-between gap-2 px-3.5 h-14 bg-card/95 backdrop-blur-md border-b border-border">
          <div className="flex items-center gap-2.5 min-w-0">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => navigate("/admin/dashboard")}
              className="w-9 h-9 rounded-xl shrink-0"
              aria-label="Kembali ke Dashboard"
            >
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <div className="min-w-0">
              <h1 className="font-bold text-[15px] text-foreground truncate leading-tight">
                Cocokkan Pending
              </h1>
              <p className="text-[11px] text-muted-foreground truncate leading-tight mt-0.5">
                {formatDateId(date)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <ThemeCustomizer />
            <FullscreenToggle />
            <ThemeToggle />
          </div>
        </header>

        {/* Desktop header */}
        <header className="hidden lg:flex items-center justify-between gap-4 px-6 py-4 bg-card border-b border-border sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => navigate("/admin/dashboard")}
              className="w-9 h-9 rounded-xl border-border hover:bg-secondary shrink-0"
              title="Kembali ke Dashboard"
            >
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-foreground tracking-tight leading-tight">
                Cocokkan Pending
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Bandingkan seluruh resi Pending dengan jam transaksi masuk sesuai nominal yang sama.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <DatePicker
              value={date}
              onChange={setDate}
              align="end"
              className="h-9 w-[156px] text-xs"
            />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={groupedMatches.length === 0}
                  className="group h-9 rounded-xl border-primary/35 text-primary hover:bg-primary/10 hover:text-primary gap-1.5 text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export
                  <ChevronDown className="w-3.5 h-3.5 transition-transform duration-200 group-data-[state=open]:rotate-180" />
                </Button>
              </DropdownMenuTrigger>
              {renderExportMenuContent()}
            </DropdownMenu>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={fetchAll}
              disabled={loading}
              className="h-9 rounded-xl border-border gap-1.5 text-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <ThemeCustomizer />
            <FullscreenToggle />
          </div>
        </header>

        <main className="p-3.5 pb-28 lg:p-6 lg:pb-8 space-y-4 max-w-[1440px] w-full mx-auto">
          {/* Mobile date + quick actions */}
          <div className="flex lg:hidden items-center gap-2">
            <DatePicker
              value={date}
              onChange={setDate}
              align="start"
              className="h-10 flex-1 bg-card text-xs"
            />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={groupedMatches.length === 0}
                  className="w-10 h-10 rounded-xl bg-card border-primary/35 text-primary shrink-0"
                  aria-label="Export PDF atau JPEG"
                  title="Export PDF atau JPEG"
                >
                  <Download className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              {renderExportMenuContent()}
            </DropdownMenu>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={fetchAll}
              disabled={loading}
              className="w-10 h-10 rounded-xl bg-card border-border shrink-0"
              aria-label="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>

          {/* Clean summary header strip */}
          <Card className="card-elevated">
            <CardContent className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-primary/12 text-primary flex items-center justify-center shrink-0">
                  <ArrowLeftRight className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-foreground leading-tight">
                    Ringkasan Pencocokan
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5 truncate">
                    {formatDateId(date)} · Dikelompokkan per nama dan nominal
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-secondary border border-border text-xs font-medium text-foreground tabular-nums">
                  {groupedMatches.length} kelompok
                </span>
                <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-xs font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  {txStats.matched} Matched
                </span>
                <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                  {txStats.unmatched} Unmatched
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Compact KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
            {[
              { label: "Resi Pending", val: pendingReceipts.length, color: "text-amber-700 dark:text-amber-300" },
              { label: "Ada Jam Cocok", val: groupCounts.matched, color: "text-emerald-700 dark:text-emerald-300" },
              { label: "Tidak Ada Cocok", val: groupCounts.unmatched, color: "text-rose-600 dark:text-rose-400" },
              { label: "Transaksi Masuk", val: txStats.total, color: "text-primary" },
            ].map((item, idx) => (
              <motion.div
                key={item.label}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, delay: idx * 0.04, ease: MOTION_EASE }}
                className="bg-card border border-border rounded-xl px-4 py-3 shadow-sm"
              >
                <div className="text-[11px] font-medium text-muted-foreground">{item.label}</div>
                <div className={`font-mono text-xl font-bold tabular-nums mt-0.5 ${item.color}`}>
                  <AnimatedNumber value={item.val} />
                </div>
              </motion.div>
            ))}
          </div>

          {/* Search + Match filter + Sort */}
          <Card className="card-elevated">
            <CardContent className="p-3.5 space-y-3">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
                <div className="relative flex-1 md:max-w-sm">
                  <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari nama, group, nominal, HP, atau jam..."
                    className="pl-9 pr-8 h-10 rounded-xl bg-secondary/60 border-border text-sm"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      aria-label="Hapus pencarian"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <SmoothSegmentedTabs
                    layoutId="cocokkan-match-filter"
                    value={matchFilter}
                    onChange={(v) => setMatchFilter(v as "all" | "matched" | "unmatched")}
                    size="sm"
                    options={[
                      { value: "all", label: "Semua", count: groupCounts.all },
                      { value: "matched", label: "Ada Cocok", count: groupCounts.matched, accent: "success" },
                      { value: "unmatched", label: "Kosong", count: groupCounts.unmatched, accent: "destructive" },
                    ]}
                  />
                  <div className="flex items-center gap-1 rounded-xl border border-border bg-secondary/60 p-0.5 text-[11px]">
                    {(
                      [
                        { id: "default", label: "Urut Resi" },
                        { id: "jam", label: "Jam" },
                        { id: "nominal", label: "Nominal" },
                        { id: "nama", label: "Nama" },
                      ] as const
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSortBy(s.id)}
                        className={`px-2.5 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap ${
                          sortBy === s.id
                            ? "bg-card text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Loading / Empty */}
          {loading ? (
            <div className="bg-card border border-border rounded-2xl p-14 flex flex-col items-center justify-center gap-2.5 text-muted-foreground">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
              <span className="text-sm font-medium">Memuat data pencocokan...</span>
            </div>
          ) : filteredGroups.length === 0 ? (
            <div className="bg-card border border-border rounded-2xl p-12 text-center space-y-2">
              <AlertCircle className="w-8 h-8 text-muted-foreground mx-auto" />
              <p className="text-sm font-medium text-foreground">
                {pendingReceipts.length === 0
                  ? `Tidak ada resi Pending pada ${formatDateId(date)}.`
                  : "Tidak ada data yang cocok dengan filter atau pencarian."}
              </p>
              {(search || matchFilter !== "all") && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearch("");
                    setMatchFilter("all");
                  }}
                  className="rounded-xl mt-2"
                >
                  Reset Filter
                </Button>
              )}
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <Card className="hidden md:block card-elevated overflow-hidden">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-b border-border bg-secondary/45 hover:bg-secondary/45">
                        <TableHead className="text-xs font-bold text-foreground">Nama</TableHead>
                        <TableHead className="text-xs font-bold text-foreground">Group</TableHead>
                        <TableHead className="text-xs font-bold text-foreground">Nominal</TableHead>
                        <TableHead className="text-xs font-bold text-foreground">Jam Resi</TableHead>
                        <TableHead className="text-xs font-bold text-foreground">Jam Transaksi Masuk</TableHead>
                        <TableHead className="text-xs font-bold text-foreground w-[216px] text-right">Aksi</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredGroups.map((g) => {
                        const isBusy = processingKey === g.key;
                        const hasMatch = g.matchingTx.length > 0;
                        return (
                          <TableRow
                            key={g.key}
                            className="border-b border-border/70 hover:bg-secondary/45 transition-colors"
                          >
                            <TableCell className="align-middle">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-semibold text-sm text-foreground truncate max-w-[220px]">
                                  {g.nama}
                                </span>
                                {g.receipts.length > 1 && (
                                  <Badge className="h-5 px-1.5 text-[10px] font-semibold bg-primary/12 text-primary border border-primary/25 shrink-0">
                                    {g.receipts.length} resi
                                  </Badge>
                                )}
                              </div>
                              {g.nomorHp && (
                                <p className="text-[11px] font-mono text-muted-foreground mt-0.5">
                                  {g.nomorHp}
                                </p>
                              )}
                            </TableCell>
                            <TableCell className="align-middle whitespace-nowrap">
                              {g.groupName !== "-" ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md font-mono text-xs font-semibold bg-secondary/80 text-foreground border border-border max-w-[140px] truncate">
                                  {g.groupName}
                                </span>
                              ) : (
                                <span className="text-xs text-muted-foreground">-</span>
                              )}
                            </TableCell>
                            <TableCell className="align-middle font-mono text-sm font-bold text-foreground tabular-nums whitespace-nowrap">
                              {formatRupiah(g.nominal)}
                            </TableCell>
                            <TableCell className="align-middle whitespace-nowrap">
                              <div className="flex flex-wrap gap-1 max-w-[160px]">
                                {g.jamResiList.length > 0 ? (
                                  g.jamResiList.map((jam) => (
                                    <span
                                      key={jam}
                                      className="inline-flex items-center px-2 py-0.5 rounded-md font-mono text-xs font-medium bg-secondary text-foreground border border-border"
                                    >
                                      {jam}
                                    </span>
                                  ))
                                ) : (
                                  <span className="text-xs text-muted-foreground">-</span>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="align-middle">
                              {hasMatch ? (
                                <div className="flex flex-wrap items-center gap-1.5 max-w-[380px]">
                                  {g.matchingTx.map((tx) => {
                                    const tt = formatTimeShort(tx.transaction_time) || "-";
                                    const matched = tx.status_match === "matched";
                                    return (
                                      <span
                                        key={tx.id}
                                        title={`Status: ${tx.status_match || "baru"}${tx.kode_transaksi ? ` | Kode: ${tx.kode_transaksi}` : ""}`}
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-xs font-semibold border whitespace-nowrap ${
                                          matched
                                            ? "bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                                            : "bg-primary/10 border-primary/25 text-primary"
                                        }`}
                                      >
                                        <span
                                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                            matched ? "bg-emerald-500" : "bg-primary"
                                          }`}
                                        />
                                        {tt}
                                      </span>
                                    );
                                  })}
                                </div>
                              ) : (
                                <span className="text-xs font-mono text-muted-foreground">-</span>
                              )}
                            </TableCell>
                            <TableCell className="align-middle text-right whitespace-nowrap w-[216px]">
                              <div className="inline-flex items-center justify-end gap-2">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setDetailGroup(g)}
                                  className="h-8 w-[78px] px-2 rounded-lg border-border text-xs gap-1 justify-center"
                                >
                                  <Eye className="w-3.5 h-3.5 shrink-0" />
                                  Detail
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() =>
                                    updateReceiptsStatus(
                                      g.receipts.map((r) => r.id),
                                      "Approved",
                                      g.key,
                                      `${g.nama} (${formatRupiah(g.nominal)})`
                                    )
                                  }
                                  className="h-8 w-[112px] px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1 font-semibold justify-center tabular-nums"
                                >
                                  {isBusy ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                                  ) : (
                                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  )}
                                  Approve{g.receipts.length > 1 ? ` (${g.receipts.length})` : ""}
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </Card>

              {/* Mobile Cards */}
              <div className="md:hidden space-y-2.5">
                {filteredGroups.map((g) => {
                  const isBusy = processingKey === g.key;
                  const hasMatch = g.matchingTx.length > 0;
                  return (
                    <motion.div
                      key={g.key}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, ease: MOTION_EASE }}
                      className="bg-card border border-border rounded-2xl p-3.5 shadow-sm space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-sm text-foreground truncate">
                              {g.nama}
                            </span>
                            {g.receipts.length > 1 && (
                              <Badge className="h-5 px-1.5 text-[10px] font-semibold bg-primary/12 text-primary border border-primary/25 shrink-0">
                                {g.receipts.length} resi
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-2 flex-wrap mt-0.5">
                            {g.groupName !== "-" && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold bg-secondary text-foreground border border-border">
                                {g.groupName}
                              </span>
                            )}
                            {g.nomorHp && (
                              <span className="text-[11px] font-mono text-muted-foreground">
                                {g.nomorHp}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono text-sm font-bold text-foreground tabular-nums">
                            {formatRupiah(g.nominal)}
                          </p>
                          <p className="text-[11px] font-mono text-muted-foreground flex items-center justify-end gap-1 mt-0.5">
                            <Clock className="w-3 h-3" />
                            {g.jamResiList.length > 0 ? g.jamResiList.join(", ") : "-"}
                          </p>
                        </div>
                      </div>

                      <div className="rounded-xl bg-secondary/65 border border-border/80 px-3 py-2 space-y-1.5">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Jam Transaksi Masuk
                        </span>
                        {hasMatch ? (
                          <div className="flex flex-wrap gap-1.5">
                            {g.matchingTx.map((tx) => {
                              const tt = formatTimeShort(tx.transaction_time) || "-";
                              const matched = tx.status_match === "matched";
                              return (
                                <span
                                  key={tx.id}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-xs font-semibold border ${
                                    matched
                                      ? "bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                                      : "bg-primary/10 border-primary/25 text-primary"
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      matched ? "bg-emerald-500" : "bg-primary"
                                    }`}
                                  />
                                  {tt}
                                </span>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground font-mono">
                            Tidak ditemukan nominal sama
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-0.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setDetailGroup(g)}
                          className="flex-1 h-9 rounded-xl border-border text-xs gap-1.5"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Detail
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={isBusy}
                          onClick={() =>
                            updateReceiptsStatus(
                              g.receipts.map((r) => r.id),
                              "Approved",
                              g.key,
                              `${g.nama} (${formatRupiah(g.nominal)})`
                            )
                          }
                          className="flex-1 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5 font-semibold"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          Approve{g.receipts.length > 1 ? ` (${g.receipts.length})` : ""}
                        </Button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </>
          )}
        </main>
      </div>

      {/* Animated Detail Popup (rendered via portal to body so it always centers in viewport) */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {detailGroup && (
              <motion.div
                key="detail-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                onClick={() => setDetailGroup(null)}
                className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-2.5 sm:p-4 bg-black/60 backdrop-blur-[3px]"
              >
                <motion.div
                  key="detail-modal"
                  initial={{ opacity: 0, scale: 0.94, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 16 }}
                  transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-2xl border border-border bg-card text-card-foreground shadow-2xl overflow-hidden"
                >
                  <div className="flex items-start justify-between gap-3 px-4 py-3.5 border-b border-border bg-accent/55 shrink-0">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-base font-bold text-foreground truncate">
                          {detailGroup.nama}
                        </h2>
                        <Badge className="text-[10px] font-semibold bg-primary/12 text-primary border border-primary/25">
                          {detailGroup.receipts.length} resi Pending
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 font-mono">
                        {formatRupiah(detailGroup.nominal)}
                        {detailGroup.nomorHp ? ` · ${detailGroup.nomorHp}` : ""}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setDetailGroup(null)}
                      className="w-8 h-8 rounded-xl text-muted-foreground hover:text-foreground shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>

                  <div className="p-4 space-y-4 overflow-y-auto flex-1">
                    {/* Single representative receipt image */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-bold text-foreground uppercase tracking-wide">
                          Gambar Resi
                        </h3>
                        {detailGroup.receipts.length > 1 && (
                          <span className="text-[11px] text-muted-foreground">
                            Menampilkan 1 dari {detailGroup.receipts.length} resi
                          </span>
                        )}
                      </div>
                      {detailImageLoading ? (
                        <div className="h-44 rounded-xl border border-border bg-secondary/50 flex flex-col items-center justify-center gap-2 text-muted-foreground">
                          <Loader2 className="w-5 h-5 animate-spin text-primary" />
                          <span className="text-xs">Memuat gambar resi...</span>
                        </div>
                      ) : detailImageUrl ? (
                        <button
                          type="button"
                          onClick={() => setPreviewUrl(detailImageUrl)}
                          className="group relative w-full rounded-xl border border-border bg-secondary/45 overflow-hidden flex items-center justify-center max-h-64 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          title="Klik untuk memperbesar gambar"
                        >
                          <img
                            src={detailImageUrl}
                            alt={`Bukti resi ${detailGroup.nama}`}
                            className="max-h-64 w-auto object-contain"
                          />
                          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/70 text-white text-[11px] font-medium opacity-90 group-hover:opacity-100 transition-opacity">
                            <Eye className="w-3 h-3" />
                            Perbesar
                          </span>
                        </button>
                      ) : (
                        <div className="h-24 rounded-xl border border-border bg-secondary/45 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                          <ImageIcon className="w-4 h-4" />
                          <span>Gambar resi tidak tersedia</span>
                        </div>
                      )}
                    </div>

                    {/* Matching Incoming Transactions */}
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold text-foreground uppercase tracking-wide">
                        Transaksi Masuk Nominal Sama ({detailGroup.matchingTx.length})
                      </h3>
                      {detailGroup.matchingTx.length === 0 ? (
                        <div className="rounded-xl border border-border bg-secondary/50 px-3.5 py-3 text-xs text-muted-foreground">
                          Belum ada transaksi masuk dengan nominal {formatRupiah(detailGroup.nominal)} pada {formatDateId(date)}.
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                      {detailGroup.matchingTx.map((tx) => {
                        const matched = tx.status_match === "matched";
                        return (
                          <div
                            key={tx.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-border bg-secondary/60 px-3 py-2 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`font-mono font-bold px-2 py-0.5 rounded-md border ${
                                  matched
                                    ? "bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                                    : "bg-primary/10 border-primary/25 text-primary"
                                }`}
                              >
                                {formatTimeShort(tx.transaction_time) || "-"}
                              </span>
                              <span className="font-mono text-muted-foreground truncate">
                                {tx.kode_transaksi || "Tanpa kode"}
                              </span>
                            </div>
                            <Badge
                              className={`text-[10px] font-semibold shrink-0 border ${
                                matched
                                  ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                                  : "bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30"
                              }`}
                            >
                              {tx.status_match || "baru"}
                            </Badge>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Receipts inside group */}
                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-foreground uppercase tracking-wide">
                    Daftar Resi Pending ({detailGroup.receipts.length})
                  </h3>
                  <div className="space-y-2">
                    {detailGroup.receipts.map((r) => {
                      const busy = processingKey === r.id || processingKey === detailGroup.key;
                      return (
                        <div
                          key={r.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-border bg-card p-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-xs font-bold text-foreground">
                                Jam {formatTimeShort(r.jam_transfer) || "-"}
                              </span>
                              <Badge variant="outline" className="text-[10px] font-medium border-border">
                                {getGroupName(r)}
                              </Badge>
                            </div>
                            <p className="text-[11px] text-muted-foreground tabular-nums">
                              Masuk: {new Date(r.created_at).toLocaleString("id-ID", {
                                day: "2-digit",
                                month: "short",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={previewLoading === r.id}
                              onClick={() => handleOpenImage(r.id)}
                              className="h-8 px-2 rounded-lg border-border text-xs gap-1"
                              title="Lihat gambar resi"
                            >
                              {previewLoading === r.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <ImageIcon className="w-3.5 h-3.5" />
                              )}
                              Resi
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              disabled={busy}
                              onClick={() =>
                                updateReceiptsStatus(
                                  [r.id],
                                  "Approved",
                                  r.id,
                                  `${detailGroup.nama} (${formatTimeShort(r.jam_transfer) || "-"})`
                                )
                              }
                              className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1 font-semibold"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Approve
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() =>
                                updateReceiptsStatus(
                                  [r.id],
                                  "Rejected",
                                  r.id,
                                  `${detailGroup.nama} (${formatTimeShort(r.jam_transfer) || "-"})`
                                )
                              }
                              className="h-8 px-2 rounded-lg border-rose-500/35 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs"
                              title="Reject resi ini"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="px-4 py-3 border-t border-border bg-secondary/35 flex items-center justify-between gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDetailGroup(null)}
                  className="h-9 rounded-xl border-border text-xs"
                >
                  Tutup
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={processingKey === detailGroup.key}
                  onClick={() =>
                    updateReceiptsStatus(
                      detailGroup.receipts.map((r) => r.id),
                      "Approved",
                      detailGroup.key,
                      `${detailGroup.nama} (${formatRupiah(detailGroup.nominal)})`
                    )
                  }
                  className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold gap-1.5"
                >
                  {processingKey === detailGroup.key ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  Approve Semua ({detailGroup.receipts.length})
                </Button>
              </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Receipt Image Preview Modal (rendered via portal to body) */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {previewUrl && (
              <motion.div
                key="img-preview-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                onClick={() => setPreviewUrl(null)}
                className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
              >
                <motion.div
                  key="img-preview-box"
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.92 }}
                  onClick={(e) => e.stopPropagation()}
                  className="relative max-w-2xl w-full max-h-[90vh] flex flex-col items-center"
                >
                  <Button
                    type="button"
                    size="icon"
                    variant="secondary"
                    onClick={() => setPreviewUrl(null)}
                    className="absolute -top-3 -right-3 z-10 w-9 h-9 rounded-full shadow-lg"
                    aria-label="Tutup preview"
                  >
                    <X className="w-4 h-4" />
                  </Button>
                  <img
                    src={previewUrl}
                    alt="Bukti resi"
                    className="max-h-[85vh] w-auto rounded-xl border border-white/15 shadow-2xl object-contain bg-black"
                  />
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
