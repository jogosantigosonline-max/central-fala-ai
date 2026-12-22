const { createHash } = require("crypto");

// Chave pública da ativação automática. A parte privada fica somente na
// variável protegida FALA_AI_LICENCA_D da Vercel e nunca deve ir ao GitHub.
const MODULO = BigInt("28224810999136894646450551331616912898536382591633970507054900329891666623034503305667152961503029073660355092030667528437141222951903975703008502167081473781308261379175828097484100934884926475354358090704747054195548824450666199230879674520276885539102076543553945629100516841849455918669647525615988368071285848001703032428113712832793619993476584351448629219520077425075287782961775899410338610911294543450651399540534756956583368005422588269715485685805135524478529764848983960298235293660078310041538185743237317086753814250436681357933349746993854695443513733089457739177996084274324153214235430061166995556603");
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
    return res.status(503).json({ erro: "ativação indisponível" });
  }
};
