/**
 * @file Escreve o texto de "Copiar resumo".
 *
 * Sai dos mesmos itens e das mesmas frases da tela, e não toca nela. Ele vai para um e-mail ou um
 * chamado: nenhum valor da planilha está nos itens, e o nome de um arquivo que traga um dado dá
 * lugar à posição.
 */

// @ts-check

import { nomeDaAba } from "../motor/analise/nomes.js";
import {
  ehDeCsv,
  escreverNumero,
  foiTudoLido,
  fraseDaBase,
  fraseDaRecusa,
  fraseDasLinhasFora,
  fraseDeOnde,
  fraseDoArquivo,
  fraseDoTotal,
  fraseSemBase,
  fraseSemNome,
  frasesDoQueFaltou,
  frasesSemPerda,
  juntarAchados,
  letraDaColuna,
  listarForaDaTabela,
  lugarDaTabela,
  nomeDoTipo,
  QUEM_SE_REPETE,
  SEM_COMO_CONTAR,
} from "./frases.js";
import { prepararNome } from "./nomes-de-fora.js";

/** @import { ColunaAnalisada, ItemConjunto } from "../motor/analise/analisar-planilhas.js" */
/** @import { ItemDeArquivo, TabelaAnalisada } from "../motor/analise/analisar-planilhas.js" */
/** @import { Trecho } from "./frases.js" */

// ---------------------------------------------------------------------------
// OS NOMES
// ---------------------------------------------------------------------------

/**
 * Escreve o nome de um arquivo.
 *
 * O motor já decidiu os das abas e os das colunas. O do arquivo, ele não conhece.
 *
 * @param {string} nome O nome, como veio.
 * @param {number} posicao A posição na lista, a partir de 1.
 * @returns {string} O nome, ou a posição se ele traz um dado ou não tem nada que apareça.
 */
const escreverArquivo = (nome, posicao) => {
  if (nomeDaAba(nome).nomeOmitido !== null) {
    return `arquivo ${posicao} (nome omitido, porque contém um dos dados procurados)`;
  }
  return prepararNome(nome) || `arquivo ${posicao}`;
};

/**
 * Junta os pedaços de uma frase.
 *
 * @param {Trecho[]} trechos A frase. O nome da aba já vem preparado do `frases.js`.
 * @returns {string} A frase inteira.
 */
const juntarTrechos = (trechos) =>
  trechos.map((trecho) => (typeof trecho === "string" ? trecho : trecho.nome)).join("");

/**
 * Escreve o nome de uma coluna.
 *
 * @param {ColunaAnalisada} coluna A coluna.
 * @returns {string} O nome ou por que ele não veio, e se ela está oculta: é a que passa
 *   despercebida a quem envia a planilha.
 */
const escreverColuna = (coluna) =>
  `${prepararNome(coluna.nome ?? "") || fraseSemNome(coluna)}${coluna.oculta ? ", oculta" : ""}`;

// ---------------------------------------------------------------------------
// AS PARTES DO TEXTO
// ---------------------------------------------------------------------------

/**
 * Escreve de quantas pessoas são os dados, ou por que não há um número.
 *
 * @param {readonly ItemDeArquivo[]} itens O resultado de cada arquivo.
 * @param {ItemConjunto} conjunto O total deles.
 * @returns {string[]} As linhas.
 */
const escreverConta = (itens, { pessoas }) => {
  const { base, total } = pessoas;
  if (base !== null && total !== null) {
    const linhas = [`${fraseDoTotal(total)}, ${fraseDaBase(base, total)}.`];
    const fora = fraseDasLinhasFora(pessoas);
    if (fora !== null) linhas.push(fora);
    if (itens.length > 1) linhas.push(QUEM_SE_REPETE);
    return linhas;
  }
  const tipos = itens
    .flatMap((item) => (item.tipo === "planilha" ? juntarAchados(item) : []))
    .map(({ tipo }) => tipo);
  if (tipos.length > 0) return [`${SEM_COMO_CONTAR}. ${fraseSemBase(tipos)}`];
  const onde = foiTudoLido(itens) ? "encontrado" : "na parte lida";
  return [`Nenhum CPF, CNPJ, e-mail ou telefone ${onde}.`];
};

