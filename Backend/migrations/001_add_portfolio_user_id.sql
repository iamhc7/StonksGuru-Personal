ALTER TABLE public.portfolios
ADD COLUMN IF NOT EXISTS user_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS portfolios_user_id_unique
ON public.portfolios (user_id)
WHERE user_id IS NOT NULL;
