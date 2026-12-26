/**
 * @file A sequência inteira do comando, dos argumentos ao código de saída.
 *
 * Não toca no processo: recebe as duas saídas, a pasta atual e a versão do Node. Assim, os testes a
 * chamam como o sistema a chamaria.
 */

// @ts-check

import pacote from "../package.json" with { type: "json" };
import { analisarPlanilhas } from "../public/js/motor/analise/analisar-planilhas.js";
import { escreverNumero } from "../public/js/textos/frases.js";
import { AJUDA } from "./ajuda.js";
import { escreverCaminho } from "./caminhos.js";
import { decidirCodigo } from "./codigo.js";
import { escreverDocumento } from "./documento.js";
import { escolherArquivos } from "./escolher.js";
import { lerOpcoes } from "./opcoes.js";
import { escreverFim, escreverNada, escreverPlanilha } from "./relatorio.js";

/** @import { ItemConjunto } from "../public/js/motor/analise/analisar-planilhas.js" */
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
};

/**
 * De onde o comando roda e para onde ele escreve.
 *
 * @typedef {object} Ambiente
 * @property {(texto: string) => void} saida Escreve na saída padrão.
 * @property {(texto: string) => void} erro Escreve na saída de erro.
 * @property {string} pasta A pasta atual.
 * @property {string} node A versão do Node, como "26.1.0".
 * @property {boolean} terminal Se a saída de erro é um terminal: só nele o andamento aparece.
 */

/**
 * Prepara a linha que diz qual arquivo está sendo analisado. Ela se reescreve no mesmo lugar.
 *
 * @param {Ambiente} ambiente Onde ela aparece.
 * @param {number} total Quantos arquivos há.
 * @returns {{ mostrar: (posicao: number) => void, apagar: () => void }} Fora de um terminal, as
 *   duas não fazem nada.
 */
const criarAndamento = ({ erro, terminal }, total) => {
  let largura = 0;
  return {
    mostrar: (posicao) => {
      if (!terminal) return;
      const linha = `Analisando ${escreverNumero(posicao)} de ${escreverNumero(total)}…`;
      // A posição só cresce: a linha nova cobre sempre a anterior.
      erro(`\r${linha}`);
      largura = linha.length;
    },
    apagar: () => {
      if (largura === 0) return;
      // Com espaços, e não com um código de controle, que nem todo terminal entende.
      erro(`\r${" ".repeat(largura)}\r`);
      largura = 0;
    },
  };
};

/**
 * Marca as contas do conjunto como parciais se algo não pôde ser aberto: o motor não sabe disso.
 *
 * @param {ItemConjunto} conjunto O total que ele deu.
 * @param {number} fechados Quantos caminhos não puderam ser abertos.
 * @returns {ItemConjunto} O mesmo total. Com algum fechado, cada conta é um "pelo menos", como já é
 *   com um arquivo recusado.
 */
const contarFechados = (conjunto, fechados) => {
  if (fechados === 0) return conjunto;
  const { cpf, cnpj, email, telefone } = conjunto.distintos;
  const { total } = conjunto.pessoas;
  return {
    ...conjunto,
    distintos: {
      cpf: { ...cpf, parcial: true },
      cnpj: { ...cnpj, parcial: true },
      email: { ...email, parcial: true },
      telefone: { ...telefone, parcial: true },
    },
    pessoas: { ...conjunto.pessoas, total: total && { ...total, parcial: true } },
  };
};

/**
 * Faz o que os argumentos pedem.
 *
 * @param {readonly string[]} argumentos O que veio depois do nome do comando.
 * @param {Ambiente} ambiente De onde ele roda.
 * @returns {Promise<number>} O código de saída.
 */
const atender = async (argumentos, ambiente) => {
  const { saida, erro, pasta, node } = ambiente;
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

  const { caminhos, json, ignorar, tipos } = opcoes;
  const escolha = await escolherArquivos(caminhos, { ignorar, pasta });
  const { arquivos, fechados } = escolha;
  const total = arquivos.length + fechados.length;
  for (const { caminho, posicao, motivo } of fechados) {
    erro(`${NAO_ABERTOS[motivo](escreverCaminho(caminho, posicao, total))}\n`);
  }
  for (const padrao of escolha.semUso) {
    const escrito = escreverCaminho(padrao);
    erro(`Nenhum arquivo casou com --ignorar ${escrito}. Confira se ele está escrito certo.\n`);
  }

  /** @type {ItemDeArquivo[]} */
  const itens = [];
  // Sem nada para analisar, uma contagem de zero planilhas pareceria um resultado.
  if (arquivos.length === 0) {
    const linhas = json
      ? [escreverDocumento(itens, null, escolha, tipos)]
      : escreverNada(caminhos, escolha);
    if (linhas.length > 0) saida(`${linhas.join("\n")}\n`);
    return decidirCodigo(itens, fechados.length, tipos);
  }

  const andamento = criarAndamento(ambiente, arquivos.length);
  try {
    andamento.mostrar(1);
    for await (const item of analisarPlanilhas(arquivos.map(({ arquivo }) => arquivo))) {
      /** @type {string[]} */
      let linhas = [];
      if (item.tipo === "conjunto") {
        const conjunto = contarFechados(item, fechados.length);
        linhas = json
          ? [escreverDocumento(itens, conjunto, escolha, tipos)]
          : escreverFim(itens, conjunto, escolha, tipos);
      } else {
        itens.push(item);
        const { caminho = "", posicao = 1 } = arquivos[item.arquivo - 1] ?? {};
        // O JSON sai de uma vez, no fim: interrompido, não deixa metade de um documento.
        if (!json) linhas = escreverPlanilha(escreverCaminho(caminho, posicao, total), item);
      }
      if (linhas.length > 0) {
        andamento.apagar();
        saida(`${linhas.join("\n")}\n`);
      }
      if (itens.length < arquivos.length) andamento.mostrar(itens.length + 1);
    }
  } finally {
    // Também numa falha: a mensagem dela sairia no fim desta linha.
    andamento.apagar();
  }
  return decidirCodigo(itens, fechados.length, tipos);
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
