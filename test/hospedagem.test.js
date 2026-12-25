/**
 * @file Testes do que vai ao ar: as regras do `scripts/hospedagem.mjs`, a configuração do
 * `wrangler.json` e os cabeçalhos do `public/_headers`.
 *
 * A plataforma ignora a linha que não entende, e um cabeçalho que falta não muda nada na tela: só
 * aqui um erro no arquivo aparece antes do deploy. O que o navegador faz com os cabeçalhos é
 * conferido em `test/navegadores/`.
 */

// @ts-check

import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import {
  arquivosServidos,
  enderecoDe,
  lerCabecalhos,
  origemPublica,
} from "../scripts/hospedagem.mjs";
import { criarPastaTemporaria } from "./ajudas/repositorio-temporario.js";

const PUBLIC = new URL("../public/", import.meta.url);

/**
 * Lê um arquivo de `public/`.
 *
 * @param {string} arquivo O nome.
 * @returns {string} O conteúdo.
 */
const ler = (arquivo) => readFileSync(new URL(arquivo, PUBLIC), "utf8");

describe("arquivosServidos", () => {
  it("lista tudo, também nas subpastas, menos o _headers da raiz", (t) => {
    const { pasta } = criarPastaTemporaria(t);
    mkdirSync(join(pasta, "js", "motor"), { recursive: true });
    for (const arquivo of ["index.html", "_headers", "js/motor/b.js", "js/a.js", "js/_headers"]) {
      writeFileSync(join(pasta, arquivo), "");
    }
    assert.deepEqual(arquivosServidos(pasta), [
      "index.html",
      "js/_headers",
      "js/a.js",
      "js/motor/b.js",
    ]);
  });
});

describe("enderecoDe", () => {
  for (const [arquivo, endereco] of /** @type {const} */ ([
    ["index.html", "/"],
    ["404.html", "/404"],
    ["js/pagina/telas.js", "/js/pagina/telas.js"],
  ])) {
    it(`${arquivo} responde em ${endereco}`, () => {
      assert.equal(enderecoDe(arquivo), endereco);
    });
  }
});

describe("origemPublica", () => {
  it("é a rota em https, sem a barra do fim", () => {
    assert.equal(origemPublica({ routes: [{ pattern: "a.invalid" }] }), "https://a.invalid");
  });
});

describe("lerCabecalhos", () => {
  it("lê os cabeçalhos da regra, e pula comentário e linha vazia", () => {
    const texto = "# Um: comentário\n\n/*\n  X-Um: a: b; c \n\n  # X-Dois: não vale\n  X-Tres: d\n";
    assert.deepEqual(
      [...lerCabecalhos(texto)],
      [
        ["X-Um", "a: b; c"],
        ["X-Tres", "d"],
      ],
    );
  });

  // Cada caso é o arquivo certo com um defeito só.
  for (const [caso, texto, erro] of /** @type {const} */ ([
    ["outra regra", "/*\n  X-Um: a\n/js/*\n  X-Dois: b\n", /linha 3: não entendida: \/js\/\*$/],
    ["a mesma regra outra vez", "/*\n  X-Um: a\n/*\n  X-Dois: b\n", /linha 3: não entendida/],
    ["uma regra que não é para tudo", "/js/*\n  X-Um: a\n", /linha 1: não entendida/],
    ["um cabeçalho fora da regra", "  X-Um: a\n/*\n  X-Dois: b\n", /linha 1: não entendida/],
    ["um cabeçalho sem recuo", "/*\n  X-Um: a\nX-Dois: b\n", /linha 3: não entendida/],
    ["um cabeçalho repetido", "/*\n  X-Um: a\n  x-UM: b\n", /linha 3: x-UM repetido$/],
    ["um cabeçalho sem valor", "/*\n  X-Um: a\n  X-Dois:\n", /linha 3: não entendida/],
    ["um cabeçalho retirado", "/*\n  X-Um: a\n  ! X-Dois\n", /linha 3: não entendida/],
    ["uma linha solta", "/*\n  X-Um: a\n  solta\n", /linha 3: não entendida: {3}solta$/],
    ["uma regra vazia", "/*\n", /^_headers: nenhum cabeçalho$/],
  ])) {
    it(`recusa ${caso}`, () => {
      assert.throws(() => lerCabecalhos(texto), { message: erro });
    });
  }
});

describe("wrangler.json", () => {
  const { compatibility_date: data, ...configuracao } = JSON.parse(ler("../wrangler.json"));

  it("publica só os arquivos de public/, num endereço só", () => {
    // Inteira: um `main` a mais seria código no servidor, e o `workers_dev` ligado, outro endereço.
    assert.deepEqual(configuracao, {
      name: "rastrodado",
      workers_dev: false,
      preview_urls: false,
      routes: [{ pattern: "rastrodado.ryanmorais.com.br", custom_domain: true }],
      assets: {
        directory: "./public",
        not_found_handling: "404-page",
        html_handling: "auto-trailing-slash",
      },
      observability: { enabled: false },
    });
  });

  it("tem uma data de compatibilidade que já passou, senão a plataforma recusa o deploy", () => {
    assert.match(data, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(Date.parse(data) <= Date.now(), data);
  });
});

describe("public/_headers", () => {
  const cabecalhos = lerCabecalhos(ler("_headers"));

  it("tem só os cabeçalhos combinados", () => {
    // Um Cache-Control tomaria o lugar do padrão da plataforma, que confere cada arquivo antes de
    // reusar a cópia. Com um Cross-Origin-Opener-Policy, o WebKit às vezes deixa a página em
    // branco.
    assert.deepEqual(
      [...cabecalhos.keys()],
      [
        "Content-Security-Policy",
        "Strict-Transport-Security",
        "X-Content-Type-Options",
        "Referrer-Policy",
        "Permissions-Policy",
        "Cross-Origin-Resource-Policy",
      ],
    );
  });

  for (const arquivo of ["index.html", "404.html"]) {
    it(`a CSP é a da <meta> do ${arquivo}, mais o frame-ancestors`, () => {
      const meta = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(ler(arquivo));
      const politica = meta?.[1]?.trim().replace(/\s+/g, " ");
      assert.equal(
        cabecalhos.get("Content-Security-Policy"),
        `${politica}; frame-ancestors 'none'`,
      );
    });
  }

  it("o HTTPS obrigatório vale por um ano e só para este endereço", () => {
    // Sem includeSubDomains nem preload, que alcançariam os outros endereços do domínio.
    assert.equal(cabecalhos.get("Strict-Transport-Security"), "max-age=31536000");
  });

  it("os que têm um valor só o trazem como combinado", () => {
    assert.equal(cabecalhos.get("X-Content-Type-Options"), "nosniff");
    assert.equal(cabecalhos.get("Referrer-Policy"), "no-referrer");
    assert.equal(cabecalhos.get("Cross-Origin-Resource-Policy"), "same-origin");
  });

  it("desliga o que a página não usa, menos a cópia, de que o resumo precisa", () => {
    // Sem o bluetooth: o Chromium do Linux não o conhece e escreve um erro no console.
    const desligados = cabecalhos.get("Permissions-Policy")?.split(", ");
    assert.deepEqual(desligados, [
      "camera=()",
      "microphone=()",
      "geolocation=()",
      "payment=()",
      "usb=()",
      "serial=()",
      "accelerometer=()",
      "gyroscope=()",
      "magnetometer=()",
    ]);
  });
});
