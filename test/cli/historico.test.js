/**
 * @file Testes do comando com `--historico`: o que ele alcança, como é usado e o que escolhe.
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
import { guardarNoStash, montarHistorico, plantarGit } from "../ajudas/montar-historico.js";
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
  "Procurados: CPF, CNPJ, e-mail e telefone.",
  "Nomes, endereços, datas de nascimento e outros dados não são procurados.",
];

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

/**
 * Resume as versões com achado.
 *
 * @param {string} saida A saída padrão.
 * @returns {string[]} O caminho, de onde a versão veio e a conta dela, na ordem da saída.
 */
const listarVersoes = (saida) => {
  const linhas = saida.split("\n");
  return linhas.flatMap((linha, i) =>
    linha.startsWith("Versão ")
      ? [`${linhas[i - 1]} | ${linha} | ${/^- \d+ pessoas?/.exec(linhas[i + 1] ?? "")?.[0]}`]
      : [],
  );
};

/**
 * Escreve o resumo esperado de uma versão.
 *
 * @param {Historico} historico O repositório.
 * @param {string} caminho O caminho dela.
 * @param {number} commit A posição do commit na lista do teste.
 * @param {string} onde O que vem depois do commit.
 * @param {number} pessoas Quantas há nela.
 * @returns {string} O mesmo que o `listarVersoes` devolve.
 */
