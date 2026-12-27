/**
 * @file A análise no Chromium, no Firefox e no WebKit: o mesmo resultado que sai no Node.
 *
 * As expressões regulares, a troca de maiúsculas e a leitura dos arquivos são de cada navegador, e
 * uma diferença em qualquer delas mudaria uma contagem sem nenhum erro aparecer. As planilhas são
 * inventadas, com os documentos calculados ao rodar, e trazem cada tipo de dado em várias escritas.
 *
 * O nome não termina em `.test.js` de propósito: `pnpm test` não pede navegador instalado. Este
 * arquivo roda com `pnpm test:navegadores`.
 */

// @ts-check

import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";

import {
  abrirPagina,
  escolherArquivos,
  JEITOS_DE_LER,
  MOTOR,
  NAVEGADORES,
} from "../ajudas/abrir-navegador.js";
import { FICTICIOS } from "../ajudas/ficticios.js";
import { FORMAS_DIFICEIS } from "../ajudas/formas-dificeis.js";
import { juntarAnalise } from "../ajudas/juntar-analise.js";
import {
  comVerificadorErrado,
  montarCnpjs,
  montarCpfs,
  pontuarCnpj,
  pontuarCpf,
  semZeros,
} from "../ajudas/montar-documentos.js";
import {
  celulaDaLista,
  celulaDeTexto,
  montarFolha,
  montarTextos,
  montarZip,
  partesComAbas,
} from "../ajudas/montar-xlsx.js";

/** @import { Page } from "playwright" */
/** @import { Item } from "../../public/js/motor/analise/analisar-planilhas.js" */
/** @import { ItemPlanilha } from "../../public/js/motor/analise/analisar-planilhas.js" */
/** @import { PaginaAberta } from "../ajudas/abrir-navegador.js" */

const ANALISE = `${MOTOR}analise/analisar-planilhas.js`;
const [CPF = ""] = FICTICIOS.CPF;

// ---------------------------------------------------------------------------
// AS PESSOAS
// As duas planilhas têm mil pessoas em comum, escritas de um jeito em cada uma. Quem divide o
// e-mail, a empresa ou o telefone faz cada tipo ter uma contagem diferente.
// ---------------------------------------------------------------------------

const PESSOAS_POR_ARQUIVO = 3_000;
const PRIMEIRA_DO_XLSX = 2_000;
const PESSOAS = PRIMEIRA_DO_XLSX + PESSOAS_POR_ARQUIVO;
const PESSOAS_POR_EMAIL = 2;
const PESSOAS_POR_EMPRESA = 4;
const PESSOAS_POR_TELEFONE = 5;

// O zero do começo é o que uma planilha apaga.
const CPFS = montarCpfs(PESSOAS, "02");
const EMPRESAS = PESSOAS / PESSOAS_POR_EMPRESA;
const NUMERICOS = montarCnpjs(EMPRESAS, "02");
const COM_LETRAS = montarCnpjs(EMPRESAS, "Z7");

/**
 * Escolhe uma das escritas do mesmo dado.
 *
 * @param {string[]} escritas As escritas.
 * @param {number} vez Qual; passa da última e recomeça.
 * @returns {string} A escrita.
 */
const alternar = (escritas, vez) => escritas[vez % escritas.length] ?? "";

/**
 * Escreve os dados de uma pessoa.
 *
 * @param {number} pessoa Qual, a partir de 0.
 * @param {number} vez Muda a escrita, e não os dados.
 * @returns {{ cpf: string, empresa: string, email: string, telefone: string }} Os dados.
 */
const descrever = (pessoa, vez) => {
  const cpf = CPFS[pessoa] ?? "";
  const empresa = Math.floor(pessoa / PESSOAS_POR_EMPRESA);
  const cnpj = (empresa % 2 === 0 ? NUMERICOS : COM_LETRAS)[empresa] ?? "";
  const email = `José.Conceição+${Math.floor(pessoa / PESSOAS_POR_EMAIL)}@ação.example.com`;
  const fim = String(1_000 + Math.floor(pessoa / PESSOAS_POR_TELEFONE));
  return {
    cpf: alternar([pontuarCpf(cpf), cpf, semZeros(cpf)], vez),
    empresa: alternar([pontuarCnpj(cnpj), pontuarCnpj(cnpj).toLowerCase(), cnpj], vez),
    email: alternar([email, email.toUpperCase()], vez),
    telefone: alternar(
      [`(81) 98765-${fim}`, `+55 81 9 8765 ${fim}`, `81 98765 ${fim}`, `(081)98765.${fim}`],
      vez,
    ),
  };
};

