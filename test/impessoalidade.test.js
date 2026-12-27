/**
 * @file Testes de impessoalidade: o que está versionado é escrito para quem clona o repositório.
 *
 * Nenhum arquivo versionado cita o mantenedor pelo nome fora de autoria, licença e contatos;
 * nenhum depende de comandos que só existem na máquina de quem mantém o projeto; e nenhum aponta
 * para o que só existe nessa máquina (pasta de usuário, configuração pessoal do assistente de
 * código, nota da memória dele) ou para o rastro de uma sessão (link do claude.ai). O papel vem no
 * lugar do nome: "o mantenedor".
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { lerVersionados } from "./ajudas/arquivos-versionados.js";

// Este arquivo cita os padrões nos próprios casos.
const ESTE_ARQUIVO = "test/impessoalidade.test.js";

const { arquivos, pulo } = lerVersionados();

// ---------------------------------------------------------------------------
// OS PADRÕES
// Cada um com o motivo; os casos que casam e os que não casam ficam nos testes abaixo.
// ---------------------------------------------------------------------------

// O primeiro nome, como palavra inteira: o usuário do GitHub (`ryanvmorais`) e o domínio
// (`ryanmorais.com.br`) nos endereços ficam.
const NOME = /\bRyan\b/;

// Comandos pessoais do assistente: quem clona o repositório não os tem. As famílias
// (`atualizar-*`, `auditoria-*`, `enxugar-*`) pegam também o comando que ainda não existe.
const COMANDO_PESSOAL =
  /(?<![\w/.-])\/(spec|idioma|stack|estilo-arquivos|fechar-sessao|atualizar-[a-z]+|revisar-dependabot|nova-interface|novo-projeto|preparar-release|qualidade(-python)?|limpar-branches|enxugar-[a-z]+|retrospectiva|auditoria-[a-z]+)(?![\w-])/;

// A pasta de usuário no Windows (também na forma `/c/Users` do Git Bash), no macOS e no Linux.
// O `voce` dos exemplos passa, e o que vem depois de um domínio é endereço, não pasta.
const PASTA_DE_USUARIO =
  /(?:\b[A-Za-z]:|(?<![\w.])\/[a-z])[/\\]+[Uu]sers[/\\]+(?!voce\b)[\w.-]+|(?<![\w.])\/(?:Users|home)\/(?!voce\b)[\w.-]+/;

// O que só vale na máquina do mantenedor: a configuração pessoal do assistente, as regras de lá e
// a pasta de orientações fora do repositório.
const CONFIGURACAO_PESSOAL =
  /CLAUDE\.md global|regra global|~[/\\]\.claude\b|orientacoes-pessoais/i;

// Rastro de sessão: o link de um Artifact, de uma conversa ou de uma sessão no claude.ai, que
// quem clona não abre.
const LINK_DE_SESSAO = /claude\.ai\/(code\/)?(artifacts?|chat|share|sessions?)[/_]/i;

// Nota da memória do assistente: wikilink com hífen ou caminho memory/<nome>. O `[[entry]]` do
// TOML não tem hífen e o `in-memory/` tem hífen antes: nenhum dos dois casa.
const NOTA_DA_MEMORIA =
  /\[\[[a-z0-9]+(?:-[a-z0-9]+)+\]\]|(?<![\w/-])memory\/[a-z0-9]+(?:-[a-z0-9]+)+/;

/**
 * Diz se o nome do mantenedor pode aparecer nesta linha: autoria, licença e contatos são
 * metadados. No `package.json`, só o campo `author`; o `LICENSE` e os contatos do `SECURITY.md`
 * e do `CODE_OF_CONDUCT.md` valem o arquivo inteiro.
 *
 * @param {string} caminho O caminho relativo à raiz.
 * @param {string} linha A linha em que o nome apareceu.
 * @returns {boolean} `true` quando o nome está num lugar de autoria.
 */
const podeCitarONome = (caminho, linha) => {
  if (caminho === "package.json") return /^\s*"author":/.test(linha);
  return ["LICENSE", "SECURITY.md", "CODE_OF_CONDUCT.md"].includes(caminho);
};

/**
 * @typedef {object} Detector
 * @property {string} nome O que o detector procura, para a mensagem de falha.
 * @property {RegExp} padrao A expressão que acusa a linha.
 * @property {(caminho: string, linha: string) => boolean} [permitido] A exceção, se houver.
 */

