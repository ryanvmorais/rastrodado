/**
 * @file Ajuda dos testes da análise: junta o que `analisarPlanilhas` entrega, para comparar.
 *
 * Confere também a ordem dos itens, que é parte do contrato: um por arquivo, na ordem da lista.
 */

// @ts-check

import assert from "node:assert/strict";

import { analisarPlanilhas } from "../../public/js/motor/analise/analisar-planilhas.js";

/** @import { Item, ItemPlanilha } from "../../public/js/motor/analise/analisar-planilhas.js" */
/** @import { ColunaAnalisada } from "../../public/js/motor/analise/analisar-planilhas.js" */
/** @import { TabelaAnalisada } from "../../public/js/motor/analise/analisar-planilhas.js" */
/** @import { Limites } from "../../public/js/motor/planilha/limites.js" */

/**
 * Analisa vários arquivos.
 *
 * @param {Blob[]} arquivos Os arquivos.
 * @param {Partial<Limites>} [reducoes] Limites menores.
 * @returns {Promise<Item[]>} Os itens, um por arquivo.
 */
export const juntarAnalise = async (arquivos, reducoes) => {
  /** @type {Item[]} */
  const itens = [];
  for await (const item of analisarPlanilhas(arquivos, reducoes)) itens.push(item);
  assert.deepEqual(
    itens.map(({ arquivo }) => arquivo),
    arquivos.map((_, indice) => indice + 1),
  );
  return itens;
};

/**
 * Analisa um arquivo que o leitor aceita.
 *
 * @param {Blob} arquivo O arquivo.
 * @param {Partial<Limites>} [reducoes] Limites menores.
 * @returns {Promise<ItemPlanilha>} O item dele.
 */
export const analisarUm = async (arquivo, reducoes) => {
  const [item] = await juntarAnalise([arquivo], reducoes);
  assert.ok(item?.tipo === "planilha", "o arquivo foi recusado");
  return item;
};

/**
 * Analisa um CSV escrito no teste.
 *
 * @param {string} texto O conteúdo.
 * @param {Partial<Limites>} [reducoes] Limites menores.
 * @returns {Promise<TabelaAnalisada>} A tabela dele.
 */
export const analisarCsv = async (texto, reducoes) => {
  const { tabelas } = await analisarUm(new Blob([texto]), reducoes);
  assert.equal(tabelas.length, 1);
  return /** @type {TabelaAnalisada} */ (tabelas[0]);
};

/**
 * Analisa uma coluna de um CSV, ao lado de uma de números de ordem.
 *
 * A outra coluna dá ao leitor certeza do cabeçalho e faz uma célula vazia ser uma célula, e não uma
 * linha em branco.
 *
 * @param {string[]} valores As células, sem a do cabeçalho.
 * @param {string} [nome="campo"] O nome dela.
 * @returns {Promise<ColunaAnalisada>} A coluna.
 */
export const analisarColuna = async (valores, nome = "campo") => {
  const linhas = valores.map((valor, indice) => `${indice + 1};${valor}`);
  const { colunas } = await analisarCsv([`ordem;${nome}`, ...linhas].join("\n"));
  assert.equal(colunas.length, 2);
  return /** @type {ColunaAnalisada} */ (colunas[1]);
};
