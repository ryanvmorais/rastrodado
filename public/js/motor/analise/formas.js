/**
 * @file As formas de cada tipo de dado procurado, numa célula inteira, no meio de um texto e no
 * nome de uma coluna.
 *
 * Diz o que um valor sozinho pode ser. Se ele é mesmo daquele tipo, quem decide é o `coluna.js`: um
 * número qualquer também passa no cálculo do CPF, cerca de 1 vez em 100.
 */

// @ts-check

import { cnpjValido, cpfValido } from "../digitos.js";

/** @typedef {"cpf" | "cnpj"} Tipo */

/**
 * @typedef {object} Documento
 * @property {Tipo} tipo O tipo que tem esta forma.
 * @property {string} numero O documento sem pontuação e com as letras em maiúsculas.
 * @property {boolean} solto `true` se está sem pontuação: só os verificadores dizem o que ele é.
 * @property {boolean} inteiro `true` se ocupa a célula inteira.
 * @property {boolean} confere Se os dígitos verificadores são os certos.
 */

/**
 * Os tipos que a análise procura, na ordem em que saem no resultado.
 *
 * @type {readonly Tipo[]}
 */
export const PROCURADOS = Object.freeze(["cpf", "cnpj"]);

/**
 * Tira a pontuação de um documento.
 *
 * @param {string} texto O documento.
 * @returns {string} Só os algarismos e as letras, em maiúsculas.
 */
const semPontuacao = (texto) => texto.replace(/[ ./-]/g, "").toUpperCase();

// --- Numa célula ---

// O CPF sem pontuação é a mais curta das formas: uma célula menor nem chega aos padrões.
const TAMANHO_DO_CPF = 11;

// Marcado, com o hífen antes dos verificadores.
const CPF_MARCADO = String.raw`\d{3}\.?\d{3}\.?\d{3}-\d{2}`;

// Marcado, com a barra ou com o hífen antes dos verificadores. A pontuação já diz o que ele é, e
// por isso a letra minúscula também vale.
const POSICAO = "[0-9A-Za-z]";
const RAIZ_DO_CNPJ = String.raw`${POSICAO}{2}\.?${POSICAO}{3}\.?${POSICAO}{3}`;
const CNPJ_MARCADO = String.raw`${RAIZ_DO_CNPJ}(?:/${POSICAO}{4}-?|${POSICAO}{4}-)\d{2}`;

// Um documento colado a um destes é pedaço de outra coisa. As letras são as do português, sem o "ª"
// e o "º": o segundo vem colado ao número em "nº".
const COLADO = "[0-9A-Za-zÀ-ÖØ-öø-ÿ]";

// O ponto entre algarismos faz dos dois lados um número só. A vírgula não faz, porque um número com
// hífen não tem casas decimais: ela separa os documentos de uma lista.
const MARCADOS = new RegExp(
  String.raw`(?<!${COLADO}|\d\.)(?:${CPF_MARCADO}|${CNPJ_MARCADO})(?!${COLADO}|\.\d)`,
  "g",
);

// Sem pontuação, a vírgula pode ser a das casas decimais. Ela só separa uma lista se tem 11
// algarismos ou mais de cada lado: uma planilha não guarda um número com tantos.
const ANTES_DO_SOLTO = String.raw`(?<!${COLADO}|\d\.|(?<!\d{10})\d,)`;
const DEPOIS_DO_SOLTO = String.raw`(?!${COLADO}|\.\d|,\d(?!\d{10}))`;
const SOLTOS = new RegExp(
  String.raw`${ANTES_DO_SOLTO}(?:\d{11}|[0-9A-Z]{12}\d{2})${DEPOIS_DO_SOLTO}`,
  "g",
);

/** @type {readonly Documento[]} */
const NENHUM = Object.freeze([]);

/**
 * Acha tudo o que tem a forma de um documento numa célula.
 *
 * @param {string} texto O valor, sem espaços nas pontas.
 * @returns {readonly Documento[]} Os documentos, também os que não conferem: é a proporção deles
 *   que diz se os outros são coincidência.
 */
export const acharDocumentos = (texto) => {
  if (texto.length < TAMANHO_DO_CPF) return NENHUM;
  const marcados = texto.match(MARCADOS);
  const soltos = texto.match(SOLTOS);
  if (marcados === null && soltos === null) return NENHUM;

  /**
   * @param {string} trecho O que casou com uma das formas.
   * @param {boolean} solto Se ele está sem pontuação.
   * @returns {Documento} O documento.
   */
  const descrever = (trecho, solto) => {
    const numero = solto ? trecho : semPontuacao(trecho);
    const ehCpf = numero.length === TAMANHO_DO_CPF;
    return {
      tipo: ehCpf ? "cpf" : "cnpj",
      numero,
      solto,
      inteiro: trecho.length === texto.length,
      confere: ehCpf ? cpfValido(numero) : cnpjValido(numero),
    };
  };
  return [
    ...(marcados ?? []).map((trecho) => descrever(trecho, false)),
    ...(soltos ?? []).map((trecho) => descrever(trecho, true)),
  ];
};

// --- No nome de uma coluna ou de uma aba ---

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
