/**
 * @file De linhas para eventos: a abertura da tabela, os lotes e o fim com os avisos.
 *
 * É a parte comum aos formatos: recebe linhas já divididas em células e não sabe de onde vieram.
 * Não procura cabeçalho: toda tabela sai com `cabecalho: "ausente"`, e a primeira linha preenchida
 * é dado e dá a largura esperada das outras.
 */

// @ts-check

import { criarAvisos } from "./avisos.js";

/** @import { Aviso, CodigoDeFalha } from "./avisos.js" */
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
 * @property {number} largura Quantas células ela tem, contando as vazias.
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
 * @property {"achado" | "ausente" | "incerto"} cabecalho Se a tabela tem cabeçalho.
 * @property {number | null} linhaDoCabecalho O número dela no arquivo; `null` se não há.
 * @property {Coluna[]} colunas As colunas, na ordem.
 * @property {Linha[]} anteriores As linhas acima do cabeçalho.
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
 * @property {number | null} ultimaLinha O número da última linha lida; `null` se não houve nenhuma.
 * @property {Aviso[]} avisos Os avisos desta tabela.
 */

/** @typedef {EventoTabela | EventoLinhas | EventoFimDaTabela} EventoDaTabela */

/**
 * @typedef {object} Tabela
 * @property {(lidas: LinhaLida[]) => Generator<EventoDaTabela, void, undefined>} receber Recebe as
 *   próximas linhas e entrega os lotes que se completaram.
 * @property {() => Generator<EventoDaTabela, void, undefined>} fechar Entrega o que falta e o fim.
 * @property {(codigo: CodigoDeFalha) => Generator<EventoDaTabela, void, undefined>} interromper
 *   Fecha a tabela como incompleta, com o que já foi lido.
 * @property {() => boolean} aberta `true` se o evento `tabela` já saiu.
 */

/**
 * Soma os caracteres dos textos de uma linha.
 *
 * @param {Linha} linha A linha.
 * @returns {number} O total, sem contar número, lógico e erro, que são sempre curtos.
 */
const contarCaracteres = ({ valores }) =>
  valores.reduce((/** @type {number} */ total, valor) => {
    return typeof valor === "string" ? total + valor.length : total;
  }, 0);

/**
 * Cria a tabela de um CSV ou de uma aba.
 *
 * @param {number} aba A posição da aba no arquivo, a partir de 1.
 * @param {string | null} nome O nome da aba; `null` no CSV.
 * @param {Limites} limites Os limites da leitura.
 * @returns {Tabela} A tabela, ainda sem linhas.
 */
export const criarTabela = (aba, nome, limites) => {
  const avisos = criarAvisos(aba);
  let aberta = false;
  let larguraEsperada = 0;

  /** @type {Linha[]} */
  let lote = [];
  let caracteresNoLote = 0;

  let totalDeLinhas = 0;
  let totalDeColunas = 0;
  /** @type {number | null} */
  let ultimaLinha = null;

  /**
   * Abre a tabela.
   *
   * @param {number} largura A largura da primeira linha preenchida.
   * @returns {EventoTabela} O evento.
   */
  const abrir = (largura) => {
    aberta = true;
    larguraEsperada = largura;
    totalDeColunas = largura;
    return {
      tipo: "tabela",
      aba,
      nome,
      oculta: false,
      cabecalho: "ausente",
      linhaDoCabecalho: null,
      colunas: Array.from({ length: largura }, (_, indice) => ({
        posicao: indice + 1,
        nome: null,
        oculta: false,
      })),
      anteriores: [],
    };
  };

  /** @returns {EventoLinhas} O lote cheio; o seguinte começa vazio. */
  const fecharLote = () => {
    const linhas = lote;
    lote = [];
    caracteresNoLote = 0;
    return { tipo: "linhas", linhas };
  };

  /** @type {Tabela["receber"]} */
  const receber = function* (lidas) {
    for (const { linha, largura } of lidas) {
      const ultimaPosicao = linha.posicoes.at(-1);
      // Sem célula preenchida, a linha está em branco: não é dado nem conta como torta.
      if (ultimaPosicao === undefined) continue;

      if (!aberta) yield abrir(largura);
      if (largura !== larguraEsperada) avisos.contar("linhas-tortas");

      totalDeLinhas += 1;
      totalDeColunas = Math.max(totalDeColunas, ultimaPosicao);
      ultimaLinha = linha.numero;

      lote.push(linha);
      caracteresNoLote += contarCaracteres(linha);
      if (lote.length >= limites.linhasPorLote || caracteresNoLote >= limites.caracteresPorLote) {
        yield fecharLote();
      }
    }
  };

  /** @type {Tabela["fechar"]} */
  const fechar = function* () {
    if (!aberta) yield abrir(0);
    if (lote.length > 0) yield fecharLote();
    yield {
      tipo: "fim-da-tabela",
      completa: avisos.completa(),
      totalDeLinhas,
      totalDeColunas,
      ultimaLinha,
      avisos: avisos.listar(),
    };
  };

  /** @type {Tabela["interromper"]} */
  const interromper = function* (codigo) {
    avisos.registrar({ codigo, aba });
    yield* fechar();
  };

  return { receber, fechar, interromper, aberta: () => aberta };
};
