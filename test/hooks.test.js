/**
 * @file Testes dos hooks do assistente de código (`.claude/`).
 *
 * Os scripts rodam de verdade, com o evento pelo stdin, numa cópia dentro de um projeto
 * descartável: eles agem sobre a pasta em que estão, e na cópia nenhum arquivo do repositório
 * muda. O Prettier de lá é o de verdade; o ESLint e o `tsc` são falsos, que anotam como foram
 * chamados e respondem o que o teste mandar.
 */

// @ts-check

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { relativoAoProjeto, rodar } from "../.claude/hooks/ferramentas.mjs";
import { criarPastaTemporaria, criarRepositorio } from "./ajudas/repositorio-temporario.js";

// ---------------------------------------------------------------------------
// APOIO
// ---------------------------------------------------------------------------

// Relativa a este arquivo (e não ao diretório atual), para o teste rodar de qualquer pasta.
const RAIZ = fileURLToPath(new URL("../", import.meta.url));

// O arquivo da cópia em que as ferramentas falsas anotam cada chamada.
const CHAMADAS = "chamadas.txt";

/**
 * @typedef {object} Resposta
 * @property {string} saida O que a ferramenta falsa escreve no stdout.
 * @property {number} codigo O código com que ela sai.
 */

/** @type {Resposta} O que a ferramenta falsa responde se o teste não mandar outra coisa. */
const PASSOU = { saida: "", codigo: 0 };

/**
 * Escreve um arquivo e cria as pastas do caminho.
 *
 * @param {string} caminho O caminho absoluto.
 * @param {string} conteudo O texto do arquivo.
 * @returns {void}
 */
const escrever = (caminho, conteudo) => {
  mkdirSync(dirname(caminho), { recursive: true });
  writeFileSync(caminho, conteudo);
};

/**
 * Monta o código de uma ferramenta falsa.
 *
 * @param {string} nome O nome anotado na chamada.
 * @param {Resposta} resposta O que ela responde.
 * @returns {string} O código, em CommonJS: o binário do `tsc` não tem extensão.
 */
const ferramentaFalsa = (nome, { saida, codigo }) => `
const chamada = { nome: ${JSON.stringify(nome)}, argumentos: process.argv.slice(2), pasta: process.cwd() };
require("node:fs").appendFileSync(${JSON.stringify(CHAMADAS)}, JSON.stringify(chamada) + "\\n");
process.stdout.write(${JSON.stringify(saida)});
process.exitCode = ${codigo};
`;

/**
 * Cria um projeto descartável, já com um commit, com a cópia dos hooks.
 *
 * @param {import("node:test").TestContext} t O contexto do teste, que agenda a limpeza.
 * @param {{ eslint?: Resposta, tsc?: Resposta }} [respostas] O que as ferramentas falsas respondem;
 *   as duas passam, se omitidas.
 * @returns {{
 *   pasta: string,
 *   rodarHook: (nome: string, evento: unknown) => {
 *     codigo: number | null, saida: string, erro: string,
 *   },
 *   chamadas: () => unknown[],
 * }} A pasta, o atalho que roda um hook dela e as chamadas feitas às ferramentas falsas.
 */
const criarProjeto = (t, { eslint = PASSOU, tsc = PASSOU } = {}) => {
  const { pasta: criada, ambiente, git } = criarRepositorio(t);
  // O Node resolve o atalho no caminho do script; no macOS a pasta temporária é um.
  const pasta = realpathSync(criada);

  cpSync(join(RAIZ, ".claude", "hooks"), join(pasta, ".claude", "hooks"), { recursive: true });
  const prettier = join(RAIZ, "node_modules/prettier/bin/prettier.cjs");
  escrever(
    join(pasta, "node_modules/prettier/bin/prettier.cjs"),
    `require(${JSON.stringify(prettier)});\n`,
  );
  escrever(join(pasta, "node_modules/eslint/bin/eslint.js"), ferramentaFalsa("eslint", eslint));
  escrever(join(pasta, "node_modules/typescript/bin/tsc"), ferramentaFalsa("tsc", tsc));
  escrever(join(pasta, ".gitignore"), `node_modules/\n${CHAMADAS}\n`);
  escrever(join(pasta, "README.md"), "# Projeto\n");
  escrever(join(pasta, "a.js"), "export {};\n");
  git("add", ".");
  git("-c", "user.name=teste", "-c", "user.email=teste@example.com", "commit", "-qm", "inicial");

  return {
    pasta,
    rodarHook: (nome, evento) => {
      const { status, stdout, stderr } = spawnSync(
        process.execPath,
        [join(pasta, ".claude", "hooks", nome)],
        {
          // Outra pasta de propósito: o hook tem de achar o projeto pelo lugar em que está.
          cwd: tmpdir(),
          env: ambiente,
          input: typeof evento === "string" ? evento : JSON.stringify(evento),
          encoding: "utf8",
        },
      );
      return { codigo: status, saida: stdout, erro: stderr };
    },
    chamadas: () => {
      const arquivo = join(pasta, CHAMADAS);
      if (!existsSync(arquivo)) return [];
      return readFileSync(arquivo, "utf8")
        .trimEnd()
        .split("\n")
        .map((linha) => JSON.parse(linha));
    },
  };
};

