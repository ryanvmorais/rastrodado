/**
 * @file De linhas para eventos: a abertura da tabela, os lotes e o fim com os avisos.
 *
 * É a parte comum aos formatos: recebe linhas já divididas em células e não sabe de onde vieram.
 * Guarda as primeiras até poder dizer se há cabeçalho; dali em diante, só o lote em montagem fica
 * na memória.
 */

// @ts-check

import { avisoDaFalha, criarAvisos } from "./avisos.js";
import { acharCabecalho, comoTexto } from "./cabecalho.js";

/** @import { Aviso, CodigoContado, Conteudo } from "./avisos.js" */
/** @import { Cabecalho } from "./cabecalho.js" */
/** @import { OuvinteDoCsv } from "./csv/linhas.js" */
/** @import { Limites } from "./limites.js" */

/**
 * O tipo do valor é o próprio tipo do JavaScript. No CSV, todo valor é texto.
 *
 * @typedef {string | number | boolean | { erro: string }} Valor
 */

/**
 * @typedef {object} Linha
 * @property {number} numero A linha no arquivo, a partir de 1.
 * @property {number[]} posicoes As colunas preenchidas, a partir de 1, em ordem crescente.
 * @property {Valor[]} valores O valor de cada posição, na mesma ordem.
 */

/**
 * @typedef {object} LinhaLida
 * @property {Linha} linha A linha como sai nos eventos.
 * @property {number | null} largura Quantas células ela tem, contando as vazias; `null` se o
 *   formato não diz. No XLSX, a célula vazia costuma nem ser gravada.
 */

/**
 * @typedef {object} Coluna
 * @property {number} posicao A partir de 1.
 * @property {string | null} nome O texto do cabeçalho; `null` se não há cabeçalho ou ele é vazio.
 * @property {boolean} oculta Sempre `false` no CSV.
 */

/**
 * @typedef {object} EventoTabela
 * @property {"tabela"} tipo O nome do evento.
 * @property {number} aba A posição da aba no arquivo, a partir de 1.
 * @property {string | null} nome O nome da aba; `null` no CSV.
 * @property {boolean} oculta `true` se a aba está oculta no arquivo.
 * @property {Cabecalho} cabecalho Se a tabela tem cabeçalho. Com `"incerto"`, as colunas trazem o
 *   nome, e quem o mostra decide se confia nele.
 * @property {number | null} linhaDoCabecalho O número dela no arquivo; `null` se está ausente.
 * @property {Coluna[]} colunas As colunas, na ordem. No XLSX, vão até a última com dados na amostra
 *   que decide o cabeçalho, mesmo que ele não dê nome a ela.
 * @property {Linha[]} anteriores As linhas acima da tabela, como um título; não saem nos lotes.
 */

/**
 * @typedef {object} EventoLinhas
 * @property {"linhas"} tipo O nome do evento.
 * @property {Linha[]} linhas As linhas do lote, na ordem do arquivo.
 */

/**
 * @typedef {object} EventoFimDaTabela
 * @property {"fim-da-tabela"} tipo O nome do evento.
 * @property {boolean} completa `false` se falta alguma coisa: os avisos dizem o quê.
 * @property {number} totalDeLinhas Quantas linhas saíram nos lotes.
 * @property {number} totalDeColunas Inclui as que passam do cabeçalho.
 * @property {number[]} ocultasAlemDoCabecalho As posições das colunas ocultas que têm dados e não
 *   estão nas `colunas` da tabela, que só vão até onde a amostra vai. Sempre vazia no CSV.
 * @property {number | null} ultimaLinha O número da última linha lida; `null` se não houve nenhuma.
 * @property {Aviso[]} avisos Os avisos desta tabela.
 */

/** @typedef {EventoTabela | EventoLinhas | EventoFimDaTabela} EventoDaTabela */

