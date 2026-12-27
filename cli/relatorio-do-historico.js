/**
 * @file O resultado da análise de um histórico em texto. As frases de cada planilha são as de um
 * arquivo; aqui está o que só existe num histórico.
 */

// @ts-check

import { PROCURADOS } from "../public/js/motor/analise/formas.js";
import {
  COMANDO,
  enumerar,
  enumerarTipos,
  escreverNumero,
  fraseDaRecusa,
  fraseDoTotal,
  juntarAchados,
} from "../public/js/textos/frases.js";
import { escreverConta, escreverItem, O_QUE_FOI_PROCURADO } from "../public/js/textos/resumo.js";
import { escreverCaminho } from "./caminhos.js";
import { foiLidoInteiro, temAchado } from "./codigo.js";
import { escreverFora, escreverSemEfeito, escreverSituacoes } from "./relatorio.js";

/** @import { ItemConjunto, ItemPlanilha } from "../public/js/motor/analise/analisar-planilhas.js" */
/** @import { ItemDeArquivo } from "../public/js/motor/analise/analisar-planilhas.js" */
/** @import { Tipo } from "../public/js/motor/analise/formas.js" */
/** @import { MotivoDeRecusa } from "../public/js/motor/planilha/avisos.js" */
/** @import { EscolhaDoHistorico, Falta, MotivoDeNaoIr, Versao } from "./historico.js" */

/** @typedef {MotivoDeNaoIr | MotivoDeRecusa} Motivo Por que uma versão não foi lida. */

/**
 * Uma versão que o motor leu.
 *
 * @typedef {object} Lida
 * @property {Versao} versao A versão.
 * @property {ItemPlanilha} item O resultado dela.
 */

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
    "Uma versão do histórico pode ter até 256 MB. Uma maior precisa ser copiada para um arquivo, com git show, e analisada ali.",
  "leitura-interrompida":
    "O Git não conseguiu entregar o conteúdo até o fim. Confira o repositório com git fsck.",
  "git-lfs": "O histórico só tem a referência do Git LFS, e não a planilha.",
};

// Sem isto, "nenhum" passaria por "em nenhum lugar do repositório".
const NAO_OLHADO =
  "O que nenhuma branch, tag ou stash alcança não foi olhado, como o que só está no reflog.";

const QUEM_SE_REPETE = "Quem aparece em mais de uma versão conta uma vez.";

const APAGAR_NAO_BASTA =
  "Apagar um arquivo não o tira do histórico. Veja o que fazer em https://github.com/ryanvmorais/rastrodado/blob/main/docs/linha-de-comando.md";

// ---------------------------------------------------------------------------
// UMA VERSÃO
// ---------------------------------------------------------------------------

/**
 * Escreve o dia de uma versão.
 *
 * @param {Versao} versao A versão.
 * @returns {string | null} O dia no fuso do commit, como "12/03/2026"; `null` se ela não tem um.
 */
const escreverDia = ({ data }) =>
  data && data.slice(0, data.indexOf("T")).split("-").reverse().join("/");

/**
 * Escreve onde uma versão está.
 *
 * @param {Versao} versao A versão.
 * @returns {string} O commit e se ela ainda está no commit atual.
 */
const escreverOnde = ({ commit, noCommitAtual }) =>
  `commit ${commit.curto}, ${noCommitAtual ? "ainda no commit atual" : "só no histórico"}`;

/**
 * Cita os outros caminhos de uma versão.
 *
 * @param {Versao} versao A versão.
 * @returns {string} A frase, com um espaço antes; vazia sem nenhum.
 */
const escreverOutros = ({ outrosCaminhos }) =>
  outrosCaminhos.length === 0
    ? ""
    : ` Também esteve em ${enumerar(outrosCaminhos.map((outro) => escreverCaminho(outro)))}.`;

/**
 * Escreve uma versão com tudo o que há nela.
 *
 * @param {Lida} lida A versão.
 * @returns {string[]} A linha que diz qual é ela e as de um arquivo.
 */
const escreverCompleta = ({ versao, item }) => {
  const dia = escreverDia(versao);
  const quando = dia === null ? "sem data" : `de ${dia}`;
  return [
    `Versão ${quando}, ${escreverOnde(versao)}.${escreverOutros(versao)}`,
    ...escreverItem(item, true, COMANDO),
  ];
};

/**
 * Escreve uma versão em uma linha.
 *
 * @param {Versao} versao A versão.
 * @param {string} [achados=""] O que há nela, já com a pontuação de antes.
 * @returns {string} A linha.
 */
const escreverEmUmaLinha = (versao, achados = "") => {
  const dia = escreverDia(versao) ?? "Sem data";
  return `- ${dia}, ${escreverOnde(versao)}${achados}.${escreverOutros(versao)}`;
};

