/**
 * @file Testes da leitura de um XLSX, do arquivo aos eventos.
 *
 * Cada caso monta o arquivo e troca só a parte de que trata. Quase todos são lidos de dois jeitos,
 * que têm de dar no mesmo: compactado e de uma vez, e sem compactar e um byte por vez. O segundo
 * pega o erro que só aparece quando uma marcação ou um caractere fica dividido.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inspect } from "node:util";

import { lerPlanilha } from "../../public/js/motor/planilha/ler-planilha.js";
import { ArquivoAosPoucos } from "../ajudas/blob-controlado.js";
import { juntarEventos } from "../ajudas/juntar-eventos.js";
import { ler, linha, unicaTabela } from "../ajudas/ler-csv.js";
import {
  celulaDeTexto,
  montarFolha,
  montarZip,
  partesComAbas,
  partesDoXlsx,
} from "../ajudas/montar-xlsx.js";

/** @import { Evento } from "../../public/js/motor/planilha/ler-planilha.js" */
/** @import { Limites } from "../../public/js/motor/planilha/limites.js" */
/** @import { Linha, Valor } from "../../public/js/motor/planilha/tabela.js" */
/** @import { Leitura } from "../ajudas/juntar-eventos.js" */
/** @import { Parte } from "../ajudas/montar-xlsx.js" */

const PASTA = "xl/workbook.xml";
const RELACOES_DA_PASTA = "xl/_rels/workbook.xml.rels";
const FOLHA = "xl/worksheets/sheet1.xml";

/**
 * Junta os eventos numa lista.
 *
 * @param {Blob} blob O arquivo.
 * @param {Partial<Limites>} [reducoes] Limites menores.
 * @returns {Promise<Evento[]>} Os eventos, na ordem.
 */
const listar = async (blob, reducoes) => {
  const lista = [];
  for await (const evento of lerPlanilha(blob, reducoes)) lista.push(evento);
  return lista;
};

/**
 * Lê um XLSX dos dois jeitos e confere que dá no mesmo.
 *
 * @param {Parte[]} partes As partes.
 * @param {Partial<Limites>} [reducoes] Limites menores, nas duas leituras.
 * @returns {Promise<Leitura>} O resultado.
 */
const lerPartes = async (partes, reducoes) => {
  const compactado = new Blob([montarZip(partes)]);
  const semCompactar = montarZip(partes.map((parte) => ({ comprimida: false, ...parte })));
  const inteiro = await juntarEventos(lerPlanilha(compactado, reducoes));
  const aosPoucos = await juntarEventos(lerPlanilha(new ArquivoAosPoucos(semCompactar), reducoes));
  assert.deepEqual(aosPoucos, inteiro);
  return inteiro;
};

/**
 * Lê uma aba com as linhas escritas no teste.
 *
 * @param {string} linhas Os elementos `row`.
 * @param {string} [depois] O que vem depois dos dados.
 * @param {Partial<Limites>} [reducoes] Limites menores.
 * @returns {Promise<Leitura>} O resultado.
 */
const lerLinhas = (linhas, depois, reducoes) =>
  lerPartes(partesDoXlsx({ [FOLHA]: montarFolha(linhas, depois) }), reducoes);

/**
 * Escreve a linha esperada.
 *
 * @param {number} numero A linha na aba.
 * @param {Record<number, Valor>} celulas O valor de cada posição.
 * @returns {Linha} A linha.
 */
const comValores = (numero, celulas) => ({
  numero,
  posicoes: Object.keys(celulas).map(Number),
  valores: Object.values(celulas),
});

// Três linhas certas, para um defeito depois delas não ter o que esconder.
const ANA = `<row r="1">${celulaDeTexto("A1", "Ana")}</row>`;
const BETO = `<row r="2">${celulaDeTexto("A2", "Beto")}</row>`;
const CAIO = `<row r="3">${celulaDeTexto("A3", "Caio")}</row>`;
const LINHA_DA_ANA = linha(1, ["Ana"]);
const LINHA_DO_BETO = linha(2, ["Beto"]);
const LINHA_DO_CAIO = linha(3, ["Caio"]);

describe("os eventos de um XLSX", () => {
  const ESPERADOS = [
    { tipo: "arquivo", formato: "xlsx", codificacao: null, separador: null },
    {
      tipo: "tabela",
      aba: 1,
      nome: "Clientes",
      oculta: false,
      cabecalho: "achado",
      linhaDoCabecalho: 1,
      colunas: [
        { posicao: 1, nome: "nome", oculta: false },
        { posicao: 2, nome: "idade", oculta: false },
      ],
      anteriores: [],
    },
    { tipo: "linhas", linhas: [{ numero: 2, posicoes: [1, 2], valores: ["Ana", 31] }] },
    {
      tipo: "fim-da-tabela",
      completa: true,
      totalDeLinhas: 1,
      totalDeColunas: 2,
      ultimaLinha: 2,
      avisos: [],
    },
    { tipo: "fim", avisos: [] },
  ];

  for (const nome of ["clientes.xlsx", "clientes.csv"]) {
    it(`saem na ordem e com todos os campos, seja qual for a extensão: ${nome}`, async () => {
      assert.deepEqual(await listar(new File([montarZip(partesDoXlsx())], nome)), ESPERADOS);
    });
  }

  it("são os mesmos no formato dos arquivos grandes", async () => {
    const bytes = montarZip(partesDoXlsx(), { zip64: true });
    assert.deepEqual(await listar(new Blob([bytes])), ESPERADOS);
  });

  it("são os mesmos com o arquivo descompactado em fatias de qualquer tamanho", async () => {
    const blob = new Blob([montarZip(partesDoXlsx())]);
    assert.deepEqual(await listar(blob, { bytesPorFatia: 7 }), ESPERADOS);
  });

  it("são os mesmos num XLSM, sem as macros", async () => {
    const partes = partesDoXlsx({ "xl/vbaProject.bin": Uint8Array.of(0xd0, 0xcf, 0x11, 0xe0) });
    assert.deepEqual(await listar(new Blob([montarZip(partes)])), ESPERADOS);
  });
});

