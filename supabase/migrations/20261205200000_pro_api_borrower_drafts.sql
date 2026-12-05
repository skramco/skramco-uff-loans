/*
  # Borrower-portal drafts written by pro-api

  The new borrower portal (pro-bp at bcc.uff.pro) saves application drafts through
  pro-api, which writes this table with the service-role key. The browser never
  talks to Supabase for these rows. They belong to a pro-api user, not to a
  Supabase auth user, so:

  1. `pro_user_id` holds the pro-api user id, and `borrower_id` may now be NULL.
     Every row still has one owner or the other (CHECK below). The existing RLS
     policies compare `borrower_id = auth.uid()`, which is never true for a NULL
     owner, so a Supabase user cannot read or change these rows.

  2. Temp application numbers still come from `temp_loan_number_seq` through the
     existing BEFORE INSERT trigger (UFF-TEMP-<n>).

  3. pro-api creates the Vesta loan itself on submit. The submit trigger must
     not also queue a `create_loan` job for these rows, or the loan would be
     created twice. `enqueue_vesta_sync_on_submit` now skips rows with a
     `pro_user_id`.

  This is an interim home; pro-api will move these drafts to Azure SQL later.
*/

ALTER TABLE public.loans ADD COLUMN IF NOT EXISTS pro_user_id uuid;

ALTER TABLE public.loans ALTER COLUMN borrower_id DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'loans_has_owner'
  ) THEN
    ALTER TABLE public.loans
      ADD CONSTRAINT loans_has_owner CHECK (borrower_id IS NOT NULL OR pro_user_id IS NOT NULL);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_loans_pro_user_id
  ON public.loans (pro_user_id, created_at DESC)
  WHERE pro_user_id IS NOT NULL;

COMMENT ON COLUMN public.loans.pro_user_id IS
  'pro-api user id of the borrower who owns a draft created through the new borrower portal. Only pro-api (service role) reads or writes these rows.';

CREATE OR REPLACE FUNCTION public.enqueue_vesta_sync_on_submit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payload jsonb;
BEGIN
  -- pro-api creates the Vesta loan for its own rows.
  IF NEW.pro_user_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.is_submitted IS TRUE
     AND (TG_OP = 'INSERT' OR OLD.is_submitted IS DISTINCT FROM TRUE)
     AND NEW.vesta_loan_id IS NULL
     AND NEW.loan_application_data IS NOT NULL
  THEN
    v_payload := build_vesta_payload_from_application(NEW.loan_application_data);

    INSERT INTO vesta_sync_jobs (
      loan_id,
      operation,
      idempotency_key,
      payload_json,
      mapping_version,
      status
    ) VALUES (
      NEW.id,
      'create_loan',
      'create_loan:' || NEW.id::text,
      v_payload,
      '1',
      'pending'
    )
    ON CONFLICT (idempotency_key) DO NOTHING;

    IF NEW.vesta_sync_status IS NULL OR NEW.vesta_sync_status = '' THEN
      NEW.vesta_sync_status := 'queued';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
