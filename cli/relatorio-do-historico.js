/**
 * @file O resultado da análise de um histórico em texto. As frases de cada planilha são as de um
 * arquivo; aqui está o que só existe num histórico.
 */

// @ts-check

import { COMANDO, enumerar, escreverNumero, fraseDaRecusa } from "../public/js/textos/frases.js";
import { escreverCaminho } from "./caminhos.js";
import { escreverFim, escreverFora, escreverPlanilha } from "./relatorio.js";

/** @import { ItemConjunto } from "../public/js/motor/analise/analisar-planilhas.js" */
/** @import { ItemDeArquivo } from "../public/js/motor/analise/analisar-planilhas.js" */
/** @import { Tipo } from "../public/js/motor/analise/formas.js" */
/** @import { MotivoDeRecusa } from "../public/js/motor/planilha/avisos.js" */
/** @import { EscolhaDoHistorico, Falta, MotivoDeNaoIr, Versao } from "./historico.js" */

export const PROCURANDO = "Procurando as planilhas no histórico…";

/**
 * Uma frase para cada coisa que falta no histórico: o que houve e o que fazer.
 *
 * @type {Readonly<Record<Falta, string>>}
 */
const FALTAS = {
  "clone-raso":
    "O histórico está incompleto: este clone é raso, e faltam os commits mais antigos. Baixe-os com git fetch --unshallow e analise de novo.",
  "clone-parcial":
    "O histórico está incompleto: este clone é parcial, e falta o conteúdo de alguns arquivos. Clone o repositório de novo, sem --filter, e analise o clone novo.",
  "leitura-interrompida":
    "O histórico está incompleto: o Git parou antes do fim. Confira o repositório com git fsck.",
};

/**
 * Por que uma versão não foi lida, quando a frase de um arquivo não serve: ela não foi movida nem
 * apagada, e baixar o arquivo de agora não muda um commit antigo.
 *
 * @type {Readonly<Record<MotivoDeNaoIr | "git-lfs", string>>}
 */
const NAO_LIDAS = {
  "conteudo-ausente": "O conteúdo não está neste clone.",
  "grande-demais":
    "Ela passa de 256 MB, o limite para uma versão do histórico. Copie-a para um arquivo com git show e analise o arquivo.",
  "leitura-interrompida":
    "O Git não conseguiu entregar o conteúdo até o fim. Confira o repositório com git fsck.",
  "git-lfs": "O histórico só tem a referência do Git LFS, e não a planilha.",
};

/**
 * Escreve por que uma versão não foi lida.
 *
 * @param {MotivoDeNaoIr | MotivoDeRecusa} motivo O motivo, do histórico ou do motor.
 * @returns {string} A frase.
 */
const escreverNaoLida = (motivo) => {
  if (motivo in NAO_LIDAS) {
    return `Não foi lida. ${NAO_LIDAS[/** @type {keyof typeof NAO_LIDAS} */ (motivo)]}`;
  }
  const { motivo: oQueHouve, oQueFazer } = fraseDaRecusa(
    /** @type {MotivoDeRecusa} */ (motivo),
    COMANDO,
  );
  return `Não foi lida. ${oQueHouve} ${oQueFazer}`;
};

/**
 * Escreve qual é uma versão.
 *
 * @param {Versao} versao A versão.
 * @returns {string[]} O caminho e, na outra linha, a data, o commit, se ela ainda está no commit
 *   atual e os outros caminhos.
 */
const escreverTitulo = ({ caminho, data, commit, noCommitAtual, outrosCaminhos }) => {
  const [ano, mes, dia] = data?.slice(0, data.indexOf("T")).split("-") ?? [];
  const quando = data === null ? "sem data" : `de ${dia}/${mes}/${ano}`;
  const onde = noCommitAtual ? "ainda no commit atual" : "só no histórico";
  const outros =
    outrosCaminhos.length === 0
      ? ""
      : ` Também esteve em ${enumerar(outrosCaminhos.map((outro) => escreverCaminho(outro)))}.`;
  return [
    // Sem a posição ao lado de um nome omitido: o commit já diz onde a versão está.
    escreverCaminho(caminho),
    `Versão ${quando}, commit ${commit.curto}, ${onde}.${outros}`,
  ];
};

/**
 * Escreve que não havia nenhuma planilha para analisar.
 *
 * @param {EscolhaDoHistorico} escolha O que ficou de fora.
 * @returns {string[]} As linhas.
 */
const escreverNada = ({ commits, faltas, fechados, fora }) => {
  const linhaDeFora = escreverFora(fora);
  const { arquivos, pastas } = fora.ignorados;
  // Com algo que falta, não lido ou ignorado, talvez houvesse uma planilha ali.
  if (faltas.length + fechados.length + arquivos + pastas > 0) {
    return ["Nada foi analisado.", ...faltas.map((falta) => FALTAS[falta]), ...linhaDeFora];
  }
  return [
    commits === 0
      ? "O repositório não tem nenhum commit. Nada foi analisado."
      : "Nenhuma planilha encontrada no histórico. Nada foi analisado.",
    ...linhaDeFora,
  ];
};

/**
 * Prepara a escrita do resultado de um histórico.
 *
 * @param {EscolhaDoHistorico} escolha As versões e o que ficou de fora.
 * @param {ReadonlySet<Tipo> | null} tipos Os que mudam o código de saída; `null` são todos.
 * @returns {{
 *   andamento: (posicao: number, total: number) => string,
 *   nada: () => string[],
 *   item: (item: ItemDeArquivo) => string[],
 *   fim: (itens: readonly ItemDeArquivo[], conjunto: ItemConjunto) => string[],
 * }} O que escrever em cada momento da análise. As versões que não foram ao motor saem no lugar
 *   delas, entre as outras.
 */
export const criarRelatorioDoHistorico = (escolha, tipos) => {
  const { arquivos, fechados, faltas } = escolha;
  let escritos = 0;

  /**
   * Escreve as versões que não foram ao motor e ainda não saíram.
   *
   * @param {number} [antesDe=Infinity] Só as de posição menor que esta.
   * @returns {string[]} As linhas, com uma em branco depois de cada versão.
   */
  const escreverFechados = (antesDe = Infinity) => {
    const daVez = fechados.slice(escritos).filter(({ posicao }) => posicao < antesDe);
    escritos += daVez.length;
    return daVez.flatMap(({ versao, motivo }) => [
      ...escreverTitulo(versao),
      escreverNaoLida(motivo),
      "",
    ]);
  };

  return {
    andamento: (posicao, total) =>
      `Analisando a versão ${escreverNumero(posicao)} de ${escreverNumero(total)}…`,
    nada: () => [...escreverFechados(), ...escreverNada(escolha)],
    item: (item) => {
      const lida = arquivos[item.arquivo - 1];
      if (lida === undefined) return [];
      const titulo = escreverTitulo(lida.versao);
      return [
        ...escreverFechados(lida.posicao),
        ...(item.tipo === "recusa"
          ? [...titulo, escreverNaoLida(item.motivo), ""]
          : escreverPlanilha(titulo, item)),
      ];
    },
    fim: (itens, conjunto) => [
      ...escreverFechados(),
      ...faltas.flatMap((falta) => [FALTAS[falta], ""]),
      ...escreverFim(itens, conjunto, escolha, tipos),
    ],
  };
};