describe("a mesma tabela em CSV e em XLSX", () => {
  it("dá as mesmas colunas, linhas e valores", async () => {
    const celulas = [
      ["Clientes de 2025", "", ""],
      ["nome", "cidade", "e-mail"],
      ["Ana Lima", "Recife", "ana@exemplo.com"],
      ["", "", ""],
      ["Beto", "", "beto@exemplo.com"],
      ["Caio & Filhos", "Belém", "caio@exemplo.com"],
    ];
    const linhas = celulas.map((valores, i) => {
      const escritas = valores.map((valor, j) =>
        valor === "" ? "" : celulaDeTexto(`${"ABC"[j]}${i + 1}`, valor.replaceAll("&", "&amp;")),
      );
      return `<row r="${i + 1}">${escritas.join("")}</row>`;
    });
    const doXlsx = unicaTabela(await lerLinhas(linhas.join("")));
    const doCsv = unicaTabela(await ler(celulas.map((valores) => valores.join(";")).join("\n")));

    assert.deepEqual(
      doXlsx.linhas.map(({ numero }) => numero),
      [3, 5, 6],
    );
    assert.deepEqual({ ...doXlsx, inicio: { ...doXlsx.inicio, nome: null } }, doCsv);
  });
});

describe("as abas", () => {
  it("viram uma tabela cada, na ordem da pasta, e a vazia não vira nenhuma", async () => {
    const { tabelas, avisos } = await lerPartes(
      partesComAbas([
        { nome: "Clientes", conteudo: montarFolha(ANA) },
        { nome: "Vazia", conteudo: montarFolha("") },
        { nome: "Só formatação", conteudo: montarFolha('<row r="1"><c r="A1" s="1"/></row>') },
        { nome: "Notas &amp; &quot;recibos&quot;", conteudo: montarFolha(BETO) },
      ]),
    );
    assert.deepEqual(
      tabelas.map(({ inicio, todas }) => ({ aba: inicio.aba, nome: inicio.nome, todas })),
      [
        { aba: 1, nome: "Clientes", todas: [LINHA_DA_ANA] },
        { aba: 4, nome: 'Notas & "recibos"', todas: [LINHA_DO_BETO] },
      ],
    );
    assert.deepEqual(avisos, []);
  });

  it("todas vazias dão uma leitura aceita e sem tabela", async () => {
    const leitura = await lerLinhas("");
    assert.equal(leitura.arquivo?.formato, "xlsx");
    assert.deepEqual(leitura.tabelas, []);
    assert.deepEqual(leitura.avisos, []);
  });

  for (const { caso, parte, alvo } of [
    { caso: "de nome incomum", parte: "xl/outra/dados.bin.xml", alvo: "outra/dados.bin.xml" },
    { caso: "apontada desde a raiz", parte: "abas/um.xml", alvo: "/abas/um.xml" },
    { caso: "apontada para fora da pasta", parte: "abas/um.xml", alvo: "../abas/um.xml" },
    { caso: "apontada com um ponto", parte: "xl/um.xml", alvo: "./um.xml" },
    { caso: "apontada com outras maiúsculas", parte: "xl/Um.xml", alvo: "uM.XML" },
    { caso: "apontada com uma referência", parte: "xl/a&b.xml", alvo: "a&amp;b.xml" },
  ]) {
    it(`são achadas pelas relações: ${caso}`, async () => {
      const partes = partesComAbas([{ nome: "Um", conteudo: montarFolha(ANA), parte, alvo }]);
      assert.deepEqual(unicaTabela(await lerPartes(partes)).todas, [LINHA_DA_ANA]);
    });
  }

  it("são achadas também se a pasta está na raiz, com outros nomes e prefixos", async () => {
    const tipo = "http://purl.oclc.org/ooxml/officeDocument/relationships";
    const relacoes = (/** @type {string} */ tipoDaParte, /** @type {string} */ alvo) =>
      `<p:Relationships><p:Relationship Id='a' Type='${tipo}/${tipoDaParte}' Target='${alvo}'/>` +
      "</p:Relationships>";
    const leitura = await lerPartes([
      { nome: "_rels/.rels", conteudo: relacoes("officeDocument", "pasta.xml") },
      { nome: "_rels/pasta.xml.rels", conteudo: relacoes("worksheet", "aba.xml") },
      {
        nome: "pasta.xml",
        conteudo:
          "<x:workbook><x:sheets><x:sheet sheetId='9' name='Um' z:id='a'/></x:sheets></x:workbook>",
      },
      { nome: "aba.xml", conteudo: montarFolha(ANA) },
    ]);
    const { inicio, todas } = unicaTabela(leitura);
    assert.equal(inicio.nome, "Um");
    assert.deepEqual(todas, [LINHA_DA_ANA]);
  });
});

