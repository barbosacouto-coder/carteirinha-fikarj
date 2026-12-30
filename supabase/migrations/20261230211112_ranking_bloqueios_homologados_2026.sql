-- General ranking eligibility guard for the 2026 homologation.
-- Production-specific blocked records were set in a separate scoped backfill.
ALTER TABLE public.atletas ADD COLUMN ranking_bloqueado_2026 boolean NOT NULL DEFAULT false;
ALTER TABLE public.atletas ADD CONSTRAINT atletas_ranking_bloqueio_2026 CHECK (NOT ranking_bloqueado_2026 OR (ranking_pos_geral IS NULL AND ranking_pos IS NULL AND ranking_pos_assoc IS NULL AND ranking_pos_assoc_geral IS NULL AND ranking_pos_60 IS NULL));
