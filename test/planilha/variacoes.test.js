/**
 * @file Testes das variações válidas do formato: o mesmo arquivo, gravado como outros programas o
 * gravam, dá a mesma leitura.
 *
 * O arquivo de partida é escrito como o Excel escreve. Cada variação muda uma coisa nele inteiro, e
 * nenhuma muda o que ele diz. O Excel abre todas e mostra os mesmos valores.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { unicaTabela } from "../ajudas/ler-csv.js";
import { comValores, lerLinhas, lerPartes } from "../ajudas/ler-xlsx.js";
import {
  celulaDaLista,
  celulaDeTexto,
  montarFolha,
  montarTextos,
  montarZip,
  partesComAbas,
} from "../ajudas/montar-xlsx.js";

/** @import { OpcoesDaLeitura } from "../ajudas/ler-xlsx.js" */
/** @import { Parte } from "../ajudas/montar-xlsx.js" */

const RELACOES_DA_PASTA = "xl/_rels/workbook.xml.rels";
const PRIMEIRA_ABA = "xl/worksheets/sheet1.xml";

// Sem célula nem linha vazia no meio: tirados os endereços, a posição de cada uma é a mesma.
const PARTES = partesComAbas(
  [
    {
      nome: "Clientes &amp; Filhos",
      conteudo: montarFolha(
        `<row r="1">${celulaDaLista("A1", 0)}${celulaDaLista("B1", 1)}${celulaDaLista("C1", 2)}</row>` +
          `<row r="2">${celulaDeTexto("A2", "Ana &lt;Lima&gt;")}<c r="B2"><v>31.5</v></c>` +
          '<c r="C2" t="b"><v>1</v></c></row>' +
          `<row r="3">${celulaDaLista("A3", 3)}<c r="B3"><f>B2*2</f><v>63</v></c>` +
          '<c r="C3" t="e"><v>#N/A</v></c></row>',
        "",
        '<cols><col min="2" max="2" hidden="1"/></cols>',
      ),
    },
    {
      nome: "Notas",
      conteudo: montarFolha('<row r="1"><c r="A1"><v>7</v></c></row>'),
      estado: "hidden",
    },
  ],
  montarTextos(
    "<si><t>nome</t></si><si><r><t>ida</t></r><r><t>de</t></r></si><si><t>ativo</t></si>" +
      "<si><t>José\nda Silva 🙂</t></si>",
  ),
);

/**
 * Muda o XML de algumas partes.
 *
 * @param {(xml: string) => string | Uint8Array} mudar Recebe o de cada uma e devolve o novo.
 * @param {(nome: string) => boolean} [quais] Diz quais mudam; sem ele, todas.
 * @returns {Parte[]} As partes do arquivo de partida, com a mudança.
 */
const comXml = (mudar, quais = () => true) =>
  PARTES.map((parte) =>
    quais(parte.nome) ? { ...parte, conteudo: mudar(String(parte.conteudo)) } : parte,
  );

/**
 * Muda o caminho das partes, sem mudar quem aponta para elas.
 *
 * @param {(nome: string) => string} mudar Recebe o de cada uma e devolve o novo.
 * @returns {Parte[]} As partes do arquivo de partida, com a mudança.
 */
const comNomes = (mudar) => PARTES.map((parte) => ({ ...parte, nome: mudar(parte.nome) }));

/**
 * Muda como a pasta aponta as abas e a lista de textos.
 *
 * @param {string | RegExp} de O que procurar nas relações.
 * @param {string} para O que pôr no lugar.
 * @returns {Parte[]} As partes do arquivo de partida, com a mudança.
 */
const comRelacoes = (de, para) =>
  comXml(
    (xml) => xml.replaceAll(de, para),
    (nome) => nome === RELACOES_DA_PASTA,
  );

/**
 * Escreve um XML em UTF-16, com a marca que diz a ordem dos bytes.
 *
 * @param {string} xml O texto.
 * @returns {Buffer} Os bytes, do menor para o maior.
 */
const emUtf16 = (xml) => Buffer.from(`\u{FEFF}${xml.replace("UTF-8", "UTF-16")}`, "utf16le");

