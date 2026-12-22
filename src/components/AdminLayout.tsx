import { createContext, useContext, useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence, useScroll, useSpring } from "framer-motion";
import {
  ArrowUp,
  LayoutDashboard,
  FileText,
  BarChart3,
  List,
  Menu,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import AdminSidebar from "./AdminSidebar";
import { MOTION_EASE, MOTION_SPRING } from "./MotionPrimitives";

const AdminShellContext = createContext(false);

export const useInsideAdminLayout = () => useContext(AdminShellContext);

const mobileTabs = [
  { label: "Dashboard", path: "/admin/dashboard", icon: LayoutDashboard },
  { label: "Payment", path: "/admin/parse-pembayaran", icon: FileText },
  { label: "Transaksi", path: "/admin/transactions", icon: List },
  { label: "Laporan", path: "/admin/monthly-report", icon: BarChart3 },
];

/**
 * Persistent layout wrapper for all authenticated admin routes.
 * - Verifies Supabase session + admin role centrally across every admin page.
 * - Desktop: fixed persistent sidebar with gliding layoutId tab indicator.
 * - Mobile: thumb-friendly fixed bottom tab bar + slide-in menu drawer.
 */
const AdminLayout = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [moreOpen, setMoreOpen] = useState(false);
  const [authStatus, setAuthStatus] = useState<"checking" | "authorized">("checking");

  const { scrollYProgress, scrollY } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 32,
    restDelta: 0.001,
  });
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    let active = true;

    const verifyAdmin = async (userId: string | null) => {
      if (!userId) {
        if (active) navigate("/admin/login", { replace: true });
        return;
      }
      const { data: roleData, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId)
        .eq("role", "admin")
        .maybeSingle();

      if (!active) return;
      if (error || !roleData) {
        await supabase.auth.signOut();
        navigate("/admin/login", { replace: true });
        return;
      }
      setAuthStatus("authorized");
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      verifyAdmin(session?.user?.id ?? null);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        if (active) {
          setAuthStatus("checking");
          navigate("/admin/login", { replace: true });
        }
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [navigate]);

  useEffect(() => {
    const unsub = scrollY.on("change", (latest) => {
      setShowTop(latest > 340);
    });
    return () => unsub();
  }, [scrollY]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    setMoreOpen(false);
  }, [location.pathname]);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const isMenuRoute = !mobileTabs.some((tab) => tab.path === location.pathname);

  if (authStatus !== "authorized") {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center gap-3 px-4">
        <div className="w-12 h-12 rounded-2xl bg-primary/15 text-primary flex items-center justify-center shadow-sm">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin text-primary" />
          <span>Memverifikasi akses admin...</span>
        </div>
      </div>
    );
  }

  return (
    <AdminShellContext.Provider value={true}>
      <div className="relative min-h-screen bg-background text-foreground">
        {/* Global scroll progress hairline */}
        <motion.div
          style={{ scaleX }}
          className="fixed top-0 left-0 right-0 h-[3px] bg-primary origin-left z-50 pointer-events-none"
          aria-hidden="true"
        />

        {/* Persistent desktop sidebar */}
        <AdminSidebar variant="desktop" persistent />

        {/* Route transition container with bottom safe space for floating mobile dock */}
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0, transitionEnd: { transform: "none" } }}
          transition={{ duration: 0.24, ease: MOTION_EASE }}
          className="min-h-screen pb-24 lg:pb-0"
        >
          <Outlet />
        </motion.div>

        {/* Floating scroll-to-top button (positioned cleanly above mobile dock) */}
        <AnimatePresence>
          {showTop && (
            <motion.button
              type="button"
              onClick={scrollToTop}
              initial={{ opacity: 0, scale: 0.85, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.85, y: 12 }}
              whileHover={{ scale: 1.08, y: -2 }}
              whileTap={{ scale: 0.94 }}
              transition={{ duration: 0.18, ease: MOTION_EASE }}
              aria-label="Kembali ke atas"
              title="Kembali ke atas"
              className="fixed bottom-24 right-4 lg:bottom-6 lg:right-6 z-40 w-10 h-10 rounded-full bg-card border border-border shadow-lg flex items-center justify-center text-foreground hover:border-primary/50 hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowUp className="w-4 h-4" />
            </motion.button>
          )}
        </AnimatePresence>

        {/* Mobile Floating Bottom Navigation Dock */}
        <div className="lg:hidden fixed bottom-3 inset-x-3 z-40 pb-safe pointer-events-none">
          <nav
            aria-label="Navigasi utama mobile"
            className="pointer-events-auto max-w-md mx-auto rounded-2xl bg-card/95 backdrop-blur-xl border border-border/90 p-1.5 shadow-[0_10px_30px_-10px_rgba(15,23,42,0.2)] dark:shadow-[0_14px_38px_-10px_rgba(0,0,0,0.65)]"
          >
            <div className="grid grid-cols-5 items-center gap-1">
              {mobileTabs.map((tab) => {
                const Icon = tab.icon;
                const active = location.pathname === tab.path;
                return (
                  <button
                    key={tab.path}
                    type="button"
                    onClick={() => navigate(tab.path)}
                    className={`relative flex flex-col items-center justify-center h-12 min-h-[44px] rounded-xl gap-0.5 transition-colors focus-visible:outline-none ${
                      active ? "text-primary font-semibold" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="mobile-bottom-active-pill"
                        transition={MOTION_SPRING}
                        className="absolute inset-0 rounded-xl bg-primary/12 border border-primary/15"
                        aria-hidden="true"
                      />
                    )}
                    <Icon className="relative z-10 w-[18px] h-[18px]" />
                    <span className="relative z-10 text-[10px] leading-none tracking-tight whitespace-nowrap">
                      {tab.label}
                    </span>
                  </button>
                );
              })}

              {/* More Menu Drawer Trigger */}
              <button
                type="button"
                onClick={() => setMoreOpen(true)}
                className={`relative flex flex-col items-center justify-center h-12 min-h-[44px] rounded-xl gap-0.5 transition-colors focus-visible:outline-none ${
                  isMenuRoute || moreOpen
                    ? "text-primary font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                aria-label="Buka semua menu"
              >
                {(isMenuRoute || moreOpen) && (
                  <motion.span
                    layoutId="mobile-bottom-active-pill"
                    transition={MOTION_SPRING}
                    className="absolute inset-0 rounded-xl bg-primary/12 border border-primary/15"
                    aria-hidden="true"
                  />
                )}
                <Menu className="relative z-10 w-[18px] h-[18px]" />
                <span className="relative z-10 text-[10px] leading-none tracking-tight whitespace-nowrap">
                  Menu
                </span>
              </button>
            </div>
          </nav>
        </div>

        {/* Mobile All-Menu Sheet Drawer */}
        <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
          <SheetContent side="left" className="p-0 w-72 max-w-[82vw] bg-sidebar border-r border-sidebar-border">
            <SheetTitle className="sr-only">Menu Navigasi Resi AH</SheetTitle>
            <AdminSidebar variant="drawer" onNavigate={() => setMoreOpen(false)} />
          </SheetContent>
        </Sheet>
      </div>
    </AdminShellContext.Provider>
  );
};

export default AdminLayout;
