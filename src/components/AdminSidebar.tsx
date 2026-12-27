import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  FileText,
  Users,
  BarChart3,
  Search,
  ChevronDown,
  ScanLine,
  FileUp,
  List,
  HardDrive,
  ShieldX,
  Wifi,
  Bell,
  CheckCircle2,
  ArrowLeftRight,
  LogOut,
  Loader2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import ThemeToggle from "./ThemeToggle";
import ThemeCustomizer from "./ThemeCustomizer";
import FullscreenToggle from "./FullscreenToggle";
import { useInsideAdminLayout } from "./AdminLayout";
import { MOTION_EASE, MOTION_SPRING } from "./MotionPrimitives";

type AdminSidebarProps = {
  /** "desktop" = fixed sidebar (hidden di mobile), "drawer" = isi menu untuk Sheet mobile */
  variant?: "desktop" | "drawer";
  /** dipanggil setelah menu di-klik (dipakai untuk menutup drawer) */
  onNavigate?: () => void;
  /** true when rendered by persistent AdminLayout */
  persistent?: boolean;
};

type NavItem = {
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: "primary" | "destructive" | "success";
};

const primaryNav: NavItem[] = [
  { label: "Dashboard", path: "/admin/dashboard", icon: LayoutDashboard, tone: "primary" },
  { label: "Payment", path: "/admin/parse-pembayaran", icon: FileText, tone: "primary" },
  { label: "Create Group", path: "/admin/create-group", icon: Users, tone: "primary" },
  { label: "Laporan Bulanan", path: "/admin/monthly-report", icon: BarChart3, tone: "primary" },
];

const autoMatchSubNav: NavItem[] = [
  { label: "Auto Matching", path: "/admin/auto-matching", icon: ScanLine, tone: "primary" },
  { label: "Cocokkan Pending", path: "/admin/cocokkan-pending", icon: ArrowLeftRight, tone: "primary" },
  { label: "Unggah Transaksi", path: "/admin/upload-video", icon: FileUp, tone: "primary" },
  { label: "Transaksi Masuk", path: "/admin/transactions", icon: List, tone: "primary" },
];

const systemNav: NavItem[] = [
  { label: "Storage", path: "/admin/storage", icon: HardDrive, tone: "primary" },
  { label: "Daftar Blokir", path: "/admin/blocked-list", icon: ShieldX, tone: "destructive" },
  { label: "WA Connection", path: "/admin/wa-connection", icon: Wifi, tone: "primary" },
  { label: "Notifikasi WA", path: "/admin/notification-settings", icon: Bell, tone: "primary" },
];

const activeToneClasses = {
  primary: {
    text: "text-primary font-semibold",
    pill: "bg-accent border border-primary/15",
    bar: "bg-primary",
  },
  destructive: {
    text: "text-destructive font-semibold",
    pill: "bg-destructive/10 border border-destructive/15",
    bar: "bg-destructive",
  },
  success: {
    text: "text-emerald-700 dark:text-emerald-400 font-semibold",
    pill: "bg-emerald-500/12 border border-emerald-500/20",
    bar: "bg-emerald-500",
  },
};

