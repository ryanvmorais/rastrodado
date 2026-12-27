/**
 * @file Testes do dado escrito com sinais tipográficos na célula: os espaços, os hífens e as barras
 * que um editor de texto e uma página da web põem no lugar dos do teclado.
 *
 * Os do nome de uma coluna ou de uma aba estão no `privacidade.test.js`.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { analisarColuna } from "../ajudas/juntar-analise.js";
import {
  comVerificadorErrado,
  montarCnpjs,
  montarCpfs,
  pontuarCnpj,
  pontuarCpf,
} from "../ajudas/montar-documentos.js";

/** @import { Achado } from "../../public/js/motor/analise/coluna.js" */
/** @import { Tipo } from "../../public/js/motor/analise/formas.js" */

/**
 * Escreve o achado esperado numa coluna de uma célula só, que é do tipo.
 *
 * @param {Tipo} tipo O tipo.
 * @returns {Achado} O achado.
 */
const coluna = (tipo) => ({
  tipo,
  veredito: "coluna",
  celulas: 1,
  emTexto: 0,
  recuperados: 0,
  distintos: tipo === "cpf-mascarado" ? null : { total: 1, parcial: false },
  linhas: [],
});

const [CPF_SOLTO = ""] = montarCpfs(1);
const CPF = pontuarCpf(CPF_SOLTO);
const CNPJ = pontuarCnpj(montarCnpjs(1)[0] ?? "");
const CNPJ_COM_LETRAS = pontuarCnpj(montarCnpjs(1, "Z7")[0] ?? "");
const MASCARADO = "***.258.369-**";
// Um celular de São Paulo que também passa no cálculo do CPF.
const [CELULAR_E_CPF = ""] = montarCpfs(1, "1198");

// ---------------------------------------------------------------------------
// CADA SINAL
// Escritos aqui, e não importados: tirar um do motor tem de fazer o caso dele falhar.
// ---------------------------------------------------------------------------

describe("um CPF", () => {
  for (const { nome, sinal } of [
    { nome: "o hífen tipográfico", sinal: "\u{2010}" },
    { nome: "o hífen não separável", sinal: "\u{2011}" },
    { nome: "o traço de algarismo", sinal: "\u{2012}" },
    { nome: "a meia-risca", sinal: "\u{2013}" },
    { nome: "o travessão", sinal: "\u{2014}" },
    { nome: "o sinal de menos", sinal: "\u{2212}" },
    { nome: "o marcador em forma de hífen", sinal: "\u{2043}" },
  ]) {
    it(`é reconhecido com ${nome}`, async () => {
      const { achados } = await analisarColuna([CPF.replace("-", sinal)]);
      assert.deepEqual(achados, [coluna("cpf")]);
    });
  }

  for (const { nome, sinal } of [
    { nome: "o espaço não separável", sinal: "\u{A0}" },
    { nome: "o espaço fino", sinal: "\u{2009}" },
    { nome: "o espaço fino não separável", sinal: "\u{202F}" },
  ]) {
    it(`é reconhecido com ${nome} no lugar dos pontos`, async () => {
      const { achados } = await analisarColuna([CPF.replaceAll(".", sinal)]);
      assert.deepEqual(achados, [coluna("cpf")]);
    });
  }

  it("conta uma vez, escrito com os sinais do teclado e com os tipográficos", async () => {
    const { achados } = await analisarColuna([CPF, CPF.replace("-", "\u{2013}"), CPF_SOLTO]);
    assert.deepEqual(achados, [{ ...coluna("cpf"), celulas: 3 }]);
  });

  it("é achado no meio de um texto", async () => {
    const { achados } = await analisarColuna([
      "sem pendências",
      `titular\u{A0}Ana \u{2014} CPF\u{A0}${CPF.replace("-", "\u{2011}")}\u{2014}ligar`,
    ]);
    assert.deepEqual(achados, [
      { ...coluna("cpf"), veredito: "no-meio", celulas: 0, emTexto: 1, linhas: [3] },
    ]);
  });

  it("não é reconhecido com o verificador errado", async () => {
    const { achados, preenchidas } = await analisarColuna([
      comVerificadorErrado(CPF).replace("-", "\u{2013}"),
    ]);
    assert.deepEqual({ achados, preenchidas }, { achados: [], preenchidas: 1 });
  });
});

