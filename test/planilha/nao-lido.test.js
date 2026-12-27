/**
 * @file Testes do que um XLSX guarda fora das células: não é lido, e cada coisa tem o seu aviso.
 *
 * O XML dos desenhos é o que o Excel grava, só com os elementos que dizem o que há neles.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inspect } from "node:util";

import { lerPlanilha } from "../../public/js/motor/planilha/ler-planilha.js";
import { unicaTabela } from "../ajudas/ler-csv.js";
import { comValores, lerPartes } from "../ajudas/ler-xlsx.js";
import {
  celulaDaLista,
  celulaDeTexto,
  montarFolha,
  montarRelacoes,
  montarTextos,
  montarZip,
  partesComAbas,
  partesDoXlsx,
} from "../ajudas/montar-xlsx.js";

/** @import { Limites } from "../../public/js/motor/planilha/limites.js" */
/** @import { Leitura } from "../ajudas/juntar-eventos.js" */
/** @import { AbaMontada, Parte, RelacaoMontada } from "../ajudas/montar-xlsx.js" */

const LINHAS =
  `<row r="1">${celulaDeTexto("A1", "nome")}${celulaDeTexto("B1", "idade")}</row>` +
  `<row r="2">${celulaDeTexto("A2", "Ana")}<c r="B2"><v>31</v></c></row>`;
const TODAS_AS_LINHAS = [
  comValores(1, { 1: "nome", 2: "idade" }),
  comValores(2, { 1: "Ana", 2: 31 }),
];

const DA_MICROSOFT = "http://schemas.microsoft.com/office";
const DA_VARIANTE_ESTRITA = "http://purl.oclc.org/ooxml/officeDocument/relationships";

const GRAFICO = '<xdr:graphicFrame><c:chart r:id="r1"/></xdr:graphicFrame>';
const IMAGEM = '<xdr:pic><xdr:blipFill><a:blip r:embed="r2"/></xdr:blipFill></xdr:pic>';
const SMARTART = '<xdr:graphicFrame><dgm:relIds r:dm="r3"/></xdr:graphicFrame>';
const CAIXA_VAZIA =
  '<xdr:sp><xdr:nvSpPr><xdr:cNvPr id="2" name="CaixaDeTexto 1"/><xdr:cNvSpPr txBox="1"/>' +
  "</xdr:nvSpPr><xdr:txBody><a:p><a:endParaRPr/></a:p></xdr:txBody></xdr:sp>";

/**
 * Escreve uma caixa de texto.
 *
 * @param {string} texto O texto dela.
 * @returns {string} O elemento `sp`.
 */
const caixa = (texto) =>
  `<xdr:sp><xdr:txBody><a:p><a:r><a:t>${texto}</a:t></a:r></a:p></xdr:txBody></xdr:sp>`;

/**
 * Escreve um objeto novo e o substituto dele, para o programa que não o conhece.
 *
 * @param {string} objeto O objeto.
 * @param {string} substituto O que vai no lugar.
 * @returns {string} O elemento `AlternateContent`.
 */
const comSubstituto = (objeto, substituto) =>
  `<mc:AlternateContent><mc:Choice Requires="cx1">${objeto}</mc:Choice>` +
  `<mc:Fallback>${substituto}</mc:Fallback></mc:AlternateContent>`;

/**
 * Escreve um desenho.
 *
 * @param {string} objetos O que há nele.
 * @returns {string} A parte inteira.
 */
const montarDesenho = (objetos) =>
  `<xdr:wsDr><xdr:twoCellAnchor>${objetos}<xdr:clientData/></xdr:twoCellAnchor></xdr:wsDr>`;

/**
 * Lista as partes de um arquivo com uma aba que tem algo fora das células.
 *
 * @param {RelacaoMontada[] | string} relacoes As relações da aba.
 * @param {Record<string, string>} [outras={}] O conteúdo das outras partes, pelo nome.
 * @param {string} [linhas] Os elementos `row`.
 * @returns {Parte[]} As partes.
 */
const comRelacoes = (relacoes, outras = {}, linhas = LINHAS) => [
  ...partesComAbas([{ nome: "Clientes", conteudo: montarFolha(linhas), relacoes }]),
  ...Object.entries(outras).map(([nome, conteudo]) => ({ nome, conteudo })),
];