const esperar = ({ commits }, caminho, commit, onde, pessoas) => {
  const dia = String(5 + commit).padStart(2, "0");
  const curto = commits[commit]?.slice(0, 7);
  const conta = `- ${pessoas} ${pessoas === 1 ? "pessoa" : "pessoas"}`;
  return `${caminho} | Versão de ${dia}/01/2026, commit ${curto}, ${onde} | ${conta}`;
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
        "Quem aparece em mais de um arquivo conta uma vez.",
        "",
        "2 planilhas: 1 com algum dos dados procurados, 1 sem nenhum deles.",
        ...PROCURADO,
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
      ["a.csv: - 1 pessoa", "b.csv: - 2 pessoas", "c.csv: - 3 pessoas"],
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
      ["1 planilha, sem nenhum dos dados procurados.", ...PROCURADO, ""].join("\n"),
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
      const arvore = historico.git("rev-parse", "main^{tree}").trim();
      const commit = historico
        .gitCom(
          `tree ${arvore}\nauthor X <x@exemplo.invalid> 1 +0000\ncommitter X <x@exemplo.invalid> ${data}\n\nm\n`,
          ...["hash-object", "-t", "commit", "-w", "--literally", "--stdin"],
        )
        .trim();
      historico.git("update-ref", "refs/heads/main", commit);

      const { codigo, saida } = await analisar(historico);

      assert.equal(codigo, 1);
      assert.deepEqual(listarVersoes(saida), [
        `a.csv | Versão sem data, commit ${commit.slice(0, 7)}, ainda no commit atual. | - 1 pessoa`,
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
      caso: "com --json",
      argumentos: ["--historico", "repositorio", "--json"],
      esperado: "As opções --historico e --json não podem ser usadas juntas.",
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
      `antiga.xls | Versão de 05/01/2026, commit ${historico.commits[0]?.slice(0, 7)}, ${ATUAL} | undefined`,
      esperar(historico, "b.TSV", 0, ATUAL, 2),
    ]);
    assert.ok(
      saida.includes(
        "\nFora da análise: 2 arquivos TXT (indique cada um pelo nome para lê-lo), 1 arquivo temporário do Excel (criado com a planilha aberta), 1 link simbólico (o comando não o segue).\n",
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
    assert.deepEqual(listarVersoes(saida), [esperar(historico, "a.csv", 0, ANTIGA, 1)]);
  });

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

  it("só com planilhas ignoradas, a saída não diz que não há nenhuma", async (t) => {
    const historico = montarHistorico(t, [{ arquivos: { "a.csv": comPessoas(1) } }]);
    assert.deepEqual(await analisar(historico, ["--ignorar", "a.csv"]), {
      codigo: 0,
      saida: "Nada foi analisado.\nFora da análise: 1 arquivo ignorado.\n",
      erro: "",
    });
  });

  for (const { caso, commits, esperado } of [
    {
      caso: "sem nenhum commit",
      commits: [],
      esperado: "O repositório não tem nenhum commit. Nada foi analisado.\n",
    },
    {
      caso: "sem nenhuma planilha",
      commits: [{ arquivos: { "leia.md": "x" } }],
      esperado: "Nenhuma planilha encontrada no histórico. Nada foi analisado.\n",
    },
  ]) {
    it(`um repositório ${caso}: 0, e a saída diz isso`, async (t) => {
      assert.deepEqual(await analisar(montarHistorico(t, commits)), {
        codigo: 0,
        saida: esperado,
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
  "Não foi lida. Ela passa de 256 MB, o limite para uma versão do histórico. Copie-a para um arquivo com git show e analise o arquivo.";

/**
 * Lista as versões não lidas.
 *
 * @param {string} saida A saída padrão.
 * @returns {string[]} O caminho e a frase de cada uma, na ordem da saída.
 */
const listarNaoLidas = (saida) => {
  const linhas = saida.split("\n");
  return linhas.flatMap((linha, i) =>
    linha.startsWith("Não foi lida.") ? [`${linhas[i - 2]} | ${linha}`] : [],
  );
};

describe("--historico: o clone em que falta algo termina em 2", () => {
  /**
   * Monta um repositório e um clone dele.
   *
   * @param {TestContext} t O contexto do teste.
   * @param {readonly string[]} opcoes As do `git clone`.
   * @param {readonly Commit[]} [commits=COM_UMA_APAGADA] Os commits do original.
   * @returns {{ inteiro: Historico, clone: Historico }} Os dois.
   */
  const clonar = (t, opcoes, commits = COM_UMA_APAGADA) => {
    const inteiro = montarHistorico(t, commits);
    inteiro.git("config", "uploadpack.allowFilter", "true");
    const pasta = join(dirname(inteiro.pasta), "clone");
    const origem = pathToFileURL(inteiro.pasta).href;
    inteiro.git("clone", "--quiet", "--no-checkout", ...opcoes, origem, pasta);
    return { inteiro, clone: { ...inteiro, pasta } };
  };

  /**
   * Traz um conteúdo para um clone parcial, pedindo-o ao Git.
   *
   * @param {Historico} clone O clone.
   * @param {string} caminho Onde ele está, com o commit antes, como em "main:a.csv".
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
      [RASO, "", "1 planilha, sem nenhum dos dados procurados.", ...PROCURADO, ""].join("\n"),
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
      saida: `Nada foi analisado.\n${RASO}\n`,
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
        `Versão de 05/01/2026, commit ${curto}, só no histórico.`,
        AUSENTE,
        "",
        "estoque.csv",
        `Versão de 05/01/2026, commit ${curto}, ainda no commit atual.`,
        AUSENTE,
        "",
        "Nada foi analisado.",
        PARCIAL,
        "",
      ].join("\n"),
      erro: "",
    });
  });

  it("o parcial sem as listas de arquivos, em que o Git para: a frase é a do clone", async (t) => {
    assert.deepEqual(await analisar(clonar(t, ["--filter=tree:0"]).clone), {
      codigo: 2,
      saida: `Nada foi analisado.\n${PARCIAL}\n`,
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
      `b.csv | Versão de 05/01/2026, commit ${inteiro.commits[0]?.slice(0, 7)}, ${ATUAL} | undefined`,
      esperar(inteiro, "c.csv", 0, ATUAL, 3),
      `d.csv | Versão de 05/01/2026, commit ${inteiro.commits[0]?.slice(0, 7)}, ${ATUAL} | undefined`,
    ]);
    assert.deepEqual(listarNaoLidas(saida), [`b.csv | ${AUSENTE}`, `d.csv | ${AUSENTE}`]);
    assert.ok(saida.includes(`\n\n${PARCIAL}\n\nPelo menos 3 pessoas,`));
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

  it("o raso e parcial ao mesmo tempo: as duas frases", async (t) => {
    const { clone } = clonar(t, ["--depth=1", "--filter=blob:none"]);
    const { codigo, saida } = await analisar(clone);
    assert.equal(codigo, 2);
    assert.ok(saida.endsWith(`\nNada foi analisado.\n${RASO}\n${PARCIAL}\n`));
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

  it("sem nenhuma que possa ser lida, a saída não diz que não há planilhas", async (t) => {
    const historico = montarHistorico(t, [{ arquivos: { "a.csv": comPessoas(1) } }]);
    rmSync(acharObjeto(historico, "a.csv"), { force: true });
    const { codigo, saida } = await analisar(historico);
    assert.equal(codigo, 2);
    assert.ok(saida.endsWith(`\n${DANIFICADA}\n\nNada foi analisado.\n`));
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
      saida: `Nada foi analisado.\n${PAROU}\n`,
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
