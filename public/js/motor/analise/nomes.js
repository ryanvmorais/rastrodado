/**
 * @file O nome de uma coluna ou de uma aba: quando ele é omitido e o que ele anuncia.
 *
 * O nome é o único texto da planilha que chega ao resultado. Ele sai quando é mesmo um nome, e não
 * quando pode ser o dado de alguém: aí a posição basta para achar a coluna.
 *
 * O que ele anuncia nunca decide sozinho o que há na coluna: ajuda a reconhecer o telefone sem DDD
 * e o documento sem os zeros à esquerda e, se os valores são outra coisa, vira um aviso.
 */

// @ts-check

import { temDado } from "./formas.js";

/** @import { Cabecalho } from "../planilha/cabecalho.js" */
/** @import { Tipo } from "./formas.js" */

/**
 * Um tipo que um nome pode anunciar. O CPF mascarado não tem nome próprio: a coluna dele também se
 * chama "CPF".
 *
 * @typedef {Exclude<Tipo, "cpf-mascarado">} TipoAnunciado
 */

/**
 * O nome anuncia o tipo, e nenhum valor da coluna foi reconhecido como tal.
 *
 * @typedef {{ codigo: "nome-contradito", aba: number, coluna: number, tipo: TipoAnunciado }}
 *   AvisoDeNome
 */

/**
 * @template {string} Motivo
 * @typedef {object} NomeNoResultado
 * @property {string | null} nome `null` se não há nome ou se ele foi omitido.
 * @property {Motivo | null} nomeOmitido Por que o nome não veio; `null` se ele veio ou se não há.
 */

// Não se veem: no meio de um número, a procura não o reconheceria, e quem lê o nome, sim. A última
// propriedade é a dos que o Unicode não trata como controle nem como formatação.
const INVISIVEIS = /[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}]/gu;

/**
 * Troca os espaços, os hífens e as barras tipográficos pelos do teclado, que são os que a procura
 * conhece. Um editor de texto e uma página da web os escrevem no lugar dos comuns.
 *
 * @param {string} nome O nome.
 * @returns {string} O nome só para a procura, nunca para o resultado.
 */
const comPontuacaoComum = (nome) =>
  nome
    // Também os algarismos, os parênteses e o arroba de largura inteira.
    .normalize("NFKC")
    .replace(/\p{Z}/gu, " ")
    // O sinal de menos e o marcador em forma de hífen não são hífens para o Unicode.
    .replace(/[\p{Pd}\u{2212}\u{2043}]/gu, "-")
    // As barras de fração e de divisão.
    .replace(/[\u{2044}\u{2215}]/gu, "/");

/**
 * Lista as formas em que um nome é procurado.
 *
 * @param {string} nome O nome.
 * @returns {string[]} O nome como veio e com a pontuação comum, cada um com e sem os invisíveis.
 */
const listarEscritas = (nome) =>
  // Também como veio: uma quebra de linha pode separar o dado do número ao lado, e um algarismo
  // sobrescrito, que na pontuação comum vira um dos do número, também.
  [nome, comPontuacaoComum(nome)].flatMap((escrito) => [escrito, escrito.replace(INVISIVEIS, "")]);

/**
 * Decide se o nome de uma aba, ou o de um arquivo, pode sair.
 *
 * @param {string | null} nome O nome; `null` no CSV.
 * @returns {NomeNoResultado<"contem-dado">} O nome ou o motivo de ele ser omitido.
 */
export const nomeDaAba = (nome) =>
  nome !== null &&
  listarEscritas(nome).some((escrito) =>
    temDado(escrito, tiposAnunciados(escrito).includes("telefone")),
  )
    ? { nome: null, nomeOmitido: "contem-dado" }
    : { nome, nomeOmitido: null };

/**
 * Decide se o nome de uma coluna pode sair.
 *
 * @param {string | null} nome O nome; `null` se a coluna não tem um.
 * @param {Cabecalho} cabecalho Se a tabela tem cabeçalho.
 * @returns {NomeNoResultado<"contem-dado" | "cabecalho-incerto">} O nome ou o motivo de ele ser
 *   omitido.
 */
export const nomeDaColuna = (nome, cabecalho) =>
  // Com o cabeçalho incerto, a primeira linha pode ser a de uma pessoa.
  nome !== null && cabecalho === "incerto"
    ? { nome: null, nomeOmitido: "cabecalho-incerto" }
    : nomeDaAba(nome);

// ---------------------------------------------------------------------------
// O QUE O NOME ANUNCIA
// ---------------------------------------------------------------------------

/**
 * O que anuncia cada tipo, num nome sem acento e em minúsculas: um trecho em qualquer lugar ou, se
 * ele também está dentro de outras palavras ("hotel", "cancelado"), só a palavra inteira.
 *
 * "Contato" fica de fora, porque também é nome de pessoa.
 *
 * @type {readonly { tipo: TipoAnunciado, padrao: RegExp }[]}
 */
const ANUNCIOS = [
  { tipo: "cpf", padrao: /cpf/ },
  { tipo: "cnpj", padrao: /cnpj/ },
  { tipo: "email", padrao: /e-?mail|(?<![a-z])mail(?![a-z])/ },
  { tipo: "telefone", padrao: /telefone|celular|whats|(?<![a-z])(?:fone|tel|cel|fax)(?![a-z])/ },
];

/**
 * Escreve um nome sem acento, em minúsculas e com as palavras separadas.
 *
 * @param {string} nome O nome.
 * @returns {string} O nome, pronto para a procura.
 */
const simplificar = (nome) =>
  nome
    // Num nome como "foneCliente", a maiúscula separa as palavras.
    .replace(/([a-z])(?=[A-Z])/g, "$1 ")
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .toLowerCase();

/**
 * Diz que tipos um nome de coluna anuncia.
 *
 * @param {string | null} nome O nome, também o que será omitido; `null` se não há.
 * @returns {TipoAnunciado[]} Os tipos; vazia se ele não anuncia nenhum.
 */
export const tiposAnunciados = (nome) => {
  if (nome === null) return [];
  const simples = simplificar(nome);
  return ANUNCIOS.filter(({ padrao }) => padrao.test(simples)).map(({ tipo }) => tipo);
};

/**
 * Acha os tipos que o nome de uma coluna anuncia e os valores dela desmentem.
 *
 * @param {string | null} nome O nome; `null` se não há.
 * @param {readonly Tipo[]} achados Os tipos que ela tem, também só no meio dos valores.
 * @returns {TipoAnunciado[]} Os tipos desmentidos.
 */
export const tiposDesmentidos = (nome, achados) => {
  const anunciados = tiposAnunciados(nome);
  const atendidos = new Set(achados);
  // Escondido, o CPF ainda é o que o nome prometeu.
  if (atendidos.has("cpf-mascarado")) atendidos.add("cpf");
  // "CPF/CNPJ" promete um ou outro: uma carteira pode ter só pessoas ou só empresas.
  const documentos = anunciados.filter((tipo) => tipo === "cpf" || tipo === "cnpj");
  if (documentos.some((tipo) => atendidos.has(tipo))) {
    for (const tipo of documentos) atendidos.add(tipo);
  }
  // Em "DDD_TEL", o telefone pode estar na coluna ao lado: só o DDD já é o que o nome prometeu.
  if (nome !== null && simplificar(nome).includes("ddd")) atendidos.add("telefone");
  return anunciados.filter((tipo) => !atendidos.has(tipo));
};
