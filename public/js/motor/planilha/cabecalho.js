/**
 * @file Acha o cabeçalho de uma tabela pelas primeiras linhas dela.
 *
 * Responde uma de três coisas: achado, ausente ou incerto. Uma lista de nomes sem cabeçalho é igual
 * a uma tabela de textos com cabeçalho, e a dúvida é declarada para o nome de alguém não sair como
 * título de coluna sem aviso.
 *
 * Os padrões daqui só respondem "isto parece dado?". Reconhecer dado pessoal nas colunas fica fora
 * deste módulo.
 */

// @ts-check

import { cnpjValido, cpfValido } from "../digitos.js";

/** @import { Linha, Valor } from "./tabela.js" */

/**
 * `achado`: há cabeçalho. `ausente`: a primeira linha da tabela já é dado. `incerto`: nada a
 * distingue das outras.
 *
 * @typedef {"achado" | "ausente" | "incerto"} Cabecalho
 */

// O tamanho máximo de um e-mail, o mais longo dos tipos. Uma célula maior é texto e nem chega aos
// padrões: numa de milhões de caracteres, a repetição deles estouraria a pilha.
const MAIOR_DADO = 254;

const PADROES_DE_DADO = [
  // Número, com ponto ou vírgula nos milhares e nos decimais, e a notação científica em que o Excel
  // exporta um número longo.
  /^[+-]?\d+(?:[.,]\d+)*(?:e[+-]?\d+)?$/i,
  // Data com dia, mês e ano, com ou sem hora. Só mês e ano ("01/2025") é nome comum de coluna.
  /^(?:\d{1,2}[/-]\d{1,2}[/-](?:\d{4}|\d{2})|\d{4}[/-]\d{1,2}[/-]\d{1,2})(?:[T ]\d{1,2}:\d{2}(?::\d{2}(?:[.,]\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/,
  // E-mail.
  /^[^\s@]+@[^\s@]+\.[^\s@.]+$/,
  // Telefone, com ou sem código do país e DDD. Dois anos ("2024-2025") são um período.
  /^(?!(?:19|20)\d{2}[- ](?:19|20)\d{2}$)(?:\+?\d{2}[ -]?)?(?:\(?0?\d{2}\)?[ -]?)?\d{4,5}[ -]?\d{4}$/,
  // CPF e CNPJ com toda a pontuação: a forma basta. Um documento digitado errado também é dado.
  /^\d{3}\.\d{3}\.\d{3}-\d{2}$/,
  /^[0-9A-Z]{2}\.[0-9A-Z]{3}\.[0-9A-Z]{3}\/[0-9A-Z]{4}-\d{2}$/,
];

/**
 * Escreve um valor como texto.
 *
 * @param {Valor} valor O valor de uma célula.
 * @returns {string} O texto; o de um erro é o código dele.
 */
export const comoTexto = (valor) => (typeof valor === "object" ? valor.erro : String(valor));

/**
 * Diz se um valor parece dado, e não nome de coluna.
 *
 * @param {Valor} valor O valor de uma célula.
 * @returns {boolean} `true` se a célula é, inteira, um número, uma data, um e-mail, um telefone, um
 *   CPF ou um CNPJ.
 */
const pareceDado = (valor) => {
  const texto = comoTexto(valor);
  if (texto.length > MAIOR_DADO) return false;
  const aparado = texto.trim();
  if (PADROES_DE_DADO.some((padrao) => padrao.test(aparado))) return true;
  // Sem a pontuação completa, um código qualquer tem a mesma forma: só os verificadores distinguem.
  const semPontuacao = aparado.replace(/[./-]/g, "");
  return cpfValido(semPontuacao) || cnpjValido(semPontuacao);
};

/**
 * Acha a primeira linha da tabela propriamente dita, abaixo de títulos e linhas soltas.
 *
 * @param {Linha[]} amostra As primeiras linhas preenchidas.
 * @returns {number} O índice da primeira linha com pelo menos metade das células preenchidas da
 *   linha mais cheia; 0 numa amostra vazia.
 */
const acharCandidata = (amostra) => {
  const maisCheia = amostra.reduce((maior, { posicoes }) => Math.max(maior, posicoes.length), 0);
  const indice = amostra.findIndex(({ posicoes }) => posicoes.length * 2 >= maisCheia);
  return Math.max(indice, 0);
};

/**
 * Diz se alguma coluna tem um nome em cima e, na maioria das células preenchidas de baixo, dado.
 *
 * Uma coluna sem nome não conta: um campo vazio na primeira linha é comum também em dado.
 *
 * @param {Linha} candidata A linha que pode ser o cabeçalho, sem nenhum dado.
 * @param {Linha[]} abaixo As linhas seguintes da amostra.
 * @returns {boolean} `true` se há pelo menos uma coluna assim.
 */
const temColunaDeDados = (candidata, abaixo) => {
  /** @type {Map<number | undefined, { dados: number, total: number }>} */
  const colunas = new Map(candidata.posicoes.map((posicao) => [posicao, { dados: 0, total: 0 }]));
  for (const { posicoes, valores } of abaixo) {
    for (const [indice, valor] of valores.entries()) {
      const coluna = colunas.get(posicoes[indice]);
      if (!coluna) continue;
      coluna.total += 1;
      if (pareceDado(valor)) coluna.dados += 1;
    }
  }
  return Array.from(colunas.values()).some(({ dados, total }) => dados * 2 > total);
};

/**
 * Procura o cabeçalho na amostra do começo da tabela.
 *
 * @param {Linha[]} amostra As primeiras linhas preenchidas, na ordem do arquivo.
 * @returns {{ cabecalho: Cabecalho, indice: number }} A resposta e o índice da primeira linha da
 *   tabela: a do cabeçalho ou, se ele está ausente, a primeira de dados.
 */
export const acharCabecalho = (amostra) => {
  const indice = acharCandidata(amostra);
  const candidata = amostra[indice];
  if (!candidata || candidata.valores.some(pareceDado)) return { cabecalho: "ausente", indice };
  const achado = temColunaDeDados(candidata, amostra.slice(indice + 1));
  return { cabecalho: achado ? "achado" : "incerto", indice };
};
