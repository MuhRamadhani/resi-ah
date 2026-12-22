import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Maximize2, Minimize2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

const getIsFullscreen = () => {
  if (typeof document === "undefined") return false;
  const doc = document as FullscreenDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
};

interface FullscreenToggleProps {
  className?: string;
}

const FullscreenToggle = ({ className = "" }: FullscreenToggleProps) => {
  const [isFullscreen, setIsFullscreen] = useState<boolean>(getIsFullscreen);
  const { toast } = useToast();

  useEffect(() => {
    const sync = () => setIsFullscreen(getIsFullscreen());
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("webkitfullscreenchange", sync);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("webkitfullscreenchange", sync);
    };
  }, []);

  const toggleFullscreen = async () => {
    const doc = document as FullscreenDocument;
    const el = document.documentElement as FullscreenElement;

    try {
      if (getIsFullscreen()) {
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      } else {
        if (el.requestFullscreen) {
          await el.requestFullscreen();
        } else if (el.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
        } else {
          toast({
            title: "Layar penuh tidak didukung",
            description: "Di iPhone, gunakan menu Bagikan lalu 'Tambahkan ke Layar Utama' untuk tampilan penuh.",
          });
        }
      }
    } catch {
      toast({
        title: "Tidak bisa masuk layar penuh",
        description: "Browser membatasi mode layar penuh pada jendela ini. Coba buka langsung di tab baru.",
        variant: "destructive",
      });
    }
  };

  return (
    <motion.button
      type="button"
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.93 }}
      onClick={toggleFullscreen}
      aria-label={isFullscreen ? "Keluar layar penuh" : "Mode layar penuh"}
      title={isFullscreen ? "Keluar layar penuh" : "Layar penuh"}
      className={`relative inline-flex items-center justify-center w-9 h-9 rounded-xl border border-border bg-secondary/75 hover:bg-secondary text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring overflow-hidden shrink-0 ${className}`}
    >
      <AnimatePresence mode="wait" initial={false}>
        {isFullscreen ? (
          <motion.span
            key="exit"
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.7 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="flex items-center justify-center text-primary"
          >
            <Minimize2 className="w-4 h-4" />
          </motion.span>
        ) : (
          <motion.span
            key="enter"
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.7 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="flex items-center justify-center"
          >
            <Maximize2 className="w-4 h-4" />
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
};

export default FullscreenToggle;
