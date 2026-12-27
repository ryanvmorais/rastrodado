/**
 * @file Testes da guarda de dado pessoal: nenhuma planilha fora do lugar e nenhum CPF ou CNPJ de
 * verdade no que está versionado.
 *
 * O projeto é testado com planilhas o tempo todo, e o histórico de um repositório público não se
 * desfaz. A guarda confere o lugar de cada planilha, se o conteúdo de cada arquivo pôde ser lido e
 * se há nele um documento válido que não é dos fictícios do projeto.
 *
 * A saída diz o arquivo, a linha e o tipo do documento, nunca o número: o log do CI de um
 * repositório público também é público. Os números válidos de que os casos precisam vêm em pedaços,
 * para não aparecerem inteiros aqui.
 */

// @ts-check

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync } from "node:fs";
import { extname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { inspect } from "node:util";

import { cnpjValido, cpfValido } from "../public/js/motor/digitos.js";
import { lerVersionados } from "./ajudas/arquivos-versionados.js";
import { FICTICIOS } from "./ajudas/ficticios.js";
import { criarRepositorio } from "./ajudas/repositorio-temporario.js";

const { arquivos, pulo } = lerVersionados();

// ---------------------------------------------------------------------------
// O QUE A GUARDA CONHECE
// ---------------------------------------------------------------------------

// O único lugar em que o `.gitignore` aceita planilha, para as inventadas dos testes.
const PASTA_DAS_PLANILHAS = "test/planilhas/";

// As mesmas do `.gitignore`; os testes abaixo conferem as duas listas contra uma terceira.
const PLANILHAS = [".csv", ".tsv", ".xls", ".xlsx", ".xlsm", ".ods"];

// Os binários que um site tem. Qualquer outro (um PDF, um ZIP) pode trazer documento que a guarda
// não vê, e por isso reprova.
const IMAGENS_E_FONTES = [
  ".avif",
  ".gif",
  ".ico",
  ".jpeg",
  ".jpg",
  ".png",
  ".webp",
  ".otf",
  ".ttf",
  ".woff",
  ".woff2",
];

// Gerado pelo pnpm: só traz versões e resumos criptográficos.
const LOCKFILE = "pnpm-lock.yaml";

/**
 * @typedef {object} Documento
 * @property {"CPF" | "CNPJ"} tipo O nome que vai para a mensagem.
 * @property {RegExp} padrao A forma, com e sem pontuação, sem letra nem dígito colado. O `\n` de
 *   um texto entre aspas (`"cpf\n..."`) não conta como letra: é assim que um teste escreve um CSV.
 * @property {(texto: string) => boolean} valido A conferência dos verificadores.
 */

/** @type {Documento[]} */
const DOCUMENTOS = [
  {
    tipo: "CPF",
    padrao: /(?:(?<![0-9A-Za-z])|(?<=\\[nrt]))\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?![0-9A-Za-z])/g,
    valido: cpfValido,
  },
  {
    tipo: "CNPJ",
    padrao:
      /(?:(?<![0-9A-Za-z])|(?<=\\[nrt]))[0-9A-Z]{2}\.?[0-9A-Z]{3}\.?[0-9A-Z]{3}\/?[0-9A-Z]{4}-?\d{2}(?![0-9A-Za-z])/g,
    valido: cnpjValido,
  },
];

// ---------------------------------------------------------------------------
// AS CONFERÊNCIAS
// Cada uma devolve o que vem depois do caminho na mensagem; quem as junta põe o caminho.
// ---------------------------------------------------------------------------

/**
 * Tira a pontuação de um CPF ou de um CNPJ.
 *
 * @param {string} numero O documento.
 * @returns {string} Só os dígitos e as letras.
 */
const semPontuacao = (numero) => numero.replace(/[./-]/g, "");

/**
 * Procura documentos válidos que não estão entre os fictícios.
 *
 * @param {string} texto Onde procurar.
 * @returns {{ tipo: string, numero: string }[]} Os achados. O número serve para o esconder de um
 *   caminho, nunca para a mensagem.
 */
