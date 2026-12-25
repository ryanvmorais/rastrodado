/**
 * @file Dígitos verificadores de CPF e de CNPJ.
 *
 * Diz se um documento, já sem pontuação, tem os dois últimos dígitos que o cálculo oficial dá, e
 * os acrescenta a um número que ainda não os tem.
 * Verificador correto não prova que o documento existe, só que ele não é uma sequência qualquer.
 * Procurar documento em texto e ler planilha ficam fora deste módulo.
 */

// @ts-check

// Os pesos do segundo dígito verificador, um por posição. Os do primeiro são os mesmos sem o da
// frente, porque ele se calcula sobre uma posição a menos.
const PESOS_CPF = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
const PESOS_CNPJ = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

// Sem pontuação: quem chama a retira, porque só ele sabe de onde o texto veio.
const FORMATO_CPF = /^\d{11}$/;
// O CNPJ aceita letra maiúscula nas 12 primeiras posições; os verificadores são sempre dígitos.
const FORMATO_CNPJ = /^[0-9A-Z]{12}\d{2}$/;

// Passa no cálculo (todo CPF repetido passa, e o CNPJ só de zeros também), mas é preenchimento de
// campo, não documento.
const CARACTERE_REPETIDO = /^(.)\1+$/;

// O valor de cada caractere é o código ASCII menos o do zero: "7" vale 7 e "A" vale 17.
const CODIGO_DO_ZERO = 48;

/**
 * Calcula um dígito verificador sobre o começo do documento.
 *
 * @param {string} documento O documento sem pontuação.
 * @param {number[]} pesos O peso de cada posição, a partir da primeira.
 * @returns {number} O dígito, de 0 a 9.
 */
const calcularDigito = (documento, pesos) => {
  const soma = pesos.reduce(
    (total, peso, posicao) => total + peso * (documento.charCodeAt(posicao) - CODIGO_DO_ZERO),
    0,
  );
  const resto = soma % 11;
  // Restos 0 e 1 dariam 11 e 10, que não cabem num dígito: a regra oficial manda usar 0.
  return resto < 2 ? 0 : 11 - resto;
};

/**
 * Confere os dois últimos dígitos do documento.
 *
 * @param {string} documento O documento sem pontuação, já no formato certo.
 * @param {number[]} pesos Os pesos do segundo dígito.
 * @returns {boolean} `true` se os dois conferem.
 */
const verificadoresConferem = (documento, pesos) => {
  const primeiro = calcularDigito(documento, pesos.slice(1));
  const segundo = calcularDigito(documento, pesos);
  return documento.endsWith(`${primeiro}${segundo}`);
};

/**
 * Diz se um CPF tem os dígitos verificadores corretos.
 *
 * @param {string} texto O CPF sem pontuação.
 * @returns {boolean} `true` se são 11 dígitos, não todos iguais, com os verificadores corretos.
 */
export const cpfValido = (texto) =>
  FORMATO_CPF.test(texto) &&
  !CARACTERE_REPETIDO.test(texto) &&
  verificadoresConferem(texto, PESOS_CPF);

/**
 * Diz se um CNPJ, numérico ou alfanumérico, tem os dígitos verificadores corretos.
 *
 * @param {string} texto O CNPJ sem pontuação, com as letras em maiúscula.
 * @returns {boolean} `true` se são 12 dígitos ou letras maiúsculas e mais 2 dígitos, não todos
 *   iguais, com os verificadores corretos.
 */
export const cnpjValido = (texto) =>
  FORMATO_CNPJ.test(texto) &&
  !CARACTERE_REPETIDO.test(texto) &&
  verificadoresConferem(texto, PESOS_CNPJ);

/**
 * Acrescenta a um número os dois dígitos verificadores.
 *
 * @param {string} base O documento sem eles e sem pontuação.
 * @param {number[]} pesos Os pesos do segundo dígito.
 * @returns {string} O documento inteiro, sem pontuação.
 */
const acrescentarVerificadores = (base, pesos) => {
  const comPrimeiro = `${base}${calcularDigito(base, pesos.slice(1))}`;
  return `${comPrimeiro}${calcularDigito(comPrimeiro, pesos)}`;
};

/**
 * Completa um CPF fictício.
 *
 * @param {string} base Os 9 primeiros dígitos.
 * @returns {string} O CPF, sem pontuação.
 */
export const completarCpf = (base) => acrescentarVerificadores(base, PESOS_CPF);

/**
 * Completa um CNPJ fictício.
 *
 * @param {string} base Os 12 primeiros dígitos ou letras maiúsculas.
 * @returns {string} O CNPJ, sem pontuação.
 */
export const completarCnpj = (base) => acrescentarVerificadores(base, PESOS_CNPJ);