/**
 * @typedef {object} Tabela
 * @property {(lidas: LinhaLida[]) => Generator<EventoDaTabela, void, undefined>} receber Recebe as
 *   próximas linhas e entrega os lotes que se completaram.
 * @property {() => Generator<EventoDaTabela, void, undefined>} fechar Entrega o que falta e o fim.
 * @property {(erros: unknown[]) => Generator<EventoDaTabela, void, undefined>} interromper Fecha a
 *   tabela como incompleta, com o que já foi lido e o aviso de cada coisa que houve.
 * @property {(codigo: CodigoContado, quantidade: number) => void} contar Soma a um aviso da tabela
 *   o que só quem lê os bytes vê.
 * @property {(primeira: number, ultima: number) => void} ocultar Marca uma faixa de colunas como
 *   oculta, antes de as linhas chegarem.
 * @property {(conteudo: Conteudo) => void} apontarConteudo Anota o que a aba tem fora das células.
 * @property {OuvinteDoCsv} doCsv Recebe o que só quem divide o texto em células vê.
 * @property {() => boolean} temLinhas `true` se já chegou alguma linha preenchida.
 * @property {() => boolean} temAvisos `true` se há algum aviso a dar sobre ela.
 */

/**
 * De onde a tabela vem.
 *
 * @typedef {object} Origem
 * @property {number} posicao A posição da aba no arquivo, a partir de 1.
 * @property {string | null} nome O nome da aba; `null` no CSV.
 * @property {boolean} oculta `true` se a aba está oculta no arquivo.
 */

/**
 * Conta os caracteres de um valor.
 *
 * @param {Valor} valor O valor.
 * @returns {number} Os do texto ou do erro, que num arquivo estragado pode ter qualquer tamanho. O
 *   número e o lógico não contam: ocupam sempre o mesmo na memória.
 */
export const contarCaracteres = (valor) => {
  if (typeof valor === "string") return valor.length;
  return typeof valor === "object" ? valor.erro.length : 0;
};

/**
 * Soma os caracteres de uma linha.
 *
 * @param {Linha} linha A linha.
 * @returns {number} O total.
 */
const somarCaracteres = ({ valores }) =>
  valores.reduce((/** @type {number} */ total, valor) => total + contarCaracteres(valor), 0);

/**
 * Cria a tabela de um CSV ou de uma aba.
 *
 * @param {Origem} origem De onde ela vem.
 * @param {Limites} limites Os limites da leitura.
 * @returns {Tabela} A tabela, ainda sem linhas.
 */
