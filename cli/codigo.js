/**
 * @file O código de saída: é por ele que um hook ou um CI decide.
 */

// @ts-check

import { PROCURADOS } from "../public/js/motor/analise/formas.js";
import { frasesDoQueFaltou, juntarAchados } from "../public/js/textos/frases.js";

/** @import { ItemDeArquivo } from "../public/js/motor/analise/analisar-planilhas.js" */
/** @import { Tipo } from "../public/js/motor/analise/formas.js" */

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
 * Lista os tipos achados num arquivo.
 *
 * @param {ItemDeArquivo} item O resultado dele.
 * @returns {Tipo[]} O de cada achado, numa coluna, no meio de outros valores ou fora da tabela. Um
 *   tipo pode se repetir.
 */
const listarTipos = (item) =>
  item.tipo === "planilha" ? juntarAchados(item).map(({ tipo }) => tipo) : [];

/**
 * Diz se um arquivo tem algum dos dados procurados.
 *
 * @param {ItemDeArquivo} item O resultado dele.
 * @returns {boolean} `true` com um achado de qualquer tipo, também dos que não mudam o código.
 */
export const temAchado = (item) => listarTipos(item).length > 0;

/**
 * Lista os tipos que foram achados e não mudam o código de saída.
 *
 * @param {readonly ItemDeArquivo[]} itens O resultado de cada arquivo.
 * @param {ReadonlySet<Tipo> | null} tipos Os que mudam o código; `null` são todos.
 * @returns {Tipo[]} Cada um uma vez, na ordem dos procurados.
 */
export const listarSemEfeito = (itens, tipos) => {
  if (tipos === null) return [];
  const achados = new Set(itens.flatMap(listarTipos));
  return PROCURADOS.filter((tipo) => achados.has(tipo) && !tipos.has(tipo));
};

/**
 * Decide o código de saída.
 *
 * @param {readonly ItemDeArquivo[]} itens O resultado de cada arquivo.
 * @param {number} fechados Quantos caminhos não puderam ser abertos.
 * @param {ReadonlySet<Tipo> | null} tipos Os que mudam o código; `null` são todos.
 * @returns {0 | 1 | 2} `2` se algo não foi lido, mesmo que haja achados: quem lê "há dado pessoal"
 *   saberia só de uma parte. `1` se tudo foi lido e há um achado de um dos tipos; `0` no resto.
 */
export const decidirCodigo = (itens, fechados, tipos) => {
  if (fechados > 0 || !itens.every(foiLidoInteiro)) return 2;
  const achados = itens.flatMap(listarTipos);
  return achados.some((tipo) => tipos === null || tipos.has(tipo)) ? 1 : 0;
};
