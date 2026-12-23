/**
 * @file Ajuda dos testes da análise: junta o que `analisarPlanilhas` entrega, para comparar.
 *
 * Confere também o que é parte do contrato em qualquer teste: um item por arquivo, na ordem da
 * lista, e o do conjunto no fim, que com um arquivo só tem os totais dele.
 */

// @ts-check

import assert from "node:assert/strict";

import { analisarPlanilhas } from "../../public/js/motor/analise/analisar-planilhas.js";

/** @import { ColunaAnalisada } from "../../public/js/motor/analise/analisar-planilhas.js" */
/** @import { ItemConjunto } from "../../public/js/motor/analise/analisar-planilhas.js" */
/** @import { ItemDeArquivo } from "../../public/js/motor/analise/analisar-planilhas.js" */
/** @import { ItemPlanilha } from "../../public/js/motor/analise/analisar-planilhas.js" */
/** @import { Reducoes } from "../../public/js/motor/analise/analisar-planilhas.js" */
/** @import { TabelaAnalisada } from "../../public/js/motor/analise/analisar-planilhas.js" */

/**
 * Analisa vários arquivos.
 *
 * @param {Blob[]} arquivos Os arquivos.
 * @param {Reducoes} [reducoes] Limites menores.
 * @returns {Promise<{ itens: ItemDeArquivo[], conjunto: ItemConjunto }>} Os itens, um por arquivo,
 *   e o do conjunto.
 */
export const juntarAnalise = async (arquivos, reducoes) => {
  /** @type {ItemDeArquivo[]} */
  const itens = [];
  /** @type {ItemConjunto | null} */
  let conjunto = null;
  for await (const item of analisarPlanilhas(arquivos, reducoes)) {
    assert.equal(conjunto, null, "houve um item depois do conjunto");
    if (item.tipo === "conjunto") conjunto = item;
    else itens.push(item);
  }
  assert.deepEqual(
    itens.map(({ arquivo }) => arquivo),
    arquivos.map((_, indice) => indice + 1),
  );
  assert.ok(conjunto, "faltou o item do conjunto");
  return { itens, conjunto };
};

/**
 * Analisa um arquivo que o leitor aceita.
 *
 * @param {Blob} arquivo O arquivo.
 * @param {Reducoes} [reducoes] Limites menores.
 * @returns {Promise<ItemPlanilha>} O item dele.
 */
export const analisarUm = async (arquivo, reducoes) => {
  const { itens, conjunto } = await juntarAnalise([arquivo], reducoes);
  const [item] = itens;
  assert.ok(item?.tipo === "planilha", "o arquivo foi recusado");
  assert.deepEqual(
    { distintos: conjunto.distintos, pessoas: conjunto.pessoas },
    { distintos: item.distintos, pessoas: item.pessoas },
    "o conjunto de um arquivo só não tem os totais dele",
  );
  return item;
};

/**
 * Analisa um CSV escrito no teste.
 *
 * @param {string} texto O conteúdo.
 * @param {Reducoes} [reducoes] Limites menores.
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
