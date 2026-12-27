/**
 * @file Testes do comando com `--historico`: o que ele alcança, como é usado, o que escolhe e
 * o que escreve.
 *
 * Cada teste monta um repositório de verdade, com a pasta de trabalho vazia: o que aparece na saída
 * só pode ter vindo dos commits. O repositório hostil é assunto do `historico-hostil.test.js`.
 */

// @ts-check

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { deflateSync, inflateSync } from "node:zlib";

import { montarCpfs, pontuarCpf } from "../ajudas/montar-documentos.js";
import {
  clonarHistorico,
  gravarCommitComData,
  guardarNoStash,
  montarHistorico,
  plantarGit,
} from "../ajudas/montar-historico.js";
import { montarOle } from "../ajudas/montar-ole.js";
import { montarConteudo, montarZip, partesComAbas } from "../ajudas/montar-xlsx.js";
import { ambienteLimpo } from "../ajudas/repositorio-temporario.js";
import { gravarArquivos, rodarComando } from "../ajudas/rodar-comando.js";

/** @import { Ambiente } from "../../cli/executar.js" */
/** @import { Commit, Historico } from "../ajudas/montar-historico.js" */
/** @import { Resultado } from "../ajudas/rodar-comando.js" */
/** @import { TestContext } from "node:test" */

const CPFS = montarCpfs(9).map(pontuarCpf);

/**
 * Monta um CSV com um número de pessoas: é por ele que cada versão é reconhecida na saída.
 *
 * @param {number} quantas Quantas.
 * @returns {string} O CSV.
 */
const comPessoas = (quantas) => `CPF\n${CPFS.slice(0, quantas).join("\n")}\n`;

const LIMPO = "Produto;Preço\nLápis;3,90\nCaneta;4,50\n";
const PROCURADO = [
  "O que nenhuma branch, tag ou stash alcança não foi olhado, como o que só está no reflog.",
  "Procurados: CPF, CNPJ, e-mail e telefone.",
  "Nomes, endereços, datas de nascimento e outros dados não são procurados.",
];
const NAO_OLHADO = PROCURADO[0];
const APAGAR =
  "Apagar um arquivo não o tira do histórico. Veja o que fazer em https://github.com/ryanvmorais/rastrodado/blob/main/docs/linha-de-comando.md";

/**
 * Analisa o histórico de um repositório.
 *
 * @param {Historico} historico O repositório, que é também a pasta atual.
 * @param {readonly string[]} [opcoes=[]] As outras opções.
 * @param {Partial<Ambiente>} [trocas] O que foge do comum no ambiente.
 * @returns {Promise<Resultado>} O que o comando escreveu e o código.
 */
const analisar = ({ pasta }, opcoes = [], trocas) =>
  rodarComando(pasta, ["--historico", ".", ...opcoes], trocas);

// Uma versão completa ou em uma linha: o dia, o commit e onde ela está; a conta, que só a segunda
// traz aqui; e os outros caminhos.
const VERSAO =
  /^(?:Versão (?:de )?|- )((?:[\d/]{10}|sem data), commit [\da-f]+, (?:ainda no commit atual|só no histórico))(?:: .*?(\d+ pessoas?))?\.(.*)$/i;

/**
 * Resume as versões citadas, saiam elas completas ou em uma linha.
 *
 * @param {string} saida A saída padrão.
 * @returns {string[]} O caminho, de onde a versão veio e a conta dela, na ordem da saída.
 */
const listarVersoes = (saida) =>
  saida.split("\n\n").flatMap((planilha) => {
    const [caminho, ...linhas] = planilha.split("\n");
    return linhas.flatMap((linha, i) => {
      const [, versao, naLinha, outros] = VERSAO.exec(linha) ?? [];
      if (versao === undefined) return [];
      const embaixo = linha.startsWith("Versão ")
        ? /^- (\d+ pessoas?)/.exec(linhas[i + 1] ?? "")
        : null;
      return [`${caminho} | ${versao}.${outros} | ${naLinha ?? embaixo?.[1] ?? "sem conta"}`];
    });
  });

/**
 * Escreve o resumo esperado de uma versão.
 *
 * @param {Historico} historico O repositório.
 * @param {string} caminho O caminho dela.
 * @param {number} commit A posição do commit na lista do teste.
 * @param {string} onde O que vem depois do commit.
 * @param {number} [pessoas] Quantas há nela; sem isto, ela não foi lida.
 * @returns {string} O mesmo que o `listarVersoes` devolve.
 */
const esperar = ({ commits }, caminho, commit, onde, pessoas) => {
  const dia = String(5 + commit).padStart(2, "0");
  const curto = commits[commit]?.slice(0, 7);
  const conta =
    pessoas === undefined ? "sem conta" : `${pessoas} ${pessoas === 1 ? "pessoa" : "pessoas"}`;
  return `${caminho} | ${dia}/01/2026, commit ${curto}, ${onde} | ${conta}`;
};

const ANTIGA = "só no histórico.";
const ATUAL = "ainda no commit atual.";

// ---------------------------------------------------------------------------
// O ALCANCE (RF-02)
// ---------------------------------------------------------------------------

