/**
 * @file Os limites da análise, com o motivo de cada um.
 */

// @ts-check

// As linhas que um achado no meio dos valores cita: bastam para começar a revisão da coluna. As
// quantidades dele contam todas.
export const LINHAS_CITADAS = 100;

// Os zeros à esquerda que um documento pode ter perdido e ainda ser reconhecido. O CNPJ para em 2:
// com 3 a menos, ele tem os 11 algarismos de um CPF.
export const ZEROS_DO_CPF = 3;
export const ZEROS_DO_CNPJ = 2;

// Os valores distintos guardados ao mesmo tempo, na soma de todas as contagens abertas. Na pior
// ocupação das tabelas, o processo da aba chega a 549 MB só com eles. Sem ele, um conjunto enorme
// fecharia a aba do navegador por falta de memória, e a pessoa perderia tudo; com ele, o total
// passa a ser um "pelo menos".
export const VALORES_GUARDADOS = 15_000_000;

/**
 * Os limites da análise que os testes reduzem.
 *
 * @typedef {object} LimitesDaAnalise
 * @property {number} valoresGuardados O que vale no lugar de `VALORES_GUARDADOS`.
 */
