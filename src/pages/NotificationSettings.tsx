import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  Bell,
  MessageSquare,
  Smile,
  Loader2,
  Check,
  Save,
  ShieldAlert,
  Phone,
  WifiOff,
  RefreshCw,
  SendHorizonal,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { motion } from "framer-motion";
import { useToast } from "@/hooks/use-toast";
import AdminSidebar from "@/components/AdminSidebar";
import ThemeToggle from "@/components/ThemeToggle";
import ThemeCustomizer from "@/components/ThemeCustomizer";
import FullscreenToggle from "@/components/FullscreenToggle";

type NotifMode = "message" | "reaction" | "hybrid_react_approve" | "hybrid_react_reject";

const APPROVED_EMOJIS = ["❤️", "👍", "✅", "🎉", "💚", "🙏", "⭐", "💯"];
const REJECTED_EMOJIS = ["❌", "👎", "🚫", "😔", "💔", "⛔", "🙅", "🔴"];

const MODES: { value: NotifMode; label: string; sub: string; badge: string }[] = [
  {
    value: "message",
    label: "Pesan Teks",
    sub: "Approve & Reject pakai teks",
    badge: "Teks + Teks",
  },
  {
    value: "reaction",
    label: "Reaction Emoji",
    sub: "Approve & Reject pakai reaction",
    badge: "Emoji + Emoji",
  },
  {
    value: "hybrid_react_approve",
    label: "Hybrid (Approve Reaksi)",
    sub: "Approve = Reaction, Reject = Teks",
    badge: "Emoji + Teks",
  },
  {
    value: "hybrid_react_reject",
    label: "Hybrid (Reject Reaksi)",
    sub: "Approve = Teks, Reject = Reaction",
    badge: "Teks + Emoji",
  },
];

function EmojiRow({
  emojis,
  selected,
  onSelect,
}: {
  emojis: string[];
  selected: string;
  onSelect: (e: string) => void;
}) {
  return (
    <div className="grid grid-cols-8 gap-1.5">
      {emojis.map((emoji) => {
        const active = selected === emoji;
        return (
          <button
            key={emoji}
            type="button"
            onClick={() => onSelect(emoji)}
            className={`h-10 rounded-xl text-lg flex items-center justify-center transition-all border ${
              active
                ? "bg-primary/15 border-primary ring-2 ring-primary/30 scale-105 shadow-sm"
                : "bg-secondary/60 hover:bg-secondary border-border/80"
            }`}
          >
            {emoji}
          </button>
        );
      })}
    </div>
  );
}

