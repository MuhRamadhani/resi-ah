import { ReactNode, useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type AuthState = "checking" | "authorized" | "unauthorized";

type RequireAuthProps = {
  children: ReactNode;
};

/**
 * Protects all /admin/* routes so direct URL navigation without a valid
 * Supabase session + admin role redirects back to /admin/login.
 */
const RequireAuth = ({ children }: RequireAuthProps) => {
  const location = useLocation();
  const [status, setStatus] = useState<AuthState>("checking");

  useEffect(() => {
    let active = true;

    const verifySession = async (userId: string | null) => {
      if (!userId) {
        if (active) setStatus("unauthorized");
        return;
      }

      try {
        const { data: roleData, error } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", userId)
          .eq("role", "admin")
          .maybeSingle();

        if (!active) return;

        if (error || !roleData) {
          await supabase.auth.signOut();
          setStatus("unauthorized");
          return;
        }

        setStatus("authorized");
      } catch {
        if (active) setStatus("unauthorized");
      }
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      void verifySession(session?.user?.id ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session?.user?.id) {
        if (active) setStatus("unauthorized");
        return;
      }
      void verifySession(session.user.id);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  if (status === "checking") {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center gap-3 p-6">
        <div className="w-11 h-11 rounded-2xl bg-card border border-border shadow-soft flex items-center justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-primary" />
        </div>
        <p className="text-sm font-medium text-muted-foreground">Memeriksa sesi login...</p>
      </div>
    );
  }

  if (status === "unauthorized") {
    return <Navigate to="/admin/login" replace state={{ from: location }} />;
  }

  return <>{children}</>;
};

export default RequireAuth;