/**
 * Monta o evento de edição de um arquivo.
 *
 * @param {string} caminho O caminho absoluto do arquivo.
 * @returns {object} O evento, com os campos que os hooks leem.
 */
const edicaoDe = (caminho) => ({ tool_name: "Edit", tool_input: { file_path: caminho } });

// O hook que não tem nada a dizer: deixa seguir, sem texto nenhum.
const EM_SILENCIO = { codigo: 0, saida: "", erro: "" };

// ---------------------------------------------------------------------------
// SETTINGS.JSON
// ---------------------------------------------------------------------------

describe("settings.json", () => {
  const { hooks } = JSON.parse(readFileSync(join(RAIZ, ".claude", "settings.json"), "utf8"));

  for (const { evento, matcher, script } of [
    { evento: "PreToolUse", matcher: "Edit|Write", script: "proteger-gerados.mjs" },
    { evento: "PostToolUse", matcher: "Edit|Write", script: "formatar.mjs" },
    { evento: "Stop", matcher: undefined, script: "validar.mjs" },
  ]) {
    it(`no ${evento}, chama o ${script}, que existe, pela pasta do projeto`, () => {
      // Com caminho relativo, o comando só acharia o script com a sessão na raiz; sem achar, ele
      // falha, e a edição que o hook recusaria passa.
      const args = [`\${CLAUDE_PROJECT_DIR}/.claude/hooks/${script}`];
      const grupo = { hooks: [{ type: "command", command: "node", args }] };

      assert.deepEqual(hooks[evento], [matcher === undefined ? grupo : { matcher, ...grupo }]);
      assert.ok(existsSync(join(RAIZ, ".claude", "hooks", script)));
    });
  }
});

// ---------------------------------------------------------------------------
// FERRAMENTAS
// ---------------------------------------------------------------------------

describe("relativoAoProjeto", () => {
  /** @type {Array<[string, string]>} O caminho absoluto e o relativo esperado. */
  const dentro = [
    [join(RAIZ, "README.md"), "README.md"],
    [join(RAIZ, "public", "js", "x.js"), "public/js/x.js"],
    // Começa com dois pontos, mas não é a pasta de cima.
    [join(RAIZ, "..rascunho", "x.js"), "..rascunho/x.js"],
  ];
  for (const [caminho, esperado] of dentro) {
    it(`dá ${esperado} para o arquivo do projeto`, () => {
      assert.equal(relativoAoProjeto(caminho), esperado);
    });
  }

  /** @type {Array<[string, string]>} O rótulo e o caminho. */
  const fora = [
    ["a própria raiz", RAIZ],
    ["o caminho vazio", ""],
    // Existe na raiz, mas um caminho relativo depende de onde o hook foi chamado.
    ["um caminho relativo", "README.md"],
    ["a pasta de cima", join(RAIZ, "..")],
    ["um arquivo da pasta de cima", join(RAIZ, "..", "x.js")],
    // O nome começa igual ao do projeto: comparar só o começo do texto o tomaria por dele.
    ["uma pasta vizinha de nome parecido", join(RAIZ, "..", `${basename(RAIZ)}-copia`, "x.js")],
  ];
  for (const [rotulo, caminho] of fora) {
    it(`dá null para ${rotulo}`, () => {
      assert.equal(relativoAoProjeto(caminho), null);
    });
  }

  it(
    "dá null para outra unidade de disco",
    { skip: process.platform === "win32" ? false : "letra de unidade só existe no Windows" },
    () => {
      const outraUnidade = RAIZ.toUpperCase().startsWith("Z") ? "Y" : "Z";

      assert.equal(relativoAoProjeto(`${outraUnidade}:\\projeto\\x.js`), null);
    },
  );
});

