-- Situação da anuidade CNKB do atleta (faixas pretas vinculados à CNKB).
-- Distinta da anuidade FIKARJ (coluna anuidade). Preenchida a partir da
-- relação de faixas pretas CNKB exportada do painel em 14/12/2026.
ALTER TABLE public.atletas
  ADD COLUMN IF NOT EXISTS anuidade_cnkb text
  CHECK (anuidade_cnkb IS NULL OR anuidade_cnkb ~ '^(20[0-9]{2}|Inativo)$');
COMMENT ON COLUMN public.atletas.anuidade_cnkb IS
  'Situação da anuidade CNKB (ano em dia ou Inativo). Não confundir com a anuidade FIKARJ.';
