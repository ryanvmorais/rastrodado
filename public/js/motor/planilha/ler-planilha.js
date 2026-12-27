/**
 * @file A entrada do leitor de planilhas, e a única função dele para quem usa o motor.
 *
 * `lerPlanilha` recebe os bytes e entrega eventos à medida que lê: o arquivo, a tabela, as linhas
 * em lotes, o fim da tabela e o fim. O que não pôde ser lido vira aviso ou recusa, com um código no
 * lugar da mensagem original, que poderia citar o conteúdo. Lê CSV e XLSX.
 */

// @ts-check

import {
  ArquivoRecusado,
  avisoDaFalha,
  FalhaDeLeitura,
  LimiteAtingido,
  motivoDaRecusa,
} from "./avisos.js";
import { descobrirCodificacao, lerTexto } from "./csv/codificacao.js";
import { criarLeitorDeLinhas } from "./csv/linhas.js";
import { descobrirSeparador } from "./csv/separador.js";
import { abrirBinario, recusaDoTexto } from "./formato.js";
import { LIMITES } from "./limites.js";
import { criarTabela } from "./tabela.js";
import { lerFolha } from "./xlsx/folha.js";
import { lerPasta, procurarConteudos } from "./xlsx/pasta.js";
import { lerTextos } from "./xlsx/textos.js";

/** @import { Aviso, MotivoDeRecusa } from "./avisos.js" */
/** @import { Codificacao } from "./csv/codificacao.js" */
/** @import { LeitorDeLinhas, LinhasLidas } from "./csv/linhas.js" */
/** @import { Limites } from "./limites.js" */
/** @import { EventoDaTabela, LinhaLida, Tabela } from "./tabela.js" */
/** @import { Aba, Pasta } from "./xlsx/pasta.js" */
/** @import { ListaDeTextos } from "./xlsx/textos.js" */
/** @import { Zip } from "./xlsx/zip.js" */

/**
 * @typedef {object} EventoArquivo
 * @property {"arquivo"} tipo O nome do evento.
 * @property {"csv" | "xlsx"} formato O que os bytes são, seja qual for a extensão.
 * @property {Codificacao | null} codificacao A codificação usada para ler o texto; `null` no XLSX.
 * @property {string | null} separador `null` no XLSX e no CSV de uma coluna só.
 */

/**
 * @typedef {object} EventoFim
 * @property {"fim"} tipo O nome do evento.
 * @property {Aviso[]} avisos Os que não pertencem a uma tabela.
 */

/**
 * @typedef {object} EventoRecusa
 * @property {"recusa"} tipo O nome do evento.
 * @property {MotivoDeRecusa} motivo Por que o arquivo não foi lido.
 */

/** @typedef {EventoArquivo | EventoDaTabela | EventoFim | EventoRecusa} Evento */

/**
 * Põe as linhas numa tabela.
 *
 * @param {Tabela} tabela A tabela.
 * @param {AsyncIterable<LinhaLida[]>} lotes As linhas, aos poucos.
 * @param {() => unknown[]} [outrasFalhas] Diz, se a leitura for interrompida, o que mais falhou: a
 *   tabela sai com o aviso de cada falha.
 * @returns {AsyncGenerator<EventoDaTabela, boolean, undefined>} Os eventos da tabela. Devolve
 *   `true` se todas as linhas chegaram, e falta fechá-la; se a leitura foi interrompida, ela já
 *   saiu fechada como incompleta.
 * @throws {unknown} O que interrompeu a leitura, se não chegou nenhuma linha.
 */
