import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { deleteMessage, sendReaction } from "../_shared/wasender.ts";
import { requireAdminOrService } from "../_shared/requireAdmin.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const auth = await requireAdminOrService(req, supabase);
    if (!auth.ok) return json({ error: auth.error }, auth.status);

    const { entry_id } = await req.json();
    if (!entry_id) return json({ error: "entry_id required" }, 400);

    const { data: entry, error: fetchErr } = await supabase
      .from("payment_entries")
      .select("id, group_id, approved_at, approved_msg_id, key_json, message_json")
      .eq("id", entry_id)
      .maybeSingle();

    if (fetchErr || !entry) return json({ error: "Entry not found" }, 404);

    const warnings: string[] = [];
    const wasApproved = !!entry.approved_at || !!entry.approved_msg_id;
    let deletedMsg = false;
    let reacted = false;

    // 1. Jika sebelumnya sudah Approved, hapus pesan "Approved ✅" untuk semua orang di grup.
    if (wasApproved) {
      if (entry.approved_msg_id) {
        const delRes = await deleteMessage(entry.approved_msg_id);
        if (delRes.ok) {
          deletedMsg = true;
        } else {
          warnings.push("Pesan Approved di grup gagal dihapus (kemungkinan lewat batas waktu hapus WhatsApp).");
        }
      } else {
        warnings.push("ID pesan Approved tidak tersimpan, jadi hapus manual di grup jika masih ada.");
      }
    }

    // 2. Kirim reaction ⌛ ke pesan payment asli di WhatsApp.
    if (entry.key_json) {
      const savedKey = typeof entry.key_json === "string" ? JSON.parse(entry.key_json) : entry.key_json;
      const keyId = savedKey?.id;
      const remoteJid = savedKey?.remoteJid || entry.group_id || "";
      if (keyId && remoteJid) {
        const reactRes = await sendReaction(
          {
            id: keyId,
            remoteJid,
            fromMe: savedKey?.fromMe ?? false,
            participant: savedKey?.participant || undefined,
          },
          "⌛",
        );
        if (reactRes.ok) {
          reacted = true;
        } else {
          warnings.push("Reaction ⌛ gagal dikirim ke WhatsApp.");
        }
      } else {
        warnings.push("Data pesan WA tidak lengkap, reaction ⌛ tidak terkirim.");
      }
    } else {
      warnings.push("Pesan tidak memiliki key_json, reaction ⌛ tidak terkirim.");
    }

    // 3. Tandai status menjadi Pending dan bersihkan approved_at + approved_msg_id.
    const pendingAt = new Date().toISOString();
    const { error: updErr } = await supabase
      .from("payment_entries")
      .update({
        pending_at: pendingAt,
        approved_at: null,
        approved_msg_id: null,
      })
      .eq("id", entry_id);

    // Fallback aman jika migrasi kolom pending_at belum dijalankan di Supabase.
    if (updErr) {
      const isMissingCol =
        updErr.code === "42703" || String(updErr.message || "").includes("pending_at");
      if (!isMissingCol) {
        return json({ error: `Gagal update status: ${updErr.message}` }, 500);
      }
      await supabase
        .from("payment_entries")
        .update({ approved_at: null, approved_msg_id: null })
        .eq("id", entry_id);
      warnings.push("Kolom pending_at belum ada di database, jalankan migrasi SQL terbaru.");
    }

    return json({
      success: true,
      pending_at: pendingAt,
      revoked: wasApproved,
      deleted_msg: deletedMsg,
      reacted,
      ...(warnings.length > 0 ? { warning: warnings.join(" ") } : {}),
    });
  } catch (e) {
    console.error("pending-payment error:", e);
    return json({ error: String(e) }, 500);
  }
});
