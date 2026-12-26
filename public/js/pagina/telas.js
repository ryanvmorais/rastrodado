/**
 * @file Monta as telas que tomam o lugar do começo da página.
 *
 * Cada tela é uma função que recebe o que há para mostrar e devolve os elementos dela, sem os pôr
 * na página. As frases vêm do `frases.js`, e o desenho, do `site.css`.
 *
 * Em todas, a faixa violeta traz a resposta, e o detalhe vem abaixo.
 */

// @ts-check

import {
  ehDeCsv,
  enumerarTipos,
  escreverNumero,
  foiTudoLido,
  fraseDaBase,
  fraseDaRecusa,
  fraseDasCoincidencias,
  fraseDasColunasSemAchado,
  fraseDasLinhas,
  fraseDasLinhasCitadas,
  fraseDasLinhasFora,
  fraseDaLeitura,
  fraseDeOnde,
  fraseDoArquivo,
  fraseDoConjunto,
  fraseDoDetalhe,
  fraseDoEfeitoDaFalta,
  fraseDoQueFazer,
  fraseDoTotal,
  fraseForaDaTabela,
  fraseSemBase,
  fraseSemNome,
  frasesDoQueFaltou,
  frasesSemPerda,
  juntarAchados,
  letraDaColuna,
  lugarDaTabela,
  NOME_COM_DADO,
  nomeDoTipo,
  NUMEROS_DO_CSV,
  SEM_COMO_CONTAR,
  tituloDaFalta,
} from "../textos/frases.js";
import { prepararNome } from "../textos/nomes-de-fora.js";
import {
  EFEITO_DOS_NAO_LIDOS,
  FONTE,
  PERGUNTA_DA_DESCRICAO,
  PERGUNTA_DOS_TIPOS,
  PERGUNTA_DOS_TITULARES,
  QUEM_SAO_OS_TITULARES,
  REGISTRO_INTERNO,
  RESTO_DO_FORMULARIO,
  TITULO_DA_FALTA,
  TITULO_DOS_NAO_LIDOS,
} from "./comunicacao.js";
import { criar, criarBotao, criarFrase, criarNome } from "./elementos.js";

/** @import { ColunaAnalisada, ItemPlanilha } from "../motor/analise/analisar-planilhas.js" */
/** @import { ItemConjunto, ItemDeArquivo } from "../motor/analise/analisar-planilhas.js" */
/** @import { TabelaAnalisada } from "../motor/analise/analisar-planilhas.js" */
/** @import { Achado } from "../motor/analise/coluna.js" */
/** @import { MotivoDeRecusa } from "../motor/planilha/avisos.js" */
/** @import { FraseDoAviso, Trecho } from "../textos/frases.js" */
/** @import { Conteudo, Falta, Opcao, TipoDescrito, Titulares } from "./comunicacao.js" */
/** @import { Filho } from "./elementos.js" */

/**
 * O nível de um título: o da aba desce um quando o arquivo dela tem o seu.
 *
 * @typedef {"h2" | "h3"} Nivel
 */

/**
 * O que os botões das telas fazem.
 *
 * @typedef {object} Acoes
 * @property {() => void} escolher Abre a janela de escolha de arquivos.
 * @property {() => void} recomecar Volta ao começo da página.
 * @property {() => void} cancelar Para a análise em curso e volta ao começo.
 * @property {() => void} repetir Analisa de novo os mesmos arquivos.
 */

/**
 * O que fazem os da tela de um resultado: só ali há um resumo para copiar.
 *
 * @typedef {Acoes & { copiar: () => void }} AcoesDoResultado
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
 * Separa dois textos vizinhos para quem usa leitor de tela. Na tela, o que os separa é o espaço
 * entre as caixas, e o leitor leria os dois colados. O espaço é sem quebra porque o navegador
 * descarta um comum na ponta do texto.
 *
 * @param {"," | "."} sinal O que vem entre eles.
 * @returns {HTMLElement} O sinal e o espaço, fora da vista.
 */
const separar = (sinal) => criar("span", { class: "oculto-visual" }, `${sinal}\xa0`);

/**
 * Mostra uma frase curta de apoio.
 *
 * @param {string | null} frase A frase.
 * @param {boolean} [depoisDeTexto=true] Se há um texto logo antes, de que ela precisa ser separada.
 * @returns {HTMLElement | null} A frase, em letra menor; `null` se não há.
 */