describe("as linhas e as células", () => {
  it("trazem o número da aba, e as em branco não contam", async () => {
    const { todas, fim } = unicaTabela(
      await lerLinhas(
        ANA +
          '<row r="2"/><row r="3"><c r="A3" s="1"/><c r="B3"><v></v></c></row>' +
          `<row r="7">${celulaDeTexto("A7", "Beto")}</row>`,
      ),
    );
    assert.deepEqual(todas, [LINHA_DA_ANA, linha(7, ["Beto"])]);
    assert.equal(fim.totalDeLinhas, 1);
    assert.equal(fim.ultimaLinha, 7);
    assert.deepEqual(fim.avisos, []);
  });

  it("divididas em dois elementos com o mesmo número saem as duas partes", async () => {
    const resto = `<row r="1">${celulaDeTexto("B1", "Lima")}</row>`;
    const { todas, fim } = unicaTabela(await lerLinhas(ANA + resto));
    assert.deepEqual(todas, [LINHA_DA_ANA, comValores(1, { 2: "Lima" })]);
    assert.equal(fim.completa, true);
  });

  it("sem endereço, ficam na posição seguinte à anterior", async () => {
    const { todas } = unicaTabela(
      await lerLinhas(
        "<row><c><v>1</v></c><c><v>2</v></c></row>" +
          '<row r="5"><c><v>3</v></c><c r="D5"><v>4</v></c><c><v>5</v></c></row>' +
          "<row><c/><c><v>6</v></c></row>",
      ),
    );
    assert.deepEqual(todas, [
      comValores(1, { 1: 1, 2: 2 }),
      comValores(5, { 1: 3, 4: 4, 5: 5 }),
      comValores(6, { 2: 6 }),
    ]);
  });

  for (const { endereco, posicao } of [
    { endereco: "A1", posicao: 1 },
    { endereco: "Z1", posicao: 26 },
    { endereco: "AA1", posicao: 27 },
    { endereco: "az1", posicao: 52 },
    { endereco: "XFD1", posicao: 16_384 },
  ]) {
    it(`ficam na coluna do endereço: ${endereco}`, async () => {
      const { todas } = unicaTabela(
        await lerLinhas(`<row r="1"><c r="${endereco}"><v>1</v></c></row>`),
      );
      assert.deepEqual(todas, [comValores(1, { [posicao]: 1 })]);
    });
  }

  it("mais largas ou mais estreitas que o cabeçalho não geram aviso", async () => {
    const { inicio, linhas, fim } = unicaTabela(
      await lerLinhas(
        `<row r="1">${celulaDeTexto("A1", "nome")}${celulaDeTexto("B1", "idade")}</row>` +
          `<row r="2">${celulaDeTexto("A2", "Ana")}</row>` +
          `<row r="3">${celulaDeTexto("A3", "Beto")}<c r="B3"><v>31</v></c><c r="D3"><v>7</v></c></row>`,
      ),
    );
    assert.equal(inicio.colunas.length, 2);
    assert.deepEqual(linhas, [
      comValores(2, { 1: "Ana" }),
      comValores(3, { 1: "Beto", 2: 31, 4: 7 }),
    ]);
    assert.equal(fim.totalDeColunas, 4);
    assert.deepEqual(fim.avisos, []);
  });

  it("são só as dos dados: o resto da parte tem elementos com os mesmos nomes", async () => {
    const { todas, fim } = unicaTabela(
      await lerLinhas(
        ANA,
        // O endereço que não existe não é defeito: ali, `r` pode ser qualquer coisa.
        '<controls><anchor><row>5</row></anchor></controls><row r="9"><c r="A9"><v>9</v></c></row>' +
          '<row r="x"/>',
      ),
    );
    assert.deepEqual(todas, [LINHA_DA_ANA]);
    assert.deepEqual(fim.avisos, []);
  });

  it("são só as dos dados também quando eles abrem e fecham num elemento só", async () => {
    const folha = `<worksheet><sheetData/>${ANA}</worksheet>`;
    const leitura = await lerPartes(partesDoXlsx({ [FOLHA]: folha }));
    assert.deepEqual(leitura.tabelas, []);
    assert.deepEqual(leitura.avisos, []);
  });
});

describe("os valores", () => {
  /**
   * Lê uma célula sozinha.
   *
   * @param {string} celula O elemento `c`, em A1.
   * @returns {Promise<Valor | undefined>} O valor.
   */
  const lerCelula = async (celula) =>
    unicaTabela(await lerLinhas(`<row r="1">${celula}</row>`)).todas[0]?.valores[0];

  for (const { gravado, valor } of [
    { gravado: "31", valor: 31 },
    { gravado: "-1.5", valor: -1.5 },
    { gravado: "+2", valor: 2 },
    { gravado: ".5", valor: 0.5 },
    { gravado: "5.", valor: 5 },
    { gravado: "0", valor: 0 },
    { gravado: " 7\n", valor: 7 },
    { gravado: "1.2345678901E10", valor: 12_345_678_901 },
    { gravado: "1e-3", valor: 0.001 },
  ]) {
    it(`são números se a célula é numérica: ${JSON.stringify(gravado)}`, async () => {
      assert.equal(await lerCelula(`<c r="A1"><v>${gravado}</v></c>`), valor);
      assert.equal(await lerCelula(`<c r="A1" t="n"><v>${gravado}</v></c>`), valor);
    });
  }

  for (const gravado of ["12.345-6", "x1", "0x10", "Infinity", "1e999", "1,5", "."]) {
    it(`ficam como texto se não se leem como número: ${gravado}`, async () => {
      assert.equal(await lerCelula(`<c r="A1"><v>${gravado}</v></c>`), gravado);
    });
  }

  it("são texto se a célula é de texto, mesmo só com dígitos", async () => {
    assert.equal(await lerCelula(celulaDeTexto("A1", "00123")), "00123");
    assert.equal(await lerCelula('<c r="A1" t="str"><v>00123</v></c>'), "00123");
    assert.equal(await lerCelula('<c r="A1" t="inlineStr"><v>00123</v></c>'), "00123");
  });

  it("escritos na célula em trechos saem juntos, com os espaços e sem a leitura fonética", async () => {
    const celula =
      '<c r="A1" t="inlineStr"><is><r><rPr><b/></rPr><t xml:space="preserve"> Ana </t></r>\n' +
      "<r><t>Lima</t></r><rPh><t>aná</t></rPh><r><t>!</t></r></is></c>";
    assert.equal(await lerCelula(celula), " Ana Lima!");
  });

  it("não incluem a fórmula", async () => {
    assert.equal(await lerCelula('<c r="A1"><f>B1+C1</f><v>3</v></c>'), 3);
  });

  it("de uma célula de texto só com formatação não existem", async () => {
    const { todas, fim } = unicaTabela(
      await lerLinhas(`${ANA}<row r="2"><c r="A2" t="s"/><c r="B2" t="s"><v></v></c></row>`),
    );
    assert.deepEqual(todas, [LINHA_DA_ANA]);
    assert.deepEqual(fim.avisos, []);
  });

  it("que apontam para um texto fora do arquivo deixam a tabela incompleta", async () => {
    const daLista = (/** @type {string} */ endereco) => `<c r="${endereco}" t="s"><v>0</v></c>`;
    const { todas, fim } = unicaTabela(
      await lerLinhas(
        `${ANA}<row r="2">${daLista("A2")}<c r="B2"><v>5</v></c>${daLista("C2")}</row>`,
      ),
    );
    assert.deepEqual(todas, [LINHA_DA_ANA, comValores(2, { 2: 5 })]);
    assert.equal(fim.completa, false);
    assert.deepEqual(fim.avisos, [{ codigo: "texto-ausente", aba: 1, quantidade: 2 }]);

    // Sem mais nada na aba, a tabela ainda sai: sem ela, o aviso não teria onde ir.
    const { linhas, fim: soFaltando } = unicaTabela(
      await lerLinhas(`<row r="1">${daLista("A1")}</row>`),
    );
    assert.deepEqual(linhas, []);
    assert.equal(soFaltando.completa, false);
    assert.deepEqual(soFaltando.avisos, [{ codigo: "texto-ausente", aba: 1, quantidade: 1 }]);
  });
});

