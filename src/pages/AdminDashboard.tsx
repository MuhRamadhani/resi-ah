import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { deleteReceiptFiles, extractFileName, getImageProxyUrl } from "@/lib/deleteStorage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Menu } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { LogOut, CheckCircle, XCircle, FileText, Filter, Search, X, Trash2, Loader2, RotateCcw, ArrowUpDown, RefreshCw, Pencil, Check, Users, ChevronDown, Copy, ExternalLink, Download, Clock, ArrowLeftRight, ListChecks } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useIsMobile } from "@/hooks/use-mobile";
import ThemeToggle from "@/components/ThemeToggle";
import ThemeCustomizer from "@/components/ThemeCustomizer";
import FullscreenToggle from "@/components/FullscreenToggle";
import { DatePicker } from "@/components/DatePicker";
import AdminSidebar from "@/components/AdminSidebar";
import LaporanMatchDialog from "@/components/LaporanMatchDialog";
import { motion } from "framer-motion";
import { ScanSearch, HardDrive } from "lucide-react";
import type { Tables } from "@/integrations/supabase/types";
import { runHybridOcr, runTesseractOcr, isValidNominal, isValidJam } from "@/lib/ocr/hybridOcr";
import { exportReceiptsToPdf } from "@/lib/exportReceiptsPdf";
import { AnimatedNumber, MOTION_EASE, SmoothSegmentedTabs } from "@/components/MotionPrimitives";

declare global {
  interface Window {
    Tesseract: any;
  }
}

type Receipt = Tables<"receipts">;

