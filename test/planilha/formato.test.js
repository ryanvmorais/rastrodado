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
import { montarOle } from "../ajudas/montar-ole.js";
import { montarZip, partesDoXlsx } from "../ajudas/montar-xlsx.js";

/** @import { Evento } from "../../public/js/motor/planilha/ler-planilha.js" */
/** @import { Limites } from "../../public/js/motor/planilha/limites.js" */
/** @import { MotivoDeRecusa } from "../../public/js/motor/planilha/avisos.js" */
/** @import { Parte } from "../ajudas/montar-xlsx.js" */

/**
 * Lê um arquivo e junta os eventos numa lista.
 *
 * @param {BlobPart} conteudo O texto ou os bytes.
 * @param {string} [nome="planilha.csv"] O nome do arquivo.
 * @param {Partial<Limites>} [reducoes] Limites menores.
 * @returns {Promise<Evento[]>} Os eventos, na ordem.
 */
const listar = async (conteudo, nome = "planilha.csv", reducoes) => {
  const lista = [];
  for await (const evento of lerPlanilha(new File([conteudo], nome), reducoes)) lista.push(evento);
  return lista;
};

/**
 * Escreve a leitura esperada de um arquivo recusado.
 *
 * @param {MotivoDeRecusa} motivo Por que ele não foi lido.
 * @returns {Evento[]} O único evento.
 */
const recusa = (motivo) => [{ tipo: "recusa", motivo }];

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

describe("a referência do Git LFS no lugar da planilha", () => {
  const VERSAO = "version https://git-lfs.github.com/spec/v1";
  const OID = `oid sha256:${"0".repeat(64)}`;
  const REFERENCIA = `${VERSAO}\n${OID}\nsize 12345\n`;

  for (const nome of ["clientes.csv", "clientes.xlsx"]) {
    it(`é recusada com o motivo dela: ${nome}`, async () => {
      assert.deepEqual(await listar(REFERENCIA, nome), recusa("git-lfs"));
    });
  }

  it("é reconhecida com uma extensão do Git LFS e com as quebras de linha do Windows", async () => {
    const texto = `${VERSAO}\next-0-foo sha256:${"1".repeat(64)}\n${OID}\nsize 12345\n`;
    assert.deepEqual(await listar(texto.replaceAll("\n", "\r\n")), recusa("git-lfs"));
  });

  it("não é confundida com um CSV que cita o endereço dela", async () => {
    const texto = "nome;link\nLFS;https://git-lfs.github.com/spec/v1\n";
    const { todas } = unicaTabela(await ler(texto));
    assert.deepEqual(todas.at(-1), linha(2, ["LFS", "https://git-lfs.github.com/spec/v1"]));
  });

  it("não é confundida com um CSV em que a primeira coluna se chama version", async () => {
    const { todas } = unicaTabela(await ler(`version;link\n1;${VERSAO}\n`));
    assert.deepEqual(todas.at(-1), linha(2, ["1", VERSAO]));
  });
});

