-- Fecha a pasta de fotos dos atletas: deixa de existir endereço público.
-- Admin abre a foto por link temporário (política admin_manage_fotos_atletas, exige código do celular);
-- o atleta recebe o link da própria foto pela função foto-atleta (CPF + nascimento).
-- Para desfazer: update storage.buckets set public = true where id = 'fotos-atletas';
update storage.buckets set public = false where id = 'fotos-atletas';
