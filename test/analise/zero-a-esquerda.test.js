/**
 * @file Testes do CPF e do CNPJ que perderam os zeros à esquerda: quando eles voltam, com a ajuda
 * do nome da coluna ou sem ela, e quando um número curto continua a ser só um número.
 *
 * As asserções comparam contagens, para a falha não mostrar um documento no log.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { analisarColuna, analisarCsv, analisarUm } from "../ajudas/juntar-analise.js";
import {
  comVerificadorErrado,
  montarCnpjs,
  montarCpfs,
  semZeros,
} from "../ajudas/montar-documentos.js";
import { celulaDeTexto, montarFolha, montarZip, partesComAbas } from "../ajudas/montar-xlsx.js";

/** @import { Achado } from "../../public/js/motor/analise/coluna.js" */

/** @typedef {"cpf" | "cnpj"} TipoComZeros */

/**
 * Escreve o achado esperado numa coluna do tipo.
 *
 * @param {TipoComZeros} tipo O tipo.
 * @param {{ celulas: number, recuperados: number, distintos: number }} quantos As contagens.
 * @returns {Achado} O achado.
 */
const coluna = (tipo, { celulas, recuperados, distintos }) => ({
  tipo,
  veredito: "coluna",
  celulas,
  emTexto: 0,
  recuperados,
  distintos: { total: distintos, parcial: false },
  linhas: [],
});

/**
 * Monta um documento que começa por zeros e o entrega sem eles.
 *
 * @param {TipoComZeros} tipo O tipo.
 * @param {number} zeros Quantos zeros ele perde.
 * @returns {string} O número curto.
 */
const montarCurto = (tipo, zeros) => {
  const comeco = `${"0".repeat(zeros)}3`;
  const [documento = ""] = tipo === "cpf" ? montarCpfs(1, comeco) : montarCnpjs(1, comeco);
  const curto = semZeros(documento);
  assert.equal(curto.length, documento.length - zeros);
  return curto;
};

const MONTAR = { cpf: montarCpfs, cnpj: montarCnpjs };

// ---------------------------------------------------------------------------
// NA COLUNA DO TIPO
// ---------------------------------------------------------------------------

