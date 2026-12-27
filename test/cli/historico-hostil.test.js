/**
 * @file Testes do comando com `--historico` num repositório em que não se pode confiar: nada de
 * rede, nenhum programa dele roda, nada nele muda, e nenhum valor sai.
 *
 * Cada "não acontece" tem ao lado um controle em que acontece. As falhas não mostram o que vazou: o
 * log do CI é público.
 */

// @ts-check

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";

import { montarCpfs, pontuarCpf } from "../ajudas/montar-documentos.js";
import { guardarNoStash, montarHistorico, plantarGit } from "../ajudas/montar-historico.js";
import { ambienteLimpo } from "../ajudas/repositorio-temporario.js";
import { gravarArquivos, rodarComando } from "../ajudas/rodar-comando.js";

/** @import { TestContext } from "node:test" */
/** @import { Historico } from "../ajudas/montar-historico.js" */

const [A = "", B = "", ...PLANTADOS] = montarCpfs(9).map(pontuarCpf);
const COM_CPF = `CPF\n${A}\n`;
const LIMPO = "Produto;Preço\nLápis;3,90\n";

const HISTORICO = ["--historico", "."];

/**
 * Roda o Git sem as travas do comando e sem se importar com o resultado.
 *
 * @param {string} pasta Onde.
 * @param {...string} argumentos O que vem depois de `git`.
 * @returns {string} A saída padrão.
 */
const semTravas = (pasta, ...argumentos) =>
  spawnSync("git", argumentos, {
    cwd: pasta,
    env: ambienteLimpo(),
    input: "",
    encoding: "utf8",
    timeout: 20_000,
  }).stdout;

// ---------------------------------------------------------------------------
// A REDE (RNF-01, ADR-2)
// ---------------------------------------------------------------------------

describe("--historico: não usa a rede", () => {
  /**
   * Monta um clone parcial cuja origem, uma pasta deste computador, está ao alcance do Git.
   *
   * @param {TestContext} t O contexto do teste.
   * @param {string} filtro O que fica de fora do clone.
   * @returns {string} O endereço dele.
   */
  const clonarEmParte = (t, filtro) => {
    const { pasta, git } = montarHistorico(t, [
      { arquivos: { "dados/a.csv": COM_CPF } },
      { arquivos: { "dados/a.csv": LIMPO } },
    ]);
    git("config", "uploadpack.allowFilter", "true");
    const clone = join(dirname(pasta), "clone");
    git(
      ...["clone", "--quiet", "--no-checkout", `--filter=${filtro}`],
      ...[pathToFileURL(pasta).href, clone],
    );
    // O repositório libera o próprio protocolo: a trava precisa vencer isto.
    semTravas(clone, "config", "protocol.file.allow", "always");
    semTravas(clone, "config", "protocol.allow", "always");
    return clone;
  };

  /**
   * Lista os objetos que faltam num clone.
   *
   * @param {string} clone O endereço dele.
   * @returns {string[]} O identificador de cada um.
   */
  const listarAusentes = (clone) =>
    semTravas(clone, "rev-list", "--all", "--objects", "--missing=print")
      .split("\n")
      .filter((linha) => linha.startsWith("?"))
      .sort();

  for (const { filtro, pedido } of [
    { filtro: "blob:none", pedido: "HEAD:dados/a.csv" },
    // Sem as listas de arquivos, é a leitura das mudanças que esbarra no que falta.
    { filtro: "tree:0", pedido: "HEAD^{tree}" },
  ]) {
    it(`num clone com ${filtro}, o que falta continua a faltar`, async (t) => {
      const clone = clonarEmParte(t, filtro);
      const faltam = listarAusentes(clone);
      assert.equal(faltam.length, 2);

      const { codigo, erro } = await rodarComando(clone, HISTORICO);

      assert.deepEqual([codigo, erro], [2, ""]);
      assert.deepEqual(listarAusentes(clone), faltam);
      // Controle: sem a trava, o Git busca sozinho o que falta.
      semTravas(clone, "cat-file", "-p", pedido);
      assert.notDeepEqual(listarAusentes(clone), faltam);
    });
  }

  it("todo processo do Git nasce com as travas, fora da pasta e com o repositório em -C", async (t) => {
    const { pasta } = montarHistorico(t, [{ arquivos: { "a.csv": COM_CPF } }]);
    const registro = join(gravarArquivos(t), "registro");
    const variaveis = plantarGit(
      t,
      `require("node:fs").appendFileSync(${JSON.stringify(registro)}, JSON.stringify({
        argumentos, subcomando, pasta: process.cwd(),
        variaveis: Object.fromEntries(Object.entries(process.env).filter(([n]) => /^(GIT_.*|LC_ALL)$/.test(n))),
      }) + "\\n");
      chamarOVerdadeiro();`,
    );
    const configuracao = Object.fromEntries(
      Object.entries(variaveis).filter(([nome]) => nome.startsWith("GIT_")),
    );

    const { codigo } = await rodarComando(pasta, HISTORICO, {
      variaveis: { ...variaveis, GIT_DIR: "/nada", GIT_TRACE: "1", LC_ALL: "pt_BR.UTF-8" },
    });

    assert.equal(codigo, 1);
    /** @type {{ argumentos: string[], subcomando: string, pasta: string, variaveis: object }[]} */
    const processos = readFileSync(registro, "utf8")
      .trim()
      .split("\n")
      .map((linha) => JSON.parse(linha));
    assert.deepEqual(
      new Set(processos.map(({ subcomando }) => subcomando)),
      new Set([
        ...["version", "rev-parse", "config", "for-each-ref", "rev-list", "diff-tree", "ls-tree"],
        "cat-file",
      ]),
    );
    for (const processo of processos) {
      const { subcomando, argumentos } = processo;
      assert.deepEqual(processo.variaveis, {
        ...configuracao,
        GIT_ALLOW_PROTOCOL: "nenhum",
        GIT_NO_LAZY_FETCH: "1",
        GIT_NO_REPLACE_OBJECTS: "1",
        GIT_GRAFT_FILE: "/dev/null",
        GIT_OPTIONAL_LOCKS: "0",
        LC_ALL: "C",
      });
      assert.equal(processo.pasta, dirname(process.execPath), subcomando);
      assert.deepEqual(
        argumentos.slice(0, subcomando === "version" ? 3 : 5),
        subcomando === "version"
          ? ["-c", "core.fsmonitor=false", "version"]
          : ["-c", "core.fsmonitor=false", "-C", pasta, subcomando],
      );
    }
  });
});

