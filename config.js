// Projeto Supabase "fikarj-carteirinhas". A chave abaixo e a chave PUBLICA (anon): pode ficar no site.
// Os dados ficam protegidos por regras de seguranca no banco (RLS), nao por esta chave.
const SUPABASE_URL = 'https://jhvbpssigakvhjfjqazc.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpodmJwc3NpZ2FrdmhqZmpxYXpjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI3OTU5MjcsImV4cCI6MjEwODM3MTkyN30.aDf6xB7B9XfPL49ZLCXi9PdDiKOPt4T_Anjxw98oyRE';
// Fotos dos atletas (bucket "fotos-atletas"). A pasta e privada: cada pagina abre a foto
// por um link temporario. O admin usa a sessao dele; o portal do atleta pede o link a
// funcao foto-atleta conferindo CPF e nascimento. Cada pagina define o seu resolvedor.
let _resolverFoto = null;
const _linksFoto = {};
function definirResolverFoto(fn) { _resolverFoto = fn; }
async function obterUrlFoto(caminho) {
  if (!caminho) return null;
  const guardado = _linksFoto[caminho];
  if (guardado && guardado.ate > Date.now()) return guardado.url;
  if (!_resolverFoto) return null;
  try {
    const url = await _resolverFoto(caminho);
    if (url) _linksFoto[caminho] = { url, ate: Date.now() + 50 * 60 * 1000 };
    return url || null;
  } catch (e) {
    return null;
  }
}
