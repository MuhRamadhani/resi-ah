import { Toaster as Sonner, toast } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      position="top-center"
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            "group toast rounded-2xl bg-card text-foreground border border-border shadow-[0_12px_36px_-10px_rgba(15,23,42,0.18)] dark:shadow-[0_14px_40px_-10px_rgba(0,0,0,0.6)]",
          title: "text-sm font-semibold text-foreground",
          description: "text-xs text-muted-foreground",
          actionButton: "rounded-xl bg-primary text-primary-foreground",
          cancelButton: "rounded-xl bg-secondary text-foreground",
          error: "border-rose-500/35",
          success: "border-emerald-500/35",
        },
      }}
      {...props}
    />
  );
};

export { Toaster, toast };
