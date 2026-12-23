/**
 * @file Testes da base que conta as pessoas: qual dado vale em cada planilha e as linhas que ficam
 * fora dele.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { analisarUm } from "../ajudas/juntar-analise.js";
import { comVerificadorErrado, montarCnpjs, montarCpfs } from "../ajudas/montar-documentos.js";
import { celulaDeTexto, montarFolha, montarZip, partesComAbas } from "../ajudas/montar-xlsx.js";

const [CPF = "", OUTRO_CPF = "", TERCEIRO_CPF = ""] = montarCpfs(3);
const [CNPJ = ""] = montarCnpjs(1);
const MASCARADO = "***.258.369-**";
const ANA = "ana@example.com";
const BIA = "bia@example.com";
const CAIO = "caio@example.com";
const FIXO = "(11) 3333-4444";
const CELULAR = "(11) 98765-4321";
const OUTRO_CELULAR = "(21) 98765-4321";

/**
 * Analisa um CSV escrito em linhas.
 *
 * @param {string[]} linhas As linhas, com a do cabeçalho.
 * @returns {ReturnType<typeof analisarUm>} O resultado.
 */
const analisarLinhas = (linhas) => analisarUm(new Blob([`${linhas.join("\n")}\n`]));

describe("a base das pessoas", () => {
  it("é o CPF se há um, mesmo com mais e-mails do que CPFs", async () => {
    const { distintos, pessoas } = await analisarLinhas([
      "documento;contato",
      `${CPF};${ANA}`,
      `${CPF};${BIA}`,
      `${OUTRO_CPF};${CAIO}`,
    ]);
    assert.deepEqual(distintos, {
      cpf: { total: 2, parcial: false },
      cnpj: { total: 0, parcial: false },
      email: { total: 3, parcial: false },
      telefone: { total: 0, parcial: false },
    });
    assert.deepEqual(pessoas, {
      base: "cpf",
      total: { total: 2, parcial: false },
      linhasForaDaBase: 0,
    });
  });

  it("é o e-mail se não há CPF, também com CNPJ e CPF mascarado", async () => {
    const { pessoas } = await analisarLinhas([
      "empresa;documento;contato",
      `${CNPJ};${MASCARADO};${ANA}`,
      `${CNPJ};${MASCARADO};${BIA}`,
      `${CNPJ};${MASCARADO};${ANA.toUpperCase()}`,
    ]);
    assert.deepEqual(pessoas, {
      base: "email",
      total: { total: 2, parcial: false },
      linhasForaDaBase: 0,
    });
  });

  it("é o e-mail se não há CPF, mesmo com mais telefones do que e-mails", async () => {
    const { distintos, pessoas } = await analisarLinhas([
      "contato;telefone",
      `${ANA};${FIXO}`,
      `${ANA};${CELULAR}`,
      `${BIA};${OUTRO_CELULAR}`,
    ]);
    assert.deepEqual(distintos, {
      cpf: { total: 0, parcial: false },
      cnpj: { total: 0, parcial: false },
      email: { total: 2, parcial: false },
      telefone: { total: 3, parcial: false },
    });
    assert.deepEqual(pessoas, {
      base: "email",
      total: { total: 2, parcial: false },
      linhasForaDaBase: 0,
    });
  });

  it("é o telefone se não há CPF nem e-mail, também com CNPJ e CPF mascarado", async () => {
    const { pessoas } = await analisarLinhas([
      "empresa;documento;telefone",
      `${CNPJ};${MASCARADO};${FIXO}`,
      `${CNPJ};${MASCARADO};${CELULAR}`,
      `${CNPJ};${MASCARADO};+55 11 98765 4321`,
    ]);
    assert.deepEqual(pessoas, {
      base: "telefone",
      total: { total: 2, parcial: false },
      linhasForaDaBase: 0,
    });
  });

  it("é o e-mail se os CPFs são só coincidência", async () => {
    const { tabelas, pessoas } = await analisarLinhas([
      "codigo;contato",
      `${CPF};${ANA}`,
      `${comVerificadorErrado(OUTRO_CPF)};${BIA}`,
      `${comVerificadorErrado(TERCEIRO_CPF)};${CAIO}`,
    ]);
    assert.equal(tabelas[0]?.colunas[0]?.coincidencias, 1);
    assert.deepEqual(pessoas, {
      base: "email",
      total: { total: 3, parcial: false },
      linhasForaDaBase: 0,
    });
  });

  it("conta uma vez o e-mail que se repete em duas colunas ou em duas abas", async () => {
    /**
     * @param {string} a A primeira célula.
     * @param {string} b A segunda.
     * @returns {string} A aba, com o cabeçalho e uma linha.
     */
    const montarAba = (a, b) =>
      montarFolha(
        [
          ["principal", "reserva"],
          [a, b],
        ]
          .map(([primeira = "", segunda = ""], indice) => {
            const numero = indice + 1;
            const celulas =
              celulaDeTexto(`A${numero}`, primeira) + celulaDeTexto(`B${numero}`, segunda);
            return `<row r="${numero}">${celulas}</row>`;
          })
          .join(""),
      );
    const { distintos, pessoas } = await analisarUm(
      new Blob([
        montarZip(
          partesComAbas([
            { nome: "Clientes", conteudo: montarAba(ANA, BIA) },
            { nome: "Fornecedores", conteudo: montarAba(BIA, ANA) },
          ]),
        ),
      ]),
    );
    assert.deepEqual(distintos.email, { total: 2, parcial: false });
    assert.deepEqual(pessoas, {
      base: "email",
      total: { total: 2, parcial: false },
      linhasForaDaBase: 0,
    });
  });
});