// ---------------------------------------------------------------------------
// AS PLANILHAS
// ---------------------------------------------------------------------------

const UM_CERTO_EM = 50;

/**
 * Monta o CSV: os cinco tipos em colunas próprias, no meio de um texto, no título e no cabeçalho.
 *
 * @returns {string} O conteúdo.
 */
const montarCsv = () => {
  const linhas = CPFS.slice(0, PESSOAS_POR_ARQUIVO).map((cpf, i) => {
    const { cpf: documento, empresa, email, telefone } = descrever(i, i);
    const emTexto = descrever(i, 0);
    return [
      i,
      documento,
      alternar(["***.258.369-**", "•••.258.369-••", "xxx.258.369-XX"], i),
      empresa,
      email,
      telefone,
      `mãe: Ângela, CPF nº${emTexto.cpf}, ${email}, fone: ${emTexto.telefone}, CNPJ ${empresa}`,
      `${cpf},${CPFS[0]}`,
      // Quase nenhum confere: os poucos que conferem são coincidência.
      i % UM_CERTO_EM === 0 ? cpf : comVerificadorErrado(cpf),
      "não informado",
    ].join(";");
  });
  const { email } = descrever(0, 0);
  const cabecalho = [
    "ordem",
    "documento",
    "mascarado",
    "empresa",
    "contato",
    "telefone",
    "observação",
    "lista",
    "código",
    `cpf do cônjuge de ${email}`,
  ];
  return `${[`Relação de ${email}`, cabecalho.join(";"), ...linhas].join("\r\n")}\r\n`;
};

/**
 * Monta o XLSX: textos na lista e na célula, CPFs gravados como número, coluna e aba ocultas.
 *
 * @returns {Uint8Array<ArrayBuffer>} Os bytes.
 */
const montarXlsx = () => {
  const cabecalho = ["documento", "contato", "fone", "empresa", "telefone de recado"]
    .map((nome, i) => celulaDeTexto(`${"ABCDE"[i]}1`, nome))
    .join("");
  /** @type {string[]} */
  const textos = [];
  const linhas = Array.from({ length: PESSOAS_POR_ARQUIVO }, (_, i) => {
    const r = i + 2;
    // Outra escrita, para a mesma pessoa não ser igual, letra por letra, nas duas planilhas.
    const pessoa = PRIMEIRA_DO_XLSX + i;
    const { cpf, empresa, email, telefone } = descrever(pessoa, pessoa + 1);
    textos.push(email);
    return (
      `<row r="${r}">` +
      (/^[1-9]\d*$/.test(cpf) ? `<c r="A${r}"><v>${cpf}</v></c>` : celulaDeTexto(`A${r}`, cpf)) +
      celulaDaLista(`B${r}`, i) +
      celulaDeTexto(`C${r}`, telefone) +
      celulaDeTexto(`D${r}`, empresa) +
      `${celulaDeTexto(`E${r}`, "3333-4444")}</row>`
    );
  });
  const mascarados = ["•••.258.369-••", "***.258.369-**"]
    .map((cpf, i) => `<row r="${i + 2}">${celulaDeTexto(`A${i + 2}`, cpf)}</row>`)
    .join("");
  return montarZip(
    partesComAbas(
      [
        {
          nome: "Clientes",
          conteudo: montarFolha(
            `<row r="1">${cabecalho}</row>${linhas.join("")}`,
            "",
            '<cols><col min="4" max="4" hidden="1"/></cols>',
          ),
        },
        {
          nome: `Ficha ${CPF}`,
          estado: "hidden",
          conteudo: montarFolha(`<row r="1">${celulaDeTexto("A1", "cliente")}</row>${mascarados}`),
        },
      ],
      montarTextos(textos.map((texto) => `<si><t>${texto}</t></si>`).join("")),
    ),
  );
};