describe("--historico: o que ele alcança", () => {
  it("a planilha apagada, com o texto inteiro", async (t) => {
    const historico = montarHistorico(t, [
      { arquivos: { "dados/clientes.csv": comPessoas(2), "estoque.csv": LIMPO } },
      { arquivos: { "dados/clientes.csv": null } },
    ]);

    const { codigo, saida, erro } = await analisar(historico);

    assert.deepEqual([codigo, erro], [1, ""]);
    assert.equal(
      saida,
      [
        "dados/clientes.csv",
        `Versão de 05/01/2026, commit ${historico.commits[0]?.slice(0, 7)}, só no histórico.`,
        "- 2 pessoas, contadas pelos CPFs diferentes.",
        "- coluna A (CPF): 2 de CPF. Na coluna inteira.",
        "",
        "2 pessoas, contadas pelos CPFs diferentes.",
        "Quem aparece em mais de uma versão conta uma vez.",
        "",
        "2 planilhas no histórico, em 2 versões: 1 com algum dos dados procurados, 1 sem nenhum deles.",
        ...PROCURADO,
        APAGAR,
        "",
      ].join("\n"),
    );
    // Controle: a pasta, sem a opção, não tem nada.
    assert.equal((await rodarComando(historico.pasta, ["."])).codigo, 0);
  });

  /** @type {{ caso: string, commits: Commit[], versoes: [string, number, string, number][] }[]} */
  const casos = [
    {
      caso: "a que ainda está no commit atual",
      commits: [{ arquivos: { "a.csv": comPessoas(1) } }],
      versoes: [["a.csv", 0, ATUAL, 1]],
    },
    {
      caso: "a movida, uma vez só, sob o caminho mais recente",
      commits: [
        { arquivos: { "a.csv": comPessoas(1) } },
        { arquivos: { "a.csv": null, "dados/b.csv": comPessoas(1) } },
      ],
      versoes: [["dados/b.csv", 0, `${ATUAL} Também esteve em a.csv.`, 1]],
    },
    {
      caso: "a movida e depois apagada, sob o último caminho em que entrou",
      commits: [
        { arquivos: { "z.csv": comPessoas(1) } },
        { arquivos: { "z.csv": null, "a.csv": comPessoas(1) } },
        { arquivos: { "a.csv": null, "m.csv": comPessoas(1) } },
        { arquivos: { "m.csv": null } },
      ],
      versoes: [["m.csv", 0, `${ANTIGA} Também esteve em a.csv e z.csv.`, 1]],
    },
    {
      caso: "cada versão da alterada, da mais recente para a mais antiga",
      commits: [
        { arquivos: { "a.csv": comPessoas(1) } },
        { arquivos: { "a.csv": comPessoas(2) } },
        { arquivos: { "a.csv": comPessoas(3) } },
      ],
      versoes: [
        ["a.csv", 2, ATUAL, 3],
        ["a.csv", 1, ANTIGA, 2],
        ["a.csv", 0, ANTIGA, 1],
      ],
    },
    {
      caso: "a que voltou a um conteúdo antigo: ela é a atual, com a data em que entrou",
      commits: [
        { arquivos: { "a.csv": comPessoas(1) } },
        { arquivos: { "a.csv": comPessoas(2) } },
        { arquivos: { "a.csv": comPessoas(1) } },
      ],
      versoes: [
        ["a.csv", 0, ATUAL, 1],
        ["a.csv", 1, ANTIGA, 2],
      ],
    },
    {
      caso: "a mesma em dois caminhos, uma vez só",
      commits: [{ arquivos: { "a.csv": comPessoas(1), "b.csv": comPessoas(1) } }],
      versoes: [["a.csv", 0, `${ATUAL} Também esteve em b.csv.`, 1]],
    },
    {
      caso: "a mesma em dois caminhos, os dois apagados: sob o primeiro",
      commits: [
        { arquivos: { "a.csv": comPessoas(1), "b.csv": comPessoas(1) } },
        { arquivos: { "a.csv": null, "b.csv": null } },
      ],
      versoes: [["a.csv", 0, `${ANTIGA} Também esteve em b.csv.`, 1]],
    },
    {
      caso: "a marcada como executável",
      commits: [{ arquivos: { "a.csv": { executavel: comPessoas(1) } } }],
      versoes: [["a.csv", 0, ATUAL, 1]],
    },
    {
      caso: "a atual antes da mais recente, que está em outra branch",
      commits: [
        { arquivos: { "a.csv": comPessoas(1) } },
        { ramo: "refs/heads/outra", arquivos: { "a.csv": comPessoas(2) } },
      ],
      versoes: [
        ["a.csv", 0, ATUAL, 1],
        ["a.csv", 1, ANTIGA, 2],
      ],
    },
    ...["refs/heads/outra", "refs/remotes/origin/outra", "refs/tags/v1"].map((ramo) => ({
      caso: `a que só está em ${ramo}`,
      commits: /** @type {Commit[]} */ ([
        { arquivos: { "estoque.csv": LIMPO } },
        { ramo, arquivos: { "a.csv": comPessoas(2) } },
      ]),
      versoes: /** @type {[string, number, string, number][]} */ ([["a.csv", 1, ANTIGA, 2]]),
    })),
    {
      caso: "a de uma branch sem nenhum commit em comum",
      commits: [
        { arquivos: { "estoque.csv": LIMPO } },
        { ramo: "refs/heads/solta", pais: [], arquivos: { "a.csv": comPessoas(2) } },
      ],
      versoes: [["a.csv", 1, ANTIGA, 2]],
    },
    {
      caso: "a que nasceu na resolução de um conflito",
      commits: [
        { arquivos: { "a.csv": comPessoas(1) } },
        { ramo: "refs/heads/outra", arquivos: { "a.csv": comPessoas(2) } },
        { pais: [0], arquivos: { "a.csv": comPessoas(3) } },
        { pais: [2, 1], arquivos: { "a.csv": comPessoas(4) } },
        { arquivos: { "a.csv": null } },
      ],
      versoes: [
        ["a.csv", 3, ANTIGA, 4],
        ["a.csv", 2, ANTIGA, 3],
        ["a.csv", 1, ANTIGA, 2],
        ["a.csv", 0, ANTIGA, 1],
      ],
    },
  ];
  for (const { caso, commits, versoes } of casos) {
    it(caso, async (t) => {
      const historico = montarHistorico(t, commits);
      const { codigo, saida, erro } = await analisar(historico);
      assert.deepEqual([codigo, erro], [1, ""]);
      assert.deepEqual(
        listarVersoes(saida),
        versoes.map((versao) => esperar(historico, ...versao)),
      );
    });
  }

  it("com o relógio atrasado, a do commit seguinte ainda é a mais recente", async (t) => {
    const historico = montarHistorico(t, [
      { arquivos: { "a.csv": comPessoas(1) } },
      // Filho do primeiro, com uma data de antes dele.
      { ramo: "refs/heads/outra", dia: -3, arquivos: { "a.csv": comPessoas(2) } },
      { pais: [0], arquivos: { "a.csv": null } },
    ]);

    const { saida } = await analisar(historico);

    assert.deepEqual(listarVersoes(saida), [
      `a.csv | 02/01/2026, commit ${historico.commits[1]?.slice(0, 7)}, ${ANTIGA} | 2 pessoas`,
      esperar(historico, "a.csv", 0, ANTIGA, 1),
    ]);
  });

  it("as do stash, a mais recente e as anteriores", async (t) => {
    const historico = montarHistorico(t, [{ arquivos: { "estoque.csv": LIMPO } }]);
    guardarNoStash(historico, [
      { "a.csv": comPessoas(1) },
      { "b.csv": comPessoas(2) },
      { "c.csv": comPessoas(3) },
    ]);
    // Controle: o próprio Git só alcança a última sem a lista do stash.
    const alcancados = historico.git("log", "--all", "--name-only", "--format=", "-m");
    assert.deepEqual(
      ["a.csv", "b.csv", "c.csv"].filter((nome) => alcancados.includes(nome)),
      ["c.csv"],
    );

    const { codigo, saida, erro } = await analisar(historico);

    assert.deepEqual([codigo, erro], [1, ""]);
    assert.deepEqual(
      listarVersoes(saida).map((versao) => versao.replace(/ \| .* \| /, ": ")),
      ["a.csv: 1 pessoa", "b.csv: 2 pessoas", "c.csv: 3 pessoas"],
    );
  });

  it("a de um commit em que nenhuma branch está, se ele é o atual", async (t) => {
    const historico = montarHistorico(t, [
      { arquivos: { "estoque.csv": LIMPO } },
      { ramo: "refs/heads/outra", arquivos: { "a.csv": comPessoas(2) } },
    ]);
    historico.git("update-ref", "--no-deref", "HEAD", historico.commits[1] ?? "");
    historico.git("update-ref", "-d", "refs/heads/outra");

    const { codigo, saida } = await analisar(historico);

    assert.equal(codigo, 1);
    assert.deepEqual(listarVersoes(saida), [esperar(historico, "a.csv", 1, ATUAL, 2)]);
  });

  it("não alcança a que só está no reflog", async (t) => {
    const historico = montarHistorico(t, [
      { arquivos: { "estoque.csv": LIMPO } },
      { ramo: "refs/heads/outra", arquivos: { "a.csv": comPessoas(2) } },
    ]);
    const [base = "", solto = ""] = historico.commits;
    historico.git("update-ref", "--create-reflog", "refs/heads/main", solto);
    historico.git("update-ref", "refs/heads/main", base);
    const antes = await analisar(historico);
    historico.git("update-ref", "-d", "refs/heads/outra");
    // Controle: ela continua no repositório, e o reflog a alcança.
    assert.ok(historico.git("rev-list", "-g", "main").includes(solto));
    assert.equal(historico.git("show", `${solto}:a.csv`), comPessoas(2));

    const { codigo, saida, erro } = await analisar(historico);

    assert.equal(antes.codigo, 1);
    assert.deepEqual([codigo, erro], [0, ""]);
    assert.equal(
      saida,
      [
        "1 planilha no histórico, em 1 versão, sem nenhum dos dados procurados.",
        ...PROCURADO,
        "",
      ].join("\n"),
    );
  });

  it("lê também um XLSX, que o motor abre pelo fim", async (t) => {
    const xlsx = montarZip(
      partesComAbas([{ nome: "Loja", conteudo: montarConteudo([["CPF"], [CPFS[0] ?? ""]]) }]),
    );
    const historico = montarHistorico(t, [{ arquivos: { "a.xlsx": xlsx } }]);
    const { codigo, saida } = await analisar(historico);
    assert.equal(codigo, 1);
    assert.deepEqual(listarVersoes(saida), [esperar(historico, "a.xlsx", 0, ATUAL, 1)]);
  });

  it("a versão de um commit com data inválida sai sem ela", async (t) => {
    for (const data of ["lixo", "99999999999999999999 +0000"]) {
      const historico = montarHistorico(t, [{ arquivos: { "a.csv": comPessoas(1) } }]);
      const commit = gravarCommitComData(historico, data);
      historico.git("update-ref", "refs/heads/main", commit);

      const { codigo, saida } = await analisar(historico);

      assert.equal(codigo, 1);
      assert.deepEqual(listarVersoes(saida), [
        `a.csv | sem data, commit ${commit.slice(0, 7)}, ainda no commit atual. | 1 pessoa`,
      ]);
    }
  });
});

// ---------------------------------------------------------------------------
// O USO (RF-01 e RF-05)
// ---------------------------------------------------------------------------

/** @type {Commit[]} */
const COM_UMA_APAGADA = [
  { arquivos: { "dados/a.csv": comPessoas(1), "estoque.csv": LIMPO } },
  { arquivos: { "dados/a.csv": null } },
];