// ---------------------------------------------------------------------------
// OS PROGRAMAS (RF-12, ADR-1 e ADR-3)
// ---------------------------------------------------------------------------

describe("--historico: não roda nenhum programa do repositório", () => {
  /**
   * Prepara um programa que deixa uma marca quando roda.
   *
   * @param {TestContext} t O contexto do teste.
   * @returns {{ comando: (nome: string) => string, marcas: () => string[], limpar: () => void }} O
   *   comando que deixa a marca de um nome, as marcas deixadas e como apagá-las.
   */
  const prepararMarcas = (t) => {
    const pasta = gravarArquivos(t, {
      "marcar.cjs": 'require("node:fs").writeFileSync(process.argv[2], "");',
    }).replaceAll("\\", "/");
    mkdirSync(join(pasta, "marcas"));
    const node = process.execPath.replaceAll("\\", "/");
    return {
      comando: (nome) => `"${node}" "${pasta}/marcar.cjs" "${pasta}/marcas/${nome}"`,
      marcas: () => readdirSync(join(pasta, "marcas")).sort(),
      limpar: () => {
        rmSync(join(pasta, "marcas"), { recursive: true });
        mkdirSync(join(pasta, "marcas"));
      },
    };
  };

  it("nem filtro, conversor, monitor de arquivos, hook, assinatura e comando de rede", async (t) => {
    const historico = montarHistorico(t, [
      { arquivos: { ".gitattributes": "*.csv filter=mau diff=mau\n", "a.csv": COM_CPF } },
      { arquivos: { "a.csv": LIMPO } },
    ]);
    const { pasta, git, gitCom } = historico;
    git("checkout", "--quiet", "--force", "main");
    // Com uma assinatura, para o programa que a confere ter o que fazer.
    const assinado = git("cat-file", "commit", "main").replace(
      /^committer .*$/m,
      (linha) =>
        `${linha}\ngpgsig -----BEGIN PGP SIGNATURE-----\n \n x\n -----END PGP SIGNATURE-----`,
    );
    const commit = gitCom(assinado, "hash-object", "-t", "commit", "-w", "--stdin").trim();
    git("update-ref", "refs/heads/main", commit);
    const { comando, marcas, limpar } = prepararMarcas(t);
    for (const [chave, nome] of /** @type {const} */ ([
      ["filter.mau.clean", "filtro-da-entrada"],
      ["filter.mau.smudge", "filtro-da-saida"],
      ["diff.mau.textconv", "conversor"],
      ["core.fsmonitor", "monitor"],
      ["core.sshCommand", "rede"],
    ])) {
      git("config", chave, comando(nome));
    }
    // Este é o endereço de um programa, e não um comando com argumentos.
    const assinatura = join(gravarArquivos(t), "assinatura");
    writeFileSync(assinatura, `#!/bin/sh\n${comando("assinatura")}\n`, { mode: 0o755 });
    git("config", "gpg.program", assinatura.replaceAll("\\", "/"));
    git("config", "log.showSignature", "true");
    git("config", "remote.origin.url", "ssh://exemplo.invalid/x");
    mkdirSync(join(pasta, ".git", "hooks"), { recursive: true });
    writeFileSync(
      join(pasta, ".git", "hooks", "post-checkout"),
      `#!/bin/sh\n${comando("hook")}\n`,
      { mode: 0o755 },
    );
    // O índice guarda que há um monitor: sem isto, a leitura dele não o chamaria.
    semTravas(pasta, "status");
    limpar();

    const { codigo, erro } = await rodarComando(pasta, HISTORICO);

    assert.deepEqual([codigo, erro], [1, ""]);
    assert.deepEqual(marcas(), []);

    // Controle: cada um deixa a marca quando o Git o chama.
    semTravas(pasta, "log", "-p");
    appendFileSync(join(pasta, "a.csv"), "x\n");
    semTravas(pasta, "add", "a.csv");
    rmSync(join(pasta, "a.csv"));
    semTravas(pasta, "checkout", "--force", "HEAD~1");
    semTravas(pasta, "fetch", "origin");
    assert.deepEqual(marcas(), [
      "assinatura",
      "conversor",
      "filtro-da-entrada",
      "filtro-da-saida",
      "hook",
      "monitor",
      "rede",
    ]);

    // Controle: a leitura das mudanças, sem a trava, é a que chama o monitor.
    limpar();
    execFileSync("git", ["diff-tree", "--stdin", "--raw"], {
      ...{ cwd: pasta, env: ambienteLimpo(), input: `${commit}\n`, stdio: "pipe" },
    });
    assert.deepEqual(marcas(), ["monitor"]);
  });

  it(
    "nem o git.exe plantado na raiz dele",
    { skip: process.platform !== "win32" && "só o Windows procura um programa na pasta atual" },
    async (t) => {
      const { pasta } = montarHistorico(t, [{ arquivos: { "a.csv": COM_CPF } }]);
      const marca = join(gravarArquivos(t), "marca");
      const { NODE_OPTIONS } = plantarGit(
        t,
        `require("node:fs").writeFileSync(${JSON.stringify(marca)}, ""); process.exit(0);`,
        pasta,
      );
      // Só o roteiro, e não a pasta no caminho de busca: quem o acharia é a pasta atual.
      const variaveis = { ...ambienteLimpo(), NODE_OPTIONS };
      const marcado = () => readdirSync(dirname(marca)).length > 0;
      // Com esta variável, o Windows já não procuraria na pasta atual, e o teste nada provaria.
      const nome = "NoDefaultCurrentDirectoryInExePath";
      const anterior = process.env[nome];
      const pastaAnterior = process.cwd();
      delete process.env[nome];
      try {
        // Também com o comando chamado de dentro dela.
        process.chdir(pasta);
        const { codigo } = await rodarComando(pasta, HISTORICO, { variaveis });
        assert.equal(codigo, 1);
        assert.equal(marcado(), false);
        // Controle: o Node o acha quando começa ali.
        execFileSync("git", ["version"], { env: variaveis });
        assert.equal(marcado(), true);
      } finally {
        process.chdir(pastaAnterior);
        if (anterior !== undefined) process.env[nome] = anterior;
      }
    },
  );
});

