import { ReactNode, useEffect, useState } from "react";
import { motion, useSpring, useTransform } from "framer-motion";

export const MOTION_EASE = [0.16, 1, 0.3, 1] as const;

export const MOTION_SPRING = {
  type: "spring" as const,
  stiffness: 420,
  damping: 34,
  mass: 0.75,
};

interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}

/** GPU-composited scroll reveal that triggers once and never traps content invisible. */
export function ScrollReveal({ children, className, delay = 0, y = 14 }: ScrollRevealProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: "some" }}
      transition={{ duration: 0.36, delay, ease: MOTION_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface MotionCardProps {
  children: ReactNode;
  className?: string;
  delay?: number;
}

/** Crisp single-elevation card with gentle entrance and hover lift. */
export function MotionCard({ children, className, delay = 0 }: MotionCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, delay, ease: MOTION_EASE }}
      whileHover={{ y: -2, transition: { duration: 0.18, ease: MOTION_EASE } }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/** Smooth count-up numeric display using tabular numerals. */
export function AnimatedNumber({ value, className }: { value: number; className?: string }) {
  const spring = useSpring(value, { stiffness: 160, damping: 24, mass: 0.6 });
  const display = useTransform(spring, (current) => Math.round(current).toLocaleString("id-ID"));
  const [text, setText] = useState(() => value.toLocaleString("id-ID"));

  useEffect(() => {
    spring.set(value);
    const unsub = display.on("change", (v) => setText(v));
    return () => unsub();
  }, [value, spring, display]);

  return <span className={`tabular-nums ${className ?? ""}`}>{text}</span>;
}

export interface SegmentedTabOption<T extends string> {
  value: T;
  label: string;
  count?: number;
  accent?: "default" | "warning" | "success" | "destructive";
}

interface SmoothSegmentedTabsProps<T extends string> {
  options: SegmentedTabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  layoutId: string;
  className?: string;
  fullWidth?: boolean;
  size?: "sm" | "md";
}

const activeTextMap: Record<string, string> = {
  default: "text-foreground",
  warning: "text-amber-600 dark:text-amber-300",
  success: "text-emerald-600 dark:text-emerald-300",
  destructive: "text-rose-600 dark:text-rose-300",
};

/** Interactive segmented control with a spring-sliding shared-element indicator. */
export function SmoothSegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  className = "",
  fullWidth = false,
  size = "sm",
}: SmoothSegmentedTabsProps<T>) {
  return (
    <div
      role="tablist"
      className={`${
        fullWidth
          ? "grid w-full items-center gap-1"
          : "inline-flex items-center gap-1 overflow-x-auto max-w-full"
      } p-1 rounded-xl bg-secondary/80 border border-border/80 ${className}`}
      style={fullWidth ? { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` } : undefined}
    >
      {options.map((opt) => {
        const isActive = opt.value === value;
        const accentKey = opt.accent ?? "default";
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(opt.value)}
            className={`relative inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              size === "md" ? "px-3 py-2 text-[13px]" : "px-3 py-1.5 text-xs"
            } ${
              isActive
                ? activeTextMap[accentKey]
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {isActive && (
              <motion.span
                layoutId={layoutId}
                transition={MOTION_SPRING}
                className="absolute inset-0 rounded-lg bg-card border border-border shadow-sm"
                aria-hidden="true"
              />
            )}
            <span className="relative z-10">{opt.label}</span>
            {typeof opt.count === "number" && (
              <span
                className={`relative z-10 font-mono text-[11px] tabular-nums ${
                  isActive ? "opacity-85" : "opacity-55"
                }`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
