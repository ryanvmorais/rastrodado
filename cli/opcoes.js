/**
 * @file Lê os argumentos do comando.
 *
 * O `parseArgs` do Node só os separa. As mensagens são daqui, porque as dele são em inglês e
 * repetem o argumento como veio.
 */

// @ts-check

import { parseArgs } from "node:util";

import { PROCURADOS } from "../public/js/motor/analise/formas.js";
import { enumerar } from "../public/js/textos/frases.js";
import { escreverCaminho } from "./caminhos.js";

/** @import { Tipo } from "../public/js/motor/analise/formas.js" */

/**
 * O que o comando deve fazer.
 *
 * @typedef {object} Opcoes
 * @property {"analisar" | "ajuda" | "versao"} acao O que fazer.
 * @property {string[]} caminhos Os arquivos e as pastas, como foram escritos.
 * @property {boolean} historico Se a análise é a do histórico de um repositório.
 * @property {boolean} json Se o resultado sai em JSON, e não em texto.
 * @property {string[]} ignorar Os padrões do que não é lido.
 * @property {ReadonlySet<Tipo> | null} tipos Os que mudam o código de saída; `null` são todos.
 */

/** @typedef {{ erro: string }} ErroDeUso A mensagem para a pessoa, sem a quebra do fim. */

/** @type {Readonly<Record<string, "ajuda" | "versao">>} */
const ACOES = { ajuda: "ajuda", help: "ajuda", versao: "versao", version: "versao" };

// As que pedem um valor. Podem se repetir, e os valores se somam.
const COM_VALOR = new Set(["ignorar", "tipos"]);

const VER_AS_OPCOES = "Veja as opções com: rastrodado --ajuda";
const EXEMPLO_DO_HISTORICO = "rastrodado --historico .";

/**
 * Escreve o erro da opção que veio sem o valor.
 *
 * @param {string} opcao A opção, com os hífens.
 * @returns {ErroDeUso} O erro.
 */
const faltaOValor = (opcao) => ({
  erro: `A opção ${opcao} precisa de um valor. Veja como usá-la com: rastrodado --ajuda`,
});

/**
 * Lê os valores de `--tipos`.
 *
 * @param {readonly string[]} listas Cada valor: um tipo, ou vários separados por vírgula.
 * @returns {ReadonlySet<Tipo> | null | ErroDeUso} Os tipos, `null` se a opção não foi usada, ou o
 *   erro do primeiro que não existe.
 */
const lerTipos = (listas) => {
  if (listas.length === 0) return null;
  /** @type {Set<Tipo>} */
  const tipos = new Set();
  for (const nome of listas.flatMap((lista) => lista.split(",")).map((nome) => nome.trim())) {
    // Em `cpf,$OUTRO` com a variável vazia, seguir só com o CPF deixaria passar o outro.
    if (nome === "") return faltaOValor("--tipos");
    const tipo = PROCURADOS.find((procurado) => procurado === nome);
    if (tipo === undefined) {
      const aceitos = enumerar([...PROCURADOS]);
      return { erro: `Não conheço o tipo ${escreverCaminho(nome)}. Os tipos são: ${aceitos}.` };
    }
    tipos.add(tipo);
  }
  return tipos;
};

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
      ...[...Object.keys(ACOES), "historico", "json"].map((nome) => [nome, { type: "boolean" }]),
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
  /** @type {string[]} */
  const listasDeTipos = [];
  let historico = false;
  let json = false;
  /** @type {Set<Opcoes["acao"]>} */
  const pedidas = new Set();
  for (const token of tokens) {
    if (token.kind === "positional") caminhos.push(token.value);
    if (token.kind !== "option") continue;
    if (COM_VALOR.has(token.name)) {
      // O Node aceita a opção seguinte como valor: `--ignorar --ajuda` esqueceu o padrão.
      const ehOutraOpcao = !token.inlineValue && token.value?.startsWith("-");
      if (!token.value || ehOutraOpcao) return faltaOValor(token.rawName);
      (token.name === "tipos" ? listasDeTipos : ignorar).push(token.value);
      continue;
    }
    if (token.name === "historico") {
      // Quem escreve a pasta depois do sinal de igual a teria ignorada sem saber.
      if (token.value !== undefined) {
        return {
          erro: `A opção --historico não recebe um valor. Escreva a pasta à parte: ${EXEMPLO_DO_HISTORICO}`,
        };
      }
      historico = true;
      continue;
    }
    if (token.name === "json") {
      json = true;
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

  const tipos = lerTipos(listasDeTipos);
  if (tipos !== null && "erro" in tipos) return tipos;

  const opcoes = { caminhos, historico, json, ignorar, tipos };
  for (const acao of /** @type {const} */ (["ajuda", "versao"])) {
    if (pedidas.has(acao)) return { acao, ...opcoes };
  }
  if (historico && json) {
    return { erro: "As opções --historico e --json não podem ser usadas juntas." };
  }
  // O caminho vazio vem de uma variável sem valor, e seria lido como a pasta atual.
  if (historico && (caminhos.length !== 1 || caminhos.includes(""))) {
    return {
      erro: `Com --historico, indique a pasta de um repositório, e só uma. Exemplo: ${EXEMPLO_DO_HISTORICO}`,
    };
  }
  if (caminhos.length === 0 || caminhos.includes("")) {
    return {
      erro: `Indique um arquivo ou uma pasta. Exemplo: rastrodado planilhas/\n${VER_AS_OPCOES}`,
    };
  }
  return { acao: "analisar", ...opcoes };
};
