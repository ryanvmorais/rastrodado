/**
 * @file Monta as telas que tomam o lugar do começo da página.
 *
 * Cada tela é uma função que recebe o que há para mostrar e devolve os elementos dela, sem os pôr
 * na página. As frases vêm do `frases.js`, e o desenho, do `site.css`.
 *
 * Em todas, a faixa violeta traz a resposta, e o detalhe vem abaixo.
 */

// @ts-check

import { criar, criarBotao, criarFrase, criarNome } from "./elementos.js";
import {
  ehDeCsv,
  escreverNumero,
  fraseDaBase,
  fraseDaRecusa,
  fraseDasCoincidencias,
  fraseDasColunasSemAchado,
  fraseDasLinhas,
  fraseDasLinhasCitadas,
  fraseDasLinhasFora,
  fraseDeOnde,
  fraseDoDetalhe,
  fraseDoEfeitoDaFalta,
  fraseDoQueFazer,
  fraseDoTotal,
  fraseForaDaTabela,
  fraseSemBase,
  fraseSemNome,
  frasesDoQueFaltou,
  frasesSemPerda,
  letraDaColuna,
  lugarDaTabela,
  NOME_COM_DADO,
  nomeDoTipo,
  NUMEROS_DO_CSV,
  tituloDaFalta,
} from "./frases.js";
import { prepararNome } from "./nomes-de-fora.js";

/** @import { ColunaAnalisada, ItemPlanilha } from "../motor/analise/analisar-planilhas.js" */
/** @import { TabelaAnalisada } from "../motor/analise/analisar-planilhas.js" */
/** @import { Achado } from "../motor/analise/coluna.js" */
/** @import { MotivoDeRecusa } from "../motor/planilha/avisos.js" */
/** @import { Filho } from "./elementos.js" */
/** @import { FraseDoAviso } from "./frases.js" */

/**
 * O que os botões das telas fazem.
 *
 * @typedef {object} Acoes
 * @property {() => void} escolher Abre a janela de escolha de arquivos.
 * @property {() => void} recomecar Volta ao começo da página.
 * @property {() => void} cancelar Para a análise em curso e volta ao começo.
 * @property {() => void} repetir Analisa de novo os mesmos arquivos.
 */

// ---------------------------------------------------------------------------
// PEÇAS
// ---------------------------------------------------------------------------

/**
 * Monta a faixa de uma tela curta, que vai até o rodapé.
 *
 * @param {Filho[]} conteudo O que ela diz.
 * @returns {HTMLElement} A faixa.
 */
const montarFaixaInteira = (...conteudo) =>
  criar(
    "div",
    { class: "faixa inteira sobre-cor" },
    criar("div", { class: "mensagem trilho" }, ...conteudo),
  );

/**
 * Monta a fileira de botões do fim da faixa.
 *
 * @param {HTMLElement[]} botoes Os botões ou o link que tem a forma de um.
 * @returns {HTMLElement} A fileira.
 */
const montarBotoes = (...botoes) => criar("div", { class: "acoes" }, ...botoes);

/**
 * Mostra as frases de avisos numa caixa só.
 *
 * @param {FraseDoAviso[]} frases As frases.
 * @returns {HTMLElement | null} Um parágrafo ou, com mais de uma, uma lista; `null` sem nenhuma.
 */
const montarAvisos = (frases) => {
  const [primeira, ...outras] = frases;
  if (!primeira) return null;
  if (outras.length === 0) return criar("p", { class: "aviso" }, ...criarFrase(primeira.trechos));
  return criar(
    "ul",
    { class: "aviso varios" },
    ...frases.map(({ trechos }) => criar("li", {}, ...criarFrase(trechos))),
  );
};

/**
 * Mostra uma frase curta de apoio.
 *
 * @param {string | null} frase A frase.
 * @returns {HTMLElement | null} A frase, em letra menor; `null` se não há.
 */
const montarApoio = (frase) => (frase === null ? null : criar("span", { class: "apoio" }, frase));

/**
 * Mostra uma coluna da planilha: a letra, o nome ou por que ele não veio, e se ela está oculta.
 *
 * @param {ColunaAnalisada} coluna A coluna.
 * @returns {HTMLElement} A peça.
 */
const montarColuna = (coluna) => {
  // Um nome só de caracteres de controle fica vazio depois de preparado.
  const temNome = coluna.nome !== null && prepararNome(coluna.nome) !== "";
  return criar(
    "span",
    { class: "coluna" },
    criar(
      "span",
      { class: "letra" },
      criar("span", { class: "oculto-visual" }, "Coluna "),
      letraDaColuna(coluna.posicao),
    ),
    criar(
      "span",
      {},
      temNome ? criarNome(coluna.nome ?? "") : fraseSemNome(coluna),
      coluna.oculta ? criar("span", { class: "badge outline" }, "oculta") : null,
      montarApoio(coluna.nomeOmitido === "contem-dado" ? NOME_COM_DADO : null),
    ),
  );
};

