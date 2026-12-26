/**
 * @file Dos caminhos indicados aos arquivos que vão ao motor, e o que não pôde ser aberto.
 */

// @ts-check

import { stat } from "node:fs";
import { resolve } from "node:path";
import { promisify } from "node:util";

import { criarArquivoDoDisco } from "./arquivo-do-disco.js";

const descrever = promisify(stat);

/** @typedef {"nao-existe" | "sem-acesso" | "nao-e-arquivo" | "pasta"} MotivoDeNaoAbrir */

/**
 * @typedef {object} Escolha
 * @property {{ caminho: string, arquivo: Blob }[]} arquivos Os que vão ao motor, na ordem.
 * @property {{ caminho: string, motivo: MotivoDeNaoAbrir }[]} fechados O que não pôde ser aberto.
 */

// Um pedaço do caminho que é um arquivo, e não uma pasta, dá o segundo código.
const NAO_EXISTE = new Set(["ENOENT", "ENOTDIR"]);

/**
 * Procura no disco os arquivos indicados. Nenhum é aberto aqui.
 *
 * @param {readonly string[]} caminhos Os caminhos, como foram escritos.
 * @param {string} pasta A pasta a partir da qual eles valem.
 * @returns {Promise<Escolha>} Os arquivos e o que ficou de fora.
 */
export const escolherArquivos = async (caminhos, pasta) => {
  /** @type {Escolha} */
  const escolha = { arquivos: [], fechados: [] };
  for (const caminho of caminhos) {
    const endereco = resolve(pasta, caminho);
    try {
      const estado = await descrever(endereco);
      if (estado.isFile()) {
        escolha.arquivos.push({ caminho, arquivo: criarArquivoDoDisco(endereco, estado) });
      } else {
        // Um dispositivo ou um canal entre processos poderia nunca acabar de ser lido.
        const motivo = estado.isDirectory() ? "pasta" : "nao-e-arquivo";
        escolha.fechados.push({ caminho, motivo });
      }
    } catch (erro) {
      const codigo = /** @type {NodeJS.ErrnoException} */ (erro).code ?? "";
      const motivo = NAO_EXISTE.has(codigo) ? "nao-existe" : "sem-acesso";
      escolha.fechados.push({ caminho, motivo });
    }
  }
  return escolha;
};
