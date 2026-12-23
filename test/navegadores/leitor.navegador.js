/**
 * @file O leitor no Chromium, no Firefox e no WebKit: os mesmos eventos que saem no Node.
 *
 * A descompactação, os decodificadores de texto e o `Blob` são de cada navegador. A página recebe
 * os módulos do motor por interceptação, sem servidor nem rede, e escolhe planilhas inventadas,
 * gravadas numa pasta temporária. Cada uma é lida de dois jeitos:
 *
 * - do disco, nos pedaços que o navegador quiser. O tamanho deles muda de uma leitura para a outra,
 *   e nada aqui depende dele;
 * - cortada em pedaços de tamanho fixo e ímpar, que dividem caracteres e marcações.
 *
 * O nome não termina em `.test.js` de propósito: `pnpm test` não pede navegador instalado. Este
 * arquivo roda com `pnpm test:navegadores`.
 */

// @ts-check

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { chromium, firefox, webkit } from "playwright";

import { lerPlanilha } from "../../public/js/motor/planilha/ler-planilha.js";
import {
  BOM_BE,
  BOM_LE,
  BOM_UTF8,
  montar,
  utf16be,
  utf16le,
  utf8,
  windows1252,
} from "../ajudas/codificar.js";
import {
  celulaDaLista,
  celulaDeTexto,
  cortarNoMeio,
  estragarParte,
  montarFolha,
  montarTextos,
  montarZip,
  partesComAbas,
} from "../ajudas/montar-xlsx.js";

/** @import { Browser, Page } from "playwright" */
/** @import { Evento } from "../../public/js/motor/planilha/ler-planilha.js" */
/** @import { Linha } from "../../public/js/motor/planilha/tabela.js" */
/** @import { Parte } from "../ajudas/montar-xlsx.js" */

const PUBLIC = fileURLToPath(new URL("../../public", import.meta.url));
const AJUDAS = fileURLToPath(new URL("../ajudas", import.meta.url));

// O endereço não existe: toda requisição é respondida aqui ou recusada.
const PAGINA = "http://rastrodado.test/";
const MOTOR = "/js/motor/";
const LEITOR = `${MOTOR}planilha/ler-planilha.js`;
// A única ajuda dos testes que a página recebe: corta o arquivo.
const CORTE = "/blob-controlado.js";

// Ímpar, para dividir também os pares de bytes do UTF-16.
const BYTES_POR_PEDACO = 4_099;

// ---------------------------------------------------------------------------
// AS PLANILHAS
// Do disco, o WebKit entrega até 512 KB por vez, mais que os outros: toda planilha passa disso.
// ---------------------------------------------------------------------------

const LINHAS_DO_CSV = 14_000;
const LINHAS_DO_XLSX = 20_000;
const PRIMEIRA_ABA = "xl/worksheets/sheet1.xml";

/**
 * Escreve um CSV com cabeçalho.
 *
 * @param {string} celula O texto que se repete em cada linha.
 * @returns {string} O conteúdo.
 */
const csv = (celula) => {
  const linhas = Array.from({ length: LINHAS_DO_CSV }, (_, i) => `${i};${celula};Ângela`);
  return `código;descrição;mãe\n${linhas.join("\n")}\n`;
};

// O emoji ocupa quatro bytes no UTF-8 e no UTF-16: mais lugares para um corte.
const TEXTO = csv("José pôs a ação à mão 😃😃😃😃😃");

// O Windows-1252 dá um caractere a cada byte de 0x80 a 0x9F, onde o Latin-1 só tem controles.
const DE_80_A_9F = Array.from({ length: 0x20 }, (_, i) => 0x80 + i);
const TEXTO_DO_WINDOWS = montar(
  windows1252(csv("José pôs a ação à mão, por 10 € \u2013 \u201cZé\u201d")),
  windows1252("fim;"),
  DE_80_A_9F,
  windows1252(";Ângela\n"),
);

/**
 * Escreve um texto que quase não se compacta, sempre o mesmo para o mesmo número.
 *
 * @param {string | number} semente De onde ele sai.
 * @returns {string} O texto, de 64 caracteres.
 */
const embaralhado = (semente) => createHash("sha256").update(`${semente}`).digest("hex");