describe("o arquivo que não é planilha", () => {
  for (const { caso, conteudo } of [
    { caso: "PDF", conteudo: "%PDF-1.7\n1 0 obj\n" },
    { caso: "RTF", conteudo: "{\\rtf1\\ansi Ana}" },
    { caso: "XML", conteudo: '<?xml version="1.0"?>\n<clientes><nome>Ana</nome></clientes>' },
    { caso: "XML com a declaração em maiúsculas", conteudo: '<?XML version="1.0"?>\n<CLIENTES/>' },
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

// ---------------------------------------------------------------------------
// OS BINÁRIOS
// ---------------------------------------------------------------------------

const TIPO_DO_ODS = "application/vnd.oasis.opendocument.spreadsheet";

/**
 * Monta as partes de um OpenDocument.
 *
 * @param {string} tipo O que o arquivo diz ser.
 * @returns {Parte[]} As partes, com a do tipo na frente e sem compactar, como manda o padrão.
 */
const partesDoOpenDocument = (tipo) => [
  { nome: "mimetype", conteudo: tipo, comprimida: false },
  { nome: "content.xml", conteudo: "<office:document-content/>" },
];

// No XLSB, a pasta de trabalho é binária. O leitor só olha o nome dela.
const PARTES_DO_XLSB = partesDoXlsx({ "xl/workbook.xml": null, "xl/workbook.bin": "x" });

const ODS = montarZip(partesDoOpenDocument(TIPO_DO_ODS));
const XLSB = montarZip(PARTES_DO_XLSB);

/**
 * Copia um arquivo com um número trocado.
 *
 * @param {Uint8Array<ArrayBuffer>} bytes O arquivo.
 * @param {number} posicao Onde o número está.
 * @param {number} valor O novo, em 4 bytes.
 * @returns {Uint8Array<ArrayBuffer>} A cópia.
 */
const trocarNumero = (bytes, posicao, valor) => {
  const copia = bytes.slice();
  new DataView(copia.buffer).setUint32(posicao, valor, true);
  return copia;
};

/**
 * @typedef {object} CasoDeRecusa
 * @property {string} caso O que o arquivo é.
 * @property {string} extensao A extensão certa dele.
 * @property {MotivoDeRecusa} motivo Por que ele não é lido.
 * @property {Uint8Array<ArrayBuffer>} bytes O conteúdo.
 */

describe("a planilha de um formato que o leitor não abre", () => {
  /** @type {CasoDeRecusa[]} */
  const CASOS = [
    { caso: "XLSB", extensao: "xlsb", motivo: "xlsb", bytes: XLSB },
    {
      caso: "XLSB com o nome da parte em maiúsculas e fora da pasta",
      extensao: "xlsb",
      motivo: "xlsb",
      bytes: montarZip([{ nome: "WORKBOOK.BIN", conteudo: "x" }]),
    },
    { caso: "ODS", extensao: "ods", motivo: "ods", bytes: ODS },
    {
      caso: "ODS com a parte do tipo compactada",
      extensao: "ods",
      motivo: "ods",
      bytes: montarZip(
        partesDoOpenDocument(TIPO_DO_ODS).map((parte) => ({ ...parte, comprimida: true })),
      ),
    },
    {
      caso: "modelo de ODS",
      extensao: "ots",
      motivo: "ods",
      bytes: montarZip(partesDoOpenDocument(`${TIPO_DO_ODS}-template`)),
    },
    {
      caso: "XLS",
      extensao: "xls",
      motivo: "xls-antigo",
      bytes: montarOle(["\x05SummaryInformation", "Workbook", "\x05DocumentSummaryInformation"])
        .bytes,
    },
    {
      caso: "XLS do Excel 95",
      extensao: "xls",
      motivo: "xls-antigo",
      bytes: montarOle(["Book"]).bytes,
    },
    {
      caso: "XLS com o nome em maiúsculas",
      extensao: "xls",
      motivo: "xls-antigo",
      bytes: montarOle(["WORKBOOK"]).bytes,
    },
    {
      caso: "XLSX com senha",
      extensao: "xlsx",
      motivo: "com-senha",
      bytes: montarOle(["EncryptedPackage", "EncryptionInfo"]).bytes,
    },
    {
      caso: "XLSX num ZIP com senha",
      extensao: "xlsx",
      motivo: "com-senha",
      bytes: montarZip(
        partesDoXlsx().map((parte) => ({ ...parte, cifrada: parte.nome === "xl/workbook.xml" })),
      ),
    },
    {
      caso: "XLSB num ZIP com senha",
      extensao: "xlsb",
      motivo: "com-senha",
      bytes: montarZip(PARTES_DO_XLSB.map((parte) => ({ ...parte, cifrada: true }))),
    },
  ];

  for (const { caso, extensao, motivo, bytes } of CASOS) {
    it(`é recusada com o motivo dela, seja qual for a extensão: ${caso}`, async () => {
      assert.deepEqual(await listar(bytes, `clientes.${extensao}`), recusa(motivo));
      assert.deepEqual(await listar(bytes, "clientes.csv"), recusa(motivo));
    });
  }

  for (const { caso, comeco } of [
    { caso: "Excel 2", comeco: [0x09, 0x00, 0x04, 0x00] },
    { caso: "Excel 3", comeco: [0x09, 0x02, 0x06, 0x00] },
    { caso: "Excel 4", comeco: [0x09, 0x04, 0x06, 0x00] },
    { caso: "Excel 5", comeco: [0x09, 0x08, 0x08, 0x00] },
    { caso: "Excel 97", comeco: [0x09, 0x08, 0x10, 0x00] },
  ]) {
    it(`é recusada como XLS antigo mesmo sem o contêiner: ${caso}`, async () => {
      const bytes = Uint8Array.from([...comeco, 0, 0, 0x10, 0, 0, 0, 0, 0, 0x0a, 0, 0, 0]);
      assert.deepEqual(await listar(bytes, "clientes.xls"), recusa("xls-antigo"));
    });
  }
});

describe("o binário que não é planilha", () => {
  for (const { caso, bytes } of [
    {
      caso: "DOCX",
      bytes: montarZip([
        { nome: "[Content_Types].xml", conteudo: "<Types/>" },
        { nome: "word/document.xml", conteudo: "<w:document/>" },
      ]),
    },
    {
      caso: "texto do OpenDocument",
      bytes: montarZip(partesDoOpenDocument("application/vnd.oasis.opendocument.text")),
    },
    {
      caso: "ZIP com um arquivo de nome parecido com o do XLSB",
      bytes: montarZip([{ nome: "meu-workbook.bin", conteudo: "x" }]),
    },
    { caso: "ZIP vazio", bytes: montarZip([]) },
    {
      caso: "ZIP em que nada vem antes do fim do diretório",
      bytes: Uint8Array.from([...Buffer.from("PK\x03\x04"), ...montarZip([])]),
    },
    { caso: "DOC", bytes: montarOle(["WordDocument", "1Table"]).bytes },
    {
      caso: "DOC com uma planilha inserida",
      bytes: montarOle(["WordDocument"], { dentro: ["Workbook", "Book", "EncryptedPackage"] })
        .bytes,
    },
  ]) {
    it(`é recusado como tipo desconhecido: ${caso}`, async () => {
      assert.deepEqual(await listar(bytes), recusa("tipo-desconhecido"));
    });
  }
});

describe("o ZIP", () => {
  // O ODS é o caso que lê também os dados de uma parte, e não só o nome.
  const PARTES = [{ nome: "content.xml", conteudo: "<a/>" }, ...partesDoOpenDocument(TIPO_DO_ODS)];

  it("é lido no formato dos arquivos grandes", async () => {
    assert.deepEqual(await listar(montarZip(PARTES, { zip64: true })), recusa("ods"));
  });

  for (const zip64 of [false, true]) {
    it(`é lido com o maior comentário no fim${zip64 ? ", no formato grande" : ""}`, async () => {
      const bytes = montarZip(PARTES, { zip64, comentario: "x".repeat(0xffff) });
      assert.deepEqual(await listar(bytes), recusa("ods"));
    });
  }

  it("tem o diretório procurado do fim para o começo", async () => {
    // Um ZIP guardado sem compactar dentro de outro: a assinatura dele aparece antes da verdadeira.
    const dentro = montarZip([{ nome: "word/document.xml", conteudo: "x" }]);
    const bytes = montarZip([
      ...PARTES,
      { nome: "anexo.zip", conteudo: dentro, comprimida: false },
    ]);
    assert.deepEqual(await listar(bytes), recusa("ods"));
  });

  it("é recusado como corrompido se foi cortado, seja onde for", async () => {
    for (const zip64 of [false, true]) {
      const bytes = montarZip(PARTES, { zip64 });
      for (let fim = 4; fim < bytes.length; fim += 1) {
        assert.deepEqual(await listar(bytes.slice(0, fim)), recusa("corrompido"), `em ${fim}`);
      }
    }
  });

  for (const { caso, trocarFim } of [
    { caso: "a mais", trocarFim: (/** @type {number} */ certa) => certa + 1 },
    { caso: "a menos", trocarFim: (/** @type {number} */ certa) => certa - 1 },
  ]) {
    it(`é recusado como corrompido se o diretório diz ter uma parte ${caso}`, async () => {
      const bytes = montarZip(PARTES, {
        trocarFim: ({ quantidade }) => ({ quantidade: trocarFim(quantidade) }),
      });
      assert.deepEqual(await listar(bytes), recusa("corrompido"));
    });
  }

  for (const { caso, troca } of [
    { caso: "começa fora do lugar", troca: { inicio: 1 } },
    // Maior que o limite: um tamanho que não cabe no arquivo é defeito, e não excesso.
    { caso: "não cabe no arquivo", troca: { tamanho: 1_000_000_000 } },
  ]) {
    it(`é recusado como corrompido se o diretório ${caso}`, async () => {
      const bytes = montarZip(PARTES, { trocarFim: () => troca });
      assert.deepEqual(await listar(bytes), recusa("corrompido"));
    });
  }

  it("é recusado como corrompido se o diretório acaba no meio de uma entrada", async () => {
    // Os cortes caem na parte fixa da última entrada e no nome dela.
    for (const corte of [1, "content.xml".length + 30]) {
      const bytes = montarZip(PARTES, {
        trocarFim: ({ tamanho }) => ({ tamanho: tamanho - corte }),
      });
      assert.deepEqual(await listar(bytes), recusa("corrompido"), `corte de ${corte}`);
    }
  });

  it("é recusado como corrompido se falta o campo com os números grandes", async () => {
    const bytes = montarZip(PARTES);
    // O tamanho da primeira entrada passa a dizer que está num campo que ela não tem.
    const entrada = Buffer.from(bytes).indexOf("PK\x01\x02");
    assert.deepEqual(
      await listar(trocarNumero(bytes, entrada + 20, 0xffffffff)),
      recusa("corrompido"),
    );
  });

  it("é recusado como corrompido se o campo com os números grandes foi cortado", async () => {
    // O campo diz ter os três números, de 8 bytes cada um, e acaba no primeiro.
    const extras = [0x01, 0, 24, 0, 1, 0, 0, 0, 0, 0, 0, 0];
    const partes = PARTES.map((parte) => ({ ...parte, extras }));
    assert.deepEqual(await listar(montarZip(partes, { zip64: true })), recusa("corrompido"));
  });

  it("é lido mesmo com sobras no lugar dos campos extras", async () => {
    const partes = PARTES.map((parte) => ({ ...parte, extras: [0, 0, 0] }));
    assert.deepEqual(await listar(montarZip(partes)), recusa("ods"));
  });

  for (const { caso, posicao } of [
    { caso: "no lugar de outra coisa", posicao: 0 },
    { caso: "depois do fim do arquivo", posicao: 1_000_000 },
  ]) {
    it(`é recusado como corrompido se o fim do diretório grande está ${caso}`, async () => {
      const bytes = montarZip(PARTES, { zip64: true });
      const localizador = Buffer.from(bytes).indexOf("PK\x06\x07");
      assert.deepEqual(
        await listar(trocarNumero(bytes, localizador + 8, posicao)),
        recusa("corrompido"),
      );
    });
  }

  for (const { caso, inicio } of [
    { caso: "no lugar de outra coisa", inicio: 100 },
    { caso: "depois do fim do arquivo", inicio: 1_000_000 },
  ]) {
    it(`é recusado como corrompido se a parte do tipo está ${caso}`, async () => {
      // Só zeros: lidos como cabeçalho, dariam uma parte sem nome e com dados de outro tipo.
      const zeros = { nome: "zeros", conteudo: new Uint8Array(500), comprimida: false };
      const [tipo, ...outras] = partesDoOpenDocument(TIPO_DO_ODS);
      const bytes = montarZip(
        [zeros, { ...tipo, inicio }, ...outras].map((p) => /** @type {Parte} */ (p)),
      );
      assert.deepEqual(await listar(bytes), recusa("corrompido"));
    });
  }

  it("é recusado como corrompido se a parte do tipo passa do fim do arquivo", async () => {
    const entrada = Buffer.from(ODS).indexOf("PK\x01\x02");
    assert.deepEqual(
      await listar(trocarNumero(ODS, entrada + 20, 1_000_000)),
      recusa("corrompido"),
    );
  });

  it("tem o diretório lido até o limite, e nem um byte a mais", async () => {
    let bytesDoDiretorio = 0;
    const bytes = montarZip(PARTES, {
      trocarFim: ({ tamanho }) => {
        bytesDoDiretorio = tamanho;
        return {};
      },
    });
    assert.ok(bytesDoDiretorio > 0);
    assert.deepEqual(
      await listar(bytes, "a.ods", { bytesPorParteDeEstrutura: bytesDoDiretorio }),
      recusa("ods"),
    );
    assert.deepEqual(
      await listar(bytes, "a.ods", { bytesPorParteDeEstrutura: bytesDoDiretorio - 1 }),
      recusa("limite"),
    );
  });
});

describe("o contêiner OLE", () => {
  // Dois setores de diretório, com o nome que decide em cada posição: na árvore, ele passa pelo
  // alto, pelos dois lados e pelo segundo setor.
  const OUTROS = ["a", "b", "c", "d", "e", "f"];
  for (let posicao = 0; posicao <= OUTROS.length; posicao += 1) {
    it(`tem o nome achado na posição ${posicao + 1} do diretório`, async () => {
      const { bytes, setoresDoDiretorio } = montarOle([
        ...OUTROS.slice(0, posicao),
        "Workbook",
        ...OUTROS.slice(posicao),
      ]);
      assert.equal(setoresDoDiretorio.length, 2);
      assert.deepEqual(await listar(bytes), recusa("xls-antigo"));
    });
  }

  it("é lido com setores de 4.096 bytes", async () => {
    const { bytes } = montarOle(["Workbook"], { expoente: 12 });
    assert.deepEqual(await listar(bytes), recusa("xls-antigo"));
  });

  for (const { caso, antes } of [
    { caso: "um setor", antes: 14_000 },
    { caso: "dois setores", antes: 31_000 },
  ]) {
    it(`é lido quando a lista da tabela continua em mais ${caso}`, async () => {
      const { bytes } = montarOle(["Workbook"], { antes });
      assert.equal(new DataView(bytes.buffer).getUint32(72, true), antes === 14_000 ? 1 : 2);
      assert.deepEqual(await listar(bytes), recusa("xls-antigo"));
    });
  }

  for (const antes of [0, 14_000]) {
    it(`é lido se a lista acaba com a marca de setor sem uso, com ${antes} setores`, async () => {
      const { bytes } = montarOle(["Workbook"], { antes, fimDaExtensao: 0xffffffff });
      assert.deepEqual(await listar(bytes), recusa("xls-antigo"));
    });
  }

  it("é recusado como corrompido se foi cortado, seja onde for", async () => {
    const { bytes, setoresDoDiretorio, posicaoDoSetor } = montarOle(["Workbook"]);
    // O que vem depois do último setor do diretório não faz falta.
    const necessarios = posicaoDoSetor((setoresDoDiretorio.at(-1) ?? 0) + 1);
    for (let fim = 4; fim < necessarios; fim += 1) {
      assert.deepEqual(await listar(bytes.slice(0, fim)), recusa("corrompido"), `em ${fim}`);
    }
    assert.deepEqual(await listar(bytes.slice(0, necessarios)), recusa("xls-antigo"));
  });

  it("é recusado como corrompido se o tamanho do setor não existe", async () => {
    const { bytes } = montarOle(["Workbook"]);
    // Com setores de 2 bytes, nenhum número de 4 caberia num deles.
    bytes[30] = 1;
    assert.deepEqual(await listar(trocarNumero(bytes, 48, 0)), recusa("corrompido"));
  });

  it("é recusado como corrompido se o diretório volta a um setor já lido", async () => {
    const { bytes, setoresDoDiretorio, posicaoNaTabela } = montarOle(["Workbook"]);
    const [setor = 0] = setoresDoDiretorio;
    assert.deepEqual(
      await listar(trocarNumero(bytes, posicaoNaTabela(setor), setor)),
      recusa("corrompido"),
    );
  });

  it("é recusado como corrompido se o diretório aponta para fora da tabela", async () => {
    const { bytes } = montarOle(["Workbook"], { antes: 200 });
    // Só o endereço do primeiro setor da tabela fica na lista, e o diretório está no segundo.
    assert.deepEqual(await listar(trocarNumero(bytes, 80, 0xffffffff)), recusa("corrompido"));
  });

  it("é recusado como corrompido se o diretório passa do que a tabela cobre", async () => {
    // Sem a extensão, a lista só tem os 109 primeiros setores da tabela.
    const { bytes } = montarOle(["Workbook"], { antes: 14_000 });
    assert.deepEqual(await listar(trocarNumero(bytes, 68, 0xfffffffe)), recusa("corrompido"));
  });

  for (const tamanho of [0, 0xffff]) {
    it(`é lido mesmo com um nome de tamanho impossível: ${tamanho}`, async () => {
      const { bytes, setoresDoDiretorio, posicaoDoSetor } = montarOle(["Workbook"]);
      // A entrada do nome é a segunda. Ele deixa de ser o do XLS, porque não se sabe onde acaba.
      const entrada = posicaoDoSetor(setoresDoDiretorio[0] ?? 0) + 128;
      new DataView(bytes.buffer).setUint16(entrada + 64, tamanho, true);
      assert.deepEqual(await listar(bytes), recusa("tipo-desconhecido"));
    });
  }

  it("não prende a leitura se os nomes apontam uns para os outros em círculo", async () => {
    const { bytes, setoresDoDiretorio, posicaoDoSetor } = montarOle(["WordDocument"]);
    // O vizinho da única entrada da raiz passa a ser ela mesma.
    const entrada = posicaoDoSetor(setoresDoDiretorio[0] ?? 0) + 128;
    assert.deepEqual(
      await listar(trocarNumero(bytes, entrada + 68, 1)),
      recusa("tipo-desconhecido"),
    );
  });

  it("tem o diretório lido até o limite, e nem um setor a mais", async () => {
    const { bytes, setoresDoDiretorio } = montarOle(["Workbook", ...OUTROS]);
    const bytesDoDiretorio = setoresDoDiretorio.length * 512;
    assert.deepEqual(
      await listar(bytes, "a.xls", { bytesPorParteDeEstrutura: bytesDoDiretorio }),
      recusa("xls-antigo"),
    );
    assert.deepEqual(
      await listar(bytes, "a.xls", { bytesPorParteDeEstrutura: bytesDoDiretorio - 1 }),
      recusa("limite"),
    );
  });
});

describe("o binário que o sistema deixa de entregar", () => {
  it("é recusado como leitura interrompida", async () => {
    // Os primeiros bytes chegam, e o arquivo some antes de o fim dele ser lido.
    class ArquivoApagado extends Blob {
      leituras = 0;

      /**
       * @param {number} [inicio] O primeiro byte.
       * @param {number} [fim] O que vem depois do último.
       * @returns {Blob} O trecho, que só na primeira vez pode ser lido.
       */
      slice(inicio, fim) {
        this.leituras += 1;
        const trecho = super.slice(inicio, fim);
        if (this.leituras > 1) {
          trecho.arrayBuffer = () => Promise.reject(new Error("clientes.xlsb sumiu"));
        }
        return trecho;
      }
    }
    const arquivo = new ArquivoApagado([XLSB]);
    const lista = [];
    for await (const evento of lerPlanilha(arquivo)) lista.push(evento);
    assert.equal(arquivo.leituras, 2);
    assert.deepEqual(lista, recusa("leitura-interrompida"));
  });
});

// ---------------------------------------------------------------------------
// O TEXTO QUE NÃO É OUTRA COISA
// ---------------------------------------------------------------------------

describe("o CSV que só parece outra coisa", () => {
  const COM_NULOS = "nome;cidade\nAna\0\0;Recife\n";

  for (const { ordem, bytes } of [
    { ordem: "LE", bytes: [0xff, 0xfe, ...Buffer.from(COM_NULOS, "utf16le")] },
    { ordem: "BE", bytes: [0xfe, 0xff, ...Buffer.from(COM_NULOS, "utf16le").swap16()] },
  ]) {
    it(`é lido em UTF-16 ${ordem} mesmo com caracteres nulos nas células`, async () => {
      // Em UTF-8, o mesmo texto é recusado: ali o nulo é sinal de arquivo binário.
      assert.equal((await ler(COM_NULOS)).recusa, "tipo-desconhecido");
      const arquivo = new Blob([Uint8Array.from(bytes)]);
      const { todas } = unicaTabela(await juntarEventos(lerPlanilha(arquivo)));
      assert.deepEqual(todas, [linha(1, ["nome", "cidade"]), linha(2, ["Ana\0\0", "Recife"])]);
    });
  }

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
