import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

// Devolve ao próprio atleta (confere CPF + nascimento) um link temporário da sua foto,
// já que a pasta fotos-atletas é privada. Mesma proteção contra tentativas do upload-foto.
const VALIDADE_SEGUNDOS = 3600;
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(obj: unknown, status: number) {
  return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } });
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
  if (cpf.length !== 11 || !/^\d{4}-\d{2}-\d{2}$/.test(nascimento)) return json({ error: "dados_invalidos" }, 400);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const quinzeMinAtras = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const { count: tentativas } = await admin
    .from("login_tentativas")
    .select("*", { count: "exact", head: true })
    .eq("cpf", cpf)
    .gt("em", quinzeMinAtras);
  if ((tentativas || 0) >= 5) return json({ error: "muitas_tentativas" }, 429);

  const { data: atleta, error } = await admin
    .from("atletas")
    .select("foto_url,foto_status")
    .eq("cpf", cpf)
    .eq("nascimento", nascimento)
    .maybeSingle();
  if (error) return json({ error: "erro_consulta" }, 500);
  if (!atleta) {
    await admin.from("login_tentativas").insert({ cpf });
    return json({ error: "nao_encontrado" }, 401);
  }
  if (!atleta.foto_url || !["aprovada", "pendente"].includes(String(atleta.foto_status))) return json({ url: null }, 200);

  const { data, error: errLink } = await admin.storage.from("fotos-atletas").createSignedUrl(atleta.foto_url, VALIDADE_SEGUNDOS);
  if (errLink || !data?.signedUrl) return json({ error: "erro_link" }, 500);
  return json({ url: data.signedUrl, caminho: atleta.foto_url }, 200);
});
