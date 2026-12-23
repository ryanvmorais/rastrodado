/**
 * @file De quantas pessoas são os dados.
 *
 * Conta por uma base só, e diz qual foi: somar dados de tipos diferentes contaria a mesma pessoa
 * mais de uma vez. O CNPJ não participa, porque é de empresa.
 */

// @ts-check

/** @import { Contagem } from "./distintos.js" */
/** @import { Tipo } from "./formas.js" */

/**
 * @typedef {object} Pessoas
 * @property {"cpf" | null} base O dado que as conta; `null` se não há como contar pessoas.
 * @property {Contagem | null} total `null` sem base: não é zero.
 */

/**
 * Conta as pessoas de um arquivo.
 *
 * @param {Record<Tipo, Contagem>} distintos Os valores distintos do arquivo.
 * @returns {Pessoas} A base e o total.
 */
export const contarPessoas = ({ cpf }) =>
  // Sem nenhum CPF, "zero pessoas" afirmaria o que não se sabe.
  cpf.total > 0 ? { base: "cpf", total: cpf } : { base: null, total: null };