describe("as variações do XML", () => {
  /**
   * Lê o texto escrito numa célula.
   *
   * @param {string} conteudo O que vai dentro do `t`.
   * @returns {Promise<Valor[] | undefined>} Os valores da única linha.
   */
  const lerTexto = async (conteudo) =>
    unicaTabela(await lerLinhas(`<row r="1">${celulaDeTexto("A1", conteudo)}</row>`)).todas[0]
      ?.valores;

  for (const { caso, conteudo, valor } of [
    {
      caso: "as cinco entidades",
      conteudo: "&lt;a&gt; &amp; &quot;b&quot; &apos;c&apos;",
      valor: `<a> & "b" 'c'`,
    },
    { caso: "os números das letras", conteudo: "Jos&#233; &#xE9; &#xe9;", valor: "José é é" },
    { caso: "o último caractere do Unicode", conteudo: "&#x10FFFF;", valor: "\u{10FFFF}" },
    {
      caso: "um número que não é de caractere",
      conteudo: "&#x110000;&#9999999;",
      valor: "&#x110000;&#9999999;",
    },
    { caso: "uma entidade que não existe", conteudo: "a&nbsp;b", valor: "a&nbsp;b" },
    { caso: "um & sozinho", conteudo: "Lima & Filhos", valor: "Lima & Filhos" },
    { caso: "uma referência já trocada", conteudo: "&amp;lt;", valor: "&lt;" },
    { caso: "CDATA", conteudo: "a<![CDATA[<b> &amp; ]] ]>]]>c", valor: "a<b> &amp; ]] ]>c" },
    { caso: "CDATA vazio", conteudo: "a<![CDATA[]]>b", valor: "ab" },
    { caso: "um comentário", conteudo: "a<!-- <t>x</t> -> -- > -->b", valor: "ab" },
    { caso: "o menor comentário", conteudo: "a<!---->b", valor: "ab" },
    { caso: "um comentário que começa como o fecho", conteudo: "a<!--> x -->b", valor: "ab" },
    { caso: "uma instrução", conteudo: "a<?x <t> > ?>b", valor: "ab" },
    { caso: "acentos e emoji", conteudo: "São João 🙂", valor: "São João 🙂" },
    { caso: "um sinal de maior", conteudo: "a > b", valor: "a > b" },
  ]) {
    it(`não mudam o texto: ${caso}`, async () => {
      assert.deepEqual(await lerTexto(conteudo), [valor]);
    });
  }

  for (const { caso, linhas } of [
    {
      caso: "aspas simples",
      linhas: "<row r='4'><c r='B4' t='inlineStr'><is><t>x</t></is></c></row>",
    },
    {
      caso: "espaços e quebras nas marcações",
      linhas: '<row\n r = "4"\t><c  t="inlineStr"\r\n r= "B4" ><is ><t >x</t ></is\n></c></row >',
    },
    {
      caso: "aspas e sinais de maior dentro dos atributos",
      linhas: `<row a='">"' b="'>'" r="4"><c t="inlineStr" a="/>" r="B4"><is><t>x</t></is></c></row>`,
    },
    {
      caso: "atributos com nome parecido",
      linhas:
        '<row x:r="9" ar="8" r="4"><c rr="Z1" t="inlineStr" r="B4"><is><t>x</t></is></c></row>',
    },
    {
      caso: "uma referência no atributo",
      linhas: '<row r="&#52;"><c r="&#x42;4" t="inline&#83;tr"><is><t>x</t></is></c></row>',
    },
  ]) {
    it(`não mudam a célula: ${caso}`, async () => {
      assert.deepEqual(unicaTabela(await lerLinhas(linhas)).todas, [comValores(4, { 2: "x" })]);
    });
  }

  it("não mudam a aba: prefixo em todos os elementos, BOM e comentário no começo", async () => {
    const folha =
      '\u{FEFF}<?xml version="1.0"?>\n<!-- a --><x:worksheet xmlns:x="p"><x:sheetData>' +
      '<x:row r="1"><x:c r="A1" t="inlineStr"><x:is><x:t>Ana</x:t></x:is></x:c>' +
      '<x:c r="B1"><x:v>31</x:v></x:c></x:row></x:sheetData></x:worksheet>\n<!-- b -->\n';
    const { todas } = unicaTabela(await lerPartes(partesDoXlsx({ [FOLHA]: folha })));
    assert.deepEqual(todas, [comValores(1, { 1: "Ana", 2: 31 })]);
  });
});

