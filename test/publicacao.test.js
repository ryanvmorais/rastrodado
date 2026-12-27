/**
 * @file Testes da publicação do comando no npm: o workflow que envia, a conferência da versão e os
 * dados do pacote.
 *
 * O workflow só roda de verdade numa tag, e uma versão publicada não pode ser trocada. Por isso o
 * texto dele é fixado aqui: quem o dispara, qual job recebe o OIDC e o que ele roda.
 */

// @ts-check

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { acharProblemas } from "../scripts/conferir-versao.mjs";
import { origemPublica } from "../scripts/hospedagem.mjs";
import {
  CHAVE_ENTRE_ASPAS,
  SEGREDO,
  TOKEN_DO_GITHUB,
  chavesDe,
  gatilhosDe,
  semComentarios,
} from "./ajudas/ler-workflow.js";
import { gravarArquivos } from "./ajudas/rodar-comando.js";

/**
 * Lê um arquivo do repositório.
 *
 * @param {string} caminho O caminho, a partir da raiz.
 * @returns {string} O conteúdo.
 */
const ler = (caminho) => readFileSync(new URL(`../${caminho}`, import.meta.url), "utf8");

// ---------------------------------------------------------------------------
// O WORKFLOW
// ---------------------------------------------------------------------------

const PUBLICAR = semComentarios(ler(".github/workflows/publicar.yml"));
const [ANTES = "", ENVIAR = ""] = PUBLICAR.split(/^ {2}enviar:\n/m);
const CONFERIR = ANTES.split(/^ {2}conferir:\n/m)[1] ?? "";

/**
 * Troca o SHA de cada ação e o comentário da versão por uma marca. Uma ação sem os 40 dígitos fica
 * como está, e a comparação reprova.
 *
 * @param {string} texto Um trecho do workflow.
 * @returns {string} O trecho com as marcas.
 */
