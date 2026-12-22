const { createHash } = require("crypto");

// Chave pública da ativação automática. A parte privada fica somente na
// variável protegida FALA_AI_LICENCA_D da Vercel e nunca deve ir ao GitHub.
const MODULO = BigInt("22759761865442721125513903852590128406226371975286103526957942024927891522500071479074214474405495699801066264286727096537843010069442664373928438080882945926071819092076349196399093902286378097717254189889842911898584462847204689278544648498181980513445886792217194920348097552243949673899041531881566879207919402444432917396529440841719710342633989119213130527421396565700572388095937452371766300746259373265248254437020667529296138809600945690027543444135566659110713928291144629983367975660978139864874068860100259298791582079253548966839245953400629524747100339758807780298862124550747061124708347068746553382469");
const TAMANHO_ASSINATURA = 256;

function base64url(valor) {
  return Buffer.from(valor).toString("base64url");
}

function potenciaModular(base, expoente, modulo) {
  let resultado = 1n;
  let atual = base % modulo;
  let e = expoente;
  while (e > 0n) {
    if (e & 1n) resultado = (resultado * atual) % modulo;
    atual = (atual * atual) % modulo;
    e >>= 1n;
  }
  return resultado;
}

function inteiroParaBuffer(numero, tamanho) {
  let hexadecimal = numero.toString(16);
  if (hexadecimal.length % 2) hexadecimal = "0" + hexadecimal;
  const bruto = Buffer.from(hexadecimal, "hex");
  if (bruto.length > tamanho) throw new Error("assinatura maior que o esperado");
  return Buffer.concat([Buffer.alloc(tamanho - bruto.length), bruto]);
}

function assinar(corpo) {
  const segredo = String(process.env.FALA_AI_LICENCA_D || "").trim();
  if (!/^\d{100,}$/.test(segredo)) throw new Error("segredo de ativação não configurado");
  const resumo = createHash("sha256").update(corpo).digest();
  // Mesmo formato PKCS#1 usado pelo verificador local do Fala Aí.
  const bloco = Buffer.concat([
    Buffer.from([0x00, 0x01]), Buffer.alloc(TAMANHO_ASSINATURA - resumo.length - 3, 0xff),
    Buffer.from([0x00]), resumo,
  ]);
  const assinatura = potenciaModular(BigInt("0x" + bloco.toString("hex")), BigInt(segredo), MODULO);
  return base64url(inteiroParaBuffer(assinatura, TAMANHO_ASSINATURA));
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ erro: "use POST" });

  let dados = req.body;
  if (typeof dados === "string") {
    try { dados = JSON.parse(dados); } catch { dados = {}; }
  }
  const codigo = String(dados?.codigo || "").trim().toUpperCase();
  if (!/^FAI-(?:[A-F0-9]{5}-){3}[A-F0-9]{5}$/.test(codigo)) {
    return res.status(400).json({ erro: "código inválido" });
  }

  try {
    const licenca = JSON.stringify({
      v: 2,
      pc: codigo,
      nome: "Ativação gratuita automática",
      emitida_em: new Date().toISOString(),
    });
    return res.status(200).json({ chave: base64url(licenca) + "." + assinar(licenca) });
  } catch (erro) {
    console.error("Falha na ativação:", erro.message);
    // A mensagem não contém segredo: ela serve para o app explicar ao criador
    // se a variável protegida da Vercel ainda não foi aplicada ao deploy.
    return res.status(503).json({
      erro: "ativação indisponível",
      detalhe: String(erro && erro.message ? erro.message : "erro desconhecido"),
    });
  }
};
