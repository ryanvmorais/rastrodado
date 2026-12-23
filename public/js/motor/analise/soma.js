/**
 * @file A soma dos valores distintos e das linhas, de um arquivo ou do conjunto deles.
 *
 * As duas são iguais por dentro, e a do conjunto só recebe a de um arquivo quando ele termina: o
 * que foi contado num arquivo que falhou no meio nunca chega ao total.
 */

// @ts-check

import { criarDistintos } from "./distintos.js";
import { contarPessoas, criarCombinacoes } from "./pessoas.js";

/** @import { Contagem, Distintos, Reserva } from "./distintos.js" */
/** @import { TipoComDistintos } from "./formas.js" */
/** @import { Pessoas } from "./pessoas.js" */

/**
 * @typedef {object} Soma
 * @property {Record<TipoComDistintos, Distintos>} distintos Os valores distintos.
 * @property {number[]} combinacoes Quantas linhas há em cada combinação de tipos.
 * @property {boolean} incompleta `true` se faltou ler algo: todas as contagens são parciais.
 */

/**
 * @typedef {object} Totais
 * @property {Record<TipoComDistintos, Contagem>} distintos Quantos valores diferentes há: o que se
 *   repete noutra coluna, noutra aba ou, no conjunto, noutro arquivo conta uma vez.
 * @property {Pessoas} pessoas De quantas pessoas são os dados.
 */

/**
 * Abre uma soma.
 *
 * @param {Reserva} reserva A da análise.
 * @returns {Soma} A soma, sem nada.
 */
export const criarSoma = (reserva) => ({
  distintos: {
    cpf: criarDistintos(reserva),
    cnpj: criarDistintos(reserva),
    email: criarDistintos(reserva),
    telefone: criarDistintos(reserva),
  },
  combinacoes: criarCombinacoes(),
  incompleta: false,
});

/**
 * Junta duas tabelas de distintos numa só.
 *
 * A maior recebe a menor: com um arquivo só, ou com um muito maior do que os outros, quase nada é
 * copiado.
 *
 * @param {Distintos} uma Uma tabela.
 * @param {Distintos} outra A outra.
 * @returns {Distintos} A maior delas, com os valores das duas. A menor não serve mais.
 */
const unir = (uma, outra) => {
  const [maior, menor] = uma.contar().total > outra.contar().total ? [uma, outra] : [outra, uma];
  maior.absorver(menor);
  return maior;
};

/**
 * Põe a soma de um arquivo na do conjunto.
 *
 * @param {Soma} conjunto A do conjunto.
 * @param {Soma} doArquivo A do arquivo, que depois disso não serve mais.
 * @returns {void}
 */
export const juntarSoma = (conjunto, doArquivo) => {
  conjunto.distintos = {
    cpf: unir(conjunto.distintos.cpf, doArquivo.distintos.cpf),
    cnpj: unir(conjunto.distintos.cnpj, doArquivo.distintos.cnpj),
    email: unir(conjunto.distintos.email, doArquivo.distintos.email),
    telefone: unir(conjunto.distintos.telefone, doArquivo.distintos.telefone),
  };
  conjunto.combinacoes = conjunto.combinacoes.map(
    (linhas, combinacao) => linhas + (doArquivo.combinacoes[combinacao] ?? 0),
  );
  conjunto.incompleta ||= doArquivo.incompleta;
};

/**
 * Diz se algum valor de uma soma ficou de fora por falta de lugar.
 *
 * @param {Soma} soma A soma.
 * @returns {boolean} `true` se ficou.
 */
export const passouDoLimite = ({ distintos }) =>
  Object.values(distintos).some((tabela) => tabela.contar().parcial);

/**
 * Diz os totais de uma soma.
 *
 * @param {Soma} soma A soma.
 * @returns {Totais} Os distintos de cada tipo e as pessoas.
 */
export const totalizar = ({ distintos: tabelas, combinacoes, incompleta }) => {
  /**
   * @param {TipoComDistintos} tipo O tipo.
   * @returns {Contagem} Quantos valores diferentes há dele.
   */
  const contar = (tipo) => {
    const { total, parcial } = tabelas[tipo].contar();
    return { total, parcial: parcial || incompleta };
  };
  const distintos = {
    cpf: contar("cpf"),
    cnpj: contar("cnpj"),
    email: contar("email"),
    telefone: contar("telefone"),
  };
  return { distintos, pessoas: contarPessoas(distintos, combinacoes) };
};
