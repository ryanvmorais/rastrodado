/**
 * @file O código de saída: é por ele que um hook ou um CI decide.
 */

// @ts-check

import { frasesDoQueFaltou, juntarAchados } from "../public/js/textos/frases.js";

/** @import { ItemDeArquivo } from "../public/js/motor/analise/analisar-planilhas.js" */

/**
 * Diz se um arquivo foi lido inteiro.
 *
 * @param {ItemDeArquivo} item O resultado dele.
 * @returns {boolean} `false` se ele foi recusado ou se faltou ler uma parte.
 */
export const foiLidoInteiro = (item) =>
  item.tipo === "planilha" &&
  frasesDoQueFaltou({
    tabelas: item.tabelas,
    // Com valores distintos demais, tudo foi lido: só a conta é um "pelo menos".
    avisos: item.avisos.filter(({ codigo }) => codigo !== "limite-de-distintos"),
  }).length === 0;

/**
 * Diz se um arquivo tem algum dos dados procurados.
 *
 * @param {ItemDeArquivo} item O resultado dele.
 * @returns {boolean} `true` com um achado numa coluna, no meio de outros valores ou fora da tabela.
 */
export const temAchado = (item) => item.tipo === "planilha" && juntarAchados(item).length > 0;

/**
 * Decide o código de saída.
 *
 * @param {readonly ItemDeArquivo[]} itens O resultado de cada arquivo.
 * @param {number} fechados Quantos caminhos não puderam ser abertos.
 * @returns {0 | 1 | 2} `2` se algo não foi lido, mesmo que haja achados: quem lê "há dado pessoal"
 *   saberia só de uma parte. `1` se tudo foi lido e há um achado; `0` no resto.
 */
export const decidirCodigo = (itens, fechados) => {
  if (fechados > 0 || !itens.every(foiLidoInteiro)) return 2;
  return itens.some(temAchado) ? 1 : 0;
};