/** A relação de uma aba com o desenho dela. */
const DESENHO = { tipo: "drawing", alvo: "../drawings/drawing1.xml" };

/**
 * Lista as partes de um arquivo com uma aba que tem um desenho.
 *
 * @param {string} objetos O que há no desenho.
 * @param {string} [linhas] Os elementos `row`.
 * @returns {Parte[]} As partes.
 */
const comDesenho = (objetos, linhas) =>
  comRelacoes([DESENHO], { "xl/drawings/drawing1.xml": montarDesenho(objetos) }, linhas);

/**
 * Confere que as células saíram todas e que a tabela só tem o aviso esperado.
 *
 * @param {Leitura} leitura O resultado, de um arquivo com uma aba.
 * @param {string[]} conteudos O que o aviso traz; vazio se não há aviso.
 * @returns {void}
 */
const conferir = (leitura, conteudos) => {
  const { todas, fim } = unicaTabela(leitura);
  assert.deepEqual(todas, TODAS_AS_LINHAS);
  assert.equal(fim.completa, true);
  assert.deepEqual(
    fim.avisos,
    conteudos.length === 0 ? [] : [{ codigo: "conteudo-nao-lido", aba: 1, conteudos }],
  );
  assert.deepEqual(leitura.avisos, []);
};

describe("o conteúdo fora das células", () => {
  for (const { caso, relacoes, outras, conteudos } of [
    {
      caso: "uma nota",
      relacoes: [
        { tipo: "comments", alvo: "../comments1.xml" },
        { tipo: "vmlDrawing", alvo: "../drawings/vmlDrawing1.vml" },
      ],
      conteudos: ["comentarios"],
    },
    {
      caso: "uma conversa, sem a nota que o Excel grava com ela",
      relacoes: [
        {
          tipo: `${DA_MICROSOFT}/2017/10/relationships/threadedComment`,
          alvo: "../threadedComments/threadedComment1.xml",
        },
      ],
      conteudos: ["comentarios"],
    },
    {
      caso: "uma nota, na variante estrita do padrão",
      relacoes: [{ tipo: `${DA_VARIANTE_ESTRITA}/comments`, alvo: "/xl/comments1.xml" }],
      conteudos: ["comentarios"],
    },
    {
      caso: "uma imagem de fundo",
      relacoes: [{ tipo: "image", alvo: "../media/image1.png" }],
      conteudos: ["imagens"],
    },
    {
      caso: "uma imagem no cabeçalho de impressão, ao lado de uma nota",
      relacoes: [
        { tipo: "comments", alvo: "../comments1.xml" },
        { tipo: "vmlDrawing", alvo: "../drawings/vmlDrawing1.vml" },
        { tipo: "vmlDrawing", alvo: "../drawings/vmlDrawing2.vml" },
      ],
      outras: {
        "xl/drawings/_rels/vmlDrawing2.vml.rels": montarRelacoes([
          { tipo: "image", alvo: "../media/image1.png" },
        ]),
      },
      conteudos: ["comentarios", "imagens"],
    },
    {
      caso: "uma imagem no terceiro desenho antigo, onde o Excel grava no máximo dois",
      relacoes: [1, 2, 3].map((n) => ({
        tipo: "vmlDrawing",
        alvo: `../drawings/vmlDrawing${n}.vml`,
      })),
      outras: {
        "xl/drawings/_rels/vmlDrawing3.vml.rels": montarRelacoes([
          { tipo: "image", alvo: "../media/image1.png" },
        ]),
      },
      conteudos: ["imagens"],
    },
    {
      caso: "uma imagem no segundo desenho, onde o padrão só aceita um",
      relacoes: [1, 2].map((n) => ({ tipo: "drawing", alvo: `../drawings/drawing${n}.xml` })),
      outras: {
        "xl/drawings/drawing1.xml": montarDesenho(GRAFICO),
        "xl/drawings/drawing2.xml": montarDesenho(IMAGEM),
      },
      conteudos: ["imagens", "graficos"],
    },
  ]) {
    it(`gera o aviso, e as células são lidas: ${caso}`, async () => {
      conferir(await lerPartes(comRelacoes(relacoes, outras)), conteudos);
    });
  }

  for (const { caso, objetos, conteudos } of [
    {
      caso: "uma caixa de texto",
      objetos: caixa("Ligar para a Ana"),
      conteudos: ["caixas-de-texto"],
    },
    { caso: "um SmartArt", objetos: SMARTART, conteudos: ["caixas-de-texto"] },
    { caso: "uma imagem", objetos: IMAGEM, conteudos: ["imagens"] },
    {
      caso: "uma forma preenchida com uma imagem",
      objetos:
        '<xdr:sp><xdr:spPr><a:blipFill><a:blip r:embed="r2"/></a:blipFill></xdr:spPr></xdr:sp>',
      conteudos: ["imagens"],
    },
    {
      caso: "um traço feito à mão",
      objetos: comSubstituto('<xdr14:contentPart r:id="r4"/>', IMAGEM),
      conteudos: ["imagens"],
    },
    { caso: "um gráfico", objetos: GRAFICO, conteudos: ["graficos"] },
    {
      caso: "um gráfico novo, sem contar o texto do substituto",
      objetos: comSubstituto(
        '<xdr:graphicFrame><cx:chart r:id="r1"/></xdr:graphicFrame>',
        caixa("Este gráfico não está disponível na sua versão de Excel."),
      ),
      conteudos: ["graficos"],
    },
    {
      caso: "uma caixa de texto depois de um substituto dentro de outro",
      objetos: comSubstituto("<a/>", comSubstituto("<a/>", "<a/>") + IMAGEM) + caixa("Ana"),
      conteudos: ["caixas-de-texto"],
    },
    {
      caso: "tudo, numa ordem só e uma vez cada",
      objetos: GRAFICO + IMAGEM + caixa("Ana") + IMAGEM + GRAFICO,
      conteudos: ["caixas-de-texto", "imagens", "graficos"],
    },
  ]) {
    it(`gera o aviso, e as células são lidas: ${caso}`, async () => {
      conferir(await lerPartes(comDesenho(objetos)), conteudos);
    });
  }

  for (const { caso, objetos } of [
    { caso: "um desenho sem nada", objetos: "" },
    { caso: "uma caixa de texto vazia", objetos: CAIXA_VAZIA },
    { caso: "uma caixa de texto só com espaços", objetos: caixa(" \n ") },
    { caso: "uma seta", objetos: "<xdr:cxnSp><xdr:nvCxnSpPr/></xdr:cxnSp>" },
    {
      caso: "uma segmentação de dados, cujo substituto tem texto e imagem",
      objetos: comSubstituto('<sle:slicer name="Cidade"/>', caixa("Esta forma") + IMAGEM),
    },
  ]) {
    it(`não gera aviso se não há o que ler: ${caso}`, async () => {
      conferir(await lerPartes(comDesenho(objetos)), []);
      // Com um gráfico ao lado, o aviso traz só ele: o desenho foi mesmo procurado.
      conferir(await lerPartes(comDesenho(GRAFICO + objetos)), ["graficos"]);
      conferir(await lerPartes(comDesenho(objetos + GRAFICO)), ["graficos"]);
    });
  }

  it("não gera aviso pelas outras partes que uma aba aponta", async () => {
    const relacoes = [
      "printerSettings",
      "table",
      "hyperlink",
      "pivotTable",
      "ctrlProp",
      "vmlDrawing",
    ].map((tipo) => ({ tipo, alvo: `../outras/${tipo}.xml` }));
    conferir(await lerPartes(comRelacoes(relacoes)), []);
    const comNota = [...relacoes, { tipo: "comments", alvo: "../comments1.xml" }];
    conferir(await lerPartes(comRelacoes(comNota)), ["comentarios"]);
  });

  it("é o da própria aba, seja qual for o caminho dela", async () => {
    const conteudo = montarFolha(LINHAS);
    const { tabelas } = await lerPartes([
      ...partesComAbas([
        { nome: "Sem nada", conteudo },
        {
          nome: "Com gráfico",
          conteudo,
          parte: "xl/abas/segunda.xml",
          relacoes: [{ tipo: "drawing", alvo: "/xl/desenho.xml" }],
        },
        {
          nome: "Com nota",
          conteudo,
          relacoes: [{ tipo: "comments", alvo: "../comments1.xml" }],
        },
      ]),
      { nome: "xl/desenho.xml", conteudo: montarDesenho(GRAFICO) },
    ]);
    assert.deepEqual(
      tabelas.map(({ fim }) => fim.avisos),
      [
        [],
        [{ codigo: "conteudo-nao-lido", aba: 2, conteudos: ["graficos"] }],
        [{ codigo: "conteudo-nao-lido", aba: 3, conteudos: ["comentarios"] }],
      ],
    );
  });

  it("faz virar tabela a aba sem células, que sumiria sem aviso", async () => {
    const { todas, fim } = unicaTabela(await lerPartes(comDesenho(IMAGEM, "")));
    assert.deepEqual(todas, []);
    assert.equal(fim.completa, true);
    assert.deepEqual(fim.avisos, [{ codigo: "conteudo-nao-lido", aba: 1, conteudos: ["imagens"] }]);
  });
});

