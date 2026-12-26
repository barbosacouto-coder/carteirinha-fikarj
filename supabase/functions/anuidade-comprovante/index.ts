import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

// Recebe o comprovante do Pix da anuidade 2027 (FIKARJ ou CNKB) enviado pela carteirinha.
// O atleta se identifica com CPF + nascimento. O valor é o da graduação dele, calculado
// pelo banco (_portal_anuidade_item), nunca o que vem do navegador.
// Guarda na pasta fechada "comprovantes" e deixa aguardando a conferência da Presidência.
// Mesma proteção contra tentativas do upload-foto.
const MAX_BYTES = 3 * 1024 * 1024;
const TIPOS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(obj: unknown, status: number) {
  return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

function base64ParaBytes(b64: string): Uint8Array {
  const limpo = b64.includes(",") ? b64.split(",")[1] : b64;
  const bin = atob(limpo);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function confereTipo(bytes: Uint8Array, mime: string): boolean {
  const b = bytes;
  if (mime === "application/pdf") return b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;
  if (mime === "image/png") return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  if (mime === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8;
  if (mime === "image/webp") return b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45;
  return false;
}

const TIPOS_ANUIDADE: Record<string, string> = { fikarj: "anuidade_fikarj", cnkb: "anuidade_cnkb" };

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "corpo_invalido" }, 400); }

  const cpf = String(body.cpf || "").replace(/\D/g, "");
  const nascimento = String(body.nascimento || "");
  const tipo = TIPOS_ANUIDADE[String(body.entidade || "")];
  const mime = String(body.mime || "");

  if (cpf.length !== 11 || !/^\d{4}-\d{2}-\d{2}$/.test(nascimento) || !tipo) return json({ error: "dados_invalidos" }, 400);
  if (!TIPOS[mime]) return json({ error: "formato_invalido" }, 400);

  let bytes: Uint8Array;
  try { bytes = base64ParaBytes(String(body.arquivo_base64 || "")); } catch { return json({ error: "arquivo_invalido" }, 400); }
  if (bytes.byteLength === 0 || !confereTipo(bytes, mime)) return json({ error: "arquivo_invalido" }, 400);
  if (bytes.byteLength > MAX_BYTES) return json({ error: "arquivo_muito_grande" }, 400);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const quinzeMinAtras = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const { count: tentativas } = await admin.from("login_tentativas").select("*", { count: "exact", head: true })
    .eq("cpf", cpf).gt("em", quinzeMinAtras);
  if ((tentativas || 0) >= 5) return json({ error: "muitas_tentativas" }, 429);

  const { data: quem, error: errQuem } = await admin.from("atletas").select("id").eq("cpf", cpf).eq("nascimento", nascimento).maybeSingle();
  if (errQuem) return json({ error: "erro_consulta" }, 500);
  if (!quem) {
    await admin.from("login_tentativas").insert({ cpf });
    return json({ error: "nao_encontrado" }, 401);
  }

  const { data: item, error: errItem } = await admin.rpc("_portal_anuidade_item", { p_atleta: quem.id, p_tipo: tipo });
  if (errItem) return json({ error: "erro_consulta" }, 500);
  if (!item) return json({ error: "nao_se_aplica" }, 400);
  if (item.em_dia) return json({ error: "ja_em_dia" }, 400);
  const valor = Number(item.valor);
  if (!(valor > 0)) return json({ error: "sem_valor" }, 400);

  const caminho = `anuidades/2027/${body.entidade}/${crypto.randomUUID().replace(/-/g, "")}.${TIPOS[mime]}`;
  const { error: errUp } = await admin.storage.from("comprovantes").upload(caminho, bytes, { contentType: mime, upsert: false });
  if (errUp) return json({ error: "erro_upload" }, 500);

  // Um comprovante pendente por anuidade: um novo envio substitui o anterior.
  const { data: antigo } = await admin.from("portal_anuidade_envios").select("id,comprovante_path")
    .eq("atleta_id", quem.id).eq("tipo", tipo).eq("ano", 2027).eq("status", "pendente").maybeSingle();
  const agora = new Date().toISOString();
  const { error: errGrava } = antigo
    ? await admin.from("portal_anuidade_envios").update({ comprovante_path: caminho, valor, enviado_em: agora }).eq("id", antigo.id).eq("status", "pendente")
    : await admin.from("portal_anuidade_envios").insert({ atleta_id: quem.id, ano: 2027, tipo, valor, comprovante_path: caminho, enviado_em: agora });
  if (errGrava) {
    await admin.storage.from("comprovantes").remove([caminho]);
    return json({ error: "erro_atualizar" }, 500);
  }
  if (antigo?.comprovante_path) await admin.storage.from("comprovantes").remove([antigo.comprovante_path]);
  return json({ ok: true, valor }, 200);
});
