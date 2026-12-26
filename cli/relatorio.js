/**
 * @file O resultado em texto, com as frases da página.
 *
 * É texto puro, sem cor e sem quebrar as linhas por conta própria: o terminal as ajusta à largura
 * dele, e um leitor de tela ou um arquivo recebem o mesmo.
 */

// @ts-check

import { COMANDO, escreverNumero } from "../public/js/textos/frases.js";
import { escreverConta, escreverItem, O_QUE_FOI_PROCURADO } from "../public/js/textos/resumo.js";
import { foiLidoInteiro, temAchado } from "./codigo.js";

/** @import { ItemConjunto } from "../public/js/motor/analise/analisar-planilhas.js" */
/** @import { ItemDeArquivo } from "../public/js/motor/analise/analisar-planilhas.js" */

// ---------------------------------------------------------------------------
// UMA PLANILHA
// ---------------------------------------------------------------------------

/**
 * Diz se há o que contar de uma planilha além de que ela está limpa.
 *
 * @param {ItemDeArquivo} item O resultado dela.
 * @returns {boolean} `true` se ela não foi lida, se tem um achado ou se tem um aviso.
 */
const temOQueDizer = (item) =>
  item.tipo === "recusa" ||
  temAchado(item) ||
  item.avisos.length > 0 ||
  item.tabelas.some(({ avisos }) => avisos.length > 0);

/**
 * Escreve o resultado de uma planilha.
 *
 * @param {string} caminho O caminho dela, já pronto para sair.
 * @param {ItemDeArquivo} item O resultado.
 * @returns {string[]} As linhas, com uma em branco no fim. Vazia para a planilha limpa, que só
 *   aparece na contagem.
 */
export const escreverPlanilha = (caminho, item) =>
  temOQueDizer(item) ? [caminho, ...escreverItem(item, true, COMANDO), ""] : [];

// ---------------------------------------------------------------------------
// O FIM
// ---------------------------------------------------------------------------

/**
 * Escreve de quantas pessoas são os dados do conjunto.
 *
 * @param {readonly ItemDeArquivo[]} itens O resultado de cada arquivo.
 * @param {ItemConjunto} conjunto O total deles.
 * @param {number} fechados Quantos caminhos não puderam ser abertos.
 * @returns {string[]} As linhas, com uma em branco no fim. Vazia com um arquivo só, que já disse a
 *   conta dele, e sem nenhum achado, porque a contagem das planilhas já diz isso.
 */
const escreverTotal = (itens, conjunto, fechados) => {
  if (itens.length + fechados < 2 || !itens.some(temAchado)) return [];
  const { pessoas, recusados } = conjunto;
  // O motor não sabe dos que não foram abertos: sem eles, o total também é um "pelo menos".
  const total = pessoas.total && {
    ...pessoas.total,
    parcial: pessoas.total.parcial || fechados > 0,
  };
  const lidos = itens.filter(({ tipo }) => tipo === "planilha");
  const linhas = escreverConta(lidos, { ...conjunto, pessoas: { ...pessoas, total } });
  const naoLidos = recusados + fechados;
  if (total !== null && naoLidos > 0) {
    linhas.push(
      naoLidos === 1
        ? "O total não inclui o arquivo que não foi lido."
        : `O total não inclui os ${escreverNumero(naoLidos)} arquivos que não foram lidos.`,
    );
  }
  return [...linhas, ""];
};

/**
 * Escreve quantas planilhas há em cada situação.
 *
 * @param {readonly ItemDeArquivo[]} itens O resultado de cada uma, pelo menos um.
 * @returns {string} A frase. A situação sem nenhuma planilha não aparece.
 */
const escreverContagem = (itens) => {
  const lidas = itens.filter(({ tipo }) => tipo === "planilha");
  const comAchado = lidas.filter(temAchado).length;
  const limpas = lidas.filter((item) => !temAchado(item) && foiLidoInteiro(item)).length;
  const emParte = lidas.length - comAchado - limpas;
  const recusadas = itens.length - lidas.length;
  const situacoes = [
    { quantas: comAchado, frase: "com algum dos dados procurados" },
    {
      quantas: limpas,
      frase: comAchado > 0 ? "sem nenhum deles" : "sem nenhum dos dados procurados",
    },
    { quantas: emParte, frase: emParte === 1 ? "lida só em parte" : "lidas só em parte" },
    { quantas: recusadas, frase: recusadas === 1 ? "não lida" : "não lidas" },
  ].filter(({ quantas }) => quantas > 0);

  const nome = itens.length === 1 ? "planilha" : "planilhas";
  const planilhas = `${escreverNumero(itens.length)} ${nome}`;
  // Todas na mesma situação: repetir a quantidade não diria nada.
  if (situacoes.length === 1) return `${planilhas}, ${situacoes[0]?.frase}.`;
  const partes = situacoes.map(({ quantas, frase }) => `${escreverNumero(quantas)} ${frase}`);
  return `${planilhas}: ${partes.join(", ")}.`;
};

/**
 * Escreve o que vem depois da última planilha.
 *
 * @param {readonly ItemDeArquivo[]} itens O resultado de cada arquivo, pelo menos um.
 * @param {ItemConjunto} conjunto O total deles.
 * @param {number} fechados Quantos caminhos não puderam ser abertos.
 * @returns {string[]} As linhas: o total de pessoas, a contagem e o que foi procurado.
 */
export const escreverFim = (itens, conjunto, fechados) => [
  ...escreverTotal(itens, conjunto, fechados),
  escreverContagem(itens),
  ...O_QUE_FOI_PROCURADO,
];