describe("--historico: como ele é usado", () => {
  it("dá o mesmo pela raiz, pela .git, por um clone bare e por outra pasta de trabalho", async (t) => {
    const historico = montarHistorico(t, COM_UMA_APAGADA);
    const { pasta, git } = historico;
    const acima = dirname(pasta);
    git("clone", "--quiet", "--bare", ".", join(acima, "bare"));
    git("worktree", "add", "--quiet", "--detach", join(acima, "outra pasta"));
    const certo = await analisar(historico);
    assert.equal(certo.codigo, 1);
    assert.deepEqual(listarVersoes(certo.saida), [esperar(historico, "dados/a.csv", 0, ANTIGA, 1)]);

    for (const caminho of [
      "repositorio",
      "./repositorio/",
      pasta,
      "repositorio/.git",
      "bare",
      "outra pasta",
    ]) {
      assert.deepEqual(await rodarComando(acima, ["--historico", caminho]), certo, caminho);
      assert.deepEqual(await rodarComando(acima, [caminho, "--historico"]), certo, caminho);
    }
  });

  it("uma pasta com hífen no começo é um caminho, e não uma opção do Git", async (t) => {
    const { pasta } = montarHistorico(t, COM_UMA_APAGADA, "--version");
    const { codigo } = await rodarComando(dirname(pasta), ["--historico", "--", "--version"]);
    assert.equal(codigo, 1);
  });

  it("as variáveis do Git de quem chama não levam a outro repositório", async (t) => {
    const historico = montarHistorico(t, COM_UMA_APAGADA);
    const outro = montarHistorico(t, [{ arquivos: { "estoque.csv": LIMPO } }]);
    const variaveis = {
      ...ambienteLimpo(),
      GIT_DIR: join(outro.pasta, ".git"),
      GIT_WORK_TREE: outro.pasta,
      GIT_OBJECT_DIRECTORY: join(outro.pasta, ".git", "objects"),
    };
    // Controle: com elas, o Git abre o outro.
    const comando = ["rev-list", "--all"];
    const vistos = execFileSync("git", comando, { cwd: historico.pasta, env: variaveis });
    assert.equal(vistos.toString(), `${outro.commits[0]}\n`);

    assert.equal((await analisar(historico, [], { variaveis })).codigo, 1);
  });

  it(
    "nem escritas em minúsculas, que o Windows não distingue",
    { skip: process.platform !== "win32" },
    async (t) => {
      const historico = montarHistorico(t, COM_UMA_APAGADA);
      const outro = montarHistorico(t, [{ arquivos: { "estoque.csv": LIMPO } }]);
      const variaveis = { ...ambienteLimpo(), git_dir: join(outro.pasta, ".git") };
      // Controle: com ela, o Git abre o outro.
      const comando = ["rev-list", "--all"];
      const vistos = execFileSync("git", comando, { cwd: historico.pasta, env: variaveis });
      assert.equal(vistos.toString(), `${outro.commits[0]}\n`);

      assert.equal((await analisar(historico, [], { variaveis })).codigo, 1);
    },
  );

  const SO_UMA =
    "Com --historico, indique a pasta de um repositório, e só uma. Exemplo: rastrodado --historico .";
  const SEM_VALOR =
    "A opção --historico não recebe um valor. Escreva a pasta à parte: rastrodado --historico .";
  for (const { caso, argumentos, esperado } of [
    { caso: "sem caminho", argumentos: ["--historico"], esperado: SO_UMA },
    {
      caso: "com dois caminhos",
      argumentos: ["--historico", ".", "repositorio"],
      esperado: SO_UMA,
    },
    { caso: "com o caminho vazio", argumentos: ["--historico", ""], esperado: SO_UMA },
    {
      caso: "com o caminho depois do sinal de igual",
      argumentos: ["--historico=repositorio"],
      esperado: SEM_VALOR,
    },
    {
      caso: "com nada depois do sinal de igual",
      argumentos: ["--historico=", "."],
      esperado: SEM_VALOR,
    },
    {
      caso: "com um caminho que não existe",
      argumentos: ["--historico", "nada"],
      esperado: "Não encontrei nada.",
    },
    {
      caso: "com um arquivo",
      argumentos: ["--historico", "planilha.csv"],
      esperado: "planilha.csv não é uma pasta. Indique a de um repositório do Git.",
    },
    {
      caso: "com uma pasta que não é um repositório",
      argumentos: ["--historico", "comum"],
      esperado: "comum não é um repositório do Git.",
    },
    ...["repositorio/dados", "repositorio/.git/refs"].map((caminho) => ({
      caso: `com ${caminho}, que não é a raiz`,
      argumentos: ["--historico", caminho],
      esperado: `${caminho} está dentro de um repositório, mas não é a raiz dele. Indique a raiz: o histórico é analisado inteiro.`,
    })),
    {
      caso: "com um repositório que o Git não consegue ler",
      argumentos: ["--historico", "quebrado"],
      esperado: "O Git não conseguiu ler quebrado. Confira o repositório com git fsck.",
    },
  ]) {
    it(`${caso}: 2, com o que fazer e nada analisado`, async (t) => {
      const pasta = dirname(montarHistorico(t, COM_UMA_APAGADA).pasta);
      mkdirSync(join(pasta, "repositorio", "dados"));
      mkdirSync(join(pasta, "comum"));
      writeFileSync(join(pasta, "planilha.csv"), comPessoas(1));
      execFileSync("git", ["init", "--quiet", "quebrado"], { cwd: pasta, env: ambienteLimpo() });
      writeFileSync(join(pasta, "quebrado", ".git", "config"), "[lixo\n");

      assert.deepEqual(await rodarComando(pasta, argumentos), {
        codigo: 2,
        saida: "",
        erro: `${esperado}\n`,
      });
    });
  }

  it("--ajuda vale mais que o que falta", async (t) => {
    const { codigo, erro } = await rodarComando(gravarArquivos(t), ["--historico", "--ajuda"]);
    assert.deepEqual([codigo, erro], [0, ""]);
  });
});

describe("--historico: o Git que o computador tem", () => {
  const PRECISA = "A opção --historico precisa do Git 2.39 ou mais novo";
  const NAO_ENCONTRADO = `${PRECISA}, e ele não foi encontrado.`;

  /**
   * Prepara um computador em que o Git não existe.
   *
   * @param {TestContext} t O contexto do teste.
   * @returns {NodeJS.ProcessEnv} As variáveis de ambiente.
   */
  const semGit = (t) => ({
    ...Object.fromEntries(
      Object.entries(ambienteLimpo()).filter(([nome]) => !/^path$/i.test(nome)),
    ),
    PATH: gravarArquivos(t),
  });

  it("sem o Git: 2, com a versão de que precisa", async (t) => {
    const historico = montarHistorico(t, COM_UMA_APAGADA);
    assert.deepEqual(await analisar(historico, [], { variaveis: semGit(t) }), {
      codigo: 2,
      saida: "",
      erro: `${NAO_ENCONTRADO}\n`,
    });
  });

  it("sem a opção, o comando não procura o Git", async (t) => {
    const pasta = gravarArquivos(t, { "a.csv": comPessoas(1) });
    const marca = join(gravarArquivos(t), "marca");
    const variaveis = plantarGit(
      t,
      `require("node:fs").writeFileSync(${JSON.stringify(marca)}, ""); process.exit(1);`,
    );

    assert.equal((await rodarComando(pasta, ["."], { variaveis })).codigo, 1);
    assert.equal(existsSync(marca), false);
    assert.equal((await rodarComando(pasta, ["."], { variaveis: semGit(t) })).codigo, 1);
    // Controle: com a opção, ele é chamado.
    await rodarComando(pasta, ["--historico", "."], { variaveis });
    assert.equal(existsSync(marca), true);
  });

  for (const { resposta, esperado } of [
    { resposta: "git version 2.38.9", esperado: `${PRECISA}. Este é o 2.38.9.` },
    { resposta: "git version 2.9.5 (Apple Git-81)", esperado: `${PRECISA}. Este é o 2.9.5.` },
    { resposta: "git version 1.99.0.windows.1", esperado: `${PRECISA}. Este é o 1.99.0.` },
    { resposta: "faltam as ferramentas", esperado: NAO_ENCONTRADO },
    { resposta: "git version 2.39.0", esperado: null },
    { resposta: "git version 3.0", esperado: null },
  ]) {
    it(`com "${resposta}": ${esperado === null ? "analisa" : "2, com o motivo"}`, async (t) => {
      const historico = montarHistorico(t, COM_UMA_APAGADA);
      const variaveis = plantarGit(
        t,
        `if (subcomando !== "version") chamarOVerdadeiro();
        process.stdout.write(${JSON.stringify(`${resposta}\n`)});
        process.exit(0);`,
      );
      const { codigo, erro } = await analisar(historico, [], { variaveis });
      assert.deepEqual([codigo, erro], esperado === null ? [1, ""] : [2, `${esperado}\n`]);
    });
  }

  it("o git que existe e só avisa que faltam as ferramentas conta como não encontrado", async (t) => {
    const historico = montarHistorico(t, COM_UMA_APAGADA);
    const variaveis = plantarGit(t, 'process.stderr.write("git version 2.50.0"); process.exit(1);');
    const { codigo, erro } = await analisar(historico, [], { variaveis });
    assert.deepEqual([codigo, erro], [2, `${NAO_ENCONTRADO}\n`]);
  });

  it("um repositório que ele se recusa a abrir: 2, sem contornar a recusa", async (t) => {
    const historico = montarHistorico(t, COM_UMA_APAGADA);
    // O próprio Git tem esta variável, para os testes dele: a mensagem é a de verdade.
    const variaveis = plantarGit(t, 'chamarOVerdadeiro({ GIT_TEST_ASSUME_DIFFERENT_OWNER: "1" });');
    assert.deepEqual(await analisar(historico, [], { variaveis }), {
      codigo: 2,
      saida: "",
      erro: "O Git se recusou a abrir ., porque ele pode ser de outro usuário deste computador. Se você confia nele, veja a opção safe.directory na documentação do Git.\n",
    });
  });
});

