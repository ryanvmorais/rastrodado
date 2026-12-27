/**
 * @file Ajuda dos testes do comando: grava os arquivos numa pasta temporária e o chama nela.
 */

// @ts-check

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { executar } from "../../cli/executar.js";
import { ambienteLimpo, criarPastaTemporaria } from "./repositorio-temporario.js";

/** @import { Ambiente } from "../../cli/executar.js" */

/**
 * @typedef {object} Resultado
 * @property {number} codigo O código de saída.
 * @property {string} saida Tudo o que foi para a saída padrão.
 * @property {string} erro Tudo o que foi para a saída de erro.
 */

/**
 * Grava arquivos numa pasta temporária, apagada no fim do teste.
 *
 * @param {import("node:test").TestContext} t O contexto do teste.
 * @param {Record<string, string | Uint8Array>} [arquivos={}] O conteúdo de cada um, pelo caminho,
 *   que pode ter pastas.
 * @returns {string} O endereço da pasta.
 */
export const gravarArquivos = (t, arquivos = {}) => {
  const { pasta } = criarPastaTemporaria(t);
  for (const [caminho, conteudo] of Object.entries(arquivos)) {
    const endereco = join(pasta, caminho);
    mkdirSync(dirname(endereco), { recursive: true });
    writeFileSync(endereco, conteudo);
  }
  return pasta;
};

/**
 * Chama o comando neste mesmo processo.
 *
 * @param {string} pasta A pasta atual dele.
 * @param {readonly string[]} argumentos O que viria depois do nome do comando.
 * @param {Partial<Ambiente>} [trocas={}] O que foge do comum no ambiente dele.
 * @returns {Promise<Resultado>} O que ele escreveu e o código.
 */
export const rodarComando = async (pasta, argumentos, trocas = {}) => {
  let saida = "";
  let erro = "";
  const codigo = await executar(argumentos, {
    saida: (texto) => void (saida += texto),
    erro: (texto) => void (erro += texto),
    pasta,
    node: process.versions.node,
    terminal: false,
    variaveis: ambienteLimpo(),
    sinal: new AbortController().signal,
    ...trocas,
  });
  return { codigo, saida, erro };
};