export const criarTabela = ({ posicao: aba, nome, oculta }, limites) => {
  const avisos = criarAvisos(aba, limites);
  let larguraEsperada = 0;

  /**
   * Um lugar por coluna, com 1 nas ocultas; `null` se não há nenhuma. As faixas do arquivo podem
   * vir fora de ordem e se repetir, e uma lista delas cresceria sem fim.
   *
   * @type {Uint8Array | null}
   */
  let ocultas = null;
  /** @type {Set<number>} */
  const ocultasAlem = new Set();

  /**
   * As primeiras linhas, até o cabeçalho ser decidido; `null` depois que o evento `tabela` sai.
   *
   * @type {LinhaLida[] | null}
   */
  let amostra = [];
  let caracteresNaAmostra = 0;

  /** @type {Linha[]} */
  let lote = [];
  let caracteresNoLote = 0;

  let totalDeLinhas = 0;
  let totalDeColunas = 0;
  /** @type {number | null} */
  let ultimaLinha = null;

  /** @returns {EventoLinhas} O lote cheio; o seguinte começa vazio. */
  const fecharLote = () => {
    const linhas = lote;
    lote = [];
    caracteresNoLote = 0;
    return { tipo: "linhas", linhas };
  };

  /**
   * Anota as colunas ocultas de uma linha que passam do cabeçalho.
   *
   * @param {Linha} linha A linha, com pelo menos uma célula preenchida.
   * @returns {void}
   */
  const anotarOcultas = ({ posicoes }) => {
    if (ocultas === null || (posicoes.at(-1) ?? 0) <= larguraEsperada) return;
    for (const posicao of posicoes) {
      if (posicao > larguraEsperada && ocultas[posicao - 1] === 1) ocultasAlem.add(posicao);
    }
  };

  /**
   * Põe uma linha de dados no lote.
   *
   * @param {LinhaLida} lida A linha, com pelo menos uma célula preenchida.
   * @returns {EventoLinhas | null} O lote, se a linha o encheu.
   */
  const guardar = ({ linha, largura }) => {
    if (largura !== null && largura !== larguraEsperada) avisos.contar("linhas-tortas");
    totalDeLinhas += 1;
    totalDeColunas = Math.max(totalDeColunas, linha.posicoes.at(-1) ?? 0);
    anotarOcultas(linha);

    lote.push(linha);
    caracteresNoLote += somarCaracteres(linha);
    const cheio =
      lote.length >= limites.linhasPorLote || caracteresNoLote >= limites.caracteresPorLote;
    return cheio ? fecharLote() : null;
  };

  /**
   * Abre a tabela com o que há na amostra e põe nos lotes as linhas de dados dela.
   *
   * @param {LinhaLida[]} lidas A amostra.
   * @returns {Generator<EventoTabela | EventoLinhas, void, undefined>} O evento da tabela e os
   *   lotes que se completaram.
   */
  const abrir = function* (lidas) {
    amostra = null;
    const linhas = lidas.map(({ linha }) => linha);
    const { cabecalho, indice } = acharCabecalho(linhas);
    const primeira = lidas[indice];
    // Um XLSX não grava a célula vazia no fim do cabeçalho: a coluna sem nome só aparece nos dados.
    const ultimas = lidas.slice(indice).map(({ linha }) => linha.posicoes.at(-1) ?? 0);
    larguraEsperada = primeira?.largura ?? Math.max(0, ...ultimas);
    totalDeColunas = larguraEsperada;
    const anteriores = linhas.slice(0, indice);
    anteriores.forEach(anotarOcultas);

    const doCabecalho = cabecalho === "ausente" ? undefined : primeira?.linha;
    /** @type {Map<number | undefined, string>} */
    const nomes = new Map(
      doCabecalho?.valores.map((valor, i) => [doCabecalho.posicoes[i], comoTexto(valor)]),
    );
    yield {
      tipo: "tabela",
      aba,
      nome,
      oculta,
      cabecalho,
      linhaDoCabecalho: doCabecalho?.numero ?? null,
      colunas: Array.from({ length: larguraEsperada }, (_, i) => ({
        posicao: i + 1,
        nome: nomes.get(i + 1) ?? null,
        oculta: ocultas?.[i] === 1,
      })),
      anteriores,
    };

    for (const lida of lidas.slice(doCabecalho ? indice + 1 : indice)) {
      const cheio = guardar(lida);
      if (cheio) yield cheio;
    }
  };

  /** @type {Tabela["receber"]} */
  const receber = function* (lidas) {
    for (const lida of lidas) {
      const { linha } = lida;
      // Sem célula preenchida, a linha está em branco: não é dado nem conta como torta.
      if (linha.posicoes.length === 0) continue;
      ultimaLinha = linha.numero;

      if (amostra === null) {
        const cheio = guardar(lida);
        if (cheio) yield cheio;
        continue;
      }
      amostra.push(lida);
      caracteresNaAmostra += somarCaracteres(linha);
      const basta =
        amostra.length >= limites.linhasDoCabecalho ||
        caracteresNaAmostra >= limites.caracteresDoCabecalho;
      if (basta) yield* abrir(amostra);
    }
  };

  /** @type {Tabela["fechar"]} */
  const fechar = function* () {
    if (amostra !== null) yield* abrir(amostra);
    if (lote.length > 0) yield fecharLote();
    yield {
      tipo: "fim-da-tabela",
      completa: avisos.completa(),
      totalDeLinhas,
      totalDeColunas,
      ocultasAlemDoCabecalho: Array.from(ocultasAlem).sort((a, b) => a - b),
      ultimaLinha,
      avisos: avisos.listar(),
    };
  };

  /** @type {Tabela["interromper"]} */
  const interromper = function* (erros) {
    for (const erro of erros) avisos.registrar(avisoDaFalha(erro, aba));
    yield* fechar();
  };

  return {
    receber,
    fechar,
    interromper,
    contar: avisos.contar,
    apontarConteudo: avisos.apontarConteudo,
    ocultar: (primeira, ultima) => {
      ocultas ??= new Uint8Array(limites.colunas);
      ocultas.fill(1, primeira - 1, ultima);
    },
    doCsv: {
      aoAcharSemPar: avisos.apontarAspa,
      aoIgnorar: (linha) => {
        avisos.registrar({ codigo: "aspas-ignoradas", aba, linha });
      },
      aoCortar: () => {
        avisos.contar("celula-cortada");
      },
    },
    temLinhas: () => ultimaLinha !== null,
    temAvisos: () => avisos.listar().length > 0,
  };
};