/** @type {{ caso: string, partes: Parte[], opcoes?: OpcoesDaLeitura }[]} */
const VARIACOES = [
  {
    caso: "prefixo em todos os elementos",
    partes: comXml((xml) =>
      xml.replace(/<(\/?)([a-z])/gi, "<$1x:$2").replace('xmlns="', 'xmlns:x="'),
    ),
  },
  {
    caso: "aspas simples em todos os atributos",
    partes: comXml((xml) => xml.replace(/="([^"]*)"/g, "='$1'")),
  },
  {
    caso: "todo texto e todo valor em CDATA",
    partes: comXml((xml) =>
      xml.replace(
        /<(t|v|f)>([^<]+)</g,
        (_, nome, texto) =>
          `<${nome}><![CDATA[${texto.replace("&lt;", "<").replace("&gt;", ">")}]]><`,
      ),
    ),
  },
  {
    caso: "linhas e células sem endereço",
    partes: comXml((xml) => xml.replace(/<(row|c) r="[A-Z]*\d+"/g, "<$1")),
  },
  {
    caso: "aba de nome incomum",
    partes: comRelacoes("worksheets/sheet1.xml", "outra/dados.bin.xml").map((parte) =>
      parte.nome === PRIMEIRA_ABA ? { ...parte, nome: "xl/outra/dados.bin.xml" } : parte,
    ),
  },
  {
    caso: "caminhos absolutos nas relações",
    partes: comRelacoes('Target="', 'Target="/xl/'),
  },
  {
    caso: "a variante estrita do padrão",
    partes: comXml((xml) =>
      xml
        .replaceAll(
          "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
          "http://purl.oclc.org/ooxml/spreadsheetml/main",
        )
        .replaceAll(
          "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
          "http://purl.oclc.org/ooxml/officeDocument/relationships",
        )
        .replace("<workbook ", '<workbook conformance="strict" '),
    ),
  },
  {
    caso: "quebras de linha do Windows",
    partes: comXml((xml) => xml.replaceAll("\n", "\r\n")),
  },
  {
    caso: "quebras de linha do Mac antigo",
    partes: comXml((xml) => xml.replaceAll("\n", "\r")),
  },
  {
    caso: "os tamanhos depois de cada parte do ZIP",
    partes: PARTES,
    opcoes: { zip: { tamanhosDepois: true } },
  },
  // Daqui em diante, o segundo leitor não abre o arquivo ou não acha as abas.
  {
    caso: "barra invertida nos caminhos do ZIP",
    partes: comNomes((nome) => nome.replaceAll("/", "\\")),
    opcoes: { segundoLeitor: "difere" },
  },
  {
    caso: "barra invertida nas relações",
    partes: comRelacoes("worksheets/", "worksheets\\"),
    opcoes: { segundoLeitor: "difere" },
  },
  {
    caso: "barra invertida em caminhos absolutos",
    partes: comRelacoes('Target="', 'Target="\\xl\\'),
    opcoes: { segundoLeitor: "difere" },
  },
  {
    caso: "todas as partes em UTF-16, com as quebras de linha do Windows",
    partes: comXml((xml) => emUtf16(xml.replaceAll("\n", "\r\n"))),
    opcoes: { segundoLeitor: "difere" },
  },
  {
    caso: "todas as partes em UTF-16, com o byte maior antes",
    partes: comXml((xml) => emUtf16(xml).swap16()),
    opcoes: { segundoLeitor: "difere" },
  },
  {
    caso: "ZIP64",
    partes: PARTES,
    opcoes: { zip: { zip64: true }, segundoLeitor: "difere" },
  },
];

describe("as variações do formato", () => {
  it("partem de um arquivo com cada tipo de valor, uma coluna e uma aba ocultas", async () => {
    const { tabelas } = await lerPartes(PARTES);
    assert.deepEqual(
      tabelas.map(({ inicio, todas, fim }) => ({
        nome: inicio.nome,
        oculta: inicio.oculta,
        colunasOcultas: inicio.colunas.filter(({ oculta }) => oculta).map(({ nome }) => nome),
        todas,
        completa: fim.completa,
      })),
      [
        {
          nome: "Clientes & Filhos",
          oculta: false,
          colunasOcultas: ["idade"],
          todas: [
            comValores(1, { 1: "nome", 2: "idade", 3: "ativo" }),
            comValores(2, { 1: "Ana <Lima>", 2: 31.5, 3: true }),
            comValores(3, { 1: "José\nda Silva 🙂", 2: 63, 3: { erro: "#N/A" } }),
          ],
          completa: true,
        },
        {
          nome: "Notas",
          oculta: true,
          colunasOcultas: [],
          todas: [comValores(1, { 1: 7 })],
          completa: true,
        },
      ],
    );
  });

  for (const { caso, partes, opcoes } of VARIACOES) {
    it(`não mudam nada na leitura: ${caso}`, async () => {
      // Uma variação que não muda o arquivo passaria sem provar nada.
      assert.notDeepEqual(montarZip(partes, opcoes?.zip), montarZip(PARTES));
      assert.deepEqual(await lerPartes(partes, {}, opcoes), await lerPartes(PARTES));
    });
  }
});

describe("as quebras de linha dentro de um texto", () => {
  for (const { caso, gravado, valor } of [
    { caso: "como estão no arquivo", gravado: "a\r\nb\rc\nd\r\r\ne", valor: "a\nb\nc\nd\n\ne" },
    { caso: "em CDATA", gravado: "<![CDATA[a\r\nb\rc]]>", valor: "a\nb\nc" },
    { caso: "antes e depois de uma marcação", gravado: "a\r<!-- -->\nb", valor: "a\n\nb" },
    // A pessoa pode ter mesmo digitado um CR, e é assim que o Excel o grava.
    { caso: "escritas pelo número", gravado: "a&#13;&#10;b&#13;c", valor: "a\r\nb\rc" },
  ]) {
    it(`saem como o Excel as mostra: ${caso}`, async () => {
      const { todas } = unicaTabela(
        await lerLinhas(`<row r="1">${celulaDeTexto("A1", gravado)}</row>`),
      );
      assert.deepEqual(todas, [comValores(1, { 1: valor })]);
    });
  }
});
