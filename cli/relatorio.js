/**
 * @file O resultado em texto, com as frases da página.
 *
 * É texto puro, sem cor e sem quebrar as linhas por conta própria: o terminal as ajusta à largura
 * dele, e um leitor de tela ou um arquivo recebem o mesmo.
 */

// @ts-check

import { COMANDO, enumerar, enumerarTipos, escreverNumero } from "../public/js/textos/frases.js";
import { escreverConta, escreverItem, O_QUE_FOI_PROCURADO } from "../public/js/textos/resumo.js";
import { escreverCaminho } from "./caminhos.js";
import { foiLidoInteiro, listarSemEfeito, temAchado } from "./codigo.js";

/** @import { ItemConjunto } from "../public/js/motor/analise/analisar-planilhas.js" */
/** @import { ItemDeArquivo } from "../public/js/motor/analise/analisar-planilhas.js" */
/** @import { Tipo } from "../public/js/motor/analise/formas.js" */
/** @import { Escolha, ForaDaAnalise, MotivoDeNaoAbrir } from "./escolher.js" */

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
 * Escreve por que um caminho não foi aberto.
 *
 * @param {MotivoDeNaoAbrir} motivo O motivo.
 * @param {string} caminho O caminho, já pronto para sair.
 * @returns {string} A frase.
 */
export const escreverNaoAberto = (motivo, caminho) => NAO_ABERTOS[motivo](caminho);

// ---------------------------------------------------------------------------
// UMA PLANILHA
// ---------------------------------------------------------------------------

/**
 * Diz se há o que contar de uma planilha além de que ela está limpa.
 *
 * @param {ItemDeArquivo} item O resultado dela.
 * @returns {boolean} `true` se ela não foi lida, se tem um achado ou se tem um aviso.
 */
const temOQueDizer = (item) =>
  item.tipo === "recusa" ||
  temAchado(item) ||
  item.avisos.length > 0 ||
  item.tabelas.some(({ avisos }) => avisos.length > 0);

/**
 * Escreve o resultado de uma planilha.
 *
 * @param {string} caminho O caminho dela, já pronto para sair.
 * @param {ItemDeArquivo} item O resultado.
 * @returns {string[]} As linhas, com uma em branco no fim. Vazia para a planilha limpa, que só
 *   aparece na contagem.
 */
export const escreverPlanilha = (caminho, item) =>
  temOQueDizer(item) ? [caminho, ...escreverItem(item, true, COMANDO), ""] : [];

// ---------------------------------------------------------------------------
// O FIM
// ---------------------------------------------------------------------------

/**
 * Escreve o que ficou de fora do total.
 *
 * @param {number} recusados Quantos arquivos o motor não leu.
 * @param {Escolha["fechados"]} fechados O que não pôde ser aberto.
 * @returns {string[]} A frase, ou nada se tudo foi lido.
 */
const escreverFaltaNoTotal = (recusados, fechados) => {
  const naoLidos = recusados + fechados.length;
  if (naoLidos === 0) return [];
  // Ninguém sabe quantos arquivos há numa pasta fechada: um número seria um palpite.
  if (fechados.some(({ ehPasta }) => ehPasta)) return ["O total não inclui o que não foi lido."];
  return [
    naoLidos === 1
      ? "O total não inclui o arquivo que não foi lido."
      : `O total não inclui os ${escreverNumero(naoLidos)} arquivos que não foram lidos.`,
  ];
};

/**
 * Escreve de quantas pessoas são os dados do conjunto.
 *
 * @param {readonly ItemDeArquivo[]} itens O resultado de cada arquivo.
 * @param {ItemConjunto} conjunto O total deles.
 * @param {Escolha["fechados"]} fechados O que não pôde ser aberto.
 * @returns {string[]} As linhas, com uma em branco no fim. Vazia com um arquivo só, que já disse a
 *   conta dele, e sem nenhum achado, porque a contagem das planilhas já diz isso.
 */
const escreverTotal = (itens, conjunto, fechados) => {
  if (itens.length + fechados.length < 2 || !itens.some(temAchado)) return [];
  const lidos = itens.filter(({ tipo }) => tipo === "planilha");
  const linhas = escreverConta(lidos, conjunto);
  if (conjunto.pessoas.total !== null) {
    linhas.push(...escreverFaltaNoTotal(conjunto.recusados, fechados));
  }
  return [...linhas, ""];
};

/**
 * Escreve quantas planilhas, ou quantas versões delas, há em cada situação.
 *
 * @param {string} quantas Quantas são ao todo, como em "3 planilhas".
 * @param {readonly ItemDeArquivo[]} itens O resultado de cada uma que foi ao motor, pelo menos um.
 * @param {number} [fechadas=0] Quantas não foram: contam entre as não lidas.
 * @returns {string} A frase. A situação sem nenhuma não aparece.
 */
