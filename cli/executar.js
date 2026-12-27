/**
 * @file A sequência inteira do comando, dos argumentos ao código de saída.
 *
 * Não toca no processo: recebe as duas saídas, a pasta atual, a versão do Node, as variáveis de
 * ambiente e o sinal de parada. Assim, os testes a chamam como o sistema a chamaria.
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
import { escolherVersoes } from "./historico.js";
import { desfazerMarcas } from "./marcas-de-ci.js";
import { lerOpcoes } from "./opcoes.js";
import { criarRelatorioDoHistorico, PROCURANDO } from "./relatorio-do-historico.js";
import { escreverFim, escreverNada, escreverNaoAberto, escreverPlanilha } from "./relatorio.js";
import { conferirRepositorio } from "./repositorio.js";

/** @import { ItemConjunto } from "../public/js/motor/analise/analisar-planilhas.js" */
/** @import { ItemDeArquivo } from "../public/js/motor/analise/analisar-planilhas.js" */
/** @import { Tipo } from "../public/js/motor/analise/formas.js" */
/** @import { Escolha } from "./escolher.js" */
/** @import { EscolhaDoHistorico } from "./historico.js" */
/** @import { Opcoes } from "./opcoes.js" */

// A mais antiga em que os testes do comando rodam. É a mesma do `engines`.
const NODE_MINIMO = 24;

// Fixa: a mensagem do erro poderia trazer um pedaço da planilha.
const ERRO_INESPERADO = "O comando teve um erro e parou. O resultado está incompleto.";

/**
 * De onde o comando roda e para onde ele escreve.
 *
 * @typedef {object} Ambiente
 * @property {(texto: string) => void} saida Escreve na saída padrão.
 * @property {(texto: string) => void} erro Escreve na saída de erro.
 * @property {string} pasta A pasta atual.
 * @property {string} node A versão do Node, como "26.1.0".
 * @property {boolean} terminal Se a saída de erro é um terminal: só nele o andamento aparece.
 * @property {NodeJS.ProcessEnv} variaveis As variáveis de ambiente. Só o Git as recebe.
 * @property {AbortSignal} sinal Encerra os processos que o comando abriu.
 */

/**
 * O que muda na saída conforme a origem das planilhas e o formato pedido.
 *
 * @typedef {object} Relatorio
 * @property {(posicao: number, total: number) => string} andamento A linha que diz qual planilha
 *   está sendo analisada e de quantas.
 * @property {() => string[]} nada As linhas de quando não há nada para analisar.
 * @property {(item: ItemDeArquivo) => string[]} item As de cada planilha, quando ela fica pronta.
 * @property {(itens: readonly ItemDeArquivo[], conjunto: ItemConjunto) => string[]} fim As do fim.
 */

/**
 * Prepara a escrita do resultado em JSON.
 *
 * @param {Escolha | EscolhaDoHistorico} escolha O que vai à análise e o que ficou de fora.
 * @param {ReadonlySet<Tipo> | null} tipos Os que mudam o código de saída; `null` são todos.
 * @param {Relatorio["andamento"]} andamento A mesma linha da saída em texto.
 * @returns {Relatorio} O que escrever em cada momento da análise.
 */
const criarRelatorioEmJson = (escolha, tipos, andamento) => ({
  andamento,
  nada: () => [escreverDocumento([], null, escolha, tipos)],
  // Sai de uma vez, no fim: interrompido, não deixa metade de um documento.
  item: () => [],
  fim: (itens, conjunto) => [escreverDocumento(itens, conjunto, escolha, tipos)],
});

/**
 * Prepara a linha que diz o que o comando está fazendo. Ela se reescreve no mesmo lugar.
 *
 * @param {Ambiente} ambiente Onde ela aparece.
 * @returns {{ mostrar: (linha: string) => void, apagar: () => void }} Fora de um terminal, as duas
 *   não fazem nada. Uma linha mais curta que a anterior não a cobre: apague-a antes.
 */