// ---------------------------------------------------------------------------
// A ESCOLHA (RF-03)
// ---------------------------------------------------------------------------

describe("--historico: o que entra na análise", () => {
  it("valem as regras de uma pasta", async (t) => {
    const historico = montarHistorico(t, [
      {
        arquivos: {
          "a.csv": comPessoas(1),
          "b.TSV": comPessoas(2),
          "antiga.xls": montarOle(["Workbook"]).bytes,
          "c.txt": comPessoas(3),
          "d.txt": comPessoas(3),
          "~$e.xlsx": "x",
          "leia.md": comPessoas(4),
          "atalho.csv": { link: "a.csv" },
          "node_modules/f.csv": comPessoas(5),
          "sub/node_modules/g/h.csv": comPessoas(6),
          "biblioteca.csv": { submodulo: "1".repeat(40) },
        },
      },
      // O mesmo TXT, mudado: conta o caminho, e não a versão.
      { arquivos: { "c.txt": comPessoas(4) } },
    ]);

    const { codigo, saida, erro } = await analisar(historico);

    // Por causa do XLS antigo, que não é lido.
    assert.deepEqual([codigo, erro], [2, ""]);
    assert.deepEqual(listarVersoes(saida), [
      esperar(historico, "a.csv", 0, ATUAL, 1),
      esperar(historico, "antiga.xls", 0, ATUAL),
      esperar(historico, "b.TSV", 0, ATUAL, 2),
    ]);
    assert.ok(
      saida.includes(
        "\nFora da análise: 2 arquivos TXT (não lidos num histórico), 1 arquivo temporário do Excel (criado com a planilha aberta), 1 link simbólico (o comando não o segue).\n",
      ),
    );
  });

  it("--ignorar vale a partir da raiz do repositório, e não da pasta atual", async (t) => {
    const historico = montarHistorico(t, [
      {
        arquivos: {
          "dados/a.csv": comPessoas(1),
          "dados/b.csv": comPessoas(2),
          "outros/dados/c.csv": comPessoas(3),
          "testes/d.csv": comPessoas(4),
          "x/testes/e.csv": comPessoas(5),
          "x/testes/y/f.csv": comPessoas(6),
          "leia.md": "x",
        },
      },
      { arquivos: { "dados/a.csv": comPessoas(7), "testes/d.csv": null } },
    ]);
    const padroes = ["dados/*.csv", "testes/", "*.md"];

    const { codigo, saida, erro } = await rodarComando(dirname(historico.pasta), [
      "--historico",
      "repositorio",
      ...padroes.flatMap((padrao) => ["--ignorar", padrao]),
    ]);

    assert.deepEqual([codigo, erro], [1, ""]);
    assert.deepEqual(listarVersoes(saida), [esperar(historico, "outros/dados/c.csv", 0, ATUAL, 3)]);
    assert.ok(saida.includes("\nFora da análise: 2 arquivos ignorados, 2 pastas ignoradas.\n"));
  });

  it("o conteúdo com um dos caminhos ignorado é analisado pelo outro, sem citar aquele", async (t) => {
    const historico = montarHistorico(t, [
      { arquivos: { "a.csv": comPessoas(1) } },
      { arquivos: { "a.csv": null, "testes/b.csv": comPessoas(1) } },
    ]);
    const { codigo, saida } = await analisar(historico, ["--ignorar", "testes/"]);
    assert.equal(codigo, 1);
    // O caminho não é citado, mas a frase não pode dizer que o conteúdo já saiu dali.
    assert.deepEqual(listarVersoes(saida), [esperar(historico, "a.csv", 0, ATUAL, 1)]);
  });

  for (const { onde, agora } of [
    { onde: "num TXT", agora: "a.txt" },
    { onde: "em node_modules", agora: "node_modules/a.csv" },
  ]) {
    it(`o conteúdo que hoje só está ${onde} ainda está no commit atual`, async (t) => {
      const historico = montarHistorico(t, [
        { arquivos: { "a.csv": comPessoas(1), "b.csv": comPessoas(2) } },
        { arquivos: { "a.csv": null, "b.csv": null, [agora]: comPessoas(1) } },
      ]);
      const { saida } = await analisar(historico);
      // A outra é o controle: o conteúdo dela não está mais em lugar nenhum.
      assert.deepEqual(listarVersoes(saida), [
        esperar(historico, "a.csv", 0, ATUAL, 1),
        esperar(historico, "b.csv", 0, ANTIGA, 2),
      ]);
    });
  }

  it("avisa do padrão que não serviu para nada", async (t) => {
    const historico = montarHistorico(t, COM_UMA_APAGADA);
    const { codigo, erro } = await analisar(historico, [
      ...["--ignorar", "nada/", "--ignorar", "estoque.csv"],
    ]);
    assert.deepEqual(
      [codigo, erro],
      [1, "Nenhum arquivo casou com --ignorar nada/. Confira se ele está escrito certo.\n"],
    );
  });

  it("--tipos muda o código, e não a saída do que foi achado", async (t) => {
    const historico = montarHistorico(t, COM_UMA_APAGADA);
    const { codigo, saida } = await analisar(historico, ["--tipos", "cnpj"]);
    assert.equal(codigo, 0);
    assert.deepEqual(listarVersoes(saida), [esperar(historico, "dados/a.csv", 0, ANTIGA, 1)]);
  });

  for (const { padrao, ignorado } of [
    { padrao: "a.csv", ignorado: "1 arquivo ignorado" },
    { padrao: "dados/", ignorado: "1 pasta ignorada" },
  ]) {
    it(`só com ${ignorado}, a saída não diz que não há nenhuma planilha`, async (t) => {
      const historico = montarHistorico(t, [{ arquivos: { "dados/a.csv": comPessoas(1) } }]);
      assert.deepEqual(await analisar(historico, ["--ignorar", padrao]), {
        codigo: 0,
        saida: `Nada foi analisado.\nFora da análise: ${ignorado}.\n${NAO_OLHADO}\n`,
        erro: "",
      });
    });
  }

  for (const { caso, commits, esperado } of [
    {
      caso: "sem nenhum commit",
      commits: [],
      esperado: "O repositório não tem nenhum commit. Nada foi analisado.",
    },
    {
      caso: "sem nenhuma planilha",
      commits: [{ arquivos: { "leia.md": "x" } }],
      esperado: "Nenhuma planilha encontrada no histórico. Nada foi analisado.",
    },
  ]) {
    it(`um repositório ${caso}: 0, e a saída diz isso`, async (t) => {
      assert.deepEqual(await analisar(montarHistorico(t, commits)), {
        codigo: 0,
        saida: `${esperado}\n${NAO_OLHADO}\n`,
        erro: "",
      });
    });
  }
});

// ---------------------------------------------------------------------------
// O QUE FALTA (RF-04)
// ---------------------------------------------------------------------------

const RASO =
  "O histórico está incompleto: este clone é raso, e faltam os commits mais antigos. Baixe-os com git fetch --unshallow e analise de novo.";
const PARCIAL =
  "O histórico está incompleto: este clone é parcial, e falta o conteúdo de alguns arquivos. Clone o repositório de novo, sem --filter, e analise o clone novo.";
const PAROU =
  "O histórico está incompleto: o Git parou antes do fim. Confira o repositório com git fsck.";
const AUSENTE = "Não foi lida. O conteúdo não está neste clone.";
const DANIFICADA =
  "Não foi lida. O Git não conseguiu entregar o conteúdo até o fim. Confira o repositório com git fsck.";
const GRANDE =
  "Não foi lida. Uma versão do histórico pode ter até 256 MB. Uma maior precisa ser copiada para um arquivo, com git show, e analisada ali.";

/**
 * Lista por que há versões não lidas.
 *
 * @param {string} saida A saída padrão.
 * @returns {string[]} O caminho e a frase de cada motivo, na ordem da saída.
 */
const listarNaoLidas = (saida) =>
  saida.split("\n\n").flatMap((planilha) => {
    const [caminho, ...linhas] = planilha.split("\n");
    return linhas
      .filter((linha) => /^Não (foi lida|foram lidas)\./.test(linha))
      .map((linha) => `${caminho} | ${linha}`);
  });