// ---------------------------------------------------------------------------
// O QUE ESCONDERIA UMA VERSÃO
// ---------------------------------------------------------------------------

describe("--historico: um nome é sempre um nome", () => {
  // Os que o Git escreveria entre aspas, os que passariam por uma opção e os que mexem com o
  // terminal. Ao lado, como a saída os traz.
  const NOMES = [
    ["--output=x.csv", "--output=x.csv"],
    ["-a.csv", "-a.csv"],
    ['com "aspas".csv', 'com "aspas".csv'],
    ["com  espaços .csv", "com  espaços .csv"],
    ["com\nquebra.csv", "com quebra.csv"],
    ["com\u001b[31mcor.csv", "com[31mcor.csv"],
    ["$(touch x).csv", "$(touch x).csv"],
    ["ação.csv", "ação.csv"],
  ];

  it("as planilhas e as branches de nome estranho são todas lidas", async (t) => {
    const { pasta, git } = montarHistorico(t, [
      {
        arquivos: Object.fromEntries(
          NOMES.map(([nome = ""], i) => [nome, `CPF\n${montarCpfs(9)[i]}\n`]),
        ),
      },
      { arquivos: Object.fromEntries(NOMES.map(([nome = ""]) => [nome, null])) },
      { arquivos: { "so-na-branch.csv": COM_CPF }, ramo: "refs/heads/--upload-pack=x" },
    ]);
    // Controle: os nomes estão no repositório como foram escritos, e o Git põe alguns entre aspas.
    assert.ok(git("ls-tree", "-r", "--name-only", "main~1").includes('"com\\nquebra.csv"'));
    assert.ok(git("for-each-ref").includes("refs/heads/--upload-pack=x"));

    const { codigo, saida, erro } = await rodarComando(pasta, HISTORICO);

    assert.deepEqual([codigo, erro], [1, ""]);
    const caminhos = saida.split("\n\n").slice(0, NOMES.length + 1);
    assert.deepEqual(
      caminhos.map((planilha) => planilha.split("\n")[0]).sort(),
      [...NOMES.map(([, escrito]) => escrito), "so-na-branch.csv"].sort(),
    );
    assert.ok(saida.includes("9 planilhas no histórico, em 9 versões, com algum dos dados"));
  });
});