describe("as linhas fora da base", () => {
  it("com a base CPF, são as que têm e-mail ou CPF mascarado e nenhum CPF", async () => {
    const { pessoas } = await analisarLinhas([
      "documento;contato;observação;empresa",
      `${CPF};${ANA};;`,
      `${OUTRO_CPF};;;`,
      `;${BIA};;`,
      `;${CAIO};${MASCARADO};`,
      `${MASCARADO};;;`,
      `;;sem dados;${CNPJ}`,
    ]);
    assert.deepEqual(pessoas, {
      base: "cpf",
      total: { total: 2, parcial: false },
      linhasForaDaBase: 3,
    });
  });

  it("com a base CPF, são também as que só têm telefone", async () => {
    const { pessoas } = await analisarLinhas([
      "documento;telefone",
      `${CPF};${FIXO}`,
      `${OUTRO_CPF};`,
      `;${CELULAR}`,
      `;${OUTRO_CELULAR}`,
      ";sem telefone",
    ]);
    assert.deepEqual(pessoas, {
      base: "cpf",
      total: { total: 2, parcial: false },
      linhasForaDaBase: 2,
    });
  });

  it("com a base e-mail, são as que só têm CPF mascarado ou telefone", async () => {
    const { pessoas } = await analisarLinhas([
      "documento;contato;empresa;telefone",
      `${MASCARADO};${ANA};;${FIXO}`,
      `${MASCARADO};;;`,
      `;${BIA};;`,
      `;;${CNPJ};`,
      `;;;${CELULAR}`,
      `${MASCARADO};;;${OUTRO_CELULAR}`,
    ]);
    assert.deepEqual(pessoas, {
      base: "email",
      total: { total: 2, parcial: false },
      linhasForaDaBase: 3,
    });
  });

  it("com a base telefone, são as que só têm CPF mascarado", async () => {
    const { pessoas } = await analisarLinhas([
      "documento;telefone;empresa",
      `${MASCARADO};${FIXO};`,
      `${MASCARADO};;`,
      `;${CELULAR};`,
      `;;${CNPJ}`,
    ]);
    assert.deepEqual(pessoas, {
      base: "telefone",
      total: { total: 2, parcial: false },
      linhasForaDaBase: 1,
    });
  });

  it("incluem a que está acima dos dados e só tem um e-mail", async () => {
    const { pessoas } = await analisarLinhas([
      `Dúvidas: ${ANA}`,
      "ordem;documento;cidade",
      `1;${CPF};Recife`,
      `2;${OUTRO_CPF};Olinda`,
    ]);
    assert.deepEqual(pessoas, {
      base: "cpf",
      total: { total: 2, parcial: false },
      linhasForaDaBase: 1,
    });
  });
});