describe("--historico: o clone em que falta algo termina em 2", () => {
  /**
   * Monta um repositório e um clone dele.
   *
   * @param {TestContext} t O contexto do teste.
   * @param {readonly string[]} opcoes As do `git clone`.
   * @param {readonly Commit[]} [commits=COM_UMA_APAGADA] Os commits do original.
   * @returns {{ inteiro: Historico, clone: Historico }} Os dois.
   */
  const clonar = (t, opcoes, commits = COM_UMA_APAGADA) => clonarHistorico(t, opcoes, commits);

  /**
   * Traz um conteúdo para um clone parcial, pedindo-o ao Git.
   *
   * @param {Historico} clone O clone.
   * @param {string} caminho Onde ele está, com o commit antes, como em "main:a.csv".
   * @returns {void}
   */
  const baixar = ({ pasta }, caminho) =>
    void execFileSync("git", ["cat-file", "blob", caminho], { cwd: pasta, env: ambienteLimpo() });

  it("controle: o clone inteiro termina como o original", async (t) => {
    const { inteiro, clone } = clonar(t, []);
    const certo = await analisar(inteiro);
    assert.equal(certo.codigo, 1);
    assert.ok(!certo.saida.includes("incompleto"));
    assert.deepEqual(await analisar(clone), certo);
  });

  it("o raso, em que a planilha apagada nem aparece", async (t) => {
    const { codigo, saida, erro } = await analisar(clonar(t, ["--depth=1"]).clone);
    assert.deepEqual([codigo, erro], [2, ""]);
    assert.equal(
      saida,
      [
        RASO,
        "",
        "1 planilha no histórico, em 1 versão, sem nenhum dos dados procurados.",
        ...PROCURADO,
        "",
      ].join("\n"),
    );
  });

  it("o raso com um achado: o código continua 2", async (t) => {
    const { clone } = clonar(
      t,
      ["--depth=1"],
      [
        { arquivos: { "a.csv": comPessoas(3) } },
        { arquivos: { "a.csv": comPessoas(1), "b.csv": comPessoas(2) } },
      ],
    );
    const { codigo, saida } = await analisar(clone);
    assert.equal(codigo, 2);
    assert.equal(listarVersoes(saida).length, 2);
    assert.ok(saida.includes(`\n${RASO}\n\nPelo menos 2 pessoas,`));
  });

  it("o raso em que não sobrou nenhuma planilha", async (t) => {
    const { clone } = clonar(
      t,
      ["--depth=1"],
      [{ arquivos: { "a.csv": comPessoas(1), "leia.md": "x" } }, { arquivos: { "a.csv": null } }],
    );
    assert.deepEqual(await analisar(clone), {
      codigo: 2,
      saida: `Nada foi analisado.\n${RASO}\n${NAO_OLHADO}\n`,
      erro: "",
    });
  });

  it("o parcial sem nenhum conteúdo: cada versão sai como não lida", async (t) => {
    const { inteiro, clone } = clonar(t, ["--filter=blob:none"]);
    const curto = inteiro.commits[0]?.slice(0, 7);
    assert.deepEqual(await analisar(clone), {
      codigo: 2,
      saida: [
        "dados/a.csv",
        AUSENTE,
        `- 05/01/2026, commit ${curto}, só no histórico.`,
        "",
        "estoque.csv",
        AUSENTE,
        `- 05/01/2026, commit ${curto}, ainda no commit atual.`,
        "",
        "Nada foi analisado.",
        PARCIAL,
        NAO_OLHADO,
        "",
      ].join("\n"),
      erro: "",
    });
  });

  it("o parcial sem as listas de arquivos, em que o Git para: a frase é a do clone", async (t) => {
    assert.deepEqual(await analisar(clonar(t, ["--filter=tree:0"]).clone), {
      codigo: 2,
      saida: `Nada foi analisado.\n${PARCIAL}\n${NAO_OLHADO}\n`,
      erro: "",
    });
  });

  it("o parcial em que falta só uma: o resto é analisado, e cada uma sai no lugar dela", async (t) => {
    const { inteiro, clone } = clonar(
      t,
      ["--filter=blob:none"],
      [
        {
          arquivos: {
            "a.csv": comPessoas(1),
            "b.csv": comPessoas(2),
            "c.csv": comPessoas(3),
            "d.csv": comPessoas(4),
          },
        },
      ],
    );
    baixar(clone, "HEAD:a.csv");
    baixar(clone, "HEAD:c.csv");

    const { codigo, saida, erro } = await analisar(clone);

    assert.deepEqual([codigo, erro], [2, ""]);
    assert.deepEqual(listarVersoes(saida), [
      esperar(inteiro, "a.csv", 0, ATUAL, 1),
      esperar(inteiro, "b.csv", 0, ATUAL),
      esperar(inteiro, "c.csv", 0, ATUAL, 3),
      esperar(inteiro, "d.csv", 0, ATUAL),
    ]);
    assert.deepEqual(listarNaoLidas(saida), [`b.csv | ${AUSENTE}`, `d.csv | ${AUSENTE}`]);
    assert.ok(saida.includes(`\n\n${PARCIAL}\n\nPelo menos 3 pessoas,`));
    assert.ok(saida.includes("\nO total não inclui as 2 versões que não foram lidas.\n"));
    assert.ok(
      saida.includes(
        "\n4 planilhas no histórico, em 4 versões: 2 com algum dos dados procurados, 2 não lidas.\n",
      ),
    );
  });

  it("controle: o parcial em que só falta o que não é planilha está completo", async (t) => {
    const { clone } = clonar(
      t,
      ["--filter=blob:none"],
      [{ arquivos: { "a.csv": comPessoas(1), "leia.md": "um texto" } }],
    );
    baixar(clone, "HEAD:a.csv");
    const { codigo, saida } = await analisar(clone);
    assert.equal(codigo, 1);
    assert.ok(!saida.includes("incompleto"));
  });

  it("o parcial com a marca das versões antigas do Git: o mesmo resultado", async (t) => {
    const { clone } = clonar(t, ["--filter=blob:none"]);
    const certo = await analisar(clone);
    /** @type {(...argumentos: string[]) => string} */
    const configurar = (...argumentos) =>
      execFileSync("git", ["config", ...argumentos], {
        cwd: clone.pasta,
        env: ambienteLimpo(),
        encoding: "utf8",
      });
    configurar("--unset", "remote.origin.partialclonefilter");
    configurar("extensions.partialClone", "origin");
    // Controle: a marca de agora não está mais lá.
    assert.ok(!configurar("--list").includes("partialclonefilter"));

    assert.ok(certo.saida.includes(PARCIAL));
    assert.deepEqual(await analisar(clone), certo);
  });

  it("o raso e parcial ao mesmo tempo: as duas frases", async (t) => {
    const { clone } = clonar(t, ["--depth=1", "--filter=blob:none"]);
    const { codigo, saida } = await analisar(clone);
    assert.equal(codigo, 2);
    assert.ok(saida.endsWith(`\nNada foi analisado.\n${RASO}\n${PARCIAL}\n${NAO_OLHADO}\n`));
  });
});

