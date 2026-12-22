import { useState } from "react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, Loader2, PlayCircle, CheckCircle, AlertTriangle, Info, Menu, Clock, Timer } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import ThemeToggle from "@/components/ThemeToggle";
import FullscreenToggle from "@/components/FullscreenToggle";
import AdminSidebar from "@/components/AdminSidebar";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const AutoMatching = () => {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<any>(null);
  const [applying, setApplying] = useState(false);
  const [applyProgress, setApplyProgress] = useState(0); // 0-100
  // 0 = menit harus sama persis, 1 = toleransi ±1 menit
  const [timeTolerance, setTimeTolerance] = useState<0 | 1>(0);

  async function runPreview() {
    setLoading(true);
    setPreview(null);
    try {
      const { data, error } = await supabase.functions.invoke("auto-match", {
        body: { mode: "preview", transaction_date: date, time_tolerance_minutes: timeTolerance },
      });
      if (error) throw error;
      setPreview(data);
    } catch (e: any) {
      toast({ title: "Gagal", description: e?.message || "Error", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  async function runApply() {
    setApplying(true);
    setApplyProgress(0);

    // Simulasi progress sementara request berjalan
    const total = preview?.summary?.auto_approve ?? 1;
    let tick = 0;
    const interval = window.setInterval(() => {
      tick += 1;
      // Naik cepat di awal, melambat di akhir (max 90% sebelum selesai)
      const pct = Math.min(90, Math.round((tick / (total * 1.5 + 5)) * 100));
      setApplyProgress(pct);
    }, 400);

    try {
      const { data, error } = await supabase.functions.invoke("auto-match", {
        body: { mode: "apply", transaction_date: date, time_tolerance_minutes: timeTolerance },
      });
      clearInterval(interval);
      setApplyProgress(100);
      if (error) throw error;
      toast({ title: "Selesai", description: `Auto-approved: ${data?.applied?.auto_approved ?? 0}, Review: ${data?.applied?.review ?? 0}` });
      setPreview(null);
    } catch (e: any) {
      clearInterval(interval);
      toast({ title: "Gagal", description: e?.message || "Error", variant: "destructive" });
    } finally {
      setTimeout(() => {
        setApplying(false);
        setApplyProgress(0);
      }, 600);
    }
  }

  return (
    <div className="min-h-screen bg-background flex overflow-x-hidden">
      <AdminSidebar />

      {/* Main Content */}
      <div className="flex-1 min-w-0 lg:ml-56">
        <header className="bg-card/90 backdrop-blur-lg border-b border-border/80 sticky top-0 z-20">
          <div className="px-4 h-14 md:h-auto md:px-6 md:py-4 flex items-center gap-3">
            {/* Brand icon (mobile — menu sits in bottom dock) */}
            <div className="lg:hidden shrink-0 w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-sm shadow-primary/20">
              <CheckCircle className="w-5 h-5" />
            </div>

            <div className="flex-1 min-w-0">
              <h1 className="text-[15px] md:text-xl font-bold text-foreground truncate leading-tight">Auto Matching</h1>
              <p className="text-[11px] md:text-sm text-muted-foreground truncate leading-tight mt-0.5">Match otomatis transaksi dengan resi</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <FullscreenToggle />
              <div className="lg:hidden">
                <ThemeToggle />
              </div>
            </div>
          </div>
        </header>

        <main className="px-4 py-4 md:px-6 md:py-6 max-w-5xl mx-auto space-y-4 md:space-y-5">
          <Card className="bg-card border border-border/80 shadow-sm shadow-sm">
            <CardHeader className="p-4 border-b border-border">
              <CardTitle className="text-sm md:text-base text-foreground">Jalankan</CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end gap-3">
                <div className="flex-1 sm:min-w-[200px]">
                  <label className="text-xs md:text-sm block mb-2 text-muted-foreground font-medium">Tanggal</label>
                  <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="bg-secondary border-border text-foreground focus:border-primary/60 h-10 [&::-webkit-calendar-picker-indicator]:invert [&::-webkit-calendar-picker-indicator]:opacity-70 [&::-webkit-calendar-picker-indicator]:cursor-pointer" />
                </div>
                <Button onClick={runPreview} disabled={loading} className="w-full sm:w-auto h-10 bg-primary hover:bg-primary/90 text-white text-sm">
                  {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <PlayCircle className="w-4 h-4 mr-2" />}
                  Preview Matching
                </Button>
              </div>

              {/* Toleransi Waktu */}
              <div>
                <label className="text-xs md:text-sm block mb-2 text-muted-foreground font-medium">Toleransi Jam</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => { setTimeTolerance(0); setPreview(null); }}
                    className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      timeTolerance === 0
                        ? "border-primary/60 bg-primary/10 text-primary"
                        : "border-border bg-secondary text-muted-foreground hover:border-border hover:text-foreground/85"
                    }`}
                  >
                    <Clock className="w-4 h-4 shrink-0" />
                    <div>
                      <p className="text-xs font-semibold">Menit Sama Persis</p>
                      <p className="text-[10px] opacity-70 mt-0.5">Jam boleh ±1 (WIB/WITA), menit harus sama</p>
                    </div>
                  </button>
                  <button
                    onClick={() => { setTimeTolerance(1); setPreview(null); }}
                    className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      timeTolerance === 1
                        ? "border-orange-500/60 bg-orange-500/10 text-orange-700 dark:text-orange-300"
                        : "border-border bg-secondary text-muted-foreground hover:border-border hover:text-foreground/85"
                    }`}
                  >
                    <Timer className="w-4 h-4 shrink-0" />
                    <div>
                      <p className="text-xs font-semibold">Toleransi ±1 Menit</p>
                      <p className="text-[10px] opacity-70 mt-0.5">Boleh beda 1 menit + beda jam WIB/WITA</p>
                    </div>
                  </button>
                </div>
              </div>

              <p className="text-xs text-muted-foreground bg-secondary p-3 rounded-lg border border-border">
                {timeTolerance === 0
                  ? "Auto-approve jika nominal sama dan menit sama persis. Jam boleh sama, +1, atau -1 untuk beda WIB/WITA."
                  : "Auto-approve jika nominal sama dan selisih waktu ≤ 1 menit (setelah koreksi WIB/WITA ±1 jam)."}
              </p>
            </CardContent>
          </Card>

          {preview && (
            <Card className="bg-card border-border/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:shadow-none">
              <CardHeader className="p-4 border-b border-border">
                <CardTitle className="text-sm md:text-base text-foreground">Hasil Preview</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-4 space-y-4">
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 md:gap-3">
                  <Stat label="Total TX" value={preview.summary.total} />
                  <Stat label="Resi Pending" value={preview.summary.pending_receipts ?? preview.debug?.pending_receipts ?? 0} />
                  <Stat label="Auto Approve" value={preview.summary.auto_approve} color="green" />
                  <Stat label="Review Manual" value={preview.summary.review} color="orange" />
                  <Stat label="Unmatched" value={preview.summary.unmatched} color="red" />
                </div>

                {preview.debug && (
                  <div className="rounded-lg border border-blue-500/30 bg-blue-500/5 p-4 text-sm text-foreground/85 space-y-2">
                    <div className="flex items-start gap-2 text-sky-600 dark:text-sky-400">
                      <Info className="h-4 w-4 mt-0.5 shrink-0" />
                      <p className="font-medium">Aturan: {preview.debug.rule}</p>
                    </div>
                    <p>Jam transaksi valid: {preview.debug.valid_transaction_times} / {preview.debug.transactions_checked}</p>
                    <p>Jam resi valid: {preview.debug.valid_receipt_times} / {preview.debug.pending_receipts}</p>
                  </div>
                )}

                {preview.summary.auto_approve > 0 && (
                  <PreviewList
                    title="Akan Auto Approve"
                    icon={<CheckCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
                    items={preview.auto_approve}
                    render={(item: any) => (
                      <>
                        <span className="font-medium text-foreground">{formatCurrency(item.nominal)}</span>
                        <span className="text-foreground/85">TX {item.tx_time} → Resi {item.receipt_time}</span>
                        <span className="text-muted-foreground text-xs">{item.reason}</span>
                      </>
                    )}
                  />
                )}

                {preview.summary.review > 0 && (
                  <PreviewList
                    title="Perlu Review Manual"
                    icon={<AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />}
                    items={preview.review}
                    render={(item: any) => (
                      <>
                        <span className="font-medium text-foreground">{formatCurrency(item.nominal)}</span>
                        <span className="text-foreground/85">TX {item.tx_time}</span>
                        <span className="text-muted-foreground text-xs">{item.reason}</span>
                      </>
                    )}
                  />
                )}

                {preview.summary.unmatched > 0 && (
                  <PreviewList
                    title="Tidak Match"
                    icon={<AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" />}
                    items={preview.unmatched}
                    render={(item: any) => (
                      <>
                        <span className="font-medium text-foreground">{formatCurrency(item.nominal)}</span>
                        <span className="text-foreground/85">TX {item.tx_time}</span>
                        <span className="text-muted-foreground text-xs">{item.reason}</span>
                      </>
                    )}
                  />
                )}

                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button disabled={preview.summary.auto_approve === 0 || applying} className="w-full sm:w-auto h-10 bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-semibold">
                      {applying ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CheckCircle className="w-4 h-4 mr-2" />}
                      Terapkan (Auto Approve {preview.summary.auto_approve})
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle className="text-foreground">Terapkan auto-approve?</AlertDialogTitle>
                      <AlertDialogDescription className="text-muted-foreground">
                        {preview.summary.auto_approve} resi akan langsung di-approve dan dikirim notifikasi WhatsApp.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Batal</AlertDialogCancel>
                      <AlertDialogAction onClick={runApply} className="bg-primary text-primary-foreground hover:bg-primary/90">Terapkan</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>

                {/* Progress bar saat applying */}
                {applying && (
                  <div className="w-full mt-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Menerapkan auto-approve…</span>
                      <span className="font-medium text-primary">{applyProgress}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-secondary overflow-hidden">
                      <div
                        className="h-full rounded-full bg-primary transition-all duration-300 ease-out"
                        style={{ width: `${applyProgress}%` }}
                      />
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </main>
      </div>
    </div>
  );
};

const Stat = ({ label, value, color }: { label: string; value: number; color?: "green" | "orange" | "red" }) => {
  const colorClass = color === "green" ? "border-green-500/30 bg-green-500/5" :
                     color === "orange" ? "border-orange-500/30 bg-orange-500/5" :
                     color === "red" ? "border-red-500/30 bg-red-500/5" :
                     "border-border bg-secondary";
  const textColor = color === "green" ? "text-emerald-600 dark:text-emerald-400" :
                    color === "orange" ? "text-amber-600 dark:text-amber-400" :
                    color === "red" ? "text-rose-600 dark:text-rose-400" :
                    "text-foreground";
  
  return (
    <div className={`rounded-lg border p-2.5 md:p-4 ${colorClass}`}>
      <p className="text-[10px] md:text-xs text-muted-foreground mb-0.5 md:mb-1 leading-tight">{label}</p>
      <p className={`text-xl md:text-3xl font-bold ${textColor}`}>{value}</p>
    </div>
  );
};

const formatCurrency = (value: number) => `Rp ${Number(value || 0).toLocaleString("id-ID")}`;

const PreviewList = ({
  title,
  icon,
  items,
  render,
}: {
  title: string;
  icon?: ReactNode;
  items: any[];
  render: (item: any) => ReactNode;
}) => (
  <div className="rounded-lg border border-border bg-secondary overflow-hidden">
    <div className="flex items-center gap-2 border-b border-border px-4 py-3 text-sm font-medium bg-card">
      {icon}
      <span className="text-foreground">{title}</span>
      <span className="text-muted-foreground">({items.length})</span>
    </div>
    <div className="divide-y divide-border max-h-96 overflow-y-auto">
      {items.slice(0, 30).map((item, index) => (
        <div key={`${item.transaction_id || index}-${index}`} className="grid gap-2 px-4 py-3 text-sm sm:grid-cols-[120px_180px_1fr] hover:bg-secondary/70 transition-colors">
          {render(item)}
        </div>
      ))}
      {items.length > 30 && (
        <div className="px-4 py-3 text-xs text-muted-foreground bg-card">
          Menampilkan 30 data pertama dari {items.length} hasil.
        </div>
      )}
    </div>
  </div>
);

export default AutoMatching;
