const STATUS_URL = "https://morcast.caster.fm:15207/admin/publicstats.json";
const MOUNT = "/1rhN1";

async function obterFaixaDoMixItUp() {
  const webhook = String(process.env.RADIO_PLANILHA_WEBHOOK || "").trim();
  const token = String(process.env.RADIO_TOKEN || "").trim();
  if (!webhook || !token) return {};
  const resposta = await fetch(webhook, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, app: "radio-da-live", acao: "ler_radio" })
  });
  if (!resposta.ok) return {};
  const dados = await resposta.json();
  return {
    title: String(dados.title || "").trim().slice(0, 140),
    cover: String(dados.cover || "").trim().slice(0, 45000),
    requester: String(dados.requester || "").trim().slice(0, 80)
  };
}

module.exports = async (_req, res) => {
  res.setHeader("Cache-Control", "public, max-age=20, s-maxage=20");
  // A faixa do Mix It Up é independente do Caster.fm: ela continua
  // disponível mesmo enquanto a rádio estiver desligada.
  const faixaMixItUp = await obterFaixaDoMixItUp().catch(() => ({}));
  try {
    const resposta = await fetch(STATUS_URL, { headers: { Accept: "application/json" } });
    if (!resposta.ok) throw new Error("status HTTP " + resposta.status);
    const dados = await resposta.json();
    const raiz = Array.isArray(dados) ? dados.find(item => item && item.source) : dados;
    const fonte = raiz && raiz.source && raiz.source[MOUNT];
    const listeners = Number(fonte && fonte.listeners);
    const titleCaster = fonte && (fonte["display-title"] || fonte.metadata?.x_icy_title);
    return res.status(200).json({
      online: Boolean(fonte),
      listeners: Number.isFinite(listeners) ? listeners : 0,
      title: faixaMixItUp.title || String(titleCaster || "Rádio da Live").slice(0, 140),
      cover: faixaMixItUp.cover || "",
      requester: faixaMixItUp.requester || ""
    });
  } catch (erro) {
    console.error("Falha ao consultar rádio:", erro.message);
    return res.status(200).json({
      online: false,
      listeners: 0,
      title: faixaMixItUp.title || "Rádio da Live",
      cover: faixaMixItUp.cover || "",
      requester: faixaMixItUp.requester || ""
    });
  }
};