/**
 * Escreve o que há numa aba.
 *
 * @param {TabelaAnalisada} tabela A aba ou o CSV.
 * @returns {string[]} As linhas. Cada uma diz a aba, porque pode ser copiada dali sozinha.
 */
const escreverAba = (tabela) => {
  const { foraDosDados, colunas, avisos, completa, oculta } = tabela;
  const aba = ehDeCsv(tabela)
    ? null
    : `${juntarTrechos(lugarDaTabela(tabela))}${oculta ? " (oculta)" : ""}`;
  const antes = aba === null ? "" : `${aba}, `;
  const depois = aba === null ? "" : `, ${aba}`;
  const linhas = colunas.flatMap((coluna) => {
    const lugar = `${antes}coluna ${letraDaColuna(coluna.posicao)} (${escreverColuna(coluna)})`;
    return coluna.achados.map((achado) => {
      const quantos = escreverNumero(achado.celulas + achado.emTexto);
      const onde = fraseDeOnde(achado, coluna.preenchidas, completa);
      return `- ${lugar}: ${quantos} de ${nomeDoTipo(achado.tipo)}. ${onde}.`;
    });
  });
  if (foraDosDados.length > 0) {
    linhas.unshift(`- Fora das linhas da tabela${depois}: ${listarForaDaTabela(foraDosDados)}`);
  }
  for (const { trechos } of frasesSemPerda(avisos, tabela)) {
    linhas.push(`- Aviso${depois}: ${juntarTrechos(trechos)}`);
  }
  return linhas;
};

/**
 * Escreve o que há num arquivo.
 *
 * @param {ItemDeArquivo} item O resultado dele.
 * @param {boolean} entreOutros Se há mais arquivos: com um só, a conta dele já é a do começo.
 * @returns {string[]} As linhas, sem a do nome.
 */
const escreverItem = (item, entreOutros) => {
  if (item.tipo === "recusa") {
    const { motivo, oQueFazer } = fraseDaRecusa(item.motivo);
    return [`Não foi lido. ${motivo} ${oQueFazer}`];
  }
  return [
    ...frasesDoQueFaltou(item).map(({ trechos }) => `- Faltou ler: ${juntarTrechos(trechos)}`),
    ...(entreOutros || juntarAchados(item).length === 0 ? [`- ${fraseDoArquivo(item)}`] : []),
    ...item.tabelas.flatMap(escreverAba),
    ...frasesSemPerda(item.avisos, null).map(({ trechos }) => `- Aviso: ${juntarTrechos(trechos)}`),
  ];
};

// ---------------------------------------------------------------------------
// O RESUMO
// ---------------------------------------------------------------------------

/**
 * Escreve o resumo de uma análise.
 *
 * @param {readonly string[]} nomes Os nomes dos arquivos, na ordem.
 * @param {readonly ItemDeArquivo[]} itens O resultado de cada um, na mesma ordem; pelo menos um foi
 *   lido.
 * @param {ItemConjunto} conjunto O total deles.
 * @param {boolean} [exemplo=false] Se é a planilha de exemplo: longe da página, só o título diz que
 *   ela não é de verdade.
 * @returns {string} O texto, com uma linha em branco entre as partes.
 */
export const escreverResumo = (nomes, itens, conjunto, exemplo = false) =>
  [
    `Rastrodado: resumo da análise${exemplo ? " de uma planilha de exemplo" : ""}`,
    "",
    ...escreverConta(itens, conjunto),
    ...itens.flatMap((item, i) => [
      "",
      escreverArquivo(nomes[i] ?? "", i + 1),
      ...escreverItem(item, itens.length > 1),
    ]),
    "",
    "Procurados: CPF, CNPJ, e-mail e telefone.",
    "Nomes, endereços, datas de nascimento e outros dados não são procurados.",
  ].join("\n");