const montarApoio = (frase, depoisDeTexto = true) =>
  frase === null
    ? null
    : criar("span", { class: "apoio" }, depoisDeTexto ? separar(".") : null, frase);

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
      criar("span", { class: "oculto-visual" }, "Coluna\xa0"),
      letraDaColuna(coluna.posicao),
      separar(","),
    ),
    criar(
      "span",
      {},
      temNome ? criarNome(coluna.nome ?? "") : fraseSemNome(coluna),
      coluna.oculta ? criar("span", { class: "badge outline" }, separar(","), "oculta") : null,
      montarApoio(coluna.nomeOmitido === "contem-dado" ? NOME_COM_DADO : null),
    ),
  );
};

/**
 * Começa com maiúscula a frase que, em outro lugar, continua uma linha.
 *
 * @param {string} frase A frase.
 * @returns {string} A mesma, para uma linha só dela.
 */
const comecarComMaiuscula = (frase) => `${frase.charAt(0).toUpperCase()}${frase.slice(1)}`;

// ---------------------------------------------------------------------------
// AOS POUCOS
// ---------------------------------------------------------------------------

// Uma aba pode ter 16.384 colunas. Montadas de uma vez, a página ficaria parada por segundos.
const LINHAS_POR_BLOCO = 200;

/**
 * Um lugar que ainda recebe linhas.
 *
 * @typedef {object} Pendente
 * @property {HTMLElement} lugar Onde elas entram.
 * @property {() => boolean} montarBloco Põe ali o bloco seguinte e diz se ainda falta algum.
 */

/** @type {Pendente[]} */
let pendentes = [];

/**
 * Monta um bloco e deixa o seguinte para o próximo quadro. É um por quadro na página inteira, e não
 * um por tabela: com muitas abas, todas juntas a parariam de novo.
 *
 * @returns {void}
 */
const montarPendente = () => {
  // O que saiu da página não é mais montado: a tela é outra.
  pendentes = pendentes.filter(({ lugar }) => lugar.isConnected);
  const [primeiro] = pendentes;
  if (!primeiro) return;
  if (!primeiro.montarBloco()) pendentes.shift();
  if (pendentes.length > 0) requestAnimationFrame(montarPendente);
};

/**
 * Enche uma tabela ou uma lista em blocos. O primeiro entra na hora, e os outros, um por quadro,
 * enquanto ela estiver na página.
 *
 * @template Item
 * @param {HTMLElement} lugar Onde as linhas entram.
 * @param {Item[]} itens O que cada linha mostra.
 * @param {(bloco: Item[]) => HTMLElement[]} montar Monta as linhas de um bloco deles.
 * @returns {void}
 */
const encherAosPoucos = (lugar, itens, montar) => {
  let proximo = 0;
  /** @returns {boolean} Se ainda falta alguma linha. */
  const montarBloco = () => {
    lugar.append(...montar(itens.slice(proximo, proximo + LINHAS_POR_BLOCO)));
    proximo += LINHAS_POR_BLOCO;
    return proximo < itens.length;
  };
  if (!montarBloco()) return;
  // O `site.css` dá a ela um leiaute que o navegador não refaz inteiro a cada bloco.
  lugar.classList.add("longa");
  pendentes.push({ lugar, montarBloco });
  // Com outro na fila, o quadro seguinte já está pedido.
  if (pendentes.length === 1) requestAnimationFrame(montarPendente);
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
  const achados = tabela.colunas.flatMap((coluna) =>
    coluna.achados.map((achado) => ({ achado, coluna })),
  );
  if (achados.length === 0) return null;
  const daAba = ehDeCsv(tabela) ? [] : [" na ", ...criarFrase(lugarDaTabela(tabela))];
  const pronta = criar(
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
  );
  // Um `tbody` por bloco: o `site.css` isola cada um, e o que já está pronto não é medido de novo.
  encherAosPoucos(pronta, achados, (bloco) => [
    criar(
      "tbody",
      {},
      ...bloco.map(({ achado, coluna }) => montarLinha(achado, coluna, tabela.completa)),
    ),
  ]);
  return pronta;
};

