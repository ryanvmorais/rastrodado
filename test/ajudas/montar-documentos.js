/**
 * @file Ajuda dos testes da análise: monta, ao rodar, CPFs e CNPJs de verificador certo.
 *
 * Uma coluna de teste precisa de mais documentos do que os dois fictícios de cada tipo, e nenhum
 * outro pode ficar escrito num arquivo. Aqui só estão os números de partida, sem os verificadores.
 * O teste compara contagens, para a falha não mostrar um documento no log.
 */

// @ts-check

const CODIGO_DO_ZERO = 48;

/**
 * Acrescenta a um número os dois dígitos verificadores.
 *
 * O cálculo é escrito de outro jeito que o do motor, da direita para a esquerda, para um erro lá
 * não se repetir aqui.
 *
 * @param {string} base O documento sem os verificadores.
 * @param {number} maiorPeso O peso em que a contagem volta ao 2.
 * @returns {string} O documento inteiro, sem pontuação.
 */
const comVerificadores = (base, maiorPeso) => {
  let documento = base;
  for (let vez = 0; vez < 2; vez += 1) {
    let soma = 0;
    let peso = 2;
    for (const caractere of Array.from(documento).reverse()) {
      soma += (caractere.charCodeAt(0) - CODIGO_DO_ZERO) * peso;
      peso = peso === maiorPeso ? 2 : peso + 1;
    }
    documento += String(((soma * 10) % 11) % 10);
  }
  return documento;
};

/**
 * Monta CPFs diferentes, em sequência.
 *
 * @param {number} quantidade Quantos.
 * @param {string} [comeco="2"] As primeiras posições. Um número perderia os zeros que houver nelas.
 * @returns {string[]} Os CPFs, sem pontuação.
 */
export const montarCpfs = (quantidade, comeco = "2") =>
  Array.from({ length: quantidade }, (_, indice) =>
    comVerificadores(comeco + String(indice + 1).padStart(9 - comeco.length, "0"), 11),
  );

/**
 * Monta CNPJs diferentes, em sequência.
 *
 * @param {number} quantidade Quantos.
 * @param {string} [comeco="20"] As primeiras posições; com letras, os CNPJs são alfanuméricos.
 * @returns {string[]} Os CNPJs, sem pontuação.
 */
export const montarCnpjs = (quantidade, comeco = "20") =>
  Array.from({ length: quantidade }, (_, indice) =>
    comVerificadores(`${comeco}${String(indice + 1).padStart(8 - comeco.length, "0")}0001`, 9),
  );

/**
 * Troca o último dígito verificador por um errado.
 *
 * @param {string} documento O documento, com ou sem pontuação.
 * @returns {string} O mesmo, com o último dígito uma unidade acima; o 9 vira 0.
 */
export const comVerificadorErrado = (documento) =>
  documento.slice(0, -1) + String((Number(documento.at(-1)) + 1) % 10);

/**
 * Tira os zeros à esquerda, como faz uma planilha que grava o documento como número.
 *
 * @param {string} documento O documento, sem pontuação.
 * @returns {string} O documento, mais curto se começava por zero.
 */
export const semZeros = (documento) => documento.replace(/^0+/, "");

/**
 * Põe a pontuação de costume num CPF.
 *
 * @param {string} cpf O CPF, sem pontuação.
 * @returns {string} O CPF com os pontos e o hífen.
 */
export const pontuarCpf = (cpf) => cpf.replace(/^(...)(...)(...)(..)$/, "$1.$2.$3-$4");

/**
 * Põe a pontuação de costume num CNPJ.
 *
 * @param {string} cnpj O CNPJ, sem pontuação.
 * @returns {string} O CNPJ com os pontos, a barra e o hífen.
 */
export const pontuarCnpj = (cnpj) => cnpj.replace(/^(..)(...)(...)(....)(..)$/, "$1.$2.$3/$4-$5");
