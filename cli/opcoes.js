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
 * @property {string[]} caminhos Os arquivos e as pastas, como foram escritos.
 * @property {string[]} ignorar Os padrões do que não é lido.
 */

/** @typedef {{ erro: string }} ErroDeUso A mensagem para a pessoa, sem a quebra do fim. */

/** @type {Readonly<Record<string, "ajuda" | "versao">>} */
const ACOES = { ajuda: "ajuda", help: "ajuda", versao: "versao", version: "versao" };

// As que pedem um valor. Podem se repetir, e os valores se somam.
const COM_VALOR = new Set(["ignorar"]);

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
    options: Object.fromEntries([
      ...Object.keys(ACOES).map((nome) => [nome, { type: "boolean" }]),
      ...[...COM_VALOR].map((nome) => [nome, { type: "string" }]),
    ]),
    // Sem isto, o Node lança o erro dele na primeira opção que não conhece.
    strict: false,
    allowPositionals: true,
    tokens: true,
  });

  /** @type {string[]} */
  const caminhos = [];
  /** @type {string[]} */
  const ignorar = [];
  /** @type {Set<Opcoes["acao"]>} */
  const pedidas = new Set();
  for (const token of tokens) {
    if (token.kind === "positional") caminhos.push(token.value);
    if (token.kind !== "option") continue;
    if (COM_VALOR.has(token.name)) {
      // O Node aceita a opção seguinte como valor: `--ignorar --ajuda` esqueceu o padrão.
      const ehOutraOpcao = !token.inlineValue && token.value?.startsWith("-");
      if (!token.value || ehOutraOpcao) {
        return {
          erro: `A opção ${token.rawName} precisa de um valor. Veja como usá-la com: rastrodado --ajuda`,
        };
      }
      ignorar.push(token.value);
      continue;
    }
    // `Object.hasOwn`, porque `--constructor` também não é uma opção.
    const acao = Object.hasOwn(ACOES, token.name) ? ACOES[token.name] : undefined;
    // Só o nome é citado: o valor de `--opcao=valor` pode ser um dado.
    if (acao === undefined) {
      return { erro: `Não conheço a opção ${escreverCaminho(token.rawName)}. ${VER_AS_OPCOES}` };
    }
    pedidas.add(acao);
  }

  for (const acao of /** @type {const} */ (["ajuda", "versao"])) {
    if (pedidas.has(acao)) return { acao, caminhos, ignorar };
  }
  // O caminho vazio vem de uma variável sem valor, e seria lido como a pasta atual.
  if (caminhos.length === 0 || caminhos.includes("")) {
    return {
      erro: `Indique um arquivo ou uma pasta. Exemplo: rastrodado planilhas/\n${VER_AS_OPCOES}`,
    };
  }
  return { acao: "analisar", caminhos, ignorar };
};