const acharDesconhecidos = (texto) =>
  DOCUMENTOS.flatMap(({ tipo, padrao, valido }) => {
    const aceitos = FICTICIOS[tipo].map(semPontuacao);
    return Array.from(texto.matchAll(padrao), ([numero]) => numero)
      .filter((numero) => valido(semPontuacao(numero)) && !aceitos.includes(semPontuacao(numero)))
      .map((numero) => ({ tipo, numero }));
  });

/**
 * Decodifica o conteúdo como UTF-8 ou, com a marca de ordem de bytes, como UTF-16.
 *
 * @param {Buffer} conteudo Os bytes.
 * @returns {string | null} O texto, ou `null` se os bytes não são texto num desses formatos.
 */
const decodificar = (conteudo) => {
  const marca = conteudo.toString("hex", 0, 2);
  const codificacao = { fffe: "utf-16le", feff: "utf-16be" }[marca] ?? "utf-8";
  try {
    const texto = new TextDecoder(codificacao, { fatal: true }).decode(conteudo);
    // UTF-16 sem a marca é UTF-8 bem formado, com um byte zero entre as letras: a busca passaria
    // por ele sem achar nada.
    return texto.includes("\0") ? null : texto;
  } catch {
    return null;
  }
};

/**
 * Confere o lugar: planilha só em `test/planilhas/`.
 *
 * @param {string} caminho O caminho relativo à raiz.
 * @returns {string[]} O problema, se houver.
 */
const conferirLugar = (caminho) =>
  PLANILHAS.includes(extname(caminho).toLowerCase()) && !caminho.startsWith(PASTA_DAS_PLANILHAS)
    ? [`: planilha fora de ${PASTA_DAS_PLANILHAS}`]
    : [];

/**
 * Confere a leitura: o que não é texto só passa se for imagem ou fonte, e nunca na pasta das
 * planilhas.
 *
 * @param {string} caminho O caminho relativo à raiz.
 * @param {string | null} texto O conteúdo decodificado.
 * @returns {string[]} O problema, se houver.
 */
const conferirLeitura = (caminho, texto) => {
  if (texto !== null) return [];
  if (caminho.startsWith(PASTA_DAS_PLANILHAS)) {
    return [": planilha num formato que a guarda não sabe ler (use UTF-8, ou UTF-16 com BOM)"];
  }
  return IMAGENS_E_FONTES.includes(extname(caminho).toLowerCase())
    ? []
    : [": arquivo binário que não é imagem nem fonte"];
};

/**
 * Confere o conteúdo e o nome do arquivo.
 *
 * @param {string} caminho O caminho relativo à raiz.
 * @param {string | null} texto O conteúdo decodificado.
 * @returns {string[]} Um problema por documento achado.
 */
const conferirConteudo = (caminho, texto) => {
  if (caminho === LOCKFILE) return [];
  const noNome = acharDesconhecidos(caminho).map(({ tipo }) => `: ${tipo} no nome do arquivo`);
  const nasLinhas = (texto ?? "")
    .split("\n")
    .flatMap((linha, indice) =>
      acharDesconhecidos(linha).map(({ tipo }) => `:${indice + 1} ${tipo}`),
    );
  return [...noNome, ...nasLinhas];
};

/**
 * Passa as três conferências num arquivo.
 *
 * @param {import("./ajudas/arquivos-versionados.js").ArquivoVersionado} arquivo O arquivo.
 * @returns {string[]} Os problemas, com o caminho. Um documento no próprio caminho vira o tipo
 *   dele entre colchetes.
 */
const conferir = ({ caminho, conteudo }) => {
  const texto = decodificar(conteudo);
  const visivel = acharDesconhecidos(caminho).reduce(
    (resto, { tipo, numero }) => resto.replaceAll(numero, `[${tipo}]`),
    caminho,
  );
  return [
    ...conferirLugar(caminho),
    ...conferirLeitura(caminho, texto),
    ...conferirConteudo(caminho, texto),
  ].map((problema) => visivel + problema);
};

