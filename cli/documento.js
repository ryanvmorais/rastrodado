/**
 * @file O resultado em JSON, para outro programa ler.
 *
 * O item do motor entra como é, com o caminho ao lado: os nomes dos campos dele são também os deste
 * formato. Tirar um campo, ou trocar o nome ou o significado dele, pede uma versão nova; um campo a
 * mais, não.
 */

// @ts-check

import { PROCURADOS } from "../public/js/motor/analise/formas.js";
import { escreverCaminho, temNomeOmitido } from "./caminhos.js";
import { escaparMarcas } from "./marcas-de-ci.js";

/** @import { ItemConjunto } from "../public/js/motor/analise/analisar-planilhas.js" */
/** @import { ItemDeArquivo } from "../public/js/motor/analise/analisar-planilhas.js" */
/** @import { Tipo } from "../public/js/motor/analise/formas.js" */
/** @import { Escolha } from "./escolher.js" */
/** @import { EscolhaDoHistorico, Versao } from "./historico.js" */

// Sobe quando um campo sai ou muda de nome ou de significado: quem lê o documento confia neles.
const VERSAO_DO_FORMATO = 1;

// O `JSON.stringify` só escapa os primeiros 32, e o nome de uma coluna pode trazer os outros, que
// mudam a cor do terminal ou invertem o texto. A quebra de linha crua é sempre a do próprio
// documento: a de um nome já saiu escapada.
const MEXE_COM_O_TERMINAL = /(?!\n)[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/gu;

/**
 * Escreve um caractere pelo código dele.
 *
 * @param {string} caractere O caractere, de uma unidade só.
 * @returns {string} A forma que um leitor de JSON transforma no mesmo caractere.
 */
const escapar = (caractere) => `\\u${caractere.charCodeAt(0).toString(16).padStart(4, "0")}`;

/**
 * Escreve o caminho de um arquivo ou de uma versão.
 *
 * @param {{ caminho: string, posicao: number, versao?: Versao }} lugar Onde ele está.
 * @param {number} total Quantos há na lista.
 * @returns {string} O caminho. Se um nome foi omitido, a posição vem ao lado; a de uma versão, não:
 *   o commit já diz onde ela está.
 */
const escreverLugar = ({ caminho, posicao, versao }, total) =>
  versao === undefined ? escreverCaminho(caminho, posicao, total) : escreverCaminho(caminho);

/**
 * Descreve uma versão do histórico.
 *
 * @param {Versao | undefined} versao A versão; `undefined` num arquivo do disco.
 * @returns {object | null} De onde ela veio, sem o identificador do conteúdo; `null` sem versão.
 */
const descreverVersao = (versao) =>
  versao === undefined
    ? null
    : {
        commit: versao.commit.hash,
        data: versao.data,
        noCommitAtual: versao.noCommitAtual,
        outrosCaminhos: versao.outrosCaminhos.map((caminho) => ({
          caminho: escreverCaminho(caminho),
          caminhoOmitido: temNomeOmitido(caminho),
        })),
      };

/**
 * Escreve o documento.
 *
 * @param {readonly ItemDeArquivo[]} itens O resultado de cada arquivo.
 * @param {ItemConjunto | null} conjunto O total deles; `null` se nada foi analisado.
 * @param {Escolha | EscolhaDoHistorico} escolha Os arquivos dos itens e o que ficou de fora.
 * @param {ReadonlySet<Tipo> | null} tipos Os que mudam o código de saída; `null` são todos.
 * @returns {string} O documento inteiro, sem a quebra do fim.
 */
export const escreverDocumento = (itens, conjunto, escolha, tipos) => {
  const { fora, semUso } = escolha;
  // Só um histórico traz a versão de cada item.
  /** @type {{ caminho: string, posicao: number, versao?: Versao }[]} */
  const arquivos = escolha.arquivos;
  /** @type {{ caminho: string, posicao: number, versao?: Versao, motivo: string }[]} */
  const fechados = escolha.fechados;
  const total = arquivos.length + fechados.length;
  const documento = {
    versaoDoFormato: VERSAO_DO_FORMATO,
    historico:
      "faltas" in escolha
        ? { completo: escolha.faltas.length === 0, faltas: escolha.faltas }
        : null,
    tiposQueMudamOCodigo: PROCURADOS.filter((tipo) => tipos === null || tipos.has(tipo)),
    arquivos: itens.map((item) => {
      const lugar = arquivos[item.arquivo - 1] ?? { caminho: "", posicao: 1 };
      return {
        caminho: escreverLugar(lugar, total),
        caminhoOmitido: temNomeOmitido(lugar.caminho),
        versao: descreverVersao(lugar.versao),
        ...item,
      };
    }),
    conjunto,
    foraDaAnalise: {
      ignorados: fora.ignorados,
      padroesSemUso: semUso.map((padrao) => escreverCaminho(padrao)),
      txt: fora.txt,
      temporarios: fora.temporarios,
      links: fora.links,
      naoAbertos: fechados.map((lugar) => ({
        caminho: escreverLugar(lugar, total),
        motivo: lugar.motivo,
        versao: descreverVersao(lugar.versao),
      })),
    },
  };
  return escaparMarcas(JSON.stringify(documento, null, 2).replace(MEXE_COM_O_TERMINAL, escapar));
};