/**
 * Monta um XLSX em que a lista de textos e a primeira aba passam, cada uma, do pedaço do WebKit.
 *
 * @param {string} [nome] O caminho da parte que muda; sem ele, nenhuma.
 * @param {(parte: Parte) => Parte} [mudar] Recebe a parte certa e devolve a que vai para o arquivo.
 * @returns {Uint8Array<ArrayBuffer>} Os bytes.
 */
const montarXlsx = (nome, mudar = (parte) => parte) => {
  const numeros = Array.from({ length: LINHAS_DO_XLSX }, (_, i) => i);
  const cabecalho = ["código", "descrição", "observação", "ativo", "escondida"]
    .map((nome, i) => celulaDeTexto(`${"ABCDE"[i]}1`, nome))
    .join("");
  const linhas = numeros.map((i) => {
    const r = i + 2;
    return (
      `<row r="${r}"><c r="A${r}"><v>${i / 8}</v></c>${celulaDaLista(`B${r}`, i)}` +
      celulaDeTexto(`C${r}`, `não ${embaralhado(`linha ${i}`)}`) +
      `<c r="D${r}" t="b"><v>${i % 2}</v></c>${celulaDeTexto(`E${r}`, "ç")}</row>`
    );
  });
  const partes = partesComAbas(
    [
      {
        nome: "Clientes",
        conteudo: montarFolha(
          `<row r="1">${cabecalho}</row>${linhas.join("")}`,
          "",
          '<cols><col min="5" max="5" hidden="1"/></cols>',
        ),
      },
      {
        nome: "Anotações",
        estado: "hidden",
        conteudo: montarFolha(`<row r="1">${celulaDeTexto("A1", "única")}</row>`),
      },
    ],
    montarTextos(numeros.map((i) => `<si><t>ação ${embaralhado(i)}</t></si>`).join("")),
  );
  return montarZip(partes.map((parte) => (parte.nome === nome ? mudar(parte) : parte)));
};

/**
 * @typedef {object} Planilha
 * @property {string} caso O que ela é.
 * @property {Uint8Array<ArrayBuffer>} bytes O conteúdo.
 * @property {Partial<Evento>} [arquivo] O evento `arquivo` esperado; sem ele, a leitura é recusada.
 * @property {number[]} linhas Quantas linhas de dados tem cada tabela.
 * @property {"nada" | "conferência" | "linhas"} [falta="nada"] O que falta na primeira tabela:
 *   nada, só a conferência do que foi lido, ou as linhas depois do dano.
 */

/** @type {Planilha[]} */
const PLANILHAS = [
  ...[
    { caso: "UTF-8 sem BOM", bytes: montar(utf8(TEXTO)), codificacao: "utf-8" },
    { caso: "UTF-8 com BOM", bytes: montar(BOM_UTF8, utf8(TEXTO)), codificacao: "utf-8" },
    {
      caso: "UTF-16 com BOM, byte menor antes",
      bytes: montar(BOM_LE, utf16le(TEXTO)),
      codificacao: "utf-16le",
    },
    {
      caso: "UTF-16 com BOM, byte maior antes",
      bytes: montar(BOM_BE, utf16be(TEXTO)),
      codificacao: "utf-16be",
    },
    {
      caso: "UTF-16 sem BOM, byte menor antes",
      bytes: montar(utf16le(TEXTO)),
      codificacao: "utf-16le",
    },
    {
      caso: "UTF-16 sem BOM, byte maior antes",
      bytes: montar(utf16be(TEXTO)),
      codificacao: "utf-16be",
    },
  ].map(({ caso, bytes, codificacao }) => ({
    caso: `CSV em ${caso}`,
    bytes,
    arquivo: /** @type {Partial<Evento>} */ ({
      tipo: "arquivo",
      formato: "csv",
      codificacao,
      separador: ";",
    }),
    linhas: [LINHAS_DO_CSV],
  })),
  {
    caso: "CSV em Windows-1252",
    bytes: TEXTO_DO_WINDOWS,
    arquivo: { tipo: "arquivo", formato: "csv", codificacao: "windows-1252", separador: ";" },
    linhas: [LINHAS_DO_CSV + 1],
  },
  {
    caso: "XLSX com lista de textos, coluna e aba ocultas",
    bytes: montarXlsx(),
    arquivo: { tipo: "arquivo", formato: "xlsx", codificacao: null, separador: null },
    linhas: [LINHAS_DO_XLSX, 0],
  },
  {
    caso: "XLSX com uma aba que não confere com o ZIP",
    bytes: montarXlsx(PRIMEIRA_ABA, (parte) => ({ ...parte, soma: 1 })),
    arquivo: { tipo: "arquivo", formato: "xlsx", codificacao: null, separador: null },
    linhas: [LINHAS_DO_XLSX, 0],
    falta: "conferência",
  },
  {
    caso: "XLSX com uma aba cortada no meio",
    bytes: montarXlsx(PRIMEIRA_ABA, (parte) => estragarParte(parte, cortarNoMeio)),
    arquivo: { tipo: "arquivo", formato: "xlsx", codificacao: null, separador: null },
    linhas: [LINHAS_DO_XLSX, 0],
    falta: "linhas",
  },
  {
    caso: "um PDF",
    bytes: montar(utf8(`%PDF-1.7\n${TEXTO}`)),
    linhas: [],
  },
];

