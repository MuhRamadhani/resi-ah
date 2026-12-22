import { useLocation, Link } from "react-router-dom";
import { useEffect } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MOTION_EASE } from "@/components/MotionPrimitives";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-background text-foreground p-6 overflow-hidden">
      <div className="fixed inset-0 subtle-grid-bg opacity-50 pointer-events-none" aria-hidden="true" />
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.36, ease: MOTION_EASE }}
        className="relative text-center bg-card border border-border rounded-2xl shadow-lg p-10 max-w-sm w-full"
      >
        <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-5">
          <Compass className="w-6 h-6" />
        </div>
        <h1 className="font-mono text-4xl font-bold tracking-tight mb-2 tabular-nums">404</h1>
        <p className="text-sm text-muted-foreground mb-6">
          Halaman yang kamu cari tidak ditemukan.
        </p>
        <Button asChild className="rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground gap-2">
          <Link to="/admin/dashboard">
            <ArrowLeft className="w-4 h-4" />
            Kembali ke Dashboard
          </Link>
        </Button>
      </motion.div>
    </div>
  );
};

export default NotFound;