describe("--historico: o conteúdo que o Git não entrega termina em 2", () => {
  /** @type {Commit[]} */
  const TRES = [
    {
      arquivos: {
        "a.csv": comPessoas(1),
        // Passa do que o Git entrega de uma vez: cortado, ele para no meio da resposta.
        "b.csv": comPessoas(2) + Array.from({ length: 200_000 }, (_, i) => `${i * i}\n`).join(""),
        "c.csv": comPessoas(3),
      },
    },
  ];

  /**
   * Acha o arquivo em que o Git guarda um conteúdo.
   *
   * @param {Historico} historico O repositório.
   * @param {string} caminho O caminho da planilha, no commit atual.
   * @returns {string} O endereço dele.
   */
  const acharObjeto = ({ pasta, git }, caminho) => {
    const conteudo = git("rev-parse", `main:${caminho}`).trim();
    return join(pasta, ".git", "objects", conteudo.slice(0, 2), conteudo.slice(2));
  };

  it("controle: o mesmo repositório, inteiro", async (t) => {
    const { codigo, saida } = await analisar(montarHistorico(t, TRES));
    assert.equal(codigo, 1);
    assert.deepEqual(listarNaoLidas(saida), []);
    assert.ok(saida.includes("\n\n3 pessoas, contadas"));
  });

  for (const { caso, danificar } of [
    {
      // O Git o entrega sem reclamar. Sem a conferência, a planilha passaria por limpa.
      caso: "trocado por outro",
      danificar: () => deflateSync(`blob ${Buffer.byteLength(LIMPO)}\0${LIMPO}`),
    },
    {
      caso: "trocado por outro do mesmo tamanho",
      danificar: (/** @type {Buffer} */ objeto) => {
        const claro = inflateSync(objeto);
        claro.write("X", claro.length - 2);
        return deflateSync(claro);
      },
    },
    {
      caso: "cortado",
      danificar: (/** @type {Buffer} */ objeto) => objeto.subarray(0, objeto.length / 2),
    },
    { caso: "ilegível", danificar: () => Buffer.from("lixo") },
    { caso: "apagado", danificar: () => null },
  ]) {
    it(`${caso}: a versão sai como danificada, e as outras são analisadas`, async (t) => {
      const historico = montarHistorico(t, TRES);
      const endereco = acharObjeto(historico, "b.csv");
      const danificado = danificar(readFileSync(endereco));
      // O Git o grava só para leitura.
      rmSync(endereco, { force: true });
      if (danificado !== null) writeFileSync(endereco, danificado);

      const { codigo, saida, erro } = await analisar(historico);

      assert.deepEqual([codigo, erro], [2, ""]);
      assert.deepEqual(listarNaoLidas(saida), [`b.csv | ${DANIFICADA}`]);
      const vistas = listarVersoes(saida);
      assert.deepEqual(
        [vistas[0], vistas[2]],
        [esperar(historico, "a.csv", 0, ATUAL, 1), esperar(historico, "c.csv", 0, ATUAL, 3)],
      );
      assert.ok(saida.includes("\n\nPelo menos 3 pessoas,"));
      // Nada falta no histórico: a frase de um clone mandaria fazer o que não resolve.
      assert.ok(!saida.includes("incompleto"));
    });
  }

  it("com uma só lida, o total sai assim mesmo, e diz que falta a outra", async (t) => {
    const historico = montarHistorico(t, [
      { arquivos: { "a.csv": comPessoas(1), "b.csv": comPessoas(2) } },
    ]);
    rmSync(acharObjeto(historico, "b.csv"), { force: true });

    const { codigo, saida } = await analisar(historico);

    assert.equal(codigo, 2);
    assert.ok(
      saida.includes(
        "\n\nPelo menos 1 pessoa, contada pelos CPFs diferentes.\nO total não inclui a versão que não foi lida.\n\n",
      ),
    );
  });

  it("sem nenhuma que possa ser lida, a saída não diz que não há planilhas", async (t) => {
    const historico = montarHistorico(t, [{ arquivos: { "a.csv": comPessoas(1) } }]);
    rmSync(acharObjeto(historico, "a.csv"), { force: true });
    const { codigo, saida } = await analisar(historico);
    assert.equal(codigo, 2);
    assert.ok(saida.endsWith(`\n\nNada foi analisado.\n${NAO_OLHADO}\n`));
  });

  it("a referência do Git LFS: a frase não manda baixar a planilha de agora", async (t) => {
    const historico = montarHistorico(t, [
      {
        arquivos: {
          "a.csv": comPessoas(1),
          "b.csv": `version https://git-lfs.github.com/spec/v1\noid sha256:${"0".repeat(64)}\nsize 1\n`,
        },
      },
    ]);
    const { codigo, saida } = await analisar(historico);
    assert.equal(codigo, 2);
    assert.deepEqual(listarNaoLidas(saida), [
      "b.csv | Não foi lida. O histórico só tem a referência do Git LFS, e não a planilha.",
    ]);
    assert.ok(!saida.includes("incompleto"));
  });

  for (const { tamanho, frase } of [
    { tamanho: 256 * 1024 * 1024 + 1, frase: GRANDE },
    // No limite, ela é pedida. O tamanho não confere, e a frase é a de um dano.
    { tamanho: 256 * 1024 * 1024, frase: DANIFICADA },
  ]) {
    it(`uma versão de ${tamanho} bytes: ${frase === GRANDE ? "não é" : "é"} pedida ao Git`, async (t) => {
      const historico = montarHistorico(t, TRES);
      // Só o tamanho é de mentira: um conteúdo destes encheria a memória da máquina do teste.
      const tamanhos = Object.fromEntries(
        ["a.csv", "b.csv", "c.csv"].map((nome) => [
          historico.git("rev-parse", `main:${nome}`).trim(),
          nome === "b.csv" ? tamanho : Number(historico.git("cat-file", "-s", `main:${nome}`)),
        ]),
      );
      const variaveis = plantarGit(
        t,
        `if (!argumentos.includes("--batch-check")) chamarOVerdadeiro();
        const tamanhos = ${JSON.stringify(tamanhos)};
        const pedidos = require("node:fs").readFileSync(0, "utf8").trim().split("\\n");
        process.stdout.write(pedidos.map((um) => um + " blob " + tamanhos[um] + "\\n").join(""));
        process.exit(0);`,
      );

      const { codigo, saida } = await analisar(historico, [], { variaveis });

      assert.equal(codigo, 2);
      assert.deepEqual(listarNaoLidas(saida), [`b.csv | ${frase}`]);
      assert.ok(saida.includes("\n\nPelo menos 3 pessoas,"));
    });
  }
});

describe("--historico: o Git que para no meio termina em 2", () => {
  /**
   * Analisa com um Git que faz tudo e, numa das perguntas, termina com erro.
   *
   * @param {TestContext} t O contexto do teste.
   * @param {Historico} historico O repositório.
   * @param {string} qual O argumento que só essa pergunta tem.
   * @returns {Promise<Resultado>} O que o comando escreveu e o código.
   */
  const analisarComFalha = (t, historico, qual) =>
    analisar(historico, [], {
      variaveis: plantarGit(
        t,
        `chamarOVerdadeiro({}, argumentos.includes(${JSON.stringify(qual)}) ? 1 : undefined);`,
      ),
    });

  for (const qual of ["for-each-ref", "--date-order", "diff-tree", "ls-tree", "--batch-check"]) {
    it(`em ${qual}: o que já veio é analisado, e o total é um pelo menos`, async (t) => {
      const historico = montarHistorico(t, [
        { arquivos: { "a.csv": comPessoas(1), "b.csv": comPessoas(2) } },
      ]);
      const { codigo, saida, erro } = await analisarComFalha(t, historico, qual);
      assert.deepEqual([codigo, erro], [2, ""]);
      assert.equal(listarVersoes(saida).length, 2);
      assert.ok(saida.includes(`\n\n${PAROU}\n\nPelo menos 2 pessoas,`));
    });
  }

  it("sem nenhuma planilha até ali, a saída não diz que não há nenhuma", async (t) => {
    const historico = montarHistorico(t, [{ arquivos: { "leia.md": "x" } }]);
    assert.deepEqual(await analisarComFalha(t, historico, "diff-tree"), {
      codigo: 2,
      saida: `Nada foi analisado.\n${PAROU}\n${NAO_OLHADO}\n`,
      erro: "",
    });
  });

  it("com uma lista de arquivos apagada, num repositório que não é um clone parcial", async (t) => {
    const historico = montarHistorico(t, COM_UMA_APAGADA);
    const arvore = historico.git("rev-parse", "main~1:dados").trim();
    rmSync(join(historico.pasta, ".git", "objects", arvore.slice(0, 2), arvore.slice(2)), {
      force: true,
    });
    const { codigo, saida } = await analisar(historico);
    assert.equal(codigo, 2);
    assert.ok(saida.includes(PAROU));
    assert.ok(!saida.includes("parcial"));
  });
});

// ---------------------------------------------------------------------------
// O RESULTADO (RF-06, RF-07, RF-09, RF-11 E RF-13)
// ---------------------------------------------------------------------------

const [CPF_A = "", CPF_B = "", CPF_C = "", CPF_D = ""] = CPFS;

const ODS = montarZip([
  {
    nome: "mimetype",
    conteudo: "application/vnd.oasis.opendocument.spreadsheet",
    comprimida: false,
  },
  { nome: "content.xml", conteudo: "<office:document-content/>" },
]);
const NAO_LE_ODS =
  "Este é o formato ODS, do LibreOffice, que o comando não lê. Abra o arquivo no Excel ou no LibreOffice, salve como XLSX e analise o arquivo novo.";

/**
 * Monta um XLSX em que a segunda aba não pode ser lida.
 *
 * @param {string[][]} linhas As linhas da primeira aba.
 * @returns {Uint8Array} O arquivo.
 */
const lidoEmParte = (linhas) =>
  montarZip(
    partesComAbas([
      { nome: "Loja", conteudo: montarConteudo(linhas) },
      { nome: "Metas", conteudo: "isto não é XML" },
    ]),
  );

/**
 * Separa da saída o que é de uma planilha.
 *
 * @param {string} saida A saída padrão.
 * @param {string} caminho O caminho dela.
 * @returns {string[] | undefined} As linhas, sem a do caminho; `undefined` se ela não aparece.
 */