describe("a parte malformada", () => {
  const CORROMPIDA = { codigo: "parte-corrompida", aba: 1 };

  for (const { caso, defeito } of [
    { caso: "a linha volta", defeito: '<row r="1"/>' },
    { caso: "a linha não tem número", defeito: '<row r="x"/>' },
    { caso: "o número da linha tem sobra", defeito: '<row r="3x"/>' },
    { caso: "o número da linha é vazio", defeito: '<row r=""/>' },
    { caso: "a célula volta", defeito: '<row r="3"><c r="B3"/><c r="A3"/></row>' },
    { caso: "a célula se repete", defeito: '<row r="3"><c r="B3"/><c r="B3"/></row>' },
    { caso: "o endereço da célula não tem coluna", defeito: '<row r="3"><c r="3"/></row>' },
    { caso: "o endereço da célula não tem linha", defeito: '<row r="3"><c r="A"/></row>' },
    { caso: "o endereço da célula tem sobra", defeito: '<row r="3"><c r="A3:B3"/></row>' },
    { caso: "um atributo sem aspas", defeito: "<row r=3></row>" },
    { caso: "um atributo sem o sinal de igual", defeito: '<row a b"3"/>' },
    { caso: "um atributo sem valor", defeito: '<row oculta r="3"/>' },
    { caso: "um atributo que acaba no nome", defeito: "<row oculta/>" },
    { caso: "uma aspa a mais", defeito: '<row a"b="/>' },
    { caso: "um elemento fechado com outro nome", defeito: '<row r="3"></c>' },
    { caso: "um elemento fechado com outro prefixo", defeito: '<row r="3"></x:row>' },
    { caso: "um elemento sem nome", defeito: '< row r="3"/>' },
    { caso: "um DOCTYPE", defeito: '<!DOCTYPE a [<!ENTITY b "c">]>' },
  ]) {
    it(`deixa a tabela incompleta, com as linhas de antes: ${caso}`, async () => {
      const { todas, fim } = unicaTabela(await lerLinhas(ANA + BETO + defeito + CAIO));
      assert.deepEqual(todas, [LINHA_DA_ANA, LINHA_DO_BETO]);
      assert.equal(fim.completa, false);
      assert.equal(fim.ultimaLinha, 2);
      assert.deepEqual(fim.avisos, [CORROMPIDA]);
    });
  }

  for (const { caso, fecho } of [
    { caso: "sem fechar os elementos", fecho: "" },
    { caso: "no meio de uma marcação", fecho: "</sheetData></worksheet" },
    { caso: "no meio de um comentário", fecho: "</sheetData></worksheet><!-- a --" },
    { caso: "com um elemento fechado a mais", fecho: "</sheetData></worksheet></a>" },
  ]) {
    it(`deixa a tabela incompleta se acaba ${caso}`, async () => {
      const conteudo = `<worksheet><sheetData>${ANA}${fecho}`;
      const { todas, fim } = unicaTabela(await lerPartes(partesDoXlsx({ [FOLHA]: conteudo })));
      assert.deepEqual(todas, [LINHA_DA_ANA]);
      assert.deepEqual(fim.avisos, [CORROMPIDA]);
    });
  }

  it("deixa a tabela incompleta se tem bytes que não são de um texto", async () => {
    const inteira = Buffer.from(montarFolha(ANA + BETO));
    // O byte inválido vem depois das linhas; lido de uma vez, ele invalida também o que o cerca.
    const depois = Buffer.concat([inteira, Buffer.from([0xff])]);
    // Um caractere de dois bytes que acaba no primeiro.
    const cortado = Buffer.concat([inteira, Buffer.from([0xc3])]);
    for (const conteudo of [depois, cortado]) {
      const partes = partesDoXlsx({ [FOLHA]: conteudo }).map((p) => ({ ...p, comprimida: false }));
      const arquivo = new ArquivoAosPoucos(montarZip(partes));
      const { todas, fim } = unicaTabela(await juntarEventos(lerPlanilha(arquivo)));
      assert.deepEqual(todas, [LINHA_DA_ANA, LINHA_DO_BETO]);
      assert.deepEqual(fim.avisos, [CORROMPIDA]);
    }
  });
});

describe("o que o ZIP diz de cada parte", () => {
  /**
   * Monta um XLSX com três linhas e a parte da aba descrita de outro jeito.
   *
   * @param {Partial<Parte>} troca O que o ZIP diz dela.
   * @returns {Parte[]} As partes.
   */
  const comFolha = (troca) =>
    partesDoXlsx({ [FOLHA]: montarFolha(ANA + BETO + CAIO) }).map((parte) =>
      parte.nome === FOLHA ? { ...parte, ...troca } : parte,
    );

  for (const { caso, troca } of [
    { caso: "o CRC-32 é outro", troca: { soma: 1 } },
    { caso: "o tamanho é menor", troca: { tamanho: 10 } },
    { caso: "o tamanho é maior", troca: { tamanho: 1_000_000 } },
  ]) {
    it(`deixa a tabela incompleta se não confere, com tudo o que saiu: ${caso}`, async () => {
      const { todas, fim } = unicaTabela(await lerPartes(comFolha(troca)));
      assert.deepEqual(todas, [LINHA_DA_ANA, LINHA_DO_BETO, LINHA_DO_CAIO]);
      assert.equal(fim.completa, false);
      assert.deepEqual(fim.avisos, [{ codigo: "parte-corrompida", aba: 1 }]);
    });
  }

  it("é conferido com o CRC-32 do conteúdo inteiro, em partes de qualquer tamanho", async () => {
    // Comentários de tamanhos seguidos: o fim da parte cai em cada resto da divisão por oito.
    for (let sobra = 0; sobra < 8; sobra += 1) {
      const depois = `<!--${"x".repeat(sobra)}-->`;
      const { fim } = unicaTabela(await lerLinhas(ANA, depois));
      assert.deepEqual(fim.avisos, [], `com ${sobra} caracteres a mais`);
    }
  });

  for (const { caso, troca } of [
    { caso: "um método que o leitor não conhece", troca: { metodo: 9, comprimida: false } },
    { caso: "bytes que não se descompactam", troca: { metodo: 8, comprimida: false } },
    { caso: "um lugar que não é o dela", troca: { inicio: 5 } },
  ]) {
    it(`recusa o arquivo como corrompido se a única aba tem ${caso}`, async () => {
      const leitura = await juntarEventos(lerPlanilha(new Blob([montarZip(comFolha(troca))])));
      assert.equal(leitura.arquivo?.formato, "xlsx");
      assert.equal(leitura.recusa, "corrompido");
    });
  }
});