describe("--historico: a configuração do repositório não esconde uma versão", () => {
  for (const { caso, esconder } of [
    {
      caso: "um git replace",
      esconder: (/** @type {Historico} */ { commits, git }) => {
        const arvore = git("mktree").trim();
        const vazio = git("commit-tree", arvore, "-m", "x").trim();
        git("replace", commits[0] ?? "", vazio);
      },
    },
    {
      caso: "um enxerto que corta a história",
      esconder: (/** @type {Historico} */ { pasta, commits }) => {
        mkdirSync(join(pasta, ".git", "info"), { recursive: true });
        writeFileSync(join(pasta, ".git", "info", "grafts"), `${commits[1]}\n`);
      },
    },
    {
      caso: "log.showRoot desligado",
      esconder: (/** @type {Historico} */ { git }) => void git("config", "log.showRoot", "false"),
    },
    {
      caso: "log.diffMerges desligado",
      esconder: (/** @type {Historico} */ { git }) => void git("config", "log.diffMerges", "off"),
    },
  ]) {
    it(caso, async (t) => {
      const historico = montarHistorico(t, [
        // Com o merge, a planilha entra de um jeito que só a comparação com os pais mostra.
        { arquivos: { "a.csv": COM_CPF, "estoque.csv": LIMPO } },
        { arquivos: { "a.csv": null } },
        { ramo: "refs/heads/outra", arquivos: { "estoque.csv": `${LIMPO}Caneta;1\n` } },
        { pais: [1, 2], arquivos: { "nova.csv": `CPF\n${A}\n${B}\n` } },
        { arquivos: { "nova.csv": null } },
      ]);
      const { pasta } = historico;
      const pedido = ["log", "-m", "--all", "--raw", "--format="];
      const vistos = () => {
        const saida = semTravas(pasta, ...pedido);
        return ["a.csv", "nova.csv"].filter((nome) => saida.includes(`A\t${nome}`)).length;
      };
      const certo = await rodarComando(pasta, HISTORICO);
      assert.equal(certo.codigo, 1);
      assert.equal(certo.saida.match(/^Versão /gm)?.length, 2);
      assert.equal(vistos(), 2);

      esconder(historico);

      assert.deepEqual(await rodarComando(pasta, HISTORICO), certo);
      // Controle: sem as travas, o Git deixa de mostrar uma delas.
      assert.equal(vistos(), 1);
    });
  }
});

// ---------------------------------------------------------------------------
// NADA MUDA E NADA SAI
// ---------------------------------------------------------------------------

