/**
 * @file A entrada da análise, e a única função dela para quem usa o motor.
 *
 * `analisarPlanilhas` lê cada arquivo pelo leitor e diz o que cada coluna guarda. O resultado traz
 * tipos, contagens, posições e o nome da coluna ou da aba, quando ele não é, ele mesmo, um dado;
 * nenhum valor de célula.
 */

// @ts-check

import { lerPlanilha } from "../planilha/ler-planilha.js";
import { contarCelula, criarContadores, julgar } from "./coluna.js";
import { PROCURADOS } from "./formas.js";
import { nomeDaAba, nomeDaColuna } from "./nomes.js";

/** @import { Aviso, MotivoDeRecusa } from "../planilha/avisos.js" */
/** @import { Cabecalho } from "../planilha/cabecalho.js" */
/** @import { Limites } from "../planilha/limites.js" */
/** @import { EventoFimDaTabela, EventoTabela, Linha } from "../planilha/tabela.js" */
/** @import { Achado, Contadores } from "./coluna.js" */
/** @import { Tipo } from "./formas.js" */

/**
 * @typedef {object} ColunaAnalisada
 * @property {number} posicao A partir de 1.
 * @property {string | null} nome `null` se não há nome ou se ele foi omitido.
 * @property {"contem-dado" | "cabecalho-incerto" | null} nomeOmitido Por que o nome não veio.
 * @property {boolean} oculta Como no leitor.
 * @property {number} preenchidas As células com algum valor; só espaços não é valor.
 * @property {Achado[]} achados Vazia se a coluna não é de nenhum dos tipos procurados.
 */

/**
 * @typedef {object} TabelaAnalisada
 * @property {number} aba A posição da aba no arquivo, a partir de 1.
 * @property {string | null} nome `null` no CSV ou se ele foi omitido.
 * @property {"contem-dado" | null} nomeOmitido Por que o nome não veio.
 * @property {boolean} oculta Se a aba está oculta.
 * @property {Cabecalho} cabecalho Como no leitor.
 * @property {boolean} completa `false` se faltou algo na leitura: as contagens são parciais.
 * @property {number} totalDeLinhas As linhas de dados.
 * @property {ColunaAnalisada[]} colunas Todas, também as sem achado e as além do cabeçalho.
 * @property {Aviso[]} avisos Os do leitor.
 */

/**
 * @typedef {object} ItemPlanilha
 * @property {"planilha"} tipo O nome do item.
 * @property {number} arquivo A posição na lista, a partir de 1.
 * @property {Tipo[]} procurados Os tipos procurados, também quando nada foi achado.
 * @property {TabelaAnalisada[]} tabelas As tabelas, na ordem do arquivo.
 * @property {Aviso[]} avisos Os do leitor que não pertencem a uma tabela.
 */

/**
 * @typedef {object} ItemRecusa
 * @property {"recusa"} tipo O nome do item.
 * @property {number} arquivo A posição na lista, a partir de 1.
 * @property {MotivoDeRecusa} motivo Por que o arquivo não foi analisado.
 */

/** @typedef {ItemPlanilha | ItemRecusa} Item */

/**
 * @typedef {object} TabelaAberta
 * @property {(linhas: Linha[]) => void} contar Conta as células das próximas linhas.
 * @property {(fim: EventoFimDaTabela) => TabelaAnalisada} fechar Dá o veredito de cada coluna.
 */

/**
 * Abre a análise de uma tabela.
 *
 * @param {EventoTabela} inicio O evento que a abriu no leitor.
 * @returns {TabelaAberta} A análise, ainda sem linhas.
 */
const abrirTabela = ({ aba, nome, oculta, cabecalho, colunas: doCabecalho }) => {
  // Um lugar por posição, criado na primeira célula: uma linha pode passar do cabeçalho.
  /** @type {(Contadores | undefined)[]} */
  const contadores = [];

  /** @type {TabelaAberta["contar"]} */
  const contar = (linhas) => {
    for (const { posicoes, valores } of linhas) {
      for (const [indice, valor] of valores.entries()) {
        const coluna = /** @type {number} */ (posicoes[indice]) - 1;
        contarCelula((contadores[coluna] ??= criarContadores()), valor);
      }
    }
  };

  /** @type {TabelaAberta["fechar"]} */
  const fechar = ({ completa, totalDeLinhas, totalDeColunas, ocultasAlemDoCabecalho, avisos }) => {
    const ocultasAlem = new Set(ocultasAlemDoCabecalho);
    return {
      aba,
      ...nomeDaAba(nome),
      oculta,
      cabecalho,
      completa,
      totalDeLinhas,
      colunas: Array.from({ length: totalDeColunas }, (_, indice) => {
        const posicao = indice + 1;
        const coluna = doCabecalho[indice];
        const daColuna = contadores[indice] ?? criarContadores();
        return {
          posicao,
          ...nomeDaColuna(coluna?.nome ?? null, cabecalho),
          oculta: coluna?.oculta ?? ocultasAlem.has(posicao),
          preenchidas: daColuna.preenchidas,
          achados: julgar(daColuna),
        };
      }),
      avisos,
    };
  };

  return { contar, fechar };
};

/**
 * Analisa um arquivo.
 *
 * @param {Blob} blob O arquivo.
 * @param {number} arquivo A posição dele na lista, a partir de 1.
 * @param {Partial<Limites>} reducoes Limites menores.
 * @returns {Promise<Item>} O resultado, ou a recusa do leitor.
 */
const analisarArquivo = async (blob, arquivo, reducoes) => {
  /** @type {TabelaAnalisada[]} */
  const tabelas = [];
  /** @type {Aviso[]} */
  let avisos = [];
  /** @type {TabelaAberta | null} */
  let aberta = null;
  for await (const evento of lerPlanilha(blob, reducoes)) {
    switch (evento.tipo) {
      case "tabela":
        aberta = abrirTabela(evento);
        break;
      case "linhas":
        aberta?.contar(evento.linhas);
        break;
      case "fim-da-tabela":
        if (aberta) tabelas.push(aberta.fechar(evento));
        break;
      case "fim":
        avisos = evento.avisos;
        break;
      case "recusa":
        return { tipo: "recusa", arquivo, motivo: evento.motivo };
    }
  }
  return { tipo: "planilha", arquivo, procurados: [...PROCURADOS], tabelas, avisos };
};

/**
 * Diz quais colunas de cada planilha são de um dos tipos procurados.
 *
 * O próximo arquivo só é lido quando o próximo item é pedido.
 *
 * @param {Blob[]} arquivos Os arquivos; um `File` é um `Blob`.
 * @param {Partial<Limites>} [reducoes={}] Limites menores, só para os testes.
 * @returns {AsyncGenerator<Item, void, undefined>} Um item por arquivo, na ordem da lista. Nenhuma
 *   exceção escapa por causa do conteúdo de um arquivo.
 */
export async function* analisarPlanilhas(arquivos, reducoes = {}) {
  for (const [indice, blob] of arquivos.entries()) {
    const arquivo = indice + 1;
    /** @type {Item} */
    let item;
    try {
      item = await analisarArquivo(blob, arquivo, reducoes);
    } catch {
      // A mensagem original fica de fora: ela poderia citar o conteúdo da planilha.
      item = { tipo: "recusa", arquivo, motivo: "falha-interna" };
    }
    yield item;
  }
}
