import { useMemo, useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  ShieldX,
  Trash2,
  Plus,
  Loader2,
  Phone,
  User,
  MessageCircle,
  Search,
  Layers,
  RefreshCw,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import AdminSidebar from "@/components/AdminSidebar";
import ThemeToggle from "@/components/ThemeToggle";
import ThemeCustomizer from "@/components/ThemeCustomizer";
import FullscreenToggle from "@/components/FullscreenToggle";

type BlockedType = "name" | "phone" | "sender";

interface BlockedItem {
  id: string;
  type: BlockedType;
  value: string;
  note: string | null;
  created_at: string;
}

const TYPE_META: Record<
  BlockedType,
  {
    label: string;
    shortLabel: string;
    desc: string;
    placeholder: string;
    emptyText: string;
    removeDesc: string;
    iconClass: string;
    iconBg: string;
    Icon: typeof User;
  }
> = {
  name: {
    label: "Blokir Nama",
    shortLabel: "Nama OCR",
    desc: "Berdasarkan nama hasil OCR resi",
    placeholder: "Contoh: Tiqka, Wahyu, Mutiah",
    emptyText: "Belum ada nama yang diblokir",
    removeDesc: "Nama ini tidak akan lagi otomatis dihapus saat OCR.",
    iconClass: "text-amber-600 dark:text-amber-400",
    iconBg: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    Icon: User,
  },
  phone: {
    label: "Blokir No. HP",
    shortLabel: "No. HP",
    desc: "Nomor HP diabaikan sebelum upload",
    placeholder: "Contoh: 08123456789",
    emptyText: "Belum ada nomor HP yang diblokir",
    removeDesc: "Nomor ini tidak akan lagi otomatis dihapus saat OCR.",
    iconClass: "text-sky-600 dark:text-sky-400",
    iconBg: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
    Icon: Phone,
  },
  sender: {
    label: "Blokir Pengirim WA",
    shortLabel: "Pengirim WA",
    desc: "Berdasarkan nama pengirim di WhatsApp",
    placeholder: "Contoh: Nur Ramadhani, Budi",
    emptyText: "Belum ada pengirim WA yang diblokir",
    removeDesc: "Pengirim ini tidak akan lagi diblokir sebelum upload.",
    iconClass: "text-emerald-600 dark:text-emerald-400",
    iconBg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    Icon: MessageCircle,
  },
};

const BlockedList = () => {
  const { toast } = useToast();
  const [items, setItems] = useState<BlockedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [type, setType] = useState<BlockedType>("name");
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [search, setSearch] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchItems = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("blocked_identifiers")
      .select("*")
      .order("created_at", { ascending: false });
    if (!error && data) setItems(data as BlockedItem[]);
    setLoading(false);
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const handleAdd = async () => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setAdding(true);
    const { error } = await supabase.from("blocked_identifiers").insert({
      type,
      value: trimmed,
      note: note.trim() || null,
    });
    if (error) {
      toast({ title: "Gagal menambah", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Berhasil ditambah", description: `"${trimmed}" masuk daftar blokir.` });
      setValue("");
      setNote("");
      await fetchItems();
    }
    setAdding(false);
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    const { error } = await supabase.from("blocked_identifiers").delete().eq("id", id);
    if (error) {
      toast({ title: "Gagal menghapus", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Dihapus", description: "Item berhasil dihapus dari daftar blokir." });
      setItems((prev) => prev.filter((i) => i.id !== id));
    }
    setDeletingId(null);
  };

  const filteredItems = useMemo(() => {
    if (!search.trim()) return items;
    const q = search.toLowerCase();
    return items.filter(
      (i) => i.value.toLowerCase().includes(q) || (i.note || "").toLowerCase().includes(q)
    );
  }, [items, search]);

  const counts = useMemo(
    () => ({
      name: items.filter((i) => i.type === "name").length,
      phone: items.filter((i) => i.type === "phone").length,
      sender: items.filter((i) => i.type === "sender").length,
      total: items.length,
    }),
    [items]
  );

  const grouped: Record<BlockedType, BlockedItem[]> = useMemo(
    () => ({
      name: filteredItems.filter((i) => i.type === "name"),
      phone: filteredItems.filter((i) => i.type === "phone"),
      sender: filteredItems.filter((i) => i.type === "sender"),
    }),
    [filteredItems]
  );

  return (
    <div className="min-h-screen bg-background flex overflow-x-hidden">
      <AdminSidebar variant="desktop" />

      <div className="flex-1 lg:ml-56 flex flex-col min-h-screen min-w-0">
        {/* Unified Header */}
        <header className="sticky top-0 z-20 bg-card/85 backdrop-blur-lg border-b border-border/80">
          <div className="px-4 py-3 md:px-6 md:py-3.5 flex items-center gap-3">
            <div className="w-9 h-9 md:w-10 md:h-10 rounded-xl bg-destructive/10 text-destructive border border-destructive/15 flex items-center justify-center shrink-0">
              <ShieldX className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <h1 className="text-[15px] md:text-lg font-bold text-foreground tracking-tight truncate">
                Daftar Blokir
              </h1>
              <p className="text-[11px] md:text-xs text-muted-foreground truncate">
                Filter otomatis nama, nomor HP &amp; pengirim WA saat OCR
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="icon"
                onClick={fetchItems}
                disabled={loading}
                aria-label="Refresh daftar blokir"
                className="w-9 h-9 rounded-xl border-border bg-secondary/60 hover:bg-secondary text-foreground"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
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
          {/* Top Stat Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
            {[
              { label: "Total Blokir", value: counts.total, iconBg: "bg-primary/10 text-primary", Icon: Layers },
              { label: "Blokir Nama", value: counts.name, iconBg: TYPE_META.name.iconBg, Icon: User },
              { label: "Blokir No. HP", value: counts.phone, iconBg: TYPE_META.phone.iconBg, Icon: Phone },
              { label: "Pengirim WA", value: counts.sender, iconBg: TYPE_META.sender.iconBg, Icon: MessageCircle },
            ].map(({ label, value, iconBg, Icon }) => (
              <Card key={label} className="card-elevated-hover">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">{label}</p>
                    <p className="font-mono text-2xl font-bold text-foreground tabular-nums mt-1">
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

          {/* Add Form Card */}
          <Card className="card-elevated">
            <CardHeader className="px-4 py-3.5 md:px-5 border-b border-border flex flex-row items-center justify-between space-y-0">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-primary" />
                <CardTitle className="text-sm font-semibold text-foreground">
                  Tambah Blokir Baru
                </CardTitle>
              </div>
              <div className="relative hidden sm:block w-60">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari di daftar blokir..."
                  className="pl-8 h-8 text-xs rounded-lg bg-secondary/60 border-border"
                />
              </div>
            </CardHeader>
            <CardContent className="p-4 md:p-5 space-y-3">
              {/* Type selector pills */}
              <div className="flex flex-wrap gap-2">
                {(["name", "phone", "sender"] as const).map((t) => {
                  const meta = TYPE_META[t];
                  const active = type === t;
                  const Icon = meta.Icon;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setType(t)}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all ${
                        active
                          ? "bg-primary text-primary-foreground border-primary shadow-sm"
                          : "bg-secondary/60 text-muted-foreground border-border hover:bg-secondary hover:text-foreground"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {meta.shortLabel}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-[1.2fr_1fr_auto] gap-2.5">
                <Input
                  placeholder={TYPE_META[type].placeholder}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleAdd()}
                  className="h-10 rounded-xl bg-secondary/50 border-border text-foreground text-sm"
                />
                <Input
                  placeholder="Catatan alasan (opsional)"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleAdd()}
                  className="h-10 rounded-xl bg-secondary/50 border-border text-foreground text-sm"
                />
                <Button
                  onClick={handleAdd}
                  disabled={adding || !value.trim()}
                  className="h-10 px-5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-semibold gap-1.5 shadow-sm"
                >
                  {adding ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  Tambah
                </Button>
              </div>

              {/* Mobile search */}
              <div className="relative sm:hidden pt-1">
                <Search className="absolute left-3 top-[calc(50%+2px)] -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari di daftar blokir..."
                  className="pl-8 h-9 text-xs rounded-xl bg-secondary/50 border-border"
                />
              </div>
            </CardContent>
          </Card>

          {/* Balanced 3-column Equal-Height Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
            {(["name", "phone", "sender"] as const).map((t) => {
              const meta = TYPE_META[t];
              const list = grouped[t];
              const Icon = meta.Icon;

              return (
                <Card key={t} className="card-elevated flex flex-col overflow-hidden">
                  <CardHeader className="px-4 py-3.5 border-b border-border bg-secondary/30">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${meta.iconBg}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <CardTitle className="text-sm font-semibold text-foreground truncate">
                            {meta.label}
                          </CardTitle>
                          <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                            {meta.desc}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-bold tabular-nums px-2.5 py-1 rounded-full bg-card border border-border text-foreground shrink-0">
                        {list.length}
                      </span>
                    </div>
                  </CardHeader>

                  <CardContent className="p-0 flex-1 flex flex-col">
                    {loading ? (
                      <div className="flex items-center justify-center py-12 text-muted-foreground gap-2 text-xs">
                        <Loader2 className="w-4 h-4 animate-spin text-primary" />
                        Memuat...
                      </div>
                    ) : list.length === 0 ? (
                      <div className="flex-1 flex flex-col items-center justify-center py-12 px-4 text-center">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-2.5 opacity-60 ${meta.iconBg}`}>
                          <Icon className="w-5 h-5" />
                        </div>
                        <p className="text-xs font-medium text-muted-foreground">
                          {search.trim() ? "Tidak cocok dengan pencarian" : meta.emptyText}
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-border/70 max-h-[420px] overflow-y-auto">
                        {list.map((item) => (
                          <div
                            key={item.id}
                            className="group flex items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors"
                          >
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${meta.iconBg}`}>
                              <Icon className="w-3.5 h-3.5" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-foreground truncate">
                                {item.value}
                              </p>
                              {item.note && (
                                <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                                  {item.note}
                                </p>
                              )}
                            </div>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-8 w-8 p-0 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 shrink-0 opacity-80 group-hover:opacity-100 transition-opacity"
                                  disabled={deletingId === item.id}
                                  title={`Hapus ${item.value}`}
                                >
                                  {deletingId === item.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="w-3.5 h-3.5" />
                                  )}
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent className="bg-card border-border rounded-2xl">
                                <AlertDialogHeader>
                                  <AlertDialogTitle className="text-foreground">
                                    Hapus blokir "{item.value}"?
                                  </AlertDialogTitle>
                                  <AlertDialogDescription className="text-muted-foreground">
                                    {meta.removeDesc}
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel className="rounded-xl">Batal</AlertDialogCancel>
                                  <AlertDialogAction
                                    onClick={() => handleDelete(item.id)}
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
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </main>
      </div>
    </div>
  );
};

export default BlockedList;
