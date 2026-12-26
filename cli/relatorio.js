/**
 * @file O resultado em texto, com as frases da página.
 *
 * É texto puro, sem cor e sem quebrar as linhas por conta própria: o terminal as ajusta à largura
 * dele, e um leitor de tela ou um arquivo recebem o mesmo.
 */

// @ts-check

import { COMANDO } from "../public/js/textos/frases.js";
import { escreverItem, O_QUE_FOI_PROCURADO } from "../public/js/textos/resumo.js";
import { foiLidoInteiro, temAchado } from "./codigo.js";

/** @import { ItemDeArquivo } from "../public/js/motor/analise/analisar-planilhas.js" */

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
 * Resume a situação de uma planilha.
 *
 * @param {ItemDeArquivo} item O resultado dela.
 * @returns {string} A situação, para o fim de uma frase.
 */
const fraseDaSituacao = (item) => {
  if (item.tipo === "recusa") return "não lida";
  if (temAchado(item)) return "com algum dos dados procurados";
  return foiLidoInteiro(item) ? "sem nenhum dos dados procurados" : "lida só em parte";
};

/**
 * Escreve o resultado de uma planilha.
 *
 * @param {string} caminho O caminho dela, já pronto para sair.
 * @param {ItemDeArquivo} item O resultado.
 * @returns {string[]} As linhas. A planilha limpa só aparece na contagem.
 */
export const escreverPlanilha = (caminho, item) => [
  ...(temOQueDizer(item) ? [caminho, ...escreverItem(item, true, COMANDO), ""] : []),
  `1 planilha, ${fraseDaSituacao(item)}.`,
  ...O_QUE_FOI_PROCURADO,
];