/**
 * Monta a lista das colunas em que nada foi achado, recolhida. Ela só é preenchida quando a pessoa
 * a abre: podem ser milhares, e a tela não espera por elas.
 *
 * @param {ColunaAnalisada[]} colunas As da aba.
 * @returns {HTMLElement | null} A lista; `null` se todas têm achado.
 */
const montarSemAchado = (colunas) => {
  const vazias = colunas.filter(({ achados }) => achados.length === 0);
  if (vazias.length === 0) return null;
  const lista = criar("ul", {});
  const recolhida = criar(
    "details",
    {},
    criar("summary", {}, fraseDasColunasSemAchado(vazias.length)),
    lista,
  );
  // Uma vez só: fechar e abrir de novo não a repete.
  recolhida.addEventListener(
    "toggle",
    () =>
      encherAosPoucos(lista, vazias, (bloco) =>
        bloco.map((coluna) =>
          criar(
            "li",
            {},
            montarColuna(coluna),
            montarApoio(fraseDasCoincidencias(coluna.coincidencias)),
          ),
        ),
      ),
    { once: true },
  );
  return recolhida;
};

/**
 * Monta o título de uma aba.
 *
 * @param {TabelaAnalisada} tabela A aba.
 * @param {Nivel} nivel O nível do título.
 * @returns {HTMLElement} O nome ou por que ele não veio, se ela está oculta e quantas linhas tem.
 */
