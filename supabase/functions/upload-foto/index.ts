import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const MAX_BYTES = 1048576; // 1MB
const ALLOWED: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png" };
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(obj: unknown, status: number) {
  return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.includes(",") ? b64.split(",")[1] : b64;
  const bin = atob(clean);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

// Nome secreto para a foto: ninguém consegue adivinhar o endereço das fotos dos outros atletas.
function nomeFotoAleatorio(ext: string): string {
  return crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "").slice(0, 8) + "." + ext;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ error: "corpo_invalido" }, 400);
  }

  const cpf = String(body.cpf || "").replace(/\D/g, "");
  const nascimento = String(body.nascimento || "");
  const mime = String(body.mime || "");
  const fotoBase64 = String(body.foto_base64 || "");

  if (cpf.length !== 11 || !nascimento) return json({ error: "dados_invalidos" }, 400);
  if (!ALLOWED[mime]) return json({ error: "formato_invalido" }, 400);
  if (!fotoBase64) return json({ error: "foto_ausente" }, 400);

  let bytes: Uint8Array;
  try {
    bytes = base64ToBytes(fotoBase64);
  } catch {
    return json({ error: "foto_invalida" }, 400);
  }
  if (bytes.byteLength === 0) return json({ error: "foto_invalida" }, 400);
  if (bytes.byteLength > MAX_BYTES) return json({ error: "foto_muito_grande" }, 400);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(supabaseUrl, serviceKey);

  // Proteção contra tentativas em excesso (mesmo mecanismo do login_atleta)
  const quinzeMinAtras = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const { count: tentativas } = await admin
    .from("login_tentativas")
    .select("*", { count: "exact", head: true })
    .eq("cpf", cpf)
    .gt("em", quinzeMinAtras);

  if ((tentativas || 0) >= 5) return json({ error: "muitas_tentativas" }, 429);

  const { data: atleta, error: findErr } = await admin
    .from("atletas")
    .select("id")
    .eq("cpf", cpf)
    .eq("nascimento", nascimento)
    .maybeSingle();

  if (findErr) return json({ error: "erro_consulta" }, 500);

  if (!atleta) {
    await admin.from("login_tentativas").insert({ cpf });
    return json({ error: "nao_encontrado" }, 401);
  }

  await admin.from("login_tentativas").delete().eq("cpf", cpf);

  const ext = ALLOWED[mime];
  const path = nomeFotoAleatorio(ext);

  const { error: upErr } = await admin.storage
    .from("fotos-atletas")
    .upload(path, bytes, { contentType: mime, upsert: false });

  if (upErr) return json({ error: "erro_upload" }, 500);

  const { error: updErr } = await admin
    .from("atletas")
    .update({
      foto_url: path,
      foto_status: "pendente",
      foto_enviada_em: new Date().toISOString(),
      foto_motivo_rejeicao: null,
    })
    .eq("id", atleta.id);

  if (updErr) return json({ error: "erro_atualizar" }, 500);

  return json({ ok: true, status: "pendente" }, 200);
});