/**
 * Resume os achados de uma versão.
 *
 * @param {ItemPlanilha} item O resultado dela, com pelo menos um achado.
 * @returns {string} Os tipos e, se há como contar, de quantas pessoas são os dados.
 */
const resumirAchados = (item) => {
  const achados = new Set(juntarAchados(item).map(({ tipo }) => tipo));
  const tipos = enumerarTipos(PROCURADOS.filter((tipo) => achados.has(tipo)));
  const { total } = item.pessoas;
  return total === null ? `: ${tipos}` : `: ${tipos}, ${fraseDoTotal(total).toLowerCase()}`;
};

// ---------------------------------------------------------------------------
// UMA PLANILHA
// ---------------------------------------------------------------------------

/**
 * Explica por que uma versão não foi lida.
 *
 * @param {Motivo} motivo O motivo, do histórico ou do motor.
 * @returns {string} O que houve e o que fazer.
 */
const explicarNaoLida = (motivo) => {
  if (motivo in NAO_LIDAS) return NAO_LIDAS[/** @type {keyof typeof NAO_LIDAS} */ (motivo)];
  const recusa = fraseDaRecusa(/** @type {MotivoDeRecusa} */ (motivo), COMANDO);
  return `${recusa.motivo} ${recusa.oQueFazer}`;
};

/**
 * Escreve as versões que não foram lidas pelo mesmo motivo.
 *
 * @param {Motivo} motivo O motivo.
 * @param {readonly Versao[]} versoes Pelo menos uma.
 * @returns {string[]} O motivo e, abaixo dele, cada versão.
 */
const escreverNaoLidas = (motivo, versoes) => [
  `${versoes.length === 1 ? "Não foi lida." : "Não foram lidas."} ${explicarNaoLida(motivo)}`,
  ...versoes.map((versao) => escreverEmUmaLinha(versao)),
];

/**
 * Escreve o que há nas versões de uma planilha.
 *
 * @param {string} caminho O caminho dela.
 * @param {readonly Versao[]} versoes As versões, da mais recente para a mais antiga.
 * @param {ReadonlyMap<Versao, ItemPlanilha | Motivo>} resultados O resultado de cada uma ou por que
 *   ela não foi lida.
 * @returns {string[]} As linhas, com uma em branco no fim: a mais recente com achado e as lidas só
 *   em parte, completas; as outras com achado, uma linha cada; e as não lidas, por motivo. Vazia se
 *   todas foram lidas por inteiro e nenhuma tem achado: essas só aparecem na contagem.
 */
const escreverPlanilha = (caminho, versoes, resultados) => {
  /** @type {Lida[]} */
  const lidas = [];
  /** @type {Map<Motivo, Versao[]>} */
  const naoLidas = new Map();
  for (const versao of versoes) {
    const resultado = resultados.get(versao);
    if (typeof resultado === "object") {
      lidas.push({ versao, item: resultado });
    } else if (resultado !== undefined) {
      const doMotivo = naoLidas.get(resultado) ?? [];
      doMotivo.push(versao);
      naoLidas.set(resultado, doMotivo);
    }
  }
  const principal = lidas.find(({ item }) => temAchado(item));
  const resto = lidas.filter((lida) => lida !== principal);
  const emParte = resto.filter(({ item }) => !foiLidoInteiro(item));
  const outras = resto.filter(({ item }) => foiLidoInteiro(item) && temAchado(item));

  const linhas = [
    ...(principal === undefined ? [] : escreverCompleta(principal)),
    ...emParte.flatMap(escreverCompleta),
    ...(outras.length === 0 ? [] : ["Outras versões com algum dos dados procurados:"]),
    ...outras.map(({ versao, item }) => escreverEmUmaLinha(versao, resumirAchados(item))),
    ...[...naoLidas].flatMap(([motivo, quais]) => escreverNaoLidas(motivo, quais)),
  ];
  // Um nome omitido sai sem a posição ao lado: o commit já diz onde cada versão está.
  return linhas.length === 0 ? [] : [escreverCaminho(caminho), ...linhas, ""];
};

// ---------------------------------------------------------------------------
// O FIM
// ---------------------------------------------------------------------------

/**
 * Escreve de quantas pessoas são os dados do histórico inteiro.
 *
 * @param {readonly ItemDeArquivo[]} itens O resultado de cada versão que foi ao motor.
 * @param {ItemConjunto} conjunto O total delas.
 * @param {EscolhaDoHistorico} escolha O que ficou de fora.
 * @returns {string[]} As linhas, com uma em branco no fim. Vazia sem nenhum achado e com uma versão
 *   só, que já disse a conta dela, se nada falta no histórico.
 */
