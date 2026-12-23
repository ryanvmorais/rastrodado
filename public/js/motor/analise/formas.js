/**
 * @file As formas de cada tipo de dado procurado, numa célula inteira, no meio de um texto e no
 * nome de uma coluna.
 *
 * Diz o que um valor sozinho pode ser. Se ele é mesmo daquele tipo, quem decide é o `coluna.js`: um
 * número qualquer também passa no cálculo do CPF, cerca de 1 vez em 100.
 *
 * O CPF mascarado é um tipo à parte: sem todos os algarismos, não há o que conferir nem comparar.
 */

// @ts-check

import { cnpjValido, cpfValido } from "../digitos.js";
import { ZEROS_DO_CNPJ, ZEROS_DO_CPF } from "./limites.js";

/** @typedef {"cpf" | "cpf-mascarado" | "cnpj" | "email"} Tipo */

/**
 * Os tipos em que dois valores podem ser comparados. No CPF mascarado, os algarismos à vista podem
 * ser os mesmos em mais de uma pessoa.
 *
 * @typedef {Exclude<Tipo, "cpf-mascarado">} TipoComDistintos
 */

/**
 * @typedef {object} Dado
 * @property {Tipo} tipo O tipo que tem esta forma.
 * @property {string} valor O documento sem pontuação e com as letras em maiúsculas, ou o e-mail em
 *   minúsculas: duas escritas do mesmo dado dão o mesmo valor.
 * @property {boolean} solto `true` se está sem pontuação: só os verificadores dizem o que ele é. O
 *   CPF mascarado e o e-mail nunca são soltos, porque a escrita já o diz.
 * @property {boolean} inteiro `true` se ocupa a célula inteira.
 * @property {boolean} confere Se os dígitos verificadores são os certos; sempre `true` no CPF
 *   mascarado e no e-mail, que não têm como ser conferidos.
 * @property {boolean} recuperado `true` se só confere com os zeros à esquerda de volta.
 */

/**
 * Os tipos que a análise procura, na ordem em que saem no resultado.
 *
 * @type {readonly Tipo[]}
 */
export const PROCURADOS = Object.freeze(["cpf", "cpf-mascarado", "cnpj", "email"]);

/**
 * Tira a pontuação de um documento.
 *
 * @param {string} texto O documento.
 * @returns {string} Só os algarismos e as letras, em maiúsculas.
 */
const semPontuacao = (texto) => texto.replace(/[ ./-]/g, "").toUpperCase();

// Os sinais que escondem um algarismo do CPF.
const SINAIS_DA_MASCARA = "*xX•";
const POSICAO_MASCARADA = String.raw`[\d${SINAIS_DA_MASCARA}]`;
const ESCONDIDAS = new RegExp(`[${SINAIS_DA_MASCARA}]`, "g");

// Só os verificadores escondidos, que se calculam com os outros nove: esconde menos do que qualquer
// outra máscara.
const SO_SEM_VERIFICADORES = new RegExp(String.raw`^\d{9}[${SINAIS_DA_MASCARA}]{2}$`);

// Nas outras, com menos do que isto escondido ou à vista, a escrita não basta: uma medida como
// "100x100x100" também tem 11 posições.
const MENOR_PARTE_DA_MASCARA = 3;

/**
 * Diz se um trecho com as posições de um CPF está mesmo mascarado.
 *
 * @param {string} trecho O trecho, com ou sem pontuação.
 * @returns {boolean} `true` se há posições escondidas e algarismos à vista em número suficiente.
 */
const estaMascarado = (trecho) =>
  SO_SEM_VERIFICADORES.test(semPontuacao(trecho)) ||
  ((trecho.match(ESCONDIDAS)?.length ?? 0) >= MENOR_PARTE_DA_MASCARA &&
    (trecho.match(/\d/g)?.length ?? 0) >= MENOR_PARTE_DA_MASCARA);

// --- Numa célula ---

const TAMANHO_DO_CPF = 11;
const TAMANHO_DO_CNPJ = 14;