describe("a imagem dentro de uma célula", () => {
  /** O que a pasta aponta se alguma célula do arquivo tem uma imagem. */
  const DAS_IMAGENS = {
    tipo: `${DA_MICROSOFT}/2022/10/relationships/richValueRel`,
    alvo: "richData/richValueRel.xml",
  };
  const COM_OBJETO =
    '<row r="1"><c r="A1"><v>7</v></c><c r="B1" t="e" vm="1"><v>#VALUE!</v></c></row>';
  const COM_ERRO = '<row r="1"><c r="A1"><v>7</v></c><c r="B1" t="e"><v>#VALUE!</v></c></row>';
  const LINHA = comValores(1, { 1: 7, 2: { erro: "#VALUE!" } });

  /**
   * Lê um arquivo com uma aba que tem um objeto numa célula e outra que só tem um erro.
   *
   * @param {RelacaoMontada[]} daPasta O que mais a pasta aponta.
   * @returns {Promise<unknown[]>} As linhas e os avisos de cada uma.
   */
  const lerAsDuas = async (daPasta) => {
    const abas = [
      { nome: "Objeto", conteudo: montarFolha(COM_OBJETO) },
      { nome: "Erro", conteudo: montarFolha(COM_ERRO) },
    ];
    const { tabelas } = await lerPartes(partesComAbas(abas, undefined, daPasta));
    return tabelas.map(({ todas, fim }) => ({ todas, avisos: fim.avisos }));
  };

  it("gera o aviso, e o erro que o Excel grava no lugar dela sai como está", async () => {
    assert.deepEqual(await lerAsDuas([DAS_IMAGENS]), [
      {
        todas: [LINHA],
        avisos: [{ codigo: "conteudo-nao-lido", aba: 1, conteudos: ["imagens"] }],
      },
      { todas: [LINHA], avisos: [] },
    ]);
  });

  it("não se confunde com os outros objetos que uma célula guarda, como uma cotação", async () => {
    assert.deepEqual(await lerAsDuas([]), [
      { todas: [LINHA], avisos: [] },
      { todas: [LINHA], avisos: [] },
    ]);
  });
});