describe("os zeros à esquerda numa coluna do tipo", () => {
  /** @type {{ tipo: TipoComZeros, zeros: number }[]} */
  const devolvidos = [
    { tipo: "cpf", zeros: 1 },
    { tipo: "cpf", zeros: 2 },
    { tipo: "cpf", zeros: 3 },
    { tipo: "cnpj", zeros: 1 },
    { tipo: "cnpj", zeros: 2 },
  ];
  for (const { tipo, zeros } of devolvidos) {
    it(`voltam se faltam ${zeros} ao ${tipo.toUpperCase()}`, async () => {
      const { achados, coincidencias } = await analisarColuna([
        ...MONTAR[tipo](2),
        montarCurto(tipo, zeros),
      ]);
      assert.deepEqual(
        { achados, coincidencias },
        { achados: [coluna(tipo, { celulas: 3, recuperados: 1, distintos: 3 })], coincidencias: 0 },
      );
    });
  }

  /** @type {{ tipo: TipoComZeros, zeros: number }[]} */
  const demais = [
    { tipo: "cpf", zeros: 4 },
    { tipo: "cnpj", zeros: 3 },
  ];
  for (const { tipo, zeros } of demais) {
    it(`não voltam se faltam ${zeros} ao ${tipo.toUpperCase()}`, async () => {
      const { achados, preenchidas } = await analisarColuna([
        ...MONTAR[tipo](2),
        montarCurto(tipo, zeros),
      ]);
      assert.deepEqual(
        { achados, preenchidas },
        { achados: [coluna(tipo, { celulas: 2, recuperados: 0, distintos: 2 })], preenchidas: 3 },
      );
    });
  }

  it("não voltam se o número não confere nem com eles", async () => {
    for (const tipo of /** @type {const} */ (["cpf", "cnpj"])) {
      const { achados } = await analisarColuna([
        ...MONTAR[tipo](2),
        comVerificadorErrado(montarCurto(tipo, 1)),
      ]);
      assert.deepEqual(achados, [coluna(tipo, { celulas: 2, recuperados: 0, distintos: 2 })]);
    }
  });

  it("não voltam num código com letras, que a planilha não grava como número", async () => {
    const [comLetras = ""] = montarCnpjs(1, "03Z7");
    const { achados, preenchidas } = await analisarColuna([...montarCnpjs(2), semZeros(comLetras)]);
    assert.deepEqual(
      { achados, preenchidas },
      { achados: [coluna("cnpj", { celulas: 2, recuperados: 0, distintos: 2 })], preenchidas: 3 },
    );
  });

  it("voltam também no que a planilha gravou como número", async () => {
    const pessoas = [...montarCpfs(2), montarCurto("cpf", 1)];
    const empresas = [...montarCnpjs(2), montarCurto("cnpj", 1)];
    const linhas = pessoas.map((pessoa, indice) => {
      const numero = indice + 2;
      const celulas =
        `<c r="A${numero}"><v>${pessoa}</v></c>` +
        `<c r="B${numero}"><v>${empresas[indice]}</v></c>`;
      return `<row r="${numero}">${celulas}</row>`;
    });
    const nomes = celulaDeTexto("A1", "pessoa") + celulaDeTexto("B1", "empresa");
    const conteudo = montarFolha(`<row r="1">${nomes}</row>${linhas.join("")}`);
    const { tabelas } = await analisarUm(
      new Blob([montarZip(partesComAbas([{ nome: "Cadastro", conteudo }]))]),
    );
    assert.deepEqual(
      tabelas[0]?.colunas.map(({ achados }) => achados),
      [
        [coluna("cpf", { celulas: 3, recuperados: 1, distintos: 3 })],
        [coluna("cnpj", { celulas: 3, recuperados: 1, distintos: 3 })],
      ],
    );
  });

  it("voltam aos dois tipos da coluna que os mistura", async () => {
    const { achados } = await analisarColuna([
      ...montarCpfs(2),
      ...montarCnpjs(2),
      montarCurto("cpf", 1),
      montarCurto("cnpj", 1),
    ]);
    assert.deepEqual(achados, [
      coluna("cpf", { celulas: 3, recuperados: 1, distintos: 3 }),
      coluna("cnpj", { celulas: 3, recuperados: 1, distintos: 3 }),
    ]);
  });

  it("não voltam ao tipo de que a coluna não é", async () => {
    const { achados } = await analisarColuna([...montarCpfs(2), montarCurto("cnpj", 1)]);
    assert.deepEqual(achados, [coluna("cpf", { celulas: 2, recuperados: 0, distintos: 2 })]);
  });

  it("não voltam no meio de um texto", async () => {
    const { achados } = await analisarColuna([
      ...montarCpfs(2),
      `titular ${montarCurto("cpf", 1)}`,
    ]);
    assert.deepEqual(achados, [coluna("cpf", { celulas: 2, recuperados: 0, distintos: 2 })]);
  });
});

describe("o mesmo documento com e sem o zero", () => {
  it("conta uma vez na coluna, no arquivo e no total de pessoas", async () => {
    const [cpf = ""] = montarCpfs(1, "03");
    const [cnpj = ""] = montarCnpjs(1, "03");
    const linhas = [
      [cpf, cnpj],
      [cpf, cnpj],
      [semZeros(cpf), semZeros(cnpj)],
    ];
    const { tabelas, distintos, pessoas } = await analisarUm(
      new Blob([`pessoa;empresa\n${linhas.map((linha) => linha.join(";")).join("\n")}\n`]),
    );
    assert.deepEqual(
      tabelas[0]?.colunas.map(({ achados }) => achados),
      [
        [coluna("cpf", { celulas: 3, recuperados: 1, distintos: 1 })],
        [coluna("cnpj", { celulas: 3, recuperados: 1, distintos: 1 })],
      ],
    );
    assert.deepEqual(distintos, {
      cpf: { total: 1, parcial: false },
      cnpj: { total: 1, parcial: false },
      email: { total: 0, parcial: false },
      telefone: { total: 0, parcial: false },
    });
    // A linha que só tem o CPF recuperado também entra na base.
    assert.deepEqual(pessoas, {
      base: "cpf",
      total: { total: 1, parcial: false },
      linhasForaDaBase: 0,
    });
  });
});

// ---------------------------------------------------------------------------
// COM A AJUDA DO NOME
// Uma lista de bancos só tem CNPJs que começam por zero: nenhum deles chega inteiro.
// ---------------------------------------------------------------------------