const montarTituloDaAba = (tabela, nivel) => {
  const { nome, nomeOmitido, aba, oculta, totalDeLinhas } = tabela;
  const temNome = nome !== null && prepararNome(nome) !== "";
  return criar(
    "header",
    {},
    // Sem o nome, a posição diz qual é.
    criar(nivel, { class: "t-bloco" }, "Aba ", temNome ? criarNome(nome) : String(aba)),
    oculta ? criar("span", { class: "badge outline" }, "oculta") : null,
    montarApoio(fraseDasLinhas(totalDeLinhas), oculta),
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
 * @param {Nivel} nivel O nível do título dela.
 * @returns {HTMLElement} O quadro dela.
 */
const montarAba = (tabela, nivel) => {
  const { foraDosDados, colunas } = tabela;
  const citaLinhas = [...foraDosDados, ...colunas.flatMap(({ achados }) => achados)].some(
    ({ linhas }) => linhas.length > 0,
  );
  return criar(
    "section",
    { class: "aba painel" },
    ehDeCsv(tabela) ? null : montarTituloDaAba(tabela, nivel),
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
    : tabelas.map((tabela) => montarAba(tabela, "h2"));
};

// ---------------------------------------------------------------------------
// A RESPOSTA
// ---------------------------------------------------------------------------

// Sem isto, "nenhum encontrado" pareceria dizer que a planilha não tem dado pessoal.
const NAO_PROCURADOS =
  "Nome, endereço, data de nascimento, RG, cartão, dado de saúde e outros não são procurados. Uma planilha sem achados ainda pode ter dado pessoal.";

/**
 * Monta a caixa do que faltou ler. Ela fica junto do total que muda por causa disso: na faixa ou,
 * com vários arquivos, no começo da seção de cada um.
 *
 * @param {ItemPlanilha} item O resultado.
 * @param {Nivel} nivel O nível do título: o `h3` é o do arquivo que está entre outros.
 * @returns {HTMLElement | null} A caixa; `null` se ele foi lido inteiro.
 */
const montarFalta = (item, nivel) => {
  const faltas = frasesDoQueFaltou(item);
  const [primeira, ...outras] = faltas;
  if (!primeira) return null;
  const efeito = fraseDoEfeitoDaFalta(item, juntarAchados(item).length > 0, nivel === "h3");
  return criar(
    "section",
    { class: "falta" },
    criar(nivel, { class: "t-bloco" }, tituloDaFalta(item)),
    outras.length === 0
      ? criar("p", {}, ...criarFrase(primeira.trechos))
      : criar("ul", {}, ...faltas.map(({ trechos }) => criar("li", {}, ...criarFrase(trechos)))),
    efeito === null ? null : criar("p", {}, efeito),
  );
};

/**
 * Monta a resposta: de quantas pessoas são os dados ou por que não há um número.
 *
 * @param {Pick<ItemPlanilha, "pessoas">} item O resultado do arquivo ou do conjunto.
 * @param {Achado[]} achados Todos os dele.
 * @param {boolean} inteiro Se tudo foi lido.
 * @returns {HTMLElement[]} O título e a frase que o explica.
 */
const montarConta = ({ pessoas: { base, total } }, achados, inteiro) => {
  if (base !== null && total !== null) {
    return [
      criar("h1", {}, fraseDoTotal(total)),
      criar("p", { class: "abre" }, `${comecarComMaiuscula(fraseDaBase(base, total))}.`),
    ];
  }
  if (achados.length > 0) {
    return [
      criar("h1", {}, SEM_COMO_CONTAR),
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

/**
 * Monta os botões de quem já tem um resultado.
 *
 * @param {AcoesDoResultado} acoes O que eles fazem.
 * @returns {HTMLElement} A fileira.
 */
const montarBotoesDoResultado = (acoes) =>
  montarBotoes(
    criarBotao("Copiar resumo", acoes.copiar),
    criarBotao("Analisar outros", acoes.recomecar, "outline"),
  );

/**
 * O que a página responde a uma cópia, conforme o texto. O leitor de tela ouve o mesmo.
 *
 * @typedef {object} RespostaDaCopia
 * @property {string} copiado A confirmação.
 * @property {string} recusado O que vem antes do campo, se o navegador não deixou copiar.
 * @property {string} id O `id` do campo: os de dois textos podem estar na página ao mesmo tempo.
 */

const COPIA_RECUSADA = "O navegador não deixou copiar. Selecione o texto e copie:";

/** @type {Readonly<RespostaDaCopia>} */
export const COPIA_DO_RESUMO = {
  copiado: "Resumo copiado",
  recusado: COPIA_RECUSADA,
  id: "texto-do-resumo",
};

/** @type {Readonly<RespostaDaCopia>} */
export const COPIA_DA_COMUNICACAO = {
  copiado: "Texto de apoio copiado",
  recusado: COPIA_RECUSADA,
  id: "texto-da-comunicacao",
};

/**
 * Monta a resposta a uma cópia, que fica na fileira dos botões.
 *
 * @param {string | null} texto O texto, para ser copiado à mão; `null` se o navegador já o copiou.
 * @param {RespostaDaCopia} resposta As frases e o `id` do campo.
 * @returns {HTMLElement} A confirmação ou o campo com o texto.
 */
export const montarCopia = (texto, { copiado, recusado, id }) => {
  if (texto === null) return criar("span", { class: "copia" }, copiado);
  const campo = criar("textarea", {});
  campo.id = id;
  campo.readOnly = true;
  campo.value = texto;
  const rotulo = criar("label", {}, recusado);
  rotulo.htmlFor = campo.id;
  return criar("div", { class: "copia" }, rotulo, campo);
};

// ---------------------------------------------------------------------------
// O APOIO À COMUNICAÇÃO DE INCIDENTE
// O que ele diz vem do `comunicacao.js`, de que sai também o texto copiado: aqui, só a forma.
// ---------------------------------------------------------------------------

/**
 * Monta a resposta a uma pergunta do formulário.
 *
 * @param {string} pergunta A pergunta, como nele.
 * @param {Filho[]} resposta O que a planilha responde.
 * @returns {HTMLElement} O campo.
 */
const montarCampo = (pergunta, ...resposta) =>
  criar("div", { class: "campo" }, criar("h4", { class: "do-formulario" }, pergunta), ...resposta);

/**
 * Monta a lista das opções a marcar.
 *
 * @param {Opcao[]} opcoes As opções.
 * @returns {HTMLElement | null} A lista, em que cada uma já aparece marcada; `null` sem nenhuma.
 */
const montarOpcoes = (opcoes) =>
  opcoes.length === 0
    ? null
    : criar(
        "ul",
        { class: "marcar" },
        ...opcoes.map(({ rotulo, tipos }) =>
          criar(
            "li",
            {},
            // O quadrado marcado é só desenho: o leitor de tela precisa da palavra.
            criar("span", { class: "oculto-visual" }, "Marque:\xa0"),
            criar("b", {}, rotulo),
            ` (${enumerarTipos(tipos)})`,
          ),
        ),
      );

/**
 * Monta um tipo achado, com todos os lugares dele.
 *
 * @param {TipoDescrito} descrito O tipo.
 * @returns {HTMLElement} O item da lista. Os lugares podem ser milhares e entram em blocos.
 */
const montarDescrito = ({ tipo, quantos, lugares }) => {
  const lista = criar("ul", {});
  encherAosPoucos(lista, lugares, (bloco) =>
    bloco.map((lugar) => criar("li", {}, ...criarFrase(lugar))),
  );
  return criar(
    "li",
    {},
    criar("b", {}, nomeDoTipo(tipo)),
    `, ${escreverNumero(quantos)} no total`,
    lista,
  );
};

/**
 * Monta o total de titulares.
 *
 * @param {Titulares} titulares A resposta.
 * @returns {HTMLElement[]} O total e, abaixo, como ele foi contado ou por que não há um.
 */
const montarTitulares = ({ total, contagem, linhasFora }) => [
  criar("p", { class: "valor" }, total),
  criar(
    "p",
    {},
    [comecarComMaiuscula(contagem), QUEM_SAO_OS_TITULARES, linhasFora]
      .filter((frase) => frase !== null)
      .join(" "),
  ),
];

/**
 * Monta o que faltou ler.
 *
 * @param {Trecho[][]} naoLidos Cada parte.
 * @returns {HTMLElement | null} O campo; `null` se tudo foi lido.
 */
const montarNaoLidos = (naoLidos) =>
  naoLidos.length === 0
    ? null
    : montarCampo(
        TITULO_DOS_NAO_LIDOS,
        criar("ul", {}, ...naoLidos.map((trechos) => criar("li", {}, ...criarFrase(trechos)))),
        criar("p", {}, EFEITO_DOS_NAO_LIDOS),
      );

/**
 * Monta o lado do que a planilha responde.
 *
 * @param {Conteudo} conteudo O que o apoio diz.
 * @returns {HTMLElement} A seção, na ordem do formulário.
 */
const montarRespostas = (conteudo) =>
  criar(
    "section",
    { class: "respostas" },
    criar("h3", { class: "t-bloco" }, conteudo.tituloDasRespostas),
    montarCampo(
      PERGUNTA_DOS_TIPOS,
      montarOpcoes(conteudo.opcoes),
      criar("p", {}, conteudo.notaDasOpcoes),
    ),
    montarCampo(
      PERGUNTA_DA_DESCRICAO,
      criar("ul", { class: "descricao" }, ...conteudo.descricao.map(montarDescrito)),
      ...conteudo.notasDaDescricao.map((nota) => criar("p", {}, nota)),
    ),
    montarCampo(PERGUNTA_DOS_TITULARES, ...montarTitulares(conteudo.titulares)),
    montarNaoLidos(conteudo.naoLidos),
  );

/**
 * Monta o lado do que a planilha não responde.
 *
 * @param {Falta[]} falta As perguntas que ficam com a pessoa.
 * @returns {HTMLElement} A seção.
 */
const montarPendencias = (falta) =>
  criar(
    "section",
    { class: "pendencias" },
    criar("h3", { class: "t-bloco" }, TITULO_DA_FALTA),
    criar(
      "ul",
      {},
      ...falta.map(({ pergunta, ajuda }) =>
        criar("li", {}, criar("b", {}, pergunta), criar("span", {}, ajuda)),
      ),
    ),
    criar("p", {}, RESTO_DO_FORMULARIO),
  );

/**
 * Monta a lista que abre com o apoio à comunicação de incidente. O que há dentro dela só é montado
 * quando a pessoa a abre: a maioria não vai precisar dele (ADR-3 da spec 006).
 *
 * @param {Conteudo} conteudo O que o apoio diz.
 * @param {HTMLAnchorElement} link O da página da ANPD, que vem pronto do HTML.
 * @param {(botoes: HTMLElement) => void} aoCopiar O que "Copiar texto de apoio" faz; recebe a
 *   fileira em que a resposta aparece.
 * @returns {HTMLElement} A lista, fechada.
 */
export const montarListaDaComunicacao = (conteudo, link, aoCopiar) => {
  const umSo = conteudo.arquivos.length === 1;
  const ficha = criar("div", { class: "ficha" });
  const lista = criar(
    "details",
    { class: "apoio-anpd" },
    criar(
      "summary",
      {},
      criar(
        "span",
        {},
        criar(
          "h2",
          { class: "t-bloco" },
          `Houve um incidente com ${umSo ? "este arquivo" : "estes arquivos"}?`,
        ),
        // O título já termina com um sinal: aqui falta só o espaço.
        criar("span", { class: "oculto-visual" }, "\xa0"),
        criar(
          "span",
          { class: "convite" },
          `Se ${umSo ? "ele vazou ou foi" : "eles vazaram ou foram"} para a pessoa errada, veja o que responder no formulário da ANPD.`,
        ),
      ),
    ),
    ficha,
  );
  // Uma vez só: fechar e abrir de novo mantém a resposta à cópia.
  lista.addEventListener(
    "toggle",
    () => {
      const botoes = montarBotoes(
        criarBotao("Copiar texto de apoio", () => aoCopiar(botoes)),
        link,
      );
      ficha.append(
        criar("p", {}, conteudo.ressalva),
        botoes,
        criar(
          "div",
          { class: "colunas" },
          montarRespostas(conteudo),
          montarPendencias(conteudo.falta),
        ),
        criar("div", { class: "pe" }, criar("p", {}, REGISTRO_INTERNO), criar("p", {}, FONTE)),
      );
    },
    { once: true },
  );
  return lista;
};

// ---------------------------------------------------------------------------
// AS TELAS DE UM ARQUIVO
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
      criar("p", { class: "abre" }, ...criarFrase(fraseDaLeitura([nome], 0))),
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
 * @param {AcoesDoResultado} acoes O que os botões fazem.
 * @param {HTMLElement | null} comunicacao A lista do `montarListaDaComunicacao`; `null` se nada
 *   foi achado.
 * @param {boolean} [exemplo=false] Se é a planilha de exemplo, que a tela diz no lugar do nome.
 * @returns {HTMLElement[]} A tela: a resposta na faixa e, abaixo, o apoio à comunicação de
 *   incidente e cada aba.
 */
export const telaDoResultado = (nome, item, acoes, comunicacao, exemplo = false) => {
  const achados = juntarAchados(item);
  const fora = fraseDasLinhasFora(item.pessoas);
  const nada = achados.length === 0;
  return [
    criar(
      "div",
      { class: "faixa sobre-cor" },
      criar(
        "div",
        { class: `${nada ? "mensagem" : "resposta"} trilho` },
        criar("p", {}, exemplo ? "Planilha de exemplo, com dados fictícios" : criarNome(nome)),
        ...montarConta(item, achados, foiTudoLido([item])),
        fora === null ? null : criar("p", {}, fora),
        montarFalta(item, "h2"),
        montarBotoesDoResultado(acoes),
      ),
    ),
    criar(
      "div",
      { class: "corpo trilho" },
      comunicacao,
      nada ? criar("p", { class: "aviso" }, NAO_PROCURADOS) : null,
      ...(nada
        ? montarAbasSemAchado(item.tabelas)
        : item.tabelas.map((tabela) => montarAba(tabela, "h2"))),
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
 * @param {string} nome O nome do arquivo que estava sendo lido.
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

// ---------------------------------------------------------------------------
// AS TELAS DE VÁRIOS ARQUIVOS
// ---------------------------------------------------------------------------

/**
 * Monta a faixa de vários arquivos, que tem abaixo dela a seção de cada um.
 *
 * @param {Filho[]} conteudo O que ela diz.
 * @returns {HTMLElement} A faixa.
 */
const montarFaixaDeVarios = (...conteudo) =>
  criar(
    "div",
    { class: "faixa sobre-cor" },
    criar("div", { class: "resposta trilho" }, ...conteudo),
  );

/**
 * Monta a seção de um arquivo que está entre outros.
 *
 * @param {string} nome O nome dele.
 * @param {ItemDeArquivo} item O que o motor disse dele.
 * @returns {HTMLElement} A seção: o nome, a conta dele e cada aba, ou por que ele não foi lido.
 */
const montarArquivo = (nome, item) => {
  /**
   * @param {string} frase O que houve com ele, em uma frase.
   * @returns {HTMLElement} O título da seção.
   */
  const montarTitulo = (frase) =>
    criar("header", {}, criar("h2", { class: "t-secao" }, criarNome(nome)), criar("p", {}, frase));

  if (item.tipo === "recusa") {
    const { motivo, oQueFazer } = fraseDaRecusa(item.motivo);
    return criar(
      "section",
      { class: "arquivo" },
      montarTitulo("Não foi lido"),
      criar("p", { class: "aviso" }, `${motivo} ${oQueFazer}`),
    );
  }
  return criar(
    "section",
    { class: "arquivo" },
    montarTitulo(fraseDoArquivo(item)),
    montarFalta(item, "h3"),
    ...item.tabelas.map((tabela) => montarAba(tabela, "h3")),
    montarAvisos(frasesSemPerda(item.avisos, null)),
  );
};

/**
 * A espera de vários arquivos, que muda a cada um que é lido.
 *
 * @typedef {object} EsperaDeVarios
 * @property {HTMLElement} faixa O andamento. No fim, a do total toma o lugar dela.
 * @property {HTMLElement} corpo A seção de cada arquivo já lido, que fica até a próxima análise.
 * @property {(item: ItemDeArquivo) => void} receber Mostra o resultado do próximo arquivo.
 */

/**
 * Monta a tela de vários arquivos em análise.
 *
 * @param {string[]} nomes Os nomes deles, na ordem.
 * @param {Acoes} acoes O que os botões fazem.
 * @returns {EsperaDeVarios} A tela, em duas partes.
 */
export const criarEsperaDeVarios = (nomes, acoes) => {
  const frase = criar("p", { class: "abre" }, ...criarFrase(fraseDaLeitura(nomes, 0)));
  const barra = criar("progress", { "aria-label": "Arquivos lidos" });
  barra.max = nomes.length;
  barra.value = 0;
  const faixa = montarFaixaDeVarios(
    criar("h1", {}, `Analisando ${escreverNumero(nomes.length)} arquivos`),
    criar("div", { class: "espera" }, frase, barra),
    criar("p", {}, "O total dos arquivos juntos aparece no fim."),
    montarBotoes(criarBotao("Cancelar", acoes.cancelar, "outline")),
  );
  // Sem nenhum resultado abaixo, ela vai até o rodapé.
  faixa.classList.add("inteira");
  const corpo = criar("div", { class: "corpo trilho" });
  return {
    faixa,
    corpo,
    receber: (item) => {
      faixa.classList.remove("inteira");
      corpo.append(montarArquivo(nomes[item.arquivo - 1] ?? "", item));
      barra.value = item.arquivo;
      frase.replaceChildren(...criarFrase(fraseDaLeitura(nomes, item.arquivo)));
    },
  };
};

/**
 * Monta a faixa do fim da análise de vários arquivos.
 *
 * @param {string[]} nomes Os nomes deles, na ordem.
 * @param {ItemDeArquivo[]} itens O resultado de cada um, na mesma ordem.
 * @param {ItemConjunto} conjunto O total deles.
 * @param {AcoesDoResultado} acoes O que os botões fazem.
 * @returns {HTMLElement} A faixa: o total do conjunto ou, se nenhum foi lido, só isso.
 */
export const faixaDeVarios = (nomes, itens, conjunto, acoes) => {
  const quantos = escreverNumero(nomes.length);
  const lidos = itens.filter((item) => item.tipo === "planilha");
  if (lidos.length === 0) {
    return montarFaixaDeVarios(
      criar("h1", {}, `Nenhum dos ${quantos} arquivos foi lido`),
      criar("p", {}, "O motivo e o que fazer estão abaixo, em cada um."),
      montarBotoes(criarBotao("Escolher outras planilhas", acoes.escolher)),
    );
  }
  const achados = lidos.flatMap(juntarAchados);
  const explicacao = fraseDoConjunto(nomes, itens, conjunto.pessoas.base !== null);
  const fora = fraseDasLinhasFora(conjunto.pessoas);
  return montarFaixaDeVarios(
    criar("p", {}, `${quantos} arquivos, juntos`),
    ...montarConta(conjunto, achados, foiTudoLido(itens)),
    // Aqui, e não abaixo como no de um arquivo só: quem já lê o primeiro não o vê descer.
    achados.length === 0 ? criar("p", {}, NAO_PROCURADOS) : null,
    explicacao.length === 0 ? null : criar("p", {}, ...criarFrase(explicacao)),
    fora === null ? null : criar("p", {}, fora),
    montarBotoesDoResultado(acoes),
  );
};