// O CPF que perdeu os zeros é a mais curta das formas: uma célula menor nem chega aos padrões.
const MENOR_FORMA = TAMANHO_DO_CPF - ZEROS_DO_CPF;

// Marcado, com o hífen antes dos verificadores.
const CPF_MARCADO = String.raw`\d{3}\.?\d{3}\.?\d{3}-\d{2}`;

// Marcado, com a barra ou com o hífen antes dos verificadores. A pontuação já diz o que ele é, e
// por isso a letra minúscula também vale.
const POSICAO = "[0-9A-Za-z]";
const RAIZ_DO_CNPJ = String.raw`${POSICAO}{2}\.?${POSICAO}{3}\.?${POSICAO}{3}`;
const CNPJ_MARCADO = String.raw`${RAIZ_DO_CNPJ}(?:/${POSICAO}{4}-?|${POSICAO}{4}-)\d{2}`;

// Um dado colado a um destes é pedaço de outra coisa. As letras são as do português, sem o "ª" e o
// "º": o segundo vem colado ao número em "nº".
const LETRAS = "A-Za-zÀ-ÖØ-öø-ÿ";
const COLADO = `[0-9${LETRAS}]`;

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

// Um sinal da máscara está no lugar de um algarismo, e por isso também é fronteira.
const COLADO_A_MASCARA = `${COLADO}|[${SINAIS_DA_MASCARA}]`;
const TRES_POSICOES = `${POSICAO_MASCARADA}{3}`;
const CPF_MASCARADO = String.raw`${TRES_POSICOES}\.?${TRES_POSICOES}\.?${TRES_POSICOES}-${POSICAO_MASCARADA}{2}`;
const MASCARADOS = new RegExp(
  String.raw`(?<!${COLADO_A_MASCARA}|\d\.)${CPF_MASCARADO}(?!${COLADO_A_MASCARA}|\.\d)`,
  "g",
);

// Sem pontuação, só na célula inteira: no meio de um texto, pode ser parte de um código.
const MASCARADO_SEM_PONTUACAO = new RegExp(`^${POSICAO_MASCARADA}{${TAMANHO_DO_CPF}}$`);

// Cada parte do endereço tem o tamanho máximo que o padrão do e-mail lhe dá, e oito níveis de
// domínio são mais do que se usa: sem um máximo, uma célula de milhões de caracteres travaria a
// busca. As letras com acento valem, porque um domínio ".br" pode tê-las.
const PARTE_DO_DOMINIO = String.raw`${COLADO}(?:[0-9${LETRAS}-]{0,61}${COLADO})?`;
const EMAILS = new RegExp(
  String.raw`(?<!${COLADO}|_)(?:${COLADO}|_)[0-9${LETRAS}._%+-]{0,63}@(?:${PARTE_DO_DOMINIO}\.){1,8}[A-Za-z]{2,63}(?!${COLADO})`,
  "g",
);

const SO_ALGARISMOS = /^\d+$/;

/** @type {readonly Dado[]} */
const NENHUM = Object.freeze([]);

/**
 * Devolve a um número curto os zeros à esquerda que a planilha apagou.
 *
 * @param {string} texto A célula inteira.
 * @returns {Dado | null} O documento; `null` se o número não confere nem com os zeros.
 */
const devolverZeros = (texto) => {
  const ehCpf = texto.length < TAMANHO_DO_CPF;
  const tamanho = ehCpf ? TAMANHO_DO_CPF : TAMANHO_DO_CNPJ;
  const faltam = tamanho - texto.length;
  if (faltam < 1 || faltam > (ehCpf ? ZEROS_DO_CPF : ZEROS_DO_CNPJ)) return null;
  if (!SO_ALGARISMOS.test(texto)) return null;
  const valor = texto.padStart(tamanho, "0");
  if (!(ehCpf ? cpfValido(valor) : cnpjValido(valor))) return null;
  return {
    tipo: ehCpf ? "cpf" : "cnpj",
    valor,
    solto: true,
    inteiro: true,
    confere: true,
    recuperado: true,
  };
};

