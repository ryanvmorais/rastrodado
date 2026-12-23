/**
 * @file Testes do formato: o que é recusado, com que motivo, e o CSV que só parece outra coisa.
 *
 * Cada recusa é comparada com a lista inteira de eventos: nada sai antes dela, nem o conteúdo.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { lerPlanilha } from "../../public/js/motor/planilha/ler-planilha.js";
import { juntarEventos } from "../ajudas/juntar-eventos.js";
import { ler, linha, unicaTabela } from "../ajudas/ler-csv.js";

/** @import { Evento } from "../../public/js/motor/planilha/ler-planilha.js" */

/**
 * Lê um arquivo e junta os eventos numa lista.
 *
 * @param {BlobPart} conteudo O texto ou os bytes.
 * @param {string} [nome="planilha.csv"] O nome do arquivo.
 * @returns {Promise<Evento[]>} Os eventos, na ordem.
 */
const listar = async (conteudo, nome = "planilha.csv") => {
  const lista = [];
  for await (const evento of lerPlanilha(new File([conteudo], nome))) lista.push(evento);
  return lista;
};

const TABELA = "<table><tr><td>Ana</td></tr></table>";

describe("o HTML salvo como planilha", () => {
  const CASOS = [
    { caso: "a declaração do tipo", texto: `<!DOCTYPE html><p>${TABELA}` },
    { caso: "html", texto: "<html><p>Ana" },
    { caso: "head", texto: "<head></head>Ana" },
    { caso: "body", texto: "<body>Ana" },
    { caso: "meta", texto: '<meta charset="utf-8">Ana' },
    { caso: "title", texto: "<title>Clientes</title>Ana" },
    { caso: "style", texto: "<style>td { color: red }</style>Ana" },
    { caso: "link", texto: '<link rel="stylesheet">Ana' },
    { caso: "script", texto: "<script></script>Ana" },
    { caso: "table", texto: TABELA },
    { caso: "table com atributo", texto: '<table border="1"><tr><td>Ana' },
    { caso: "outro elemento, com uma tabela dentro", texto: `<div>\n${TABELA}</div>` },
    { caso: "maiúsculas", texto: TABELA.toUpperCase() },
    { caso: "outro elemento e tabela, em maiúsculas", texto: `<DIV>${TABELA.toUpperCase()}` },
    { caso: "espaços e quebras antes", texto: `\r\n\t ${TABELA}` },
    { caso: "comentários antes", texto: `<!-- a > b -->\n<!-- c -->\n${TABELA}` },
    { caso: "a declaração de XML antes", texto: `<?xml version="1.0"?>\n${TABELA}` },
  ];

  for (const { caso, texto } of CASOS) {
    it(`é recusado com o motivo dele: começa com ${caso}`, async () => {
      assert.deepEqual(await listar(texto), [{ tipo: "recusa", motivo: "html" }]);
    });
  }

  it("é reconhecido depois de descoberta a codificação", async () => {
    const eventos = await listar(Uint8Array.from(Buffer.from(TABELA, "utf16le")));
    assert.deepEqual(eventos, [{ tipo: "recusa", motivo: "html" }]);
  });
});

describe("o arquivo que não é planilha", () => {
  for (const { caso, conteudo } of [
    { caso: "PDF", conteudo: "%PDF-1.7\n1 0 obj\n" },
    { caso: "RTF", conteudo: "{\\rtf1\\ansi Ana}" },
    { caso: "XML", conteudo: '<?xml version="1.0"?>\n<clientes><nome>Ana</nome></clientes>' },
    { caso: "SVG", conteudo: '<svg xmlns="http://www.w3.org/2000/svg"></svg>' },
    {
      caso: "PNG",
      conteudo: Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d),
    },
    {
      caso: "JPEG",
      conteudo: Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1),
    },
  ]) {
    it(`é recusado como tipo desconhecido: ${caso}`, async () => {
      assert.deepEqual(await listar(conteudo), [{ tipo: "recusa", motivo: "tipo-desconhecido" }]);
    });
  }

  // De 0 a 31, os que um texto não tem.
  const DE_BINARIO = [
    0, 1, 2, 3, 4, 5, 6, 7, 8, 11, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 28, 29, 30, 31,
  ];
  for (const codigo of DE_BINARIO) {
    it(`é denunciado pelo caractere de controle ${codigo}`, async () => {
      const eventos = await listar(`nome;cidade\nAna${String.fromCharCode(codigo)};Recife\n`);
      assert.deepEqual(eventos, [{ tipo: "recusa", motivo: "tipo-desconhecido" }]);
    });
  }

  it("tem o controle procurado só nos primeiros 1.024 caracteres", async () => {
    const antes = "nome;cidade\n".padEnd(1_023, "x");
    assert.deepEqual(await listar(`${antes}\0;y\n`), [
      { tipo: "recusa", motivo: "tipo-desconhecido" },
    ]);
    const { todas } = unicaTabela(await ler(`${antes}x\0;y\n`));
    assert.deepEqual(todas.at(-1), linha(2, [`${antes.slice(12)}x\0`, "y"]));
  });
});

