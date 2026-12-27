import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ShieldCheck,
  Loader2,
  ArrowRight,
  Eye,
  EyeOff,
  CheckCircle2,
  ScanLine,
  MessageCircle,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import ThemeToggle from "@/components/ThemeToggle";
import { MOTION_EASE } from "@/components/MotionPrimitives";

const highlights = [
  {
    icon: CheckCircle2,
    title: "Validasi Resi Real-Time",
    desc: "Cek, edit, setujui, atau tolak bukti transfer dalam hitungan detik.",
  },
  {
    icon: ScanLine,
    title: "Auto Match OCR",
    desc: "Cocokkan mutasi masuk dengan resi pending secara otomatis.",
  },
  {
    icon: MessageCircle,
    title: "Integrasi WhatsApp",
    desc: "Kirim notifikasi approval dan parsing data payment langsung dari WA.",
  },
];

function getSafeAdminRedirect(state: unknown): string {
  const from = (state as { from?: { pathname?: string } } | null)?.from?.pathname;
  if (
    typeof from === "string" &&
    from.startsWith("/admin/") &&
    !from.startsWith("/admin/login") &&
    !from.includes("\\") &&
    !from.includes("://")
  ) {
    return from;
  }
  return "/admin/dashboard";
}

const AdminLogin = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!active || !session?.user?.id) return;
      const { data: roleData } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", session.user.id)
        .eq("role", "admin")
        .maybeSingle();
      if (active && roleData) {
        navigate(getSafeAdminRedirect(location.state), { replace: true });
      }
    });
    return () => {
      active = false;
    };
  }, [navigate, location.state]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) throw error;

      const { data: roleData, error: roleError } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", data.user.id)
        .eq("role", "admin")
        .maybeSingle();

      if (roleError) throw roleError;

      if (!roleData) {
        await supabase.auth.signOut();
        toast({ title: "Akses ditolak", description: "Anda bukan admin.", variant: "destructive" });
        return;
      }

      navigate(getSafeAdminRedirect(location.state), { replace: true });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      toast({ title: "Login gagal", description: message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground grid lg:grid-cols-12 relative overflow-hidden">
      {/* Top right theme switcher */}
      <div className="fixed top-4 right-4 sm:top-6 sm:right-6 z-30">
        <ThemeToggle />
      </div>

      {/* Left atmospheric brand panel (desktop) */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative flex-col justify-between p-12 xl:p-16 bg-gradient-to-br from-teal-900 via-teal-800 to-slate-900 text-white overflow-hidden">
        <div
          className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_25%_20%,rgba(94,234,212,0.45),transparent_55%),radial-gradient(circle_at_80%_80%,rgba(16,185,129,0.35),transparent_50%)]"
          aria-hidden="true"
        />
        <div
          className="absolute -right-24 -bottom-24 w-96 h-96 rounded-full border border-white/10"
          aria-hidden="true"
        />
        <div
          className="absolute -right-12 -bottom-12 w-64 h-64 rounded-full border border-white/10"
          aria-hidden="true"
        />

        {/* Brand mark */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: MOTION_EASE }}
          className="relative z-10 flex items-center gap-3"
        >
          <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur-md border border-white/20 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-teal-200" />
          </div>
          <span className="text-lg font-bold tracking-tight">Resi AH</span>
        </motion.div>

        {/* Main message */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.08, ease: MOTION_EASE }}
          className="relative z-10 max-w-lg space-y-6"
        >
          <h2 className="text-3xl xl:text-4xl font-bold leading-tight tracking-tight [text-wrap:balance]">
            Kelola validasi resi &amp; pembayaran lebih cepat dari satu tempat.
          </h2>
          <p className="text-teal-100/85 text-base leading-relaxed">
            Dirancang agar nyaman di layar komputer maupun ponsel, semua transaksi, pencocokan OCR, dan laporan bulanan tetap rapi.
          </p>

          <div className="space-y-4 pt-3">
            {highlights.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.36, delay: 0.16 + idx * 0.07, ease: MOTION_EASE }}
                  className="flex items-start gap-3.5"
                >
                  <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-4 h-4 text-teal-200" />
                  </div>
                  <div>
                    <p className="font-semibold text-sm text-white">{item.title}</p>
                    <p className="text-xs text-teal-100/75 mt-0.5 leading-relaxed">{item.desc}</p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </motion.div>

        <p className="relative z-10 text-xs text-teal-200/70">
          Dashboard Operasional Resi AH
        </p>
      </div>

      {/* Right login form panel (full width on mobile) */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col items-center justify-center p-5 sm:p-10 relative">
        <div className="fixed inset-0 subtle-grid-bg opacity-45 pointer-events-none lg:hidden" aria-hidden="true" />

        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.42, ease: MOTION_EASE }}
          className="relative w-full max-w-[400px]"
        >
          {/* Mobile brand header */}
          <div className="flex flex-col items-center text-center mb-7 lg:items-start lg:text-left">
            <div className="lg:hidden w-14 h-14 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center mb-4 shadow-lg shadow-primary/25">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
              Masuk Admin
            </h1>
            <p className="text-sm text-muted-foreground mt-1.5">
              Gunakan akun admin Anda untuk mengakses panel Resi AH.
            </p>
          </div>

          <div className="card-elevated p-6 sm:p-8">
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-xs font-semibold text-foreground/85">
                  Email Admin
                </Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@example.com"
                  autoComplete="email"
                  required
                  className="bg-secondary/60 border-border text-foreground placeholder:text-muted-foreground/70 focus-visible:ring-primary h-12 rounded-xl text-sm transition-colors"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-xs font-semibold text-foreground/85">
                  Password
                </Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    autoComplete="current-password"
                    required
                    className="bg-secondary/60 border-border text-foreground placeholder:text-muted-foreground/70 focus-visible:ring-primary h-12 rounded-xl pr-12 text-sm transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <motion.div whileHover={{ y: -1 }} whileTap={{ scale: 0.99 }} className="pt-2">
                <Button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-sm shadow-md shadow-primary/20 transition-all gap-2"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Memproses...</span>
                    </>
                  ) : (
                    <>
                      <span>Masuk ke Dashboard</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </Button>
              </motion.div>
            </form>
          </div>

          <p className="text-center lg:text-left text-xs text-muted-foreground mt-6 lg:hidden">
            Resi AH &middot; Validasi &amp; Payment
          </p>
        </motion.div>
      </div>
    </div>
  );
};

export default AdminLogin;