/**
 * Exige que nenhum arquivo tenha problema.
 *
 * @param {import("./ajudas/arquivos-versionados.js").ArquivoVersionado[]} lista Os arquivos.
 * @returns {void}
 * @throws {assert.AssertionError} Se algum tem; a mensagem lista os problemas e o que fazer.
 */
const exigirSemDadoPessoal = (lista) => {
  const achados = lista.flatMap(conferir);
  assert.deepEqual(
    achados,
    [],
    `Planilha só entra em ${PASTA_DAS_PLANILHAS}, inventada e em texto. CPF e CNPJ válidos, ` +
      `só os de test/ajudas/ficticios.js; o número não é mostrado de propósito:\n${achados.join("\n")}`,
  );
};

// ---------------------------------------------------------------------------
// AS ENTRADAS DOS CASOS
// ---------------------------------------------------------------------------

// Válidos e fora da lista de fictícios.
const CPF = ["529982247", "25"].join("");
const CPF_PONTUADO = ["529.982.247", "25"].join("-");
const CNPJ = ["114447770001", "61"].join("");
const CNPJ_PONTUADO = ["11.444.777/0001", "61"].join("-");
const CNPJ_COM_LETRAS = ["EXEMPLO111F7", "00"].join("");
const CNPJ_COM_LETRAS_PONTUADO = ["EX.EMP.LO1/11F7", "00"].join("-");

// O começo de um arquivo ZIP, que é o que um `.xlsx` é por dentro: não é UTF-8.
const BINARIO = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0xff, 0xfe, 0x80]);

/**
 * Confere um arquivo de texto montado no teste.
 *
 * @param {string} texto O conteúdo.
 * @param {string} [caminho] Onde ele estaria.
 * @returns {string[]} Os problemas.
 */
const conferirTexto = (texto, caminho = "docs/x.md") =>
  conferir({ caminho, conteudo: Buffer.from(texto) });

// ---------------------------------------------------------------------------
// OS TESTES
// ---------------------------------------------------------------------------

describe("dado pessoal: os números fictícios", () => {
  it("cada um tem os dígitos verificadores corretos", () => {
    const { CPF: cpfs, CNPJ: cnpjs } = FICTICIOS;
    assert.ok(cpfs.length > 0 && cnpjs.length > 0, "a lista de fictícios está vazia");
    assert.deepEqual(
      [
        ...cpfs.filter((numero) => !cpfValido(semPontuacao(numero))),
        ...cnpjs.filter((numero) => !cnpjValido(semPontuacao(numero))),
      ],
      [],
    );
  });
});

describe("dado pessoal: o lugar das planilhas", () => {
  // Escritas aqui, e não tiradas da lista da guarda: uma que saia de lá derruba o caso dela.
  for (const extensao of [".csv", ".tsv", ".xls", ".xlsx", ".xlsm", ".ods"]) {
    it(`reprova ${extensao} fora de test/planilhas/, em qualquer caixa, e aceita dentro`, () => {
      const fora = [`clientes${extensao}`, `test/clientes${extensao.toUpperCase()}`];
      for (const caminho of fora) {
        assert.deepEqual(conferirTexto("nome\n", caminho), [
          `${caminho}: planilha fora de test/planilhas/`,
        ]);
      }
      assert.deepEqual(conferirTexto("nome\n", `test/planilhas/clientes${extensao}`), []);
    });

    it(`o .gitignore ignora ${extensao} fora de test/planilhas/ e a aceita dentro`, (t) => {
      // Num repositório à parte, para a configuração da máquina não decidir o resultado.
      const { pasta, ambiente } = criarRepositorio(t);
      const gitignore = fileURLToPath(new URL("../.gitignore", import.meta.url));
      copyFileSync(gitignore, join(pasta, ".gitignore"));
      const fora = [`clientes${extensao}`, `public/js/CLIENTES${extensao.toUpperCase()}`];
      const dentro = [`test/planilhas/a${extensao}`, `test/planilhas/sub/a${extensao}`];

      // O Git do Windows não distingue a caixa; desligado, ele se comporta como o do Linux.
      const saida = execFileSync(
        "git",
        ["-c", "core.ignorecase=false", "check-ignore", "--stdin"],
        { cwd: pasta, env: ambiente, encoding: "utf8", input: [...fora, ...dentro].join("\n") },
      );

      assert.deepEqual(saida.trim().split("\n"), fora);
    });
  }
});