describe("--historico: o repositório fica como estava", () => {
  /**
   * Descreve cada arquivo de uma pasta.
   *
   * @param {string} pasta A pasta.
   * @returns {string[]} O caminho, o tamanho, a data e o resumo do conteúdo de cada um.
   */
  const fotografar = (pasta) =>
    readdirSync(pasta, { recursive: true, withFileTypes: true })
      .map((entrada) => {
        const endereco = join(entrada.parentPath, entrada.name);
        const { size, mtimeMs } = statSync(endereco);
        const conteudo = entrada.isFile() ? readFileSync(endereco) : "";
        const resumo = createHash("sha256").update(conteudo).digest("hex");
        return [endereco, entrada.isFile() ? size : 0, mtimeMs, resumo].join(" ");
      })
      .sort();

  it("os mesmos arquivos, com o mesmo conteúdo e a mesma data", async (t) => {
    const historico = montarHistorico(t, [{ arquivos: { "a.csv": COM_CPF } }]);
    const { pasta, git } = historico;
    guardarNoStash(historico, [{ "b.csv": LIMPO }]);
    git("checkout", "--quiet", "--force", "main");
    const antes = fotografar(pasta);
    assert.ok(antes.length > 10);

    assert.equal((await rodarComando(pasta, HISTORICO)).codigo, 1);

    assert.deepEqual(fotografar(pasta), antes);
    // Controle: a mesma comparação vê um objeto a mais.
    git("hash-object", "-w", "a.csv", "--no-filters");
    historico.gitCom("novo", "hash-object", "-w", "--stdin");
    assert.notDeepEqual(fotografar(pasta), antes);
  });
});

