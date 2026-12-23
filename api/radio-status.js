const STATUS_URL = "https://morcast.caster.fm:15207/admin/publicstats.json";
const MOUNT = "/1rhN1";

module.exports = async (_req, res) => {
  res.setHeader("Cache-Control", "public, max-age=20, s-maxage=20");
  try {
    const resposta = await fetch(STATUS_URL, { headers: { Accept: "application/json" } });
    if (!resposta.ok) throw new Error("status HTTP " + resposta.status);
    const dados = await resposta.json();
    const raiz = Array.isArray(dados) ? dados.find(item => item && item.source) : dados;
    const fonte = raiz && raiz.source && raiz.source[MOUNT];
    const listeners = Number(fonte && fonte.listeners);
    const title = fonte && (fonte["display-title"] || fonte.metadata?.x_icy_title);
    return res.status(200).json({
      online: Boolean(fonte),
      listeners: Number.isFinite(listeners) ? listeners : 0,
      title: String(title || "Rádio da Live").slice(0, 140)
    });
  } catch (erro) {
    console.error("Falha ao consultar rádio:", erro.message);
    return res.status(503).json({ online: false, listeners: 0, title: "Rádio da Live" });
  }
};
