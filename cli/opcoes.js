/**
 * @file Lê os argumentos do comando.
 *
 * O `parseArgs` do Node só os separa. As mensagens são daqui, porque as dele são em inglês e
 * repetem o argumento como veio.
 */

// @ts-check

import { parseArgs } from "node:util";

import { escreverCaminho } from "./caminhos.js";

/**
 * O que o comando deve fazer.
 *
 * @typedef {object} Opcoes
 * @property {"analisar" | "ajuda" | "versao"} acao O que fazer.
 * @property {string[]} caminhos Os arquivos, como foram escritos.
 */

/** @typedef {{ erro: string }} ErroDeUso A mensagem para a pessoa, sem a quebra do fim. */

/** @type {Readonly<Record<string, "ajuda" | "versao">>} */
const ACOES = { ajuda: "ajuda", help: "ajuda", versao: "versao", version: "versao" };

const VER_AS_OPCOES = "Veja as opções com: rastrodado --ajuda";

/**
 * Lê os argumentos.
 *
 * @param {readonly string[]} argumentos O que veio depois do nome do comando.
 * @returns {Opcoes | ErroDeUso} O que fazer, ou por que não deu para entender.
 */
export const lerOpcoes = (argumentos) => {
  const { tokens } = parseArgs({
    args: [...argumentos],
    options: Object.fromEntries(
      Object.keys(ACOES).map((nome) => [nome, { type: /** @type {const} */ ("boolean") }]),
    ),
    // Sem isto, o Node lança o erro dele na primeira opção que não conhece.
    strict: false,
    allowPositionals: true,
    tokens: true,
  });

  /** @type {string[]} */
  const caminhos = [];
  /** @type {Set<Opcoes["acao"]>} */
  const pedidas = new Set();
  for (const token of tokens) {
    if (token.kind === "positional") caminhos.push(token.value);
    if (token.kind !== "option") continue;
    // `Object.hasOwn`, porque `--constructor` também não é uma opção.
    const acao = Object.hasOwn(ACOES, token.name) ? ACOES[token.name] : undefined;
    // Só o nome é citado: o valor de `--opcao=valor` pode ser um dado.
    if (acao === undefined) {
      return { erro: `Não conheço a opção ${escreverCaminho(token.rawName)}. ${VER_AS_OPCOES}` };
    }
    pedidas.add(acao);
  }

  for (const acao of /** @type {const} */ (["ajuda", "versao"])) {
    if (pedidas.has(acao)) return { acao, caminhos };
  }
  // O caminho vazio vem de uma variável sem valor, e seria lido como a pasta atual.
  if (caminhos.length === 0 || caminhos.includes("")) {
    return {
      erro: `Indique um arquivo. Exemplo: rastrodado clientes.xlsx\n${VER_AS_OPCOES}`,
    };
  }
  if (caminhos.length > 1) {
    return { erro: `Indique um arquivo de cada vez. ${VER_AS_OPCOES}` };
  }
  return { acao: "analisar", caminhos };
};