async function* encherTabela(tabela, lotes, outrasFalhas = () => []) {
  try {
    for await (const lidas of lotes) yield* tabela.receber(lidas);
    return true;
  } catch (erro) {
    if (!tabela.temLinhas()) throw erro;
    yield* tabela.interromper([...outrasFalhas(), erro]);
    return false;
  }
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

/**
 * Lê o começo do texto, até o tamanho da amostra.
 *
 * @param {AsyncGenerator<string, void, undefined>} textos Os pedaços do arquivo.
 * @param {Limites} limites Os limites da leitura.
 * @returns {Promise<{ texto: string, falha: unknown }>} O que foi lido e, se a leitura falhou antes
 *   do fim da amostra, o erro: as linhas que chegaram antes dele ainda valem.
 */
const lerAmostra = async (textos, limites) => {
  let texto = "";
  try {
    while (texto.length < limites.caracteresDaAmostra) {
      const { done, value } = await textos.next();
      if (done) break;
      texto += value;
    }
  } catch (falha) {
    return { texto, falha };
  }
  return { texto, falha: null };
};

/**
 * Entrega as linhas de um passo da leitura e, depois delas, a falha que o parou.
 *
 * @param {LinhasLidas} lidas As linhas e a falha.
 * @returns {Generator<LinhaLida[], void, undefined>} As linhas.
 * @throws {unknown} A falha, se há uma.
 */
function* entregar({ linhas, falha }) {
  yield linhas;
  if (falha !== null) throw falha;
}

/**
 * Lê as linhas de um CSV.
 *
 * @param {{ texto: string, falha: unknown }} amostra O começo do arquivo, que já foi lido.
 * @param {AsyncGenerator<string, void, undefined>} textos O resto dele.
 * @param {LeitorDeLinhas} leitor Quem divide o texto em linhas.
 * @returns {AsyncGenerator<LinhaLida[], void, undefined>} As linhas que se completaram em cada
 *   pedaço.
 */
async function* lerLinhas(amostra, textos, leitor) {
  yield* entregar(leitor.ler(amostra.texto));
  // A linha cortada pela falha fica de fora: um valor pela metade não é o do arquivo.
  if (amostra.falha !== null) throw amostra.falha;
  for await (const texto of textos) yield* entregar(leitor.ler(texto));
  yield* entregar(leitor.terminar());
}

/**
 * Tira das linhas a indicação `sep=`, que conta na numeração mas não é da tabela.
 *
 * @param {AsyncIterable<LinhaLida[]>} lotes As linhas de um arquivo que começa por ela.
 * @returns {AsyncGenerator<LinhaLida[], void, undefined>} As outras.
 */
async function* semIndicacao(lotes) {
  for await (const lidas of lotes) yield lidas.filter(({ linha }) => linha.numero > 1);
}

/**
 * Lê um CSV.
 *
 * @param {Blob} blob O arquivo.
 * @param {Limites} limites Os limites da leitura.
 * @returns {AsyncGenerator<Evento, void, undefined>} Os eventos.
 * @throws {unknown} Se o texto não é de uma planilha ou nenhuma linha pôde ser lida.
 */
async function* lerCsv(blob, limites) {
  const tabela = criarTabela({ posicao: 1, nome: null, oculta: false }, limites);
  const codificacao = await descobrirCodificacao(blob);
  const textos = lerTexto(blob, codificacao, (quantidade) => {
    tabela.contar("caracteres-ilegiveis", quantidade);
  });
  try {
    const amostra = await lerAmostra(textos, limites);
    if (amostra.falha !== null && amostra.texto === "") throw amostra.falha;
    const recusa = recusaDoTexto(amostra.texto, codificacao);
    if (recusa !== null) throw new ArquivoRecusado(recusa);

    const { separador, indicado } = descobrirSeparador(amostra.texto, limites);
    yield { tipo: "arquivo", formato: "csv", codificacao, separador };

    const leitor = criarLeitorDeLinhas(separador, limites, tabela.doCsv);
    const linhas = lerLinhas(amostra, textos, leitor);
    const chegaram = yield* encherTabela(tabela, indicado ? semIndicacao(linhas) : linhas);
    if (chegaram) yield* tabela.fechar();
  } finally {
    // Quem para nos primeiros eventos ainda não entrou no `for await`, que faria isto sozinho.
    await textos.return();
  }
  yield { tipo: "fim", avisos: [] };
}

// ---------------------------------------------------------------------------
// XLSX
// ---------------------------------------------------------------------------

/**
 * O que todas as abas de um XLSX dividem.
 *
 * @typedef {object} XlsxAberto
 * @property {Zip} zip O arquivo.
 * @property {Pasta} pasta A pasta em que as abas estão.
 * @property {ListaDeTextos} lista Os textos que as células apontam.
 * @property {number} caracteresEntregues Quantos já saíram, na soma das abas.
 * @property {number} colunas Quantas as abas já têm, somadas.
 */

/**
 * Lê uma aba.
 *
 * @param {XlsxAberto} aberto O arquivo.
 * @param {Aba} aba A aba.
 * @param {Limites} limites Os limites da leitura.
 * @returns {AsyncGenerator<EventoDaTabela, boolean, undefined>} Os eventos da tabela. Devolve
 *   `false` se a aba não tem células, e por isso não virou uma.
 * @throws {unknown} O que interrompeu a leitura, se não chegou nenhuma linha.
 */
async function* lerAba(aberto, aba, limites) {
  const { zip, pasta, lista } = aberto;
  if (!aba.entrada) throw new FalhaDeLeitura("parte-corrompida");
  const tabela = criarTabela(aba, limites);
  // Antes das linhas: se a leitura delas parar no meio, o aviso do resto da aba já está dado.
  /** @type {unknown[]} */
  const foraDasCelulas = [];
  try {
    await procurarConteudos(zip, aba.entrada, limites, tabela.apontarConteudo);
  } catch (erro) {
    foraDasCelulas.push(erro);
  }

  let usouLista = false;
  let largura = 0;
  const linhas = lerFolha(zip.lerTexto(aba.entrada), limites, {
    acharTexto: (indice) => {
      usouLista = true;
      const texto = lista.textos[indice];
      if (texto === undefined) tabela.contar("texto-ausente", 1);
      if (lista.cortados.has(indice)) tabela.contar("celula-cortada", 1);
      return texto;
    },
    aoCortarCelula: () => {
      tabela.contar("celula-cortada", 1);
    },
    aoLerValor: (caracteres, coluna) => {
      if (coluna > largura) {
        const colunas = aberto.colunas + coluna - largura;
        if (colunas > limites.colunasNoTotal) throw new LimiteAtingido("colunasNoTotal");
        aberto.colunas = colunas;
        largura = coluna;
      }
      const total = aberto.caracteresEntregues + caracteres;
      if (total > limites.caracteresEntregues) throw new LimiteAtingido("caracteresEntregues");
      aberto.caracteresEntregues = total;
    },
    aoFaltarResultado: () => {
      tabela.contar("formula-sem-resultado", 1);
    },
    aoAcharObjeto: () => {
      if (pasta.temImagensNasCelulas) tabela.apontarConteudo("imagens");
    },
    aoOcultarColunas: tabela.ocultar,
  });
  /**
   * @returns {unknown[]} O que falhou além das linhas. Se a lista não confere, nem os textos que
   *   saíram dela são certos, e só no fim se sabe se a aba a usou.
   */
  const outrasFalhas = () =>
    usouLista && lista.falha !== null ? [...foraDasCelulas, lista.falha] : foraDasCelulas;

  const chegaram = yield* encherTabela(tabela, linhas, outrasFalhas);
  if (!chegaram) return true;
  const falhas = outrasFalhas();
  if (falhas.length > 0) {
    yield* tabela.interromper(falhas);
    return true;
  }
  // Sem células, só vira tabela a aba que tem um aviso, que não teria onde sair.
  if (!tabela.temLinhas() && !tabela.temAvisos()) return false;
  yield* tabela.fechar();
  return true;
}

/**
 * Lê um XLSX, uma aba depois da outra.
 *
 * A falha numa aba não impede a leitura das seguintes.
 *
 * @param {Zip} zip O arquivo aberto.
 * @param {Limites} limites Os limites da leitura.
 * @returns {AsyncGenerator<Evento, void, undefined>} Os eventos.
 * @throws {unknown} Se o ZIP não é de uma planilha, ou se houve falha e nenhuma tabela saiu.
 */
async function* lerXlsx(zip, limites) {
  const pasta = await lerPasta(zip, limites);
  yield { tipo: "arquivo", formato: "xlsx", codificacao: null, separador: null };
  const lista = await lerTextos(zip, pasta.textos, limites);
  /** @type {XlsxAberto} */
  const aberto = { zip, pasta, lista, caracteresEntregues: 0, colunas: 0 };

  /** @type {Aviso[]} */
  const avisos = [];
  /** @type {unknown[]} */
  const falhas = [];
  let saiuTabela = false;
  for (const aba of pasta.abas) {
    if (aba.outroTipo !== null) {
      avisos.push({ codigo: "aba-nao-lida", aba: aba.posicao, motivo: aba.outroTipo });
      continue;
    }
    try {
      const virouTabela = yield* lerAba(aberto, aba, limites);
      saiuTabela ||= virouTabela;
    } catch (erro) {
      falhas.push(erro);
      avisos.push({
        codigo: "aba-nao-lida",
        aba: aba.posicao,
        motivo: avisoDaFalha(erro, aba.posicao).codigo,
      });
    }
  }
  if (!saiuTabela && falhas.length > 0) throw falhas[0];
  if (pasta.copias.length > 0) avisos.push({ codigo: "copia-de-dados", origens: pasta.copias });
  yield { tipo: "fim", avisos };
}

/**
 * Lê uma planilha e entrega o resultado em eventos.
 *
 * O próximo pedaço do arquivo só é lido quando o próximo evento é pedido. Quem para de percorrer os
 * eventos no meio cancela a leitura.
 *
 * @param {Blob} blob O arquivo; um `File` é um `Blob`.
 * @param {Partial<Limites>} [reducoes={}] Limites menores, só para os testes.
 * @returns {AsyncGenerator<Evento, void, undefined>} Os eventos. O último é `fim` ou `recusa`, e
 *   nenhuma exceção escapa por causa do conteúdo do arquivo.
 */
export async function* lerPlanilha(blob, reducoes = {}) {
  if (blob.size === 0) {
    yield { tipo: "recusa", motivo: "vazio" };
    return;
  }

  const limites = { ...LIMITES, ...reducoes };
  try {
    const zip = await abrirBinario(blob, limites);
    yield* zip ? lerXlsx(zip, limites) : lerCsv(blob, limites);
  } catch (erro) {
    yield { tipo: "recusa", motivo: motivoDaRecusa(erro) };
  }
}
