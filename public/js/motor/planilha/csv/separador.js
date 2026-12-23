/**
 * @file O separador de um CSV: o que o arquivo indica ou o que melhor divide o começo dele.
 */

// @ts-check

import { criarLeitorDeLinhas } from "./linhas.js";

/** @import { Limites } from "../limites.js" */

// Na ordem de preferência: só conta se dois empatam em tudo.
const CANDIDATOS = [";", ",", "\t", "|"];

// A indicação que o Excel reconhece, sozinha na primeira linha. A aspa não pode separar: ela já
// tem outro papel.
const INDICACAO = /^sep=([^"\r\n])(?=[\r\n]|$)/i;

// A parte das linhas do mais votado que basta para um candidato mais largo tomar o lugar dele. A
// folga é para as linhas estragadas por uma aspa perdida.
const PARTE_DAS_LINHAS = 0.8;

/**
 * @typedef {object} Divisao
 * @property {number} largura A largura mais comum das linhas.
 * @property {number} linhas Quantas a têm.
 * @property {boolean} desdeAPrimeira `true` se a primeira linha preenchida já a tem.
 */

// Aqui o arquivo é só experimentado: quem para num limite e quem avisa é a leitura de verdade. Se a
// linha larga demais parasse esta, o separador certo não teria voto, e tudo sairia numa coluna só.
const SEM_LIMITE = { colunas: Infinity, caracteresPorLinha: Infinity };
const SEM_OUVINTE = { aoAcharSemPar: () => {}, aoIgnorar: () => {}, aoCortar: () => {} };

/**
 * Acha a largura mais comum das linhas da amostra, lidas com um separador.
 *
 * @param {string} amostra O começo do arquivo.
 * @param {string} separador O candidato.
 * @param {Limites} limites Os limites da leitura.
 * @returns {Divisao} O resultado. No empate, vale a largura maior: um título de uma célula só não
 *   esconde a tabela abaixo dele.
 */
const larguraMaisComum = (amostra, separador, limites) => {
  const leitor = criarLeitorDeLinhas(separador, { ...limites, ...SEM_LIMITE }, SEM_OUVINTE);
  // A amostra pode acabar no meio de uma linha, que sairia mais estreita do que é. Numa amostra de
  // 300 linhas, uma a mais não decide; num arquivo de uma linha só, ela é tudo o que há.
  const lidas = [...leitor.ler(amostra).linhas, ...leitor.terminar().linhas];

  /** @type {Map<number, number>} */
  const porLargura = new Map();
  let primeira = 0;
  for (const { linha, largura } of lidas.slice(0, limites.linhasDaAmostra)) {
    // A linha sem nada não diz nada; a que só tem separadores já mostra qual é ele.
    const vazia = largura === 1 && linha.posicoes.length === 0;
    if (vazia) continue;
    primeira ||= largura;
    porLargura.set(largura, (porLargura.get(largura) ?? 0) + 1);
  }

  let maisComum = { largura: 1, linhas: 0 };
  for (const [largura, linhas] of porLargura) {
    const empate = linhas === maisComum.linhas && largura > maisComum.largura;
    if (linhas > maisComum.linhas || empate) maisComum = { largura, linhas };
  }
  return { ...maisComum, desdeAPrimeira: primeira === maisComum.largura };
};

/**
 * Descobre o separador pelo começo do arquivo.
 *
 * @param {string} amostra O começo do arquivo.
 * @param {Limites} limites Os limites da leitura.
 * @returns {{ separador: string | null, indicado: boolean }} O separador, `null` se a tabela tem
 *   uma coluna só; `indicado` diz que a primeira linha é a indicação, e não faz parte da tabela.
 */
export const descobrirSeparador = (amostra, limites) => {
  const indicacao = INDICACAO.exec(amostra);
  if (indicacao?.[1] !== undefined) return { separador: indicacao[1], indicado: true };

  // Se o mais comum é uma célula por linha, o candidato só aparece dentro de alguns textos.
  const divisoes = CANDIDATOS.map((separador) => ({
    separador,
    ...larguraMaisComum(amostra, separador, limites),
  })).filter(({ largura }) => largura > 1);
  // A ordenação mantém a ordem de preferência entre os que empatam em tudo.
  divisoes.sort((a, b) => b.linhas - a.linhas || b.largura - a.largura);
  const [maisVotado] = divisoes;
  if (maisVotado === undefined) return { separador: null, indicado: false };

  // Numa coluna de valores como "1,50", a vírgula divide todas as linhas de dados, e o separador
  // perde as estragadas. Mas ela não divide a linha dos nomes, e dá menos colunas.
  const daPrimeira = divisoes.find(
    ({ largura, linhas, desdeAPrimeira }) =>
      desdeAPrimeira &&
      largura > maisVotado.largura &&
      linhas >= maisVotado.linhas * PARTE_DAS_LINHAS,
  );
  return { separador: (daPrimeira ?? maisVotado).separador, indicado: false };
};