describe("dado pessoal: a leitura do conteúdo", () => {
  it("acha o documento em UTF-8, com e sem BOM, e em UTF-16 com BOM, nas duas ordens", () => {
    const texto = `nome;cpf\nAna;${CPF}\n`;
    const utf16 = Buffer.from(texto, "utf16le");
    const casos = {
      "UTF-8": Buffer.from(texto),
      "UTF-8 com BOM": Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(texto)]),
      "UTF-16 LE": Buffer.concat([Buffer.from([0xff, 0xfe]), utf16]),
      "UTF-16 BE": Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from(utf16).swap16()]),
    };
    for (const [nome, conteudo] of Object.entries(casos)) {
      assert.deepEqual(
        conferir({ caminho: "test/planilhas/a.csv", conteudo }),
        ["test/planilhas/a.csv:2 CPF"],
        nome,
      );
    }
  });

  it("reprova a planilha que não é texto num desses formatos", () => {
    const ilegiveis = {
      binário: BINARIO,
      "Windows-1252": Buffer.from("município\n", "latin1"),
      "UTF-16 sem BOM": Buffer.from("nome\n", "utf16le"),
    };
    for (const [nome, conteudo] of Object.entries(ilegiveis)) {
      assert.deepEqual(
        conferir({ caminho: "test/planilhas/a.xlsx", conteudo }),
        [
          "test/planilhas/a.xlsx: planilha num formato que a guarda não sabe ler " +
            "(use UTF-8, ou UTF-16 com BOM)",
        ],
        nome,
      );
    }
  });

  it("na pasta das planilhas, nem imagem passa sem ser lida", () => {
    assert.equal(conferir({ caminho: "test/planilhas/a.png", conteudo: BINARIO }).length, 1);
  });

  for (const extensao of [
    ".avif",
    ".gif",
    ".ico",
    ".jpeg",
    ".jpg",
    ".png",
    ".webp",
    ".otf",
    ".ttf",
    ".woff",
    ".woff2",
  ]) {
    it(`aceita o binário ${extensao}, em qualquer caixa`, () => {
      for (const caminho of [`public/a${extensao}`, `public/A${extensao.toUpperCase()}`]) {
        assert.deepEqual(conferir({ caminho, conteudo: BINARIO }), []);
      }
    });
  }

  it("reprova o binário de outro tipo", () => {
    for (const caminho of ["docs/a.pdf", "a.zip", "sem-extensao"]) {
      assert.deepEqual(conferir({ caminho, conteudo: BINARIO }), [
        `${caminho}: arquivo binário que não é imagem nem fonte`,
      ]);
    }
  });
});

