-- Exact numeric scores preserve tournament weight fractions (e.g., 62.5).
-- The production-only verified backfill was executed with scoped identity checks;
-- it is intentionally not included in the public repository.
ALTER TABLE public.atletas
  ALTER COLUMN ranking_pontos TYPE numeric USING ranking_pontos::numeric,
  ALTER COLUMN ranking_pontos_60 TYPE numeric USING ranking_pontos_60::numeric;