/** @type {Detector[]} */
const DETECTORES = [
  { nome: "nome do mantenedor", padrao: NOME, permitido: podeCitarONome },
  { nome: "comando pessoal", padrao: COMANDO_PESSOAL },
  { nome: "pasta de usuário", padrao: PASTA_DE_USUARIO },
  { nome: "configuração pessoal", padrao: CONFIGURACAO_PESSOAL },
  { nome: "link de sessão", padrao: LINK_DE_SESSAO },
  { nome: "nota da memória", padrao: NOTA_DA_MEMORIA },
];

/**
 * Passa todos os detectores num arquivo.
 *
 * @param {string} caminho O caminho relativo à raiz.
 * @param {string} texto O conteúdo.
 * @returns {string[]} O que foi achado, com a linha, o detector e o trecho.
 */
const acusar = (caminho, texto) =>
  texto.split("\n").flatMap((linha, indice) =>
    DETECTORES.flatMap(({ nome, padrao, permitido }) => {
      const casou = padrao.exec(linha);
      if (!casou || permitido?.(caminho, linha)) return [];
      return [`${caminho}:${indice + 1} ${nome} (${casou[0]})`];
    }),
  );

/**
 * Confere um padrão contra os textos que ele acusa e os que deixa passar.
 *
 * @param {RegExp} padrao A expressão conferida.
 * @param {{ acusa: string[], passa: string[] }} casos Os textos de cada lado.
 * @returns {void}
 */
const conferir = (padrao, { acusa, passa }) => {
  for (const texto of acusa) assert.match(texto, padrao);
  for (const texto of passa) assert.doesNotMatch(texto, padrao);
};

// ---------------------------------------------------------------------------
// CADA PADRÃO, DOS DOIS LADOS
// Um padrão quebrado que não casasse nada passaria o teste do repositório sem conferir coisa
// alguma.
// ---------------------------------------------------------------------------

describe("impessoalidade: os padrões", () => {
  it("o nome: acusa a palavra inteira e deixa o usuário do GitHub e o domínio", () => {
    conferir(NOME, {
      acusa: ["Ryan", "fale com o Ryan.", "(Ryan)"],
      passa: ["github.com/ryanvmorais", "rastrodado.ryanmorais.com.br", "Ryane"],
    });
  });

  // Um caso por comando: tirar um da lista derruba o caso dele.
  for (const comando of [
    "/spec",
    "/idioma",
    "/stack",
    "/estilo-arquivos",
    "/fechar-sessao",
    "/atualizar-docs",
    "/revisar-dependabot",
    "/nova-interface",
    "/novo-projeto",
    "/preparar-release",
    "/qualidade",
    "/qualidade-python",
    "/limpar-branches",
    "/enxugar-memoria",
    "/retrospectiva",
    "/auditoria-testes",
  ]) {
    it(`o comando: acusa ${comando}, solto ou entre crases`, () => {
      conferir(COMANDO_PESSOAL, {
        acusa: [`rode ${comando} antes`, `\`${comando}\``],
        passa: [],
      });
    });
  }

  it("o comando: deixa caminho, endereço e nome maior que contém um comando", () => {
    conferir(COMANDO_PESSOAL, {
      acusa: [],
      passa: [
        "docs/stack.md",
        "specs/README.md",
        "veja /specs/001",
        "https://example.com/spec",
        "./spec",
        "/spec-nova",
        "/auditoria-",
        "/qualidades",
      ],
    });
  });

  it("a pasta de usuário: acusa a do Windows, do macOS e do Linux e deixa a de exemplo", () => {
    conferir(PASTA_DE_USUARIO, {
      acusa: [
        "C:\\Users\\maria\\Documents",
        "c:/users/maria/x",
        '"C:\\\\Users\\\\maria"',
        "em /c/Users/maria/projeto",
        "/Users/maria/projeto",
        "`/home/maria/projeto`",
      ],
      passa: [
        "C:\\Users\\voce\\projeto",
        "/Users/voce/projeto",
        "/home/voce/projeto",
        "https://example.com/home/maria",
        "https://api.example.com/users/maria",
        "a pasta /home do Linux",
      ],
    });
  });

  it("a configuração pessoal: acusa a do assistente e a pasta de orientações", () => {
    conferir(CONFIGURACAO_PESSOAL, {
      acusa: [
        "veja o CLAUDE.md global",
        "como manda a regra global",
        "mora em `~/.claude/skills/`",
        "em ~\\.claude\\regras",
        "em orientacoes-pessoais/rastrodado/",
      ],
      passa: ["o `CLAUDE.md` do projeto", "a pasta `.claude/` do repositório"],
    });
  });

  it("a sessão: acusa o link de Artifact, conversa ou sessão e deixa o domínio solto", () => {
    conferir(LINK_DE_SESSAO, {
      acusa: [
        "https://claude.ai/artifact/AbC123",
        "https://claude.ai/code/artifacts/AbC123",
        "https://claude.ai/chat/0f1e",
        "https://claude.ai/share/0f1e",
        "https://claude.ai/code/session/0f1e",
        "https://claude.ai/code/session_0f1e",
      ],
      passa: ["https://claude.ai/", "um artifact de build", "claude.com/claude-code"],
    });
  });

  it("a memória: acusa a nota com hífen e deixa o TOML e o in-memory", () => {
    conferir(NOTA_DA_MEMORIA, {
      acusa: ["veja [[rastrodado-decisoes]]", "em memory/lacunas-conhecidas.md"],
      passa: ["[[entry]]", "cache in-memory/rapido-demais", "memory/notas"],
    });
  });
});