const TAMANHO_DA_CELULA = 100_000;

/**
 * Monta um CSV para cada forma difícil, com uma célula e um nome de coluna enormes e os dados só no
 * fim deles: um navegador que desistisse da busca no meio não os acharia.
 *
 * @returns {string[]} O conteúdo de cada um.
 */
const montarEnormes = () => {
  const { cpf, email, telefone } = descrever(0, 0);
  return FORMAS_DIFICEIS.map(({ pedaco }) => {
    const enorme = `x ${pedaco.repeat(Math.ceil(TAMANHO_DA_CELULA / pedaco.length))} fim ${cpf}`;
    return `ordem;campo;${enorme}\n1;${enorme} ${email} ${telefone};7\n2;;8\n`;
  });
};

// ---------------------------------------------------------------------------
// A REFERÊNCIA
// O que o Node deve achar está nos outros testes. Aqui se confere só que as planilhas têm o que
// prometem: com a referência vazia, o navegador que não achasse nada passaria.
// ---------------------------------------------------------------------------

/**
 * Escreve uma contagem a que não falta nada.
 *
 * @param {number} total Quantos.
 * @returns {{ total: number, parcial: boolean }} A contagem.
 */
const exato = (total) => ({ total, parcial: false });

/**
 * Resume os achados de cada coluna de um arquivo.
 *
 * @param {ItemPlanilha} item O arquivo.
 * @returns {string[][]} Por tabela, os tipos de cada coluna; o que só está no meio vem com "~".
 */
const resumirColunas = ({ tabelas }) =>
  tabelas.map(({ colunas }) =>
    colunas.map(({ achados }) =>
      achados.map(({ tipo, veredito }) => (veredito === "coluna" ? tipo : `~${tipo}`)).join(" "),
    ),
  );

/**
 * Confere o resultado do Node para o CSV e o XLSX.
 *
 * @param {Item[]} itens Os itens.
 * @returns {void}
 */
const conferirAsDuas = ([csv, xlsx, conjunto]) => {
  assert.ok(csv?.tipo === "planilha" && xlsx?.tipo === "planilha");
  assert.ok(conjunto?.tipo === "conjunto");
  assert.deepEqual(resumirColunas(csv), [
    [
      "",
      "cpf",
      "cpf-mascarado",
      "cnpj",
      "email",
      "telefone",
      "~cpf ~cnpj ~email ~telefone",
      "~cpf",
      "",
      "",
    ],
  ]);
  assert.deepEqual(resumirColunas(xlsx), [
    ["cpf", "email", "telefone", "cnpj", "telefone"],
    ["cpf-mascarado"],
  ]);
  assert.equal(csv.tabelas[0]?.colunas[8]?.coincidencias, PESSOAS_POR_ARQUIVO / UM_CERTO_EM);
  assert.equal(csv.tabelas[0]?.colunas[9]?.nomeOmitido, "contem-dado");
  assert.deepEqual(
    csv.tabelas[0]?.foraDosDados.map(({ tipo }) => tipo),
    ["email"],
  );
  assert.equal(xlsx.tabelas[1]?.nomeOmitido, "contem-dado");

  // O telefone de recado, igual em todas as linhas, é um a mais.
  assert.deepEqual(csv.distintos, {
    cpf: exato(3_000),
    cnpj: exato(750),
    email: exato(1_500),
    telefone: exato(600),
  });
  assert.deepEqual(xlsx.distintos, { ...csv.distintos, telefone: exato(601) });
  assert.deepEqual(conjunto.distintos, {
    cpf: exato(5_000),
    cnpj: exato(1_250),
    email: exato(2_500),
    telefone: exato(1_001),
  });
  assert.deepEqual(conjunto.pessoas.total, exato(5_000));
};

/**
 * Confere o resultado do Node para as células enormes.
 *
 * @param {Item[]} itens Os itens.
 * @returns {void}
 */
