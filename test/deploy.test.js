/**
 * @file Testes do workflow de deploy e dos limites do Lighthouse (spec 005, RF-06, RF-07, RF-10,
 * RF-11 e RNF-06; ADR-4, 5, 7 e 8).
 *
 * O `workflow_run` usa o `deploy.yml` da `main`, e por isso não há como experimentá-lo antes do
 * merge. Estes testes leem o texto dele, sem leitor de YAML, que seria uma dependência só para isto,
 * e fixam o que abriria um buraco se mudasse sem querer: quem dispara o deploy, onde o segredo
 * entra, que código roda no job que o recebe e em que versão.
 */

// @ts-check

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { enderecoDe, origemPublica } from "../scripts/hospedagem.mjs";

// Os caminhos partem da raiz do repositório, e não da pasta em que o teste foi chamado.
const RAIZ = new URL("../", import.meta.url);

// ---------------------------------------------------------------------------
// LEITURA DO WORKFLOW
// ---------------------------------------------------------------------------

/**
 * Lê um arquivo do repositório.
 *
 * @param {string} caminho O caminho, a partir da raiz.
 * @returns {string} O conteúdo.
 */
const ler = (caminho) => readFileSync(new URL(caminho, RAIZ), "utf8");

/**
 * Tira as linhas de comentário, para os testes não casarem com a explicação do workflow.
 *
 * @param {string} texto O workflow.
 * @returns {string} O texto sem as linhas que começam com `#`.
 */
const semComentarios = (texto) =>
  texto
    .split("\n")
    .filter((linha) => !linha.trimStart().startsWith("#"))
    .join("\n");

/**
 * Separa um trecho em linhas, sem o recuo.
 *
 * @param {string | undefined} trecho O trecho; `undefined` se ele não foi achado.
 * @returns {string[]} As linhas; uma só, vazia, se não há trecho.
 */
const linhasDe = (trecho = "") =>
  trecho
    .trimEnd()
    .split("\n")
    .map((linha) => linha.trim());

/**
 * Lista as chaves que um texto tem num recuo.
 *
 * @param {string} texto O trecho do workflow.
 * @param {number} recuo Quantos espaços vêm antes da chave.
 * @returns {string[]} As chaves, na ordem do arquivo.
 */
const chavesDe = (texto, recuo) =>
  [...texto.matchAll(new RegExp(`^ {${recuo}}([\\w-]+):`, "gm"))].map(([, chave = ""]) => chave);

/**
 * Lista os gatilhos do bloco `on:`.
 *
 * @param {string} texto O workflow sem comentários.
 * @returns {string[]} Os nomes, na ordem do arquivo.
 */
const gatilhosDe = (texto) => chavesDe(/^on:\n((?: {2}.*\n|\n)+)/m.exec(texto)?.[1] ?? "", 2);

/**
 * Divide os jobs em passos, na ordem do arquivo. Corta em toda linha `- ` com seis espaços, e não só em `- name:`, que
 * grudaria um passo sem nome no anterior e o esconderia dos testes.
 *
 * @param {string} texto O workflow sem comentários.
 * @returns {string[]} O texto de cada passo, a partir da primeira chave.
 */
const passosDe = (texto) =>
  texto.split(/^ {2}(?=\w+:$)/m).flatMap((job) => job.split(/^ {6}- /m).slice(1));

/**
 * Lê o nome de um passo, que precisa ser a primeira chave dele.
 *
 * @param {string} texto O texto do passo.
 * @returns {string | undefined} O nome; `undefined` se o passo não começa por ele.
 */
const nomeDe = (texto) => /^name: (.*)/.exec(texto)?.[1];

/**
 * Lê uma variável do bloco `env:` de topo.
 *
 * @param {string} texto O workflow sem comentários.
 * @param {string} nome A variável.
 * @returns {string | undefined} O valor, sem aspas; `undefined` se ela falta.
 */