describe("a falha numa aba", () => {
  it("não impede a leitura das outras", async () => {
    const { tabelas, avisos } = await lerPartes(
      partesComAbas([
        { nome: "Um", conteudo: montarFolha(ANA) },
        { nome: "Dois", conteudo: montarFolha(`${ANA}<row r="x"/>`) },
        { nome: "Três", conteudo: `<!DOCTYPE a>${montarFolha(ANA)}` },
        { nome: "Quatro", conteudo: null },
        { nome: "Cinco", conteudo: montarFolha(BETO) },
      ]),
    );
    assert.deepEqual(
      tabelas.map(({ inicio, todas, fim }) => ({ aba: inicio.aba, todas, avisos: fim.avisos })),
      [
        { aba: 1, todas: [LINHA_DA_ANA], avisos: [] },
        { aba: 2, todas: [LINHA_DA_ANA], avisos: [{ codigo: "parte-corrompida", aba: 2 }] },
        { aba: 5, todas: [LINHA_DO_BETO], avisos: [] },
      ],
    );
    assert.deepEqual(
      tabelas.map(({ fim }) => fim.completa),
      [true, false, true],
    );
    assert.deepEqual(avisos, [
      { codigo: "aba-nao-lida", aba: 3, motivo: "parte-corrompida" },
      { codigo: "aba-nao-lida", aba: 4, motivo: "parte-corrompida" },
    ]);
  });

  it("recusa o arquivo se a linha zero vem antes de todas", async () => {
    const leitura = await lerLinhas(`<row r="0">${celulaDeTexto("A0", "Ana")}</row>`);
    assert.equal(leitura.recusa, "corrompido");
  });

  it("recusa o arquivo se nenhuma outra tem dados", async () => {
    const leitura = await lerPartes(
      partesComAbas([
        { nome: "Um", conteudo: montarFolha("") },
        { nome: "Dois", conteudo: null },
      ]),
    );
    assert.equal(leitura.recusa, "corrompido");
  });
});

describe("a pasta", () => {
  for (const { caso, trocas, motivo } of [
    {
      caso: "é de um documento de texto",
      trocas: { [PASTA]: "<w:document><w:sheet/></w:document>" },
      motivo: "tipo-desconhecido",
    },
    {
      caso: "não é apontada pela raiz",
      trocas: { "_rels/.rels": null },
      motivo: "tipo-desconhecido",
    },
    { caso: "não está no arquivo", trocas: { [PASTA]: null }, motivo: "corrompido" },
    { caso: "não tem abas", trocas: { [PASTA]: "<workbook/>" }, motivo: "corrompido" },
    {
      caso: "está malformada",
      trocas: { [PASTA]: '<workbook><sheet r:id="rId1"/>' },
      motivo: "corrompido",
    },
    { caso: "não tem relações", trocas: { [RELACOES_DA_PASTA]: null }, motivo: "corrompido" },
  ]) {
    it(`recusa o arquivo como ${motivo} se ${caso}`, async () => {
      const leitura = await lerPartes(partesDoXlsx(trocas));
      assert.equal(leitura.recusa, motivo);
    });
  }

  it("recusa o arquivo se uma parte dela não confere com o ZIP", async () => {
    for (const nome of [PASTA, RELACOES_DA_PASTA, "_rels/.rels"]) {
      const partes = partesDoXlsx().map((p) => (p.nome === nome ? { ...p, soma: 1 } : p));
      assert.deepEqual(
        await listar(new Blob([montarZip(partes)])),
        [{ tipo: "recusa", motivo: "corrompido" }],
        nome,
      );
    }
  });
});

/**
 * Quantas linhas sorteadas dão um arquivo bem maior do que o Node adianta antes de entregar o
 * primeiro pedaço descompactado: cerca de 32 KB no Windows e 128 KB nos outros sistemas.
 */
const QUANTAS_SORTEADAS = 30_000;

/**
 * Monta linhas com números sorteados, que não se compactam bem.
 *
 * @param {number} quantas Quantas linhas.
 * @returns {string} Os elementos `row`, a partir da linha 1.
 */
const sortearLinhas = (quantas) =>
  Array.from({ length: quantas }, (_, i) => {
    const valor = (Math.imul(i + 1, 0x9e3779b1) >>> 0) / 7;
    return `<row r="${i + 1}"><c r="A${i + 1}"><v>${valor}</v></c></row>`;
  }).join("");