export const escreverSituacoes = (quantas, itens, fechadas = 0) => {
  const lidas = itens.filter(({ tipo }) => tipo === "planilha");
  const comAchado = lidas.filter(temAchado).length;
  const limpas = lidas.filter((item) => !temAchado(item) && foiLidoInteiro(item)).length;
  const emParte = lidas.length - comAchado - limpas;
  const naoLidas = itens.length - lidas.length + fechadas;
  const situacoes = [
    { numero: comAchado, frase: "com algum dos dados procurados" },
    {
      numero: limpas,
      frase: comAchado > 0 ? "sem nenhum deles" : "sem nenhum dos dados procurados",
    },
    { numero: emParte, frase: emParte === 1 ? "lida só em parte" : "lidas só em parte" },
    { numero: naoLidas, frase: naoLidas === 1 ? "não lida" : "não lidas" },
  ].filter(({ numero }) => numero > 0);

  // Todas na mesma situação: repetir a quantidade não diria nada.
  if (situacoes.length === 1) return `${quantas}, ${situacoes[0]?.frase}.`;
  const partes = situacoes.map(({ numero, frase }) => `${escreverNumero(numero)} ${frase}`);
  return `${quantas}: ${partes.join(", ")}.`;
};

/**
 * Escreve quais achados não mudam o código de saída.
 *
 * @param {readonly ItemDeArquivo[]} itens O resultado de cada arquivo ou versão.
 * @param {ReadonlySet<Tipo> | null} tipos Os que mudam o código; `null` são todos.
 * @returns {string[]} A frase, ou nada se todos mudam.
 */
export const escreverSemEfeito = (itens, tipos) => {
  const semEfeito = listarSemEfeito(itens, tipos);
  if (semEfeito.length === 0) return [];
  const nomes = enumerarTipos(semEfeito);
  const frase =
    semEfeito.length === 1
      ? "foi encontrado, mas não muda o código de saída"
      : "foram encontrados, mas não mudam o código de saída";
  return [`${nomes.charAt(0).toUpperCase()}${nomes.slice(1)} ${frase}, por causa de --tipos.`];
};

/**
 * Escreve o que ficou de fora sem ser uma falha.
 *
 * @param {ForaDaAnalise} fora Quanto há de cada coisa.
 * @param {boolean} [noHistorico=false] Se os arquivos são de um histórico, em que um TXT não
 *   pode ser indicado pelo nome.
 * @returns {string[]} A linha, ou nada se nada ficou.
 */
export const escreverFora = ({ ignorados, txt, temporarios, links }, noHistorico = false) => {
  const partes = [
    {
      quantos: ignorados.arquivos,
      um: "arquivo ignorado",
      varios: "arquivos ignorados",
    },
    { quantos: ignorados.pastas, um: "pasta ignorada", varios: "pastas ignoradas" },
    {
      quantos: txt,
      um: `arquivo TXT (${noHistorico ? "não lido num histórico" : "indique-o pelo nome para lê-lo"})`,
      varios: `arquivos TXT (${noHistorico ? "não lidos num histórico" : "indique cada um pelo nome para lê-lo"})`,
    },
    {
      quantos: temporarios,
      um: "arquivo temporário do Excel (criado com a planilha aberta)",
      varios: "arquivos temporários do Excel (criados com a planilha aberta)",
    },
    {
      quantos: links,
      um: "link simbólico (o comando não o segue)",
      varios: "links simbólicos (o comando não os segue)",
    },
  ]
    .filter(({ quantos }) => quantos > 0)
    .map(({ quantos, um, varios }) => `${escreverNumero(quantos)} ${quantos === 1 ? um : varios}`);
  return partes.length === 0 ? [] : [`Fora da análise: ${partes.join(", ")}.`];
};

/**
 * Escreve que não havia nenhuma planilha para analisar.
 *
 * @param {readonly string[]} caminhos Os caminhos indicados, como foram escritos.
 * @param {Escolha} escolha O que ficou de fora.
 * @returns {string[]} As linhas. Vazia se só houve o que não pôde ser aberto: a saída de erro já
 *   disse o que foi.
 */
export const escreverNada = (caminhos, { fechados, fora }) => {
  const linhaDeFora = escreverFora(fora);
  const { arquivos, pastas } = fora.ignorados;
  // Com algo ignorado ou fechado, talvez houvesse uma planilha ali.
  if (arquivos + pastas + fechados.length > 0) {
    return linhaDeFora.length === 0 ? [] : ["Nada foi analisado.", ...linhaDeFora];
  }
  // O ponto da pasta atual se confundiria com o do fim da frase.
  const onde = caminhos.every((caminho) => /^\.[\\/]?$/.test(caminho))
    ? "na pasta atual"
    : `em ${enumerar(caminhos.map((caminho) => escreverCaminho(caminho)))}`;
  return [`Nenhuma planilha encontrada ${onde}. Nada foi analisado.`, ...linhaDeFora];
};

/**
 * Escreve o que vem depois da última planilha.
 *
 * @param {readonly ItemDeArquivo[]} itens O resultado de cada arquivo, pelo menos um.
 * @param {ItemConjunto} conjunto O total deles.
 * @param {Escolha} escolha O que ficou de fora.
 * @param {ReadonlySet<Tipo> | null} tipos Os que mudam o código de saída; `null` são todos.
 * @returns {string[]} As linhas: o total de pessoas, a contagem, os achados que não mudam o código,
 *   o que ficou de fora e o que foi procurado.
 */
export const escreverFim = (itens, conjunto, { fechados, fora }, tipos) => [
  ...escreverTotal(itens, conjunto, fechados),
  escreverSituacoes(
    `${escreverNumero(itens.length)} ${itens.length === 1 ? "planilha" : "planilhas"}`,
    itens,
  ),
  ...escreverSemEfeito(itens, tipos),
  ...escreverFora(fora),
  ...O_QUE_FOI_PROCURADO,
];