describe("a falha ao procurar o que está fora das células", () => {
  const DESENHO_CORTADO = `<xdr:wsDr>${GRAFICO}<xdr:pic>`;

  /** @type {{ caso: string, partes: Parte[], reducoes?: Partial<Limites>, avisos: object[] }[]} */
  const CASOS = [
    {
      caso: "o desenho não está no arquivo",
      partes: comRelacoes([DESENHO]),
      avisos: [{ codigo: "parte-corrompida", aba: 1 }],
    },
    {
      caso: "o desenho acaba no meio, com o que veio antes",
      partes: comRelacoes([DESENHO], { "xl/drawings/drawing1.xml": DESENHO_CORTADO }),
      avisos: [
        { codigo: "conteudo-nao-lido", aba: 1, conteudos: ["graficos"] },
        { codigo: "parte-corrompida", aba: 1 },
      ],
    },
    {
      caso: "as relações da aba estão malformadas",
      partes: comRelacoes("<Relationships>"),
      avisos: [{ codigo: "parte-corrompida", aba: 1 }],
    },
    {
      caso: "o desenho passa do limite de uma parte de estrutura",
      partes: comDesenho(GRAFICO + " ".repeat(3000)),
      reducoes: { bytesPorParteDeEstrutura: 3000 },
      avisos: [
        { codigo: "conteudo-nao-lido", aba: 1, conteudos: ["graficos"] },
        { codigo: "limite", aba: 1, limite: "bytesPorParteDeEstrutura" },
      ],
    },
  ];
  for (const { caso, partes, reducoes, avisos } of CASOS) {
    it(`deixa a tabela incompleta, com todas as células: ${caso}`, async () => {
      const { todas, fim } = unicaTabela(await lerPartes(partes, reducoes));
      assert.deepEqual(todas, TODAS_AS_LINHAS);
      assert.equal(fim.completa, false);
      assert.deepEqual(fim.avisos, avisos);
    });
  }

  it("não se perde se a aba usa a lista de textos, e a lista está inteira", async () => {
    const abas = [
      {
        nome: "Clientes",
        conteudo: montarFolha(`<row r="1">${celulaDaLista("A1", 0)}</row>`),
        relacoes: [DESENHO],
      },
    ];
    const partes = partesComAbas(abas, montarTextos("<si><t>Ana</t></si>"));
    const { todas, fim } = unicaTabela(await lerPartes(partes));
    assert.deepEqual(todas, [comValores(1, { 1: "Ana" })]);
    assert.deepEqual(fim.avisos, [{ codigo: "parte-corrompida", aba: 1 }]);
  });

  it("não é a das células: se elas param no meio, o aviso do resto já está dado", async () => {
    const { todas, fim } = unicaTabela(
      await lerPartes(comDesenho(GRAFICO, `${LINHAS}<row r="x"/>`)),
    );
    assert.deepEqual(todas, TODAS_AS_LINHAS);
    assert.deepEqual(fim.avisos, [
      { codigo: "conteudo-nao-lido", aba: 1, conteudos: ["graficos"] },
      { codigo: "parte-corrompida", aba: 1 },
    ]);
  });
});

