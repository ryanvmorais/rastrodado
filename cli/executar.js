/**
 * @file A sequência inteira do comando, dos argumentos ao código de saída.
 *
 * Não toca no processo: recebe as duas saídas, a pasta atual e a versão do Node. Assim, os testes a
 * chamam como o sistema a chamaria.
 */

// @ts-check

import pacote from "../package.json" with { type: "json" };
import { analisarPlanilhas } from "../public/js/motor/analise/analisar-planilhas.js";
import { AJUDA } from "./ajuda.js";
import { escreverCaminho } from "./caminhos.js";
import { decidirCodigo } from "./codigo.js";
import { escolherArquivos } from "./escolher.js";
import { lerOpcoes } from "./opcoes.js";
import { escreverPlanilha } from "./relatorio.js";

/** @import { ItemDeArquivo } from "../public/js/motor/analise/analisar-planilhas.js" */
/** @import { MotivoDeNaoAbrir } from "./escolher.js" */

// A mais antiga em que os testes do comando rodam. É a mesma do `engines`.
const NODE_MINIMO = 24;

// Fixa: a mensagem do erro poderia trazer um pedaço da planilha.
const ERRO_INESPERADO = "O comando teve um erro e parou. O resultado está incompleto.";

/**
 * Uma frase para cada motivo de um caminho não ser aberto.
 *
 * @type {Readonly<Record<MotivoDeNaoAbrir, (caminho: string) => string>>}
 */
const NAO_ABERTOS = {
  "nao-existe": (caminho) => `Não encontrei ${caminho}.`,
  "sem-acesso": (caminho) =>
    `Não consegui abrir ${caminho}. Confira se você tem permissão para lê-lo.`,
  "nao-e-arquivo": (caminho) => `${caminho} não é um arquivo nem uma pasta.`,
  pasta: (caminho) => `${caminho} é uma pasta, e o comando só analisa arquivos.`,
};

/**
 * De onde o comando roda e para onde ele escreve.
 *
 * @typedef {object} Ambiente
 * @property {(texto: string) => void} saida Escreve na saída padrão.
 * @property {(texto: string) => void} erro Escreve na saída de erro.
 * @property {string} pasta A pasta atual.
 * @property {string} node A versão do Node, como "26.1.0".
 */

/**
 * Faz o que os argumentos pedem.
 *
 * @param {readonly string[]} argumentos O que veio depois do nome do comando.
 * @param {Ambiente} ambiente De onde ele roda.
 * @returns {Promise<number>} O código de saída.
 */
const atender = async (argumentos, { saida, erro, pasta, node }) => {
  if (Number.parseInt(node, 10) < NODE_MINIMO) {
    erro(`O Rastrodado precisa do Node ${NODE_MINIMO} ou mais novo. Este é o ${node}.\n`);
    return 2;
  }

  const opcoes = lerOpcoes(argumentos);
  if ("erro" in opcoes) {
    erro(`${opcoes.erro}\n`);
    return 2;
  }
  if (opcoes.acao === "ajuda") {
    saida(`${AJUDA}\n`);
    return 0;
  }
  if (opcoes.acao === "versao") {
    saida(`${pacote.version}\n`);
    return 0;
  }

  const { arquivos, fechados } = await escolherArquivos(opcoes.caminhos, pasta);
  for (const { caminho, motivo } of fechados) {
    erro(`${NAO_ABERTOS[motivo](escreverCaminho(caminho))}\n`);
  }

  /** @type {ItemDeArquivo[]} */
  const itens = [];
  for await (const item of analisarPlanilhas(arquivos.map(({ arquivo }) => arquivo))) {
    if (item.tipo === "conjunto") continue;
    itens.push(item);
    const caminho = arquivos[item.arquivo - 1]?.caminho ?? "";
    saida(`${escreverPlanilha(escreverCaminho(caminho), item).join("\n")}\n`);
  }
  return decidirCodigo(itens, fechados.length);
};

/**
 * Roda o comando.
 *
 * @param {readonly string[]} argumentos O que veio depois do nome do comando.
 * @param {Ambiente} ambiente De onde ele roda.
 * @returns {Promise<number>} O código de saída. Nenhuma exceção escapa.
 */
export const executar = async (argumentos, ambiente) => {
  try {
    return await atender(argumentos, ambiente);
  } catch {
    ambiente.erro(`${ERRO_INESPERADO}\n`);
    return 2;
  }
};
