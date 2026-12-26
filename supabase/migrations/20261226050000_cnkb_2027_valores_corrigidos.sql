-- Correção do presidente (26/12/2026): anuidade CNKB 2027 é R$ 170 a partir de 16/12/2026
-- e R$ 200 a partir de 28/02/2027. A faixa de R$ 220 deixa de existir.
CREATE OR REPLACE FUNCTION public.pag_tabela_anuidade_2027()
RETURNS TABLE (ano integer, tipo text, categoria text, valor numeric, valido_ate date)
LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
  VALUES
    (2027, 'anuidade_fikarj', 'preta',    150::numeric, DATE '2027-02-28'),
    (2027, 'anuidade_fikarj', '1kyu',      75::numeric, DATE '2027-02-28'),
    (2027, 'anuidade_fikarj', 'kyu_10_2',  55::numeric, DATE '2027-02-28'),
    (2027, 'anuidade_cnkb',   'preta',    170::numeric, DATE '2027-02-27'),
    (2027, 'anuidade_cnkb',   'preta',    200::numeric, NULL::date)
$$;

-- O pagamento CNKB confirmado em 26/12 (atleta registro 229) foi de R$ 170, não R$ 200.
UPDATE public.portal_anuidade_envios SET valor = 170 WHERE id = 3 AND tipo = 'anuidade_cnkb' AND valor = 200;
UPDATE public.pag_cobrancas SET valor_bruto = 170, valor_final = 170 WHERE id = 105 AND tipo = 'anuidade_cnkb' AND valor_final = 200;
UPDATE public.pag_pagamentos SET valor = 170 WHERE id = 103 AND cobranca_id = 105 AND valor = 200;
UPDATE public.pag_cnkb_operacoes_2027 SET valor = 170 WHERE id = 2 AND pagamento_id = 103 AND valor = 200;
