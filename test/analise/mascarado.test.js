/**
 * @file Testes do CPF mascarado: as máscaras reconhecidas, a coluna dele, o que está no meio de um
 * texto e as linhas que ele deixa fora do total de pessoas.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { analisarColuna, analisarUm } from "../ajudas/juntar-analise.js";
import {
  comVerificadorErrado,
  montarCnpjs,
  montarCpfs,
  pontuarCpf,
} from "../ajudas/montar-documentos.js";

/** @import { Achado } from "../../public/js/motor/analise/coluna.js" */

/**
 * Escreve o achado esperado.
 *
 * @param {Partial<Achado>} campos Os que não são os de uma coluna sem nada.
 * @returns {Achado} O achado.
 */
const mascarado = (campos) => ({
  tipo: "cpf-mascarado",
  veredito: "coluna",
  celulas: 0,
  emTexto: 0,
  recuperados: 0,
  distintos: null,
  linhas: [],
  ...campos,
});

const MASCARADO = "***.258.369-**";
const OUTRO_MASCARADO = "147.***.***-25";

// ---------------------------------------------------------------------------
// AS MÁSCARAS
// ---------------------------------------------------------------------------

describe("as máscaras de um CPF", () => {
  for (const { caso, valor } of [
    { caso: "com asteriscos nas pontas", valor: "***.258.369-**" },
    { caso: "com asteriscos no meio", valor: "147.***.***-25" },
    { caso: "com x minúsculo", valor: "xxx.258.369-xx" },
    { caso: "com X maiúsculo", valor: "XXX.258.369-XX" },
    { caso: "com pontos cheios", valor: "•••.258.369-••" },
    { caso: "dentro de um grupo", valor: "1**.2**.3**-25" },
    { caso: "só com o hífen", valor: "***258369-**" },
    { caso: "sem pontuação", valor: "***258369**" },
    { caso: "com só 3 posições escondidas", valor: "***.258.369-14" },
    { caso: "com só os verificadores escondidos", valor: "123.456.789-**" },
    { caso: "com só os verificadores escondidos, sem pontuação", valor: "123456789XX" },
    { caso: "com só 3 algarismos à vista", valor: "***.258.***-**" },
  ]) {
    it(`são reconhecidas ${caso}`, async () => {
      const { achados } = await analisarColuna([valor]);
      assert.deepEqual(achados, [mascarado({ celulas: 1 })]);
    });
  }

  for (const { caso, valor } of [
    { caso: "o que tem só 2 posições escondidas entre as outras", valor: "147.258.3**-14" },
    { caso: "uma medida", valor: "100x100x100" },
    { caso: "o que tem só 2 algarismos à vista", valor: "***.***.***-25" },
    { caso: "o que não tem algarismo à vista", valor: "***.***.***-**" },
    { caso: "o que tem uma posição a menos", valor: "***.258.369-*" },
    { caso: "o que tem uma posição a mais, sem pontuação", valor: "***258369***" },
    { caso: "o que usa outro sinal", valor: "###.258.369-##" },
    { caso: "o que tem o hífen em outro lugar", valor: "***-258.369.**" },
  ]) {
    it(`não são ${caso}`, async () => {
      const { achados, coincidencias, preenchidas } = await analisarColuna([valor]);
      assert.deepEqual(
        { achados, coincidencias, preenchidas },
        { achados: [], coincidencias: 0, preenchidas: 1 },
      );
    });
  }
});

// ---------------------------------------------------------------------------
// A COLUNA
// ---------------------------------------------------------------------------

describe("a coluna com CPF mascarado", () => {
  it("é do tipo se ele é a maioria, com os que estão em texto e sem distintos", async () => {
    const { achados } = await analisarColuna([
      MASCARADO,
      MASCARADO,
      OUTRO_MASCARADO,
      `${MASCARADO} (titular)`,
      "não informado",
    ]);
    assert.deepEqual(achados, [mascarado({ celulas: 3, emTexto: 1 })]);
  });

  it("não é do tipo se ele é exatamente a metade", async () => {
    const { achados } = await analisarColuna([MASCARADO, "não informado"]);
    assert.deepEqual(achados, [mascarado({ veredito: "no-meio", celulas: 1, linhas: [2] })]);
  });

  it("é dos dois tipos se só a soma com outro documento é a maioria", async () => {
    const { achados } = await analisarColuna([
      ...montarCpfs(2),
      MASCARADO,
      OUTRO_MASCARADO,
      "não informado",
      "não informado",
      "não informado",
    ]);
    assert.deepEqual(achados, [
      { ...mascarado({ tipo: "cpf", celulas: 2 }), distintos: { total: 2, parcial: false } },
      mascarado({ celulas: 2 }),
    ]);
  });

  it("o traz no meio dos valores numa coluna de CPF", async () => {
    const { achados } = await analisarColuna([...montarCpfs(2), MASCARADO]);
    assert.deepEqual(achados, [
      { ...mascarado({ tipo: "cpf", celulas: 2 }), distintos: { total: 2, parcial: false } },
      mascarado({ veredito: "no-meio", celulas: 1, linhas: [4] }),
    ]);
  });

  it("o traz também sem pontuação, sozinho na célula, entre outros valores", async () => {
    const { achados } = await analisarColuna(["não informado", "sem cadastro", "***258369**"]);
    assert.deepEqual(achados, [mascarado({ veredito: "no-meio", celulas: 1, linhas: [4] })]);
  });
});

