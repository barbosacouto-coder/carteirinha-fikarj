import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

// Recebe o comprovante do Pix de uma inscrição em curso, seminário ou encontro.
// Atleta: CPF + nascimento, comprovante da própria inscrição.
// Presidente: CPF + nascimento + lista de registros da sua associação (um Pix para vários).
// Guarda na pasta fechada "comprovantes" (só a Presidência abre) e marca a inscrição
// como aguardando confirmação. Mesma proteção contra tentativas do upload-foto.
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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "corpo_invalido" }, 400); }

  const cpf = String(body.cpf || "").replace(/\D/g, "");
  const nascimento = String(body.nascimento || "");
  const eventoId = Number(body.evento_id);
  const mime = String(body.mime || "");
  const registros: number[] | null = Array.isArray(body.registros)
    ? [...new Set(body.registros.map((r: unknown) => Number(r)).filter((r: number) => Number.isInteger(r) && r > 0))] as number[]
    : null;

  if (cpf.length !== 11 || !/^\d{4}-\d{2}-\d{2}$/.test(nascimento) || !Number.isInteger(eventoId)) return json({ error: "dados_invalidos" }, 400);
  if (!TIPOS[mime]) return json({ error: "formato_invalido" }, 400);
  if (registros && (registros.length === 0 || registros.length > 300)) return json({ error: "dados_invalidos" }, 400);

  let bytes: Uint8Array;
  try { bytes = base64ParaBytes(String(body.arquivo_base64 || "")); } catch { return json({ error: "arquivo_invalido" }, 400); }
  if (bytes.byteLength === 0 || !confereTipo(bytes, mime)) return json({ error: "arquivo_invalido" }, 400);
  if (bytes.byteLength > MAX_BYTES) return json({ error: "arquivo_muito_grande" }, 400);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const quinzeMinAtras = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const { count: tentativas } = await admin.from("login_tentativas").select("*", { count: "exact", head: true })
    .eq("cpf", cpf).gt("em", quinzeMinAtras);
  if ((tentativas || 0) >= 5) return json({ error: "muitas_tentativas" }, 429);

  const { data: quem, error: errQuem } = await admin.from("atletas").select("id,registro").eq("cpf", cpf).eq("nascimento", nascimento).maybeSingle();
  if (errQuem) return json({ error: "erro_consulta" }, 500);
  if (!quem) {
    await admin.from("login_tentativas").insert({ cpf });
    return json({ error: "nao_encontrado" }, 401);
  }

  const { data: evento } = await admin.from("portal_eventos").select("id,valor,data").eq("id", eventoId).maybeSingle();
  if (!evento || !(Number(evento.valor) > 0)) return json({ error: "evento_sem_valor" }, 400);

  // Quais inscrições recebem o comprovante.
  let alvos: number[] = [quem.id];
  if (registros) {
    const { data: pres } = await admin.from("presidentes_associacao").select("sigla").eq("registro", quem.registro).limit(1).maybeSingle();
    if (!pres) {
      await admin.from("login_tentativas").insert({ cpf });
      return json({ error: "nao_presidente" }, 403);
    }
    const { data: filiados, error: errF } = await admin.from("atletas").select("id").eq("associacao", pres.sigla).in("registro", registros);
    if (errF) return json({ error: "erro_consulta" }, 500);
    alvos = (filiados || []).map((f: { id: number }) => f.id);
  }
  const { data: inscricoes, error: errI } = await admin.from("portal_inscricoes").select("id")
    .eq("evento_id", eventoId).eq("pago", false).in("atleta_id", alvos);
  if (errI) return json({ error: "erro_consulta" }, 500);
  if (!inscricoes || !inscricoes.length) return json({ error: "sem_inscricao" }, 400);

  const caminho = `eventos/${eventoId}/${crypto.randomUUID().replace(/-/g, "")}.${TIPOS[mime]}`;
  const { error: errUp } = await admin.storage.from("comprovantes").upload(caminho, bytes, { contentType: mime, upsert: false });
  if (errUp) return json({ error: "erro_upload" }, 500);

  const { error: errUpd } = await admin.from("portal_inscricoes")
    .update({ comprovante_path: caminho, comprovante_enviado_em: new Date().toISOString(), comprovante_recusado: null })
    .in("id", inscricoes.map((i: { id: number }) => i.id));
  if (errUpd) {
    await admin.storage.from("comprovantes").remove([caminho]);
    return json({ error: "erro_atualizar" }, 500);
  }
  return json({ ok: true, inscricoes: inscricoes.length }, 200);
});
