/**
 * @file Ajuda dos testes do leitor: lê o mesmo XLSX com o `@xlsxflow/core` e compara as células.
 *
 * O leitor e o montador dos testes têm o mesmo autor, e um erro igual nos dois passaria
 * despercebido. O segundo leitor não conhece nenhum dos dois.
 */

// @ts-check

import assert from "node:assert/strict";

import { createBlobReader, SheetReader } from "@xlsxflow/core";

/** @import { Valor } from "../../public/js/motor/planilha/tabela.js" */
/** @import { Leitura } from "./juntar-eventos.js" */

/**
 * @typedef {object} CelulasDaAba
 * @property {string | null} nome O nome da aba.
 * @property {[linha: number, coluna: number, valor: Valor | null][]} celulas As preenchidas, na
 *   ordem do arquivo.
 */

/**
 * Lê um XLSX com o segundo leitor.
 *
 * @param {Blob} blob O arquivo.
 * @returns {Promise<CelulasDaAba[]>} As abas que têm alguma célula preenchida.
 */
const lerComOSegundo = async (blob) => {
  const arquivo = createBlobReader(blob);
  const { sheets } = await new SheetReader().readWorkbook(arquivo);
  /** @type {CelulasDaAba[]} */
  const abas = [];
  for (const { name: nome } of sheets) {
    /** @type {CelulasDaAba["celulas"]} */
    const celulas = [];
    const linhas = await new SheetReader().parse(arquivo, { sheetName: nome, errors: true });
    for await (const { rowNumber, cells, errors } of linhas) {
      cells.forEach((valor, indice) => {
        if (valor === null || valor === "") return;
        // Ele entrega o erro como texto e diz à parte quais células são de erro.
        const eErro = errors?.[indice] === true;
        celulas.push([rowNumber, indice + 1, eErro ? { erro: String(valor) } : valor]);
      });
    }
    if (celulas.length > 0) abas.push({ nome, celulas });
  }
  return abas;
};

/**
 * Põe o que `lerPlanilha` entregou na forma em que o segundo leitor é lido.
 *
 * @param {Leitura} leitura O resultado.
 * @returns {CelulasDaAba[]} As abas que têm alguma célula preenchida.
 */
const celulasDaLeitura = ({ tabelas }) =>
  tabelas
    .map(({ inicio, todas }) => ({
      nome: inicio.nome,
      celulas: todas.flatMap(({ numero, posicoes, valores }) =>
        posicoes.map((posicao, indice) => {
          const valor = /** @type {Valor} */ (valores[indice]);
          return /** @type {[number, number, Valor]} */ ([numero, posicao, valor]);
        }),
      ),
    }))
    .filter(({ celulas }) => celulas.length > 0);

/**
 * Diz se o arquivo inteiro foi lido: só então o segundo leitor tem de dar o mesmo.
 *
 * @param {Leitura} leitura O resultado.
 * @returns {boolean} `false` se ele foi recusado ou se falta alguma parte.
 */
export const foiLidoInteiro = ({ recusa, avisos, tabelas }) =>
  recusa === null &&
  !avisos?.some(({ codigo }) => codigo === "aba-nao-lida") &&
  tabelas.every(({ fim }) => fim.completa);

/**
 * Confere que o segundo leitor dá as mesmas abas, com os mesmos valores nas mesmas posições.
 *
 * @param {Blob} blob O arquivo.
 * @param {Leitura} leitura O que `lerPlanilha` entregou dele.
 * @returns {Promise<void>} Quando os dois foram comparados.
 * @throws {Error} Se os dois não dão o mesmo, ou se o segundo não abre o arquivo.
 */
export const conferirComOSegundo = async (blob, leitura) => {
  assert.deepEqual(
    celulasDaLeitura(leitura),
    await lerComOSegundo(blob),
    "o segundo leitor não deu as mesmas células",
  );
};