// ---------------------------------------------------------------------------
// O HÍFEN ENTRE ESPAÇOS
// ---------------------------------------------------------------------------

describe("um CPF com o hífen entre espaços", () => {
  for (const { caso, hifen } of [
    { caso: "um antes", hifen: " -" },
    { caso: "um depois", hifen: "- " },
    { caso: "um de cada lado", hifen: " - " },
    { caso: "um não separável de cada lado", hifen: "\u{A0}-\u{A0}" },
    { caso: "um de cada lado de uma meia-risca", hifen: " \u{2013} " },
  ]) {
    it(`é reconhecido com ${caso}`, async () => {
      const { achados } = await analisarColuna([CPF.replace("-", hifen)]);
      assert.deepEqual(achados, [coluna("cpf")]);
    });
  }

  for (const { caso, valor } of [
    { caso: "sem os pontos", valor: CPF.replaceAll(".", "").replace("-", " - ") },
    { caso: "com dois espaços do mesmo lado", valor: CPF.replace("-", "  -") },
    { caso: "antes de um número maior", valor: `${CPF.replace("-", " - ")}0` },
  ]) {
    it(`não é reconhecido ${caso}`, async () => {
      const { achados, preenchidas } = await analisarColuna([valor]);
      assert.deepEqual({ achados, preenchidas }, { achados: [], preenchidas: 1 });
    });
  }
});

// ---------------------------------------------------------------------------
// OS OUTROS TIPOS
// ---------------------------------------------------------------------------

describe("os sinais tipográficos nos outros tipos", () => {
  /** @type {{ caso: string, valor: string, tipo: Tipo, nome?: string }[]} */
  const reconhecidos = [
    { caso: "o CNPJ com a meia-risca", valor: CNPJ.replace("-", "\u{2013}"), tipo: "cnpj" },
    { caso: "o CNPJ com a barra de fração", valor: CNPJ.replace("/", "\u{2044}"), tipo: "cnpj" },
    { caso: "o CNPJ com a barra de divisão", valor: CNPJ.replace("/", "\u{2215}"), tipo: "cnpj" },
    {
      caso: "o CNPJ com letras e o hífen não separável",
      valor: CNPJ_COM_LETRAS.replace("-", "\u{2011}"),
      tipo: "cnpj",
    },
    {
      caso: "o CPF mascarado com o hífen não separável",
      valor: MASCARADO.replace("-", "\u{2011}"),
      tipo: "cpf-mascarado",
    },
    {
      caso: "o telefone com o espaço e o hífen não separáveis",
      valor: "(11)\u{A0}98765\u{2011}4321",
      tipo: "telefone",
    },
    {
      caso: "o telefone sem DDD com a meia-risca, se o nome o anuncia",
      valor: "98765\u{2013}4321",
      tipo: "telefone",
      nome: "telefone",
    },
    {
      caso: "o telefone com a meia-risca antes do ramal, se o nome o anuncia",
      valor: "(11) 3333-4444 \u{2013} ramal 55",
      tipo: "telefone",
      nome: "telefone",
    },
  ];
  for (const { caso, valor, tipo, nome } of reconhecidos) {
    it(`deixam reconhecer ${caso}`, async () => {
      const { achados } = await analisarColuna([valor], nome);
      assert.deepEqual(achados, [coluna(tipo)]);
    });
  }

  it("não viram parte do e-mail a que estão colados", async () => {
    const { achados } = await analisarColuna([
      "contato\u{2014}ana@example.com",
      "ana@example.com",
      "ana@example.com",
    ]);
    assert.deepEqual(achados, [{ ...coluna("email"), celulas: 2, emTexto: 1 }]);
  });

  it("não fazem de um intervalo de anos nem de um valor negativo um dado", async () => {
    const { achados, coincidencias, preenchidas } = await analisarColuna([
      "2024\u{2013}2025",
      "2022\u{2013}2023",
      "\u{2212}12.345.678,90",
    ]);
    assert.deepEqual(
      { achados, coincidencias, preenchidas },
      { achados: [], coincidencias: 0, preenchidas: 3 },
    );
  });
});