// ---------------------------------------------------------------------------
// A LEITURA NOS DOIS LADOS
// O Node é a referência: o que ele deve ler de cada planilha já está nos outros testes.
// ---------------------------------------------------------------------------

/**
 * Lê uma planilha no Node, e confere que o resultado é o que ela pede: se a referência fosse
 * sempre uma recusa, o navegador que recusasse tudo passaria.
 *
 * @param {Planilha} planilha A planilha.
 * @returns {Promise<Evento[]>} Os eventos.
 */
const lerNoNode = async ({ bytes, arquivo, linhas, falta = "nada" }) => {
  /** @type {Evento[]} */
  const eventos = [];
  for await (const evento of lerPlanilha(new Blob([bytes]))) eventos.push(evento);

  if (arquivo === undefined) {
    assert.deepEqual(eventos, [{ tipo: "recusa", motivo: "tipo-desconhecido" }]);
    return eventos;
  }
  assert.deepEqual(eventos[0], arquivo);
  assert.deepEqual(eventos.at(-1), { tipo: "fim", avisos: [] });
  const fins = eventos.filter((evento) => evento.tipo === "fim-da-tabela");
  assert.deepEqual(
    fins.map(({ completa }) => completa),
    linhas.map((_, i) => i > 0 || falta === "nada"),
  );
  const lidas = fins.map(({ totalDeLinhas }) => totalDeLinhas);
  if (falta === "linhas") {
    const [daPrimeira = 0] = lidas.splice(0, 1, LINHAS_DO_XLSX);
    assert.ok(daPrimeira > 1_000 && daPrimeira < LINHAS_DO_XLSX, `leu ${daPrimeira} linhas`);
  }
  assert.deepEqual(lidas, linhas);
  return eventos;
};

/**
 * Escolhe um arquivo na página e o lê ali.
 *
 * @param {Page} pagina A página aberta.
 * @param {string} caminho O arquivo, no disco.
 * @param {number | null} porPedaco Os bytes de cada pedaço; `null` para ler o arquivo do disco,
 *   como o navegador o entregar.
 * @returns {Promise<Evento[]>} Os eventos.
 */
const lerNoNavegador = async (pagina, caminho, porPedaco) => {
  const campo = pagina.locator("input");
  await campo.setInputFiles(caminho);
  // A função roda dentro da página, e não enxerga nada deste arquivo.
  return campo.evaluate(
    async (elemento, { leitor, corte, tamanho }) => {
      const escolhido = /** @type {HTMLInputElement} */ (elemento).files?.[0];
      if (!escolhido) throw new Error("a página não recebeu o arquivo");

      let arquivo = escolhido;
      if (tamanho !== null) {
        const { ArquivoAosPoucos } = await import(corte);
        const bytes = new Uint8Array(await escolhido.arrayBuffer());
        arquivo = new ArquivoAosPoucos(bytes, { porPedaco: tamanho });
      }
      const { lerPlanilha } = await import(leitor);
      const eventos = [];
      for await (const evento of lerPlanilha(arquivo)) eventos.push(evento);
      return eventos;
    },
    { leitor: LEITOR, corte: CORTE, tamanho: porPedaco },
  );
};

/**
 * Separa as linhas da primeira tabela do restante de uma leitura que parou no meio. Quantas linhas
 * chegam antes da falha muda com o navegador e com o momento: quando a descompactação falha, o que
 * já saiu dela e ainda não foi lido se perde.
 *
 * @param {Evento[]} eventos Os eventos.
 * @returns {{ linhas: Linha[], restante: Evento[] }} As linhas, e os outros eventos sem o total e a
 *   última linha da tabela, já conferidos com elas.
 */
