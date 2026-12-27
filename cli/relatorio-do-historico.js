/**
 * @file O resultado da análise de um histórico em texto. As frases de cada planilha são as de um
 * arquivo; aqui está o que só existe num histórico.
 */

// @ts-check

import { enumerar } from "../public/js/textos/frases.js";
import { escreverCaminho } from "./caminhos.js";
import { escreverFim, escreverPlanilha } from "./relatorio.js";

/** @import { ItemConjunto } from "../public/js/motor/analise/analisar-planilhas.js" */
/** @import { ItemDeArquivo } from "../public/js/motor/analise/analisar-planilhas.js" */
/** @import { Tipo } from "../public/js/motor/analise/formas.js" */
/** @import { EscolhaDoHistorico, Versao } from "./historico.js" */

const HISTORICO_INCOMPLETO =
  "O histórico está incompleto: faltam commits ou arquivos neste clone, ou o Git parou antes do fim.";

/**
 * Escreve de onde uma versão veio.
 *
 * @param {Versao} versao A versão.
 * @returns {string} A data, o commit, se ela ainda está no commit atual e os outros caminhos.
 */
const escreverOrigem = ({ data, commit, noCommitAtual, outrosCaminhos }) => {
  const [ano, mes, dia] = data?.slice(0, data.indexOf("T")).split("-") ?? [];
  const quando = data === null ? "sem data" : `de ${dia}/${mes}/${ano}`;
  const onde = noCommitAtual ? "ainda no commit atual" : "só no histórico";
  const outros =
    outrosCaminhos.length === 0
      ? ""
      : ` Também esteve em ${enumerar(outrosCaminhos.map((caminho) => escreverCaminho(caminho)))}.`;
  return `Versão ${quando}, commit ${commit.curto}, ${onde}.${outros}`;
};

/**
 * Escreve o resultado de uma versão.
 *
 * @param {Versao} versao A versão.
 * @param {ItemDeArquivo} item O resultado dela.
 * @returns {string[]} As linhas, com uma em branco no fim. Vazia para a versão limpa.
 */
export const escreverVersao = (versao, item) =>
  // Sem a posição ao lado de um nome omitido: o commit já diz onde a versão está.
  escreverPlanilha([escreverCaminho(versao.caminho), escreverOrigem(versao)], item);

/**
 * Escreve que não havia nenhuma planilha para analisar.
 *
 * @param {EscolhaDoHistorico} escolha O que ficou de fora.
 * @returns {string[]} As linhas.
 */
export const escreverNadaNoHistorico = ({ commits, faltas }) => {
  if (faltas.length > 0) return ["Nada foi analisado.", HISTORICO_INCOMPLETO];
  return [
    commits === 0
      ? "O repositório não tem nenhum commit. Nada foi analisado."
      : "Nenhuma planilha encontrada no histórico. Nada foi analisado.",
  ];
};

/**
 * Escreve o que vem depois da última versão.
 *
 * @param {readonly ItemDeArquivo[]} itens O resultado de cada versão, pelo menos um.
 * @param {ItemConjunto} conjunto O total delas.
 * @param {EscolhaDoHistorico} escolha O que ficou de fora.
 * @param {ReadonlySet<Tipo> | null} tipos Os que mudam o código de saída; `null` são todos.
 * @returns {string[]} As linhas de um conjunto de arquivos, depois do aviso do que falta.
 */
export const escreverFimDoHistorico = (itens, conjunto, escolha, tipos) => [
  ...(escolha.faltas.length > 0 ? [HISTORICO_INCOMPLETO, ""] : []),
  ...escreverFim(itens, conjunto, escolha, tipos),
];
