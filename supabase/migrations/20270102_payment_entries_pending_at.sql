-- Tambah kolom pending_at di payment_entries untuk membedakan status awal "Menunggu"
-- dengan status "Pending" (setelah admin klik tombol Pending dan bot react ⌛).
ALTER TABLE public.payment_entries
  ADD COLUMN IF NOT EXISTS pending_at timestamptz;
