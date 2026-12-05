/*
  # Close anonymous access to application data; make temp loan numbers safe

  1. Anonymous reads
     - "Public can view with token" (mortgage_applications) and
       "Public can view URLA with token" (urla_applications) tested
       `view_token IS NOT NULL`, which every row satisfies, so the public
       anon key could read every application (urla_applications holds
       borrower_ssn). No routed page reads these tables anonymously.
     - "Anyone can update URLA applications" let anon edit any draft row.

  2. Temp loan numbers
     - generate_temp_loan_number() used MAX()+1, so concurrent inserts got
       the same number and one failed on the unique index. A sequence keeps
       the UFF-TEMP-<n> format without the race.
*/

DROP POLICY IF EXISTS "Public can view with token" ON public.mortgage_applications;
DROP POLICY IF EXISTS "Public can view URLA with token" ON public.urla_applications;
DROP POLICY IF EXISTS "Anyone can update URLA applications" ON public.urla_applications;

CREATE SEQUENCE IF NOT EXISTS public.temp_loan_number_seq;

SELECT setval(
  'public.temp_loan_number_seq',
  GREATEST(
    10000,
    COALESCE(
      (SELECT MAX(CAST(SUBSTRING(temp_loan_number FROM 10) AS integer))
         FROM public.loans
        WHERE temp_loan_number ~ '^UFF-TEMP-[0-9]+$'),
      10000
    )
  )
);

CREATE OR REPLACE FUNCTION public.generate_temp_loan_number()
RETURNS TRIGGER AS $$
BEGIN
  NEW.temp_loan_number := 'UFF-TEMP-' || nextval('public.temp_loan_number_seq');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public;