describe("a aba que não é uma planilha", () => {
  /** @type {AbaMontada} */
  const PLANILHA = { nome: "Clientes", conteudo: montarFolha(LINHAS) };

  for (const { tipo, motivo } of [
    { tipo: "chartsheet", motivo: "grafico" },
    { tipo: "dialogsheet", motivo: "dialogo" },
    { tipo: `${DA_MICROSOFT}/2006/relationships/xlMacrosheet`, motivo: "macro" },
    { tipo: `${DA_MICROSOFT}/2006/relationships/xlIntlMacrosheet`, motivo: "macro" },
  ]) {
    it(`não vira tabela, e o aviso diz o que ela é: ${tipo.replace(/.*\//, "")}`, async () => {
      // Com células, como a de macro tem: não é por estar vazia que ela fica de fora.
      const outra = { nome: "Outra", conteudo: montarFolha(LINHAS), tipo };
      const { tabelas, avisos } = await lerPartes(partesComAbas([outra, PLANILHA]));
      assert.deepEqual(
        tabelas.map(({ inicio, todas }) => ({ aba: inicio.aba, todas })),
        [{ aba: 2, todas: TODAS_AS_LINHAS }],
      );
      assert.deepEqual(avisos, [{ codigo: "aba-nao-lida", aba: 1, motivo }]);
    });
  }

  it("não faz o arquivo ser recusado, mesmo sozinha", async () => {
    const abas = [{ nome: "Gráfico1", conteudo: "<chartsheet/>", tipo: "chartsheet" }];
    const { tabelas, avisos, recusa } = await lerPartes(partesComAbas(abas));
    assert.equal(recusa, null);
    assert.deepEqual(tabelas, []);
    assert.deepEqual(avisos, [{ codigo: "aba-nao-lida", aba: 1, motivo: "grafico" }]);
  });

  it("não salva o arquivo em que a única planilha não pôde ser lida", async () => {
    const abas = [
      { nome: "Gráfico1", conteudo: "<chartsheet/>", tipo: "chartsheet" },
      { nome: "Clientes", conteudo: null },
    ];
    assert.equal((await lerPartes(partesComAbas(abas))).recusa, "corrompido");
  });
});

