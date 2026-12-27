import { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

/**
 * Verifies that an incoming Edge Function request comes from either:
 * 1) An internal Edge Function call presenting the exact SUPABASE_SERVICE_ROLE_KEY, or
 * 2) A valid Supabase Auth user whose user_roles row has role = 'admin'.
 */
export async function requireAdminOrService(
  req: Request,
  supabase: SupabaseClient,
): Promise<{ ok: true; userId: string | null; isService: boolean } | { ok: false; status: number; error: string }> {
  const authHeader = req.headers.get("Authorization") || "";
  if (!authHeader.startsWith("Bearer ")) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (serviceKey && timingSafeEqual(token, serviceKey)) {
    return { ok: true, userId: null, isService: true };
  }

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user?.id) {
    return { ok: false, status: 401, error: "Invalid or expired session" };
  }

  const { data: roleRow, error: roleError } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", data.user.id)
    .eq("role", "admin")
    .maybeSingle();

  if (roleError || !roleRow) {
    return { ok: false, status: 403, error: "Forbidden: admin role required" };
  }

  return { ok: true, userId: data.user.id, isService: false };
}
