-- Hardened Row Level Security (RLS) migration for admin-only operational tables.
-- Idempotent (safe to re-run): drops old permissive policies and existing same-name policies first.
-- Apply in Supabase SQL Editor ONLY after confirming every admin account
-- has a matching row in public.user_roles with role = 'admin'.

-- 1) receipts: restrict SELECT / UPDATE / DELETE to admins
DROP POLICY IF EXISTS "Authenticated users can view receipts" ON public.receipts;
DROP POLICY IF EXISTS "Authenticated users can update receipts" ON public.receipts;
DROP POLICY IF EXISTS "Authenticated users can delete receipts" ON public.receipts;
DROP POLICY IF EXISTS "Admins can view receipts" ON public.receipts;
DROP POLICY IF EXISTS "Admins can update receipts" ON public.receipts;
DROP POLICY IF EXISTS "Admins can delete receipts" ON public.receipts;

CREATE POLICY "Admins can view receipts"
ON public.receipts FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE POLICY "Admins can update receipts"
ON public.receipts FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE POLICY "Admins can delete receipts"
ON public.receipts FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role));

-- 2) payment_entries: restrict authenticated access to admins (keep service_insert for service_role)
DO $$
BEGIN
  IF to_regclass('public.payment_entries') IS NOT NULL THEN
    DROP POLICY IF EXISTS "auth_select" ON public.payment_entries;
    DROP POLICY IF EXISTS "auth_delete" ON public.payment_entries;
    DROP POLICY IF EXISTS "Authenticated users can view payment_entries" ON public.payment_entries;
    DROP POLICY IF EXISTS "Authenticated users can update payment_entries" ON public.payment_entries;
    DROP POLICY IF EXISTS "Authenticated users can delete payment_entries" ON public.payment_entries;
    DROP POLICY IF EXISTS "Authenticated users can insert payment_entries" ON public.payment_entries;
    DROP POLICY IF EXISTS "Admins can select payment_entries" ON public.payment_entries;
    DROP POLICY IF EXISTS "Admins can insert payment_entries" ON public.payment_entries;
    DROP POLICY IF EXISTS "Admins can update payment_entries" ON public.payment_entries;
    DROP POLICY IF EXISTS "Admins can delete payment_entries" ON public.payment_entries;

    CREATE POLICY "Admins can select payment_entries"
    ON public.payment_entries FOR SELECT
    TO authenticated
    USING (public.has_role(auth.uid(), 'admin'::public.app_role));

    CREATE POLICY "Admins can insert payment_entries"
    ON public.payment_entries FOR INSERT
    TO authenticated
    WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

    CREATE POLICY "Admins can update payment_entries"
    ON public.payment_entries FOR UPDATE
    TO authenticated
    USING (public.has_role(auth.uid(), 'admin'::public.app_role))
    WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

    CREATE POLICY "Admins can delete payment_entries"
    ON public.payment_entries FOR DELETE
    TO authenticated
    USING (public.has_role(auth.uid(), 'admin'::public.app_role));
  END IF;
END $$;

-- 3) payment_whitelist: restrict authenticated access to admins
DO $$
BEGIN
  IF to_regclass('public.payment_whitelist') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Allow authenticated update" ON public.payment_whitelist;
    DROP POLICY IF EXISTS "Authenticated users can view payment_whitelist" ON public.payment_whitelist;
    DROP POLICY IF EXISTS "Authenticated users can insert payment_whitelist" ON public.payment_whitelist;
    DROP POLICY IF EXISTS "Authenticated users can update payment_whitelist" ON public.payment_whitelist;
    DROP POLICY IF EXISTS "Authenticated users can delete payment_whitelist" ON public.payment_whitelist;
    DROP POLICY IF EXISTS "Admins can select payment_whitelist" ON public.payment_whitelist;
    DROP POLICY IF EXISTS "Admins can insert payment_whitelist" ON public.payment_whitelist;
    DROP POLICY IF EXISTS "Admins can update payment_whitelist" ON public.payment_whitelist;
    DROP POLICY IF EXISTS "Admins can delete payment_whitelist" ON public.payment_whitelist;

    CREATE POLICY "Admins can select payment_whitelist"
    ON public.payment_whitelist FOR SELECT
    TO authenticated
    USING (public.has_role(auth.uid(), 'admin'::public.app_role));

    CREATE POLICY "Admins can insert payment_whitelist"
    ON public.payment_whitelist FOR INSERT
    TO authenticated
    WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

    CREATE POLICY "Admins can update payment_whitelist"
    ON public.payment_whitelist FOR UPDATE
    TO authenticated
    USING (public.has_role(auth.uid(), 'admin'::public.app_role))
    WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

    CREATE POLICY "Admins can delete payment_whitelist"
    ON public.payment_whitelist FOR DELETE
    TO authenticated
    USING (public.has_role(auth.uid(), 'admin'::public.app_role));
  END IF;
END $$;