describe("a cópia de dados guardada no arquivo", () => {
  const DINAMICA = {
    tipo: "pivotCacheDefinition",
    alvo: "pivotCache/pivotCacheDefinition1.xml",
  };
  const MODELO = { tipo: "powerPivotData", alvo: "model/item.data" };
  const EXTERNA = { tipo: "externalLink", alvo: "externalLinks/externalLink1.xml" };

  /**
   * Lê um arquivo que só tem a aba da tabela dinâmica: a de origem dos dados já foi apagada.
   *
   * As cópias estão estragadas: se o leitor abrisse uma, a leitura não sairia inteira.
   *
   * @param {RelacaoMontada[]} daPasta O que mais a pasta aponta.
   * @returns {Promise<Leitura>} O resultado.
   */
  const lerComCopias = (daPasta) => {
    const abas = [
      {
        nome: "Resumo",
        conteudo: montarFolha(LINHAS),
        relacoes: [{ tipo: "pivotTable", alvo: "../pivotTables/pivotTable1.xml" }],
      },
    ];
    const guardadas = daPasta.filter((uma) => [DINAMICA, MODELO, EXTERNA].includes(uma));
    const alvos = new Set(guardadas.map(({ alvo }) => alvo));
    const copias = Array.from(alvos, (alvo) => ({
      nome: `xl/${alvo}`,
      conteudo: "<copia><v>Zuleica",
      soma: 1,
    }));
    return lerPartes([...partesComAbas(abas, undefined, daPasta), ...copias]);
  };

  for (const { caso, daPasta, origens } of [
    {
      caso: "a origem de uma tabela dinâmica, com a aba dela apagada",
      daPasta: [DINAMICA],
      origens: ["tabela-dinamica"],
    },
    { caso: "o modelo de dados", daPasta: [MODELO], origens: ["tabela-dinamica"] },
    { caso: "os valores de outra planilha", daPasta: [EXTERNA], origens: ["outra-planilha"] },
    {
      caso: "todas, numa ordem só e uma vez cada",
      daPasta: [EXTERNA, MODELO, DINAMICA, EXTERNA],
      origens: ["tabela-dinamica", "outra-planilha"],
    },
  ]) {
    it(`gera o aviso no fim, e a tabela sai completa: ${caso}`, async () => {
      const leitura = await lerComCopias(daPasta);
      const { todas, fim } = unicaTabela(leitura);
      assert.deepEqual(todas, TODAS_AS_LINHAS);
      assert.deepEqual(fim.avisos, []);
      assert.deepEqual(leitura.avisos, [{ codigo: "copia-de-dados", origens }]);
    });
  }

  it("não gera aviso se o arquivo não guarda nenhuma", async () => {
    const outras = ["styles", "theme", "calcChain", "connections"].map((tipo) => ({
      tipo,
      alvo: `${tipo}.xml`,
    }));
    conferir(await lerComCopias(outras), []);
  });
});

describe("a planilha simples", () => {
  it("não gera nenhum aviso", async () => {
    conferir(await lerPartes(partesDoXlsx()), []);
  });
});

describe("os avisos do que não foi lido", () => {
  // Não aparece em nenhum código nem mensagem do leitor: se sair num aviso, veio da planilha.
  const PLANTADO = "Zuleica Plantada";

  it("não repetem o conteúdo", async () => {
    const partes = [
      ...partesComAbas(
        [
          {
            nome: PLANTADO,
            conteudo: montarFolha(LINHAS),
            parte: `xl/${PLANTADO}.xml`,
            relacoes: [
              { tipo: "comments", alvo: "comentarios.xml" },
              { tipo: "drawing", alvo: `${PLANTADO} 2.xml` },
            ],
          },
          { nome: `${PLANTADO} 3`, conteudo: `<a>${PLANTADO}</a>`, tipo: "chartsheet" },
        ],
        undefined,
        [{ tipo: "externalLink", alvo: `${PLANTADO} 4.xml` }],
      ),
      { nome: "xl/comentarios.xml", conteudo: `<comments><t>${PLANTADO}</t></comments>` },
      { nome: `xl/${PLANTADO} 2.xml`, conteudo: `${montarDesenho(caixa(PLANTADO))}<${PLANTADO}` },
      { nome: `xl/${PLANTADO} 4.xml`, conteudo: `<externalLink><v>${PLANTADO}</v></externalLink>` },
    ];
    const eventos = [];
    for await (const evento of lerPlanilha(new File([montarZip(partes)], `${PLANTADO}.xlsx`))) {
      if (evento.tipo !== "tabela" && evento.tipo !== "linhas") eventos.push(evento);
    }
    const texto = inspect(eventos, { depth: Infinity, maxStringLength: Infinity });
    for (const codigo of [
      "comentarios",
      "caixas-de-texto",
      "parte-corrompida",
      "aba-nao-lida",
      "copia-de-dados",
    ]) {
      assert.ok(texto.includes(codigo), `o caso não chegou a produzir ${codigo}`);
    }
    assert.equal(texto.includes(PLANTADO), false);
  });
});