// ---------------------------------------------------------------------------
// UMA ABA
// ---------------------------------------------------------------------------

/**
 * Monta a lista das linhas citadas que não couberam na frase, recolhida.
 *
 * @param {Achado} achado O achado.
 * @returns {HTMLElement | null} A lista; `null` se a frase já traz todas.
 */
const montarLinhasCitadas = (achado) => {
  const frase = fraseDasLinhasCitadas(achado);
  if (frase === null) return null;
  return criar(
    "details",
    { class: "linhas" },
    criar("summary", {}, "Ver as linhas"),
    criar("p", { class: "apoio" }, frase),
  );
};

/**
 * Monta a linha de um achado. A coluna com dois tipos tem duas linhas.
 *
 * @param {Achado} achado O achado.
 * @param {ColunaAnalisada} coluna A coluna dele.
 * @param {boolean} completa Se a aba foi lida até o fim.
 * @returns {HTMLElement} A linha da tabela.
 */
const montarLinha = (achado, coluna, completa) => {
  const quantos = achado.celulas + achado.emTexto;
  return criar(
    "tr",
    {},
    criar("th", { scope: "row" }, montarColuna(coluna)),
    criar("td", { class: "dado" }, nomeDoTipo(achado.tipo)),
    // No celular, o `site.css` escreve "encontrados" depois do número; a classe diz se é um só.
    criar("td", { class: quantos === 1 ? "num um" : "num" }, escreverNumero(quantos)),
    criar(
      "td",
      {},
      fraseDeOnde(achado, coluna.preenchidas, completa),
      montarApoio(fraseDoDetalhe(achado)),
      montarLinhasCitadas(achado),
    ),
    criar("td", {}, fraseDoQueFazer(achado)),
  );
};

/**
 * Monta a tabela das colunas com dado pessoal.
 *
 * @param {TabelaAnalisada} tabela A aba ou o CSV.
 * @returns {HTMLElement | null} A tabela; `null` se nenhuma coluna tem.
 */
const montarAchados = (tabela) => {
  const linhas = tabela.colunas.flatMap((coluna) =>
    coluna.achados.map((achado) => montarLinha(achado, coluna, tabela.completa)),
  );
  if (linhas.length === 0) return null;
  const daAba = ehDeCsv(tabela) ? [] : [" na ", ...criarFrase(lugarDaTabela(tabela))];
  return criar(
    "table",
    { class: "pilha" },
    criar("caption", { class: "oculto-visual" }, "Colunas com dado pessoal", ...daAba),
    criar(
      "thead",
      {},
      criar(
        "tr",
        {},
        criar("th", { scope: "col" }, "Coluna"),
        criar("th", { scope: "col" }, "Dado"),
        criar("th", { scope: "col", class: "num" }, "Quantos"),
        criar("th", { scope: "col" }, "Onde"),
        criar("th", { scope: "col" }, "O que fazer"),
      ),
    ),
    criar("tbody", {}, ...linhas),
  );
};

/**
 * Monta a lista das colunas em que nada foi achado, recolhida.
 *
 * @param {ColunaAnalisada[]} colunas As da aba.
 * @returns {HTMLElement | null} A lista; `null` se todas têm achado.
 */
const montarSemAchado = (colunas) => {
  const vazias = colunas.filter(({ achados }) => achados.length === 0);
  if (vazias.length === 0) return null;
  return criar(
    "details",
    {},
    criar("summary", {}, fraseDasColunasSemAchado(vazias.length)),
    criar(
      "ul",
      {},
      ...vazias.map((coluna) =>
        criar(
          "li",
          {},
          montarColuna(coluna),
          montarApoio(fraseDasCoincidencias(coluna.coincidencias)),
        ),
      ),
    ),
  );
};

/**
 * Monta o título de uma aba.
 *
 * @param {TabelaAnalisada} tabela A aba.
 * @returns {HTMLElement} O nome ou por que ele não veio, se ela está oculta e quantas linhas tem.
 */
const montarTituloDaAba = (tabela) => {
  const { nome, nomeOmitido, aba, oculta, totalDeLinhas } = tabela;
  const temNome = nome !== null && prepararNome(nome) !== "";
  return criar(
    "header",
    {},
    // Sem o nome, a posição diz qual é.
    criar("h2", { class: "t-bloco" }, "Aba ", temNome ? criarNome(nome) : String(aba)),
    oculta ? criar("span", { class: "badge outline" }, "oculta") : null,
    montarApoio(fraseDasLinhas(totalDeLinhas)),
    montarApoio(nomeOmitido === null ? null : NOME_COM_DADO),
  );
};