const AdminDashboard = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const isMobile = useIsMobile();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [dateFilter, setDateFilter] = useState(() => new Date().toISOString().split("T")[0]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [ocrFilter, setOcrFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [ocrProcessing, setOcrProcessing] = useState<Set<string>>(new Set());
  const ocrProcessedRef = useRef<Set<string>>(new Set());
  const [sortByPhone, setSortByPhone] = useState<"asc" | "desc" | null>(null);
  const [sortByJam, setSortByJam] = useState<"asc" | "desc" | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const lastSelectedIdRef = useRef<string | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [deletingDay, setDeletingDay] = useState(false);
  const [deletingDuplicates, setDeletingDuplicates] = useState(false);
  const [hideDuplicates, setHideDuplicates] = useState(false);
  const [exportingPdf, setExportingPdf] = useState<"Pending" | "Approved" | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [editingNominal, setEditingNominal] = useState<string | null>(null);
  const [editNominalValue, setEditNominalValue] = useState("");
  const [visibleCount, setVisibleCount] = useState(20);
  const [matchDialogOpen, setMatchDialogOpen] = useState(false);
  const [blockedNames, setBlockedNames] = useState<string[]>([]);
  const [blockedPhones, setBlockedPhones] = useState<string[]>([]);
  const [imageUrls, setImageUrls] = useState<Map<string, string>>(new Map());
  const [showAll, setShowAll] = useState(false);

  // Load blocked list dari Supabase
  useEffect(() => {
    supabase.from("blocked_identifiers").select("type,value").then(({ data }) => {
      if (!data) return;
      setBlockedNames(data.filter(d => d.type === "name").map(d => d.value.toLowerCase()));
      setBlockedPhones(data.filter(d => d.type === "phone").map(d => d.value));
    });
  }, []);

  // Fetch image_url on-demand untuk receipts yang terlihat
  const fetchImageUrl = useCallback(async (receiptId: string) => {
    if (imageUrls.has(receiptId)) return imageUrls.get(receiptId)!;
    
    const { data, error } = await supabase
      .from("receipts")
      .select("image_url")
      .eq("id", receiptId)
      .single();
    
    if (!error && data?.image_url) {
      setImageUrls(prev => new Map(prev).set(receiptId, data.image_url));
      return data.image_url;
    }
    return "";
  }, [imageUrls]);

  const getImageUrl = (receiptId: string): string => {
    const url = imageUrls.get(receiptId) || "";
    // Return thumbnail URL for list view (replace .jpg with _thumb.jpg)
    if (url && url.includes('/receipts/wa_')) {
      return url.replace('.jpg', '_thumb.jpg');
    }
    return url;
  };
  
  const getFullImageUrl = (receiptId: string): string => {
    // Return full original image URL for preview
    return imageUrls.get(receiptId) || "";
  };
  const fetchReceipts = useCallback(async () => {
    let query = supabase
      .from("receipts")
      .select(`
        id,
        nama,
        nomor_hp,
        nominal,
        jam_transfer,
        keterangan,
        status,
        approved_by,
        approved_at,
        created_at,
        ocr_source,
        ocr_status,
        ocr_confidence,
        receipt_wa_messages(group_name)
      `)
      .order("created_at", { ascending: false })
      .limit(showAll ? 5000 : 100);

    if (dateFilter) {
      // Filter berdasarkan tanggal WIB (UTC+7)
      query = query
        .gte("created_at", `${dateFilter}T00:00:00+07:00`)
        .lt("created_at", `${dateFilter}T23:59:59.999+07:00`);
    }

    if (statusFilter !== "all") {
      query = query.eq("status", statusFilter);
    }

    if (searchQuery.trim()) {
      query = query.or(`nama.ilike.%${searchQuery.trim()}%,nomor_hp.ilike.%${searchQuery.trim()}%`);
    }

    const { data, error } = await query;
    if (error) {
      toast({ title: "Gagal memuat data", description: error.message, variant: "destructive" });
    } else {
      setReceipts(data || []);
    }
    setLoading(false);
  }, [dateFilter, statusFilter, searchQuery, toast, showAll]);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { navigate("/admin/login"); return; }
      setUserId(session.user.id);
      const { data: roleData } = await supabase
        .from("user_roles").select("role")
        .eq("user_id", session.user.id).eq("role", "admin").maybeSingle();
      if (!roleData) { await supabase.auth.signOut(); navigate("/admin/login"); }
    };
    checkAuth();
  }, [navigate]);

  useEffect(() => { if (userId) fetchReceipts(); }, [userId, fetchReceipts]);

  // Fetch image URLs untuk receipts yang visible
  useEffect(() => {
    const fetchVisibleImages = async () => {
      const visibleReceipts = receipts.slice(0, visibleCount);
      const missing = visibleReceipts.filter(r => !imageUrls.has(r.id));
      
      if (missing.length > 0) {
        const { data } = await supabase
          .from("receipts")
          .select("id, image_url")
          .in("id", missing.map(r => r.id));
        
        if (data) {
          const newUrls = new Map(imageUrls);
          data.forEach(r => {
            if (r.image_url) newUrls.set(r.id, r.image_url);
          });
          setImageUrls(newUrls);
        }
      }
    };
    
    if (receipts.length > 0) {
      fetchVisibleImages();
    }
  }, [receipts, visibleCount]); // eslint-disable-line react-hooks/exhaustive-deps

  // Realtime auto-refresh DIMATIKAN untuk hemat egress
  // User pakai manual refresh button aja
  // useEffect(() => {
  //   if (!userId) return;
  //   const channel = supabase
  //     .channel('receipts-realtime')
  //     .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'receipts' }, () => {
  //       setTimeout(() => { fetchReceipts(); }, 1000);
  //     })
  //     .subscribe();
  //   return () => { supabase.removeChannel(channel); };
  // }, [userId, fetchReceipts]);

  // --- OCR ---
  const extractReceiptData = (text: string) => {
    let nominal: number | null = null;
    let jam_transfer: string | null = null;
    let senderReceiver: string | null = null;

    const parseNominal = (raw: string): number => {
      let s = raw.trim();
      s = s.replace(/[.,]\d{2}$/, "");
      s = s.replace(/[.,]/g, "");
      return parseInt(s) || 0;
    };

    // Extract sender/receiver names
    const namePatterns = [
      /(?:(?:kepada|ke|penerima|to|recipient|tujuan|nama penerima)[:\s]+)([A-Za-z\s]+?)(?:\n|$|\d)/gi,
      /(?:(?:dari|from|pengirim|sender|nama pengirim)[:\s]+)([A-Za-z\s]+?)(?:\n|$|\d)/gi,
    ];
    for (const pattern of namePatterns) {
      const matches = [...text.matchAll(pattern)];
      for (const match of matches) {
        const name = match[1].trim();
        if (name.length >= 3) {
          senderReceiver = name;
          break;
        }
      }
      if (senderReceiver) break;
    }

    // Strategy 1: Find nominal near keywords (highest priority)
    const keywordPatterns = [
      /(?:nominal|jumlah|amount|total)\s*[:\s]*(?:rp\.?\s*)?([0-9][0-9.,]*)/gi,
      /(?:rp\.?\s*)([0-9]{1,3}(?:[.,][0-9]{3})+(?:[.,]\d{2})?)/gi,
      /IDR\s+([0-9][0-9.,]*)/gi,
    ];

    for (const pattern of keywordPatterns) {
      const matches = [...text.matchAll(pattern)];
      for (const match of matches) {
        const num = parseNominal(match[1]);
        if (num >= 1000 && num <= 100000000) {
          if (nominal === null) nominal = num;
        }
      }
      if (nominal) break;
    }

    // Strategy 2: Fallback - find standalone formatted numbers
    if (!nominal) {
      const standalonePattern = /([0-9]{1,3}(?:[.,][0-9]{3})+(?:[.,]\d{2})?)/g;
      const matches = [...text.matchAll(standalonePattern)];
      const candidates: number[] = [];
      for (const match of matches) {
        const num = parseNominal(match[1]);
        if (num >= 1000 && num <= 100000000) candidates.push(num);
      }
      if (candidates.length > 0) {
        const freq = new Map<number, number>();
        candidates.forEach(n => freq.set(n, (freq.get(n) || 0) + 1));
        const maxFreq = Math.max(...freq.values());
        const mostCommon = [...freq.entries()].filter(([, f]) => f === maxFreq).map(([n]) => n);
        nominal = Math.min(...mostCommon);
      }
    }

    const timePatterns = [
      /(?:waktu|jam|time|pukul|tanggal)[:\s]*.*?(\d{1,2}[:.]\d{2})/gi,
      /(\d{1,2}):(\d{2})(?::(\d{2}))?/g,
    ];
    for (const pattern of timePatterns) {
      const matches = [...text.matchAll(pattern)];
      for (const match of matches) {
        let hours: number, minutes: number;
        if (match[2] !== undefined) { hours = parseInt(match[1]); minutes = parseInt(match[2]); }
        else { const [h, m] = match[1].replace(".", ":").split(":"); hours = parseInt(h); minutes = parseInt(m); }
        if (hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59) {
          jam_transfer = `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
          break;
        }
      }
      if (jam_transfer) break;
    }
    return { nominal, jam_transfer, senderReceiver };
  };

  // --- Edit Nominal ---
  const startEditNominal = (r: Receipt) => {
    setEditingNominal(r.id);
    setEditNominalValue(String(r.nominal));
  };

  const saveNominal = async (id: string) => {
    const val = parseInt(editNominalValue.replace(/[^0-9]/g, "")) || 0;
    const { error } = await supabase.from("receipts").update({ nominal: val }).eq("id", id);
    if (error) {
      toast({ title: "Gagal update nominal", description: error.message, variant: "destructive" });
    } else {
      setEditingNominal(null);
      fetchReceipts();
    }
  };

  const autoDeleteReceipt = useCallback(async (receipt: Receipt) => {
    try {
      const imageUrl = await fetchImageUrl(receipt.id);
      if (imageUrl) await deleteReceiptFiles([imageUrl]);
    } catch {}
    await supabase.from("receipt_wa_messages").delete().eq("receipt_id", receipt.id);
    await supabase.from("receipts").delete().eq("id", receipt.id);
  }, []);

  const isBlockedReceipt = useCallback((receipt: Receipt, ocrText?: string): string | null => {
    const namaLower = (receipt.nama || '').toLowerCase();

    // Cek nama dari DB
    for (const blocked of blockedNames) {
      if (namaLower.includes(blocked)) return `Blocked name: ${blocked} (dari nama)`;
    }

    // Cek nomor HP dari DB
    for (const phone of blockedPhones) {
      if (receipt.nomor_hp?.includes(phone)) return `Blocked phone: ${phone} (dari nomor_hp)`;
    }

    // Cek dari OCR text (Tesseract raw_text atau AI keterangan)
    const checkText = [ocrText, receipt.keterangan].filter(Boolean).join(" ").toLowerCase();
    if (checkText) {
      for (const blocked of blockedNames) {
        if (checkText.includes(blocked)) return `Blocked name: ${blocked} (dari OCR)`;
      }
      for (const phone of blockedPhones) {
        if (checkText.includes(phone)) return `Blocked phone: ${phone} (dari OCR)`;
      }
    }

    return null;
  }, [blockedNames, blockedPhones]);

  const runOcrForReceipt = useCallback(async (receipt: Receipt, force = false, tesseractOnly = false) => {
    if (!force && ocrProcessedRef.current.has(receipt.id)) return;
    ocrProcessedRef.current.add(receipt.id);

    // Check blocked from DB fields first (no OCR needed)
    const blockedReason = isBlockedReceipt(receipt);
    if (blockedReason) {
      await autoDeleteReceipt(receipt);
      setReceipts(prev => prev.filter(r => r.id !== receipt.id));
      return;
    }

    // Skip if already valid (cost optimization). force=true bypasses.
    // Exception: nominal 100.000 selalu di-recheck via AI (ShopeePay misread).
    const suspect100k = Number(receipt.nominal) === 100000;
    if (!force && !suspect100k && isValidNominal(receipt.nominal) && isValidJam(receipt.jam_transfer)) {
      return;
    }

    // Tesseract always gets the first attempt; the server then tries 9Router and LimitRouter.

    setOcrProcessing(prev => new Set(prev).add(receipt.id));
    try {
      const imageUrl = await fetchImageUrl(receipt.id);
      if (!imageUrl) throw new Error("Image URL not found");
      
      const outcome = tesseractOnly
        ? await runTesseractOcr(imageUrl)
        : await runHybridOcr(imageUrl);

      // Blocked-name check: gabung raw_text (Tesseract) + keterangan (AI OCR)
      const ocrCheckText = [outcome.raw_text, outcome.keterangan].filter(Boolean).join(" ");
      if (ocrCheckText) {
        const ocrBlocked = isBlockedReceipt(receipt, ocrCheckText);
        if (ocrBlocked) {
          await autoDeleteReceipt(receipt);
          setReceipts(prev => prev.filter(r => r.id !== receipt.id));
          return;
        }
      }

      const updates: Record<string, any> = {
        ocr_source: outcome.source,
        ocr_confidence: outcome.confidence,
        ocr_status: outcome.status,
      };
      if (outcome.nominal) updates.nominal = outcome.nominal;
      if (outcome.jam_transfer) updates.jam_transfer = outcome.jam_transfer;

      const { error } = await supabase.from("receipts").update(updates).eq("id", receipt.id);
      if (error) {
        // If the new OCR columns don't exist yet, retry without them so the UI still updates.
        const retry: Record<string, any> = {};
        if (outcome.nominal) retry.nominal = outcome.nominal;
        if (outcome.jam_transfer) retry.jam_transfer = outcome.jam_transfer;
        if (Object.keys(retry).length) {
          await supabase.from("receipts").update(retry).eq("id", receipt.id);
        }
        // Retry succeeded without OCR metadata columns; no production log needed.
      }
      setReceipts(prev => prev.map(r => r.id === receipt.id ? ({ ...r, ...updates } as Receipt) : r));
    } catch (err) {
      console.error(`OCR error for receipt ${receipt.id}:`, err);
      ocrProcessedRef.current.delete(receipt.id);
    } finally {
      setOcrProcessing(prev => { const n = new Set(prev); n.delete(receipt.id); return n; });
    }
  }, [autoDeleteReceipt, isBlockedReceipt]);

  const OCR_BATCH_SIZE = 25;
  const OCR_CONCURRENCY = 5;
  const ocrQueueRunning = useRef(false);

  const runOcrConcurrent = useCallback(async (
    items: Receipt[],
    force = false,
    tesseractOnly = false,
  ) => {
    let idx = 0;
    const concurrency = tesseractOnly ? 2 : OCR_CONCURRENCY;
    const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (idx < items.length) {
        const cur = items[idx++];
        if (force) ocrProcessedRef.current.delete(cur.id);
        await runOcrForReceipt(cur, force, tesseractOnly);
      }
    });
    await Promise.all(workers);
  }, [runOcrForReceipt]);

  // Auto OCR on dashboard load is DISABLED for performance.
  // Existing failed receipts retry through Tesseract, then the server OCR chain.
  //
  // Effect auto-retry di bawah ini DIMATIKAN: komentarnya sudah bilang
  // "DISABLED" tapi kodenya masih jalan tiap `receipts` berubah, dan tiap item
  // = 1 invoke ocr-receipt-ai + UPDATE receipts. Itu penyumbang terbesar
  // Log Ingestion. Guard-nya useRef, jadi reset tiap pindah halaman → resi
  // yang sama di-OCR ulang terus.
  //
  // Fungsinya tidak hilang: retry tetap tersedia lewat tombol manual
  // "OCR Semua", "OCR Belum Diproses", "Retry AI", "Retry Tesseract",
  // dan tombol re-OCR per kartu (handleReOcr).

  const handleReOcr = (receipt: Receipt) => {
    ocrProcessedRef.current.delete(receipt.id);
    runOcrForReceipt(receipt, true);
  };

  const [ocrAllRunning, setOcrAllRunning] = useState(false);

  // OCR semua pending (force re-OCR)
  const handleOcrAll = async () => {
    if (ocrAllRunning) return;
    setOcrAllRunning(true);
    const targets = receipts.filter(r => r.status?.toLowerCase() === 'pending');
    await runOcrConcurrent(targets, true);
    setOcrAllRunning(false);
  };

  // OCR ulang semua pending hanya dengan Tesseract, tanpa fallback AI.
  const handleOcrAllTesseract = async () => {
    if (ocrAllRunning) return;
    setOcrAllRunning(true);
    const targets = receipts.filter(r => r.status?.toLowerCase() === 'pending');
    await runOcrConcurrent(targets, true, true);
    setOcrAllRunning(false);
  };

  // OCR hanya yang belum pernah di-OCR (ocr_source null)
  const handleOcrUnprocessed = async () => {
    if (ocrAllRunning) return;
    setOcrAllRunning(true);
    const targets = receipts.filter(r =>
      r.status?.toLowerCase() === 'pending' && !(r as any).ocr_source
    );
    ocrProcessedRef.current = new Set(); // reset cache agar tidak di-skip
    await runOcrConcurrent(targets, false);
    setOcrAllRunning(false);
  };

  // OCR ulang yang sebelumnya pakai AI (LOVABLE_AI)
  const handleOcrRetryAi = async () => {
    if (ocrAllRunning) return;
    setOcrAllRunning(true);
    const targets = receipts.filter(r =>
      r.status?.toLowerCase() === 'pending' && (r as any).ocr_source === 'LOVABLE_AI'
    );
    await runOcrConcurrent(targets, true);
    setOcrAllRunning(false);
  };

  // OCR ulang yang sebelumnya pakai Tesseract
  const handleOcrRetryTesseract = async () => {
    if (ocrAllRunning) return;
    setOcrAllRunning(true);
    const targets = receipts.filter(r =>
      r.status?.toLowerCase() === 'pending' && (r as any).ocr_source === 'TESSERACT'
    );
    await runOcrConcurrent(targets, true);
    setOcrAllRunning(false);
  };

  // --- Notification Buffer ---
  // Group multiple Approve/Reject clicks into one edge-function call.
  const notifBufferRef = useRef<{ Approved: Set<string>; Rejected: Set<string> }>({ Approved: new Set(), Rejected: new Set() });
  const notifTimerRef = useRef<number | null>(null);

  const flushNotifications = useCallback(() => {
    notifTimerRef.current = null;
    const buf = notifBufferRef.current;
    notifBufferRef.current = { Approved: new Set(), Rejected: new Set() };
    const CHUNK_SIZE = 20;
    for (const status of ["Approved", "Rejected"] as const) {
      const ids = Array.from(buf[status]);
      if (ids.length === 0) continue;
      // Chunk per 20 (20 × 2.5s = 50s per invocation, aman dari timeout 150s)
      // Setiap chunk di-delay 2s agar tidak serentak
      for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
        const chunk = ids.slice(i, i + CHUNK_SIZE);
        const delayMs = (i / CHUNK_SIZE) * 2000;
        window.setTimeout(() => {
          supabase.functions.invoke("send-wa-notification", {
            body: { status, receipt_ids: chunk },
          }).then(({ error: waError }) => {
            if (waError) console.error("WA notification failed", waError);
          });
        }, delayMs);
      }
    }
  }, []);

  const queueNotification = useCallback((status: "Approved" | "Rejected", ids: string[]) => {
    ids.forEach(id => notifBufferRef.current[status].add(id));
    if (notifTimerRef.current !== null) window.clearTimeout(notifTimerRef.current);
    notifTimerRef.current = window.setTimeout(flushNotifications, 1500);
  }, [flushNotifications]);

  // --- Actions ---
  const updateStatus = async (id: string, status: "Approved" | "Rejected") => {
    const receipt = receipts.find(r => r.id === id);
    if (!receipt) return;

    // Bulk approve: find all receipts with same phone + nominal
    const matchingIds = status === "Approved"
      ? receipts.filter(r => r.status === "Pending" && r.nomor_hp === receipt.nomor_hp && r.nominal === receipt.nominal).map(r => r.id)
      : [id];

    const updatePayload = { status, approved_by: userId, approved_at: new Date().toISOString() };
    const { error } = await supabase.from("receipts").update(updatePayload).in("id", matchingIds);

    if (error) {
      toast({ title: "Gagal update status", description: error.message, variant: "destructive" });
    } else {
      const count = matchingIds.length;
      toast({ title: `${count > 1 ? `${count} resi` : "Resi"} ${status}` });
      
      fetchReceipts();
      // Kirim notifikasi — send-wa-notification akan handle delete duplikat
      // SETELAH semua reaction terkirim (bukan di sini)
      queueNotification(status, matchingIds);
    }
  };

  const handleLogout = async () => { await supabase.auth.signOut(); navigate("/admin/login"); };

  const deleteReceipt = async (id: string) => {
    const receipt = receipts.find(r => r.id === id);
    if (receipt) {
      try {
        const imageUrl = await fetchImageUrl(id);
        if (imageUrl) await deleteReceiptFiles([imageUrl]);
      } catch {}
      await supabase.from("receipt_wa_messages").delete().eq("receipt_id", id);
    }
    const { error } = await supabase.from("receipts").delete().eq("id", id);
    if (error) toast({ title: "Gagal hapus resi", description: error.message, variant: "destructive" });
    else { toast({ title: "Resi dihapus", description: "1 resi berhasil dihapus permanen." }); setSelectedIds(prev => { const n = new Set(prev); n.delete(id); return n; }); fetchReceipts(); }
  };

  const bulkDelete = async () => {
    if (selectedIds.size === 0) return;
    setBulkDeleting(true);
    try {
      const ids = Array.from(selectedIds);
      const imageUrlSet = new Set<string>();
      const missingUrlIds: string[] = [];

      for (const id of ids) {
        const cached = imageUrls.get(id);
        if (cached) imageUrlSet.add(cached);
        else missingUrlIds.push(id);
      }

      // Ambil image_url sekaligus per batch (bukan 1 per 1)
      const DB_CHUNK = 200;
      for (let i = 0; i < missingUrlIds.length; i += DB_CHUNK) {
        const chunk = missingUrlIds.slice(i, i + DB_CHUNK);
        const { data: rows } = await supabase
          .from("receipts")
          .select("image_url")
          .in("id", chunk);
        for (const row of rows || []) {
          if (row.image_url) imageUrlSet.add(row.image_url);
        }
      }

      const urlsToDelete = Array.from(imageUrlSet);
      for (let i = 0; i < urlsToDelete.length; i += 25) {
        try {
          await deleteReceiptFiles(urlsToDelete.slice(i, i + 25));
        } catch (storageErr) {
          console.warn("Storage delete warning:", storageErr);
        }
      }

      for (let i = 0; i < ids.length; i += DB_CHUNK) {
        const chunk = ids.slice(i, i + DB_CHUNK);
        await supabase.from("receipt_wa_messages").delete().in("receipt_id", chunk);
        const { error } = await supabase.from("receipts").delete().in("id", chunk);
        if (error) throw error;
      }

      toast({ title: "Resi dihapus", description: `${ids.length} resi berhasil dihapus permanen.` });
      setSelectedIds(new Set());
      lastSelectedIdRef.current = null;
      fetchReceipts();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Terjadi kesalahan saat menghapus resi.";
      toast({ title: "Gagal hapus", description: msg, variant: "destructive" });
    }
    setBulkDeleting(false);
  };

  const deleteByStatusList = async (targets: Receipt[], label: string) => {
    if (targets.length === 0) {
      toast({ title: "Tidak ada data", description: `Tidak ada resi berstatus ${label}.` });
      return;
    }
    setDeletingDay(true);
    try {
      const imageUrls: string[] = [];
      for (const r of targets) {
        try {
          const imageUrl = await fetchImageUrl(r.id);
          if (imageUrl) imageUrls.push(imageUrl);
        } catch {}
      }
      if (imageUrls.length > 0) await deleteReceiptFiles(imageUrls);
      const ids = targets.map(r => r.id);
      await supabase.from("receipt_wa_messages").delete().in("receipt_id", ids);
      const { error } = await supabase.from("receipts").delete().in("id", ids);
      if (error) {
        toast({ title: `Gagal hapus ${label}`, description: error.message, variant: "destructive" });
      } else {
        toast({ title: `${ids.length} resi ${label} dihapus`, description: "Data berhasil dihapus permanen." });
        setSelectedIds(new Set());
        fetchReceipts();
      }
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
    setDeletingDay(false);
  };

  const deleteAllDay = async () => deleteByStatusList(receipts, "hari ini");
  const deleteAllPending = async () => deleteByStatusList(receipts.filter(r => r.status === "Pending"), "Pending");
  const deleteAllApproved = async () => deleteByStatusList(receipts.filter(r => r.status === "Approved"), "Approved");

  const deleteDuplicates = async () => {
    setDeletingDuplicates(true);
    try {
      // Pakai data yang sedang tampil/filter saat ini, lalu simpan item paling atas.
      // Duplikat mengikuti tombol "Unik saja": nama + nominal + jam.
      const seen = new Set<string>();
      const toDelete = sortedReceipts
        .filter(r => r.status === "Approved")
        .filter(r => {
          const key = `${(r.nama || "").trim().toLowerCase()}|${r.nominal}|${r.jam_transfer}`;
          if (seen.has(key)) return true;
          seen.add(key);
          return false;
        });

      if (toDelete.length === 0) {
        toast({ title: "Tidak ada duplikat ditemukan ✅" });
        setDeletingDuplicates(false);
        return;
      }

      // Hapus gambar (R2 atau Supabase Storage)
      const imageUrls: string[] = [];
      for (const r of toDelete) {
        try {
          const imageUrl = await fetchImageUrl(r.id);
          if (imageUrl) imageUrls.push(imageUrl);
        } catch {}
      }
      if (imageUrls.length > 0) await deleteReceiptFiles(imageUrls);

      // Hapus baris duplikat dari DB
      const ids = toDelete.map(r => r.id);
      for (let i = 0; i < ids.length; i += 500) {
        const { error: dErr } = await supabase.from("receipts").delete().in("id", ids.slice(i, i + 500));
        if (dErr) throw dErr;
      }

      toast({ title: `${toDelete.length} resi duplikat berhasil dihapus 🗑️` });
      fetchReceipts();
    } catch (e: any) {
      toast({ title: "Gagal hapus duplikat", description: e.message, variant: "destructive" });
    }
    setDeletingDuplicates(false);
  };

  // --- Export PDF (Pending / Approved, deduplicated across groups) ---
  const handleExportPdf = async (targetStatus: "Pending" | "Approved") => {
    setExportingPdf(targetStatus);
    try {
      const allRows: any[] = [];
      const pageSize = 1000;
      let from = 0;

      while (true) {
        let query = supabase
          .from("receipts")
          .select(`
            id,
            nama,
            nomor_hp,
            nominal,
            jam_transfer,
            keterangan,
            status,
            created_at,
            ocr_source,
            ocr_status,
            receipt_wa_messages(group_name)
          `)
          .eq("status", targetStatus)
          .order("created_at", { ascending: true })
          .range(from, from + pageSize - 1);

        if (dateFilter) {
          query = query
            .gte("created_at", `${dateFilter}T00:00:00+07:00`)
            .lt("created_at", `${dateFilter}T23:59:59.999+07:00`);
        }

        const { data, error } = await query;
        if (error) throw error;
        if (!data || data.length === 0) break;
        allRows.push(...data);
        if (data.length < pageSize) break;
        from += pageSize;
      }

      if (allRows.length === 0) {
        toast({
          title: `Tidak ada data ${targetStatus}`,
          description: dateFilter
            ? `Belum ada resi ${targetStatus} pada tanggal ${dateFilter}.`
            : `Belum ada resi ${targetStatus} untuk diexport.`,
        });
        setExportingPdf(null);
        return;
      }

      const { uniqueCount, duplicateCount } = exportReceiptsToPdf({
        rows: allRows,
        status: targetStatus,
        dateFilter: dateFilter || undefined,
      });

      toast({
        title: `PDF ${targetStatus} berhasil diunduh`,
        description:
          duplicateCount > 0
            ? `${uniqueCount} resi unik (${duplicateCount} duplikat beda grup digabung menjadi 1).`
            : `${uniqueCount} resi unik diexport.`,
      });
    } catch (e: any) {
      toast({
        title: "Gagal export PDF",
        description: e?.message || "Terjadi kesalahan saat membuat PDF.",
        variant: "destructive",
      });
    }
    setExportingPdf(null);
  };

  // --- Sorting ---
  const sortedReceipts = (() => {
    let sorted = [...receipts];
    if (sortByPhone) {
      sorted.sort((a, b) => sortByPhone === "asc" ? a.nomor_hp.localeCompare(b.nomor_hp) : b.nomor_hp.localeCompare(a.nomor_hp));
    } else if (sortByJam) {
      sorted.sort((a, b) => sortByJam === "asc" ? String(a.jam_transfer).localeCompare(String(b.jam_transfer)) : String(b.jam_transfer).localeCompare(String(a.jam_transfer)));
    }

    // Filter berdasarkan status OCR
    if (ocrFilter !== "all") {
      sorted = sorted.filter(r => {
        const src = (r as any).ocr_source as string | null | undefined;
        const st = (r as any).ocr_status as string | null | undefined;
        const isFailed = st === "OCR_FAILED";
        const isDone = !isFailed && (src === "TESSERACT" || src === "9ROUTER" || src === "LOVABLE_AI" || src === "GEMINI_LR");
        if (ocrFilter === "sudah") return isDone;
        if (ocrFilter === "belum") return !isFailed && !isDone;
        if (ocrFilter === "gagal") return isFailed;
        return true;
      });
    }

    // Sembunyikan duplikat: dari resi yang nama+nominal+jam sama, hanya tampilkan 1 (paling atas)
    if (hideDuplicates) {
      const seen = new Set<string>();
      sorted = sorted.filter(r => {
        const key = `${(r.nama || "").toLowerCase()}|${r.nominal}|${r.jam_transfer}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }

    return sorted;
  })();

  const displayedReceipts = sortedReceipts.slice(0, visibleCount);

  // --- Selection (mendukung Shift+Click rentang & Pilih Cepat) ---
  type OcrMeta = { ocr_status?: string | null; ocr_source?: string | null };
  const isReceiptOcrFailed = (r: Receipt) => (r as Receipt & OcrMeta).ocr_status === "OCR_FAILED";
  const isReceiptOcrDone = (r: Receipt) => {
    if (isReceiptOcrFailed(r)) return false;
    const src = (r as Receipt & OcrMeta).ocr_source;
    return src === "TESSERACT" || src === "9ROUTER" || src === "LOVABLE_AI" || src === "GEMINI_LR";
  };

  const toggleSelect = (id: string, shiftKey = false) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (shiftKey && lastSelectedIdRef.current && lastSelectedIdRef.current !== id) {
        const order = sortedReceipts.map((r) => r.id);
        const startIdx = order.indexOf(lastSelectedIdRef.current);
        const endIdx = order.indexOf(id);
        if (startIdx !== -1 && endIdx !== -1) {
          const [from, to] = startIdx < endIdx ? [startIdx, endIdx] : [endIdx, startIdx];
          for (let i = from; i <= to; i++) {
            next.add(order[i]);
          }
          lastSelectedIdRef.current = id;
          return next;
        }
      }
      if (next.has(id)) next.delete(id);
      else next.add(id);
      lastSelectedIdRef.current = id;
      return next;
    });
  };

  const allFilteredSelected =
    sortedReceipts.length > 0 && sortedReceipts.every((r) => selectedIds.has(r.id));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds(new Set());
      lastSelectedIdRef.current = null;
    } else {
      setSelectedIds(new Set(sortedReceipts.map((r) => r.id)));
    }
  };

  const selectByPreset = (predicate: (r: Receipt) => boolean, label: string) => {
    const matchedIds = sortedReceipts.filter(predicate).map((r) => r.id);
    if (matchedIds.length === 0) {
      toast({ title: "Tidak ada data", description: `Tidak ada resi ${label} pada tampilan ini.` });
      return;
    }
    setSelectedIds(new Set(matchedIds));
    lastSelectedIdRef.current = matchedIds[matchedIds.length - 1] || null;
    toast({ title: `${matchedIds.length} resi dipilih`, description: `Kategori: ${label}` });
  };

  // reset pagination when filters change
  useEffect(() => { setVisibleCount(50); }, [dateFilter, statusFilter, ocrFilter, searchQuery]);

  const togglePhoneSort = () => {
    setSortByJam(null);
    setSortByPhone(prev => prev === null ? "asc" : prev === "asc" ? "desc" : null);
  };
  const toggleJamSort = () => {
    setSortByPhone(null);
    setSortByJam(prev => prev === null ? "asc" : prev === "asc" ? "desc" : null);
  };

  // --- Helpers ---
  const getStatusBadge = (status: string) => {
    switch (status) {
      case "Approved": return <Badge variant="outline" className="h-[22px] px-2 py-0 inline-flex items-center rounded-md text-[10.5px] font-semibold whitespace-nowrap bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 hover:border-emerald-500/50 transition-colors">Approved</Badge>;
      case "Rejected": return <Badge variant="outline" className="h-[22px] px-2 py-0 inline-flex items-center rounded-md text-[10.5px] font-semibold whitespace-nowrap bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 hover:bg-rose-500/25 hover:border-rose-500/50 transition-colors">Rejected</Badge>;
      default: return <Badge variant="outline" className="h-[22px] px-2 py-0 inline-flex items-center rounded-md text-[10.5px] font-semibold whitespace-nowrap bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 hover:border-amber-500/50 transition-colors">Pending</Badge>;
    }
  };

  const getOcrBadge = (r: Receipt) => {
    const src = (r as any).ocr_source as string | null | undefined;
    const status = (r as any).ocr_status as string | null | undefined;
    if (status === "OCR_FAILED") {
      return (
        <span
          title="OCR Gagal"
          className="inline-flex items-center gap-1 h-[22px] px-2 rounded-md border border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-[10px] font-semibold whitespace-nowrap shrink-0"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
          Gagal OCR
        </span>
      );
    }
    if (src === "TESSERACT") {
      return (
        <span
          title="Sudah di-OCR (Tesseract)"
          className="inline-flex items-center gap-1 h-[22px] px-2 rounded-md border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold whitespace-nowrap shrink-0"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
          OCR
        </span>
      );
    }
    if (src === "9ROUTER" || src === "LOVABLE_AI" || src === "GEMINI_LR") {
      return (
        <span
          title={src === "GEMINI_LR" ? "Sudah di-OCR (LimitRouter)" : "Sudah di-OCR (AI)"}
          className="inline-flex items-center gap-1 h-[22px] px-2 rounded-md border border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300 text-[10px] font-semibold whitespace-nowrap shrink-0"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" />
          OCR AI
        </span>
      );
    }
    return (
      <span
        title="Belum di-OCR"
        className="inline-flex items-center gap-1 h-[22px] px-2 rounded-md border border-border bg-secondary/80 text-muted-foreground text-[10px] font-medium whitespace-nowrap shrink-0"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/60 shrink-0" />
        Belum OCR
      </span>
    );
  };


  const formatCurrency = (val: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(val);
  const formatDate = (dateStr: string) => new Date(dateStr).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });


  const getGroupName = (keterangan: string | null, groupNameRaw?: string | null) => {
    const raw = groupNameRaw || keterangan || "";
    if (!raw) return "-";
    // Extract K.AHxxxx code (e.g. "K.AH1162" from "🌺 K.AH1162 CO SUKA...")
    const codeMatch = raw.match(/[Kk]\.?[Aa][Hh]\d+/);
    if (codeMatch) return codeMatch[0];
    // Fallback: first word that has alphanumeric chars (skip pure-emoji tokens)
    const firstReal = raw.trim().split(/\s+/).find(w => /[a-zA-Z0-9]/.test(w));
    return firstReal || "-";
  };

  // --- OCR Selected ---
  const handleOcrSelected = async () => {
    if (ocrAllRunning || selectedIds.size === 0) return;
    const items = receipts.filter(r => selectedIds.has(r.id));
    if (items.length === 0) return;
    setOcrAllRunning(true);
    toast({ title: `OCR ${items.length} resi terpilih...` });
    await runOcrConcurrent(items, true);
    setOcrAllRunning(false);
    toast({ title: "OCR selesai ✅" });
  };

  // --- Mobile Card Row (clean card list) ---
  const MobileRow = ({ r }: { r: Receipt }) => {
    const d = new Date(r.created_at);
    const statusCfg = r.status === "Approved"
      ? { pill: "bg-green-500/10 border-green-500/20 text-emerald-600 dark:text-emerald-400", dot: "bg-green-400" }
      : r.status === "Rejected"
      ? { pill: "bg-red-500/10 border-red-500/20 text-rose-600 dark:text-rose-400", dot: "bg-red-400" }
      : { pill: "bg-orange-500/10 border-orange-500/20 text-amber-600 dark:text-amber-400", dot: "bg-orange-400" };

    return (
      <div className={`px-3 py-3 border-b border-border ${selectedIds.has(r.id) ? "bg-primary/5" : ""}`}>
        {/* Baris 1: checkbox + nama/grup + status pill + thumbnail */}
        <div className="flex items-start gap-2">
          <Checkbox checked={selectedIds.has(r.id)} onCheckedChange={() => toggleSelect(r.id)} className="border-border mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground truncate">{r.nama || r.nomor_hp}</p>
                <p className="text-xs text-muted-foreground truncate mt-0.5">
                  {getGroupName(r.keterangan, (r as any).receipt_wa_messages?.[0]?.group_name)}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-medium ${statusCfg.pill}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${statusCfg.dot}`} />
                  {r.status}
                </span>
                <button 
                  onClick={async () => {
                    const url = await fetchImageUrl(r.id);
                    if (url) setPreviewImage(getImageProxyUrl(url));
                  }} 
                  className="shrink-0 px-2 py-1 rounded bg-secondary/70 hover:bg-secondary border border-border transition-colors"
                  title="Lihat gambar"
                >
                  <span className="text-xs text-white">👁️</span>
                </button>
              </div>
            </div>

            {/* Baris 2: Nominal + Tanggal | OCR badge di kanan */}
            <div className="flex items-center justify-between gap-2 mt-2">
              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                {ocrProcessing.has(r.id) ? (
                <span className="flex items-center gap-1 text-primary text-xs"><Loader2 className="w-3 h-3 animate-spin" />Membaca...</span>
              ) : editingNominal === r.id ? (
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    className="w-24 px-1.5 py-0.5 rounded bg-background text-foreground border border-border text-xs"
                    value={editNominalValue}
                    onChange={(e) => setEditNominalValue(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") saveNominal(r.id); if (e.key === "Escape") setEditingNominal(null); }}
                    autoFocus
                  />
                  <button onClick={() => saveNominal(r.id)}><Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /></button>
                  <button onClick={() => setEditingNominal(null)}><X className="w-3 h-3 text-muted-foreground" /></button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button className="flex items-center gap-1 text-xs font-semibold text-foreground tabular-nums" onClick={() => startEditNominal(r)}>
                    {formatCurrency(r.nominal)} <Pencil className="w-3 h-3 opacity-40" />
                  </button>
                  {r.nominal > 0 && (
                    <button
                      title="Cari di Transaksi Masuk"
                      className="text-muted-foreground/80 hover:text-sky-600 dark:text-sky-400 transition-colors"
                      onClick={() => navigate(`/admin/transactions?q=${r.nominal}&date=${dateFilter}`)}
                    >
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}
              <span className="text-muted-foreground/80">·</span>
              <span className="text-xs text-muted-foreground/80 tabular-nums">{r.jam_transfer || d.toLocaleTimeString("id-ID", { hour12: false })}</span>
              </div>
              {getOcrBadge(r)}
            </div>

            {/* Baris 3: Tombol aksi */}
            <div className="flex items-center gap-1.5 mt-2">
              <button
                onClick={() => handleReOcr(r)}
                disabled={ocrProcessing.has(r.id)}
                title="Re-OCR"
                className="flex items-center gap-1 h-7 px-2 rounded border border-border text-foreground/85 hover:bg-secondary text-xs transition-colors disabled:opacity-50"
              >
                {ocrProcessing.has(r.id) ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="w-3 h-3" />}
                <span>Re-OCR</span>
              </button>
              {r.status === "Pending" && (
                <>
                  <button
                    onClick={() => updateStatus(r.id, "Approved")}
                    className="flex items-center gap-1 h-7 px-2 rounded bg-green-600 hover:bg-green-700 text-white text-xs transition-colors"
                  >
                    <CheckCircle className="w-3 h-3" /><span>Approve</span>
                  </button>
                  <button
                    onClick={() => updateStatus(r.id, "Rejected")}
                    className="flex items-center gap-1 h-7 px-2 rounded bg-red-600 hover:bg-red-700 text-white text-xs transition-colors"
                  >
                    <XCircle className="w-3 h-3" /><span>Reject</span>
                  </button>
                </>
              )}
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <button title="Hapus" className="flex items-center gap-1 h-7 px-2 rounded border border-red-500/30 text-rose-600 dark:text-rose-400 hover:bg-red-500/10 text-xs transition-colors">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle className="text-foreground">Hapus Resi?</AlertDialogTitle>
                    <AlertDialogDescription className="text-muted-foreground">Resi dari <strong className="text-foreground">{r.nama}</strong> sebesar {formatCurrency(r.nominal)} akan dihapus permanen.</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Batal</AlertDialogCancel>
                    <AlertDialogAction onClick={() => deleteReceipt(r.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Hapus</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // --- Mobile Card (tidak dipakai lagi di dashboard, disimpan sebagai referensi) ---
  const ReceiptCard = ({ r }: { r: Receipt }) => (
    <Card className="mb-3 bg-secondary border-border">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start gap-2">
          <Checkbox checked={selectedIds.has(r.id)} onCheckedChange={() => toggleSelect(r.id)} className="mt-1 border-border" />
          <div className="flex-1">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-semibold text-foreground">{r.nomor_hp}</p>
              </div>
              <div className="flex items-center gap-1 flex-wrap justify-end">{getOcrBadge(r)}{getStatusBadge(r.status)}</div>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div>
            <span className="text-muted-foreground">Nominal:</span>
            {ocrProcessing.has(r.id) ? (
              <p className="font-medium flex items-center gap-1 text-primary"><Loader2 className="w-3 h-3 animate-spin" />Membaca resi...</p>
            ) : editingNominal === r.id ? (
              <div className="flex items-center gap-1 mt-1">
                <Input
                  className="h-7 w-28 text-xs bg-background border-border text-foreground"
                  value={editNominalValue}
                  onChange={(e) => setEditNominalValue(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") saveNominal(r.id); if (e.key === "Escape") setEditingNominal(null); }}
                  autoFocus
                />
                <Button size="sm" variant="ghost" className="h-7 px-1 hover:bg-secondary" onClick={() => saveNominal(r.id)}><Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /></Button>
                <Button size="sm" variant="ghost" className="h-7 px-1 hover:bg-secondary" onClick={() => setEditingNominal(null)}><X className="w-3 h-3 text-muted-foreground" /></Button>
              </div>
            ) : (
              <button className="font-semibold flex items-center gap-1 text-foreground tabular-nums" onClick={() => startEditNominal(r)}>
                {formatCurrency(r.nominal)} <Pencil className="w-3 h-3 opacity-40" />
              </button>
            )}
          </div>
          <div>
            <span className="text-muted-foreground">Jam:</span>
            {ocrProcessing.has(r.id) ? (
              <p className="font-medium flex items-center gap-1 text-primary"><Loader2 className="w-3 h-3 animate-spin" />...</p>
            ) : (
              <p className="font-medium text-foreground">{r.jam_transfer}</p>
            )}
          </div>
          <div>
            <span className="text-muted-foreground">Tanggal:</span>
            <p className="font-medium text-foreground">{formatDate(r.created_at)}</p>
          </div>
        </div>
        {r.keterangan && (
          <div className="text-sm">
            <span className="text-muted-foreground">Keterangan:</span>
              <p className="text-foreground">
                {getGroupName(r.keterangan)}
              </p>
          </div>
        )}
        <div className="flex items-center gap-3">
          <button 
            onClick={async () => {
              const url = await fetchImageUrl(r.id);
              if (url) setPreviewImage(getImageProxyUrl(url));
            }} 
            className="shrink-0 px-3 py-2 rounded bg-secondary/70 hover:bg-secondary border border-border transition-colors"
            title="Lihat gambar"
          >
            <span className="text-sm">👁️ Lihat</span>
          </button>
          <div className="flex-1 grid grid-cols-2 gap-1.5">
            <Button size="sm" variant="outline" className="h-8 px-2 text-xs border-border text-foreground/85 hover:bg-secondary" onClick={() => handleReOcr(r)} disabled={ocrProcessing.has(r.id)}>
              {ocrProcessing.has(r.id) ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
              <span className="ml-1">Re-OCR</span>
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button size="sm" variant="outline" className="h-8 px-2 text-xs border-red-500/30 text-rose-600 dark:text-rose-400 hover:bg-red-500/10">
                  <Trash2 className="w-3.5 h-3.5" /><span className="ml-1">Hapus</span>
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle className="text-foreground">Hapus Resi?</AlertDialogTitle>
                  <AlertDialogDescription className="text-muted-foreground">Resi dari <strong className="text-foreground">{r.nama}</strong> sebesar {formatCurrency(r.nominal)} akan dihapus permanen.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Batal</AlertDialogCancel>
                  <AlertDialogAction onClick={() => deleteReceipt(r.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Hapus</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            {r.status === "Pending" && (
              <>
                <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white h-8 px-2 text-xs" onClick={() => updateStatus(r.id, "Approved")}>
                  <CheckCircle className="w-3.5 h-3.5 mr-1" />Approve
                </Button>
                <Button size="sm" className="bg-red-600 hover:bg-red-700 text-white h-8 px-2 text-xs" onClick={() => updateStatus(r.id, "Rejected")}>
                  <XCircle className="w-3.5 h-3.5 mr-1" />Reject
                </Button>
              </>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="min-h-screen bg-background flex overflow-x-hidden">
      <AdminSidebar />

      {/* Main Content */}
      <div className="flex-1 min-w-0 lg:ml-56">
        <header className="bg-card/85 backdrop-blur-lg border-b border-border/80 sticky top-0 z-20">
          <div className="px-4 py-3 md:px-6 md:py-4 flex items-center gap-3 h-14 md:h-auto">
            {/* Brand mark (mobile only — menu sits in bottom tab bar for thumb reach) */}
            <div className="lg:hidden shrink-0 w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-sm shadow-primary/20">
              <CheckCircle className="w-5 h-5" />
            </div>

            <div className="flex-1 min-w-0">
              <h1 className="text-[15px] md:text-xl font-bold text-foreground tracking-tight truncate leading-tight">
                Dashboard Validasi
              </h1>
              <p className="text-[11px] md:text-xs text-muted-foreground truncate leading-tight mt-0.5">
                Halo, <span className="text-foreground font-medium">Admin AH</span>
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden sm:flex items-center gap-2 px-3.5 py-2 rounded-xl bg-secondary/70 border border-border/80 text-muted-foreground text-xs">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <line x1="16" y1="2" x2="16" y2="6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <line x1="8" y1="2" x2="8" y2="6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <line x1="3" y1="10" x2="21" y2="10" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                <span className="text-foreground font-medium tabular-nums">
                  {new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}
                </span>
              </div>
              <ThemeCustomizer />
              <FullscreenToggle />
              <div className="lg:hidden">
                <ThemeToggle />
              </div>
            </div>
          </div>
        </header>

      <main className="px-3.5 py-3.5 md:px-6 md:py-6 space-y-4 md:space-y-5 pb-6 max-w-[1600px] mx-auto">
        {/* KPI Stats — compact 3-up numeric strip on mobile, roomy horizontal cards on desktop */}
        <div className="grid grid-cols-3 gap-2 md:gap-4">
          {(() => {
            const total = receipts.length;
            const pendingCount = receipts.filter(r => r.status === "Pending").length;
            const approvedCount = receipts.filter(r => r.status === "Approved").length;
            const rejectedCount = receipts.filter(r => r.status === "Rejected").length;
            const pctPending  = total > 0 ? Math.round((pendingCount  / total) * 100) : 0;
            const pctApproved = total > 0 ? Math.round((approvedCount / total) * 100) : 0;
            const pctRejected = total > 0 ? Math.round((rejectedCount / total) * 100) : 0;
            const kpis = [
              {
                key: "Pending",
                count: pendingCount,
                pct: pctPending,
                label: "Pending",
                desc: "Menunggu cek",
                textColor: "text-amber-600 dark:text-amber-400",
                iconBg: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
                activeRing: statusFilter === "Pending" ? "border-amber-500/70 ring-2 ring-amber-500/15" : "border-border/80 hover:border-amber-500/40",
                barColor: "bg-amber-500",
                icon: (
                  <svg className="w-4 h-4 md:w-5 md:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                ),
              },
              {
                key: "Approved",
                count: approvedCount,
                pct: pctApproved,
                label: "Approved",
                desc: "Disetujui",
                textColor: "text-emerald-600 dark:text-emerald-400",
                iconBg: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
                activeRing: statusFilter === "Approved" ? "border-emerald-500/70 ring-2 ring-emerald-500/15" : "border-border/80 hover:border-emerald-500/40",
                barColor: "bg-emerald-500",
                icon: <CheckCircle className="w-4 h-4 md:w-5 md:h-5" />,
              },
              {
                key: "Rejected",
                count: rejectedCount,
                pct: pctRejected,
                label: "Rejected",
                desc: "Ditolak",
                textColor: "text-rose-600 dark:text-rose-400",
                iconBg: "bg-rose-500/12 text-rose-600 dark:text-rose-400",
                activeRing: statusFilter === "Rejected" ? "border-rose-500/70 ring-2 ring-rose-500/15" : "border-border/80 hover:border-rose-500/40",
                barColor: "bg-rose-500",
                icon: <XCircle className="w-4 h-4 md:w-5 md:h-5" />,
              },
            ];
            return kpis.map((kpi, idx) => (
              <motion.button
                key={kpi.key}
                type="button"
                onClick={() => setStatusFilter(statusFilter === kpi.key ? "all" : kpi.key)}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: idx * 0.05, ease: MOTION_EASE }}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                className={`text-left card-elevated transition-all overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${kpi.activeRing}`}
              >
                <div className="p-3 md:p-5">
                  <div className="flex items-start justify-between gap-2 md:items-center md:gap-4">
                    <div className={`hidden sm:flex w-10 h-10 md:w-12 md:h-12 rounded-2xl items-center justify-center shrink-0 ${kpi.iconBg}`}>
                      {kpi.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[11px] md:text-xs font-semibold text-muted-foreground leading-tight truncate">
                        {kpi.label}
                      </p>
                      <p className={`font-mono text-2xl sm:text-3xl md:text-4xl font-bold leading-tight mt-0.5 ${kpi.textColor}`}>
                        <AnimatedNumber value={kpi.count} />
                      </p>
                      <p className="hidden md:block text-xs text-muted-foreground mt-0.5">{kpi.desc}</p>
                    </div>
                    <span className={`font-mono text-[11px] md:text-sm font-semibold tabular-nums shrink-0 ${kpi.textColor}`}>
                      {kpi.pct}%
                    </span>
                  </div>
                  <div className="mt-2.5 md:mt-3.5 h-1.5 w-full rounded-full bg-secondary overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${kpi.pct}%` }}
                      transition={{ duration: 0.55, delay: 0.12 + idx * 0.06, ease: MOTION_EASE }}
                      className={`h-full rounded-full ${kpi.barColor}`}
                    />
                  </div>
                </div>
              </motion.button>
            ));
          })()}
        </div>

        {/* Filters */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.08, ease: MOTION_EASE }}
        >
        <Card className="card-elevated overflow-hidden">
          <CardContent className="p-3.5 md:p-5 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-primary/12 text-primary">
                  <Filter className="w-3.5 h-3.5" />
                </div>
                <span>Filter &amp; Pencarian</span>
              </div>
              <SmoothSegmentedTabs
                layoutId="dashboard-status-filter"
                value={statusFilter}
                onChange={setStatusFilter}
                className="w-full sm:w-auto justify-between sm:justify-start"
                options={[
                  { value: "all", label: "Semua", count: receipts.length },
                  { value: "Pending", label: "Pending", count: receipts.filter(r => r.status === "Pending").length, accent: "warning" },
                  { value: "Approved", label: "Approved", count: receipts.filter(r => r.status === "Approved").length, accent: "success" },
                  { value: "Rejected", label: "Rejected", count: receipts.filter(r => r.status === "Rejected").length, accent: "destructive" },
                ]}
              />
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3.5">
              <div className="space-y-1.5 sm:col-span-1">
                <label className="text-xs font-medium text-muted-foreground">Cari Nama / No. HP</label>
                <div className="relative">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input className="pl-10 bg-secondary/60 border-border text-foreground placeholder:text-muted-foreground/70 focus-visible:ring-primary h-11 rounded-xl" placeholder="Ketik nama atau nomor HP..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Tanggal</label>
                <DatePicker
                  value={dateFilter}
                  onChange={setDateFilter}
                  allowClear
                  className="h-11 rounded-xl"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Status OCR</label>
                {(() => {
                  const counts = receipts.reduce(
                    (acc, r) => {
                      const src = (r as any).ocr_source as string | null | undefined;
                      const st = (r as any).ocr_status as string | null | undefined;
                      if (st === "OCR_FAILED") acc.gagal += 1;
                      else if (src === "TESSERACT" || src === "9ROUTER" || src === "LOVABLE_AI" || src === "GEMINI_LR") acc.sudah += 1;
                      else acc.belum += 1;
                      return acc;
                    },
                    { sudah: 0, belum: 0, gagal: 0 }
                  );
                  const options = [
                    { value: "all", label: "Semua Data", count: receipts.length },
                    { value: "sudah", label: "Sudah di OCR", count: counts.sudah },
                    { value: "belum", label: "Belum di OCR", count: counts.belum },
                    { value: "gagal", label: "Gagal di OCR", count: counts.gagal },
                  ];
                  const active = options.find((o) => o.value === ocrFilter) || options[0];
                  return (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          className="group flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-border bg-secondary/60 px-3 text-sm text-foreground transition-colors hover:border-primary/40 focus:outline-none focus:ring-2 focus:ring-ring"
                        >
                          <span className="truncate font-medium">{active.label}</span>
                          <span className="flex items-center gap-2 shrink-0">
                            <span className="font-mono text-xs font-semibold text-muted-foreground tabular-nums">
                              {active.count}
                            </span>
                            <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform duration-200 group-data-[state=open]:rotate-180" />
                          </span>
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="start"
                        className="w-[var(--radix-dropdown-menu-trigger-width)] min-w-[220px] p-1.5 bg-popover border-border"
                      >
                        {options.map((opt) => {
                          const isSelected = active.value === opt.value;
                          return (
                            <DropdownMenuItem
                              key={opt.value}
                              onClick={() => setOcrFilter(opt.value)}
                              className={`flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-sm cursor-pointer ${
                                isSelected
                                  ? "bg-primary/15 text-primary font-semibold focus:bg-primary/20 focus:text-primary"
                                  : "text-foreground"
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <span className="w-4 h-4 flex items-center justify-center shrink-0">
                                  {isSelected && <Check className="w-3.5 h-3.5" />}
                                </span>
                                <span className="truncate">{opt.label}</span>
                              </span>
                              <span
                                className={`font-mono text-xs tabular-nums text-right min-w-[28px] shrink-0 ${
                                  isSelected ? "text-primary font-bold" : "text-muted-foreground"
                                }`}
                              >
                                {opt.count}
                              </span>
                            </DropdownMenuItem>
                          );
                        })}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  );
                })()}
              </div>
            </div>
          </CardContent>
        </Card>
        </motion.div>

        {/* Data List */}
        <Card className="bg-card border-border/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:shadow-none">
          <CardHeader className="p-4 pb-3 md:pb-4 border-b border-border">
            <div className="flex flex-col gap-2">
              {/* Baris 1: Judul + Refresh + OCR + Hapus */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex items-center justify-center w-7 h-7 md:w-8 md:h-8 rounded-lg bg-primary/10 shrink-0">
                    <FileText className="w-4 h-4 text-primary" />
                  </div>
                  <CardTitle className="text-sm md:text-base font-semibold text-foreground truncate">
                    Daftar Resi{" "}
                    <span className="text-muted-foreground font-normal text-xs md:text-sm tabular-nums">
                      ({ocrFilter !== "all" || hideDuplicates ? `${sortedReceipts.length} / ${receipts.length}` : receipts.length})
                    </span>
                  </CardTitle>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {/* Refresh */}
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 px-2.5 text-xs border-border text-foreground/85 hover:bg-secondary transition-colors"
                    onClick={async () => { setRefreshing(true); await fetchReceipts(); setRefreshing(false); }}
                    disabled={refreshing}
                    title="Refresh"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
                    <span className="hidden sm:inline ml-1.5">Refresh</span>
                  </Button>
                  {/* Cocokkan Pending dengan Transaksi Masuk */}
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 px-3 text-xs border-primary/35 text-primary hover:bg-primary/10 transition-colors gap-1.5 rounded-xl font-medium"
                    onClick={() => navigate(`/admin/cocokkan-pending${dateFilter ? `?date=${dateFilter}` : ""}`)}
                    title="Buka halaman pencocokan resi Pending dengan Transaksi Masuk"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Cocokkan</span>
                  </Button>
                  {/* OCR Semua dropdown */}
                  <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="group h-9 px-3 text-xs border-border text-foreground/90 hover:bg-secondary transition-colors gap-1.5 rounded-xl"
                      disabled={ocrAllRunning || receipts.length === 0}
                    >
                      {ocrAllRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ScanSearch className="w-3.5 h-3.5" />}
                      <span className="hidden sm:inline">Proses OCR</span>
                      <ChevronDown className="w-3 h-3 opacity-60 transition-transform duration-200 group-data-[state=open]:rotate-180" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="bg-popover border-border text-popover-foreground w-64">
                    <DropdownMenuLabel className="text-[11px] text-muted-foreground font-semibold px-2.5 py-1.5">
                      Pilih Mode OCR
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator className="bg-border" />
                    <DropdownMenuItem
                      className="text-xs gap-2.5 cursor-pointer py-2 focus:bg-accent"
                      onClick={handleOcrAll}
                    >
                      <ScanSearch className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <div>
                        <p className="font-semibold text-foreground">OCR Semua Pending</p>
                        <p className="text-[11px] text-muted-foreground">Proses ulang semua resi pending</p>
                      </div>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="text-xs gap-2.5 cursor-pointer py-2 focus:bg-accent"
                      onClick={handleOcrAllTesseract}
                    >
                      <ScanSearch className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <div>
                        <p className="font-semibold text-foreground">Ulang via Tesseract</p>
                        <p className="text-[11px] text-muted-foreground">Khusus Tesseract tanpa bantuan AI</p>
                      </div>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="text-xs gap-2.5 cursor-pointer py-2 focus:bg-accent"
                      onClick={handleOcrUnprocessed}
                    >
                      <ScanSearch className="w-4 h-4 text-muted-foreground shrink-0" />
                      <div>
                        <p className="font-semibold text-foreground">Belum di-OCR</p>
                        <p className="text-[11px] text-muted-foreground">Proses resi yang belum terbaca saja</p>
                      </div>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator className="bg-border" />
                    <DropdownMenuItem
                      className="text-xs gap-2.5 cursor-pointer py-2 focus:bg-accent"
                      onClick={handleOcrRetryAi}
                    >
                      <ScanSearch className="w-4 h-4 text-primary shrink-0" />
                      <div>
                        <p className="font-semibold text-foreground">Ulang Data AI</p>
                        <p className="text-[11px] text-muted-foreground">Proses ulang yang sebelumnya pakai AI</p>
                      </div>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="text-xs gap-2.5 cursor-pointer py-2 focus:bg-accent"
                      onClick={handleOcrRetryTesseract}
                    >
                      <ScanSearch className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <div>
                        <p className="font-semibold text-foreground">Ulang Data Tesseract</p>
                        <p className="text-[11px] text-muted-foreground">Proses ulang hasil dari Tesseract</p>
                      </div>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                {/* Export PDF dropdown */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="group h-9 px-3 text-xs border-primary/35 text-primary hover:bg-primary/10 transition-colors gap-1.5 rounded-xl"
                      disabled={exportingPdf !== null}
                    >
                      {exportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                      <span className="hidden sm:inline">Export</span>
                      <ChevronDown className="w-3 h-3 opacity-60 transition-transform duration-200 group-data-[state=open]:rotate-180" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="bg-popover border-border text-popover-foreground w-60 rounded-xl shadow-lg">
                    <DropdownMenuLabel className="text-xs text-muted-foreground font-normal">
                      Export ke PDF (tanpa duplikat)
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator className="bg-border" />
                    <DropdownMenuItem
                      className="text-xs gap-2.5 cursor-pointer py-2 focus:bg-secondary"
                      onClick={() => handleExportPdf("Pending")}
                      disabled={exportingPdf !== null}
                    >
                      <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                      <div>
                        <p className="font-semibold text-foreground">Export Pending</p>
                        <p className="text-[11px] text-muted-foreground">Resi Pending unik (beda grup = 1)</p>
                      </div>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="text-xs gap-2.5 cursor-pointer py-2 focus:bg-secondary"
                      onClick={() => handleExportPdf("Approved")}
                      disabled={exportingPdf !== null}
                    >
                      <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
                      <div>
                        <p className="font-semibold text-foreground">Export Approved</p>
                        <p className="text-[11px] text-muted-foreground">Resi Approved unik (beda grup = 1)</p>
                      </div>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                {/* Hapus dropdown */}
                {dateFilter && receipts.length > 0 && (() => {
                  const pendingCount = receipts.filter(r => r.status === "Pending").length;
                  const approvedCount = receipts.filter(r => r.status === "Approved").length;
                  return (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="outline"
                          size="sm"
                          className="group h-9 px-3 text-xs border-rose-500/35 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors gap-1.5 rounded-xl"
                          disabled={deletingDay}
                        >
                          {deletingDay ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                          <span className="hidden sm:inline">Hapus</span>
                          <ChevronDown className="w-3 h-3 opacity-60 transition-transform duration-200 group-data-[state=open]:rotate-180" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="bg-popover border-border text-popover-foreground w-56">
                        <DropdownMenuLabel className="text-[11px] text-muted-foreground font-semibold px-2.5 py-1.5">Pilih yang ingin dihapus</DropdownMenuLabel>
                        <DropdownMenuSeparator className="bg-border" />
                        {/* Hapus Hari Ini */}
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <DropdownMenuItem
                              className="text-xs gap-2 cursor-pointer hover:bg-secondary focus:bg-secondary focus:text-foreground"
                              onSelect={e => e.preventDefault()}
                            >
                              <Trash2 className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                              <div>
                                <p className="font-medium text-foreground">Hapus Hari Ini</p>
                                <p className="text-muted-foreground/80">Semua {receipts.length} resi tanggal {dateFilter}</p>
                              </div>
                            </DropdownMenuItem>
                          </AlertDialogTrigger>
                          <AlertDialogContent className="bg-card border-border/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:shadow-none">
                            <AlertDialogHeader>
                              <AlertDialogTitle className="text-foreground">Hapus Semua Resi Tanggal {dateFilter}?</AlertDialogTitle>
                              <AlertDialogDescription className="text-muted-foreground">
                                Semua {receipts.length} resi beserta gambarnya akan dihapus permanen.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel className="bg-transparent border-border text-foreground/85 hover:bg-secondary">Batal</AlertDialogCancel>
                              <AlertDialogAction onClick={deleteAllDay} className="bg-red-600 text-white hover:bg-red-700">Hapus Semua</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                        {/* Hapus Pending */}
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <DropdownMenuItem
                              className="text-xs gap-2 cursor-pointer hover:bg-secondary focus:bg-secondary focus:text-foreground"
                              onSelect={e => e.preventDefault()}
                              disabled={pendingCount === 0}
                            >
                              <Trash2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                              <div>
                                <p className="font-medium text-foreground">Hapus Semua Pending</p>
                                <p className="text-muted-foreground/80">{pendingCount} resi pending</p>
                              </div>
                            </DropdownMenuItem>
                          </AlertDialogTrigger>
                          <AlertDialogContent className="bg-card border-border/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:shadow-none">
                            <AlertDialogHeader>
                              <AlertDialogTitle className="text-foreground">Hapus {pendingCount} Resi Pending?</AlertDialogTitle>
                              <AlertDialogDescription className="text-muted-foreground">
                                Semua resi berstatus Pending pada tanggal {dateFilter} akan dihapus permanen.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel className="bg-transparent border-border text-foreground/85 hover:bg-secondary">Batal</AlertDialogCancel>
                              <AlertDialogAction onClick={deleteAllPending} className="bg-red-600 text-white hover:bg-red-700">Hapus Pending</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                        {/* Hapus Approved */}
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <DropdownMenuItem
                              className="text-xs gap-2 cursor-pointer hover:bg-secondary focus:bg-secondary focus:text-foreground"
                              onSelect={e => e.preventDefault()}
                              disabled={approvedCount === 0}
                            >
                              <Trash2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <div>
                                <p className="font-medium text-foreground">Hapus Semua Approve</p>
                                <p className="text-muted-foreground/80">{approvedCount} resi approved</p>
                              </div>
                            </DropdownMenuItem>
                          </AlertDialogTrigger>
                          <AlertDialogContent className="bg-card border-border/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:shadow-none">
                            <AlertDialogHeader>
                              <AlertDialogTitle className="text-foreground">Hapus {approvedCount} Resi Approved?</AlertDialogTitle>
                              <AlertDialogDescription className="text-muted-foreground">
                                Semua resi berstatus Approved pada tanggal {dateFilter} akan dihapus permanen.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel className="bg-transparent border-border text-foreground/85 hover:bg-secondary">Batal</AlertDialogCancel>
                              <AlertDialogAction onClick={deleteAllApproved} className="bg-red-600 text-white hover:bg-red-700">Hapus Approved</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>

                        {/* Separator + Hapus Resi Duplikat */}
                        <DropdownMenuSeparator className="bg-primary/15" />
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <DropdownMenuItem
                              className="text-xs gap-2 cursor-pointer hover:bg-primary/10 focus:bg-primary/10 focus:text-white"
                              onSelect={e => e.preventDefault()}
                              disabled={deletingDuplicates}
                            >
                              <Copy className="w-3.5 h-3.5 text-primary shrink-0" />
                              <div>
                                <p className="font-medium text-primary">Hapus Resi Duplikat</p>
                                <p className="text-muted-foreground/80">Approved dengan data sama</p>
                              </div>
                            </DropdownMenuItem>
                          </AlertDialogTrigger>
                          <AlertDialogContent className="bg-card border-border/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:shadow-none">
                            <AlertDialogHeader>
                              <AlertDialogTitle className="text-foreground">Hapus Resi Duplikat?</AlertDialogTitle>
                              <AlertDialogDescription className="text-muted-foreground">
                                Resi <b className="text-foreground">Approved</b> yang memiliki kombinasi <b className="text-primary">nama + nomor HP + nominal + jam</b> sama akan dihapus,
                                hanya menyimpan yang <b className="text-foreground">paling lama</b>. Gambar di storage juga ikut dihapus. Resi Pending tidak tersentuh.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Batal</AlertDialogCancel>
                              <AlertDialogAction onClick={deleteDuplicates} className="bg-primary text-primary-foreground hover:bg-primary/90">Hapus Duplikat</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>

                      </DropdownMenuContent>
                    </DropdownMenu>
                  );
                })()}
              </div>
            </div>

            {/* Baris 2: Pilih Cepat + Toggle duplikat + Show All */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Pilih Cepat dropdown */}
              {sortedReceipts.length > 0 && (() => {
                const gagalCount = sortedReceipts.filter(isReceiptOcrFailed).length;
                const belumCount = sortedReceipts.filter((r) => !isReceiptOcrFailed(r) && !isReceiptOcrDone(r)).length;
                const zeroNominalCount = sortedReceipts.filter((r) => !r.nominal || Number(r.nominal) === 0).length;
                const pendingCount = sortedReceipts.filter((r) => r.status === "Pending").length;
                return (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className={`group h-8 text-xs font-medium gap-1.5 transition-colors ${
                          selectedIds.size > 0
                            ? "bg-primary/12 border-primary/40 text-primary hover:bg-primary/20"
                            : "border-border text-foreground/85 hover:bg-secondary"
                        }`}
                      >
                        <ListChecks className="w-3.5 h-3.5" />
                        <span>{selectedIds.size > 0 ? `Dipilih (${selectedIds.size})` : "Pilih Cepat"}</span>
                        <ChevronDown className="w-3 h-3 opacity-60 transition-transform duration-200 group-data-[state=open]:rotate-180" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-60 p-1.5 bg-popover border-border text-popover-foreground rounded-xl shadow-lg">
                      <DropdownMenuLabel className="text-[11px] font-semibold text-muted-foreground px-2.5 py-1">
                        Pilih otomatis (bisa juga Shift + Klik)
                      </DropdownMenuLabel>
                      <DropdownMenuSeparator className="bg-border" />
                      <DropdownMenuItem
                        className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-xs cursor-pointer"
                        onClick={() => selectByPreset(isReceiptOcrFailed, "Gagal OCR")}
                        disabled={gagalCount === 0}
                      >
                        <span className="font-medium text-rose-600 dark:text-rose-400">Semua Gagal OCR</span>
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">{gagalCount}</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-xs cursor-pointer"
                        onClick={() => selectByPreset((r) => !r.nominal || Number(r.nominal) === 0, "Nominal Rp 0")}
                        disabled={zeroNominalCount === 0}
                      >
                        <span className="font-medium text-foreground">Semua Nominal Rp 0</span>
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">{zeroNominalCount}</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-xs cursor-pointer"
                        onClick={() => selectByPreset((r) => !isReceiptOcrFailed(r) && !isReceiptOcrDone(r), "Belum di OCR")}
                        disabled={belumCount === 0}
                      >
                        <span className="font-medium text-foreground">Semua Belum di OCR</span>
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">{belumCount}</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-xs cursor-pointer"
                        onClick={() => selectByPreset((r) => r.status === "Pending", "Pending")}
                        disabled={pendingCount === 0}
                      >
                        <span className="font-medium text-amber-600 dark:text-amber-400">Semua Pending</span>
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">{pendingCount}</span>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator className="bg-border" />
                      <DropdownMenuItem
                        className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-xs cursor-pointer"
                        onClick={toggleSelectAll}
                      >
                        <span className="font-medium text-foreground">
                          {allFilteredSelected ? "Lepas Semua Pilihan" : "Pilih Semua yang Tampil"}
                        </span>
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">{sortedReceipts.length}</span>
                      </DropdownMenuItem>
                      {selectedIds.size > 0 && (
                        <DropdownMenuItem
                          className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs cursor-pointer text-muted-foreground"
                          onClick={() => {
                            setSelectedIds(new Set());
                            lastSelectedIdRef.current = null;
                          }}
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Batal Pilih ({selectedIds.size})</span>
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                );
              })()}
              {/* Toggle Sembunyikan Duplikat */}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setHideDuplicates(prev => !prev)}
                className={`h-8 text-xs font-medium transition-colors ${hideDuplicates ? "bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-500/25" : "border-border text-muted-foreground hover:bg-secondary"}`}
                title={hideDuplicates ? "Tampilkan semua termasuk duplikat" : "Sembunyikan duplikat"}
              >
                {hideDuplicates ? "Unik saja" : "Semua"}
              </Button>
              {/* Show All toggle */}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowAll(prev => !prev)}
                className={`h-8 text-xs transition-colors ${showAll ? "bg-primary/15 border-primary/40 text-primary hover:bg-primary/20" : "border-border text-muted-foreground hover:bg-secondary"}`}
                title={showAll ? "Mode hemat (100 data)" : "Tampilkan semua data hari ini"}
              >
                {showAll ? `Semua (${receipts.length})` : "Load 100"}
              </Button>
              {/* Show All / Collapse toggle */}
              {visibleCount < sortedReceipts.length ? (
                <Button variant="outline" size="sm" className="h-8 text-xs border-primary/30 text-primary hover:bg-primary/10 transition-colors" onClick={() => setVisibleCount(sortedReceipts.length)}>
                  Show All ({sortedReceipts.length})
                </Button>
              ) : sortedReceipts.length > 50 && (
                <Button variant="outline" size="sm" className="h-8 text-xs border-primary/30 text-primary hover:bg-primary/10 transition-colors" onClick={() => setVisibleCount(50)}>
                  Collapse (50)
                </Button>
              )}
              <span className="hidden lg:inline text-[11px] text-muted-foreground ml-auto">
                Tips: tahan <kbd className="px-1.5 py-0.5 rounded bg-secondary border border-border font-mono text-[10px]">Shift</kbd> + klik untuk pilih berurutan
              </span>
            </div>

          </div>
        </CardHeader>
          <CardContent className="p-0">
            {loading ? (
              <div className="p-8 text-center text-muted-foreground">Memuat data...</div>
            ) : receipts.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground">Tidak ada resi untuk tanggal ini</div>
            ) : (
              <>
              <div className="md:hidden">
                <div className="flex items-center gap-2 px-3 py-2.5 border-b border-border">
                  <Checkbox checked={allFilteredSelected} onCheckedChange={toggleSelectAll} className="border-border" />
                  <span className="text-[11px] text-muted-foreground">Pilih semua yang tampil ({sortedReceipts.length})</span>
                </div>
                <div>
                  {sortedReceipts.slice(0, visibleCount).map((r) => <MobileRow key={r.id} r={r} />)}
                </div>
                {visibleCount < sortedReceipts.length && (
                  <div className="text-center py-3 border-t border-border">
                    <Button variant="outline" size="sm" className="text-xs border-border text-foreground/85 hover:bg-secondary" onClick={() => setVisibleCount(c => c + 50)}>
                      Tampilkan 50 lagi ({sortedReceipts.length - visibleCount} sisa)
                    </Button>
                  </div>
                )}
              </div>
      <div className="hidden md:block">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-secondary hover:bg-secondary border-b border-border">
                      <TableHead className="w-10 text-foreground/85">
                        <Checkbox checked={allFilteredSelected} onCheckedChange={toggleSelectAll} className="border-border" title="Pilih semua yang tampil" />
                      </TableHead>
                      <TableHead className="font-semibold text-foreground/85 text-xs uppercase tracking-wide">
                        <button className="flex items-center gap-1 hover:text-primary transition-colors" onClick={togglePhoneSort}>
                          Nama <ArrowUpDown className="w-3 h-3" />
                          {sortByPhone && <span className="text-xs normal-case">({sortByPhone})</span>}
                        </button>
                      </TableHead>
                      <TableHead className="font-semibold text-foreground/85 text-xs uppercase tracking-wide">Nominal</TableHead>
                      <TableHead className="font-semibold text-foreground/85 text-xs uppercase tracking-wide">
                        <button className="flex items-center gap-1 hover:text-primary transition-colors" onClick={toggleJamSort}>
                          Jam <ArrowUpDown className="w-3 h-3" />
                          {sortByJam && <span className="text-xs normal-case">({sortByJam})</span>}
                        </button>
                      </TableHead>
                      <TableHead className="font-semibold text-foreground/85 text-xs uppercase tracking-wide">Tanggal</TableHead>
                      <TableHead className="font-semibold text-foreground/85 text-xs uppercase tracking-wide">Nama Group</TableHead>
                      <TableHead className="font-semibold text-foreground/85 text-xs uppercase tracking-wide">Resi</TableHead>
                      <TableHead className="font-semibold text-foreground/85 text-xs uppercase tracking-wide w-36">Status</TableHead>
                      <TableHead className="font-semibold text-foreground/85 text-xs uppercase tracking-wide w-48">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {displayedReceipts.map((r) => (
                      <TableRow key={r.id} className={`transition-colors border-b border-border hover:bg-secondary/70 ${selectedIds.has(r.id) ? "bg-primary/5 hover:bg-primary/10" : ""}`}>
                        <TableCell>
                          <Checkbox
                            checked={selectedIds.has(r.id)}
                            onClick={(e) => {
                              e.preventDefault();
                              toggleSelect(r.id, e.shiftKey);
                            }}
                            className="border-border"
                          />
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-foreground">{r.nama}</TableCell>
                        <TableCell className="whitespace-nowrap">
                          {ocrProcessing.has(r.id) ? (
                            <span className="flex items-center gap-1 text-primary"><Loader2 className="w-3 h-3 animate-spin" />Membaca...</span>
                          ) : editingNominal === r.id ? (
                            <div className="flex items-center gap-1">
                              <input type="number" className="w-24 px-2 py-1 border rounded bg-secondary text-foreground border-border text-sm" value={editNominalValue} onChange={e => setEditNominalValue(e.target.value)} onKeyDown={e => { if (e.key === "Enter") saveNominal(r.id); if (e.key === "Escape") setEditingNominal(null); }} autoFocus />
                              <Button size="sm" variant="ghost" className="h-6 px-1 hover:bg-secondary" onClick={() => saveNominal(r.id)}><Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /></Button>
                              <Button size="sm" variant="ghost" className="h-6 px-1 hover:bg-secondary" onClick={() => setEditingNominal(null)}><X className="w-3 h-3 text-muted-foreground" /></Button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <button className="hover:underline cursor-pointer flex items-center gap-1 text-foreground font-medium tabular-nums" onClick={() => startEditNominal(r)}>
                                Rp {(r.nominal || 0).toLocaleString("id-ID")} <Pencil className="w-3 h-3 opacity-50" />
                              </button>
                              {r.nominal > 0 && (
                                <button
                                  title="Cari di Transaksi Masuk"
                                  className="text-muted-foreground/80 hover:text-sky-600 dark:text-sky-400 transition-colors"
                                  onClick={() => navigate(`/admin/transactions?q=${r.nominal}&date=${dateFilter}`)}
                                >
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-foreground">{r.jam_transfer}</TableCell>
                        <TableCell className="whitespace-nowrap text-foreground/85">{formatDate(r.created_at)}</TableCell>
        <TableCell className="max-w-[150px] truncate text-foreground/85">
                          {getGroupName(r.keterangan, (r as any).receipt_wa_messages?.[0]?.group_name)}
                        </TableCell>
                        <TableCell>
                          <button 
                            onClick={async () => {
                              const url = await fetchImageUrl(r.id);
                              if (url) setPreviewImage(getImageProxyUrl(url));
                            }} 
                            className="px-2 py-1 rounded bg-secondary/70 hover:bg-secondary border border-border transition-colors text-xs"
                            title="Lihat gambar"
                          >
                            👁️
                          </button>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {getStatusBadge(r.status)}
                            {getOcrBadge(r)}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1 items-center">
                            <Button size="sm" variant="outline" className="h-8 px-2 border-border hover:bg-secondary text-foreground/85" onClick={() => handleReOcr(r)} disabled={ocrProcessing.has(r.id)} title="OCR Ulang">
                              {ocrProcessing.has(r.id) ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="w-3 h-3" />}
                            </Button>
                            {r.status === "Pending" && (
                              <>
                                <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white h-8 px-3 text-xs" onClick={() => updateStatus(r.id, "Approved")}>
                                  <CheckCircle className="w-3 h-3 mr-1" />Approve
                                </Button>
                                <Button size="sm" className="bg-red-600 hover:bg-red-700 text-white h-8 px-3 text-xs" onClick={() => updateStatus(r.id, "Rejected")}>
                                  <XCircle className="w-3 h-3 mr-1" />Reject
                                </Button>
                              </>
                            )}
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button size="sm" variant="outline" className="h-8 px-2 border-red-500/30 text-rose-600 dark:text-rose-400 hover:bg-red-500/10"><Trash2 className="w-3 h-3" /></Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle className="text-foreground">Hapus Resi?</AlertDialogTitle>
                                  <AlertDialogDescription className="text-muted-foreground">Resi dari <strong className="text-white">{r.nama}</strong> sebesar {formatCurrency(r.nominal)} akan dihapus permanen.</AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel className="bg-transparent border-border text-foreground/85 hover:bg-secondary">Batal</AlertDialogCancel>
                                  <AlertDialogAction onClick={() => deleteReceipt(r.id)} className="bg-red-600 text-white hover:bg-red-700">Hapus</AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {visibleCount < sortedReceipts.length && (
                   <div className="text-center py-4 border-t border-border bg-card">
                     <Button variant="outline" size="sm" className="text-xs border-border text-foreground/85 hover:bg-secondary transition-colors" onClick={() => setVisibleCount(c => c + 50)}>
                       Tampilkan 50 lagi ({sortedReceipts.length - visibleCount} sisa)
                     </Button>
                   </div>
                 )}
              </div>
              </div>
              </>
            )}
          </CardContent>
        </Card>
      </main>
      </div>

      {/* Floating Selection Bar */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 animate-in fade-in slide-in-from-bottom-3 duration-200">
          <div className="flex items-center gap-2 sm:gap-2.5 rounded-2xl bg-card/95 border border-primary/25 shadow-xl px-3.5 py-2 backdrop-blur-md">
            {/* Badge count */}
            <div className="flex items-center gap-2 pr-2.5 border-r border-border">
              <div className="min-w-[24px] h-6 px-1.5 rounded-full bg-primary/15 flex items-center justify-center">
                <span className="text-[11px] font-bold text-primary tabular-nums">{selectedIds.size}</span>
              </div>
              <span className="text-xs font-medium text-foreground/85 whitespace-nowrap">dipilih</span>
            </div>
            {/* OCR Button */}
            <Button
              size="sm"
              variant="ghost"
              className="h-8 px-2.5 sm:px-3 text-xs text-foreground/85 hover:text-foreground hover:bg-secondary rounded-xl gap-1.5 transition-all"
              onClick={handleOcrSelected}
              disabled={ocrAllRunning}
            >
              {ocrAllRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" /> : <RotateCcw className="w-3.5 h-3.5 text-primary" />}
              <span className="hidden sm:inline">OCR Pilihan</span>
            </Button>
            {/* Divider */}
            <div className="w-px h-5 bg-border" />
            {/* Delete Button */}
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 px-2.5 sm:px-3 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-500/15 rounded-xl gap-1.5 transition-all font-medium"
                  disabled={bulkDeleting}
                >
                  {bulkDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                  <span>Hapus ({selectedIds.size})</span>
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="bg-card border-border rounded-2xl">
                <AlertDialogHeader>
                  <AlertDialogTitle className="text-foreground">Hapus {selectedIds.size} Resi?</AlertDialogTitle>
                  <AlertDialogDescription className="text-muted-foreground">Semua resi yang dipilih beserta gambarnya akan dihapus permanen.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="rounded-xl bg-transparent border-border text-foreground/85 hover:bg-secondary">Batal</AlertDialogCancel>
                  <AlertDialogAction onClick={bulkDelete} className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90">Hapus Semua</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            {/* Clear selection */}
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 rounded-xl text-muted-foreground hover:text-foreground hover:bg-secondary"
              onClick={() => {
                setSelectedIds(new Set());
                lastSelectedIdRef.current = null;
              }}
              title="Batal pilih"
              aria-label="Batal pilih"
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      )}


      {/* Image Preview Modal */}
      <Dialog open={!!previewImage} onOpenChange={(open) => { if (!open) setPreviewImage(null); }}>
        <DialogContent className="max-w-[95vw] sm:max-w-2xl p-0 overflow-hidden [&>button]:hidden bg-transparent border-none shadow-none">
          <DialogTitle className="sr-only">Preview Resi</DialogTitle>
          <div className="relative bg-secondary rounded-lg border-2 border-border shadow-xl overflow-hidden">
            <button onClick={() => setPreviewImage(null)} className="absolute right-2 top-2 z-50 rounded-full bg-white/90 text-[#0a0e1a] p-2 shadow-lg hover:bg-white transition-colors" aria-label="Close">
              <X className="h-5 w-5" />
            </button>
            {previewImage && <img loading="lazy" src={previewImage} alt="Preview Resi" className="w-full max-h-[80vh] object-contain" />}
          </div>
        </DialogContent>
      </Dialog>

      <LaporanMatchDialog
        open={matchDialogOpen}
        onOpenChange={setMatchDialogOpen}
        pendingReceipts={receipts.filter(r => r.status === "Pending")}
        userId={userId}
        onApproved={fetchReceipts}
      />
    </div>
  );
};

export default AdminDashboard;
