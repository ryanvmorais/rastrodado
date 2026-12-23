/**
 * @file De quantas pessoas são os dados.
 *
 * Conta por uma base só, e diz qual foi: somar dados de tipos diferentes contaria a mesma pessoa
 * mais de uma vez. O que ficou fora da conta também é dito, em linhas. O CNPJ não participa, porque
 * é de empresa.
 */

// @ts-check

/** @import { Contagem } from "./distintos.js" */
/** @import { Tipo, TipoComDistintos } from "./formas.js" */

/** @typedef {Exclude<TipoComDistintos, "cnpj">} Base */

/**
 * @typedef {object} Pessoas
 * @property {Base | null} base O dado que as conta; `null` se não há como contar pessoas.
 * @property {Contagem | null} total `null` sem base: não é zero.
 * @property {number} linhasForaDaBase As que têm dado pessoal e nenhum valor da base.
 */

/**
 * O que cada tipo soma à combinação de uma linha: um bit para cada um que é dado de pessoa.
 *
 * @type {Readonly<Record<Tipo, number>>}
 */
export const MARCAS = Object.freeze({ cpf: 1, "cpf-mascarado": 2, cnpj: 0, email: 4, telefone: 8 });

/**
 * As bases, da melhor para a pior. O CPF é de uma pessoa só e não muda. Já o e-mail, uma pessoa
 * pode ter dois, e um setor inteiro pode usar o mesmo. O telefone é o que mais se divide: uma casa
 * ou uma empresa inteira atende no mesmo número.
 *
 * @type {readonly Base[]}
 */
const BASES = ["cpf", "email", "telefone"];

/**
 * Cria a conta das linhas por combinação de tipos.
 *
 * A base só é conhecida no fim do arquivo. As combinações são poucas, e guardá-las dispensa guardar
 * as linhas.
 *
 * @returns {number[]} Quantas linhas há em cada combinação, a partir da que não tem nenhum tipo.
 */
export const criarCombinacoes = () => {
  const todas = Object.values(MARCAS).reduce((soma, marca) => soma + marca, 0);
  return Array.from({ length: todas + 1 }, () => 0);
};

/**
 * Conta as pessoas de um arquivo.
 *
 * @param {Record<TipoComDistintos, Contagem>} distintos Os valores distintos do arquivo.
 * @param {number[]} combinacoes Quantas linhas há em cada combinação de tipos.
 * @returns {Pessoas} A base, o total e as linhas fora dela.
 */
export const contarPessoas = (distintos, combinacoes) => {
  // Sem nenhuma base, "zero pessoas" afirmaria o que não se sabe.
  const base = BASES.find((tipo) => distintos[tipo].total > 0) ?? null;
  const marcaDaBase = base === null ? 0 : MARCAS[base];
  const linhasForaDaBase = combinacoes.reduce(
    (total, linhas, combinacao) =>
      combinacao !== 0 && (combinacao & marcaDaBase) === 0 ? total + linhas : total,
    0,
  );
  return { base, total: base === null ? null : distintos[base], linhasForaDaBase };
};