describe("a coluna em que todos perderam os zeros", () => {
  /** @type {{ tipo: TipoComZeros, nome: string }[]} */
  const anunciados = [
    { tipo: "cpf", nome: "CPF do titular" },
    { tipo: "cnpj", nome: "cnpj_do_banco" },
    { tipo: "cpf", nome: "CPF/CNPJ" },
    { tipo: "cnpj", nome: "CPF/CNPJ" },
  ];
  for (const { tipo, nome } of anunciados) {
    it(`é de ${tipo.toUpperCase()} se o nome dela é "${nome}"`, async () => {
      const curtos = MONTAR[tipo](5, "03").map(semZeros);
      const { achados, coincidencias } = await analisarColuna(curtos, nome);
      assert.deepEqual(
        { achados, coincidencias },
        { achados: [coluna(tipo, { celulas: 5, recuperados: 5, distintos: 5 })], coincidencias: 0 },
      );
    });
  }

  it("não é do tipo se o nome anuncia outro", async () => {
    const pessoas = await analisarColuna(montarCpfs(5, "03").map(semZeros), "CNPJ");
    const empresas = await analisarColuna(montarCnpjs(5, "03").map(semZeros), "CPF");
    assert.deepEqual([pessoas.achados, empresas.achados], [[], []]);
  });

  it("precisa que a maioria confira com os zeros de volta", async () => {
    const curtos = montarCpfs(3, "03").map(semZeros);
    const errados = montarCpfs(3, "04").map(semZeros).map(comVerificadorErrado);

    const metade = await analisarColuna([...curtos, ...errados], "CPF");
    assert.deepEqual([metade.achados, metade.preenchidas], [[], 6]);

    const maioria = await analisarColuna([...curtos, ...errados.slice(1)], "CPF");
    assert.deepEqual(maioria.achados, [
      coluna("cpf", { celulas: 3, recuperados: 3, distintos: 3 }),
    ]);
  });

  it("entra no total de pessoas", async () => {
    const curtos = montarCpfs(4, "03").map(semZeros);
    const linhas = curtos.map((cpf, indice) => `${indice + 1};${cpf}`);
    const { pessoas } = await analisarUm(new Blob([`ordem;cpf\n${linhas.join("\n")}\n`]));
    assert.deepEqual(pessoas, {
      base: "cpf",
      total: { total: 4, parcial: false },
      linhasForaDaBase: 0,
    });
  });
});

// ---------------------------------------------------------------------------
// FORA DA COLUNA DO TIPO
// ---------------------------------------------------------------------------

describe("o número curto fora de uma coluna do tipo", () => {
  it("não conta como documento, nem como coincidência, se o nome não o anuncia", async () => {
    for (const tipo of /** @type {const} */ (["cpf", "cnpj"])) {
      const curtos = MONTAR[tipo](5, "03").map(semZeros);
      const { achados, coincidencias, preenchidas } = await analisarColuna(curtos);
      assert.deepEqual(
        { achados, coincidencias, preenchidas },
        { achados: [], coincidencias: 0, preenchidas: 5 },
      );
    }
  });

  it("não ajuda a coluna a chegar à maioria", async () => {
    const inteiros = montarCpfs(3);
    const curtos = montarCpfs(3, "03").map(semZeros);

    const metade = await analisarColuna([...inteiros, ...curtos]);
    assert.deepEqual(
      metade.achados.map(({ veredito, celulas, recuperados, distintos }) => ({
        veredito,
        celulas,
        recuperados,
        distintos,
      })),
      [
        {
          veredito: "no-meio",
          celulas: 3,
          recuperados: 0,
          distintos: { total: 3, parcial: false },
        },
      ],
    );

    const maioria = await analisarColuna([...inteiros, ...curtos.slice(1)]);
    assert.deepEqual(maioria.achados, [
      coluna("cpf", { celulas: 5, recuperados: 2, distintos: 5 }),
    ]);
  });

  it("não conta acima dos dados", async () => {
    const [inteiro = ""] = montarCpfs(1);
    const { foraDosDados } = await analisarCsv(
      `${inteiro};;\n${montarCurto("cpf", 1)};;\nordem;cidade;estado\n1;Recife;PE\n2;Olinda;PE\n`,
    );
    assert.deepEqual(
      foraDosDados.map(({ celulas, recuperados, linhas }) => ({ celulas, recuperados, linhas })),
      [{ celulas: 1, recuperados: 0, linhas: [1] }],
    );
  });
});