const escreverTotal = (itens, conjunto, { fechados, faltas }) => {
  // Com algo que falta, a conta da única versão não basta: a do histórico é um "pelo menos".
  if (itens.length + fechados.length + faltas.length < 2 || !itens.some(temAchado)) return [];
  const lidas = itens.filter(({ tipo }) => tipo === "planilha");
  const linhas = escreverConta(lidas, conjunto, QUEM_SE_REPETE);
  const naoLidas = itens.length - lidas.length + fechados.length;
  if (conjunto.pessoas.total !== null && naoLidas > 0) {
    linhas.push(
      naoLidas === 1
        ? "O total não inclui a versão que não foi lida."
        : `O total não inclui as ${escreverNumero(naoLidas)} versões que não foram lidas.`,
    );
  }
  return [...linhas, ""];
};

/**
 * Escreve que não havia nenhuma planilha para analisar.
 *
 * @param {EscolhaDoHistorico} escolha O que ficou de fora.
 * @returns {string[]} As linhas.
 */
const escreverNada = ({ commits, faltas, fechados, fora }) => {
  const linhaDeFora = escreverFora(fora, true);
  const { arquivos, pastas } = fora.ignorados;
  // Com algo que falta, não lido ou ignorado, talvez houvesse uma planilha ali.
  if (faltas.length + fechados.length + arquivos + pastas > 0) {
    return [
      "Nada foi analisado.",
      ...faltas.map((falta) => FALTAS[falta]),
      ...linhaDeFora,
      NAO_OLHADO,
    ];
  }
  return [
    commits === 0
      ? "O repositório não tem nenhum commit. Nada foi analisado."
      : "Nenhuma planilha encontrada no histórico. Nada foi analisado.",
    ...linhaDeFora,
    NAO_OLHADO,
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
 * }} O que escrever em cada momento da análise. Uma planilha sai quando a última versão dela fica
 *   pronta.
 */
export const criarRelatorioDoHistorico = (escolha, tipos) => {
  const { arquivos, fechados, faltas } = escolha;
  /** @type {Map<Versao, ItemPlanilha | Motivo>} */
  const resultados = new Map(fechados.map(({ versao, motivo }) => [versao, motivo]));
  /** @type {Map<string, Versao[]>} */
  const planilhas = new Map();
  const naOrdem = [...arquivos, ...fechados].sort((a, b) => a.posicao - b.posicao);
  for (const { caminho, versao } of naOrdem) {
    const versoes = planilhas.get(caminho) ?? [];
    versoes.push(versao);
    planilhas.set(caminho, versoes);
  }
  const porEscrever = [...planilhas];

  /**
   * Escreve as próximas planilhas que já têm o resultado de todas as versões.
   *
   * @returns {string[]} As linhas; nenhuma se a da vez ainda espera por uma versão.
   */
  const escreverProntas = () => {
    const linhas = [];
    for (;;) {
      const [caminho = "", versoes] = porEscrever[0] ?? [];
      if (!versoes?.every((versao) => resultados.has(versao))) return linhas;
      linhas.push(...escreverPlanilha(caminho, versoes, resultados));
      porEscrever.shift();
    }
  };

  /**
   * Escreve quantas planilhas há, em quantas versões, e quantas versões em cada situação.
   *
   * @param {readonly ItemDeArquivo[]} itens O resultado de cada versão que foi ao motor.
   * @returns {string} A frase.
   */
  const escreverContagem = (itens) => {
    const nome = planilhas.size === 1 ? "planilha" : "planilhas";
    const emPlanilhas = `${escreverNumero(planilhas.size)} ${nome} no histórico`;
    const emVersoes = `${escreverNumero(naOrdem.length)} ${naOrdem.length === 1 ? "versão" : "versões"}`;
    return escreverSituacoes(`${emPlanilhas}, em ${emVersoes}`, itens, fechados.length);
  };

  return {
    andamento: (posicao, total) =>
      `Analisando a versão ${escreverNumero(posicao)} de ${escreverNumero(total)}…`,
    nada: () => [...escreverProntas(), ...escreverNada(escolha)],
    item: (item) => {
      const lida = arquivos[item.arquivo - 1];
      if (lida === undefined) return [];
      resultados.set(lida.versao, item.tipo === "recusa" ? item.motivo : item);
      return escreverProntas();
    },
    fim: (itens, conjunto) => {
      const soNoHistorico = itens.some(
        (item) => temAchado(item) && !arquivos[item.arquivo - 1]?.versao.noCommitAtual,
      );
      return [
        ...faltas.flatMap((falta) => [FALTAS[falta], ""]),
        ...escreverTotal(itens, conjunto, escolha),
        escreverContagem(itens),
        ...escreverSemEfeito(itens, tipos),
        ...escreverFora(escolha.fora, true),
        NAO_OLHADO,
        ...O_QUE_FOI_PROCURADO,
        ...(soNoHistorico ? [APAGAR_NAO_BASTA] : []),
      ];
    },
  };
};