const criarAndamento = ({ erro, terminal }) => {
  let largura = 0;
  return {
    mostrar: (linha) => {
      if (!terminal) return;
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
 * @param {number} faltaram Quantas coisas ficaram sem leitura antes de chegar a ele.
 * @returns {ItemConjunto} O mesmo total. Com alguma, cada conta é um "pelo menos", como já é com um
 *   arquivo recusado.
 */
const contarOQueFaltou = (conjunto, faltaram) => {
  if (faltaram === 0) return conjunto;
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
 * Avisa dos padrões que não serviram para nada.
 *
 * @param {readonly string[]} semUso Os padrões.
 * @param {Ambiente} ambiente Onde o aviso aparece.
 * @returns {void}
 */
const avisarSemUso = (semUso, { erro }) => {
  for (const padrao of semUso) {
    const escrito = escreverCaminho(padrao);
    erro(`Nenhum arquivo casou com --ignorar ${escrito}. Confira se ele está escrito certo.\n`);
  }
};

/**
 * Passa as planilhas pelo motor e escreve o resultado.
 *
 * @param {Blob[]} arquivos As planilhas, na ordem.
 * @param {number} faltaram Quantas coisas ficaram sem leitura antes de chegar ao motor.
 * @param {ReadonlySet<Tipo> | null} tipos Os que mudam o código de saída; `null` são todos.
 * @param {Relatorio} relatorio Como escrever.
 * @param {Ambiente} ambiente Para onde.
 * @returns {Promise<number>} O código de saída.
 */
const analisar = async (arquivos, faltaram, tipos, relatorio, ambiente) => {
  /**
   * Escreve na saída padrão.
   *
   * @param {readonly string[]} linhas As linhas, ou nenhuma.
   * @returns {void}
   */
  const escrever = (linhas) => {
    if (linhas.length > 0) ambiente.saida(`${linhas.join("\n")}\n`);
  };

  /** @type {ItemDeArquivo[]} */
  const itens = [];
  // Sem nada para analisar, uma contagem de zero planilhas pareceria um resultado.
  if (arquivos.length === 0) {
    escrever(relatorio.nada());
    return decidirCodigo(itens, faltaram, tipos);
  }

  const andamento = criarAndamento(ambiente);
  /** Mostra a planilha da vez. A posição só cresce: a linha nova cobre sempre a anterior. */
  const mostrarAVez = () =>
    andamento.mostrar(relatorio.andamento(itens.length + 1, arquivos.length));
  try {
    mostrarAVez();
    for await (const item of analisarPlanilhas(arquivos)) {
      /** @type {string[]} */
      let linhas;
      if (item.tipo === "conjunto") {
        linhas = relatorio.fim(itens, contarOQueFaltou(item, faltaram));
      } else {
        itens.push(item);
        linhas = relatorio.item(item);
      }
      if (linhas.length > 0) andamento.apagar();
      escrever(linhas);
      if (itens.length < arquivos.length) mostrarAVez();
    }
  } finally {
    // Também numa falha: a mensagem dela sairia no fim desta linha.
    andamento.apagar();
  }
  return decidirCodigo(itens, faltaram, tipos);
};

/**
 * Analisa arquivos e pastas.
 *
 * @param {Opcoes} opcoes O que a pessoa pediu.
 * @param {Ambiente} ambiente De onde o comando roda.
 * @returns {Promise<number>} O código de saída.
 */
const analisarCaminhos = async ({ caminhos, json, ignorar, tipos }, ambiente) => {
  const escolha = await escolherArquivos(caminhos, { ignorar, pasta: ambiente.pasta });
  const { arquivos, fechados } = escolha;
  const total = arquivos.length + fechados.length;
  for (const { caminho, posicao, motivo } of fechados) {
    ambiente.erro(`${escreverNaoAberto(motivo, escreverCaminho(caminho, posicao, total))}\n`);
  }
  avisarSemUso(escolha.semUso, ambiente);

  /** @type {Relatorio} */
  const emTexto = {
    andamento: (vez, quantas) => `Analisando ${escreverNumero(vez)} de ${escreverNumero(quantas)}…`,
    nada: () => escreverNada(caminhos, escolha),
    item: (item) => {
      const { caminho = "", posicao = 1 } = arquivos[item.arquivo - 1] ?? {};
      return escreverPlanilha(escreverCaminho(caminho, posicao, total), item);
    },
    fim: (itens, conjunto) => escreverFim(itens, conjunto, escolha, tipos),
  };
  return analisar(
    arquivos.map(({ arquivo }) => arquivo),
    fechados.length,
    tipos,
    json ? criarRelatorioEmJson(escolha, tipos, emTexto.andamento) : emTexto,
    ambiente,
  );
};

/**
 * Analisa as planilhas do histórico de um repositório.
 *
 * @param {Opcoes} opcoes O que a pessoa pediu.
 * @param {Ambiente} ambiente De onde o comando roda.
 * @returns {Promise<number>} O código de saída.
 */
const analisarHistorico = async ({ caminhos, json, ignorar, tipos }, ambiente) => {
  const repositorio = await conferirRepositorio(caminhos[0] ?? "", ambiente);
  if ("erro" in repositorio) {
    ambiente.erro(`${repositorio.erro}\n`);
    return 2;
  }
  const { git, raso, parcial } = repositorio;
  const andamento = criarAndamento(ambiente);
  try {
    andamento.mostrar(PROCURANDO);
    const escolha = await escolherVersoes(git, { ignorar, raso, parcial });
    andamento.apagar();
    avisarSemUso(escolha.semUso, ambiente);
    const emTexto = criarRelatorioDoHistorico(escolha, tipos);
    return await analisar(
      escolha.arquivos.map(({ arquivo }) => arquivo),
      // Um histórico incompleto vale como um caminho que não abriu: o código é o mesmo.
      escolha.fechados.length + escolha.faltas.length,
      tipos,
      json ? criarRelatorioEmJson(escolha, tipos, emTexto.andamento) : emTexto,
      ambiente,
    );
  } finally {
    // Também numa falha: a mensagem dela sairia no fim da linha, e, com um processo aberto, o
    // comando não terminaria.
    andamento.apagar();
    await git.encerrar();
  }
};

/**
 * Faz o que os argumentos pedem.
 *
 * @param {readonly string[]} argumentos O que veio depois do nome do comando.
 * @param {Ambiente} ambiente De onde ele roda.
 * @returns {Promise<number>} O código de saída.
 */
const atender = async (argumentos, ambiente) => {
  const { saida, erro, node } = ambiente;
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
  return opcoes.historico
    ? analisarHistorico(opcoes, ambiente)
    : analisarCaminhos(opcoes, ambiente);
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
    return await atender(argumentos, {
      ...ambiente,
      // Só aqui, para nenhum texto novo sair sem passar por isto.
      saida: (texto) => ambiente.saida(desfazerMarcas(texto)),
      erro: (texto) => ambiente.erro(desfazerMarcas(texto)),
    });
  } catch {
    ambiente.erro(`${ERRO_INESPERADO}\n`);
    return 2;
  }
};
