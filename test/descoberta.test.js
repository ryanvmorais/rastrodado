/**
 * @file Testes da descoberta: o `robots.txt`, o `sitemap.xml` e cada endereço público escrito em
 * `public/`.
 *
 * O endereço tem uma fonte só, a rota do `wrangler.json`, e os arquivos o repetem porque são
 * servidos como estão (ADR-4 da spec 005). Se a rota mudar, estes testes apontam cada lugar que
 * ficou para trás. O `<head>` da página inicial é conferido campo por campo em
 * `test/pagina/html.test.js`.
 */

// @ts-check

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { arquivosServidos, enderecoDe, origemPublica } from "../scripts/hospedagem.mjs";

const PUBLIC = new URL("../public/", import.meta.url);

/**
 * Lê um arquivo de `public/`.
 *
 * @param {string} arquivo O caminho a partir da pasta.
 * @returns {string} O conteúdo.
 */
const ler = (arquivo) => readFileSync(new URL(arquivo, PUBLIC), "utf8");

const ORIGEM = origemPublica(JSON.parse(ler("../wrangler.json")));
const ARQUIVOS = arquivosServidos(fileURLToPath(PUBLIC));
const TEXTOS = ARQUIVOS.filter((arquivo) => !/\.(?:ico|png|woff2)$/.test(arquivo));

// Em qualquer domínio e com ou sem esquema: o `http://` e o endereço que a plataforma dá a cada
// projeto também são errados.
const ENDERECO_DA_PAGINA = /(?:[a-z]+:)?(?:\/\/)?\brastrodado\.[a-z][^\s"'<>)]*/gi;

/**
 * Acha os endereços da página que não levam a um arquivo de `public/` na origem pública.
 *
 * @param {string} texto O conteúdo de um arquivo.
 * @returns {string[]} Os endereços errados, na ordem.
 */
const acharErrados = (texto) => {
  const certos = new Set(ARQUIVOS.map((arquivo) => `${ORIGEM}${enderecoDe(arquivo)}`));
  return (texto.match(ENDERECO_DA_PAGINA) ?? []).filter((endereco) => !certos.has(endereco));
};

describe("robots.txt", () => {
  it("permite tudo e aponta o mapa, e só", () => {
    // Inteiro: um `Disallow: /` a mais tiraria a página das buscas.
    assert.equal(ler("robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${ORIGEM}/sitemap.xml\n`);
  });
});

describe("sitemap.xml", () => {
  it("lista só a página inicial, sem data", () => {
    assert.equal(
      ler("sitemap.xml"),
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        `  <url><loc>${ORIGEM}/</loc></url>`,
        "</urlset>",
        "",
      ].join("\n"),
    );
  });
});

describe("endereços da página em public/", () => {
  it("levam todos a um arquivo que existe, na origem pública", () => {
    const errados = TEXTOS.flatMap((arquivo) =>
      acharErrados(ler(arquivo)).map((endereco) => `${arquivo}: ${endereco}`),
    );
    assert.deepEqual(errados, []);
  });

  it("estão só na página inicial, no robots.txt e no mapa", () => {
    // Também prova que a procura acha o endereço onde ele está.
    assert.deepEqual(
      TEXTOS.filter((arquivo) => ler(arquivo).match(ENDERECO_DA_PAGINA)),
      ["index.html", "robots.txt", "sitemap.xml"],
    );
  });

  it("a procura acusa outro domínio, o http://, a falta de esquema, o .html e o inexistente", () => {
    const dominio = ORIGEM.replace("https://", "");
    const errados = [
      "https://rastrodado.exemplo.workers.dev/",
      `http://${dominio}/`,
      `//${dominio}/`,
      `${dominio}/`,
      `${ORIGEM}/404.html`,
      `${ORIGEM}/nao-existe`,
    ];
    const certos = `<a href="${ORIGEM}/"> "${ORIGEM}/404" ${ORIGEM}/img/social.png`;
    assert.deepEqual(acharErrados(`${certos}\n${errados.join("\n")}`), errados);
  });
});