// ---------------------------------------------------------------------------
// ENTRE DOIS DADOS
// Um traço também separa: trocado pelo hífen, ele não pode esconder o dado do lado.
// ---------------------------------------------------------------------------

describe("um dado ao lado de outro número", () => {
  const CNPJ_COM_ESPACOS = CNPJ.replaceAll(".", " ");
  /** @type {{ caso: string, valor: string, tipo: Tipo, quantos?: number }[]} */
  const casos = [
    {
      caso: "o telefone depois do travessão",
      valor: "Sala 10\u{2014}(11) 98765-4321",
      tipo: "telefone",
    },
    {
      caso: "o telefone antes da meia-risca de uma faixa",
      valor: "(11) 3333-4444\u{2013}5555",
      tipo: "telefone",
    },
    {
      caso: "os dois telefones que uma meia-risca separa",
      valor: "11 3333-4444\u{2013}11 3333-5555",
      tipo: "telefone",
      quantos: 2,
    },
    {
      caso: "o CNPJ depois de um número e do hífen entre espaços",
      valor: `123.456.780 - ${CNPJ_COM_ESPACOS}`,
      tipo: "cnpj",
    },
    {
      caso: "o CNPJ depois de um número e da meia-risca",
      valor: `123456780\u{2013}${CNPJ_COM_ESPACOS}`,
      tipo: "cnpj",
    },
    {
      caso: "o CNPJ com a meia-risca depois de um número e de um traço entre espaços",
      valor: `123.456.780 \u{2013} ${CNPJ_COM_ESPACOS.replace("-", "\u{2013}")}`,
      tipo: "cnpj",
    },
  ];
  for (const { caso, valor, tipo, quantos = 1 } of casos) {
    it(`é achado: ${caso}`, async () => {
      const { achados } = await analisarColuna(["sem pendências", valor]);
      assert.deepEqual(achados, [
        {
          ...coluna(tipo),
          veredito: "no-meio",
          celulas: 0,
          emTexto: quantos,
          distintos: { total: quantos, parcial: false },
          linhas: [3],
        },
      ]);
    });
  }

  it("conta uma vez só, se é achado com os dois sinais", async () => {
    const { achados } = await analisarColuna([
      "sem pendências",
      `CPF ${CPF} \u{2014} titular`,
      `CPF ${CPF} e ${CPF} \u{2014} titular`,
    ]);
    assert.deepEqual(achados, [
      { ...coluna("cpf"), veredito: "no-meio", celulas: 0, emTexto: 3, linhas: [3, 4] },
    ]);
  });

  it("conta as duas vezes, se o traço só está junto de uma", async () => {
    const { achados } = await analisarColuna([
      "sem pendências",
      "11 3333-4444 e 11 3333-4444\u{2013}5555",
    ]);
    assert.deepEqual(achados, [
      { ...coluna("telefone"), veredito: "no-meio", celulas: 0, emTexto: 2, linhas: [3] },
    ]);
  });

  it("não perde o e-mail com um celular antes e um ramal depois", async () => {
    const { achados } = await analisarColuna(
      [`${CELULAR_E_CPF} ana@example.com(ramal 12)`, "sem"],
      "telefone",
    );
    assert.deepEqual(
      achados.map(({ tipo, emTexto, distintos }) => ({ tipo, emTexto, total: distintos?.total })),
      [
        { tipo: "cpf", emTexto: 1, total: 1 },
        { tipo: "email", emTexto: 1, total: 1 },
      ],
    );
  });
});