const separarPlanilha = (saida, caminho) =>
  saida
    .split("\n\n")
    .map((planilha) => planilha.split("\n"))
    .find(([primeira]) => primeira === caminho)
    ?.slice(1);

describe("--historico: o resultado por planilha", () => {
  it("o texto inteiro, igual em duas execuções", async (t) => {
    const historico = montarHistorico(t, [
      {
        arquivos: {
          "metas.ods": ODS,
          "modelo.csv": LIMPO,
          "dados/clientes.csv": `CPF;E-mail\n${CPF_A};a@exemplo.com.br\n${CPF_C};c@exemplo.com.br\n${CPF_D};d@exemplo.com.br\n`,
        },
      },
      { arquivos: { "clientes.csv": `Cliente;CPF\nUm;${CPF_A}\nDois;${CPF_B}\n` } },
      {
        arquivos: {
          "clientes.csv": null,
          "dados/clientes.csv": `Cliente;CPF\nUm;${CPF_A}\nDois;${CPF_B}\n`,
        },
      },
      { arquivos: { "dados/clientes.csv": LIMPO } },
    ]);
    const [primeiro, segundo] = historico.commits.map((hash) => hash.slice(0, 7));

    const resultado = await analisar(historico, ["--ignorar", "modelo.csv"]);

    assert.deepEqual([resultado.codigo, resultado.erro], [2, ""]);
    assert.equal(
      resultado.saida,
      [
        "dados/clientes.csv",
        `Versão de 06/01/2026, commit ${segundo}, só no histórico. Também esteve em clientes.csv.`,
        "- 2 pessoas, contadas pelos CPFs diferentes.",
        "- coluna B (CPF): 2 de CPF. Na coluna inteira.",
        "Outras versões com algum dos dados procurados:",
        `- 05/01/2026, commit ${primeiro}, só no histórico: CPF e e-mail, 3 pessoas.`,
        "",
        "metas.ods",
        `Não foi lida. ${NAO_LE_ODS}`,
        `- 05/01/2026, commit ${primeiro}, ainda no commit atual.`,
        "",
        "Pelo menos 4 pessoas, contadas pelos CPFs diferentes.",
        "Quem aparece em mais de uma versão conta uma vez.",
        "O total não inclui a versão que não foi lida.",
        "",
        "2 planilhas no histórico, em 4 versões: 2 com algum dos dados procurados, 1 sem nenhum deles, 1 não lida.",
        "Fora da análise: 1 arquivo ignorado.",
        ...PROCURADO,
        APAGAR,
        "",
      ].join("\n"),
    );
    assert.deepEqual(await analisar(historico, ["--ignorar", "modelo.csv"]), resultado);
  });

  it("a lida só em parte sai completa, com achado ou sem, antes das que saem em uma linha", async (t) => {
    const historico = montarHistorico(t, [
      { arquivos: { "a.xlsx": lidoEmParte([["CPF"], [CPF_A]]) } },
      { arquivos: { "a.xlsx": comPessoas(2) } },
      {
        arquivos: {
          "a.xlsx": lidoEmParte([
            ["Produto", "Preço"],
            ["Lápis", "3,90"],
          ]),
        },
      },
      { arquivos: { "a.xlsx": comPessoas(3) } },
    ]);
    const [c0, c1, c2, c3] = historico.commits.map((hash) => hash.slice(0, 7));
    const FALTOU = "- Faltou ler: A aba 2 não foi lida, porque está danificada.";

    const { codigo, saida } = await analisar(historico);

    assert.equal(codigo, 2);
    assert.deepEqual(separarPlanilha(saida, "a.xlsx"), [
      `Versão de 08/01/2026, commit ${c3}, ainda no commit atual.`,
      "- 3 pessoas, contadas pelos CPFs diferentes.",
      "- coluna A (CPF): 3 de CPF. Na coluna inteira.",
      `Versão de 07/01/2026, commit ${c2}, só no histórico.`,
      FALTOU,
      "- Nenhum dos dados procurados foi encontrado na parte lida.",
      `Versão de 05/01/2026, commit ${c0}, só no histórico.`,
      FALTOU,
      "- Pelo menos 1 pessoa, contada pelos CPFs diferentes.",
      "- aba Loja, coluna A (CPF): 1 de CPF. Na coluna inteira.",
      "Outras versões com algum dos dados procurados:",
      `- 06/01/2026, commit ${c1}, só no histórico: CPF, 2 pessoas.`,
    ]);
    assert.ok(
      saida.includes(
        "\n1 planilha no histórico, em 4 versões: 3 com algum dos dados procurados, 1 lida só em parte.\n",
      ),
    );
  });

  it("as não lidas saem no fim, juntas por motivo, com os outros caminhos de cada uma", async (t) => {
    const outroOds = montarZip([
      {
        nome: "mimetype",
        conteudo: "application/vnd.oasis.opendocument.spreadsheet",
        comprimida: false,
      },
    ]);
    const historico = montarHistorico(t, [
      { arquivos: { "a.csv": ODS, "velha.csv": outroOds } },
      { arquivos: { "a.csv": "" } },
      { arquivos: { "a.csv": outroOds, "velha.csv": null } },
      { arquivos: { "a.csv": comPessoas(1) } },
    ]);
    const [c0, c1, , c3] = historico.commits.map((hash) => hash.slice(0, 7));

    const { codigo, saida } = await analisar(historico);

    assert.equal(codigo, 2);
    assert.deepEqual(separarPlanilha(saida, "a.csv"), [
      `Versão de 08/01/2026, commit ${c3}, ainda no commit atual.`,
      "- 1 pessoa, contada pelos CPFs diferentes.",
      "- coluna A (CPF): 1 de CPF. Na coluna inteira.",
      `Não foram lidas. ${NAO_LE_ODS}`,
      `- 05/01/2026, commit ${c0}, só no histórico. Também esteve em velha.csv.`,
      `- 05/01/2026, commit ${c0}, só no histórico.`,
      "Não foi lida. O arquivo está vazio. Confira se é o arquivo certo.",
      `- 06/01/2026, commit ${c1}, só no histórico.`,
    ]);
    assert.ok(saida.includes("\nO total não inclui as 3 versões que não foram lidas.\n"));
    assert.ok(
      saida.includes(
        "\n1 planilha no histórico, em 4 versões: 1 com algum dos dados procurados, 3 não lidas.\n",
      ),
    );
  });

  it("em uma linha: os tipos na ordem de sempre, sem a conta se não há como contar", async (t) => {
    const historico = montarHistorico(t, [
      { arquivos: { "a.csv": "CNPJ\n11.222.333/0001-81\n" } },
      {
        arquivos: {
          "a.csv": `Dado;Outro\n***.258.369-**;11.222.333/0001-81\n`,
        },
      },
      { arquivos: { "a.csv": `E-mail;CPF\na@exemplo.com.br;${CPF_A}\nb@exemplo.com.br;\n` } },
      { arquivos: { "a.csv": comPessoas(1) } },
    ]);
    const [c0, c1, c2] = historico.commits.map((hash) => hash.slice(0, 7));

    const { saida } = await analisar(historico);

    assert.deepEqual(separarPlanilha(saida, "a.csv")?.slice(3), [
      "Outras versões com algum dos dados procurados:",
      `- 07/01/2026, commit ${c2}, só no histórico: CPF e e-mail, 1 pessoa.`,
      `- 06/01/2026, commit ${c1}, só no histórico: CPF mascarado e CNPJ.`,
      `- 05/01/2026, commit ${c0}, só no histórico: CNPJ.`,
    ]);
  });

  it("em uma linha, a de um commit com data inválida diz que não a tem", async (t) => {
    const historico = montarHistorico(t, [{ arquivos: { "a.csv": comPessoas(2) } }]);
    const semData = gravarCommitComData(historico, "lixo");
    // Um filho dela, com outro conteúdo no mesmo caminho.
    const blob = historico.gitCom(comPessoas(1), "hash-object", "-w", "--stdin").trim();
    const nova = historico.gitCom(`100644 blob ${blob}\ta.csv\n`, "mktree").trim();
    const atual = historico.git("commit-tree", nova, "-p", semData, "-m", "m").trim();
    historico.git("update-ref", "refs/heads/main", atual);

    const { saida } = await analisar(historico);

    assert.equal(
      separarPlanilha(saida, "a.csv")?.at(-1),
      `- Sem data, commit ${semData.slice(0, 7)}, só no histórico: CPF, 2 pessoas.`,
    );
  });

  it("a limpa só entra na contagem, mesmo com um aviso", async (t) => {
    const comAviso = montarZip(
      partesComAbas([
        {
          nome: "Loja",
          conteudo: montarConteudo([
            ["Produto", "Preço"],
            ["Lápis", "3,90"],
          ]),
          relacoes: [{ tipo: "comments", alvo: "../comments1.xml" }],
        },
      ]),
    );
    const { pasta } = montarHistorico(t, [{ arquivos: { "a.xlsx": comAviso } }]);
    const { codigo, saida } = await rodarComando(pasta, ["--historico", "."]);
    assert.equal(codigo, 0);
    assert.ok(saida.startsWith("1 planilha no histórico, em 1 versão, sem nenhum dos dados"));
    // Controle: numa pasta, o aviso aparece.
    const numaPasta = await rodarComando(gravarArquivos(t, { "a.xlsx": comAviso }), ["."]);
    assert.ok(numaPasta.saida.includes("- Aviso, aba Loja:"));
  });

  it("um nome com um dado sai omitido, sem a posição, também entre os outros caminhos", async (t) => {
    const historico = montarHistorico(t, [
      { arquivos: { [`${CPF_A}.csv`]: comPessoas(1), [`${CPF_B}.csv`]: comPessoas(2) } },
      { arquivos: { [`${CPF_A}.csv`]: comPessoas(3) } },
      { arquivos: { [`${CPF_B}.csv`]: null, "b.csv": comPessoas(2) } },
    ]);

    const { saida } = await analisar(historico);

    assert.ok(!CPFS.some((cpf) => saida.includes(cpf)), "um dado do caminho saiu");
    assert.deepEqual(listarVersoes(saida), [
      esperar(historico, "[nome omitido]", 1, ATUAL, 3),
      esperar(historico, "[nome omitido]", 0, ANTIGA, 1),
      esperar(historico, "b.csv", 0, `${ATUAL} Também esteve em [nome omitido].`, 2),
    ]);
    assert.ok(!saida.includes("(arquivo "));
  });
});