const semSha = (texto) => texto.replace(/@[0-9a-f]{40} # v\d+\.\d+\.\d+$/gm, "@SHA");

describe("publicar.yml: quem dispara e com que permissão", () => {
  it("só a tag de versão e o disparo à mão", () => {
    assert.deepEqual(gatilhosDe(PUBLICAR), ["push", "workflow_dispatch"]);
    assert.match(
      PUBLICAR,
      /^on:\n {2}push:\n {4}tags: \["v\*"\]\n {2}workflow_dispatch:\n\npermissions:$/m,
    );
  });

  it("fora do envio, só lê o repositório e os runs", () => {
    assert.match(PUBLICAR, /^permissions:\n {2}actions: read\n {2}contents: read\n\n/m);
    assert.doesNotMatch(CONFERIR, /permissions:|environment:|write/);
  });

  it("um envio espera o outro, e nenhum é cancelado", () => {
    assert.match(
      PUBLICAR,
      /^concurrency:\n {2}group: publicar\n {2}cancel-in-progress: false\n\n/m,
    );
  });

  it("não usa nenhum segredo, e o token do GitHub só na consulta ao CI", () => {
    assert.equal(PUBLICAR.match(SEGREDO), null);
    // O outro é a permissão `id-token`, que não é um token do GitHub.
    assert.equal(PUBLICAR.replace("id-token: write", "").match(TOKEN_DO_GITHUB)?.length, 1);
    assert.match(CONFERIR, /^ {10}GH_TOKEN: \$\{\{ github\.token \}\}$/m);
    assert.doesNotMatch(PUBLICAR, /toJSON\(/i);
  });

  it("tem só as chaves e os jobs previstos, nenhuma chave entre aspas", () => {
    assert.deepEqual(chavesDe(PUBLICAR, 0), ["name", "on", "permissions", "concurrency", "jobs"]);
    assert.deepEqual(chavesDe(PUBLICAR.slice(PUBLICAR.indexOf("\njobs:\n")), 2), [
      "conferir",
      "enviar",
    ]);
    assert.doesNotMatch(PUBLICAR, CHAVE_ENTRE_ASPAS);
  });
});

describe("publicar.yml: a conferência", () => {
  it("para sem um run verde da main no commit, confere a versão e mostra o pacote", () => {
    // O job inteiro, menos os SHAs, que o Dependabot muda: um passo a mais, um `continue-on-error`
    // ou um `|| true` deixaria enviar o que não passou.
    assert.equal(
      semSha(CONFERIR),
      `    name: conferir
    runs-on: ubuntu-26.04
    timeout-minutes: 5
    steps:
      - name: Baixar o repositório
        uses: actions/checkout@SHA
        with:
          persist-credentials: false

      - name: Conferir o CI
        run: |
          verdes=$(gh api "repos/\${GITHUB_REPOSITORY}/actions/workflows/ci.yml/runs?branch=main&head_sha=\${GITHUB_SHA}&event=push&status=success" --jq .total_count)
          if [[ "$verdes" == "0" ]]; then
            echo "::error::O CI não tem um run verde da main no commit \${GITHUB_SHA}; nada foi enviado."
            exit 1
          fi
        env:
          GH_TOKEN: \${{ github.token }}

      - name: Instalar o Node
        uses: actions/setup-node@SHA
        with:
          node-version: 26
          package-manager-cache: false

      - name: Conferir a versão
        run: node scripts/conferir-versao.mjs "$TAG"
        env:
          TAG: \${{ github.event_name == 'push' && github.ref_name || '' }}

      - name: Mostrar o que vai no pacote
        run: npm pack --dry-run

`,
    );
  });
});

describe("publicar.yml: o envio", () => {
  it("só numa tag, depois da conferência, retido no npm e sem rodar mais nada", () => {
    // Também inteiro: é o único job com o OIDC. Um passo a mais teria a permissão de enviar, e um
    // `npm publish` no lugar do envio retido publicaria sem a aprovação.
    assert.equal(
      semSha(ENVIAR),
      `    name: enviar
    needs: conferir
    if: github.event_name == 'push'
    runs-on: ubuntu-26.04
    timeout-minutes: 5
    environment: npm
    permissions:
      contents: read
      id-token: write
    steps:
      - name: Baixar o repositório
        uses: actions/checkout@SHA
        with:
          persist-credentials: false

      - name: Instalar o Node
        uses: actions/setup-node@SHA
        with:
          node-version: 26
          registry-url: https://registry.npmjs.org
          package-manager-cache: false

      - name: Enviar ao npm, retido até a aprovação
        run: npm stage publish
`,
    );
  });
});

// ---------------------------------------------------------------------------
// A VERSÃO
// ---------------------------------------------------------------------------

/**
 * Monta um CHANGELOG com uma versão publicada antes da conferida.
 *
 * @param {{ titulo?: string, pendente?: string }} [trocas] O título da seção conferida e o que há
 *   no `[Unreleased]`.
 * @returns {string} O arquivo.
 */
const montarChangelog = ({ titulo = "## [1.2.0] - 2026-03-12", pendente = "" } = {}) => `# Changelog

## [Unreleased]
${pendente}
${titulo}

### Corrigido

- Um erro.

## [1.1.0] - 2026-02-10

[Unreleased]: https://exemplo.com.br/v1.2.0...HEAD
[1.2.0]: https://exemplo.com.br/v1.1.0...v1.2.0
`;

const PRONTO = { pacote: { version: "1.2.0" }, changelog: montarChangelog(), tag: "v1.2.0" };

describe("conferir-versao.mjs: o que impede a publicação", () => {
  it("nada, com a tag certa, sem tag (o ensaio) ou com ela vazia", () => {
    assert.deepEqual(acharProblemas(PRONTO), []);
    assert.deepEqual(acharProblemas({ ...PRONTO, tag: undefined }), []);
    assert.deepEqual(acharProblemas({ ...PRONTO, tag: "" }), []);
  });

  for (const tag of ["v1.2.1", "1.2.0", "v1.2.0-rc.1", "v1.2"]) {
    it(`a tag ${tag} para a versão 1.2.0`, () => {
      assert.deepEqual(acharProblemas({ ...PRONTO, tag }), [
        `A tag é ${tag}, e a do package.json seria v1.2.0.`,
      ]);
    });
  }

  for (const versao of ["0.0.0", "1.2.0-rc.1", "1.2", "01.2.0", "1.2.0 "]) {
    it(`a versão "${versao}", que não é uma X.Y.Z publicável`, () => {
      // Com a seção no CHANGELOG, para sobrar só este problema.
      const changelog = montarChangelog({ titulo: `## [${versao}] - 2026-03-12` });
      assert.deepEqual(acharProblemas({ pacote: { version: versao }, changelog }), [
        `A versão do package.json, "${versao}", não é uma versão X.Y.Z para publicar.`,
      ]);
    });
  }

  it("o package.json privado", () => {
    const pacote = { version: "1.2.0", private: true };
    assert.deepEqual(acharProblemas({ ...PRONTO, pacote }), [
      'O package.json tem "private": true, e o npm recusa a publicação.',
    ]);
  });

  it("a versão sem seção no CHANGELOG, também com a de um número que começa igual", () => {
    const changelog = montarChangelog({ titulo: "## [1.2.01] - 2026-03-12" });
    assert.deepEqual(acharProblemas({ ...PRONTO, changelog }), [
      "O CHANGELOG.md não tem a seção [1.2.0].",
    ]);
  });

  for (const titulo of ["## [1.2.0]", "## [1.2.0] - 12/03/2026", "## [1.2.0] - a definir"]) {
    it(`o título "${titulo}", sem a data`, () => {
      assert.deepEqual(acharProblemas({ ...PRONTO, changelog: montarChangelog({ titulo }) }), [
        "No CHANGELOG.md, o título da seção [1.2.0] não termina na data.",
      ]);
    });
  }

  it("o que ficou no [Unreleased]", () => {
    const changelog = montarChangelog({ pendente: "\n### Corrigido\n\n- Outro erro.\n" });
    assert.deepEqual(acharProblemas({ ...PRONTO, changelog }), [
      "O [Unreleased] do CHANGELOG.md não está vazio: passe o que há nele à versão.",
    ]);
  });

  it("vários de uma vez, na ordem", () => {
    const pacote = { version: "0.0.0", private: true };
    const problemas = acharProblemas({ ...PRONTO, pacote });
    assert.deepEqual(
      problemas.map((problema) => problema.split(" ").slice(0, 2).join(" ")),
      ["A versão", "O package.json", "A tag", "O CHANGELOG.md"],
    );
  });
});

describe("conferir-versao.mjs: no terminal", () => {
  const SCRIPT = fileURLToPath(new URL("../scripts/conferir-versao.mjs", import.meta.url));

  /**
   * Roda o script numa pasta com os dois arquivos.
   *
   * @param {import("node:test").TestContext} t O contexto do teste, que agenda a limpeza.
   * @param {string} tag A tag.
   * @returns {{ status: number | null, stdout: string, stderr: string }} O que ele respondeu.
   */
  const rodar = (t, tag) => {
    const pasta = gravarArquivos(t, {
      "package.json": JSON.stringify(PRONTO.pacote),
      "CHANGELOG.md": PRONTO.changelog,
    });
    const { status, stdout, stderr } = spawnSync(process.execPath, [SCRIPT, tag], {
      cwd: pasta,
      encoding: "utf8",
    });
    return { status, stdout, stderr };
  };

  it("termina em 0 com tudo pronto", (t) => {
    assert.deepEqual(rodar(t, "v1.2.0"), {
      status: 0,
      stdout: "Tudo pronto para publicar a 1.2.0.\n",
      stderr: "",
    });
  });

  it("termina em 1 e diz o que falta", (t) => {
    assert.deepEqual(rodar(t, "v1.3.0"), {
      status: 1,
      stdout: "",
      stderr:
        "Nada foi publicado. O que falta:\n- A tag é v1.3.0, e a do package.json seria v1.2.0.\n",
    });
  });
});

// ---------------------------------------------------------------------------
// O PACOTE
// ---------------------------------------------------------------------------

describe("package.json: o que o npm mostra e confere", () => {
  const pacote = JSON.parse(ler("package.json"));

  it("o repository é o endereço exato do repositório, que a proveniência exige", () => {
    assert.deepEqual(pacote.repository, {
      type: "git",
      url: "git+https://github.com/ryanvmorais/rastrodado.git",
    });
  });

  it("a página inicial é a do endereço público", () => {
    assert.equal(pacote.homepage, `${origemPublica(JSON.parse(ler("wrangler.json")))}/`);
  });

  it("nenhum script roda ao montar, enviar ou instalar o pacote", () => {
    // O npm roda estes sozinho, e no envio eles teriam o OIDC. O do pnpm tem outro nome, e o npm o
    // ignora.
    const doNpm =
      /^(?:pre|post)?(?:install|pack|publish|prepare)$|^(?:dependencies|prepublishOnly)$/;
    assert.match("prepack", doNpm);
    assert.deepEqual(
      Object.keys(pacote.scripts).filter((nome) => doNpm.test(nome)),
      [],
    );
  });
});