describe("impessoalidade: a conferência de um arquivo", () => {
  it("aponta o arquivo, a linha, o detector e o trecho", () => {
    const texto = [
      "fale com o Ryan",
      "nada aqui",
      "rode /spec antes",
      "em /home/maria/projeto",
      "em orientacoes-pessoais/",
      "https://claude.ai/chat/0f1e",
      "veja [[rastrodado-decisoes]]",
    ].join("\n");

    assert.deepEqual(acusar("docs/x.md", texto), [
      "docs/x.md:1 nome do mantenedor (Ryan)",
      "docs/x.md:3 comando pessoal (/spec)",
      "docs/x.md:4 pasta de usuário (/home/maria)",
      "docs/x.md:5 configuração pessoal (orientacoes-pessoais)",
      "docs/x.md:6 link de sessão (claude.ai/chat/)",
      "docs/x.md:7 nota da memória ([[rastrodado-decisoes]])",
    ]);
  });

  it("deixa o nome na autoria, na licença e nos contatos, e só o nome", () => {
    const autoria = '  "author": "Ryan Morais",';
    assert.deepEqual(acusar("package.json", autoria), []);
    assert.deepEqual(acusar("package.json", '  "description": "feito pelo Ryan",'), [
      "package.json:1 nome do mantenedor (Ryan)",
    ]);
    assert.deepEqual(acusar("docs/package.json", autoria), [
      "docs/package.json:1 nome do mantenedor (Ryan)",
    ]);
    for (const caminho of ["LICENSE", "SECURITY.md", "CODE_OF_CONDUCT.md"]) {
      assert.deepEqual(acusar(caminho, "Ryan Morais\nrode /spec antes"), [
        `${caminho}:2 comando pessoal (/spec)`,
      ]);
    }
  });
});

// ---------------------------------------------------------------------------
// O REPOSITÓRIO
// ---------------------------------------------------------------------------

describe("impessoalidade: os arquivos versionados", { skip: pulo }, () => {
  it("a lista vem do Git e traz o README.md com o conteúdo dele", () => {
    // Uma lista vazia passaria o teste seguinte sem conferir nada.
    const readme = arquivos.find(({ caminho }) => caminho === "README.md");
    assert.match(readme?.conteudo.toString("utf8") ?? "", /rastrodado/i);
  });

  it("nenhum fala com uma pessoa nem aponta para fora do repositório", () => {
    const achados = arquivos
      .filter(({ caminho }) => caminho !== ESTE_ARQUIVO)
      .flatMap(({ caminho, conteudo }) => acusar(caminho, conteudo.toString("utf8")));

    assert.deepEqual(
      achados,
      [],
      `Cite o papel ("o mantenedor") em vez do nome e descreva o que o arquivo precisa sem ` +
        `apontar para fora do repositório:\n${achados.join("\n")}`,
    );
  });
});