describe("--historico: o fim do resultado", () => {
  /**
   * Separa da saída a conta do histórico inteiro.
   *
   * @param {string} saida A saída padrão.
   * @returns {string[]} As linhas dela; vazia se ela não aparece.
   */
  const separarTotal = (saida) => {
    const linhas = saida.split("\n\n").at(-2)?.split("\n") ?? [];
    return /^(Pelo menos )?\d+ pessoas?,|^Não há como contar/.test(linhas[0] ?? "") ? linhas : [];
  };
  const REPETIDOS = "Quem aparece em mais de uma versão conta uma vez.";

  it("quem está em três versões e em dois caminhos conta uma vez", async (t) => {
    const historico = montarHistorico(t, [
      { arquivos: { "a.csv": comPessoas(1), "b.csv": comPessoas(4) } },
      { arquivos: { "a.csv": comPessoas(2) } },
      { arquivos: { "a.csv": comPessoas(3) } },
    ]);
    const { codigo, saida } = await analisar(historico);
    assert.equal(codigo, 1);
    assert.deepEqual(separarTotal(saida), [
      "4 pessoas, contadas pelos CPFs diferentes.",
      REPETIDOS,
    ]);
  });

  it("com uma versão só, a conta dela basta, menos num histórico incompleto", async (t) => {
    const historico = montarHistorico(t, [
      { arquivos: { "leia.md": "x" } },
      { arquivos: { "a.csv": comPessoas(1) } },
    ]);
    assert.deepEqual(separarTotal((await analisar(historico)).saida), []);

    const pasta = join(dirname(historico.pasta), "raso");
    const origem = pathToFileURL(historico.pasta).href;
    historico.git("clone", "--quiet", "--no-checkout", "--depth=1", origem, pasta);
    const { codigo, saida } = await analisar({ ...historico, pasta });

    assert.equal(codigo, 2);
    assert.deepEqual(separarTotal(saida), ["Pelo menos 1 pessoa, contada pelos CPFs diferentes."]);
  });

  it("sem como contar as pessoas, diz por quê, e não o que ficou fora do total", async (t) => {
    const historico = montarHistorico(t, [
      { arquivos: { "a.csv": "CNPJ\n11.222.333/0001-81\n", "b.csv": "" } },
    ]);
    const { saida } = await analisar(historico);
    assert.deepEqual(separarTotal(saida), [
      "Não há como contar as pessoas. Só foram encontrados CNPJs, que identificam empresas.",
    ]);
  });

  for (const { tipos, codigo, frase } of [
    {
      tipos: "cnpj",
      codigo: 0,
      frase: "CPF foi encontrado, mas não muda o código de saída, por causa de --tipos.",
    },
    { tipos: "cpf,cnpj", codigo: 1, frase: null },
  ]) {
    it(`com --tipos ${tipos}: ${codigo}, como numa pasta`, async (t) => {
      const opcoes = ["--tipos", tipos];
      const historico = montarHistorico(t, COM_UMA_APAGADA);
      const numaPasta = await rodarComando(gravarArquivos(t, { "a.csv": comPessoas(1) }), [
        ".",
        ...opcoes,
      ]);
      for (const resultado of [await analisar(historico, opcoes), numaPasta]) {
        assert.equal(resultado.codigo, codigo);
        assert.equal(resultado.saida.includes("por causa de --tipos."), frase !== null);
        if (frase !== null) assert.ok(resultado.saida.includes(`\n${frase}\n`));
      }
    });
  }

  for (const { caso, commits, aparece } of [
    { caso: "um achado que está só no histórico", commits: COM_UMA_APAGADA, aparece: true },
    {
      caso: "o achado ainda no commit atual, e só uma limpa no histórico",
      commits: [
        { arquivos: { "a.csv": comPessoas(1), "b.csv": LIMPO } },
        { arquivos: { "b.csv": null } },
      ],
      aparece: false,
    },
    {
      caso: "uma versão antiga com achado, e a atual limpa",
      commits: [{ arquivos: { "a.csv": comPessoas(1) } }, { arquivos: { "a.csv": LIMPO } }],
      aparece: true,
    },
  ]) {
    it(`${aparece ? "diz" : "não diz"} que apagar não basta com ${caso}`, async (t) => {
      const { codigo, saida } = await analisar(montarHistorico(t, commits));
      assert.equal(codigo, 1);
      assert.equal(saida.endsWith(`\n${APAGAR}\n`), aparece);
      assert.equal(saida.includes("Apagar um arquivo"), aparece);
    });
  }
});

// ---------------------------------------------------------------------------
// O ANDAMENTO E A PARADA (RF-10)
// ---------------------------------------------------------------------------

describe("--historico: o andamento", () => {
  /**
   * Monta a sequência que apaga uma linha do terminal.
   *
   * @param {string} linha A linha.
   * @returns {string} Os espaços por cima dela.
   */
  const apagar = (linha) => `\r${" ".repeat(linha.length)}\r`;

  const PROCURANDO = "Procurando as planilhas no histórico…";

  it("num terminal, diz que procura e, depois, a versão da vez e de quantas", async (t) => {
    const historico = montarHistorico(t, [
      { arquivos: { "a.csv": comPessoas(1) } },
      { arquivos: { "a.csv": LIMPO } },
    ]);
    /** @type {string[]} */
    const escritos = [];

    const { codigo } = await analisar(historico, ["--ignorar", "nada"], {
      terminal: true,
      saida: (texto) => void escritos.push(`saída: ${texto.split("\n")[0]}`),
      erro: (texto) => void escritos.push(texto),
    });

    assert.equal(codigo, 1);
    assert.deepEqual(escritos, [
      `\r${PROCURANDO}`,
      apagar(PROCURANDO),
      "Nenhum arquivo casou com --ignorar nada. Confira se ele está escrito certo.\n",
      "\rAnalisando a versão 1 de 2…",
      "\rAnalisando a versão 2 de 2…",
      apagar("Analisando a versão 2 de 2…"),
      "saída: a.csv",
      "saída: 1 pessoa, contada pelos CPFs diferentes.",
    ]);
  });

  it("some antes da frase de um erro inesperado", async (t) => {
    const parada = new AbortController();
    let escrito = "";
    const { codigo } = await analisar(montarHistorico(t, COM_UMA_APAGADA), [], {
      terminal: true,
      sinal: parada.signal,
      erro: (texto) => {
        escrito += texto;
        // A procura não tem como seguir, e a falha não é uma do Git.
        if (texto.includes(PROCURANDO)) parada.abort();
      },
    });
    assert.equal(codigo, 2);
    assert.equal(
      escrito,
      `\r${PROCURANDO}${apagar(PROCURANDO)}O comando teve um erro e parou. O resultado está incompleto.\n`,
    );
  });

  it("some também quando não há nada para analisar", async (t) => {
    const { erro } = await analisar(montarHistorico(t), [], { terminal: true });
    assert.equal(erro, `\r${PROCURANDO}${apagar(PROCURANDO)}`);
  });
});
