/**
 * @file A entrada do leitor de planilhas, e a única função dele para quem usa o motor.
 *
 * `lerPlanilha` recebe os bytes e entrega eventos à medida que lê: o arquivo, a tabela, as linhas
 * em lotes, o fim da tabela e o fim. O que não pôde ser lido vira aviso ou recusa, com um código no
 * lugar da mensagem original, que poderia citar o conteúdo. Lê CSV.
 */

// @ts-check

import { ArquivoRecusado, codigoDaFalha } from "./avisos.js";
import { descobrirCodificacao, lerTexto } from "./csv/codificacao.js";
import { criarLeitorDeLinhas } from "./csv/linhas.js";
import { descobrirSeparador } from "./csv/separador.js";
import { recusaDoBinario, recusaDoTexto } from "./formato.js";
import { LIMITES } from "./limites.js";
import { criarTabela } from "./tabela.js";

/** @import { Aviso, MotivoDeRecusa } from "./avisos.js" */
/** @import { Codificacao } from "./csv/codificacao.js" */
/** @import { Limites } from "./limites.js" */
/** @import { EventoDaTabela, LinhaLida, Tabela } from "./tabela.js" */

/**
 * @typedef {object} EventoArquivo
 * @property {"arquivo"} tipo O nome do evento.
 * @property {"csv"} formato O que os bytes são, seja qual for a extensão.
 * @property {Codificacao} codificacao A codificação usada para ler o texto.
 * @property {string | null} separador `null` se a tabela tem uma coluna só.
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
 * Lê um CSV para dentro de uma tabela.
 *
 * @param {Blob} blob O arquivo.
 * @param {Tabela} tabela A tabela que recebe as linhas.
 * @param {Limites} limites Os limites da leitura.
 * @returns {AsyncGenerator<EventoArquivo | EventoDaTabela, void, undefined>} O evento do arquivo e
 *   os da tabela.
 * @throws {ArquivoRecusado} Se o texto não é de uma planilha.
 */
async function* lerCsv(blob, tabela, limites) {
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

    const leitor = criarLeitorDeLinhas(separador, limites, tabela.aspas);
    // A linha da indicação `sep=` conta na numeração, mas não é da tabela.
    const daTabela = (/** @type {LinhaLida[]} */ lidas) =>
      indicado ? lidas.filter(({ linha }) => linha.numero > 1) : lidas;

    yield* tabela.receber(daTabela(leitor.ler(amostra.texto)));
    // A linha cortada pela falha fica de fora: um valor pela metade não é o do arquivo.
    if (amostra.falha !== null) throw amostra.falha;
    for await (const texto of textos) yield* tabela.receber(daTabela(leitor.ler(texto)));
    yield* tabela.receber(daTabela(leitor.terminar()));
    yield* tabela.fechar();
  } finally {
    // Quem para nos primeiros eventos ainda não entrou no `for await`, que faria isto sozinho.
    await textos.return();
  }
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
  const tabela = criarTabela(1, null, limites);
  try {
    const recusa = await recusaDoBinario(blob, limites);
    if (recusa !== null) throw new ArquivoRecusado(recusa);
    yield* lerCsv(blob, tabela, limites);
  } catch (erro) {
    if (erro instanceof ArquivoRecusado) {
      yield { tipo: "recusa", motivo: erro.motivo };
      return;
    }
    const codigo = codigoDaFalha(erro);
    if (!tabela.temLinhas()) {
      yield { tipo: "recusa", motivo: codigo };
      return;
    }
    yield* tabela.interromper(codigo);
  }
  yield { tipo: "fim", avisos: [] };
}