describe("os limites do XLSX", () => {
  const tamanhoDe = (
    /** @type {Parte[]} */ partes,
    /** @type {(nome: string) => boolean} */ lida,
  ) =>
    partes
      .filter(({ nome }) => lida(nome))
      .reduce((total, { conteudo }) => total + Buffer.from(conteudo).length, 0);
  // Tudo o que o leitor descompacta: os tipos de conteúdo ficam de fora.
  const doLeitor = (/** @type {string} */ nome) => nome !== "[Content_Types].xml";

  it("contam tudo o que se descompacta, e a leitura para no último byte que cabe", async () => {
    const partes = partesDoXlsx({ [FOLHA]: montarFolha(ANA + BETO + CAIO) });
    const total = tamanhoDe(partes, doLeitor);
    const inteira = unicaTabela(await lerPartes(partes, { bytesDescompactados: total }));
    assert.equal(inteira.fim.completa, true);

    const { fim } = unicaTabela(await lerPartes(partes, { bytesDescompactados: total - 1 }));
    assert.equal(fim.completa, false);
    assert.deepEqual(fim.avisos, [{ codigo: "limite", aba: 1, limite: "bytesDescompactados" }]);

    // O corte cai dentro da última linha, e as duas primeiras chegaram.
    const fecho = "</t></is></c></row></sheetData></worksheet>".length;
    const cortada = unicaTabela(await lerPartes(partes, { bytesDescompactados: total - fecho }));
    assert.deepEqual(cortada.todas, [LINHA_DA_ANA, LINHA_DO_BETO]);
    assert.equal(cortada.fim.ultimaLinha, 2);
  });

  it("valem para a soma das abas", async () => {
    const partes = partesComAbas([
      { nome: "Um", conteudo: montarFolha(ANA) },
      { nome: "Dois", conteudo: montarFolha(BETO) },
    ]);
    const semASegunda = tamanhoDe(
      partes,
      (nome) => doLeitor(nome) && nome !== "xl/worksheets/sheet2.xml",
    );
    const { tabelas, avisos } = await lerPartes(partes, { bytesDescompactados: semASegunda });
    assert.deepEqual(
      tabelas.map(({ inicio, fim }) => ({ aba: inicio.aba, completa: fim.completa })),
      [{ aba: 1, completa: true }],
    );
    assert.deepEqual(avisos, [{ codigo: "aba-nao-lida", aba: 2, motivo: "limite" }]);
  });

  describe("numa expansão exagerada", () => {
    // 50 MB de espaços, que compactados não chegam a 60 KB, e depois deles o que não se compacta
    // bem: sem isto, o Node adiantaria o arquivo inteiro.
    const folha = montarFolha(
      ANA + BETO,
      " ".repeat(50_000_000) + sortearLinhas(QUANTAS_SORTEADAS),
    );

    for (const { caso, troca } of [
      { caso: "com o tamanho declarado", troca: {} },
      { caso: "com um tamanho falso, que caberia", troca: { tamanho: 100 } },
    ]) {
      it(`param a descompactação, ${caso}`, async () => {
        const partes = partesDoXlsx({ [FOLHA]: folha }).map((parte) =>
          parte.nome === FOLHA ? { ...parte, ...troca } : parte,
        );
        const bytes = montarZip(partes);
        assert.ok(bytes.length < 1_000_000, "o arquivo deveria ser pequeno");
        const arquivo = new ArquivoAosPoucos(bytes, { porPedaco: 16 });
        const leitura = await juntarEventos(lerPlanilha(arquivo, { bytesDescompactados: 100_000 }));
        const { todas, fim } = unicaTabela(leitura);
        assert.deepEqual(todas, [LINHA_DA_ANA, LINHA_DO_BETO]);
        assert.deepEqual(fim.avisos, [{ codigo: "limite", aba: 1, limite: "bytesDescompactados" }]);
        const { entregues, abertos } = arquivo.acompanhamento;
        // Fora o que o Node adianta, o resto nem chega a ser pedido.
        assert.ok(entregues < bytes.length / 2, `leu ${entregues} de ${bytes.length} bytes`);
        assert.equal(abertos, 0);
      });
    }
  });

  it("incluem um para cada parte de estrutura", async () => {
    const pasta = partesDoXlsx().find(({ nome }) => nome === PASTA)?.conteudo;
    // Maior que o diretório do ZIP, que tem o mesmo limite.
    const partes = partesDoXlsx({ [PASTA]: `${pasta}<!--${"x".repeat(5_000)}-->` });
    const tamanho = tamanhoDe(partes, (nome) => nome === PASTA);
    const lida = await lerPartes(partes, { bytesPorParteDeEstrutura: tamanho });
    assert.equal(unicaTabela(lida).fim.completa, true);
    const recusada = await lerPartes(partes, { bytesPorParteDeEstrutura: tamanho - 1 });
    assert.equal(recusada.recusa, "limite");
  });

  for (const { caso, defeito, reducoes, limite } of [
    {
      caso: "de colunas",
      defeito: '<row r="3"><c r="C3"><v>1</v></c></row>',
      reducoes: { colunas: 3 },
      limite: "colunas",
    },
    {
      caso: "de elementos abertos",
      // `worksheet`, `sheetData` e mais cinco: um a mais do que as linhas de antes têm.
      defeito: "<a>".repeat(5) + "</a>".repeat(5),
      reducoes: { elementosAbertos: 7 },
      limite: "elementosAbertos",
    },
    {
      caso: "de caracteres de uma marcação que chega ao fim",
      defeito: `<a b="${"x".repeat(191)}"/>`,
      reducoes: { caracteresPorMarcacao: 200 },
      limite: "caracteresPorMarcacao",
    },
  ]) {
    it(`incluem o ${caso}, com o valor do limite aceito`, async () => {
      const linhas = ANA + BETO + defeito;
      const noLimite = unicaTabela(await lerLinhas(linhas, "", reducoes));
      assert.equal(noLimite.fim.completa, true);

      const [[nome, valor] = ["", 0]] = Object.entries(reducoes);
      const alem = unicaTabela(await lerLinhas(linhas, "", { [nome]: valor - 1 }));
      assert.deepEqual(alem.todas, [LINHA_DA_ANA, LINHA_DO_BETO]);
      assert.equal(alem.fim.completa, false);
      assert.deepEqual(alem.fim.avisos, [{ codigo: "limite", aba: 1, limite }]);
    });
  }

  it("incluem o de caracteres de uma marcação que nunca acaba", async () => {
    const linhas = `${ANA}${BETO}<a b="${"x".repeat(1_000)}`;
    const { fim } = unicaTabela(await lerLinhas(linhas, "", { caracteresPorMarcacao: 200 }));
    assert.deepEqual(fim.avisos, [{ codigo: "limite", aba: 1, limite: "caracteresPorMarcacao" }]);
  });

  it("deixam a tabela ter as 16.384 colunas do Excel, e nem uma a mais", async () => {
    // A de 16.384 é lida em "as linhas e as células". Com milhões delas, montar a tabela pararia o
    // programa.
    for (const endereco of ["XFE3", "ZZZZZZZZ3"]) {
      const { fim } = unicaTabela(
        await lerLinhas(`${ANA}<row r="3"><c r="${endereco}"><v>1</v></c></row>`),
      );
      assert.deepEqual(fim.avisos, [{ codigo: "limite", aba: 1, limite: "colunas" }]);
    }
  });
});