describe("rodar", () => {
  // As ferramentas de verdade: uma versão nova pode mudar o binário de lugar.
  for (const [nome, pacote] of /** @type {const} */ ([
    ["prettier", "prettier"],
    ["eslint", "eslint"],
    ["tsc", "typescript"],
  ])) {
    it(`acha o ${nome} instalado`, () => {
      const { version } = JSON.parse(
        readFileSync(join(RAIZ, "node_modules", pacote, "package.json"), "utf8"),
      );

      const { passou, saida } = rodar(nome, ["--version"]);

      assert.equal(passou, true);
      assert.ok(saida.includes(version), `esperava a versão ${version} em: ${saida}`);
    });
  }
});

// ---------------------------------------------------------------------------
// PROTEGER-GERADOS
// ---------------------------------------------------------------------------

describe("proteger-gerados", () => {
  const RECUSA = {
    codigo: 2,
    saida: "",
    erro: "Edição recusada: o pnpm-lock.yaml é gerado. Para mudá-lo, use `pnpm install`, `pnpm add` ou `pnpm remove`.\n",
  };

  for (const [rotulo, relativo] of /** @type {const} */ ([
    ["o pnpm-lock.yaml", "/pnpm-lock.yaml"],
    // No Windows e no macOS, é o mesmo arquivo.
    ["o PNPM-LOCK.YAML", "/PNPM-LOCK.YAML"],
    ["o pnpm-lock.yaml por um caminho com volta", "/docs/../pnpm-lock.yaml"],
  ])) {
    it(`recusa ${rotulo}`, (t) => {
      const { pasta, rodarHook } = criarProjeto(t);

      assert.deepEqual(rodarHook("proteger-gerados.mjs", edicaoDe(pasta + relativo)), RECUSA);
    });
  }

  it("deixa editar arquivo de nome parecido e o lockfile de outra pasta", (t) => {
    const { pasta, rodarHook } = criarProjeto(t);

    for (const caminho of [
      join(pasta, "package.json"),
      join(pasta, "notas-pnpm-lock.yaml"),
      join(pasta, "pnpm-lock.yaml.bak"),
      join(pasta, "docs", "pnpm-lock.yaml"),
      join(pasta, "..", "pnpm-lock.yaml"),
    ]) {
      assert.deepEqual(rodarHook("proteger-gerados.mjs", edicaoDe(caminho)), EM_SILENCIO, caminho);
    }
  });

  for (const [rotulo, evento] of /** @type {Array<[string, unknown]>} */ ([
    ["sem caminho de arquivo", { tool_name: "Edit" }],
    ["que não é JSON", "isto não é JSON"],
    ["que é JSON, mas é null", "null"],
  ])) {
    it(`deixa passar o evento ${rotulo}`, (t) => {
      const { rodarHook } = criarProjeto(t);

      assert.deepEqual(rodarHook("proteger-gerados.mjs", evento), EM_SILENCIO);
    });
  }
});

// ---------------------------------------------------------------------------
// FORMATAR
// ---------------------------------------------------------------------------

describe("formatar", () => {
  const SEM_FORMATAR = '{"a":1}\n';
  const FORMATADO = '{ "a": 1 }\n';

  it("formata o arquivo do projeto e deixa como está o de fora", (t) => {
    const { pasta, rodarHook } = criarProjeto(t);
    const dentro = join(pasta, "docs", "amostra.json");
    const fora = join(criarPastaTemporaria(t).pasta, "amostra.json");
    escrever(dentro, SEM_FORMATAR);
    escrever(fora, SEM_FORMATAR);

    assert.deepEqual(rodarHook("formatar.mjs", edicaoDe(dentro)), EM_SILENCIO);
    assert.deepEqual(rodarHook("formatar.mjs", edicaoDe(fora)), EM_SILENCIO);

    assert.equal(readFileSync(dentro, "utf8"), FORMATADO);
    assert.equal(readFileSync(fora, "utf8"), SEM_FORMATAR);
  });

  it("não interrompe o assistente quando o Prettier falha", (t) => {
    const { pasta, rodarHook } = criarProjeto(t);
    const quebrado = join(pasta, "quebrado.json");
    escrever(quebrado, '{"a":\n');

    assert.deepEqual(rodarHook("formatar.mjs", edicaoDe(quebrado)), EM_SILENCIO);

    assert.equal(readFileSync(quebrado, "utf8"), '{"a":\n');
  });
});

// ---------------------------------------------------------------------------
// VALIDAR
// ---------------------------------------------------------------------------