describe("o CSV que só parece outra coisa", () => {
  it("é lido em UTF-16 mesmo com caracteres nulos nas células", async () => {
    const texto = "nome;cidade\nAna\0\0;Recife\n";
    // Em UTF-8, o mesmo texto é recusado: ali o nulo é sinal de arquivo binário.
    assert.equal((await ler(texto)).recusa, "tipo-desconhecido");
    const bytes = Uint8Array.from([0xff, 0xfe, ...Buffer.from(texto, "utf16le")]);
    const { todas } = unicaTabela(await juntarEventos(lerPlanilha(new Blob([bytes]))));
    assert.deepEqual(todas, [linha(1, ["nome", "cidade"]), linha(2, ["Ana\0\0", "Recife"])]);
  });

  for (const { caso, celula } of [
    { caso: "um elemento de formatação", celula: "<b>nome</b>" },
    { caso: "um elemento sem tabela no arquivo", celula: "<div>" },
    { caso: "um nome que começa como o de um elemento", celula: "<tabela>" },
    { caso: "outro nome parecido", celula: "<titlecase>" },
    { caso: "um comentário que não fecha", celula: "<!-- nome" },
    { caso: "o nome de um tipo de arquivo", celula: "PDF-1" },
    { caso: "uma chave", celula: "{nome}" },
    { caso: "um sinal de menor", celula: "< 18" },
    { caso: "as letras de um ZIP", celula: "PK" },
  ]) {
    it(`é lido como CSV: a primeira célula é ${caso}`, async () => {
      const { todas } = unicaTabela(await ler(`${celula};cidade\nAna;Recife\n`));
      assert.deepEqual(todas, [linha(1, [celula, "cidade"]), linha(2, ["Ana", "Recife"])]);
    });
  }

  for (const primeira of ["nome", "< 18"]) {
    it(`é lido como CSV com HTML dentro das células: começa com "${primeira}"`, async () => {
      const { todas } = unicaTabela(await ler(`${primeira};obs\nAna;${TABELA}\n`));
      assert.deepEqual(todas, [linha(1, [primeira, "obs"]), linha(2, ["Ana", TABELA])]);
    });
  }

  for (const { caso, controle } of [
    { caso: "a quebra de página", controle: "\f" },
    { caso: "o fim de arquivo do DOS", controle: "\x1A" },
    { caso: "o ESC", controle: "\x1B" },
  ]) {
    it(`é lido como CSV com um controle que texto tem: ${caso}`, async () => {
      const { todas } = unicaTabela(await ler(`nome;cidade\nAna${controle};Recife\n`));
      assert.deepEqual(todas, [
        linha(1, ["nome", "cidade"]),
        linha(2, [`Ana${controle}`, "Recife"]),
      ]);
    });
  }
});

describe("a extensão", () => {
  it("não muda o resultado", async () => {
    const csv = "nome;idade\nAna;31\n";
    const certa = await listar(csv, "clientes.csv");
    assert.equal(certa.at(-1)?.tipo, "fim");
    assert.deepEqual(await listar(csv, "clientes.xls"), certa);
    assert.deepEqual(await listar(TABELA, "clientes.xls"), await listar(TABELA, "clientes.csv"));
  });
});
