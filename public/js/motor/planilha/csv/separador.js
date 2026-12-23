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

/**
 * Acha a largura mais comum das linhas da amostra, lidas com um separador.
 *
 * @param {string} amostra O começo do arquivo.
 * @param {string} separador O candidato.
 * @param {Limites} limites Os limites da leitura.
 * @returns {{ largura: number, linhas: number }} A largura e quantas linhas a têm. No empate, a
 *   maior: um título de uma célula só não esconde a tabela abaixo dele.
 */
const larguraMaisComum = (amostra, separador, limites) => {
  const leitor = criarLeitorDeLinhas(separador);
  const lidas = leitor.ler(amostra);
  // A amostra pode acabar no meio de uma linha, que sairia mais estreita do que é. Numa amostra de
  // 300 linhas, uma a mais não decide; num arquivo de uma linha só, ela é tudo o que há.
  lidas.push(leitor.terminar());

  /** @type {Map<number, number>} */
  const porLargura = new Map();
  for (const { linha, largura } of lidas.slice(0, limites.linhasDaAmostra)) {
    // A linha sem nada não diz nada; a que só tem separadores já mostra qual é ele.
    const vazia = largura === 1 && linha.posicoes.length === 0;
    if (!vazia) porLargura.set(largura, (porLargura.get(largura) ?? 0) + 1);
  }

  let maisComum = { largura: 1, linhas: 0 };
  for (const [largura, linhas] of porLargura) {
    const empate = linhas === maisComum.linhas && largura > maisComum.largura;
    if (linhas > maisComum.linhas || empate) maisComum = { largura, linhas };
  }
  return maisComum;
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

  /** @type {string | null} */
  let separador = null;
  let melhor = { largura: 1, linhas: 0 };
  for (const candidato of CANDIDATOS) {
    const atual = larguraMaisComum(amostra, candidato, limites);
    // Se o mais comum é uma célula por linha, o candidato só aparece dentro de alguns textos.
    if (atual.largura === 1) continue;
    const empate = atual.linhas === melhor.linhas && atual.largura > melhor.largura;
    if (atual.linhas > melhor.linhas || empate) {
      separador = candidato;
      melhor = atual;
    }
  }
  return { separador, indicado: false };
};
