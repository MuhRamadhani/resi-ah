import { useState, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import AdminSidebar from "@/components/AdminSidebar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  AlertTriangle, RefreshCw, Search, X,
  Trash2, Plus, ShieldCheck, Smartphone, Copy, Check, ChevronRight, SendHorizonal,
  Clock, CheckCircle2, Hourglass, Pencil, ArrowDownWideNarrow, ArrowUpNarrowWide, ClipboardList,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogFooter,
  AlertDialogTitle, AlertDialogDescription, AlertDialogAction, AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import ThemeToggle from "@/components/ThemeToggle";
import ThemeCustomizer from "@/components/ThemeCustomizer";
import FullscreenToggle from "@/components/FullscreenToggle";
import { AnimatedNumber, MOTION_EASE, SmoothSegmentedTabs } from "@/components/MotionPrimitives";
import { enrichPaymentEntry } from "@/lib/parsePaymentAccount";

// ─── Types ───────────────────────────────────────────────────
type WlCategory = "500k+" | "<500k";

interface WhitelistEntry {
  id: string;
  phone: string;
  label: string | null;
  category: WlCategory;
  created_at: string;
}

interface PaymentEntry {
  id: string;
  kode: string | null;
  tag_raw: string | null;
  tag_phone: string | null;
  tag_jid: string | null;
  nama: string | null;
  norek: string | null;
  bank: string | null;
  total_get: number | null;
  potget: number | null;
  note: string | null;
  raw_text: string | null;
  group_id: string | null;
  group_name: string | null;
  sender_jid: string | null;
  created_at: string;
  approved_at: string | null;
  approved_msg_id: number | null;
  pending_at?: string | null;
}

type PaymentStatus = "waiting" | "pending" | "approved";

function getEntryStatus(entry: Pick<PaymentEntry, "approved_at" | "pending_at">): PaymentStatus {
  if (entry.approved_at) return "approved";
  if (entry.pending_at) return "pending";
  return "waiting";
}

function toNum(v: number | string | null | undefined): number {
  if (v === null || v === undefined) return 0;
  if (typeof v === "number") return v;
  return parseInt(String(v).replace(/\D/g, ""), 10) || 0;
}

function fmt(n: number) {
  return n.toLocaleString("id-ID");
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

function fmtDateShort(iso: string) {
  return new Date(iso).toLocaleDateString("id-ID", {
    day: "2-digit", month: "short",
  });
}

function groupName(entry: PaymentEntry) {
  const raw = entry.group_name
    || entry.group_id?.replace("@g.us", "").replace("@s.whatsapp.net", "")
    || "";
  if (!raw) return "-";
  // Ambil hanya kode K.AHxxxx, buang sisa nama group (nominal, durasi, tanggal, emoji).
  const code = raw.match(/K\.?\s*AH\s*\d+/i);
  if (!code) return raw;
  return code[0].replace(/\s+/g, "").replace(/^k\.?ah/i, "K.AH");
}

function displayTagMember(entry: PaymentEntry) {
  if (entry.tag_phone) return entry.tag_phone;
  const raw = entry.tag_raw || "";
  const digits = raw.replace(/^@/, "");
  if (/^\d{8,}$/.test(digits)) return "";
  return raw;
}

// ─── Component ───────────────────────────────────────────────
export default function ParsePembayaran() {
  const { toast } = useToast();
  const [entries, setEntries] = useState<PaymentEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [dbCount, setDbCount] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [mobileView, setMobileView] = useState<"payment" | "whitelist">("payment");
  const [deleting, setDeleting] = useState<string | null>(null);
  const [approving, setApproving] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [copiedPhone, setCopiedPhone] = useState<string | null>(null);
  const [copiedGroup, setCopiedGroup] = useState<string | null>(null);
  const [copiedRaw, setCopiedRaw] = useState<string | null>(null);
  const [rawModalEntry, setRawModalEntry] = useState<PaymentEntry | null>(null);
  const [mobileExpanded, setMobileExpanded] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  // Edit nama, no. rek, note di dalam modal Detail.
  const [editId, setEditId] = useState<string | null>(null);
  const [editNama, setEditNama] = useState("");
  const [editNorek, setEditNorek] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [quickWlAdding, setQuickWlAdding] = useState<string | null>(null);
  // Sort berdasarkan total_get. null = urutan default (terbaru dulu).
  const [sortTotal, setSortTotal] = useState<"desc" | "asc" | null>(null);
  // Sort berdasarkan status: null = semua, "waiting" = Menunggu dulu, "pending" = Pending dulu, "approved" = Approved dulu.
  const [sortStatus, setSortStatus] = useState<PaymentStatus | null>(null);
  const [deletingApproved, setDeletingApproved] = useState(false);
  const [copiedBulk, setCopiedBulk] = useState(false);
  // Konfirmasi hapus: { ids, label } — null berarti dialog tertutup
  const [confirmDel, setConfirmDel] = useState<{ ids: string[]; label: string } | null>(null);

  // Whitelist state
  const [whitelist, setWhitelist] = useState<WhitelistEntry[]>([]);
  const [wlLoading, setWlLoading] = useState(false);

  // Note whitelist toggle state
  const NOTE_KEYWORDS = ["Potlun", "Opslun", "🆑"] as const;
  type NoteKeyword = typeof NOTE_KEYWORDS[number];
  const [noteWl, setNoteWl] = useState<Record<NoteKeyword, boolean>>({ Potlun: false, Opslun: false, "🆑": false });
  const [noteWlLoading, setNoteWlLoading] = useState(false);
  const [wlPhone, setWlPhone] = useState("");
  const [wlLabel, setWlLabel] = useState("");
  const [wlCategory, setWlCategory] = useState<WlCategory>("500k+");
  const [wlAdding, setWlAdding] = useState(false);
  const [wlDeleting, setWlDeleting] = useState<string | null>(null);
  // Edit inline whitelist: id yang sedang diedit + draft nilainya.
  const [wlEditId, setWlEditId] = useState<string | null>(null);
  const [wlEditPhone, setWlEditPhone] = useState("");
  const [wlEditLabel, setWlEditLabel] = useState("");
  const [wlEditCategory, setWlEditCategory] = useState<WlCategory>("500k+");
  const [wlSaving, setWlSaving] = useState(false);
  const [wlSearch, setWlSearch] = useState("");

  const filteredWhitelist = (() => {
    const q = wlSearch.trim().toLowerCase();
    if (!q) return whitelist;
    const qDigits = q.replace(/\D/g, "");
    const qDigitsNorm = qDigits.startsWith("0") ? `62${qDigits.slice(1)}` : qDigits;
    const qDigitsLocal = qDigits.startsWith("62") ? `0${qDigits.slice(2)}` : qDigits;
    return whitelist.filter(w => {
      const labelMatch = (w.label || "").toLowerCase().includes(q);
      const phoneRaw = (w.phone || "").toLowerCase();
      const phoneDigits = phoneRaw.replace(/\D/g, "");
      const phoneMatch =
        phoneRaw.includes(q) ||
        (qDigits.length > 0 && (
          phoneDigits.includes(qDigits) ||
          phoneDigits.includes(qDigitsNorm) ||
          phoneDigits.includes(qDigitsLocal)
        ));
      return labelMatch || phoneMatch;
    });
  })();

  const fetchEntries = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    const { data, error, count } = await supabase
      .from("payment_entries")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) {
      setFetchError(`${error.code}: ${error.message}${error.hint ? ` (${error.hint})` : ""}`);
    } else {
      setEntries(((data ?? []) as PaymentEntry[]).map(enrichPaymentEntry));
      setDbCount(count ?? 0);
    }
    setLoading(false);
  }, []);

  useEffect(() => { fetchEntries(); }, [fetchEntries]);

  const fetchWhitelist = useCallback(async () => {
    setWlLoading(true);
    const { data } = await supabase
      .from("payment_whitelist")
      .select("*")
      .order("label", { ascending: true, nullsFirst: false });    // Urut abjad nama (A-Z). Yang tanpa label ditaruh paling bawah,
    // diurut pakai nomornya biar tetap konsisten.
    const sorted = ((data ?? []) as WhitelistEntry[]).sort((a, b) => {
      const la = (a.label || "").trim();
      const lb = (b.label || "").trim();
      if (!la && !lb) return a.phone.localeCompare(b.phone);
      if (!la) return 1;
      if (!lb) return -1;
      return la.localeCompare(lb, "id", { sensitivity: "base" });
    });
    setWhitelist(sorted);
    setWlLoading(false);
  }, []);

  useEffect(() => { fetchWhitelist(); }, [fetchWhitelist]);

  // Fetch note whitelist enabled state
  const fetchNoteWl = useCallback(async () => {
    const { data } = await supabase.from("payment_note_whitelist").select("keyword,enabled");
    if (data) {
      const next = { Potlun: false, Opslun: false, "🆑": false } as Record<NoteKeyword, boolean>;
      for (const row of data as { keyword: string; enabled: boolean }[]) {
        if (row.keyword in next) next[row.keyword as NoteKeyword] = row.enabled;
      }
      setNoteWl(next);
    }
  }, []);

  useEffect(() => { fetchNoteWl(); }, [fetchNoteWl]);

  const handleNoteToggle = async (keyword: NoteKeyword) => {
    const newVal = !noteWl[keyword];
    setNoteWl(prev => ({ ...prev, [keyword]: newVal }));
    setNoteWlLoading(true);
    await supabase.from("payment_note_whitelist").update({ enabled: newVal }).eq("keyword", keyword);
    setNoteWlLoading(false);
  };

  const handleWlAdd = async () => {
    const phone = wlPhone.trim().replace(/\s/g, "");
    if (!phone) return;
    setWlAdding(true);
    const { error } = await supabase
      .from("payment_whitelist")
      .insert({ phone, label: wlLabel.trim() || null, category: wlCategory });
    if (!error) {
      setWlPhone("");
      setWlLabel("");
      setWlCategory("500k+");
      await fetchWhitelist();
    }
    setWlAdding(false);
  };

  const startWlEdit = (w: WhitelistEntry) => {
    setWlEditId(w.id);
    setWlEditPhone(w.phone);
    setWlEditLabel(w.label || "");
    setWlEditCategory(w.category || "500k+");
  };

  const cancelWlEdit = () => {
    setWlEditId(null);
    setWlEditPhone("");
    setWlEditLabel("");
    setWlEditCategory("500k+");
  };

  const handleWlSave = async () => {
    if (!wlEditId) return;
    const phone = wlEditPhone.trim().replace(/\s/g, "");
    if (!phone) return;
    const label = wlEditLabel.trim() || null;
    setWlSaving(true);
    const { error } = await supabase
      .from("payment_whitelist")
      .update({ phone, label, category: wlEditCategory })
      .eq("id", wlEditId);
    if (error) {
      toast({ title: "Gagal menyimpan", description: error.message, variant: "destructive" });
    } else {
      cancelWlEdit();
      // Refetch supaya urutan abjad ikut menyesuaikan kalau label berubah.
      await fetchWhitelist();
      toast({ title: "Whitelist diperbarui" });
    }
    setWlSaving(false);
  };

  const handleWlDelete = async (id: string) => {
    setWlDeleting(id);
    await supabase.from("payment_whitelist").delete().eq("id", id);
    setWhitelist(prev => prev.filter(w => w.id !== id));
    setWlDeleting(null);
  };

  // Realtime subscription — refetch di-debounce 1.5 detik.
  // wa-webhook insert payment satu-satu dalam loop, jadi 1 pesan berisi 50
  // baris = 50 event = 50 full refetch per tab. Di-debounce jadi 1 refetch
  // setelah event terakhir. Tampilan tetap update otomatis seperti biasa.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const channel = supabase
      .channel("payment_entries_realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "payment_entries" }, () => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => { timer = null; fetchEntries(); }, 1500);
      })
      .subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [fetchEntries]);

  const searched = entries.filter(e => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      e.kode?.toLowerCase().includes(q) ||
      e.nama?.toLowerCase().includes(q) ||
      e.tag_raw?.toLowerCase().includes(q) ||
      e.tag_phone?.includes(q) ||
      e.norek?.includes(q) ||
      e.bank?.toLowerCase().includes(q)
    );
  });

  // Sort by total_get dan/atau status.
  const filtered = (() => {
    const result = [...searched];
    // Terapkan sort status dulu
    if (sortStatus) {
      const rank = (s: PaymentStatus) => {
        if (sortStatus === "waiting") return s === "waiting" ? 0 : s === "pending" ? 1 : 2;
        if (sortStatus === "pending") return s === "pending" ? 0 : s === "waiting" ? 1 : 2;
        return s === "approved" ? 0 : s === "pending" ? 1 : 2;
      };
      result.sort((a, b) => rank(getEntryStatus(a)) - rank(getEntryStatus(b)));
    }
    // Terapkan sort total_get jika aktif
    if (sortTotal) {
      result.sort((a, b) => {
        const diff = toNum(a.total_get) - toNum(b.total_get);
        return sortTotal === "asc" ? diff : -diff;
      });
    }
    return result;
  })();

  const handleDelete = (entry: PaymentEntry) => {
    setConfirmDel({
      ids: [entry.id],
      label: `${groupName(entry)} · ${entry.nama || "tanpa nama"}`,
    });
  };

  // Eksekusi hapus — dipakai baik untuk satuan maupun bulk.
  const runDelete = async (ids: string[]) => {
    if (ids.length === 0) return;
    const single = ids.length === 1;
    single ? setDeleting(ids[0]) : setBulkDeleting(true);
    const { error } = await supabase.from("payment_entries").delete().in("id", ids);
    if (error) {
      toast({ title: "Gagal menghapus", description: error.message, variant: "destructive" });
    } else {
      const idSet = new Set(ids);
      setEntries(prev => prev.filter(e => !idSet.has(e.id)));
      setSelected(prev => {
        const next = new Set(prev);
        for (const id of ids) next.delete(id);
        return next;
      });
      toast({ title: single ? "Entri dihapus" : `${ids.length} entri dihapus` });
    }
    single ? setDeleting(null) : setBulkDeleting(false);
    setConfirmDel(null);
  };

  const handleBulkDelete = () => {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    setConfirmDel({ ids, label: `${ids.length} entri payment` });
  };

  const handleDeleteAllApproved = () => {
    const approvedIds = entries.filter(e => !!e.approved_at).map(e => e.id);
    if (approvedIds.length === 0) {
      toast({ title: "Tidak ada entri Approved", description: "Belum ada entri yang disetujui.", variant: "destructive" });
      return;
    }
    setConfirmDel({ ids: approvedIds, label: `${approvedIds.length} entri Approved` });
  };

  // Copy teks asli semua entri yang dicentang, berurutan sesuai tampilan
  // (ikut sort/filter yang aktif), dipisah baris kosong antar entri.
  const handleBulkCopy = async () => {
    const picked = filtered.filter(e => selected.has(e.id) && e.raw_text?.trim());
    if (picked.length === 0) {
      toast({ title: "Tidak ada teks asli", description: "Entri yang dipilih tidak punya teks asli.", variant: "destructive" });
      return;
    }
    const text = picked.map(e => e.raw_text!.trim()).join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBulk(true);
      setTimeout(() => setCopiedBulk(false), 1800);
      toast({ title: `${picked.length} teks asli tercopy` });
    } catch {
      toast({ title: "Gagal copy ke clipboard", variant: "destructive" });
    }
  };

  const toggleSelect = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const allSelected = filtered.length > 0 && filtered.every(e => selected.has(e.id));

  const toggleSelectAll = () => {
    setSelected(allSelected ? new Set() : new Set(filtered.map(e => e.id)));
  };

  const handleApprove = async (entry: PaymentEntry) => {
    setApproving(entry.id);
    try {
      const { data, error } = await supabase.functions.invoke("approve-payment", {
        body: { entry_id: entry.id },
      });
      if (error) {
        toast({ title: "Gagal kirim Approved", description: error.message, variant: "destructive" });
      } else {
        // Pesan terkirim — tandai Approved langsung tanpa menunggu refetch.
        const now = data?.approved_at ?? new Date().toISOString();
        const msgId = data?.approved_msg_id ?? entry.approved_msg_id ?? null;
        setEntries(prev => prev.map(e => e.id === entry.id ? { ...e, approved_at: now, approved_msg_id: msgId, pending_at: null } : e));
        setRawModalEntry(prev => prev && prev.id === entry.id ? { ...prev, approved_at: now, approved_msg_id: msgId, pending_at: null } : prev);
        toast({ title: "Pesan Approved terkirim", description: groupName(entry) });
      }
    } catch (e) {
      toast({ title: "Gagal kirim Approved", description: String(e), variant: "destructive" });
    }
    setApproving(null);
  };

  const handlePending = async (entry: PaymentEntry) => {
    setPendingAction(entry.id);
    try {
      const { data, error } = await supabase.functions.invoke("pending-payment", {
        body: { entry_id: entry.id },
      });
      if (error || !data?.success) {
        toast({
          title: "Gagal ubah ke Pending",
          description: error?.message || data?.error || "Terjadi kesalahan",
          variant: "destructive",
        });
      } else {
        const pendingAt = data.pending_at ?? new Date().toISOString();
        setEntries(prev => prev.map(e =>
          e.id === entry.id
            ? { ...e, approved_at: null, approved_msg_id: null, pending_at: pendingAt }
            : e
        ));
        setRawModalEntry(prev =>
          prev && prev.id === entry.id
            ? { ...prev, approved_at: null, approved_msg_id: null, pending_at: pendingAt }
            : prev
        );
        if (data.warning) {
          toast({
            title: data.revoked ? "Diubah ke Pending (ada catatan)" : "Status Pending (ada catatan)",
            description: data.warning,
          });
        } else if (data.revoked) {
          toast({
            title: "Diubah ke Pending & Approved dihapus",
            description: `${groupName(entry)} · React ⌛ terkirim`,
          });
        } else {
          toast({
            title: "Status Pending & react ⌛ terkirim",
            description: groupName(entry),
          });
        }
      }
    } catch (e) {
      toast({ title: "Gagal ubah ke Pending", description: String(e), variant: "destructive" });
    }
    setPendingAction(null);
  };

  const startEdit = (entry: PaymentEntry) => {
    setEditId(entry.id);
    setEditNama(entry.nama || "");
    setEditNorek(entry.norek || "");
    setEditNote(entry.note || "");
  };

  const cancelEdit = () => {
    setEditId(null);
    setEditNama("");
    setEditNorek("");
    setEditNote("");
  };

  const normalizePhoneLocal = (p: string | null | undefined) => {
    const d = (p || "").split("@")[0].replace(/\D/g, "");
    if (!d) return "";
    return d.startsWith("62") ? "0" + d.slice(2) : d;
  };

  const findWhitelistMatch = (phone: string | null | undefined) => {
    const norm = normalizePhoneLocal(phone);
    if (!norm) return null;
    return whitelist.find((w) => normalizePhoneLocal(w.phone) === norm) || null;
  };

  const handleQuickWhitelist = async (entry: PaymentEntry, category: WlCategory) => {
    const phone = normalizePhoneLocal(entry.tag_phone);
    if (!phone) {
      toast({
        title: "Nomor HP tidak tersedia",
        description: "Entri ini belum memiliki nomor tag member untuk dimasukkan ke whitelist.",
        variant: "destructive",
      });
      return;
    }
    const existing = findWhitelistMatch(phone);
    if (existing) {
      toast({
        title: "Sudah ada di Whitelist",
        description: `${existing.label || phone} (${existing.category})`,
      });
      return;
    }
    setQuickWlAdding(`${entry.id}:${category}`);
    const label = entry.nama?.trim() || null;
    const { error } = await supabase
      .from("payment_whitelist")
      .insert({ phone, label, category });
    if (error) {
      toast({
        title: "Gagal menambahkan ke whitelist",
        description: error.message,
        variant: "destructive",
      });
    } else {
      await fetchWhitelist();
      toast({
        title: "Berhasil masuk Whitelist",
        description: `${label || phone} (${phone}) | Kategori ${category}`,
      });
    }
    setQuickWlAdding(null);
  };

  // Simpan Nama, No. Rek, dan Note dari dalam modal Detail.
  const handleEditSave = async () => {
    if (!editId) return;
    const entry = entries.find(e => e.id === editId);
    const nextNama = editNama.trim();
    const nextNorek = editNorek.trim();
    const nextNote = editNote.trim();
    const prevNama = (entry?.nama || "").trim();
    const prevNorek = (entry?.norek || "").trim();
    const namaOrNorekChanged = nextNama !== prevNama || nextNorek !== prevNorek;

    setEditSaving(true);
    try {
      const { data, error } = await supabase.functions.invoke("edit-payment", {
        body: {
          entry_id: editId,
          tag_phone: entry?.tag_phone || "",
          note: nextNote,
          nama: nextNama,
          norek: nextNorek,
        },
      });
      if (error) {
        toast({ title: "Gagal menyimpan", description: error.message, variant: "destructive" });
      } else {
        // Fallback update langsung jika fungsi server versi lama belum menyimpan nama/norek
        let namaNorekWarning: string | null = null;
        const updatedFields = (data as { updated_fields?: string[] } | null)?.updated_fields;
        const handledByServer =
          Array.isArray(updatedFields) &&
          updatedFields.includes("nama") &&
          updatedFields.includes("norek");
        if (namaOrNorekChanged && !handledByServer) {
          const { data: updatedRows, error: directErr } = await supabase
            .from("payment_entries")
            .update({ nama: nextNama || null, norek: nextNorek || null })
            .eq("id", editId)
            .select("id");
          if (directErr || !updatedRows || updatedRows.length === 0) {
            namaNorekWarning = "Note tersimpan. Perubahan Nama/No. Rek membutuhkan deploy ulang fungsi edit-payment atau izin UPDATE RLS.";
          }
        }

        const act = data?.action as "none" | "revoked" | "approved" | undefined;
        const nextApprovedAt = act === "revoked" ? null
          : act === "approved" ? new Date().toISOString()
          : entry?.approved_at ?? null;

        const patchEntry = (e: PaymentEntry): PaymentEntry => e.id === editId ? {
          ...e,
          nama: nextNama || null,
          norek: nextNorek || null,
          note: nextNote || null,
          approved_at: nextApprovedAt,
          ...(act === "approved" ? { pending_at: null } : {}),
          ...(act === "revoked" ? { approved_msg_id: null } : {}),
        } : e;

        setEntries(prev => prev.map(patchEntry));
        setRawModalEntry(prev => prev && prev.id === editId ? patchEntry(prev) : prev);
        cancelEdit();

        if (data?.warning || namaNorekWarning) {
          toast({
            title: "Tersimpan dengan catatan",
            description: data?.warning || namaNorekWarning || undefined,
            variant: "destructive",
          });
        } else {
          toast({
            title: act === "revoked" ? "Approved dibatalkan & pesan dihapus"
              : act === "approved" ? "Lolos whitelist, Approved terkirim"
              : "Perubahan tersimpan",
            description: entry ? groupName(entry) : undefined,
          });
        }
      }
    } catch (e) {
      toast({ title: "Gagal menyimpan", description: String(e), variant: "destructive" });
    }
    setEditSaving(false);
  };

  useEffect(() => {
    if (!rawModalEntry) {
      cancelEdit();
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setRawModalEntry(null);
        cancelEdit();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [rawModalEntry]);

  const handleCopyRaw = async (entryId: string, rawText: string) => {
    try {
      await navigator.clipboard.writeText(rawText);
      setCopiedRaw(entryId);
      setTimeout(() => setCopiedRaw((cur) => (cur === entryId ? null : cur)), 1600);
      toast({ title: "Teks asli disalin" });
    } catch {
      toast({ title: "Gagal menyalin teks", variant: "destructive" });
    }
  };

  const totalNominal = filtered.reduce((s, e) => s + toNum(e.total_get), 0);

  return (
    <div className="flex h-screen bg-background text-foreground overflow-hidden">
      <AdminSidebar />

      <div className="flex-1 flex flex-col lg:ml-56 overflow-hidden">
        {/* Mobile header (unified style) */}
        <header className="lg:hidden flex items-center justify-between gap-3 px-4 h-14 bg-card border-b border-border/80 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shrink-0 shadow-sm shadow-primary/20">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-bold text-[15px] text-foreground truncate leading-tight">Payment</h1>
              <p className="text-[11px] text-muted-foreground truncate leading-tight mt-0.5">Pembayaran &amp; Whitelist WA</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              variant="outline"
              size="icon"
              className="w-9 h-9 rounded-xl border-border bg-secondary/75 hover:bg-secondary text-foreground"
              onClick={fetchEntries}
              disabled={loading}
              aria-label="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
            <ThemeCustomizer />
            <FullscreenToggle />
            <ThemeToggle />
          </div>
        </header>

        {/* Mobile docked 50/50 Payment | Whitelist switcher (outside scroll container so nothing clips behind it) */}
        <div className="lg:hidden shrink-0 px-3.5 py-2 bg-card border-b border-border">
          <SmoothSegmentedTabs
            layoutId="payment-mobile-view-tab"
            value={mobileView}
            onChange={(v) => setMobileView(v as "payment" | "whitelist")}
            fullWidth
            size="md"
            options={[
              { value: "payment", label: "Payment", count: filtered.length },
              { value: "whitelist", label: "Whitelist", count: whitelist.length, accent: "success" },
            ]}
          />
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 pb-28 lg:p-6 lg:pb-6 space-y-3.5 lg:space-y-4">
          {/* Header (desktop) */}
          <div className="hidden lg:flex items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-foreground tracking-tight">Payment</h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                Data pembayaran yang dikirim admin via WhatsApp, di-parse otomatis.
              </p>
            </div>
            <motion.div whileHover={{ y: -1 }} whileTap={{ scale: 0.96 }}>
              <Button
                variant="outline"
                size="sm"
                className="border-border bg-card hover:bg-secondary text-foreground gap-1.5 rounded-xl h-10 px-4"
                onClick={fetchEntries}
                disabled={loading}
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </Button>
            </motion.div>
          </div>

          {/* Summary bar */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-3">
            {[
              { label: "Total Entri", value: filtered.length, isMoney: false, color: "text-foreground" },
              { label: "Menunggu", value: filtered.filter(e => getEntryStatus(e) === "waiting").length, isMoney: false, color: "text-slate-600 dark:text-slate-300" },
              { label: "Pending", value: filtered.filter(e => getEntryStatus(e) === "pending").length, isMoney: false, color: "text-amber-600 dark:text-amber-400" },
              { label: "Approved", value: filtered.filter(e => getEntryStatus(e) === "approved").length, isMoney: false, color: "text-emerald-600 dark:text-emerald-400" },
              { label: "Total Nominal", value: totalNominal, isMoney: true, color: "text-primary" },
            ].map((s, idx) => (
              <motion.div
                key={s.label}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: idx * 0.04, ease: MOTION_EASE }}
                whileHover={{ y: -2 }}
                className="bg-card border border-border rounded-xl px-4 py-3 shadow-sm hover:border-primary/30 transition-colors"
              >
                <div className="text-[11px] font-medium text-muted-foreground mb-1">{s.label}</div>
                <div className={`font-mono text-lg font-bold tabular-nums leading-tight truncate ${s.color}`}>
                  {s.isMoney ? `Rp ${fmt(s.value)}` : <AnimatedNumber value={s.value} />}
                </div>
              </motion.div>
            ))}
          </div>

          {/* Search */}
          <div className={`relative ${mobileView === "whitelist" ? "hidden lg:block" : "block"}`}>
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Cari kode, nama, bank, no. rek..."
              className="pl-10 bg-card border-border/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:shadow-none text-foreground placeholder:text-muted-foreground/70 focus-visible:ring-primary h-10 rounded-xl"
            />
          </div>

          {/* Fetch error */}
          {fetchError && (
            <div className="bg-destructive/10 border border-destructive/30 rounded-xl px-4 py-3 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-destructive shrink-0" />
              <p className="text-sm text-destructive">Gagal memuat data: <code className="text-xs font-mono">{fetchError}</code></p>
            </div>
          )}

          {/* ─── Main layout: cards kiri, whitelist kanan (desktop) / tabbed (mobile) ── */}
          <div className="flex flex-col lg:flex-row gap-4 items-start">

            {/* ── Payment cards ── */}
            <div className={`flex-1 min-w-0 w-full space-y-2 ${mobileView === "whitelist" ? "hidden lg:block" : "block"}`}>
              {/* Bulk action bar */}
              {!loading && filtered.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 bg-card border border-border/80 rounded-xl px-3 py-2.5 shadow-sm">
                  <label className="flex items-center gap-2 cursor-pointer select-none min-h-[32px]">
                    <Checkbox
                      checked={allSelected}
                      onCheckedChange={toggleSelectAll}
                      className="border-border data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                    />
                    <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
                      {selected.size > 0 ? `${selected.size} dipilih` : "Pilih semua"}
                    </span>
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {/* Sort Total Get: off → desc → asc → off */}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setSortTotal(prev =>
                        prev === null ? "desc" : prev === "desc" ? "asc" : null
                      )}
                      className={`h-8 px-2.5 gap-1.5 text-xs rounded-lg ${
                        sortTotal
                          ? "bg-primary/12 text-primary hover:bg-primary/20"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                      title="Urutkan berdasarkan Total Get"
                    >
                      {sortTotal === "asc"
                        ? <ArrowUpNarrowWide className="w-3.5 h-3.5" />
                        : <ArrowDownWideNarrow className="w-3.5 h-3.5" />}
                      Total
                      {sortTotal && (
                        <span className="text-[10px] opacity-80">
                          {sortTotal === "desc" ? "terbesar" : "terkecil"}
                        </span>
                      )}
                    </Button>

                    {/* Sort Status: off → menunggu dulu → pending dulu → approved dulu → off */}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setSortStatus(prev =>
                        prev === null ? "waiting" : prev === "waiting" ? "pending" : prev === "pending" ? "approved" : null
                      )}
                      className={`h-8 px-2.5 gap-1.5 text-xs rounded-lg ${
                        sortStatus === "waiting"
                          ? "bg-slate-500/15 text-slate-700 dark:text-slate-200 hover:bg-slate-500/25"
                          : sortStatus === "pending"
                          ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25"
                          : sortStatus === "approved"
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                      title="Urutkan berdasarkan Status (Menunggu / Pending / Approved)"
                    >
                      {sortStatus === "approved"
                        ? <CheckCircle2 className="w-3.5 h-3.5" />
                        : sortStatus === "pending"
                        ? <Hourglass className="w-3.5 h-3.5" />
                        : <Clock className="w-3.5 h-3.5" />}
                      {sortStatus === "waiting" ? "Menunggu" : sortStatus === "pending" ? "Pending" : sortStatus === "approved" ? "Approved" : "Status"}
                      {sortStatus && (
                        <span className="text-[10px] opacity-70">dulu</span>
                      )}
                    </Button>

                    {/* Delete All Approved */}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={handleDeleteAllApproved}
                      disabled={deletingApproved}
                      className="h-8 px-2.5 gap-1.5 text-xs rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                      title="Hapus semua entri yang sudah Approved"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus Approved
                    </Button>

                    {selected.size > 0 && (
                      <>
                        <Button
                          size="sm"
                          onClick={handleBulkCopy}
                          className="bg-primary hover:bg-primary/90 text-primary-foreground h-7 px-2.5 gap-1.5 text-xs"
                          title="Copy teks asli semua entri yang dipilih"
                        >
                          {copiedBulk
                            ? <Check className="w-3.5 h-3.5" />
                            : <ClipboardList className="w-3.5 h-3.5" />}
                          {copiedBulk ? "Tercopy" : `Copy ${selected.size} Teks`}
                        </Button>
                        <Button
                          size="sm"
                          onClick={handleBulkDelete}
                          disabled={bulkDeleting}
                          className="bg-red-600/90 hover:bg-red-600 text-white h-7 px-2.5 gap-1.5 text-xs"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          {bulkDeleting ? "Menghapus..." : `Hapus ${selected.size}`}
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              )}

              {loading && (
                <div className="flex items-center justify-center py-16">
                  <RefreshCw className="w-6 h-6 text-primary animate-spin" />
                </div>
              )}

              {!loading && filtered.length === 0 && !fetchError && (
                <div className="bg-card border border-border rounded-xl p-10 text-center">
                  <AlertTriangle className="w-8 h-8 text-amber-600 dark:text-amber-400 mx-auto mb-3" />
                  <p className="text-sm text-muted-foreground">
                    {search
                      ? "Tidak ada entri yang cocok dengan pencarian."
                      : dbCount === null
                      ? "Belum ada data payment."
                      : dbCount === 0
                      ? "Belum ada data payment. Data akan muncul otomatis saat admin kirim via WA."
                      : `Ada ${dbCount} baris di DB tapi tidak bisa ditampilkan. Periksa RLS policy tabel payment_entries.`}
                  </p>
                </div>
              )}

              {!loading && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-stretch">
                  {filtered.map(entry => {
                    const hasPhone = !!entry.tag_phone;
                    const tagDisplay = displayTagMember(entry);
                    const status = getEntryStatus(entry);
                    const isApproved = status === "approved";
                    const isPending = status === "pending";
                    const rawOpen = rawModalEntry?.id === entry.id;
                    const isChecked = selected.has(entry.id);
                    const expanded = mobileExpanded === entry.id;
                    const gName = groupName(entry);

                    const copyPhone = (e: React.MouseEvent) => {
                      e.stopPropagation();
                      if (!tagDisplay) return;
                      navigator.clipboard.writeText(tagDisplay);
                      setCopiedPhone(entry.id);
                      setTimeout(() => setCopiedPhone(null), 1500);
                    };

                    const copyGroup = (e: React.MouseEvent) => {
                      e.stopPropagation();
                      if (gName === "-") return;
                      navigator.clipboard.writeText(gName);
                      setCopiedGroup(entry.id);
                      setTimeout(() => setCopiedGroup(null), 1500);
                    };

                    return (
                      <motion.div
                        key={entry.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.24, ease: MOTION_EASE }}
                        whileHover={{ y: -2, transition: { duration: 0.16, ease: MOTION_EASE } }}
                        className={`bg-card border rounded-xl h-full flex flex-col shadow-sm hover:shadow-md transition-colors ${
                          isChecked ? "border-primary/60 ring-1 ring-primary/20"
                            : isApproved ? "border-emerald-500/25 hover:border-emerald-500/45"
                            : hasPhone ? "border-emerald-500/20 hover:border-primary/35" : "border-border hover:border-primary/30"
                        }`}
                      >
                        {/* Header: checkbox + group + status + bank */}
                        <div className="flex items-center gap-1.5 px-2.5 pt-2.5">
                          <Checkbox
                            checked={isChecked}
                            onCheckedChange={() => toggleSelect(entry.id)}
                            className="shrink-0 h-3.5 w-3.5 border-border data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                          />
                          <div
                            className="flex items-center gap-1 group/gcopy flex-1 min-w-0 w-fit cursor-pointer"
                            onClick={copyGroup}
                            title={entry.group_name || ""}
                          >
                            <span className="text-[11px] font-bold text-foreground truncate">
                              {gName}
                            </span>
                            <span className="text-muted-foreground/70 group-hover/gcopy:text-foreground transition-colors shrink-0">
                              {copiedGroup === entry.id
                                ? <Check className="w-2.5 h-2.5 text-emerald-500" />
                                : <Copy className="w-2.5 h-2.5" />}
                            </span>
                          </div>
                          <Badge variant="outline" className={`text-[9px] px-1.5 py-0 gap-0.5 border shrink-0 font-semibold transition-colors ${
                            isApproved
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25 hover:border-emerald-500/50"
                              : isPending
                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/25 hover:border-amber-500/50"
                              : "bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-400/30 hover:bg-slate-500/20 hover:border-slate-400/50"
                          }`}>
                            {isApproved
                              ? <CheckCircle2 className="w-2.5 h-2.5" />
                              : isPending
                              ? <Hourglass className="w-2.5 h-2.5" />
                              : <Clock className="w-2.5 h-2.5" />}
                            {isApproved ? "Approved" : isPending ? "Pending" : "Menunggu"}
                          </Badge>
                          {entry.bank && (
                            <Badge variant="outline" className="text-[9px] bg-primary/10 text-primary border border-primary/25 px-1.5 py-0 shrink-0 font-semibold hover:bg-primary/20 hover:border-primary/45 transition-colors">
                              {entry.bank}
                            </Badge>
                          )}
                        </div>

                        {/* Nomor + Nama | Nominal + Kode */}
                        <div
                          className="flex items-end justify-between px-2 py-1.5 gap-2 sm:cursor-default cursor-pointer"
                          onClick={() => setMobileExpanded(expanded ? null : entry.id)}
                        >
                          <div className="min-w-0 flex-1">
                            {tagDisplay ? (
                              <div className="flex items-center gap-1 group/copy w-fit" onClick={copyPhone}>
                                <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 leading-none">{tagDisplay}</span>
                                <span className="text-muted-foreground/70 group-hover/copy:text-emerald-600 dark:text-emerald-400 transition-colors">
                                  {copiedPhone === entry.id
                                    ? <Check className="w-2.5 h-2.5 text-emerald-600 dark:text-emerald-400" />
                                    : <Copy className="w-2.5 h-2.5" />}
                                </span>
                              </div>
                            ) : (
                              <span className="text-[11px] text-muted-foreground/70">-</span>
                            )}
                            <div className="text-[13px] font-semibold text-foreground truncate leading-tight">
                              {entry.nama || <span className="text-muted-foreground/70 font-normal text-[11px]">-</span>}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono text-[13px] font-bold text-primary leading-tight tabular-nums">
                              {toNum(entry.total_get) > 0 ? `Rp ${fmt(toNum(entry.total_get))}` : "-"}
                            </div>
                            <div className="text-[9px] text-muted-foreground/70 leading-none">{entry.kode || ""}</div>
                          </div>
                        </div>

                        {/* Detail ringkas */}
                        <div className={`border-t border-border px-2 py-1.5 space-y-1 flex-1 text-[11px] ${
                          expanded ? "block" : "hidden sm:block"
                        }`}>
                          <Row label="No. Rek" value={entry.norek} mono />
                          {toNum(entry.potget) > 0 && (
                            <Row label="Potget" value={`Rp ${fmt(toNum(entry.potget))}`} />
                          )}
                          {entry.note && <Row label="Note" value={entry.note} />}
                          <Row label="Tanggal" value={fmtDate(entry.created_at)} />
                        </div>

                        {/* Footer: selalu sejajar di bagian bawah kartu */}
                        <div className={`mt-auto border-t border-border/60 ${
                          expanded ? "block" : "hidden sm:block"
                        }`}>
                          <div className="px-2 py-1.5 flex items-center justify-between gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                cancelEdit();
                                setRawModalEntry(entry);
                              }}
                              className={`inline-flex items-center gap-1 h-6 px-2 rounded-md text-[11px] font-semibold transition-colors select-none ${
                                rawOpen
                                  ? "bg-primary/15 text-primary"
                                  : "text-muted-foreground hover:text-primary hover:bg-primary/10"
                              }`}
                            >
                              <motion.span
                                animate={{ rotate: rawOpen ? 90 : 0 }}
                                transition={{ duration: 0.2, ease: MOTION_EASE }}
                                className="flex items-center"
                              >
                                <ChevronRight className="w-3 h-3" />
                              </motion.span>
                              <span>Detail</span>
                            </button>

                            <div className="flex items-center gap-0.5 shrink-0">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-amber-700 dark:text-amber-300 hover:text-amber-800 dark:hover:text-amber-200 hover:bg-amber-500/15 dark:hover:bg-amber-500/20 transition-colors h-6 px-1.5 gap-1 text-[11px] font-semibold rounded-md"
                                onClick={() => handlePending(entry)}
                                disabled={pendingAction === entry.id || approving === entry.id}
                                title={
                                  isApproved
                                    ? "Ubah ke Pending, hapus pesan Approved & react ⌛"
                                    : "Tandai Pending & react ⌛ di grup"
                                }
                              >
                                <Hourglass className="w-3 h-3" />
                                {pendingAction === entry.id ? "..." : "Pending"}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-primary hover:text-primary hover:bg-primary/10 h-6 px-1.5 gap-1 text-[11px] font-semibold rounded-md"
                                onClick={() => handleApprove(entry)}
                                disabled={approving === entry.id || pendingAction === entry.id}
                                title={isApproved ? "Kirim ulang pesan Approved" : "Kirim pesan Approved ke group"}
                              >
                                <SendHorizonal className="w-3 h-3" />
                                {approving === entry.id ? "..." : isApproved ? "Ulang" : "Approve"}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 h-6 w-6 p-0 rounded-md"
                                onClick={() => handleDelete(entry)}
                                disabled={deleting === entry.id}
                                title="Hapus entri"
                                aria-label="Hapus entri"
                              >
                                <Trash2 className="w-3 h-3" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* ── Whitelist sidebar (desktop: kanan, mobile: tab Whitelist) ── */}
            <div className={`w-full lg:w-[27rem] lg:shrink-0 card-elevated overflow-hidden lg:sticky lg:top-0 ${mobileView === "payment" ? "hidden lg:block" : "block"}`}>
              {/* Header */}
              <div className="flex items-center justify-between px-4 py-3.5 border-b border-border bg-accent/60">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-primary/15 text-primary flex items-center justify-center">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <span className="text-sm font-bold text-foreground">Whitelist</span>
                  <span className="font-mono text-xs font-semibold tabular-nums text-primary">
                    {wlSearch.trim() ? `${filteredWhitelist.length} / ${whitelist.length}` : whitelist.length}
                  </span>
                </div>
                {wlLoading && <RefreshCw className="w-3.5 h-3.5 text-muted-foreground animate-spin" />}
              </div>

              {/* Add form */}
              <div className="p-3.5 border-b border-border space-y-2.5 bg-card">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Input
                    value={wlPhone}
                    onChange={e => setWlPhone(e.target.value)}
                    onKeyDown={e => e.key === "Enter" && handleWlAdd()}
                    placeholder="No. HP (08xxx / 62xxx)"
                    className="bg-secondary/60 border-border text-foreground placeholder:text-muted-foreground/75 text-xs h-10 lg:h-9 rounded-xl focus-visible:ring-primary"
                  />
                  <Input
                    value={wlLabel}
                    onChange={e => setWlLabel(e.target.value)}
                    onKeyDown={e => e.key === "Enter" && handleWlAdd()}
                    placeholder="Label (opsional)"
                    className="bg-secondary/60 border-border text-foreground placeholder:text-muted-foreground/75 text-xs h-10 lg:h-9 rounded-xl focus-visible:ring-primary"
                  />
                </div>
                <div className="flex items-center gap-2">
                  {/* Category toggle — zero purple, crisp teal vs amber */}
                  <div className="flex p-0.5 rounded-xl border border-border bg-secondary/70 flex-1">
                    {(["500k+", "<500k"] as WlCategory[]).map(cat => {
                      const active = wlCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setWlCategory(cat)}
                          className={`flex-1 text-xs py-2 lg:py-1.5 rounded-lg font-semibold transition-all ${
                            active
                              ? cat === "500k+"
                                ? "bg-primary text-primary-foreground shadow-sm"
                                : "bg-amber-500 text-white shadow-sm"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                  <Button
                    size="sm"
                    onClick={handleWlAdd}
                    disabled={wlAdding || !wlPhone.trim()}
                    className="bg-primary hover:bg-primary/90 text-primary-foreground h-10 lg:h-9 px-3.5 shrink-0 gap-1.5 rounded-xl font-semibold shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    {wlAdding ? "..." : "Tambah"}
                  </Button>
                </div>
              </div>

              {/* Search whitelist (nama / nomor HP) */}
              {whitelist.length > 0 && (
                <div className="px-3.5 py-2.5 border-b border-border bg-card">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                    <Input
                      value={wlSearch}
                      onChange={e => setWlSearch(e.target.value)}
                      placeholder="Cari nama atau nomor whitelist..."
                      className="pl-8 pr-8 bg-secondary/60 border-border text-foreground placeholder:text-muted-foreground/75 text-xs h-9 rounded-xl focus-visible:ring-primary"
                    />
                    {wlSearch && (
                      <button
                        type="button"
                        onClick={() => setWlSearch("")}
                        aria-label="Hapus pencarian"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Whitelist entries */}
              {whitelist.length === 0 ? (
                <div className="px-4 py-10 text-center text-xs text-muted-foreground">
                  Belum ada nomor whitelist.
                </div>
              ) : filteredWhitelist.length === 0 ? (
                <div className="px-4 py-10 text-center space-y-2">
                  <p className="text-xs text-muted-foreground">
                    Tidak ditemukan hasil untuk <span className="font-semibold text-foreground">"{wlSearch.trim()}"</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setWlSearch("")}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Reset pencarian
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 divide-y sm:divide-y-0 sm:gap-px sm:bg-border/60 max-h-[60vh] lg:max-h-[calc(100vh-22rem)] overflow-y-auto">
                  {filteredWhitelist.map(w => {
                    const editing = wlEditId === w.id;
                    const isHigh = (w.category || "500k+") === "500k+";
                    return (
                      <div
                        key={w.id}
                        className={`px-3.5 py-3 lg:px-3 lg:py-2.5 flex items-start gap-2 group bg-card transition-colors ${
                          editing ? "bg-accent/50" : "hover:bg-secondary/50"
                        }`}
                      >
                        {editing ? (
                          <div className="flex-1 min-w-0 space-y-2">
                            <Input
                              value={wlEditLabel}
                              onChange={e => setWlEditLabel(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === "Enter") handleWlSave();
                                if (e.key === "Escape") cancelWlEdit();
                              }}
                              placeholder="Label (opsional)"
                              className="bg-secondary/60 border-border text-foreground placeholder:text-muted-foreground/75 text-xs h-9 lg:h-8 rounded-xl focus-visible:ring-primary"
                            />
                            <Input
                              value={wlEditPhone}
                              onChange={e => setWlEditPhone(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === "Enter") handleWlSave();
                                if (e.key === "Escape") cancelWlEdit();
                              }}
                              placeholder="No. HP"
                              className="bg-secondary/60 border-border text-emerald-700 dark:text-emerald-400 font-mono placeholder:text-muted-foreground/75 text-xs h-9 lg:h-8 rounded-xl focus-visible:ring-primary"
                            />
                            <div className="flex p-0.5 rounded-xl border border-border bg-secondary/70">
                              {(["500k+", "<500k"] as WlCategory[]).map(cat => {
                                const active = wlEditCategory === cat;
                                return (
                                  <button
                                    key={cat}
                                    type="button"
                                    onClick={() => setWlEditCategory(cat)}
                                    className={`flex-1 text-[11px] py-1.5 rounded-lg font-semibold transition-all ${
                                      active
                                        ? cat === "500k+"
                                          ? "bg-primary text-primary-foreground shadow-sm"
                                          : "bg-amber-500 text-white shadow-sm"
                                        : "text-muted-foreground hover:text-foreground"
                                    }`}
                                  >
                                    {cat}
                                  </button>
                                );
                              })}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Button
                                size="sm"
                                onClick={handleWlSave}
                                disabled={wlSaving || !wlEditPhone.trim()}
                                className="bg-primary hover:bg-primary/90 text-primary-foreground h-8 lg:h-7 px-3 gap-1 text-xs rounded-lg flex-1"
                              >
                                <Check className="w-3.5 h-3.5" />
                                {wlSaving ? "..." : "Simpan"}
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={cancelWlEdit}
                                disabled={wlSaving}
                                className="border-border text-muted-foreground hover:text-foreground h-8 lg:h-7 px-3 text-xs rounded-lg"
                              >
                                Batal
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="w-7 h-7 lg:w-6 lg:h-6 rounded-lg bg-primary/12 text-primary flex items-center justify-center shrink-0 mt-0.5">
                              <Smartphone className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
                            </div>
                            <div className="flex-1 min-w-0">
                              {w.label && (
                                <div className="text-xs font-semibold text-foreground truncate leading-snug">
                                  {w.label}
                                </div>
                              )}
                              <div className="text-xs lg:text-[11px] font-mono text-emerald-700 dark:text-emerald-400 leading-snug">
                                {w.phone}
                              </div>
                              <div className="flex items-center gap-1.5 mt-1 text-[10px]">
                                <span
                                  className={`font-semibold ${
                                    isHigh
                                      ? "text-primary"
                                      : "text-amber-600 dark:text-amber-400"
                                  }`}
                                >
                                  {w.category || "500k+"}
                                </span>
                                <span className="text-muted-foreground/50">&middot;</span>
                                <span className="text-muted-foreground tabular-nums">{fmtDateShort(w.created_at)}</span>
                              </div>
                            </div>
                            {/* Always visible on mobile so thumb users can Edit/Delete immediately */}
                            <div className="flex items-center gap-0.5 shrink-0 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-muted-foreground hover:text-primary hover:bg-primary/10 h-8 w-8 lg:h-6 lg:w-6 rounded-lg"
                                onClick={() => startWlEdit(w)}
                                title="Edit nomor / label / kategori"
                              >
                                <Pencil className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 h-8 w-8 lg:h-6 lg:w-6 rounded-lg"
                                onClick={() => handleWlDelete(w.id)}
                                disabled={wlDeleting === w.id}
                                title="Hapus"
                              >
                                <Trash2 className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
                              </Button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* ── Note Whitelist toggles ── */}
              <div className="border-t border-border p-3.5 bg-secondary/35">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground">Auto-Approved Note</span>
                  {noteWlLoading && <RefreshCw className="w-3 h-3 text-muted-foreground animate-spin" />}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {NOTE_KEYWORDS.map(kw => (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => handleNoteToggle(kw)}
                      className={`flex flex-col sm:flex-row items-center justify-between gap-1.5 px-2.5 py-2.5 rounded-xl border text-xs font-semibold transition-all ${
                        noteWl[kw]
                          ? "bg-accent border-primary/40 text-accent-foreground shadow-sm"
                          : "bg-card border-border text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <span className="truncate">{kw}</span>
                      <span className={`w-7 h-4 rounded-full flex items-center shrink-0 transition-colors ${noteWl[kw] ? "bg-primary" : "bg-muted-foreground/30"}`}>
                        <span className={`w-3 h-3 rounded-full bg-white shadow-sm transition-transform mx-0.5 ${noteWl[kw] ? "translate-x-3" : "translate-x-0"}`} />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* Modal Detail Payment beranimasi (portal ke body agar selalu di tengah viewport) */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {rawModalEntry && (() => {
              const isEditingModal = editId === rawModalEntry.id;
              const wlMatch = findWhitelistMatch(rawModalEntry.tag_phone);
              const hasPhoneTag = !!normalizePhoneLocal(rawModalEntry.tag_phone);
              return (
                <motion.div
                  key="raw-modal-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-[3px]"
                  onClick={() => setRawModalEntry(null)}
                >
                  <motion.div
                    key="raw-modal-card"
                    initial={{ opacity: 0, scale: 0.94, y: 20 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 16 }}
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-md max-h-[90vh] flex flex-col rounded-2xl border border-border bg-card text-card-foreground shadow-2xl overflow-hidden"
                  >
                    {/* Header */}
                    <div className="flex items-start justify-between gap-3 px-4 py-3.5 border-b border-border bg-accent/55 shrink-0">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-foreground truncate">
                            {groupName(rawModalEntry)}
                          </span>
                          {rawModalEntry.bank && (
                            <Badge variant="outline" className="text-[10px] bg-primary/15 text-primary border border-primary/25 px-1.5 py-0 font-semibold hover:bg-primary/25 hover:border-primary/45 transition-colors">
                              {rawModalEntry.bank}
                            </Badge>
                          )}
                          {(() => {
                            const modalStatus = getEntryStatus(rawModalEntry);
                            return (
                              <Badge variant="outline" className={`text-[10px] px-1.5 py-0 font-semibold border transition-colors ${
                                modalStatus === "approved"
                                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25 hover:bg-emerald-500/25 hover:border-emerald-500/50"
                                  : modalStatus === "pending"
                                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25 hover:bg-amber-500/25 hover:border-amber-500/50"
                                  : "bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-400/25 hover:bg-slate-500/20 hover:border-slate-400/50"
                              }`}>
                                {modalStatus === "approved" ? "Approved" : modalStatus === "pending" ? "Pending" : "Menunggu"}
                              </Badge>
                            );
                          })()}
                        </div>
                        <p className="text-xs text-muted-foreground truncate mt-0.5">
                          {rawModalEntry.nama || "Tanpa nama"}
                          {toNum(rawModalEntry.total_get) > 0 && (
                            <> · <span className="font-mono font-semibold text-primary">Rp {fmt(toNum(rawModalEntry.total_get))}</span></>
                          )}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setRawModalEntry(null)}
                        className="w-8 h-8 rounded-xl text-muted-foreground hover:text-foreground hover:bg-secondary shrink-0"
                        aria-label="Tutup"
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    </div>

                    {/* Body */}
                    <div className="p-4 space-y-3.5 overflow-y-auto flex-1">
                      {/* Info / Edit Form */}
                      <div className="rounded-xl border border-border bg-secondary/50 p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                            {isEditingModal ? "Edit Data Payment" : "Detail Entri"}
                          </span>
                          {!isEditingModal && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => startEdit(rawModalEntry)}
                              className="h-7 px-2.5 rounded-lg border-border text-xs gap-1 font-medium"
                            >
                              <Pencil className="w-3 h-3" />
                              Edit
                            </Button>
                          )}
                        </div>

                        {isEditingModal ? (
                          <div className="space-y-2.5">
                            <div className="space-y-1">
                              <label className="text-[11px] font-medium text-muted-foreground">Nama</label>
                              <Input
                                value={editNama}
                                onChange={(e) => setEditNama(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") handleEditSave();
                                  if (e.key === "Escape") cancelEdit();
                                }}
                                placeholder="Nama pemilik rekening"
                                className="h-9 rounded-lg bg-card border-border text-xs"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-medium text-muted-foreground">No. Rek</label>
                              <Input
                                value={editNorek}
                                onChange={(e) => setEditNorek(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") handleEditSave();
                                  if (e.key === "Escape") cancelEdit();
                                }}
                                placeholder="Nomor rekening"
                                className="h-9 rounded-lg bg-card border-border text-xs font-mono"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-medium text-muted-foreground">Note</label>
                              <Input
                                value={editNote}
                                onChange={(e) => setEditNote(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") handleEditSave();
                                  if (e.key === "Escape") cancelEdit();
                                }}
                                placeholder="Potlun / Opslun / Full"
                                className="h-9 rounded-lg bg-card border-border text-xs"
                              />
                            </div>
                            <div className="flex items-center justify-end gap-2 pt-1">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={cancelEdit}
                                disabled={editSaving}
                                className="h-8 px-3 rounded-lg border-border text-xs"
                              >
                                Batal
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                onClick={handleEditSave}
                                disabled={editSaving}
                                className="h-8 px-3.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs gap-1.5 font-semibold"
                              >
                                <Check className="w-3.5 h-3.5" />
                                {editSaving ? "Menyimpan..." : "Simpan"}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-1.5 text-xs">
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-muted-foreground shrink-0">Nama</span>
                              <span className="font-semibold text-foreground text-right truncate">
                                {rawModalEntry.nama || "-"}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-muted-foreground shrink-0">No. Rek</span>
                              <span className="font-mono font-medium text-foreground text-right truncate">
                                {rawModalEntry.norek || "-"}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-muted-foreground shrink-0">Note</span>
                              <span className="font-medium text-foreground text-right truncate">
                                {rawModalEntry.note || "-"}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-muted-foreground shrink-0">No. HP</span>
                              <span className="font-mono font-medium text-emerald-700 dark:text-emerald-300 text-right truncate">
                                {normalizePhoneLocal(rawModalEntry.tag_phone) || "-"}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Quick Whitelist Action */}
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 rounded-xl border border-border bg-card px-3 py-2.5">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-foreground">Whitelist Member</p>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {wlMatch
                              ? `Terdaftar (${wlMatch.category || "500k+"})`
                              : hasPhoneTag
                                ? "Pilih kategori whitelist"
                                : "Nomor HP belum tersedia"}
                          </p>
                        </div>
                        {wlMatch ? (
                          <Badge
                            variant="outline"
                            className={`shrink-0 self-start sm:self-auto h-7 px-2.5 gap-1 border text-[11px] font-semibold transition-colors ${
                              (wlMatch.category || "500k+") === "500k+"
                                ? "bg-primary/15 text-primary border-primary/25 hover:bg-primary/25 hover:border-primary/45"
                                : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25 hover:bg-amber-500/25 hover:border-amber-500/50"
                            }`}
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Di Whitelist · {wlMatch.category || "500k+"}
                          </Badge>
                        ) : (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Button
                              type="button"
                              size="sm"
                              disabled={!hasPhoneTag || !!quickWlAdding}
                              onClick={() => handleQuickWhitelist(rawModalEntry, "<500k")}
                              className="h-8 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs gap-1 font-semibold shadow-sm"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              {quickWlAdding === `${rawModalEntry.id}:<500k` ? "..." : "<500k"}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              disabled={!hasPhoneTag || !!quickWlAdding}
                              onClick={() => handleQuickWhitelist(rawModalEntry, "500k+")}
                              className="h-8 px-2.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs gap-1 font-semibold shadow-sm"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              {quickWlAdding === `${rawModalEntry.id}:500k+` ? "..." : "500k+"}
                            </Button>
                          </div>
                        )}
                      </div>

                      {/* Pesan WhatsApp Asli */}
                      {rawModalEntry.raw_text && (
                        <div className="rounded-xl border border-border bg-secondary/75 overflow-hidden">
                          <div className="flex items-center justify-between px-3 py-2 border-b border-border/70 bg-elevated/90">
                            <span className="text-[11px] font-semibold text-muted-foreground">
                              Pesan WhatsApp Asli
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyRaw(rawModalEntry.id, rawModalEntry.raw_text!)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                            >
                              {copiedRaw === rawModalEntry.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  Tersalin
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  Salin
                                </>
                              )}
                            </button>
                          </div>
                          <pre className="p-3 text-xs text-foreground whitespace-pre-wrap break-words font-mono leading-relaxed max-h-[34vh] overflow-y-auto">
                            {rawModalEntry.raw_text}
                          </pre>
                        </div>
                      )}
                    </div>

                    {/* Footer */}
                    <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-border bg-secondary/35 shrink-0">
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        {fmtDate(rawModalEntry.created_at)}
                      </span>
                      <div className="flex items-center gap-2">
                        {rawModalEntry.raw_text && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => handleCopyRaw(rawModalEntry.id, rawModalEntry.raw_text!)}
                            className="h-8 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5 text-xs font-semibold"
                          >
                            {copiedRaw === rawModalEntry.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            {copiedRaw === rawModalEntry.id ? "Tersalin" : "Salin Teks"}
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setRawModalEntry(null)}
                          className="h-8 rounded-xl border-border text-xs"
                        >
                          Tutup
                        </Button>
                      </div>
                    </div>
                  </motion.div>
                </motion.div>
              );
            })()}
          </AnimatePresence>,
          document.body
        )}

      {/* Konfirmasi hapus — satuan & bulk pakai dialog yang sama */}
      <AlertDialog open={!!confirmDel} onOpenChange={(o) => !o && setConfirmDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmDel && confirmDel.ids.length > 1
                ? `Hapus ${confirmDel.ids.length} entri payment?`
                : "Hapus entri payment ini?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDel?.label}
              <br />
              Tindakan ini tidak bisa dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
              disabled={bulkDeleting || !!deleting}
              onClick={(e) => {
                e.preventDefault();
                if (confirmDel) runDelete(confirmDel.ids);
              }}
            >
              {bulkDeleting || deleting ? "Menghapus..." : "Hapus"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Row({ label, value, mono }: {
  label: string; value: string | null | undefined; mono?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-2 min-w-0">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className={`truncate text-foreground text-right ${mono ? "font-mono" : ""}`}>
        {value || <span className="text-muted-foreground/60">-</span>}
      </span>
    </div>
  );
}