/**
 * Acha os CPFs mascarados de uma célula.
 *
 * @param {string} texto A célula inteira.
 * @returns {Dado[]} Os CPFs, com a máscara.
 */
const acharMascarados = (texto) => {
  const trechos = MASCARADO_SEM_PONTUACAO.test(texto) ? [texto] : (texto.match(MASCARADOS) ?? []);
  return trechos.filter(estaMascarado).map((trecho) => ({
    tipo: "cpf-mascarado",
    valor: semPontuacao(trecho),
    solto: false,
    inteiro: trecho.length === texto.length,
    confere: true,
    recuperado: false,
  }));
};

/**
 * Acha tudo o que tem a forma de um documento numa célula.
 *
 * @param {string} texto O valor, sem espaços nas pontas.
 * @returns {readonly Dado[]} Os documentos, também os que não conferem: é a proporção deles
 *   que diz se os outros são coincidência. O que perdeu os zeros só vem se confere.
 */
const acharDocumentos = (texto) => {
  if (texto.length < MENOR_FORMA) return NENHUM;
  const recuperado = devolverZeros(texto);
  if (recuperado) return [recuperado];
  if (texto.length < TAMANHO_DO_CPF) return NENHUM;
  const marcados = texto.match(MARCADOS);
  const soltos = texto.match(SOLTOS);
  const mascarados = acharMascarados(texto);
  if (marcados === null && soltos === null) return mascarados;

  /**
   * @param {string} trecho O que casou com uma das formas.
   * @param {boolean} solto Se ele está sem pontuação.
   * @returns {Dado} O documento.
   */
  const descrever = (trecho, solto) => {
    const valor = solto ? trecho : semPontuacao(trecho);
    const ehCpf = valor.length === TAMANHO_DO_CPF;
    return {
      tipo: ehCpf ? "cpf" : "cnpj",
      valor,
      solto,
      inteiro: trecho.length === texto.length,
      confere: ehCpf ? cpfValido(valor) : cnpjValido(valor),
      recuperado: false,
    };
  };
  return [
    ...(marcados ?? []).map((trecho) => descrever(trecho, false)),
    ...(soltos ?? []).map((trecho) => descrever(trecho, true)),
    ...mascarados,
  ];
};

/**
 * Acha tudo o que tem a forma de um dos tipos procurados numa célula.
 *
 * @param {string} texto O valor, sem espaços nas pontas.
 * @returns {readonly Dado[]} Os documentos, também os que não conferem, e os e-mails.
 */
export const acharDados = (texto) => {
  // Quase nenhuma célula tem um "@", e procurá-lo custa muito menos do que o padrão inteiro.
  const enderecos = texto.includes("@") ? texto.match(EMAILS) : null;
  if (enderecos === null) return acharDocumentos(texto);
  return [
    // O número de um endereço é parte dele: um celular ali passaria por CPF 1 vez em 100. O espaço
    // que fica no lugar também diz que nenhum documento ocupa a célula inteira.
    ...acharDocumentos(texto.replace(EMAILS, " ")),
    ...enderecos.map(
      (endereco) =>
        /** @type {const} */ ({
          tipo: "email",
          valor: endereco.toLowerCase(),
          solto: false,
          inteiro: endereco.length === texto.length,
          confere: true,
          recuperado: false,
        }),
    ),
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
const MASCARADO_NO_NOME = new RegExp(`(?:${TRES_POSICOES}[ ./-]?){3}${POSICAO_MASCARADA}{2}`, "g");

/**
 * Diz se um nome de coluna ou de aba traz um dado dos tipos procurados.
 *
 * @param {string} nome O nome.
 * @returns {boolean} `true` se há pelo menos um, sozinho ou no meio de outras palavras.
 */
export const temDado = (nome) =>
  nome.search(EMAILS) !== -1 ||
  (nome.match(MASCARADO_NO_NOME) ?? []).some(estaMascarado) ||
  NO_NOME.some((padrao) =>
    Array.from(nome.matchAll(padrao), ([trecho]) => semPontuacao(trecho)).some(
      (documento) => cpfValido(documento) || cnpjValido(documento),
    ),
  );