// ---------------------------------------------------------------------------
// AS DUAS LEITURAS
// O texto como veio e o com os sinais trocados podem dar dois dados nos mesmos algarismos.
// ---------------------------------------------------------------------------

describe("um trecho que as duas leituras leem de modos diferentes", () => {
  const CPFS = montarCpfs(2_000);
  const [CNPJ_SEGUINTE = ""] = montarCnpjs(1);
  const CELULAR = "11987654321";
  // Os verificadores deste são também um DDD.
  const COM_DDD = pontuarCpf(CPFS.find((cpf) => cpf.endsWith("11")) ?? "");
  // E os deste, o começo do CNPJ.
  const COM_CNPJ = CPFS.find((cpf) => cpf.endsWith(CNPJ_SEGUINTE.slice(0, 2))) ?? "";

  /** @type {{ caso: string, valores: string[], esperados: string[] }[]} */
  const casos = [
    {
      caso: "os verificadores de um CPF não são o DDD do número ao lado",
      valores: [`${COM_DDD.replace("-", "\u{2013}")} 3333-4444`],
      esperados: ["cpf 1"],
    },
    {
      caso: "nem se o telefone seria mais longo do que o CPF",
      valores: [`${COM_DDD.replace("-", "\u{2013}")} - 98765-4321`],
      esperados: ["cpf 1"],
    },
    {
      caso: "os dois últimos algarismos depois do hífen entre espaços podem ser um DDD",
      valores: [`${COM_DDD.replace("-", " - ")} 3333-4444`],
      esperados: ["telefone 1"],
    },
    {
      caso: "o celular depois do código do país não é também um CPF",
      valores: [`+55\u{A0}${CELULAR_E_CPF}`],
      esperados: ["telefone 1"],
    },
    {
      caso: "nem conta contra os CPFs da coluna",
      valores: [`CPF ${CPF_SOLTO}`, `+55\u{A0}${CELULAR}`, `+55\u{A0}${CELULAR}`],
      esperados: ["cpf 1", "telefone 2"],
    },
    {
      caso: "nem com um traço e outro número depois dele",
      valores: [`CPF ${CPF_SOLTO}`, `+55 ${CELULAR}\u{2013}22`],
      esperados: ["cpf 1", "telefone 1"],
    },
    {
      caso: "um número que não confere não esconde o telefone que começa nele",
      valores: ["123.456.780\u{2013}11 3333-4444"],
      esperados: ["telefone 1"],
    },
    {
      caso: "o começo de um CNPJ não são os verificadores do número de antes",
      valores: [
        `${COM_CNPJ.slice(0, 9)}\u{2013}${pontuarCnpj(CNPJ_SEGUINTE).replaceAll(".", " ")}`,
      ],
      esperados: ["cnpj 1"],
    },
    {
      // Sem pontuação, a coluna ainda pode recusar o documento, e não sobraria nenhum dos dois.
      caso: "um CPF sem pontuação não tira o lugar do telefone marcado",
      valores: [`${COM_DDD.replace(/[.-]/g, " ")}\u{A0}3333-4444`, comVerificadorErrado(CPF_SOLTO)],
      esperados: ["telefone 1"],
    },
    {
      caso: "o mesmo telefone conta nos dois lugares, um em cada leitura",
      valores: ["11 3333-4444\u{2013}5555 e 11 3333\u{2013}4444"],
      esperados: ["telefone 2"],
    },
  ];
  for (const { caso, valores, esperados } of casos) {
    it(caso, async () => {
      assert.equal(COM_DDD !== "" && COM_CNPJ !== "", true, "faltou um CPF para o caso");
      const { achados } = await analisarColuna(valores);
      assert.deepEqual(
        achados.map(({ tipo, celulas, emTexto }) => `${tipo} ${celulas + emTexto}`),
        esperados,
      );
    });
  }
});