describe("validar", () => {
  /**
   * As duas chamadas que uma validação faz.
   *
   * @param {string} pasta A pasta do projeto.
   * @returns {object[]} As chamadas esperadas, na ordem.
   */
  const validacao = (pasta) => [
    { nome: "eslint", argumentos: [], pasta },
    { nome: "tsc", argumentos: ["--noEmit"], pasta },
  ];

  /** @type {Resposta} O texto é o que faria a saída 2 ser tomada por script ausente. */
  const LINT_FALHOU = { saida: "a.js: No such file\n", codigo: 1 };
  /** @type {Resposta} */
  const TIPOS_FALHARAM = { saida: "a.js(1,1): error TS2304\n", codigo: 2 };

  /** @type {Array<[string, (pasta: string) => void]>} */
  const comCodigo = [
    ["um .js mudado", (pasta) => escrever(join(pasta, "a.js"), "export const a = 1;\n")],
    ["um .js apagado", (pasta) => rmSync(join(pasta, "a.js"))],
    ["um .mjs novo numa pasta nova", (pasta) => escrever(join(pasta, "nova", "b.mjs"), "")],
    ["um .js com espaço e acento no nome", (pasta) => escrever(join(pasta, "só um.js"), "")],
    [
      "um .js mudado, sem o Git responder",
      (pasta) => rmSync(join(pasta, ".git"), { recursive: true, force: true }),
    ],
  ];
  for (const [rotulo, mudar] of comCodigo) {
    it(`com ${rotulo}, roda o ESLint e o tsc na raiz`, (t) => {
      const { pasta, rodarHook, chamadas } = criarProjeto(t);
      mudar(pasta);

      assert.deepEqual(rodarHook("validar.mjs", {}), EM_SILENCIO);

      assert.deepEqual(chamadas(), validacao(pasta));
    });
  }

  it("sem .js nem .mjs alterado, não roda nada", (t) => {
    const { pasta, rodarHook, chamadas } = criarProjeto(t, { eslint: LINT_FALHOU });
    escrever(join(pasta, "README.md"), "# Outro título\n");
    escrever(join(pasta, "a.js.md"), "");
    escrever(join(pasta, "dados.json"), "{}\n");

    assert.deepEqual(rodarHook("validar.mjs", {}), EM_SILENCIO);

    assert.deepEqual(chamadas(), []);
  });

  it("sem node_modules, deixa terminar", (t) => {
    const { pasta, rodarHook } = criarProjeto(t);
    escrever(join(pasta, "a.js"), "export const a = 1;\n");
    rmSync(join(pasta, "node_modules"), { recursive: true });

    assert.deepEqual(rodarHook("validar.mjs", {}), EM_SILENCIO);
  });

  const ERRO_DO_LINT = "ESLint:\na.js: No such file\n";
  const ERRO_DOS_TIPOS = "tsc:\na.js(1,1): error TS2304\n";
  for (const { rotulo, respostas, relatorio } of [
    { rotulo: "só o ESLint", respostas: { eslint: LINT_FALHOU }, relatorio: ERRO_DO_LINT },
    { rotulo: "só o tsc", respostas: { tsc: TIPOS_FALHARAM }, relatorio: ERRO_DOS_TIPOS },
    {
      rotulo: "o ESLint e o tsc",
      respostas: { eslint: LINT_FALHOU, tsc: TIPOS_FALHARAM },
      relatorio: `${ERRO_DO_LINT}\n${ERRO_DOS_TIPOS}`,
    },
  ]) {
    it(`quando falha ${rotulo}, segura o turno com o relatório`, (t) => {
      const { pasta, rodarHook } = criarProjeto(t, respostas);
      escrever(join(pasta, "a.js"), "export const a = 1;\n");

      const { codigo, saida, erro } = rodarHook("validar.mjs", { stop_hook_active: false });

      assert.deepEqual({ codigo, erro }, { codigo: 0, erro: "" });
      assert.deepEqual(JSON.parse(saida), {
        decision: "block",
        reason: `Corrija antes de terminar:\n\n${relatorio}`,
      });
    });
  }

  it("quando o erro continua depois de uma volta, avisa e deixa terminar", (t) => {
    const { pasta, rodarHook } = criarProjeto(t, { eslint: LINT_FALHOU });
    escrever(join(pasta, "a.js"), "export const a = 1;\n");

    const { codigo, saida, erro } = rodarHook("validar.mjs", { stop_hook_active: true });

    assert.deepEqual({ codigo, erro }, { codigo: 0, erro: "" });
    assert.deepEqual(JSON.parse(saida), {
      systemMessage: `O ESLint ou o tsc ainda falha depois da correção:\n\n${ERRO_DO_LINT}`,
    });
  });
});