describe("a leitura que não chega ao fim", () => {
  const linhas = sortearLinhas(QUANTAS_SORTEADAS);

  for (const { caso, comprimida } of [
    { caso: "compactada", comprimida: true },
    { caso: "sem compactar", comprimida: false },
  ]) {
    const bytes = montarZip(
      partesDoXlsx({ [FOLHA]: montarFolha(linhas) }).map((parte) => ({ ...parte, comprimida })),
    );

    it(`devolve as linhas já lidas se o sistema para de entregar uma parte ${caso}`, async () => {
      const arquivo = new ArquivoAosPoucos(bytes, {
        porPedaco: 512,
        falhaEm: Math.floor(bytes.length / 2),
      });
      const leitura = await juntarEventos(lerPlanilha(arquivo));
      const { todas, fim } = unicaTabela(leitura);
      assert.ok(
        todas.length > 100 && todas.length < QUANTAS_SORTEADAS,
        `leu ${todas.length} linhas`,
      );
      assert.equal(fim.completa, false);
      assert.equal(fim.ultimaLinha, todas.length);
      assert.deepEqual(fim.avisos, [{ codigo: "leitura-interrompida", aba: 1 }]);
      assert.equal(arquivo.acompanhamento.abertos, 0);
    });

    for (const ultimo of /** @type {const} */ (["arquivo", "tabela", "linhas"])) {
      it(`libera a parte ${caso} se quem lê para no evento "${ultimo}"`, async () => {
        const arquivo = new ArquivoAosPoucos(bytes, { porPedaco: 512 });
        let parou = false;
        for await (const { tipo } of lerPlanilha(arquivo, { linhasPorLote: 100 })) {
          if (tipo !== ultimo) continue;
          parou = true;
          break;
        }
        const { entregues, abertos } = arquivo.acompanhamento;
        assert.equal(parou, true);
        assert.equal(abertos, 0);
        assert.ok(entregues > 0 && entregues < bytes.length, `leu ${entregues} bytes`);
      });
    }
  }
});

describe("os avisos e as recusas de um XLSX", () => {
  // Não aparece em nenhum código nem mensagem do leitor: se sair num aviso, veio da planilha.
  const PLANTADO = "Zuleica Plantada";
  const CERTA = `<row r="1">${celulaDeTexto("A1", PLANTADO)}</row>`;
  const parte = `xl/${PLANTADO}.xml`;

  for (const { caso, conteudo, reducoes, codigo } of [
    {
      caso: "parte malformada",
      conteudo: montarFolha(`${CERTA}<${PLANTADO}`),
      codigo: "parte-corrompida",
    },
    {
      caso: "endereço que não existe",
      conteudo: montarFolha(`${CERTA}<row r="${PLANTADO}"/>`),
      codigo: "parte-corrompida",
    },
    {
      caso: "texto ausente",
      conteudo: montarFolha(`${CERTA}<row><c t="s"><v>${PLANTADO}</v></c></row>`),
      codigo: "texto-ausente",
    },
    {
      caso: "limite",
      conteudo: montarFolha(`${CERTA}<row><c/><c/></row>`),
      reducoes: { colunas: 1 },
      codigo: "limite",
    },
    { caso: "recusa", conteudo: `<${PLANTADO}`, codigo: "corrompido" },
  ]) {
    it(`não repetem o conteúdo: ${caso}`, async () => {
      const bytes = montarZip(partesComAbas([{ nome: PLANTADO, conteudo, parte }]));
      const eventos = await listar(new File([bytes], `${PLANTADO}.xlsx`), reducoes);
      const texto = inspect(
        eventos.filter(({ tipo }) => tipo !== "tabela" && tipo !== "linhas"),
        { depth: Infinity, maxArrayLength: Infinity, maxStringLength: Infinity },
      );
      assert.ok(texto.includes(codigo), "o caso não chegou a produzir o aviso");
      assert.equal(texto.includes(PLANTADO), false);
    });
  }

  it("são a única parte sem o conteúdo: o texto plantado sai na tabela", async () => {
    const partes = partesComAbas([{ nome: PLANTADO, conteudo: montarFolha(CERTA), parte }]);
    const { inicio, todas } = unicaTabela(await lerPartes(partes));
    assert.equal(inicio.nome, PLANTADO);
    assert.deepEqual(todas, [linha(1, [PLANTADO])]);
  });
});