/**
 * Monta o que vem depois dos achados de uma aba.
 *
 * @param {TabelaAnalisada} tabela A aba.
 * @returns {Filho[]} Os avisos em que nada se perdeu e as colunas em que nada foi achado. O que
 *   faltou ler fica na faixa, junto do total.
 */
const montarOResto = (tabela) => [
  montarAvisos(frasesSemPerda(tabela.avisos, tabela)),
  montarSemAchado(tabela.colunas),
];

/**
 * Mostra o que há acima da tabela ou no próprio cabeçalho, que não é de nenhuma coluna.
 *
 * @param {Achado[]} achados O que há ali.
 * @returns {HTMLElement | null} O aviso; `null` se não há nada.
 */
const montarForaDaTabela = (achados) =>
  achados.length === 0
    ? null
    : criar(
        "p",
        { class: "aviso" },
        criar("b", {}, "Fora das linhas da tabela: "),
        fraseForaDaTabela(achados),
      );

/**
 * Monta o resultado de uma aba, ou da planilha inteira, num CSV.
 *
 * @param {TabelaAnalisada} tabela A aba.
 * @returns {HTMLElement} O quadro dela.
 */
const montarAba = (tabela) => {
  const { foraDosDados, colunas } = tabela;
  const citaLinhas = [...foraDosDados, ...colunas.flatMap(({ achados }) => achados)].some(
    ({ linhas }) => linhas.length > 0,
  );
  return criar(
    "section",
    { class: "aba painel" },
    ehDeCsv(tabela) ? null : montarTituloDaAba(tabela),
    montarForaDaTabela(foraDosDados),
    montarAchados(tabela),
    ehDeCsv(tabela) && citaLinhas ? criar("p", { class: "apoio" }, NUMEROS_DO_CSV) : null,
    ...montarOResto(tabela),
  );
};

/**
 * Monta as abas de um arquivo em que nada foi achado.
 *
 * @param {TabelaAnalisada[]} tabelas As abas.
 * @returns {Filho[]} Sem o quadro, se a aba é uma só e está à vista: a faixa já respondeu por ela.
 *   Com mais de uma, ou com uma oculta, o título do quadro diz qual é.
 */
const montarAbasSemAchado = (tabelas) => {
  const [unica, ...outras] = tabelas;
  return unica && !unica.oculta && outras.length === 0
    ? montarOResto(unica)
    : tabelas.map(montarAba);
};

// ---------------------------------------------------------------------------
// A RESPOSTA
// ---------------------------------------------------------------------------

// Sem isto, "nenhum encontrado" pareceria dizer que a planilha não tem dado pessoal.
const NAO_PROCURADOS =
  "Nome, endereço, data de nascimento, RG, cartão, dado de saúde e outros não são procurados. Uma planilha sem achados ainda pode ter dado pessoal.";

/**
 * Monta a caixa do que faltou ler. Ela fica na faixa, junto do total que muda por causa disso.
 *
 * @param {ItemPlanilha} item O resultado.
 * @param {FraseDoAviso[]} faltas O que faltou.
 * @param {boolean} achou Se há algum achado no arquivo.
 * @returns {HTMLElement | null} A caixa; `null` se ele foi lido inteiro.
 */
const montarFalta = (item, faltas, achou) => {
  const [primeira, ...outras] = faltas;
  if (!primeira) return null;
  const efeito = fraseDoEfeitoDaFalta(item, achou);
  return criar(
    "section",
    { class: "falta" },
    criar("h2", { class: "t-bloco" }, tituloDaFalta(item)),
    outras.length === 0
      ? criar("p", {}, ...criarFrase(primeira.trechos))
      : criar("ul", {}, ...faltas.map(({ trechos }) => criar("li", {}, ...criarFrase(trechos)))),
    efeito === null ? null : criar("p", {}, efeito),
  );
};

/**
 * Monta a resposta: de quantas pessoas são os dados ou por que não há um número.
 *
 * @param {ItemPlanilha} item O resultado.
 * @param {Achado[]} achados Todos os do arquivo.
 * @param {boolean} inteiro Se ele foi lido inteiro.
 * @returns {HTMLElement[]} O título e a frase que o explica.
 */
const montarConta = ({ pessoas: { base, total } }, achados, inteiro) => {
  if (base !== null && total !== null) {
    const comoFoi = fraseDaBase(base, total);
    return [
      criar("h1", {}, fraseDoTotal(total)),
      criar("p", { class: "abre" }, `${comoFoi.charAt(0).toUpperCase()}${comoFoi.slice(1)}.`),
    ];
  }
  if (achados.length > 0) {
    return [
      criar("h1", {}, "Não há como contar as pessoas"),
      criar("p", { class: "abre" }, fraseSemBase(achados.map(({ tipo }) => tipo))),
    ];
  }
  return [
    criar(
      "h1",
      {},
      "Nenhum CPF, CNPJ, ",
      criar("span", { class: "junto" }, "e-mail"),
      ` ou telefone ${inteiro ? "encontrado" : "na parte lida"}`,
    ),
    criar("p", { class: "abre" }, "São os quatro dados que a página procura."),
  ];
};

