/**
 * @file Ajuda dos testes do leitor: lê um XLSX montado no próprio teste e escreve o resultado
 * esperado.
 *
 * Todo arquivo é lido de dois jeitos, que têm de dar no mesmo: compactado e de uma vez, e sem
 * compactar e um byte por vez. O segundo pega o erro que só aparece quando uma marcação ou um
 * caractere fica dividido. O que foi lido por inteiro é comparado também com o segundo leitor.
 */

// @ts-check

import assert from "node:assert/strict";

import { lerPlanilha } from "../../public/js/motor/planilha/ler-planilha.js";
import { ArquivoAosPoucos } from "./blob-controlado.js";
import { juntarEventos } from "./juntar-eventos.js";
import { montarFolha, montarZip, partesDoXlsx } from "./montar-xlsx.js";
import { conferirComOSegundo, foiLidoInteiro } from "./segundo-leitor.js";

/** @import { Limites } from "../../public/js/motor/planilha/limites.js" */
/** @import { Linha, Valor } from "../../public/js/motor/planilha/tabela.js" */
/** @import { Leitura } from "./juntar-eventos.js" */
/** @import { OpcoesDoZip, Parte } from "./montar-xlsx.js" */

/**
 * @typedef {object} OpcoesDaLeitura
 * @property {"igual" | "difere"} [segundoLeitor="igual"] `"difere"` se o segundo leitor não dá o
 *   mesmo, ou porque erra ou porque o arquivo é inválido e cada um o entende de um jeito. A
 *   diferença também é conferida: a exceção que deixa de ser necessária reprova o teste.
 * @property {OpcoesDoZip} [zip] O que o ZIP tem de incomum.
 */

/** O caminho da única aba no XLSX de costume. */
export const FOLHA = "xl/worksheets/sheet1.xml";

/**
 * Lê um XLSX dos dois jeitos e confere que dá no mesmo.
 *
 * @param {Parte[]} partes As partes.
 * @param {Partial<Limites>} [reducoes] Limites menores, nas duas leituras.
 * @param {OpcoesDaLeitura} [opcoes={}] O que foge do comum.
 * @returns {Promise<Leitura>} O resultado.
 */
export const lerPartes = async (partes, reducoes, { segundoLeitor = "igual", zip } = {}) => {
  const compactado = new Blob([montarZip(partes, zip)]);
  const semCompactar = montarZip(
    partes.map((parte) => ({ comprimida: false, ...parte })),
    zip,
  );
  const inteiro = await juntarEventos(lerPlanilha(compactado, reducoes));
  const aosPoucos = await juntarEventos(lerPlanilha(new ArquivoAosPoucos(semCompactar), reducoes));
  assert.deepEqual(aosPoucos, inteiro);

  if (segundoLeitor === "difere") {
    assert.ok(foiLidoInteiro(inteiro), "sem a leitura inteira, não há o que comparar");
    await assert.rejects(conferirComOSegundo(compactado, inteiro), "os dois leitores dão o mesmo");
  } else if (foiLidoInteiro(inteiro)) {
    await conferirComOSegundo(compactado, inteiro);
  }
  return inteiro;
};

/**
 * Lê uma aba com as linhas escritas no teste.
 *
 * @param {string} linhas Os elementos `row`.
 * @param {string} [depois] O que vem depois dos dados.
 * @param {Partial<Limites>} [reducoes] Limites menores.
 * @param {OpcoesDaLeitura} [opcoes] O que foge do comum.
 * @returns {Promise<Leitura>} O resultado.
 */
export const lerLinhas = (linhas, depois, reducoes, opcoes) =>
  lerPartes(partesDoXlsx({ [FOLHA]: montarFolha(linhas, depois) }), reducoes, opcoes);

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
