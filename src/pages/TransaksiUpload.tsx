import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ArrowLeft, Upload, Loader2, Sparkles, Info, Menu, CheckCircle, FileVideo, FileSpreadsheet, Image } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { extractFrames } from "@/lib/video-ocr/frameExtractor";
import { ocrCanvas, terminateWorkers } from "@/lib/video-ocr/merchantOcr";
import { parseMutationsFromLines, dedupMutations, shiftTimeHours, type ParsedMutation } from "@/lib/video-ocr/mutationParser";
import ThemeToggle from "@/components/ThemeToggle";
import FullscreenToggle from "@/components/FullscreenToggle";
import AdminSidebar from "@/components/AdminSidebar";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import * as XLSX from "xlsx";

type UploadMode = "video" | "excel" | "photo";

const TransaksiUpload = () => {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mode, setMode] = useState<UploadMode>("video");
  const [file, setFile] = useState<File | null>(null);
  const [transactionDate, setTransactionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [phase, setPhase] = useState("");
  const [results, setResults] = useState<ParsedMutation[]>([]);
  const [ingestSummary, setIngestSummary] = useState<any>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Video-only settings
  const [cropTop, setCropTop] = useState(30);
  const [cropBottom, setCropBottom] = useState(12);
  const [videoTz, setVideoTz] = useState<"WIB" | "WITA">("WIB");

  const resetFile = () => {
    setFile(null);
    setResults([]);
    setIngestSummary(null);
    setProgress(0);
    setPhase("");
  };

  // ── ACCEPT per mode ──
  const acceptMap: Record<UploadMode, string> = {
    video: "video/mp4,video/quicktime,video/x-matroska,video/webm",
    excel: ".xlsx,.xls,.csv",
    photo: "image/jpeg,image/png,image/webp,image/heic,image/heif",
  };

  // ── Process VIDEO ──
  async function processVideo(f: File, ctrl: AbortController, start: number) {
    setPhase("Ekstrak frame dari video...");
    const { frames, duration, totalConsidered } = await extractFrames(f, {
      fps: 1,
      maxFps: 2,
      crop: { top: cropTop / 100, bottom: cropBottom / 100, left: 0, right: 0 },
      signal: ctrl.signal,
      onProgress: (d, t) => setProgress(Math.min(50, (d / Math.max(1, t)) * 50)),
    });

    setPhase(`OCR ${frames.length} frame...`);
    const allParsed: ParsedMutation[] = [];
    let done = 0;
    const concurrency = 2;
    let i = 0;
    async function worker() {
      while (i < frames.length) {
        const idx = i++;
        if (ctrl.signal.aborted) return;
        const fr = frames[idx];
        try {
          const res = await ocrCanvas(fr.canvas);
          const parsed = parseMutationsFromLines(res.lines).map((p) => ({
            ...p,
            confidence: Math.min(p.confidence, Math.round(res.avgConfidence)),
          }));
          allParsed.push(...parsed);
        } catch (e) {
          console.error("ocr fail", e);
        }
        done++;
        setProgress(50 + (done / frames.length) * 45);
      }
    }
    await Promise.all(Array.from({ length: concurrency }).map(() => worker()));

    setPhase("Deduplikasi hasil...");
    const tzShift = videoTz === "WITA" ? -1 : 0;
    const shifted = allParsed.map((p) => ({
      ...p,
      transaction_time: tzShift ? shiftTimeHours(p.transaction_time, tzShift) : p.transaction_time,
    }));
    const deduped = dedupMutations(shifted);
    setResults(deduped);
    setProgress(97);

    if (deduped.length === 0) {
      toast({
        title: "Tidak ada transaksi terdeteksi",
        description: "Coba naikkan/turunkan crop atas & bawah agar area daftar mutasi tepat, lalu proses ulang.",
        variant: "destructive",
      });
    }

    setPhase("Kirim ke server...");
    const processing_time_ms = Date.now() - start;
    const { data, error } = await supabase.functions.invoke("transactions-ingest", {
      body: {
        transaction_date: transactionDate,
        video_meta: {
          file_name: f.name,
          file_size_bytes: f.size,
          duration_seconds: Math.round(duration),
          total_frames: totalConsidered,
          used_frames: frames.length,
          processing_time_ms,
        },
        transactions: deduped.map((d) => ({
          nominal: d.nominal,
          transaction_time: d.transaction_time,
          kode_transaksi: d.kode_transaksi || null,
          ocr_confidence: d.confidence,
          raw_ocr: d.raw,
        })),
      },
    });
    if (error) throw error;
    return { data, deduped };
  }

  // ── Process EXCEL ──
  async function processExcel(f: File) {
    setPhase("Membaca file Excel...");
    const buf = await f.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array" });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows: any[] = XLSX.utils.sheet_to_json(ws, { defval: "" });

    setProgress(40);
    setPhase("Parsing baris transaksi...");

    // Cari kolom nominal & jam secara fleksibel (case-insensitive)
    const colKeys = rows.length > 0 ? Object.keys(rows[0]) : [];
    const findCol = (...candidates: string[]) =>
      colKeys.find((k) => candidates.some((c) => k.toLowerCase().includes(c.toLowerCase())));

    const nominalCol = findCol("nominal", "amount", "jumlah", "nilai", "debit", "kredit", "total");
    const timeCol    = findCol("jam", "time", "waktu", "pukul", "hour");
    const kodeCol    = findCol("kode", "ref", "no", "trx", "transaksi");

    if (!nominalCol) {
      throw new Error("Kolom nominal tidak ditemukan. Pastikan header: Nominal / Amount / Jumlah");
    }

    const parsed: ParsedMutation[] = [];
    for (const row of rows) {
      const rawNominal = String(row[nominalCol] ?? "").replace(/[^0-9]/g, "");
      const nominal = parseInt(rawNominal, 10);
      if (!nominal || nominal <= 0) continue;

      // Format jam: bisa "14:35", "14:35:00", angka Excel serial
      let transaction_time = "00:00:00";
      if (timeCol && row[timeCol] !== "") {
        const tv = String(row[timeCol]).trim();
        if (/^\d{1,2}:\d{2}/.test(tv)) {
          transaction_time = tv.length === 5 ? tv + ":00" : tv.slice(0, 8);
        } else if (/^\d+(\.\d+)?$/.test(tv)) {
          // Excel time serial (0–1 fraction of day)
          const frac = parseFloat(tv) % 1;
          const totalMin = Math.round(frac * 24 * 60);
          const h = String(Math.floor(totalMin / 60)).padStart(2, "0");
          const m = String(totalMin % 60).padStart(2, "0");
          transaction_time = `${h}:${m}:00`;
        }
      }

      const kode_transaksi = kodeCol ? String(row[kodeCol] ?? "").trim() || null : null;
      parsed.push({ nominal, transaction_time, kode_transaksi, confidence: 100, raw: JSON.stringify(row) });
    }

    setProgress(80);
    const deduped = dedupMutations(parsed);
    setResults(deduped);
    setProgress(97);

    if (deduped.length === 0) {
      toast({ title: "Tidak ada transaksi terdeteksi", description: "Periksa format kolom di file Excel.", variant: "destructive" });
    }

    setPhase("Kirim ke server...");
    const { data, error } = await supabase.functions.invoke("transactions-ingest", {
      body: {
        transaction_date: transactionDate,
        transactions: deduped.map((d) => ({
          nominal: d.nominal,
          transaction_time: d.transaction_time,
          kode_transaksi: d.kode_transaksi || null,
          ocr_confidence: d.confidence,
          raw_ocr: d.raw,
        })),
      },
    });
    if (error) throw error;
    return { data, deduped };
  }

  // ── Process PHOTO ──
  async function processPhoto(f: File) {
    setPhase("Upload foto ke OCR...");
    setProgress(20);

    // Convert ke base64 / blob URL lalu kirim ke ocr-receipt-ai (atau edge function khusus)
    const reader = new FileReader();
    const dataUrl: string = await new Promise((res, rej) => {
      reader.onload = () => res(reader.result as string);
      reader.onerror = rej;
      reader.readAsDataURL(f);
    });

    setProgress(40);
    setPhase("OCR gambar...");

    // Upload ke Supabase storage sementara agar bisa diakses OCR edge function
    const tmpPath = `tmp_ocr/${Date.now()}_${f.name}`;
    const { error: upErr } = await supabase.storage.from("receipts").upload(tmpPath, f, { upsert: true });
    if (upErr) throw new Error("Gagal upload foto: " + upErr.message);

    const { data: urlData } = supabase.storage.from("receipts").getPublicUrl(tmpPath);
    const image_url = urlData.publicUrl;

    setProgress(55);

    // Panggil ocr-receipt-ai (sama dengan flow resi)
    const ocrResp = await supabase.functions.invoke("ocr-receipt-ai", { body: { image_url } });
    if (ocrResp.error) throw new Error("OCR gagal: " + ocrResp.error.message);
    const ocr = ocrResp.data;

    // Hapus file temp dari storage
    await supabase.storage.from("receipts").remove([tmpPath]);

    setProgress(75);

    if (!ocr?.nominal || !ocr?.jam) {
      toast({ title: "OCR tidak lengkap", description: "Nominal atau jam tidak terbaca. Coba foto yang lebih jelas.", variant: "destructive" });
      setResults([]);
      return { data: null, deduped: [] };
    }

    const parsed: ParsedMutation[] = [{
      nominal: ocr.nominal,
      transaction_time: ocr.jam + ":00",
      kode_transaksi: null,
      confidence: 95,
      raw: JSON.stringify(ocr),
    }];
    setResults(parsed);
    setProgress(90);

    setPhase("Kirim ke server...");
    const { data, error } = await supabase.functions.invoke("transactions-ingest", {
      body: {
        transaction_date: transactionDate,
        transactions: parsed.map((d) => ({
          nominal: d.nominal,
          transaction_time: d.transaction_time,
          kode_transaksi: d.kode_transaksi || null,
          ocr_confidence: d.confidence,
          raw_ocr: d.raw,
        })),
      },
    });
    if (error) throw error;
    return { data, deduped: parsed };
  }

  // ── Main handler ──
  async function onProcess() {
    if (!file) return;
    setProcessing(true);
    setProgress(0);
    setResults([]);
    setIngestSummary(null);
    const start = Date.now();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      let result: { data: any; deduped: ParsedMutation[] };
      if (mode === "video") {
        result = await processVideo(file, ctrl, start);
        await terminateWorkers();
      } else if (mode === "excel") {
        result = await processExcel(file);
      } else {
        result = await processPhoto(file);
      }

      setIngestSummary(result.data);
      setProgress(100);
      setPhase("Selesai");
      toast({
        title: "Berhasil",
        description: `${result.data?.inserted ?? 0} transaksi tersimpan (${result.data?.duplicates_skipped ?? 0} duplikat).`,
      });
    } catch (e: any) {
      console.error(e);
      toast({ title: "Gagal", description: e?.message || "Error", variant: "destructive" });
    } finally {
      setProcessing(false);
      abortRef.current = null;
    }
  }

  // ── Mode tab config ──
  const tabs: { id: UploadMode; label: string; icon: any; hint: string }[] = [
    { id: "video",  label: "Video",  icon: FileVideo,       hint: "MP4/MOV/MKV/WEBM • Maks. 500MB • Durasi maks. 10 menit" },
    { id: "excel",  label: "Excel",  icon: FileSpreadsheet, hint: "XLSX/XLS/CSV • Kolom: Nominal, Jam (opsional), Kode (opsional)" },
    { id: "photo",  label: "Foto",   icon: Image,           hint: "JPG/PNG/WEBP • 1 foto = 1 transaksi (via OCR)" },
  ];
  const currentTab = tabs.find((t) => t.id === mode)!;

  return (
    <div className="min-h-screen bg-background flex overflow-x-hidden">
      <AdminSidebar />

      <div className="flex-1 min-w-0 lg:ml-56">
        <header className="bg-card/90 backdrop-blur-lg border-b border-border/80 sticky top-0 z-20">
          <div className="px-4 h-14 md:h-auto md:px-6 md:py-4 flex items-center gap-3">
            {/* Brand icon (mobile — menu sits in bottom dock) */}
            <div className="lg:hidden shrink-0 w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-sm shadow-primary/20">
              <CheckCircle className="w-5 h-5" />
            </div>

            <div className="flex-1 min-w-0">
              <h1 className="text-[15px] md:text-xl font-bold text-foreground truncate leading-tight">Unggah Transaksi</h1>
              <p className="text-[11px] md:text-sm text-muted-foreground truncate leading-tight mt-0.5">Upload Video, Excel, atau Foto untuk Auto Matching</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <FullscreenToggle />
              <div className="lg:hidden">
                <ThemeToggle />
              </div>
            </div>
          </div>
        </header>

        <main className="px-3 py-3 md:px-6 md:py-6 max-w-4xl mx-auto space-y-3 md:space-y-5">
          <Card className="bg-card border border-border/80 shadow-sm shadow-sm">
            <CardHeader className="border-b border-border py-3 md:pb-4">
              <div className="flex items-center gap-2 md:gap-3">
                <div className="w-8 h-8 md:w-12 md:h-12 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                  <Upload className="w-4 h-4 md:w-6 md:h-6 text-primary" />
                </div>
                <div>
                  <CardTitle className="text-sm md:text-base text-foreground">Unggah Transaksi</CardTitle>
                  <p className="text-[11px] md:text-xs text-muted-foreground mt-0.5">Pilih sumber data transaksi</p>
                </div>
              </div>
            </CardHeader>

            <CardContent className="pt-3 md:pt-5 space-y-3 md:space-y-5">
              {/* Mode tabs */}
              <div className="flex gap-2">
                {tabs.map((t) => {
                  const Icon = t.icon;
                  const active = mode === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => { setMode(t.id); resetFile(); }}
                      disabled={processing}
                      className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors border ${
                        active
                          ? "bg-primary/15 border-primary/40 text-primary"
                          : "bg-secondary/70 border-border text-muted-foreground hover:text-foreground hover:bg-secondary"
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {/* Drop zone */}
              <div className="border-2 border-dashed border-border rounded-lg p-4 md:p-12 text-center bg-secondary/30 hover:border-primary/50 transition-colors relative">
                <div className="flex flex-col items-center gap-2 md:gap-4">
                  <div className="w-10 h-10 md:w-16 md:h-16 rounded-full bg-primary/10 flex items-center justify-center">
                    {(() => { const Icon = currentTab.icon; return <Icon className="w-5 h-5 md:w-8 md:h-8 text-primary" />; })()}
                  </div>
                  <div>
                    <p className="text-sm md:text-base text-foreground font-medium mb-0.5">
                      {mode === "video" && "Drag & drop file video di sini"}
                      {mode === "excel" && "Drag & drop file Excel/CSV di sini"}
                      {mode === "photo" && "Drag & drop foto transaksi di sini"}
                    </p>
                    <p className="text-xs text-muted-foreground">atau klik untuk memilih file</p>
                  </div>

                  <label htmlFor="file-upload" className="cursor-pointer">
                    <div className="px-5 py-2 bg-primary hover:bg-primary/90 text-white font-medium text-sm rounded-md transition-colors">
                      {mode === "video" && "Pilih File Video"}
                      {mode === "excel" && "Pilih File Excel"}
                      {mode === "photo" && "Pilih Foto"}
                    </div>
                    <input
                      id="file-upload"
                      type="file"
                      accept={acceptMap[mode]}
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        if (f && mode === "video" && f.size > 500 * 1024 * 1024) {
                          toast({ title: "Terlalu besar", description: "Max 500MB", variant: "destructive" });
                          return;
                        }
                        setFile(f);
                        setResults([]);
                        setIngestSummary(null);
                      }}
                      disabled={processing}
                      className="hidden"
                    />
                  </label>

                  {file && (
                    <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">✓ {file.name}</p>
                  )}
                </div>
              </div>

              <p className="text-[11px] text-muted-foreground/80">{currentTab.hint}</p>

              {/* Form fields */}
              <div className={`grid gap-2 md:gap-4 ${mode === "video" ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-2"}`}>
                <div>
                  <label className="text-xs block mb-1 text-foreground/85 font-medium">Tanggal Transaksi</label>
                  <div className="relative">
                    <svg className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    <Input
                      type="date"
                      value={transactionDate}
                      onChange={(e) => setTransactionDate(e.target.value)}
                      disabled={processing}
                      className="bg-secondary border-border text-foreground text-xs focus:border-primary/60 pl-8 h-9
                      [&::-webkit-calendar-picker-indicator]:filter
                      [&::-webkit-calendar-picker-indicator]:invert
                      [&::-webkit-calendar-picker-indicator]:brightness-100
                      [&::-webkit-calendar-picker-indicator]:contrast-100
                      [&::-webkit-calendar-picker-indicator]:cursor-pointer
                      [&::-webkit-calendar-picker-indicator]:opacity-70
                      [&::-webkit-calendar-picker-indicator]:hover:opacity-100
                      [&::-webkit-calendar-picker-indicator]:absolute
                      [&::-webkit-calendar-picker-indicator]:right-2"
                    />
                  </div>
                </div>

                {/* Zona Waktu & Crop — hanya untuk Video */}
                {mode === "video" && (
                  <>
                    <div>
                      <label className="text-xs block mb-1 text-foreground/85 font-medium">Zona Waktu HP</label>
                      <select
                        className="w-full h-9 rounded-md border border-border bg-secondary px-2.5 text-xs text-foreground focus:border-primary/60 focus:outline-none focus:ring-1 focus:ring-primary/50"
                        value={videoTz}
                        onChange={(e) => setVideoTz(e.target.value as "WIB" | "WITA")}
                        disabled={processing}
                      >
                        <option value="WIB">WIB (sama dgn resi)</option>
                        <option value="WITA">WITA (-1 jam ke WIB)</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs block mb-1 text-foreground/85 font-medium">Crop atas (%)</label>
                      <div className="relative">
                        <Input
                          type="number"
                          value={cropTop}
                          onChange={(e) => setCropTop(Number(e.target.value) || 0)}
                          disabled={processing}
                          className="bg-secondary border-border text-foreground text-xs focus:border-primary/60 pr-7 h-9"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">%</span>
                      </div>
                    </div>
                    <div>
                      <label className="text-xs block mb-1 text-foreground/85 font-medium">Crop bawah (%)</label>
                      <div className="relative">
                        <Input
                          type="number"
                          value={cropBottom}
                          onChange={(e) => setCropBottom(Number(e.target.value) || 0)}
                          disabled={processing}
                          className="bg-secondary border-border text-foreground text-xs focus:border-primary/60 pr-7 h-9"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">%</span>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Info box */}
              <div className="flex items-start gap-2 p-3 rounded-lg bg-primary/5 border border-primary/20">
                <Info className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  {mode === "video" && "Crop atas: abaikan header/tab. Crop bawah: abaikan overlay filter tanggal. Kalau 0 terdeteksi, naikkan crop atas ke 32–35%."}
                  {mode === "excel" && "Header kolom harus mengandung kata: Nominal/Amount/Jumlah (wajib), Jam/Time/Waktu (opsional), Kode/Ref (opsional). Sheet pertama yang dipakai."}
                  {mode === "photo" && "Upload 1 foto struk/screenshot transaksi. OCR akan membaca nominal dan jam otomatis. Pastikan gambar jelas dan tidak blur."}
                </p>
              </div>

              {/* Action buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  onClick={onProcess}
                  disabled={!file || processing}
                  className="flex-1 sm:flex-none bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm h-9 text-sm rounded-xl"
                >
                  {processing ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Proses Sekarang
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 mr-2" />
                      Proses Sekarang
                    </>
                  )}
                </Button>
                {processing && (
                  <Button
                    variant="outline"
                    onClick={() => abortRef.current?.abort()}
                    className="h-9 bg-secondary border-border text-foreground/85 hover:bg-secondary text-sm"
                  >
                    Batal
                  </Button>
                )}
                <Button
                  variant="outline"
                  onClick={() => navigate("/admin/auto-matching")}
                  className="flex-1 sm:flex-none h-9 bg-transparent border-primary/30 text-primary hover:bg-primary/10 text-sm"
                >
                  <Sparkles className="w-4 h-4 mr-2" />
                  Buka Auto Matching
                </Button>
              </div>

              {/* Progress */}
              {processing && (
                <div className="space-y-2">
                  <Progress value={progress} className="bg-secondary h-2" />
                  <p className="text-xs text-muted-foreground flex items-center gap-2">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    {phase} ({Math.round(progress)}%)
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Results Table */}
          {results.length > 0 && (
            <Card className="bg-card border-border/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:shadow-none">
              <CardHeader className="border-b border-border">
                <CardTitle className="text-base text-foreground">Hasil ({results.length} transaksi unik)</CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                {ingestSummary && (
                  <div className="mb-4 p-4 rounded-xl bg-emerald-500/8 border border-emerald-500/20">
                    <p className="text-sm text-foreground/85">
                      Tersimpan: <span className="text-emerald-600 dark:text-emerald-400 font-bold text-lg">{ingestSummary.inserted}</span> · 
                      Duplikat: <span className="text-amber-600 dark:text-amber-400 font-bold">{ingestSummary.duplicates_skipped}</span>
                    </p>
                  </div>
                )}
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-secondary hover:bg-secondary border-b border-border">
                        <TableHead className="text-foreground/85">Jam</TableHead>
                        <TableHead className="text-foreground/85">Nominal</TableHead>
                        <TableHead className="text-foreground/85">Kode</TableHead>
                        <TableHead className="text-foreground/85">Conf</TableHead>
                        <TableHead className="text-foreground/85">Raw</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {results.map((r, i) => (
                        <TableRow key={i} className="border-b border-border hover:bg-secondary/70">
                          <TableCell className="text-foreground font-medium">{r.transaction_time}</TableCell>
                          <TableCell className="text-foreground">Rp {r.nominal.toLocaleString("id-ID")}</TableCell>
                          <TableCell className="font-mono text-xs text-foreground/85">{r.kode_transaksi || "-"}</TableCell>
                          <TableCell className="text-foreground/85">{r.confidence}%</TableCell>
                          <TableCell className="text-xs text-muted-foreground max-w-[300px] truncate">{r.raw}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}
        </main>
      </div>
    </div>
  );
};

export default TransaksiUpload;
