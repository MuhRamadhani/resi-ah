import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import ThemeToggle from "@/components/ThemeToggle";
import FullscreenToggle from "@/components/FullscreenToggle";
import AdminSidebar from "@/components/AdminSidebar";

type Row = {
  id: string;
  nominal: number;
  transaction_time: string;
  transaction_date: string;
  kode_transaksi: string | null;
  status_match: string;
  ocr_confidence: number | null;
  created_at: string;
};

const RiwayatTransaksi = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));

  async function load() {
    setLoading(true);
    const { data, error } = await supabase
      .from("transactions" as any)
      .select("*")
      .eq("transaction_date", date)
      .order("transaction_time", { ascending: false })
      .limit(1000);
    if (error) {
      toast({ title: "Gagal muat", description: error.message, variant: "destructive" });
    }
    setRows((data as any) || []);
    setLoading(false);
  }

  useEffect(() => {
    load();
     
  }, [date]);

  const statusColor = (s: string) => {
    if (s === "matched") return "default";
    if (s === "review") return "secondary";
    return "outline";
  };

  return (
    <div className="min-h-screen bg-background flex overflow-x-hidden">
      <AdminSidebar />

      {/* Main Content */}
      <div className="flex-1 min-w-0 lg:ml-56">
        <header className="bg-card/90 backdrop-blur-lg border-b border-border/80 sticky top-0 z-20">
          <div className="px-4 h-14 md:h-auto md:px-6 md:py-4 flex items-center gap-3">
            <div className="lg:hidden shrink-0 w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-sm shadow-primary/20">
              <ArrowLeft className="h-4 w-4 cursor-pointer" onClick={() => navigate("/admin/dashboard")} />
            </div>
            <div className="flex-1 min-w-0">
              <h1 className="text-[15px] md:text-xl font-bold text-foreground truncate leading-tight">Riwayat Transaksi</h1>
              <p className="text-[11px] md:text-sm text-muted-foreground truncate leading-tight mt-0.5">Data transaksi hasil Auto Match OCR</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <FullscreenToggle />
              <div className="lg:hidden">
                <ThemeToggle />
              </div>
            </div>
          </div>
        </header>

        <main className="px-3.5 py-4 pb-24 md:px-6 md:py-6 max-w-6xl mx-auto space-y-4 md:space-y-5">
          <Card className="bg-card border border-border/80 shadow-sm shadow-sm">
            <CardHeader className="border-b border-border">
              <CardTitle className="text-base text-foreground">Filter & Statistik</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="flex flex-wrap gap-3 items-end">
                <div className="flex-1 min-w-[200px]">
                  <label className="text-sm block mb-2 text-muted-foreground font-medium">Tanggal</label>
                  <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="bg-secondary border-border text-foreground focus:border-primary/60" />
                </div>
                <Button variant="outline" onClick={load} className="bg-secondary border-border text-foreground/85 hover:bg-secondary">
                  <Loader2 className={`w-4 h-4 mr-1 ${loading ? 'animate-spin' : ''}`} />
                  Refresh
                </Button>
              </div>
              <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="bg-secondary p-3 rounded-lg border border-border">
                  <p className="text-2xl font-bold text-foreground">{rows.length}</p>
                  <p className="text-xs text-muted-foreground mt-1">Total</p>
                </div>
                <div className="bg-secondary p-3 rounded-lg border border-green-500/30">
                  <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{rows.filter((r) => r.status_match === "matched").length}</p>
                  <p className="text-xs text-muted-foreground mt-1">Matched</p>
                </div>
                <div className="bg-secondary p-3 rounded-lg border border-orange-500/30">
                  <p className="text-2xl font-bold text-amber-600 dark:text-amber-400">{rows.filter((r) => r.status_match === "review").length}</p>
                  <p className="text-xs text-muted-foreground mt-1">Review</p>
                </div>
                <div className="bg-secondary p-3 rounded-lg border border-red-500/30">
                  <p className="text-2xl font-bold text-rose-600 dark:text-rose-400">{rows.filter((r) => r.status_match === "unmatched").length}</p>
                  <p className="text-xs text-muted-foreground mt-1">Unmatched</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:shadow-none">
            <CardContent className="p-0 overflow-x-auto">
              {loading ? (
                <div className="p-8 text-center"><Loader2 className="w-6 h-6 mx-auto animate-spin text-primary" /></div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="bg-secondary hover:bg-secondary border-b border-border">
                      <TableHead className="text-foreground/85">Jam</TableHead>
                      <TableHead className="text-foreground/85">Nominal</TableHead>
                      <TableHead className="text-foreground/85">Kode</TableHead>
                      <TableHead className="text-foreground/85">Status</TableHead>
                      <TableHead className="text-foreground/85">OCR Conf</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r) => (
                      <TableRow key={r.id} className="border-b border-border hover:bg-secondary/70">
                        <TableCell className="text-foreground">{r.transaction_time?.slice(0, 5)}</TableCell>
                        <TableCell className="text-foreground">Rp {Number(r.nominal).toLocaleString("id-ID")}</TableCell>
                        <TableCell className="font-mono text-xs text-foreground/85">{r.kode_transaksi || "-"}</TableCell>
                        <TableCell>
                          <Badge className={
                            r.status_match === "matched" ? "bg-green-500/10 text-emerald-600 dark:text-emerald-400 border-green-500/30" :
                            r.status_match === "review" ? "bg-orange-500/10 text-amber-600 dark:text-amber-400 border-orange-500/30" :
                            "bg-red-500/10 text-rose-600 dark:text-rose-400 border-red-500/30"
                          }>
                            {r.status_match}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-foreground/85">{r.ocr_confidence ?? "-"}</TableCell>
                      </TableRow>
                    ))}
                    {rows.length === 0 && (
                      <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">Belum ada transaksi.</TableCell></TableRow>
                    )}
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

export default RiwayatTransaksi;
