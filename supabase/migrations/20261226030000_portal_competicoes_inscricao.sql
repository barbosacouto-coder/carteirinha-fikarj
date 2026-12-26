-- Competições no portal: tipo 'competicao' em portal_eventos; peso (kg), altura (cm) e
-- modalidade (kata, kumite, kata_kumite) em portal_inscricoes. portal_evento_inscrever
-- ganhou p_peso, p_altura, p_modalidade (obrigatórios na competição; o atleta pode corrigir
-- enquanto as inscrições estão abertas). presidente_competicao_inscrever recebe a lista
-- [{registro, peso, altura, modalidade}]. A lista vai para o fikarj.com.br pelo Excel do admin;
-- nada é enviado para lá. (Aplicado no projeto com o mesmo nome; definição completa no banco.)
alter table public.portal_inscricoes add column if not exists peso numeric(5,1);
alter table public.portal_inscricoes add column if not exists altura integer;
alter table public.portal_inscricoes add column if not exists modalidade text;
