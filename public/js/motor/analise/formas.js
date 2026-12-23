/**
 * @file As formas de cada tipo de dado procurado, numa célula inteira e no nome de uma coluna.
 *
 * Diz o que um valor sozinho pode ser. Se a coluna é daquele tipo, quem decide é o `coluna.js`: um
 * número qualquer também passa no cálculo do CPF, cerca de 1 vez em 100.
 */

// @ts-check

import { cnpjValido, cpfValido } from "../digitos.js";

/** @typedef {"cpf" | "cnpj"} Tipo */

/**
 * Os tipos que a análise procura, na ordem em que saem no resultado.
 *
 * @type {readonly Tipo[]}
 */
export const PROCURADOS = Object.freeze(["cpf", "cnpj"]);

// O tamanho de um CNPJ com toda a pontuação, a mais longa das formas. Uma célula maior nem chega
// aos padrões.
const MAIOR_FORMA = 18;

// Marcado, com o hífen antes dos verificadores, ou solto, só com os algarismos.
const CPF = /^(?:\d{3}\.?\d{3}\.?\d{3}-\d{2}|\d{11})$/;

// Marcado, com a barra ou com o hífen antes dos verificadores. A pontuação já diz o que ele é, e
// por isso a letra minúscula também vale.
const CNPJ_MARCADO =
  /^[0-9A-Z]{2}\.?[0-9A-Z]{3}\.?[0-9A-Z]{3}(?:\/[0-9A-Z]{4}-?|[0-9A-Z]{4}-)\d{2}$/i;
const CNPJ_SOLTO = /^[0-9A-Z]{12}\d{2}$/;

// Dentro de um nome, a busca é mais larga: omitir um nome à toa custa menos do que mostrar um
// documento. A pontuação pode faltar ou ser outra, porque o Excel não aceita a barra no nome de uma
// aba, e o número pode estar colado a uma letra ("CPF123..."). Só o CNPJ com letras precisa da
// fronteira: sem ela, qualquer palavra longa teria vários candidatos.
const NO_NOME = [
  /(?<!\d)\d{3}[ ./-]?\d{3}[ ./-]?\d{3}[ ./-]?\d{2}(?!\d)/g,
  /(?<!\d)\d{2}[ ./-]?\d{3}[ ./-]?\d{3}[ ./-]?\d{4}[ ./-]?\d{2}(?!\d)/g,
  /(?<![0-9A-Z])[0-9A-Z]{2}[ ./-]?[0-9A-Z]{3}[ ./-]?[0-9A-Z]{3}[ ./-]?[0-9A-Z]{4}[ ./-]?\d{2}(?![0-9A-Z])/gi,
];

/**
 * Tira a pontuação de um documento.
 *
 * @param {string} texto O documento.
 * @returns {string} Só os algarismos e as letras, em maiúsculas.
 */
export const semPontuacao = (texto) => texto.replace(/[ ./-]/g, "").toUpperCase();

/**
 * Diz de que tipo é uma célula inteira.
 *
 * @param {string} texto O valor, sem espaços nas pontas.
 * @returns {Tipo | null} O tipo, se a forma e os dígitos verificadores são os dele.
 */
export const tipoDaCelula = (texto) => {
  if (texto.length > MAIOR_FORMA) return null;
  if (CPF.test(texto)) return cpfValido(semPontuacao(texto)) ? "cpf" : null;
  if (CNPJ_SOLTO.test(texto) || CNPJ_MARCADO.test(texto)) {
    return cnpjValido(semPontuacao(texto)) ? "cnpj" : null;
  }
  return null;
};

/**
 * Diz se um nome de coluna ou de aba traz um dado dos tipos procurados.
 *
 * @param {string} nome O nome.
 * @returns {boolean} `true` se há pelo menos um, sozinho ou no meio de outras palavras.
 */
export const temDado = (nome) =>
  NO_NOME.some((padrao) =>
    Array.from(nome.matchAll(padrao), ([trecho]) => semPontuacao(trecho)).some(
      (documento) => cpfValido(documento) || cnpjValido(documento),
    ),
  );
