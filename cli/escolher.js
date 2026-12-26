/**
 * @file Dos caminhos indicados aos arquivos que vão ao motor, e o que não pôde ser aberto.
 */

// @ts-check

import { realpath, stat } from "node:fs";
import { resolve } from "node:path";
import { promisify } from "node:util";

import { criarArquivoDoDisco } from "./arquivo-do-disco.js";

const descrever = promisify(stat);
// A do sistema: a outra, no Windows, não iguala dois caminhos que só diferem nas maiúsculas.
const acharReal = promisify(realpath.native);

/** @typedef {"nao-existe" | "sem-acesso" | "nao-e-arquivo" | "pasta"} MotivoDeNaoAbrir */

/**
 * Um caminho da lista. O que não pôde ser aberto também tem uma posição: é por ela que a pessoa o
 * acha, se o nome foi omitido.
 *
 * @typedef {object} Indicado
 * @property {string} caminho O caminho, como foi escrito.
 * @property {number} posicao A posição na lista, a partir de 1, sem contar os repetidos.
 */

/**
 * @typedef {object} Escolha
 * @property {(Indicado & { arquivo: Blob })[]} arquivos Os que vão ao motor, na ordem.
 * @property {(Indicado & { motivo: MotivoDeNaoAbrir })[]} fechados O que não pôde ser aberto.
 */

// Um pedaço do caminho que é um arquivo, e não uma pasta, dá o segundo código.
const NAO_EXISTE = new Set(["ENOENT", "ENOTDIR"]);

/**
 * Procura no disco os arquivos indicados. Nenhum é aberto aqui.
 *
 * O mesmo arquivo entra uma vez só, com o primeiro caminho, também quando o outro foi escrito de
 * um jeito diferente ou passa por um link.
 *
 * @param {readonly string[]} caminhos Os caminhos, como foram escritos.
 * @param {string} pasta A pasta a partir da qual eles valem.
 * @returns {Promise<Escolha>} Os arquivos e o que ficou de fora.
 */
export const escolherArquivos = async (caminhos, pasta) => {
  /** @type {Escolha} */
  const escolha = { arquivos: [], fechados: [] };
  /** @type {Set<string>} */
  const vistos = new Set();
  for (const caminho of caminhos) {
    const endereco = resolve(pasta, caminho);
    // O que não existe não tem um endereço real, e há discos que não o informam. O escrito serve:
    // no pior caso, um arquivo repetido aparece duas vezes, e nenhum deixa de ser lido.
    const real = await acharReal(endereco).catch(() => endereco);
    if (vistos.has(real)) continue;
    vistos.add(real);
    const posicao = vistos.size;
    try {
      const estado = await descrever(endereco);
      if (estado.isFile()) {
        const arquivo = criarArquivoDoDisco(endereco, estado);
        escolha.arquivos.push({ caminho, posicao, arquivo });
      } else {
        // Um dispositivo ou um canal entre processos poderia nunca acabar de ser lido.
        const motivo = estado.isDirectory() ? "pasta" : "nao-e-arquivo";
        escolha.fechados.push({ caminho, posicao, motivo });
      }
    } catch (erro) {
      const codigo = /** @type {NodeJS.ErrnoException} */ (erro).code ?? "";
      const motivo = NAO_EXISTE.has(codigo) ? "nao-existe" : "sem-acesso";
      escolha.fechados.push({ caminho, posicao, motivo });
    }
  }
  return escolha;
};