const separarLinhas = (eventos) => {
  const fim = eventos.findIndex(({ tipo }) => tipo === "fim-da-tabela");
  const linhas = eventos
    .slice(0, fim)
    .flatMap((evento) => (evento.tipo === "linhas" ? evento.linhas : []));
  assert.ok(linhas.length > 1_000, `leu ${linhas.length} linhas`);

  const restante = eventos.flatMap((evento, i) => {
    if (i < fim && evento.tipo === "linhas") return [];
    if (i !== fim || evento.tipo !== "fim-da-tabela") return [evento];
    assert.equal(evento.totalDeLinhas, linhas.length);
    assert.equal(evento.ultimaLinha, linhas.at(-1)?.numero);
    return [{ ...evento, totalDeLinhas: 0, ultimaLinha: null }];
  });
  return { linhas, restante };
};

/**
 * Confere que o navegador leu o mesmo que o Node.
 *
 * @param {Evento[]} eventos O que o navegador leu.
 * @param {Evento[]} esperados O que o Node leu.
 */
const conferirIguais = (eventos, esperados) => {
  // Um evento por vez: a diferença entre as planilhas inteiras seria ilegível.
  esperados.forEach((esperado, i) => assert.deepEqual(eventos[i], esperado));
  assert.equal(eventos.length, esperados.length);
};

/** @type {string} */
let pasta;

before(async () => {
  pasta = await mkdtemp(join(tmpdir(), "rastrodado-navegadores-"));
  await Promise.all(
    PLANILHAS.map(({ bytes }, indice) => writeFile(join(pasta, `${indice}`), bytes)),
  );
});

after(async () => {
  await rm(pasta, { recursive: true, force: true });
});

for (const { nome, motor } of [
  { nome: "Chromium", motor: chromium },
  { nome: "Firefox", motor: firefox },
  { nome: "WebKit", motor: webkit },
]) {
  describe(`o leitor no ${nome}`, () => {
    /** @type {Browser | undefined} */
    let navegador;
    /** @type {Page} */
    let pagina;
    /** @type {string[]} */
    let recusadas = [];

    before(async () => {
      navegador = await motor.launch();
      pagina = await navegador.newPage();
      await pagina.route("**/*", async (rota) => {
        const endereco = rota.request().url();
        const { origin, pathname } = new URL(endereco);
        if (endereco === PAGINA) {
          await rota.fulfill({ contentType: "text/html", body: '<input type="file">' });
        } else if (`${origin}/` === PAGINA && pathname.startsWith(MOTOR)) {
          await rota.fulfill({ path: join(PUBLIC, pathname) });
        } else if (endereco === new URL(CORTE, PAGINA).href) {
          await rota.fulfill({ path: join(AJUDAS, CORTE) });
        } else {
          recusadas.push(endereco);
          await rota.abort();
        }
      });
      await pagina.goto(PAGINA);
    });

    after(async () => {
      await navegador?.close();
    });

    beforeEach(() => {
      recusadas = [];
    });

    it("tem recusado o pedido a qualquer outro endereço", async () => {
      const pedido = pagina.evaluate((endereco) => fetch(endereco), `${PAGINA}outro`);
      await assert.rejects(pedido);
      assert.deepEqual(recusadas, [`${PAGINA}outro`]);
    });

    PLANILHAS.forEach((planilha, indice) => {
      for (const { jeito, porPedaco } of [
        { jeito: "do disco", porPedaco: null },
        { jeito: "em pedaços pequenos", porPedaco: BYTES_POR_PEDACO },
      ]) {
        it(`dá o mesmo resultado do Node, ${jeito}: ${planilha.caso}`, async () => {
          const esperados = await lerNoNode(planilha);
          const eventos = await lerNoNavegador(pagina, join(pasta, `${indice}`), porPedaco);

          if (planilha.falta === "linhas") {
            const lido = separarLinhas(eventos);
            const esperado = separarLinhas(esperados);
            const emComum = Math.min(lido.linhas.length, esperado.linhas.length);
            assert.deepEqual(lido.linhas.slice(0, emComum), esperado.linhas.slice(0, emComum));
            conferirIguais(lido.restante, esperado.restante);
          } else {
            conferirIguais(eventos, esperados);
          }
          assert.deepEqual(recusadas, []);
        });
      }
    });
  });
}