describe("dado pessoal: os documentos no conteúdo", () => {
  const casos = {
    "CPF sem pontuação": { numero: CPF, tipo: "CPF" },
    "CPF com pontuação": { numero: CPF_PONTUADO, tipo: "CPF" },
    "CNPJ sem pontuação": { numero: CNPJ, tipo: "CNPJ" },
    "CNPJ com pontuação": { numero: CNPJ_PONTUADO, tipo: "CNPJ" },
    "CNPJ alfanumérico sem pontuação": { numero: CNPJ_COM_LETRAS, tipo: "CNPJ" },
    "CNPJ alfanumérico com pontuação": { numero: CNPJ_COM_LETRAS_PONTUADO, tipo: "CNPJ" },
  };
  for (const [nome, { numero, tipo }] of Object.entries(casos)) {
    it(`reprova o ${nome} e aponta a linha`, () => {
      assert.deepEqual(conferirTexto(`um\ndois\nna base, ${numero}.\n`), [`docs/x.md:3 ${tipo}`]);
    });

    it(`deixa o ${nome} colado a letra ou dígito`, () => {
      const colados = [`${numero}7`, `7${numero}`, `${numero}a`, `a${numero}`];
      assert.deepEqual(conferirTexto(`${colados.join("\n")}\n`), []);
    });

    it(`acha o ${nome} depois do escape de quebra de linha ou de tabulação`, () => {
      const escapes = ["n", "r", "t"].map((letra) => `"nome\\${letra}${numero}"`);
      assert.deepEqual(conferirTexto(escapes.join("\n")), [
        `docs/x.md:1 ${tipo}`,
        `docs/x.md:2 ${tipo}`,
        `docs/x.md:3 ${tipo}`,
      ]);
    });
  }

  it("aponta cada documento da linha, e o sublinhado não o esconde", () => {
    assert.deepEqual(conferirTexto(`cpf_${CPF} ${CPF_PONTUADO};${CNPJ}`), [
      "docs/x.md:1 CPF",
      "docs/x.md:1 CPF",
      "docs/x.md:1 CNPJ",
    ]);
  });

  it("deixa os fictícios, com e sem pontuação", () => {
    const numeros = [...FICTICIOS.CPF, ...FICTICIOS.CNPJ];
    assert.deepEqual(conferirTexto([...numeros, ...numeros.map(semPontuacao)].join("\n")), []);
  });

  it("deixa a sequência com o dígito verificador errado", () => {
    assert.deepEqual(conferirTexto("52998224726\n529.982.247-26\n11444777000162\n"), []);
  });

  it("deixa o lockfile da raiz, e só ele", () => {
    assert.deepEqual(conferirTexto(CPF, "pnpm-lock.yaml"), []);
    assert.deepEqual(conferirTexto(CPF, "docs/pnpm-lock.yaml"), ["docs/pnpm-lock.yaml:1 CPF"]);
  });

  it("reprova o documento no nome do arquivo, sem o mostrar", () => {
    assert.deepEqual(conferirTexto("nada aqui", `docs/ana-${CPF}.md`), [
      "docs/ana-[CPF].md: CPF no nome do arquivo",
    ]);
  });
});

describe("dado pessoal: a saída da falha", () => {
  it("traz o arquivo e a linha, e o número em lugar nenhum", () => {
    const numeros = [CPF, CPF_PONTUADO, CNPJ, CNPJ_PONTUADO];
    const conteudo = Buffer.from(numeros.join("\n"));

    assert.throws(
      () => exigirSemDadoPessoal([{ caminho: `docs/${CPF}.md`, conteudo }]),
      (erro) => {
        // Tudo o que o executor de testes pode imprimir: a mensagem e os valores comparados.
        const saida = inspect(erro, { depth: Infinity });
        assert.match(saida, /docs\/\[CPF\]\.md:4 CNPJ/);
        assert.deepEqual(
          numeros.filter((numero) => saida.includes(numero)),
          [],
        );
        return true;
      },
    );
  });
});

// ---------------------------------------------------------------------------
// O REPOSITÓRIO
// ---------------------------------------------------------------------------

describe("dado pessoal: os arquivos versionados", { skip: pulo }, () => {
  it("a lista vem do Git e traz o README.md com o conteúdo dele", () => {
    // Uma lista vazia passaria o teste seguinte sem conferir nada.
    const readme = arquivos.find(({ caminho }) => caminho === "README.md");
    assert.match(readme?.conteudo.toString("utf8") ?? "", /rastrodado/i);
  });

  it("nenhum traz planilha fora do lugar nem documento de verdade", () => {
    exigirSemDadoPessoal(arquivos);
  });
});
