-- Comprovante do Pix nas inscrições em cursos, seminários e encontros.
-- O arquivo vai para a pasta fechada "comprovantes" (eventos/<evento>/...) pela função
-- evento-comprovante; a Presidência abre, confirma (pago) ou recusa com um motivo.
alter table public.portal_inscricoes add column if not exists comprovante_path text;
alter table public.portal_inscricoes add column if not exists comprovante_enviado_em timestamptz;
alter table public.portal_inscricoes add column if not exists comprovante_recusado text;
-- portal_eventos_atleta e presidente_eventos passam a devolver a situação do comprovante
-- (aplicado no banco junto com esta migração; ver definição atual no projeto).
