/**
 * @file Ajuda dos testes do leitor: lê um CSV escrito no próprio teste e escreve o resultado
 * esperado.
 */

// @ts-check

import assert from "node:assert/strict";

import { lerPlanilha } from "../../public/js/motor/planilha/ler-planilha.js";
import { byteAByte } from "./blob-controlado.js";
import { juntarEventos } from "./juntar-eventos.js";

/** @import { Limites } from "../../public/js/motor/planilha/limites.js" */
/** @import { Linha } from "../../public/js/motor/planilha/tabela.js" */
/** @import { Leitura, TabelaJunta } from "./juntar-eventos.js" */

/**
 * Lê um texto como arquivo.
 *
 * @param {string} texto O conteúdo.
 * @param {Partial<Limites>} [reducoes] Limites menores.
 * @returns {Promise<Leitura>} O resultado.
 */
export const ler = (texto, reducoes) => juntarEventos(lerPlanilha(new Blob([texto]), reducoes));

/**
 * Lê o texto de uma vez e um byte por vez, e confere que dá no mesmo.
 *
 * A amostra vai só até a primeira quebra. Com a de sempre, o texto inteiro caberia nela e chegaria
 * às células de uma vez, mesmo entregue byte a byte. A primeira linha precisa ter o separador.
 *
 * @param {string} texto O conteúdo.
 * @returns {Promise<Leitura>} O resultado.
 */
export const lerDosDoisJeitos = async (texto) => {
  const inteiro = await ler(texto);
  const caracteresDaAmostra = texto.search(/[\r\n]/);
  assert.ok(caracteresDaAmostra > 0, "o texto precisa de uma primeira linha com quebra");
  const aosPoucos = await juntarEventos(lerPlanilha(byteAByte(texto), { caracteresDaAmostra }));
  assert.deepEqual(aosPoucos, inteiro);
  return inteiro;
};

/**
 * Pega a única tabela de uma leitura.
 *
 * @param {Leitura} leitura O resultado.
 * @returns {TabelaJunta} A tabela.
 */
export const unicaTabela = ({ tabelas }) => {
  assert.equal(tabelas.length, 1);
  return /** @type {TabelaJunta} */ (tabelas[0]);
};

/**
 * Escreve a linha esperada a partir das células, com as vazias no lugar.
 *
 * @param {number} numero A linha no arquivo.
 * @param {string[]} celulas As células, na ordem.
 * @returns {Linha} A linha, só com as preenchidas.
 */
export const linha = (numero, celulas) => {
  const preenchidas = celulas
    .map((valor, indice) => ({ posicao: indice + 1, valor }))
    .filter(({ valor }) => valor !== "");
  return {
    numero,
    posicoes: preenchidas.map(({ posicao }) => posicao),
    valores: preenchidas.map(({ valor }) => valor),
  };
};
