import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Menu, ShieldX, Trash2, Plus, Loader2, Phone, User, LogOut, MessageCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import AdminSidebar from "@/components/AdminSidebar";
import ThemeToggle from "@/components/ThemeToggle";
import FullscreenToggle from "@/components/FullscreenToggle";

type BlockedType = "name" | "phone" | "sender";

interface BlockedItem {
  id: string;
  type: BlockedType;
  value: string;
  note: string | null;
  created_at: string;
}

const BlockedList = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [items, setItems] = useState<BlockedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [type, setType] = useState<BlockedType>("name");
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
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
      toast({ title: "Berhasil ditambah!", description: `"${trimmed}" masuk daftar blokir.` });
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
      setItems(prev => prev.filter(i => i.id !== id));
    }
    setDeletingId(null);
  };

  const logout = async () => {
    await supabase.auth.signOut();
    navigate("/admin/login");
  };

  const names = items.filter(i => i.type === "name");
  const phones = items.filter(i => i.type === "phone");
  const senders = items.filter(i => i.type === "sender");

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar variant="desktop" />

      {/* Main Content */}
      <div className="flex-1 lg:ml-56 flex flex-col min-h-screen">
        {/* Top bar mobile (unified style — menu is in bottom dock) */}
        <header className="sticky top-0 z-20 bg-card/90 backdrop-blur-lg border-b border-border/80 px-4 h-14 flex items-center justify-between gap-3 lg:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shrink-0 shadow-sm shadow-primary/20">
              <ShieldX className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[15px] font-bold text-foreground truncate leading-tight">Daftar Blokir</h1>
              <p className="text-[11px] text-muted-foreground truncate leading-tight mt-0.5">Filter otomatis saat OCR</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <FullscreenToggle />
            <ThemeToggle />
          </div>
        </header>

        <main className="flex-1 p-3.5 pb-24 md:p-6 md:pb-6 space-y-4 md:space-y-6">
          {/* Header (desktop) */}
          <div className="hidden lg:flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-red-500/10 flex items-center justify-center">
              <ShieldX className="w-5 h-5 text-rose-600 dark:text-rose-400" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-foreground">Daftar Blokir</h1>
              <p className="text-xs text-muted-foreground">Nama / nomor HP yang resinya akan otomatis dihapus saat OCR</p>
            </div>
          </div>

          {/* Add Form */}
          <Card className="bg-card border-border/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:shadow-none">
            <CardHeader className="p-4 pb-3 border-b border-border">
              <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Plus className="w-4 h-4 text-primary" />
                Tambah Blokir Baru
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              <div className="flex flex-col sm:flex-row gap-3">
                {/* Type toggle */}
                <div className="flex rounded-lg border border-border overflow-hidden shrink-0">
                  <button
                    onClick={() => setType("name")}
                    className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium transition-colors ${
                      type === "name"
                        ? "bg-primary/15 text-primary"
                        : "text-muted-foreground hover:text-foreground hover:bg-secondary/70"
                    }`}
                  >
                    <User className="w-3.5 h-3.5" />
                    Nama OCR
                  </button>
                  <button
                    onClick={() => setType("sender")}
                    className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium transition-colors border-l border-border ${
                      type === "sender"
                        ? "bg-green-500/20 text-emerald-600 dark:text-emerald-400"
                        : "text-muted-foreground hover:text-foreground hover:bg-secondary/70"
                    }`}
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Pengirim WA
                  </button>
                  <button
                    onClick={() => setType("phone")}
                    className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium transition-colors border-l border-border ${
                      type === "phone"
                        ? "bg-blue-500/20 text-sky-600 dark:text-sky-400"
                        : "text-muted-foreground hover:text-foreground hover:bg-secondary/70"
                    }`}
                  >
                    <Phone className="w-3.5 h-3.5" />
                    No. HP
                  </button>
                </div>

                <Input
                  placeholder={
                    type === "name" ? "Contoh: Tiqka, Wahyu, Mutiah" :
                    type === "sender" ? "Contoh: Nur Ramadhani, Budi" :
                    "Contoh: 08123456789"
                  }
                  value={value}
                  onChange={e => setValue(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && handleAdd()}
                  className="bg-secondary border-border text-foreground placeholder:text-muted-foreground/80 text-sm"
                />
                <Input
                  placeholder="Catatan (opsional)"
                  value={note}
                  onChange={e => setNote(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && handleAdd()}
                  className="bg-secondary border-border text-foreground placeholder:text-muted-foreground/80 text-sm"
                />
                <Button
                  onClick={handleAdd}
                  disabled={adding || !value.trim()}
                  className="bg-primary hover:bg-primary/90 text-white shrink-0"
                >
                  {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  <span className="ml-1">Tambah</span>
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Lists */}
          <div className="grid md:grid-cols-2 gap-4">
            {/* Blocked Names (OCR) */}
            <Card className="bg-card border-border/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:shadow-none">
              <CardHeader className="p-4 pb-3 border-b border-border">
                <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <User className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  Blokir Nama
                  <span className="ml-auto text-xs font-normal text-muted-foreground bg-secondary/70 px-2 py-0.5 rounded-full">
                    {names.length}
                  </span>
                </CardTitle>
                <p className="text-xs text-muted-foreground/80 mt-1">Berdasarkan nama hasil OCR resi</p>
              </CardHeader>
              <CardContent className="p-0">
                {loading ? (
                  <div className="p-6 text-center text-muted-foreground text-sm">Memuat...</div>
                ) : names.length === 0 ? (
                  <div className="p-6 text-center text-muted-foreground/80 text-sm">Belum ada nama yang diblokir</div>
                ) : (
                  <div className="divide-y divide-border">
                    {names.map(item => (
                      <div key={item.id} className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/70 transition-colors">
                        <div className="w-7 h-7 rounded-full bg-orange-500/10 flex items-center justify-center shrink-0">
                          <User className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{item.value}</p>
                          {item.note && <p className="text-xs text-muted-foreground/80 truncate">{item.note}</p>}
                        </div>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 text-muted-foreground/80 hover:text-rose-600 dark:text-rose-400 hover:bg-red-500/10 shrink-0"
                              disabled={deletingId === item.id}
                            >
                              {deletingId === item.id
                                ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                : <Trash2 className="w-3.5 h-3.5" />}
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Hapus blokir "{item.value}"?</AlertDialogTitle>
                              <AlertDialogDescription>
                                Nama ini tidak akan lagi otomatis dihapus saat OCR.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel className="bg-transparent border-border text-foreground/85 hover:bg-secondary">Batal</AlertDialogCancel>
                              <AlertDialogAction onClick={() => handleDelete(item.id)} className="bg-red-600 text-white hover:bg-red-700">Hapus</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Blocked Phones */}
            <Card className="bg-card border-border/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:shadow-none">
              <CardHeader className="p-4 pb-3 border-b border-border">
                <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <Phone className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  Blokir No. HP
                  <span className="ml-auto text-xs font-normal text-muted-foreground bg-secondary/70 px-2 py-0.5 rounded-full">
                    {phones.length}
                  </span>
                </CardTitle>
                <p className="text-xs text-muted-foreground/80 mt-1">Resi diabaikan sebelum upload</p>
              </CardHeader>
              <CardContent className="p-0">
                {loading ? (
                  <div className="p-6 text-center text-muted-foreground text-sm">Memuat...</div>
                ) : phones.length === 0 ? (
                  <div className="p-6 text-center text-muted-foreground/80 text-sm">Belum ada nomor yang diblokir</div>
                ) : (
                  <div className="divide-y divide-border">
                    {phones.map(item => (
                      <div key={item.id} className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/70 transition-colors">
                        <div className="w-7 h-7 rounded-full bg-blue-500/10 flex items-center justify-center shrink-0">
                          <Phone className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{item.value}</p>
                          {item.note && <p className="text-xs text-muted-foreground/80 truncate">{item.note}</p>}
                        </div>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 text-muted-foreground/80 hover:text-rose-600 dark:text-rose-400 hover:bg-red-500/10 shrink-0"
                              disabled={deletingId === item.id}
                            >
                              {deletingId === item.id
                                ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                : <Trash2 className="w-3.5 h-3.5" />}
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Hapus blokir "{item.value}"?</AlertDialogTitle>
                              <AlertDialogDescription>
                                Nomor ini tidak akan lagi otomatis dihapus saat OCR.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel className="bg-transparent border-border text-foreground/85 hover:bg-secondary">Batal</AlertDialogCancel>
                              <AlertDialogAction onClick={() => handleDelete(item.id)} className="bg-red-600 text-white hover:bg-red-700">Hapus</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Blocked Senders (WA pushName) */}
            <Card className="bg-card border-border/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:shadow-none md:col-span-2">
              <CardHeader className="p-4 pb-3 border-b border-border">
                <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Blokir Pengirim WA
                  <span className="ml-auto text-xs font-normal text-muted-foreground bg-secondary/70 px-2 py-0.5 rounded-full">
                    {senders.length}
                  </span>
                </CardTitle>
                <p className="text-xs text-muted-foreground/80 mt-1">Berdasarkan nama pengirim di WhatsApp. Resi diabaikan sebelum upload.</p>
              </CardHeader>
              <CardContent className="p-0">
                {loading ? (
                  <div className="p-6 text-center text-muted-foreground text-sm">Memuat...</div>
                ) : senders.length === 0 ? (
                  <div className="p-6 text-center text-muted-foreground/80 text-sm">Belum ada pengirim WA yang diblokir</div>
                ) : (
                  <div className="divide-y divide-border">
                    {senders.map(item => (
                      <div key={item.id} className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/70 transition-colors">
                        <div className="w-7 h-7 rounded-full bg-green-500/10 flex items-center justify-center shrink-0">
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{item.value}</p>
                          {item.note && <p className="text-xs text-muted-foreground/80 truncate">{item.note}</p>}
                        </div>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 text-muted-foreground/80 hover:text-rose-600 dark:text-rose-400 hover:bg-red-500/10 shrink-0"
                              disabled={deletingId === item.id}
                            >
                              {deletingId === item.id
                                ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                : <Trash2 className="w-3.5 h-3.5" />}
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Hapus blokir "{item.value}"?</AlertDialogTitle>
                              <AlertDialogDescription>
                                Pengirim ini tidak akan lagi diblokir sebelum upload.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel className="bg-transparent border-border text-foreground/85 hover:bg-secondary">Batal</AlertDialogCancel>
                              <AlertDialogAction onClick={() => handleDelete(item.id)} className="bg-red-600 text-white hover:bg-red-700">Hapus</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    </div>
  );
};

export default BlockedList;
