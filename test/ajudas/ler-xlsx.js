/**
 * @file Ajuda dos testes do leitor: lê um XLSX montado no próprio teste e escreve o resultado
 * esperado.
 *
 * Todo arquivo é lido de dois jeitos, que têm de dar no mesmo: compactado e de uma vez, e sem
 * compactar e um byte por vez. O segundo pega o erro que só aparece quando uma marcação ou um
 * caractere fica dividido.
 */

// @ts-check

import assert from "node:assert/strict";

import { lerPlanilha } from "../../public/js/motor/planilha/ler-planilha.js";
import { ArquivoAosPoucos } from "./blob-controlado.js";
import { juntarEventos } from "./juntar-eventos.js";
import { montarFolha, montarZip, partesDoXlsx } from "./montar-xlsx.js";

/** @import { Limites } from "../../public/js/motor/planilha/limites.js" */
/** @import { Linha, Valor } from "../../public/js/motor/planilha/tabela.js" */
/** @import { Leitura } from "./juntar-eventos.js" */
/** @import { Parte } from "./montar-xlsx.js" */

/** O caminho da única aba no XLSX de costume. */
export const FOLHA = "xl/worksheets/sheet1.xml";

/**
 * Lê um XLSX dos dois jeitos e confere que dá no mesmo.
 *
 * @param {Parte[]} partes As partes.
 * @param {Partial<Limites>} [reducoes] Limites menores, nas duas leituras.
 * @returns {Promise<Leitura>} O resultado.
 */
export const lerPartes = async (partes, reducoes) => {
  const compactado = new Blob([montarZip(partes)]);
  const semCompactar = montarZip(partes.map((parte) => ({ comprimida: false, ...parte })));
  const inteiro = await juntarEventos(lerPlanilha(compactado, reducoes));
  const aosPoucos = await juntarEventos(lerPlanilha(new ArquivoAosPoucos(semCompactar), reducoes));
  assert.deepEqual(aosPoucos, inteiro);
  return inteiro;
};

/**
 * Lê uma aba com as linhas escritas no teste.
 *
 * @param {string} linhas Os elementos `row`.
 * @param {string} [depois] O que vem depois dos dados.
 * @param {Partial<Limites>} [reducoes] Limites menores.
 * @returns {Promise<Leitura>} O resultado.
 */
export const lerLinhas = (linhas, depois, reducoes) =>
  lerPartes(partesDoXlsx({ [FOLHA]: montarFolha(linhas, depois) }), reducoes);

/**
 * Escreve a linha esperada.
 *
 * @param {number} numero A linha na aba.
 * @param {Record<number, Valor>} celulas O valor de cada posição.
 * @returns {Linha} A linha.
 */
export const comValores = (numero, celulas) => ({
  numero,
  posicoes: Object.keys(celulas).map(Number),
  valores: Object.values(celulas),
});