const AdminSidebar = ({ variant = "desktop", onNavigate, persistent = false }: AdminSidebarProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const insideLayout = useInsideAdminLayout();
  const [autoMatchOpen, setAutoMatchOpen] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);

  if (variant === "desktop" && insideLayout && !persistent) {
    return null;
  }

  const isActive = (path: string) => location.pathname === path;
  const isAutoMatchSection = autoMatchSubNav.some((item) => item.path === location.pathname);
  const idPrefix = variant === "drawer" ? "drawer" : "desktop";

  const go = (path: string) => {
    navigate(path);
    onNavigate?.();
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await supabase.auth.signOut();
    } finally {
      setLoggingOut(false);
      onNavigate?.();
      navigate("/admin/login", { replace: true });
    }
  };

  const shellClass =
    variant === "drawer"
      ? "flex flex-col w-full h-full bg-sidebar text-sidebar-foreground"
      : "hidden lg:flex flex-col w-56 bg-sidebar text-sidebar-foreground border-r border-sidebar-border fixed inset-y-0 left-0 z-30 shadow-[1px_0_0_rgba(15,23,42,0.03)]";

  const renderNavButton = (item: NavItem, compact = false) => {
    const active = isActive(item.path);
    const Icon = item.icon;
    const tone = activeToneClasses[item.tone ?? "primary"];

    return (
      <motion.button
        key={item.path}
        type="button"
        onClick={() => go(item.path)}
        whileHover={{ x: 2 }}
        whileTap={{ scale: 0.985 }}
        transition={{ duration: 0.14, ease: MOTION_EASE }}
        className={`relative w-full flex items-center gap-2.5 ${
          variant === "drawer"
            ? "px-3.5 py-3 min-h-[44px] text-sm"
            : compact
            ? "px-3 py-2 text-[13px]"
            : "px-3 py-2.5 text-sm"
        } rounded-xl font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          active
            ? tone.text
            : "text-sidebar-foreground hover:text-foreground hover:bg-secondary/80"
        }`}
      >
        {active && (
          <>
            <motion.span
              layoutId={`${idPrefix}-sidebar-active-pill`}
              transition={MOTION_SPRING}
              className={`absolute inset-0 rounded-xl ${tone.pill}`}
              aria-hidden="true"
            />
            <motion.span
              layoutId={`${idPrefix}-sidebar-active-bar`}
              transition={MOTION_SPRING}
              className={`absolute left-0 top-2 bottom-2 w-[3px] rounded-full ${tone.bar}`}
              aria-hidden="true"
            />
          </>
        )}
        <Icon className={`relative z-10 w-4 h-4 shrink-0 ${active ? "scale-105" : ""}`} />
        <span className="relative z-10 truncate">{item.label}</span>
      </motion.button>
    );
  };

  return (
    <aside className={shellClass}>
      {/* Brand header */}
      <div className="px-4 py-4 border-b border-sidebar-border">
        <button
          type="button"
          onClick={() => go("/admin/dashboard")}
          className="flex items-center gap-3 w-full text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl p-1"
        >
          <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shrink-0 shadow-sm shadow-primary/25 transition-transform duration-200 group-hover:scale-105">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-bold text-foreground text-sm tracking-tight leading-tight truncate">
              Resi AH
            </h2>
            <p className="text-[11px] text-muted-foreground leading-tight mt-0.5 truncate">
              Validasi &amp; Payment
            </p>
          </div>
        </button>
      </div>

      {/* Navigation groups */}
      <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
        <div className="space-y-1">
          <p className="px-3 mb-1.5 text-[11px] font-semibold text-muted-foreground/80">
            Operasional
          </p>
          {primaryNav.map((item) => renderNavButton(item))}
        </div>

        {/* Auto Match (OCR) Accordion */}
        <div className="space-y-1">
          <p className="px-3 mb-1.5 text-[11px] font-semibold text-muted-foreground/80">
            Otomasi OCR
          </p>
          <button
            type="button"
            onClick={() => setAutoMatchOpen((prev) => !prev)}
            className={`w-full flex items-center gap-2.5 px-3 ${
              variant === "drawer" ? "py-3 min-h-[44px]" : "py-2.5"
            } rounded-xl font-medium text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              isAutoMatchSection
                ? "text-primary bg-primary/5"
                : "text-sidebar-foreground hover:text-foreground hover:bg-secondary/80"
            }`}
          >
            <Search className="w-4 h-4 shrink-0" />
            <span className="flex-1 text-left whitespace-nowrap truncate">Auto Match</span>
            <motion.span
              animate={{ rotate: autoMatchOpen ? 0 : -90 }}
              transition={{ duration: 0.2, ease: MOTION_EASE }}
              className="shrink-0 flex items-center"
            >
              <ChevronDown className="w-3.5 h-3.5 opacity-70" />
            </motion.span>
          </button>

          <AnimatePresence initial={false}>
            {autoMatchOpen && (
              <motion.div
                key="automatch-submenu"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.22, ease: MOTION_EASE }}
                className="overflow-hidden"
              >
                <div className="ml-3 pl-2.5 mt-1 border-l border-sidebar-border space-y-0.5">
                  {autoMatchSubNav.map((item) => renderNavButton(item, true))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="space-y-1">
          <p className="px-3 mb-1.5 text-[11px] font-semibold text-muted-foreground/80">
            Sistem
          </p>
          {systemNav.map((item) => renderNavButton(item))}
        </div>
      </nav>

      {/* Footer profile + fullscreen, theme switcher & logout */}
      <div className="p-3 border-t border-sidebar-border">
        <div className="p-2.5 rounded-2xl bg-secondary/70 border border-border/80 space-y-2 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-primary/15 text-primary flex items-center justify-center font-bold text-xs shrink-0">
              AH
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-foreground truncate">Admin AH</p>
              <p className="text-[11px] text-muted-foreground truncate">Super Admin</p>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-border/70">
            <span className="text-[11px] text-muted-foreground font-medium pl-0.5">Tampilan</span>
            <div className="flex items-center gap-1 shrink-0">
              <ThemeCustomizer />
              <FullscreenToggle />
              <ThemeToggle />
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            aria-label="Logout dari dashboard"
            className="w-full flex items-center justify-center gap-2 h-8 rounded-xl border border-destructive/20 bg-destructive/10 hover:bg-destructive/15 text-destructive text-xs font-semibold transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive/40"
          >
            {loggingOut ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <LogOut className="w-3.5 h-3.5" />
            )}
            <span>{loggingOut ? "Keluar..." : "Logout"}</span>
          </button>
        </div>
      </div>
    </aside>
  );
};

export default AdminSidebar;