// ---------------------------------------------------------------------------
// AS TELAS
// ---------------------------------------------------------------------------

/**
 * Monta a tela de um arquivo em análise. Não há medida do andamento: a barra só se move.
 *
 * @param {string} nome O nome do arquivo.
 * @param {Acoes} acoes O que os botões fazem.
 * @returns {HTMLElement[]} A tela.
 */
export const telaDaEspera = (nome, acoes) => [
  montarFaixaInteira(
    criar("h1", {}, "Analisando 1 arquivo"),
    criar(
      "div",
      { class: "espera" },
      criar("p", { class: "abre" }, "Lendo ", criarNome(nome)),
      criar("progress", { "aria-label": "Análise em andamento" }),
    ),
    montarBotoes(criarBotao("Cancelar", acoes.cancelar, "outline")),
  ),
];

/**
 * Monta a tela do resultado de uma planilha.
 *
 * @param {string} nome O nome do arquivo.
 * @param {ItemPlanilha} item O que o motor disse dele.
 * @param {Acoes} acoes O que os botões fazem.
 * @returns {HTMLElement[]} A tela: a resposta na faixa e, abaixo, cada aba.
 */
export const telaDoResultado = (nome, item, acoes) => {
  const achados = item.tabelas.flatMap(({ foraDosDados, colunas }) => [
    ...foraDosDados,
    ...colunas.flatMap((coluna) => coluna.achados),
  ]);
  const fora = fraseDasLinhasFora(item.pessoas);
  const nada = achados.length === 0;
  const faltas = frasesDoQueFaltou(item);
  return [
    criar(
      "div",
      { class: "faixa sobre-cor" },
      criar(
        "div",
        { class: `${nada ? "mensagem" : "resposta"} trilho` },
        criar("p", {}, criarNome(nome)),
        ...montarConta(item, achados, faltas.length === 0),
        fora === null ? null : criar("p", {}, fora),
        montarFalta(item, faltas, !nada),
        montarBotoes(
          criarBotao("Copiar resumo", null),
          criarBotao("Analisar outros", acoes.recomecar, "outline"),
        ),
      ),
    ),
    criar(
      "div",
      { class: "corpo trilho" },
      nada ? criar("p", { class: "aviso" }, NAO_PROCURADOS) : null,
      ...(nada ? montarAbasSemAchado(item.tabelas) : item.tabelas.map(montarAba)),
      montarAvisos(frasesSemPerda(item.avisos, null)),
    ),
  ];
};

/**
 * Monta a tela de um arquivo que não foi lido.
 *
 * @param {string} nome O nome do arquivo.
 * @param {MotivoDeRecusa} motivo O motivo do motor.
 * @param {Acoes} acoes O que os botões fazem.
 * @returns {HTMLElement[]} A tela.
 */
export const telaDaRecusa = (nome, motivo, acoes) => {
  const frase = fraseDaRecusa(motivo);
  return [
    montarFaixaInteira(
      criar("h1", {}, criarNome(nome), " não foi lido"),
      criar("p", {}, frase.motivo),
      criar("p", {}, frase.oQueFazer),
      montarBotoes(criarBotao("Escolher outra planilha", acoes.escolher)),
    ),
  ];
};

/**
 * Monta a tela de uma análise que parou no meio.
 *
 * @param {string} nome O nome do arquivo.
 * @param {Acoes} acoes O que os botões fazem.
 * @param {HTMLElement | null} recarregar O link que recarrega a página, se não há como tentar de
 *   novo; `null` se há. Ele vem pronto do HTML, porque nenhum link nasce no código (ADR-6).
 * @returns {HTMLElement[]} A tela, sem nada do que já tinha sido lido.
 */
export const telaDaFalha = (nome, acoes, recarregar) => [
  montarFaixaInteira(
    criar("h1", {}, "A análise não terminou"),
    criar(
      "p",
      {},
      "O navegador parou a leitura de ",
      criarNome(nome),
      " antes do fim. O que já tinha sido lido não é mostrado, porque estaria incompleto.",
    ),
    criar(
      "p",
      {},
      recarregar
        ? "Recarregue a página para analisar outra planilha."
        : "Feche outras abas e tente de novo. Numa planilha muito grande, use o computador.",
    ),
    recarregar
      ? montarBotoes(recarregar)
      : montarBotoes(
          criarBotao("Tentar de novo", acoes.repetir),
          criarBotao("Escolher outra planilha", acoes.escolher, "outline"),
        ),
  ),
];