const conferirEnormes = (itens) => {
  assert.equal(itens.length, FORMAS_DIFICEIS.length + 1);
  for (const item of itens.slice(0, -1)) {
    assert.ok(item.tipo === "planilha");
    const colunas = item.tabelas[0]?.colunas ?? [];
    const tipos = colunas[1]?.achados.map(({ tipo }) => tipo) ?? [];
    for (const tipo of /** @type {const} */ (["cpf", "email", "telefone"])) {
      assert.ok(tipos.includes(tipo), `${tipo} não foi achado`);
    }
    assert.equal(colunas[2]?.nomeOmitido, "contem-dado");
  }
};

/**
 * @typedef {object} Caso
 * @property {string} caso O que se analisa.
 * @property {(string | Uint8Array<ArrayBuffer>)[]} conteudos O de cada arquivo.
 * @property {(itens: Item[]) => void} conferir Confere o resultado do Node.
 */

/** @type {Caso[]} */
const CASOS = [
  {
    caso: "um CSV e um XLSX com os cinco tipos",
    conteudos: [montarCsv(), montarXlsx()],
    conferir: conferirAsDuas,
  },
  {
    caso: "células e nomes de coluna enormes",
    conteudos: montarEnormes(),
    conferir: conferirEnormes,
  },
];

// ---------------------------------------------------------------------------
// A ANÁLISE NOS DOIS LADOS
// ---------------------------------------------------------------------------

/**
 * Escolhe arquivos na página e os analisa ali, juntos.
 *
 * @param {Page} pagina A página aberta.
 * @param {string[]} caminhos Os arquivos, no disco.
 * @param {number | null} porPedaco Os bytes de cada pedaço; `null` para o navegador escolher.
 * @returns {Promise<Item[]>} Os itens.
 */
const analisarNoNavegador = async (pagina, caminhos, porPedaco) => {
  const arquivos = await escolherArquivos(pagina, caminhos, porPedaco);
  try {
    // A função roda dentro da página, e não enxerga nada deste arquivo.
    return await arquivos.evaluate(async (lista, analise) => {
      const { analisarPlanilhas } = await import(analise);
      const itens = [];
      for await (const item of analisarPlanilhas(lista)) itens.push(item);
      return itens;
    }, ANALISE);
  } finally {
    await arquivos.dispose();
  }
};

/** @type {string} */
let pasta;
/** @type {{ caminhos: string[], esperados: Item[] }[]} */
let preparados = [];

before(async () => {
  pasta = await mkdtemp(join(tmpdir(), "rastrodado-navegadores-"));
  preparados = await Promise.all(
    CASOS.map(async ({ conteudos, conferir }, numero) => {
      const caminhos = conteudos.map((_, i) => join(pasta, `${numero}-${i}`));
      await Promise.all(caminhos.map((caminho, i) => writeFile(caminho, conteudos[i] ?? "")));
      const { itens, conjunto } = await juntarAnalise(conteudos.map((c) => new Blob([c])));
      const esperados = [...itens, conjunto];
      conferir(esperados);
      return { caminhos, esperados };
    }),
  );
});

after(async () => {
  await rm(pasta, { recursive: true, force: true });
});

for (const { nome, motor } of NAVEGADORES) {
  describe(`a análise no ${nome}`, () => {
    /** @type {PaginaAberta | undefined} */
    let aberta;
    /** @type {Page} */
    let pagina;
    /** @type {string[]} */
    let recusadas;

    before(async () => {
      aberta = await abrirPagina(motor);
      ({ pagina, recusadas } = aberta);
    });

    after(async () => {
      await aberta?.fechar();
    });

    beforeEach(() => {
      recusadas.length = 0;
    });

    CASOS.forEach(({ caso }, numero) => {
      for (const { jeito, porPedaco } of JEITOS_DE_LER) {
        it(`dá o mesmo resultado do Node, ${jeito}: ${caso}`, async () => {
          const preparado = preparados[numero];
          assert.ok(preparado);
          const itens = await analisarNoNavegador(pagina, preparado.caminhos, porPedaco);
          assert.deepEqual(itens, preparado.esperados);
          assert.deepEqual(recusadas, []);
        });
      }
    });
  });
}
