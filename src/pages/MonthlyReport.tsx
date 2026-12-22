import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { deleteReceiptFiles } from "@/lib/deleteStorage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Loader2, Trash2, CalendarDays, Menu, CheckCircle } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import FullscreenToggle from "@/components/FullscreenToggle";
import AdminSidebar from "@/components/AdminSidebar";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

interface Row {
  date: string;
  approved: number;
  rejected: number;
  pending: number;
  nominal: number;
}

const MonthlyReport = () => {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deletingDate, setDeletingDate] = useState<string | null>(null);

  const range = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    // Pakai WIB +07:00 agar konsisten dengan dashboard dan deleteDate
    const start = `${String(y).padStart(4,"0")}-${String(m).padStart(2,"0")}-01T00:00:00+07:00`;
    // Hari pertama bulan berikutnya
    const nextMonth = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2,"0")}`;
    const end = `${nextMonth}-01T00:00:00+07:00`;
    return { start, end };
  }, [month]);

  const fetchData = async () => {
    setLoading(true);
    // Paginate to bypass 1000-row default
    const PAGE = 1000;
    let from = 0;
    const all: any[] = [];
    while (true) {
      const { data, error } = await supabase
        .from("receipts")
        .select("created_at,status,nominal")
        .gte("created_at", range.start)
        .lt("created_at", range.end)
        .order("created_at", { ascending: true })
        .range(from, from + PAGE - 1);
      if (error) {
        toast({ title: "Gagal memuat", description: error.message, variant: "destructive" });
        setLoading(false);
        return;
      }
      const chunk = data || [];
      all.push(...chunk);
      if (chunk.length < PAGE) break;
      from += PAGE;
    }
    const map = new Map<string, Row>();
    for (const r of all as any[]) {
      // Konversi ke WIB (+07:00) untuk grouping tanggal yang konsisten dengan dashboard
      const wibDate = new Date(new Date(r.created_at).getTime() + 7 * 60 * 60 * 1000)
        .toISOString().slice(0, 10);
      const row = map.get(wibDate) || { date: wibDate, approved: 0, rejected: 0, pending: 0, nominal: 0 };
      if (r.status === "Approved") { row.approved++; row.nominal += Number(r.nominal || 0); }
      else if (r.status === "Rejected") row.rejected++;
      else row.pending++;
      map.set(wibDate, row);
    }
    const arr = Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
    setRows(arr);
    setLoading(false);
  };

  useEffect(() => { fetchData(); /* eslint-disable-next-line */ }, [month]);

  const totals = rows.reduce(
    (acc, r) => ({
      approved: acc.approved + r.approved,
      rejected: acc.rejected + r.rejected,
      pending: acc.pending + r.pending,
      nominal: acc.nominal + r.nominal,
    }),
    { approved: 0, rejected: 0, pending: 0, nominal: 0 },
  );

  const formatRp = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n);
  const formatDate = (d: string) => new Date(d).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });

  const deleteAllMonth = async () => {
    setDeleting(true);
    try {
      const PAGE = 1000;
      let from = 0;
      const list: any[] = [];
      while (true) {
        const { data, error: listErr } = await supabase
          .from("receipts")
          .select("id,image_url")
          .gte("created_at", range.start)
          .lt("created_at", range.end)
          .order("created_at", { ascending: true })
          .range(from, from + PAGE - 1);
        if (listErr) throw listErr;
        const chunk = data || [];
        list.push(...chunk);
        if (chunk.length < PAGE) break;
        from += PAGE;
      }
      const ids = (list || []).map((r: any) => r.id);
      if (ids.length === 0) {
        toast({ title: "Tidak ada data" });
        setDeleting(false);
        return;
      }
      const imageUrls = (list || []).map((r: any) => r.image_url).filter(Boolean) as string[];

      // Hapus gambar dari R2 (atau Supabase Storage untuk file lama)
      const CHUNK = 20;
      for (let i = 0; i < imageUrls.length; i += CHUNK) {
        await deleteReceiptFiles(imageUrls.slice(i, i + CHUNK));
      }

      // Chunked DB deletes (URL/payload size limit)
      const DB_CHUNK = 200;
      for (let i = 0; i < ids.length; i += DB_CHUNK) {
        const chunk = ids.slice(i, i + DB_CHUNK);
        const { error: waErr } = await supabase.from("receipt_wa_messages").delete().in("receipt_id", chunk);
        if (waErr) console.warn("WA delete chunk error:", waErr.message);
        const { error: rErr } = await supabase.from("receipts").delete().in("id", chunk);
        if (rErr) throw rErr;
      }

      toast({ title: `${ids.length} resi bulan ${month} dihapus 🗑️` });
      fetchData();
    } catch (e: any) {
      toast({ title: "Gagal hapus", description: e.message, variant: "destructive" });
    }
    setDeleting(false);
  };

  const deleteDate = async (date: string) => {
    setDeletingDate(date);
    try {
      // Filter tanggal pakai timezone WIB (+07:00), konsisten dengan fetch dan dashboard
      const startDate = `${date}T00:00:00+07:00`;
      const endDate   = `${date}T23:59:59.999+07:00`;

      const PAGE = 1000;
      let from = 0;
      const list: any[] = [];
      while (true) {
        const { data, error: listErr } = await supabase
          .from("receipts")
          .select("id,image_url")
          .gte("created_at", startDate)
          .lt("created_at", endDate)
          .order("created_at", { ascending: true })
          .range(from, from + PAGE - 1);
        if (listErr) throw listErr;
        const chunk = data || [];
        list.push(...chunk);
        if (chunk.length < PAGE) break;
        from += PAGE;
      }

      const ids = list.map((r: any) => r.id);
      if (ids.length === 0) {
        toast({ title: "Tidak ada data untuk tanggal ini" });
        setDeletingDate(null);
        return;
      }

      const imageUrlsDate = list.map((r: any) => r.image_url).filter(Boolean) as string[];
      const CHUNK = 20;
      for (let i = 0; i < imageUrlsDate.length; i += CHUNK) {
        await deleteReceiptFiles(imageUrlsDate.slice(i, i + CHUNK));
      }

      // Hapus relasi WA messages + resi dari DB
      const DB_CHUNK = 200;
      for (let i = 0; i < ids.length; i += DB_CHUNK) {
        const chunk = ids.slice(i, i + DB_CHUNK);
        await supabase.from("receipt_wa_messages").delete().in("receipt_id", chunk);
        const { error: rErr } = await supabase.from("receipts").delete().in("id", chunk);
        if (rErr) throw rErr;
      }

      toast({ title: `${ids.length} resi tanggal ${formatDate(date)} dihapus 🗑️` });
      fetchData();
    } catch (e: any) {
      toast({ title: "Gagal hapus", description: e.message, variant: "destructive" });
    }
    setDeletingDate(null);
  };

  return (
    <div className="min-h-screen bg-background flex overflow-x-hidden">
      <AdminSidebar />

      {/* Main Content */}
      <div className="flex-1 min-w-0 lg:ml-56">
        <header className="bg-card/85 backdrop-blur-lg border-b border-border/80 sticky top-0 z-20">
          <div className="px-4 py-3 md:px-6 md:py-4 flex items-center gap-3 h-14 md:h-auto">
            <div className="lg:hidden shrink-0 w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-sm">
              <CheckCircle className="w-5 h-5" />
            </div>

            <div className="flex-1 min-w-0">
              <h1 className="text-[15px] md:text-xl font-bold text-foreground tracking-tight truncate">Laporan Bulanan</h1>
              <p className="text-[11px] md:text-xs text-muted-foreground truncate">Ringkasan &amp; statistik bulanan</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <FullscreenToggle />
              <div className="lg:hidden">
                <ThemeToggle />
              </div>
            </div>
          </div>
        </header>

        <main className="px-3.5 py-4 md:px-6 md:py-6 max-w-5xl mx-auto space-y-4 md:space-y-5">
          <Card className="card-elevated">
            <CardContent className="p-4 md:p-5 flex flex-col sm:flex-row sm:flex-wrap sm:items-end gap-3">
              <div className="space-y-1.5 flex-1 sm:min-w-[200px]">
                <label className="text-xs text-muted-foreground font-medium">Pilih Bulan</label>
                <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="bg-secondary/60 border-border text-foreground focus-visible:ring-primary h-11 rounded-xl tabular-nums dark:[&::-webkit-calendar-picker-indicator]:invert [&::-webkit-calendar-picker-indicator]:opacity-70 [&::-webkit-calendar-picker-indicator]:cursor-pointer" />
              </div>
              <div className="sm:ml-auto">
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="destructive" className="w-full sm:w-auto h-11 rounded-xl text-xs md:text-sm" disabled={deleting || rows.length === 0}>
                      {deleting ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Trash2 className="h-4 w-4 mr-1.5" />}
                      Hapus Semua Bulan Ini
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent className="bg-card border-border/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:shadow-none rounded-2xl">
                    <AlertDialogHeader>
                      <AlertDialogTitle className="text-foreground">Hapus semua resi bulan {month}?</AlertDialogTitle>
                      <AlertDialogDescription className="text-muted-foreground">
                        Semua resi (Approved, Rejected, Pending) beserta gambarnya akan dihapus permanen.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel className="rounded-xl border-border text-foreground hover:bg-secondary">Batal</AlertDialogCancel>
                      <AlertDialogAction onClick={deleteAllMonth} className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90">Hapus Semua</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 md:gap-4">
            <Card className="card-elevated">
              <CardContent className="p-4 text-center">
                <p className="font-mono text-2xl md:text-3xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">{totals.pending}</p>
                <p className="text-xs text-muted-foreground mt-1">Pending</p>
              </CardContent>
            </Card>
            <Card className="card-elevated">
              <CardContent className="p-4 text-center">
                <p className="font-mono text-2xl md:text-3xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">{totals.approved}</p>
                <p className="text-xs text-muted-foreground mt-1">Approved</p>
              </CardContent>
            </Card>
            <Card className="card-elevated">
              <CardContent className="p-4 text-center">
                <p className="font-mono text-2xl md:text-3xl font-bold text-rose-600 dark:text-rose-400 tabular-nums">{totals.rejected}</p>
                <p className="text-xs text-muted-foreground mt-1">Rejected</p>
              </CardContent>
            </Card>
            <Card className="card-elevated">
              <CardContent className="p-4 text-center">
                <p className="font-mono text-lg md:text-xl font-bold text-primary tabular-nums truncate">{formatRp(totals.nominal)}</p>
                <p className="text-xs text-muted-foreground mt-1">Total Approved</p>
              </CardContent>
            </Card>
          </div>

          <Card className="card-elevated overflow-hidden">
            <CardHeader className="p-4 pb-3 border-b border-border">
              <CardTitle className="text-sm md:text-base text-foreground">Rincian per Tanggal</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {loading ? (
                <div className="p-8 text-center text-muted-foreground text-sm">Memuat...</div>
              ) : rows.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground text-sm">Tidak ada data bulan ini</div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="bg-secondary/60 hover:bg-secondary/60 border-b border-border">
                      <TableHead className="text-foreground/85 text-[11px] md:text-xs px-3 md:px-4 whitespace-nowrap">Tanggal</TableHead>
                      <TableHead className="text-center text-foreground/85 text-[10px] md:text-xs px-1 md:px-4">
                        <span className="md:hidden">Pend</span><span className="hidden md:inline">Pending</span>
                      </TableHead>
                      <TableHead className="text-center text-foreground/85 text-[10px] md:text-xs px-1 md:px-4">
                        <span className="md:hidden">Appr</span><span className="hidden md:inline">Approved</span>
                      </TableHead>
                      <TableHead className="text-center text-foreground/85 text-[10px] md:text-xs px-1 md:px-4">
                        <span className="md:hidden">Rej</span><span className="hidden md:inline">Rejected</span>
                      </TableHead>
                      <TableHead className="text-right text-foreground/85 text-[10px] md:text-xs px-2 md:px-4">
                        <span className="md:hidden">Nominal</span><span className="hidden md:inline">Nominal Approved</span>
                      </TableHead>
                      <TableHead className="text-center text-foreground/85 text-[10px] md:text-xs px-2 md:px-4">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r) => (
                      <TableRow key={r.date} className="border-b border-border hover:bg-secondary/70">
                        <TableCell className="font-medium text-foreground text-[11px] md:text-sm px-2 md:px-4 whitespace-nowrap">{formatDate(r.date)}</TableCell>
                        <TableCell className="text-center text-amber-600 dark:text-amber-400 text-[11px] md:text-sm px-1 md:px-4">{r.pending}</TableCell>
                        <TableCell className="text-center text-emerald-600 dark:text-emerald-400 text-[11px] md:text-sm px-1 md:px-4">{r.approved}</TableCell>
                        <TableCell className="text-center text-rose-600 dark:text-rose-400 text-[11px] md:text-sm px-1 md:px-4">{r.rejected}</TableCell>
                        <TableCell className="text-right font-mono text-foreground text-[10px] md:text-sm px-2 md:px-4">{formatRp(r.nominal)}</TableCell>
                        <TableCell className="text-center px-2 md:px-4">
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={deletingDate === r.date}
                                className="h-7 px-2 text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-500/12"
                              >
                                {deletingDate === r.date ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle className="text-foreground">Hapus semua resi tanggal {formatDate(r.date)}?</AlertDialogTitle>
                                <AlertDialogDescription className="text-muted-foreground">
                                  Semua {r.pending + r.approved + r.rejected} resi (Pending, Approved, Rejected) beserta gambarnya akan dihapus permanen.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Batal</AlertDialogCancel>
                                <AlertDialogAction onClick={() => deleteDate(r.date)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Hapus</AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </TableCell>
                      </TableRow>
                    ))}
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