const NotificationSettings = () => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Notif biasa
  const [mode, setMode] = useState<NotifMode>("message");
  const [reactionApproved, setReactionApproved] = useState("❤️");
  const [reactionRejected, setReactionRejected] = useState("❌");
  const [messageApproved, setMessageApproved] = useState("Resi Sebesar {nominal} Masuk ✅");
  const [messageRejected, setMessageRejected] = useState("Resi Sebesar {nominal} Tidak Masuk ❌");

  // Auto Reject Duplikat
  const [arNotifyType, setArNotifyType] = useState<"message" | "reaction">("message");
  const [arReaction, setArReaction] = useState("❌");
  const [arMessage, setArMessage] = useState(
    "Resi {nominal} kamu ditolak otomatis karena resi ini sudah pernah digunakan sebelumnya."
  );
  const [arAdminPhone, setArAdminPhone] = useState("");

  // Alert disconnect WA
  const [adminAlertPhone, setAdminAlertPhone] = useState("");

  // Notifikasi Nyangkut
  type StuckReceipt = {
    id: string;
    nama: string | null;
    nominal: number | null;
    approved_at: string | null;
    msg_count: number;
  };
  const [stuckReceipts, setStuckReceipts] = useState<StuckReceipt[]>([]);
  const [stuckLoading, setStuckLoading] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [retryProgress, setRetryProgress] = useState(0);
  const [retryDone, setRetryDone] = useState<{ sent: number; failed: number } | null>(null);

  const loadStuck = useCallback(async () => {
    setStuckLoading(true);
    setRetryDone(null);
    try {
      const since = new Date();
      since.setDate(since.getDate() - 4);
      since.setHours(0, 0, 0, 0);

      const { data: msgs } = await supabase
        .from("receipt_wa_messages")
        .select("receipt_id")
        .is("reacted_at", null)
        .gte("created_at", since.toISOString());

      if (!msgs || msgs.length === 0) {
        setStuckReceipts([]);
        setStuckLoading(false);
        return;
      }

      const countMap = new Map<string, number>();
      for (const m of msgs) countMap.set(m.receipt_id, (countMap.get(m.receipt_id) ?? 0) + 1);
      const receiptIds = Array.from(countMap.keys());

      const { data: receipts } = await supabase
        .from("receipts")
        .select("id, nama, nominal, approved_at")
        .in("id", receiptIds)
        .eq("status", "Approved")
        .order("approved_at", { ascending: false })
        .limit(30);

      if (!receipts) {
        setStuckReceipts([]);
        setStuckLoading(false);
        return;
      }

      setStuckReceipts(
        receipts.map((r: { id: string; nama: string | null; nominal: number | null; approved_at: string | null }) => ({
          id: r.id,
          nama: r.nama,
          nominal: r.nominal,
          approved_at: r.approved_at,
          msg_count: countMap.get(r.id) ?? 0,
        }))
      );
    } catch (e) {
      console.error("loadStuck error", e);
    }
    setStuckLoading(false);
  }, []);

  const handleRetryAll = async () => {
    if (stuckReceipts.length === 0 || retrying) return;
    setRetrying(true);
    setRetryProgress(0);
    setRetryDone(null);

    let totalSent = 0;
    let totalFailed = 0;

    const BATCH = 20;
    const batches: string[][] = [];
    for (let i = 0; i < stuckReceipts.length; i += BATCH) {
      batches.push(stuckReceipts.slice(i, i + BATCH).map((r) => r.id));
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();
    const token = session?.access_token;
    const SUPABASE_URL = (supabase as unknown as { supabaseUrl: string }).supabaseUrl;

    for (let i = 0; i < batches.length; i++) {
      try {
        const res = await fetch(`${SUPABASE_URL}/functions/v1/send-wa-notification`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ status: "Approved", receipt_ids: batches[i], only_unsent: true }),
        });
        const json = await res.json().catch(() => ({}));
        totalSent += json.sent ?? 0;
        totalFailed += json.failed ?? 0;
      } catch {
        totalFailed += batches[i].length;
      }
      setRetryProgress(Math.round(((i + 1) / batches.length) * 100));
    }

    await loadStuck();
    setRetryDone({ sent: totalSent, failed: totalFailed });
    setRetrying(false);
  };

  useEffect(() => {
    supabase
      .from("notification_settings")
      .select(
        "mode, reaction_approved, reaction_rejected, message_approved, message_rejected, auto_reject_notify_type, auto_reject_reaction, auto_reject_message, auto_reject_admin_phone, admin_alert_phone"
      )
      .eq("id", "default")
      .single()
      .then(({ data }) => {
        if (data) {
          setMode((data.mode as NotifMode) || "message");
          setReactionApproved(data.reaction_approved || "❤️");
          setReactionRejected(data.reaction_rejected || "❌");
          setMessageApproved(data.message_approved || "Resi Sebesar {nominal} Masuk ✅");
          setMessageRejected(data.message_rejected || "Resi Sebesar {nominal} Tidak Masuk ❌");
          setArNotifyType((data.auto_reject_notify_type as "message" | "reaction") || "message");
          setArReaction(data.auto_reject_reaction || "❌");
          setArMessage(
            data.auto_reject_message ||
              "Resi {nominal} kamu ditolak otomatis karena resi ini sudah pernah digunakan sebelumnya."
          );
          setArAdminPhone(data.auto_reject_admin_phone || "");
          setAdminAlertPhone((data as { admin_alert_phone?: string }).admin_alert_phone || "");
        }
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    loadStuck();
  }, [loadStuck]);

  const handleSave = async () => {
    setSaving(true);
    const { error } = await supabase.from("notification_settings").upsert({
      id: "default",
      mode,
      reaction_approved: reactionApproved,
      reaction_rejected: reactionRejected,
      message_approved: messageApproved,
      message_rejected: messageRejected,
      auto_reject_notify_type: arNotifyType,
      auto_reject_reaction: arReaction,
      auto_reject_message: arMessage,
      auto_reject_admin_phone: arAdminPhone,
      admin_alert_phone: adminAlertPhone,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      toast({ title: "Gagal menyimpan", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Tersimpan", description: "Pengaturan notifikasi berhasil diperbarui." });
    }
    setSaving(false);
  };

  const showReactionApproved = mode === "reaction" || mode === "hybrid_react_approve";
  const showReactionRejected = mode === "reaction" || mode === "hybrid_react_reject";
  const showMsgApproved = mode === "message" || mode === "hybrid_react_reject";
  const showMsgRejected = mode === "message" || mode === "hybrid_react_approve";

  return (
    <div className="min-h-screen bg-background flex overflow-x-hidden">
      <AdminSidebar variant="desktop" />

      <div className="flex-1 lg:ml-56 flex flex-col min-h-screen min-w-0">
        {/* Unified Sticky Header with top-right Save action */}
        <header className="sticky top-0 z-20 bg-card/85 backdrop-blur-lg border-b border-border/80">
          <div className="px-4 py-3 md:px-6 md:py-3.5 flex items-center gap-3">
            <div className="w-9 h-9 md:w-10 md:h-10 rounded-xl bg-primary/10 text-primary border border-primary/15 flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <h1 className="text-[15px] md:text-lg font-bold text-foreground tracking-tight truncate">
                Notifikasi WA
              </h1>
              <p className="text-[11px] md:text-xs text-muted-foreground truncate">
                Pesan Approve/Reject, Auto Reject duplikat &amp; Alert koneksi
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                onClick={handleSave}
                disabled={saving || loading}
                size="sm"
                className="hidden sm:inline-flex h-9 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-semibold gap-1.5 shadow-sm"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Simpan Pengaturan
              </Button>
              <ThemeCustomizer />
              <FullscreenToggle />
              <div className="lg:hidden">
                <ThemeToggle />
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 px-3.5 py-4 pb-24 md:px-6 md:py-6 md:pb-8 max-w-[1440px] w-full mx-auto space-y-4 md:space-y-5">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2 py-20 text-muted-foreground text-sm">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
              <span>Memuat pengaturan notifikasi...</span>
            </div>
          ) : (
            <>
              {/* 2x2 Balanced Bento Grid */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 md:gap-5 items-stretch">
                {/* 1. Notif Approve / Reject */}
                <Card className="card-elevated flex flex-col overflow-hidden">
                  <CardHeader className="px-5 py-4 border-b border-border bg-secondary/30">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <Bell className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <CardTitle className="text-sm font-semibold text-foreground">
                          Notif Approve / Reject
                        </CardTitle>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Pilih format balasan otomatis ke grup WhatsApp
                        </p>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="p-5 space-y-5 flex-1">
                    {/* Mode Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {MODES.map((m) => {
                        const active = mode === m.value;
                        return (
                          <button
                            key={m.value}
                            type="button"
                            onClick={() => setMode(m.value)}
                            className={`p-3 rounded-xl border text-left transition-all flex flex-col gap-1.5 ${
                              active
                                ? "bg-primary/10 border-primary/60 shadow-sm"
                                : "bg-secondary/50 border-border hover:bg-secondary/80"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-foreground truncate">
                                {m.label}
                              </span>
                              {active && (
                                <span className="w-5 h-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                                  <Check className="w-3 h-3" strokeWidth={3} />
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-muted-foreground leading-snug">
                              {m.sub}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    {/* Emoji Picker */}
                    {(showReactionApproved || showReactionRejected) && (
                      <div className="space-y-3 pt-4 border-t border-border">
                        <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                          <Smile className="w-4 h-4 text-primary" />
                          Emoji Reaction
                        </p>
                        {showReactionApproved && (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                              <span>Approved</span>
                              <span className="font-medium text-foreground">
                                Terpilih: <span className="text-sm ml-1">{reactionApproved}</span>
                              </span>
                            </div>
                            <EmojiRow
                              emojis={APPROVED_EMOJIS}
                              selected={reactionApproved}
                              onSelect={setReactionApproved}
                            />
                          </div>
                        )}
                        {showReactionRejected && (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                              <span>Rejected</span>
                              <span className="font-medium text-foreground">
                                Terpilih: <span className="text-sm ml-1">{reactionRejected}</span>
                              </span>
                            </div>
                            <EmojiRow
                              emojis={REJECTED_EMOJIS}
                              selected={reactionRejected}
                              onSelect={setReactionRejected}
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Message Templates */}
                    {(showMsgApproved || showMsgRejected) && (
                      <div className="space-y-3 pt-4 border-t border-border">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                            <MessageSquare className="w-4 h-4 text-primary" />
                            Template Pesan Teks
                          </p>
                          <span className="text-[11px] text-muted-foreground">
                            Variabel: <code className="text-primary bg-primary/10 px-1.5 py-0.5 rounded font-mono">{"{nominal}"}</code>
                          </span>
                        </div>
                        {showMsgApproved && (
                          <div className="space-y-1.5">
                            <label className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                              Pesan Approved
                            </label>
                            <Textarea
                              value={messageApproved}
                              onChange={(e) => setMessageApproved(e.target.value)}
                              rows={2}
                              className="bg-secondary/50 border-border text-foreground text-xs rounded-xl resize-none"
                            />
                          </div>
                        )}
                        {showMsgRejected && (
                          <div className="space-y-1.5">
                            <label className="text-[11px] font-medium text-rose-700 dark:text-rose-400">
                              Pesan Rejected
                            </label>
                            <Textarea
                              value={messageRejected}
                              onChange={(e) => setMessageRejected(e.target.value)}
                              rows={2}
                              className="bg-secondary/50 border-border text-foreground text-xs rounded-xl resize-none"
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* 2. Auto Reject Duplikat */}
                <Card className="card-elevated flex flex-col overflow-hidden">
                  <CardHeader className="px-5 py-4 border-b border-border bg-secondary/30">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                        <ShieldAlert className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <CardTitle className="text-sm font-semibold text-foreground">
                          Auto Reject Duplikat
                        </CardTitle>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Dikirim saat nomor HP, nominal &amp; jam transfer sudah pernah Approved
                        </p>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="p-5 space-y-4 flex-1 flex flex-col">
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-foreground">Tipe Notifikasi</p>
                      <div className="grid grid-cols-2 gap-2.5">
                        {(["reaction", "message"] as const).map((t) => {
                          const active = arNotifyType === t;
                          return (
                            <button
                              key={t}
                              type="button"
                              onClick={() => setArNotifyType(t)}
                              className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-all ${
                                active
                                  ? "bg-primary/10 border-primary/60 text-primary shadow-sm"
                                  : "bg-secondary/50 border-border text-muted-foreground hover:bg-secondary hover:text-foreground"
                              }`}
                            >
                              {t === "reaction" ? (
                                <Smile className="w-3.5 h-3.5" />
                              ) : (
                                <MessageSquare className="w-3.5 h-3.5" />
                              )}
                              {t === "reaction" ? "Reaction Emoji" : "Pesan Teks"}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {arNotifyType === "reaction" ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span>Emoji Penolakan</span>
                          <span className="font-medium text-foreground">
                            Terpilih: <span className="text-sm ml-1">{arReaction}</span>
                          </span>
                        </div>
                        <EmojiRow
                          emojis={REJECTED_EMOJIS}
                          selected={arReaction}
                          onSelect={setArReaction}
                        />
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-foreground">
                          Pesan ke Member
                        </label>
                        <Textarea
                          value={arMessage}
                          onChange={(e) => setArMessage(e.target.value)}
                          rows={3}
                          className="bg-secondary/50 border-border text-foreground text-xs rounded-xl resize-none"
                          placeholder="Resi {nominal} kamu ditolak otomatis..."
                        />
                        <p className="text-[11px] text-muted-foreground">
                          Gunakan <code className="text-primary bg-primary/10 px-1 py-0.5 rounded font-mono">{"{nominal}"}</code> untuk nominal transfer.
                        </p>
                      </div>
                    )}

                    <div className="space-y-1.5 pt-3 border-t border-border">
                      <label className="text-xs font-medium text-foreground flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-primary" />
                        No HP Admin (Tag di Group)
                      </label>
                      <Input
                        value={arAdminPhone}
                        onChange={(e) => setArAdminPhone(e.target.value)}
                        className="bg-secondary/50 border-border text-foreground text-xs h-10 rounded-xl"
                        placeholder="628123456789 (kosongkan jika tidak perlu)"
                      />
                    </div>

                    <div className="mt-auto rounded-xl bg-secondary/60 border border-border/80 p-3.5 space-y-1 text-[11px] text-muted-foreground">
                      <p className="font-semibold text-foreground">Syarat Auto Reject aktif:</p>
                      <p>Nomor HP, nominal, dan jam transfer sama persis dengan resi yang sudah Approved sebelumnya.</p>
                    </div>
                  </CardContent>
                </Card>

                {/* 3. Alert Koneksi WA */}
                <Card className="card-elevated flex flex-col overflow-hidden">
                  <CardHeader className="px-5 py-4 border-b border-border bg-secondary/30">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                        <WifiOff className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <CardTitle className="text-sm font-semibold text-foreground">
                          Alert Koneksi WA
                        </CardTitle>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Peringatan otomatis saat WA instance terputus
                        </p>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="p-5 space-y-4 flex-1 flex flex-col">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-foreground flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-primary" />
                        No HP Admin Penerima Alert
                      </label>
                      <Input
                        value={adminAlertPhone}
                        onChange={(e) => setAdminAlertPhone(e.target.value)}
                        className="bg-secondary/50 border-border text-foreground text-sm h-10 rounded-xl"
                        placeholder="628123456789 (kosongkan untuk nonaktifkan)"
                      />
                    </div>

                    <div className="mt-auto rounded-xl bg-secondary/60 border border-border/80 p-4 space-y-1.5">
                      <p className="text-[11px] font-semibold text-foreground">
                        {adminAlertPhone ? "Preview pesan alert:" : "Contoh pesan alert:"}
                      </p>
                      <p className="text-xs text-muted-foreground whitespace-pre-line leading-relaxed">
                        {`WA Instance Alert\n\nInstance [nama] mengalami gangguan koneksi.\nStatus: Terputus\n\nSilakan cek halaman WA Connection di dashboard.`}
                      </p>
                    </div>
                  </CardContent>
                </Card>

                {/* 4. Notifikasi Nyangkut */}
                <Card className="card-elevated flex flex-col overflow-hidden">
                  <CardHeader className="px-5 py-4 border-b border-border bg-secondary/30">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                          <AlertTriangle className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <CardTitle className="text-sm font-semibold text-foreground truncate">
                            Notifikasi Nyangkut
                          </CardTitle>
                          <p className="text-xs text-muted-foreground truncate mt-0.5">
                            Ulangi kirim notif WA yang belum terkirim
                          </p>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={loadStuck}
                        disabled={stuckLoading || retrying}
                        className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground shrink-0"
                        title="Refresh daftar"
                      >
                        <RefreshCw className={`w-4 h-4 ${stuckLoading ? "animate-spin" : ""}`} />
                      </Button>
                    </div>
                  </CardHeader>

                  <CardContent className="p-5 space-y-4 flex-1 flex flex-col">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Status antrean (4 hari terakhir)</span>
                      <span className="font-mono font-bold text-foreground tabular-nums px-2 py-0.5 rounded-full bg-secondary border border-border">
                        {stuckLoading ? "..." : `${stuckReceipts.length} resi`}
                      </span>
                    </div>

                    {stuckLoading ? (
                      <div className="flex-1 flex items-center justify-center py-8 text-xs text-muted-foreground gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-primary" />
                        Memuat antrean...
                      </div>
                    ) : stuckReceipts.length > 0 ? (
                      <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                        {stuckReceipts.map((r) => (
                          <div
                            key={r.id}
                            className="flex items-center justify-between rounded-xl bg-secondary/60 border border-border/80 px-3.5 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="text-foreground font-semibold truncate">{r.nama ?? "-"}</p>
                              <p className="text-muted-foreground tabular-nums">
                                Rp {Number(r.nominal ?? 0).toLocaleString("id-ID")}
                                {r.approved_at && (
                                  <>
                                    {" "}
                                    ·{" "}
                                    {new Date(r.approved_at).toLocaleTimeString("id-ID", {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })}
                                  </>
                                )}
                              </p>
                            </div>
                            <span className="ml-3 shrink-0 text-[11px] font-medium text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-full px-2 py-0.5 tabular-nums">
                              {r.msg_count} msg
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex-1 flex flex-col items-center justify-center rounded-xl bg-secondary/40 border border-dashed border-border py-7 text-center">
                        <CheckCircle2 className="w-7 h-7 text-emerald-500 mb-2" />
                        <p className="text-xs font-medium text-foreground">
                          Semua notifikasi terkirim lancar
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Tidak ada reaksi atau pesan yang tertunda
                        </p>
                      </div>
                    )}

                    {retrying && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>Mengirim ulang notifikasi...</span>
                          <span className="font-mono font-bold text-primary tabular-nums">
                            {retryProgress}%
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-secondary overflow-hidden">
                          <motion.div
                            className="h-full rounded-full bg-primary"
                            animate={{ width: `${Math.max(5, retryProgress)}%` }}
                            transition={{ ease: "easeOut", duration: 0.25 }}
                          />
                        </div>
                      </div>
                    )}

                    {retryDone && !retrying && (
                      <div
                        className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                          retryDone.failed === 0
                            ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                            : "bg-amber-500/10 border-amber-500/25 text-amber-800 dark:text-amber-300"
                        }`}
                      >
                        Terkirim: <strong>{retryDone.sent}</strong>
                        {retryDone.failed > 0 && (
                          <>
                            {" "}
                            · Gagal: <strong>{retryDone.failed}</strong>
                          </>
                        )}
                      </div>
                    )}

                    <Button
                      onClick={handleRetryAll}
                      disabled={retrying || stuckLoading || stuckReceipts.length === 0}
                      className="mt-auto w-full h-10 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground gap-2 text-xs md:text-sm font-semibold shadow-sm"
                    >
                      {retrying ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" /> Mengirim... {retryProgress}%
                        </>
                      ) : (
                        <>
                          <SendHorizonal className="w-4 h-4" /> Kirim Ulang Semua
                        </>
                      )}
                    </Button>
                  </CardContent>
                </Card>
              </div>

              {/* Mobile Save Button */}
              <Button
                onClick={handleSave}
                disabled={saving}
                className="sm:hidden w-full h-11 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-semibold gap-2 shadow-soft"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Simpan Pengaturan
              </Button>
            </>
          )}
        </main>
      </div>
    </div>
  );
};

export default NotificationSettings;
