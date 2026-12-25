/**
 * @file Testes do `scripts/servir.mjs`, o servidor local da página.
 *
 * Ele roda na máquina de quem analisa as planilhas: só pode entregar o que está em `public/`, e só a
 * essa máquina. Os pedidos vão ao servidor aberto aqui, numa porta livre.
 */

// @ts-check

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { get } from "node:http";
import { after, before, describe, it } from "node:test";

import { lerCabecalhos } from "../scripts/hospedagem.mjs";
import { servir } from "../scripts/servir.mjs";

/** @import { IncomingHttpHeaders, Server } from "node:http" */
/** @import { AddressInfo } from "node:net" */

/**
 * @typedef {object} Resposta
 * @property {number | undefined} codigo O código HTTP.
 * @property {string | undefined} tipo O `Content-Type`.
 * @property {IncomingHttpHeaders} cabecalhos Todos os cabeçalhos, com o nome em minúsculas.
 * @property {string} corpo O conteúdo.
 */

describe("servir", () => {
  /** @type {Server} */
  let servidor;
  /** @type {number} */
  let porta;

  before(async () => {
    ({ servidor } = await servir(0));
    ({ port: porta } = /** @type {AddressInfo} */ (servidor.address()));
  });

  after(() => servidor.close());

  /**
   * Pede um endereço sem o arrumar: o `fetch` resolveria os `..` antes de enviar.
   *
   * @param {string} caminho O caminho, como vai no pedido.
   * @returns {Promise<Resposta>} A resposta.
   */
  const pedir = (caminho) =>
    new Promise((resolve, reject) => {
      get({ host: "127.0.0.1", port: porta, path: caminho, agent: false }, (resposta) => {
        let corpo = "";
        resposta.setEncoding("utf8");
        resposta.on("data", (pedaco) => (corpo += pedaco));
        resposta.on("end", () =>
          resolve({
            codigo: resposta.statusCode,
            tipo: resposta.headers["content-type"],
            cabecalhos: resposta.headers,
            corpo,
          }),
        );
      }).on("error", reject);
    });

  it("atende só esta máquina", () => {
    assert.equal(/** @type {AddressInfo} */ (servidor.address()).address, "127.0.0.1");
  });

  it("entrega a página na raiz", async () => {
    const { codigo, tipo, corpo } = await pedir("/");
    assert.deepEqual([codigo, tipo], [200, "text/html; charset=utf-8"]);
    assert.equal(corpo, readFileSync(new URL("../public/index.html", import.meta.url), "utf8"));
  });

  // Com o tipo errado, o navegador recusa a folha e o módulo.
  for (const [caminho, tipo] of [
    ["/css/site.css", "text/css; charset=utf-8"],
    ["/js/motor/digitos.js?vez=2", "text/javascript; charset=utf-8"],
    ["/favicon.svg", "image/svg+xml"],
    ["/favicon.ico", "image/x-icon"],
    ["/apple-touch-icon.png", "image/png"],
    ["/site.webmanifest", "application/manifest+json; charset=utf-8"],
    ["/fontes/source-sans-3.woff2", "font/woff2"],
    ["/robots.txt", "text/plain; charset=utf-8"],
    ["/sitemap.xml", "application/xml"],
  ]) {
    it(`entrega ${caminho} como ${tipo}`, async () => {
      const resposta = await pedir(caminho ?? "");
      assert.deepEqual([resposta.codigo, resposta.tipo], [200, tipo]);
    });
  }

  for (const caminho of [
    "/nao-existe",
    "/css",
    "/css/",
    "/%",
    "/index.html%00.js",
    // Este existe, e a hospedagem também não o serve.
    "/_headers",
    "/%5fheaders",
  ]) {
    it(`responde 404 em ${caminho}, com a página de erro`, async () => {
      const { codigo, tipo, corpo } = await pedir(caminho);
      assert.deepEqual([codigo, tipo], [404, "text/html; charset=utf-8"]);
      assert.equal(corpo, readFileSync(new URL("../public/404.html", import.meta.url), "utf8"));
    });
  }

  for (const [caminho, codigo] of /** @type {const} */ ([
    ["/", 200],
    ["/js/motor/digitos.js", 200],
    ["/nao-existe", 404],
  ])) {
    it(`manda os cabeçalhos da hospedagem em ${caminho}, com ${codigo}`, async () => {
      const resposta = await pedir(caminho);
      assert.equal(resposta.codigo, codigo);
      const texto = readFileSync(new URL("../public/_headers", import.meta.url), "utf8");
      const esperados = [...lerCabecalhos(texto)];
      assert.deepEqual(
        esperados.map(([nome]) => [nome, resposta.cabecalhos[nome.toLowerCase()]]),
        esperados,
      );
    });
  }

  // O package.json está uma pasta acima de `public/`, e o eslint.config.mjs também.
  for (const caminho of [
    "/../package.json",
    "/%2e%2e/package.json",
    "/..%2fpackage.json",
    "/..%5cpackage.json",
    "/js/..%2f..%2f..%2feslint.config.mjs",
  ]) {
    it(`não sai da pasta com ${caminho}`, async () => {
      assert.equal((await pedir(caminho)).codigo, 404);
    });
  }

  it("falha às claras se a porta está ocupada", async () => {
    await assert.rejects(servir(porta), { code: "EADDRINUSE" });
  });
});