const variavelDe = (texto, nome) =>
  new RegExp(`^ {2}${nome}: "?([^"\\n]+)"?$`, "m").exec(texto)?.[1];

/**
 * Lista todos os blocos `env:`, de qualquer nível.
 *
 * @param {string} texto O workflow sem comentários.
 * @returns {string[][]} As linhas de cada bloco, na ordem do arquivo. Num escrito em uma linha só,
 *   é ela, com as chaves.
 */
const ambientesDe = (texto) =>
  [...texto.matchAll(/^( *)env:(.*)\n((?:\1 {2}.*\n?)*)/gm)].map(([, , naLinha = "", abaixo]) =>
    naLinha.trim() === "" ? linhasDe(abaixo) : linhasDe(naLinha),
  );

// Toda forma de citar um segredo: em qualquer caixa, seguida de ponto, de colchete ou de nada
// (`toJSON(secrets)` entrega todos).
const SEGREDO = /\bsecrets\b/gi;

// Toda forma de citar o token do GitHub. `GH_TOKEN` e `CLOUDFLARE_API_TOKEN` não casam, porque o
// `_` faz parte da palavra.
const TOKEN_DO_GITHUB = /\btoken\b/gi;

// O YAML aceita `"env":` no lugar de `env:`.
const CHAVE_ENTRE_ASPAS = /^\s*(?:- )?(["']).*?\1\s*:/m;

// O workflow sem os comentários e os passos dos dois jobs, lidos uma vez para todos os testes.
const DEPLOY = semComentarios(ler(".github/workflows/deploy.yml"));
const JOBS = DEPLOY.slice(DEPLOY.indexOf("\njobs:\n"));
const PASSOS = passosDe(JOBS);

/**
 * Separa um job.
 *
 * @param {string} nome O nome do job.
 * @returns {string} O texto dele, sem a linha do nome; vazio se ele não existe.
 */
const jobDe = (nome) => new RegExp(`^ {2}${nome}:\n((?: {4}.*\n|\n)+)`, "m").exec(JOBS)?.[1] ?? "";

/**
 * Lê a condição de um job.
 *
 * @param {string} nome O nome do job.
 * @returns {string[]} As linhas do `if:`.
 */
const condicaoDe = (nome) => linhasDe(/^ {4}if: >-\n((?: {6}.*\n)+)/m.exec(jobDe(nome))?.[1]);

/**
 * Acha um passo pelo nome.
 *
 * @param {string} nome O nome do passo.
 * @returns {string} O texto dele.
 * @throws {Error} Se nenhum passo tem esse nome.
 */
const passo = (nome) => {
  const achado = PASSOS.find((texto) => nomeDe(texto) === nome);
  if (achado === undefined) throw new Error(`O deploy.yml não tem o passo "${nome}"`);
  return achado;
};

/**
 * Lê o que um passo roda.
 *
 * @param {string} nome O nome do passo.
 * @returns {string[]} As linhas do `run:`; num comando de uma linha, só ela.
 */
const comandoDe = (nome) => {
  const texto = passo(nome);
  const bloco = /^ {8}run: \|\n((?: {10}.*\n)+)/m.exec(texto)?.[1];
  return linhasDe(bloco ?? /^ {8}run: (.*)$/m.exec(texto)?.[1]);
};

/**
 * Lê os parâmetros de um passo que usa uma ação.
 *
 * @param {string} nome O nome do passo.
 * @returns {string[]} As linhas do `with:`.
 */
const parametrosDe = (nome) => linhasDe(/^ {8}with:\n((?: {10}.*\n?)+)/m.exec(passo(nome))?.[1]);

// Os leitores acima enxergam o que os testes de baixo dizem não existir.
describe("leitura do workflow (controles)", () => {
  it("acha um gatilho a mais", () => {
    const comPr = DEPLOY.replace(/^on:\n/m, "on:\n  pull_request:\n");
    assert.deepEqual(gatilhosDe(comPr), ["pull_request", "workflow_run", "workflow_dispatch"]);
  });

  it("acha cada forma de citar um segredo ou o token do GitHub, e não um nome que os contém", () => {
    const segredos = "${{secrets.X}} ${{ SECRETS.x }} ${{ secrets['X'] }} ${{ toJSON(secrets) }}";
    const tokens = "${{ github.token }} ${{ github['token'] }} ${{ GITHUB.TOKEN }}";
    assert.equal(segredos.match(SEGREDO)?.length, 4);
    assert.equal(tokens.match(TOKEN_DO_GITHUB)?.length, 3);
    assert.equal("MEUS_SECRETS_X: 1".match(SEGREDO), null);
    assert.equal("GH_TOKEN: x\nCLOUDFLARE_API_TOKEN: y".match(TOKEN_DO_GITHUB), null);
  });

  it("separa o passo sem nome, e o último de um job do começo do seguinte", () => {
    const texto =
      "      - name: A\n        run: a\n      - run: b\n  outro:\n    if: x\n      - name: C\n";
    assert.deepEqual(passosDe(texto).map(nomeDe), ["A", undefined, "C"]);
    assert.equal(passosDe(texto)[1], "run: b\n");
  });

  it("acha a chave entre aspas, e não o valor", () => {
    assert.match('        "env":\n', CHAVE_ENTRE_ASPAS);
    assert.match("      - 'run' : x\n", CHAVE_ENTRE_ASPAS);
    assert.doesNotMatch('        if: "a: b"\n', CHAVE_ENTRE_ASPAS);
  });

  it("lê a variável de topo, com e sem aspas, e não a de um passo", () => {
    const texto = 'env:\n  A: "1.2.3"\n  B: 7\n    C: "x"\n';
    assert.equal(variavelDe(texto, "A"), "1.2.3");
    assert.equal(variavelDe(texto, "B"), "7");
    assert.equal(variavelDe(texto, "C"), undefined);
  });

  it("acha o bloco env: de cada nível, e o escrito numa linha só", () => {
    const texto =
      "env:\n  A: 1\njobs:\n  j:\n    env: { B: 2 }\n    steps:\n        env:\n          C: 3\n";
    assert.deepEqual(ambientesDe(texto), [["A: 1"], ["{ B: 2 }"], ["C: 3"]]);
  });
});

// ---------------------------------------------------------------------------
// O DEPLOY
// ---------------------------------------------------------------------------

describe("deploy.yml: quem dispara", () => {
  it("só o CI concluído na main e o disparo à mão", () => {
    assert.deepEqual(gatilhosDe(DEPLOY), ["workflow_run", "workflow_dispatch"]);
    assert.match(
      DEPLOY,
      /^ {2}workflow_run:\n {4}workflows: \[CI\]\n {4}types: \[completed\]\n {4}branches: \[main\]\n {2}workflow_dispatch:\n\n/m,
    );
  });

  it("o ci.yml é o único workflow chamado CI", () => {
    // O `workflow_run` casa pelo nome: outro workflow com ele, verde num push, publicaria sem
    // passar pelo portão.
    const chamadosCi = readdirSync(new URL(".github/workflows/", RAIZ)).filter((arquivo) =>
      /^name: ["']?CI["']?\s*$/m.test(ler(`.github/workflows/${arquivo}`)),
    );
    assert.deepEqual(chamadosCi, ["ci.yml"]);
  });

  it("o job pede o CI verde, vindo de push e do próprio repositório, ou a main no disparo à mão", () => {
    // A condição inteira: um `&&` trocado por `||` deixaria publicar um CI vermelho, um PR ou um
    // fork, com cada termo ainda presente no texto.
    assert.deepEqual(condicaoDe("publicar"), [
      "(github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main') ||",
      "(github.event_name == 'workflow_run' &&",
      "github.event.workflow_run.conclusion == 'success' &&",
      "github.event.workflow_run.event == 'push' &&",
      "github.event.workflow_run.head_repository.full_name == github.repository)",
    ]);
  });

  it("os deploys esperam em fila, e nenhum é cancelado", () => {
    // Sem o `queue: max`, cada run novo cancela o deploy que esperava. No workflow, e não num job:
    // assim, o seguinte só publica depois da conferência deste.
    assert.match(
      DEPLOY,
      /^concurrency:\n {2}group: deploy\n {2}cancel-in-progress: false\n {2}queue: max\n\n/m,
    );
  });
});

describe("deploy.yml: permissões e segredos", () => {
  it("só lê o repositório e os runs", () => {
    assert.match(DEPLOY, /^permissions:\n {2}actions: read\n {2}contents: read\n\n/m);
  });

  it("só o job que publica usa o ambiente producao, que guarda os segredos", () => {
    assert.match(jobDe("publicar"), /^ {4}environment: producao$/m);
    assert.doesNotMatch(jobDe("conferir"), /environment|secrets/i);
  });

  it("cada bloco env:, inteiro: os segredos só no passo que publica, o token só nas consultas", () => {
    // Todos os blocos, porque o de dentro vence o de fora: uma carência zerada ou um
    // `WRANGLER_VERSION: latest` no job ou num passo valeria no lugar do valor de topo.
    const token = ["GH_TOKEN: ${{ github.token }}"];
    assert.deepEqual(ambientesDe(DEPLOY), [
      [
        "COMMIT: ${{ github.event.workflow_run.head_sha || github.sha }}",
        `WRANGLER_VERSION: "${variavelDe(DEPLOY, "WRANGLER_VERSION")}"`,
        `LHCI_VERSION: "${variavelDe(DEPLOY, "LHCI_VERSION")}"`,
        'npm_config_min_release_age: "7"',
        'WRANGLER_SEND_METRICS: "false"',
      ],
      token,
      token,
      [
        "CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}",
        "CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}",
      ],
    ]);
  });

  it("nenhum outro lugar cita um segredo ou o token do GitHub", () => {
    assert.equal(DEPLOY.match(SEGREDO)?.length, 2);
    assert.equal(DEPLOY.match(TOKEN_DO_GITHUB)?.length, 2);
    // O `toJSON(github)` entregaria o token sem citar o nome.
    assert.doesNotMatch(DEPLOY, /toJSON\(/i);
  });

  for (const nome of ["Baixar o repositório", "Baixar o que foi publicado"]) {
    it(`"${nome}" usa o commit que o CI aprovou, sem deixar credencial no disco`, () => {
      // O bloco inteiro: um `repository:` a mais baixaria o código de outro lugar.
      assert.deepEqual(parametrosDe(nome), [
        "ref: ${{ env.COMMIT }}",
        "persist-credentials: false",
      ]);
    });
  }

  for (const nome of ["Instalar o Node", "Instalar o Node da conferência"]) {
    it(`"${nome}" usa o 26, sem outro registro nem cache de outro run`, () => {
      assert.deepEqual(parametrosDe(nome), ["node-version: 26", "package-manager-cache: false"]);
    });
  }
});

describe("deploy.yml: o que roda", () => {
  it("os passos, na ordem, com as chaves de cada um e de que ele depende", () => {
    // A condição inteira, e nenhuma chave além das previstas: um `working-directory:` ou um
    // `continue-on-error:` muda o que o passo faz sem tocar no comando.
    const PONTA = "steps.ponta.outputs.atual == 'true'";
    const SEMPRE = '"!cancelled()"';
    assert.deepEqual(
      PASSOS.map((texto) => [
        nomeDe(texto),
        chavesDe(texto, 8).join(" "),
        /^ {8}if: (.*)$/m.exec(texto)?.[1],
      ]),
      [
        ["Baixar o repositório", "uses with", undefined],
        ["Conferir a ponta da main", "id run env", undefined],
        [
          "Conferir o CI, no disparo à mão",
          "if run env",
          `${PONTA} && github.event_name == 'workflow_dispatch'`,
        ],
        ["Instalar o Node", "if uses with", PONTA],
        ["Baixar o wrangler", "if timeout-minutes run", PONTA],
        ["Publicar na Cloudflare", "if id timeout-minutes run env", PONTA],
        ["Baixar o que foi publicado", "uses with", undefined],
        ["Instalar o Node da conferência", "uses with", undefined],
        ["Conferir o que está no ar", "run", undefined],
        ["Medir com o Lighthouse, no celular", "if timeout-minutes run", SEMPRE],
        ["Medir com o Lighthouse, no computador", "if timeout-minutes run", SEMPRE],
        ["Guardar os relatórios", "if uses with", SEMPRE],
      ],
    );
    // Os dois de que as condições dependem.
    assert.match(passo("Conferir a ponta da main"), /^ {8}id: ponta$/m);
    assert.match(passo("Publicar na Cloudflare"), /^ {8}id: publicar$/m);
  });

  it("a conferência roda depois de todo envio, também do que falhou", () => {
    assert.match(
      jobDe("publicar"),
      /^ {4}outputs:\n {6}envio: \$\{\{ steps\.publicar\.outcome \}\}\n {4}steps:$/m,
    );
    assert.match(jobDe("conferir"), /^ {4}needs: publicar$/m);
    assert.deepEqual(condicaoDe("conferir"), [
      "!cancelled() &&",
      "(needs.publicar.outputs.envio == 'success' || needs.publicar.outputs.envio == 'failure')",
    ]);
  });

  it("há dois jobs, sem outra chave que mude onde ou como eles rodam", () => {
    // Um `defaults:` com outro `shell:` perderia o `-e`, que para o passo na primeira falha.
    assert.deepEqual(chavesDe(DEPLOY, 0), [
      "name",
      "on",
      "permissions",
      "concurrency",
      "env",
      "jobs",
    ]);
    assert.deepEqual(chavesDe(JOBS, 2), ["publicar", "conferir"]);
    assert.equal(
      chavesDe(jobDe("publicar"), 4).join(" "),
      "name if runs-on timeout-minutes environment outputs steps",
    );
    assert.equal(
      chavesDe(jobDe("conferir"), 4).join(" "),
      "name needs if runs-on timeout-minutes steps",
    );
    assert.deepEqual(JOBS.match(/runs-on: .*/g), [
      "runs-on: ubuntu-26.04",
      "runs-on: ubuntu-26.04",
    ]);
  });

  it("nenhuma chave está entre aspas, forma que os leitores daqui não veem", () => {
    assert.doesNotMatch(DEPLOY, CHAVE_ENTRE_ASPAS);
  });

  it("só segue quando o commit ainda é a ponta da main", () => {
    assert.deepEqual(comandoDe("Conferir a ponta da main"), [
      'ponta=$(gh api "repos/${GITHUB_REPOSITORY}/git/ref/heads/main" --jq .object.sha)',
      'if [[ "$ponta" == "$COMMIT" ]]; then',
      'echo "atual=true" >> "$GITHUB_OUTPUT"',
      "else",
      'echo "atual=false" >> "$GITHUB_OUTPUT"',
      'echo "::notice::O commit ${COMMIT} não é mais a ponta da main (${ponta}); este deploy foi pulado."',
      "fi",
    ]);
  });

  it("à mão, só publica o commit em que o CI passou", () => {
    assert.deepEqual(comandoDe("Conferir o CI, no disparo à mão"), [
      'verdes=$(gh api "repos/${GITHUB_REPOSITORY}/actions/workflows/ci.yml/runs?branch=main&head_sha=${COMMIT}&status=success" --jq .total_count)',
      'if [[ "$verdes" == "0" ]]; then',
      'echo "::error::O CI não tem um run verde no commit ${COMMIT}; nada foi publicado."',
      "exit 1",
      "fi",
    ]);
  });

  // Comparados inteiros: um `|| true` no fim engoliria a falha.
  for (const [nome, comando] of /** @type {const} */ ([
    ["Baixar o wrangler", "npx --yes wrangler@${{ env.WRANGLER_VERSION }} --version"],
    [
      "Publicar na Cloudflare",
      'npx --no-install wrangler@${{ env.WRANGLER_VERSION }} deploy --message "$COMMIT"',
    ],
    ["Conferir o que está no ar", "node scripts/conferir-hospedagem.mjs"],
    [
      "Medir com o Lighthouse, no celular",
      "npx --yes @lhci/cli@${{ env.LHCI_VERSION }} autorun --config=.github/lighthouse/celular.json --failOnUploadFailure",
    ],
    [
      "Medir com o Lighthouse, no computador",
      "npx --yes @lhci/cli@${{ env.LHCI_VERSION }} autorun --config=.github/lighthouse/computador.json --failOnUploadFailure",
    ],
  ])) {
    it(`"${nome}" roda só o comando previsto`, () => {
      assert.deepEqual(comandoDe(nome), [comando]);
    });
  }

  for (const nome of ["WRANGLER_VERSION", "LHCI_VERSION"]) {
    it(`${nome} é uma versão exata`, () => {
      assert.match(variavelDe(DEPLOY, nome) ?? "", /^\d+\.\d+\.\d+$/);
    });
  }

  it("a carência do npx é a do pnpm", () => {
    const minutos = /^minimumReleaseAge: (\d+)$/m.exec(ler("pnpm-workspace.yaml"))?.[1];
    const dias = variavelDe(DEPLOY, "npm_config_min_release_age");
    assert.equal(Number(dias) * 24 * 60, Number(minutos));
  });

  it("só usa as ações do GitHub previstas, fixadas por SHA", () => {
    // Uma ação sem SHA fica com o `@` e reprova junto com a de outro dono.
    assert.deepEqual(
      [...DEPLOY.matchAll(/\buses: (\S+)/g)].map(([, uso = ""]) =>
        uso.replace(/@[0-9a-f]{40}$/, ""),
      ),
      [
        "actions/checkout",
        "actions/setup-node",
        "actions/checkout",
        "actions/setup-node",
        "actions/upload-artifact",
      ],
    );
  });

  it("guarda os relatórios das duas formas por 14 dias, e falha se não houver nenhum", () => {
    assert.deepEqual(parametrosDe("Guardar os relatórios"), [
      "name: lighthouse",
      "path: .lighthouseci/relatorio-*",
      "include-hidden-files: true",
      "if-no-files-found: error",
      "retention-days: 14",
    ]);
  });
});

// ---------------------------------------------------------------------------
// OS LIMITES DO LIGHTHOUSE
// ---------------------------------------------------------------------------

describe("limites do Lighthouse", () => {
  const paginaInicial = origemPublica(JSON.parse(ler("wrangler.json"))) + enderecoDe("index.html");

  for (const [forma, ajustes] of /** @type {const} */ ([
    ["celular", { formFactor: "mobile" }],
    ["computador", { preset: "desktop" }],
  ])) {
    it(`${forma}: a página inicial, três vezes, com os dois limites que reprovam`, () => {
      // Comparado inteiro: um limite frouxo, uma nota a menos ou um envio para fora reprova.
      assert.deepEqual(JSON.parse(ler(`.github/lighthouse/${forma}.json`)), {
        ci: {
          collect: { url: [paginaInicial], numberOfRuns: 3, settings: ajustes },
          assert: {
            aggregationMethod: "median-run",
            assertions: {
              "categories:accessibility": ["error", { minScore: 1 }],
              "total-byte-weight": ["error", { maxNumericValue: 350_000 }],
              "categories:performance": ["warn", { minScore: 0.9 }],
              "categories:best-practices": ["warn", { minScore: 0.9 }],
              "categories:seo": ["warn", { minScore: 0.9 }],
            },
          },
          upload: { target: "filesystem", outputDir: `.lighthouseci/relatorio-${forma}` },
        },
      });
    });
  }
});