// ---------------------------------------------------------------------------
// NO MEIO DE UM TEXTO
// ---------------------------------------------------------------------------

describe("o CPF mascarado no meio de um texto", () => {
  it("é achado com a quantidade e as linhas, também com um CPF inteiro ao lado", async () => {
    const { achados } = await analisarColuna([
      "sem pendências",
      `de ${MASCARADO} para ${OUTRO_MASCARADO}.`,
      `titular (${MASCARADO}), procurador ${pontuarCpf(montarCpfs(1)[0] ?? "")}`,
    ]);
    assert.deepEqual(achados, [
      {
        ...mascarado({ tipo: "cpf", veredito: "no-meio", emTexto: 1, linhas: [4] }),
        distintos: { total: 1, parcial: false },
      },
      mascarado({ veredito: "no-meio", emTexto: 3, linhas: [3, 4] }),
    ]);
  });

  for (const { caso, valor } of [
    { caso: "sem pontuação", valor: "titular ***258369**" },
    { caso: "colado a uma letra", valor: `cod${MASCARADO}` },
    { caso: "com uma letra colada no fim", valor: `cod ${MASCARADO}a` },
    { caso: "com um algarismo a mais na frente", valor: `cod 7${MASCARADO}` },
    { caso: "com um algarismo a mais no fim", valor: `cod ${MASCARADO}7` },
    { caso: "com um asterisco a mais na frente", valor: `cod *${MASCARADO}` },
    { caso: "com um asterisco a mais no fim", valor: `cod ${MASCARADO}*` },
    { caso: "que continua um número com ponto", valor: `cod 1.${MASCARADO}` },
    { caso: "que segue num número com ponto", valor: `cod ${MASCARADO}.1` },
  ]) {
    it(`não é achado ${caso}`, async () => {
      const { achados } = await analisarColuna(["sem pendências", valor]);
      assert.deepEqual(achados, []);
    });
  }
});

// ---------------------------------------------------------------------------
// AS LINHAS FORA DO TOTAL DE PESSOAS
// ---------------------------------------------------------------------------

describe("as linhas fora da base", () => {
  it("são todas as que têm dado pessoal numa planilha só com CPFs mascarados", async () => {
    const { distintos, pessoas } = await analisarUm(
      new Blob([`ordem;documento\n1;${MASCARADO}\n2;${OUTRO_MASCARADO}\n3;\n4;${MASCARADO}\n`]),
    );
    assert.deepEqual(distintos, {
      cpf: { total: 0, parcial: false },
      cnpj: { total: 0, parcial: false },
      email: { total: 0, parcial: false },
      telefone: { total: 0, parcial: false },
    });
    assert.deepEqual(pessoas, { base: null, total: null, linhasForaDaBase: 3 });
  });

  it("são as que têm um CPF mascarado e nenhum inteiro, contadas uma vez", async () => {
    const [a, b, c] = montarCpfs(3);
    const [empresa] = montarCnpjs(1);
    const { pessoas } = await analisarUm(
      new Blob([
        [
          "pessoa;responsável;procurador;empresa",
          `${a};;;`,
          `${b};${MASCARADO};;`,
          `${c};;;${empresa}`,
          `;${MASCARADO};${OUTRO_MASCARADO};`,
          `;${MASCARADO};;${empresa}`,
          `;;;${empresa}`,
          "",
        ].join("\n"),
      ]),
    );
    assert.deepEqual(pessoas, {
      base: "cpf",
      total: { total: 3, parcial: false },
      linhasForaDaBase: 2,
    });
  });

  it("incluem as que estão acima dos dados", async () => {
    const [a, b] = montarCpfs(2);
    const texto = (/** @type {string} */ titulo) =>
      `${titulo}\nordem;documento;cidade\n1;${a};Recife\n2;${b};Olinda\n`;

    const comMascarado = await analisarUm(new Blob([texto(`Emitido por ${MASCARADO}`)]));
    assert.deepEqual(comMascarado.tabelas[0]?.foraDosDados, [
      mascarado({ veredito: "no-meio", emTexto: 1, linhas: [1] }),
    ]);
    assert.equal(comMascarado.pessoas.linhasForaDaBase, 1);

    const comInteiro = await analisarUm(
      new Blob([texto(`Emitido por ${MASCARADO} e ${pontuarCpf(a ?? "")}`)]),
    );
    assert.equal(comInteiro.pessoas.linhasForaDaBase, 0);
  });

  it("incluem a que, além do CPF mascarado, só tem uma coincidência", async () => {
    const [a = "", b = "", c = "", d = ""] = montarCpfs(4);
    const { tabelas, pessoas } = await analisarUm(
      new Blob([
        [
          "codigo;documento",
          `${pontuarCpf(a)};`,
          `${b};${MASCARADO}`,
          ...[c, d].map((cpf) => `${comVerificadorErrado(cpf)};`),
          "",
        ].join("\n"),
      ]),
    );
    assert.equal(tabelas[0]?.colunas[0]?.coincidencias, 1);
    assert.deepEqual(pessoas, {
      base: "cpf",
      total: { total: 1, parcial: false },
      linhasForaDaBase: 1,
    });
  });
});
