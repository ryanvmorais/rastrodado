/**
 * @file O nome de uma coluna ou de uma aba, e quando ele é omitido.
 *
 * O nome é o único texto da planilha que chega ao resultado. Ele sai quando é mesmo um nome, e não
 * quando pode ser o dado de alguém: aí a posição basta para achar a coluna.
 */

// @ts-check

import { temDado } from "./formas.js";

/** @import { Cabecalho } from "../planilha/cabecalho.js" */

/**
 * @template {string} Motivo
 * @typedef {object} NomeNoResultado
 * @property {string | null} nome `null` se não há nome ou se ele foi omitido.
 * @property {Motivo | null} nomeOmitido Por que o nome não veio; `null` se ele veio ou se não há.
 */

/**
 * Decide se o nome de uma aba pode sair.
 *
 * @param {string | null} nome O nome; `null` no CSV.
 * @returns {NomeNoResultado<"contem-dado">} O nome ou o motivo de ele ser omitido.
 */
export const nomeDaAba = (nome) =>
  nome !== null && temDado(nome)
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
