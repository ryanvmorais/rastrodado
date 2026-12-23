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