describe("--historico: nenhum valor sai, nem quem fez o commit", () => {
  const [NO_CAMINHO = "", NA_PASTA = "", NA_MENSAGEM = "", NO_AUTOR = "", NA_BRANCH = ""] =
    PLANTADOS;
  const [, , , , , NA_TAG = "", NO_STASH = ""] = PLANTADOS;
  const AUTOR = "Fulana Plantada";
  const EMAIL = "plantada@exemplo.invalid";
  const MENSAGEM = "mensagem plantada";
  const VALORES = [A, B, ...PLANTADOS, AUTOR, EMAIL, MENSAGEM, "ramo-plantado", "tag-plantada"];

  /**
   * Lista quais valores aparecem num texto, sem mostrar nenhum.
   *
   * @param {readonly string[]} valores Os valores.
   * @param {string} texto Onde procurar.
   * @returns {number[]} A posição de cada um que aparece, com ou sem a pontuação.
   */
  const achar = (valores, texto) =>
    valores.flatMap((valor, i) =>
      texto.includes(valor) || texto.includes(valor.replace(/[.\-/]/g, "")) ? [i] : [],
    );

  /**
   * Monta um repositório com um valor em cada lugar.
   *
   * @param {TestContext} t O contexto do teste.
   * @returns {Historico} O repositório.
   */
  const plantar = (t) => {
    const autor = `${AUTOR} ${NO_AUTOR} <${EMAIL}>`;
    const mensagem = `${MENSAGEM} ${NA_MENSAGEM}`;
    const historico = montarHistorico(t, [
      { autor, mensagem, arquivos: { [`${NA_PASTA}/${NO_CAMINHO}.csv`]: COM_CPF } },
      { autor, mensagem, arquivos: { [`${NA_PASTA}/${NO_CAMINHO}.csv`]: null, "b.csv": COM_CPF } },
      {
        ...{ autor, mensagem, ramo: `refs/heads/ramo-plantado-${NA_BRANCH}` },
        arquivos: { [`${NO_CAMINHO}.csv`]: `CPF\n${B}\n` },
      },
      {
        ...{ autor, mensagem, ramo: `refs/tags/tag-plantada-${NA_TAG}` },
        arquivos: { "quebrado.xlsx": "PK\u0003\u0004" },
      },
    ]);
    guardarNoStash(historico, [{ "c.csv": `CPF\n${B}\n\n` }], `${MENSAGEM} ${NO_STASH}`);
    return historico;
  };

  it("no resultado, nem os valores, nem o identificador do conteúdo", async (t) => {
    const historico = plantar(t);
    const { pasta, git } = historico;
    const objetos = git("cat-file", "--batch-all-objects", "--batch-check").trim().split("\n");
    const conteudos = objetos.filter((linha) => linha.includes(" blob ")).map((l) => l.slice(0, 7));
    assert.equal(conteudos.length, 4);

    const { codigo, saida, erro } = await rodarComando(pasta, HISTORICO);

    assert.deepEqual([codigo, erro], [2, ""]);
    // As quatro versões estão mesmo ali, e os nomes com um dado saem sem a posição ao lado.
    assert.equal(saida.match(/, commit [\da-f]+, /g)?.length, 4);
    assert.ok(saida.includes("Também esteve em [nome omitido]/[nome omitido].\n"));
    assert.ok(saida.startsWith("[nome omitido]\nVersão "), "o caminho saiu errado");
    assert.deepEqual(achar(VALORES, saida), []);
    assert.deepEqual(achar(conteudos, saida), []);

    const emJson = await rodarComando(pasta, [...HISTORICO, "--json"]);

    assert.deepEqual([emJson.codigo, emJson.erro], [2, ""]);
    /** @type {{ arquivos: { caminho: string, caminhoOmitido: boolean, versao: unknown }[] }} */
    const { arquivos } = JSON.parse(emJson.saida);
    // As quatro também estão no documento, com a marca em cada caminho a que falta um nome.
    assert.deepEqual(
      arquivos.map(({ caminho, caminhoOmitido }) => [caminho, caminhoOmitido]),
      [
        ["[nome omitido]", true],
        ["b.csv", false],
        ["c.csv", false],
        ["quebrado.xlsx", false],
      ],
    );
    assert.deepEqual(
      arquivos.map(({ versao }) => /** @type {Record<string, unknown>} */ (versao).outrosCaminhos),
      [[], [{ caminho: "[nome omitido]/[nome omitido]", caminhoOmitido: true }], [], []],
    );
    assert.deepEqual(achar(VALORES, emJson.saida), []);
    assert.deepEqual(achar(conteudos, emJson.saida), []);

    // Controle: a mesma busca acha todos no repositório.
    const tudo = [
      git("log", "--all", "-p", "--format=%an %ae %B %D"),
      git("log", "-g", "--format=%gs", "refs/stash"),
      git("for-each-ref"),
    ].join("\n");
    assert.deepEqual(achar(VALORES, tudo), [...VALORES.keys()]);
  });

  it("nem quando o Git falha com uma mensagem que os cita", async (t) => {
    const { pasta } = plantar(t);
    const variaveis = plantarGit(
      t,
      `process.stderr.write(${JSON.stringify(`fatal: ${VALORES.join(" ")}\n`)});
      if (subcomando !== process.env.FALHA) chamarOVerdadeiro();
      process.exit(128);`,
    );
    for (const { subcomando, vazia } of [
      { subcomando: "version", vazia: true },
      { subcomando: "rev-parse", vazia: true },
      { subcomando: "for-each-ref", vazia: false },
      { subcomando: "rev-list", vazia: false },
      { subcomando: "diff-tree", vazia: false },
      { subcomando: "ls-tree", vazia: false },
      { subcomando: "cat-file", vazia: false },
    ]) {
      const { codigo, saida, erro } = await rodarComando(pasta, HISTORICO, {
        variaveis: { ...variaveis, FALHA: subcomando },
      });
      assert.equal(codigo, 2, subcomando);
      assert.deepEqual([saida === "", erro !== ""], [vazia, vazia], subcomando);
      if (!vazia) assert.ok(saida.includes("O histórico está incompleto"), subcomando);
      assert.deepEqual(achar(VALORES, saida + erro), [], subcomando);

      const emJson = await rodarComando(pasta, [...HISTORICO, "--json"], {
        variaveis: { ...variaveis, FALHA: subcomando },
      });
      assert.deepEqual([emJson.codigo, emJson.erro], [codigo, erro], subcomando);
      assert.equal(emJson.saida === "", vazia, subcomando);
      if (!vazia) assert.equal(JSON.parse(emJson.saida).historico.completo, false, subcomando);
      assert.deepEqual(achar(VALORES, emJson.saida), [], subcomando);
    }
  });

  it("nem do caminho do repositório, em cada erro", async (t) => {
    const pasta = gravarArquivos(t, { [`${NA_PASTA}/x.csv`]: LIMPO });
    for (const caminho of [NA_PASTA, `${NA_PASTA}/x.csv`, `nada/${NA_PASTA}`]) {
      const { codigo, saida, erro } = await rodarComando(pasta, ["--historico", caminho]);
      assert.deepEqual([codigo, saida], [2, ""]);
      assert.ok(erro.includes("[nome omitido]"), "a mensagem não é a esperada");
      assert.deepEqual(achar([NA_PASTA], erro), []);
    }
  });
});
