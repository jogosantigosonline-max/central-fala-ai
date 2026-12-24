/*
 * Ponte segura entre o Mix It Up e a planilha da rádio.
 *
 * POST /api/radio-atual (Mix It Up): salva o título e a capa atual.
 * GET  /api/radio-atual (site): devolve apenas os dados públicos da faixa.
 *
 * Variáveis necessárias no Vercel:
 * RADIO_PLANILHA_WEBHOOK e RADIO_TOKEN.
 */

const MAX_TITLE = 140;
const MAX_COVER = 45000;

function normalizarTexto(valor, limite) {
  return String(valor || "").trim().replace(/\s+/g, " ").slice(0, limite);
}

function config() {
  return {
    webhook: normalizarTexto(process.env.RADIO_PLANILHA_WEBHOOK, 1000),
    token: normalizarTexto(process.env.RADIO_TOKEN, 300)
  };
}

async function chamarPlanilha(corpo) {
  const { webhook, token } = config();
  if (!webhook || !token) throw new Error("integração da rádio não configurada");
  const resposta = await fetch(webhook, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, app: "radio-da-live", ...corpo })
  });
  if (!resposta.ok) throw new Error("planilha respondeu HTTP " + resposta.status);
  const dados = await resposta.json();
  if (dados.ok === false) {
    throw new Error("planilha: " + String(dados.erro || "erro desconhecido").slice(0, 200));
  }
  return dados;
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Radio-Token");
  if (req.method === "OPTIONS") return res.status(204).end();

  try {
    if (req.method === "GET") {
      const dados = await chamarPlanilha({ acao: "ler_radio" });
      return res.status(200).json({
        title: normalizarTexto(dados.title, MAX_TITLE) || "Rádio da Live",
        cover: normalizarTexto(dados.cover, MAX_COVER),
        updatedAt: normalizarTexto(dados.updatedAt, 80),
        requester: normalizarTexto(dados.requester, 80)
      });
    }

    if (req.method !== "POST") return res.status(405).json({ erro: "use GET ou POST" });
    const recebido = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const { token: tokenAtualizacao } = config();
    const tokenRecebido = normalizarTexto(req.headers["x-radio-token"] || recebido.token, 300);
    if (!tokenAtualizacao || tokenRecebido !== tokenAtualizacao) {
      return res.status(401).json({ erro: "não autorizado" });
    }

    const title = normalizarTexto(recebido.title, MAX_TITLE);
    if (recebido.acao === "marcar_pedido") {
      const requester = normalizarTexto(recebido.requester, 80);
      if (!title || !requester) return res.status(400).json({ erro: "informe faixa e nome" });
      await chamarPlanilha({ acao: "marcar_pedido", title, requester });
      return res.status(200).json({ ok: true });
    }
    let cover = normalizarTexto(recebido.cover, MAX_COVER);
    if (!title) return res.status(400).json({ erro: "informe o título" });
    if (cover && !/^data:image\/(png|jpe?g|webp);base64,/i.test(cover)) {
      // Alguns leitores não fornecem a capa como imagem incorporada. Nesse
      // caso, a música continua sendo atualizada normalmente e o site usa a
      // imagem padrão da rádio.
      cover = "";
    }
    await chamarPlanilha({ acao: "salvar_radio", title, cover });
    return res.status(200).json({ ok: true });
  } catch (erro) {
    console.error("Falha na faixa atual:", erro.message);
    return res.status(503).json({ erro: "rádio indisponível" });
  }
};
