/**
 * @file Testes do HTML da página, lido como texto: a CSP, os recursos e os links.
 *
 * A CSP é o que barra a saída da planilha no navegador, e uma diretiva afrouxada não muda nada na
 * tela. O que o navegador faz com ela é conferido em `test/navegadores/pagina.navegador.js`.
 */

// @ts-check

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

const PUBLIC = new URL("../../public/", import.meta.url);
const REPOSITORIO = "https://github.com/ryanvmorais/rastrodado";

const html = readFileSync(new URL("index.html", PUBLIC), "utf8");
const css = readFileSync(new URL("css/site.css", PUBLIC), "utf8");

// Escrita aqui à mão, e não lida da página: afrouxar uma diretiva exige mudar os dois lugares.
const CSP = {
  "default-src": "'none'",
  "script-src": "'self'",
  "style-src": "'self'",
  "img-src": "'self'",
  "font-src": "'self'",
  "manifest-src": "'self'",
  "worker-src": "'self' blob:",
  "connect-src": "'none'",
  "form-action": "'none'",
  "base-uri": "'none'",
};

/**
 * @typedef {object} Marca
 * @property {string} nome O nome do elemento, em minúsculas.
 * @property {Record<string, string>} atributos Os atributos; o que não tem valor fica vazio.
 */

// Um comentário inteiro ou uma marca de abertura. O comentário vem antes para ser pulado por
// inteiro: uma marca escrita dentro dele não vale para o navegador.
const COMENTARIO_OU_MARCA = /<!--[\s\S]*?--!?>|<([a-z][a-z0-9]*)((?:"[^"]*"|[^">])*)>/gi;

/**
 * Lista as marcas de abertura de um HTML. Serve ao HTML deste repositório, que o Prettier formata:
 * todo valor fica entre aspas duplas.
 *
 * @param {string} texto O HTML.
 * @returns {Marca[]} As marcas, na ordem.
 */
const lerMarcas = (texto) =>
  [...texto.matchAll(COMENTARIO_OU_MARCA)]
    .filter(([, nome]) => nome !== undefined)
    .map(([, nome = "", resto = ""]) => ({
      nome: nome.toLowerCase(),
      atributos: Object.fromEntries(
        [...resto.matchAll(/([a-z][\w:-]*)(?:="([^"]*)")?/gi)].map(([, chave = "", valor = ""]) => [
          chave.toLowerCase(),
          valor,
        ]),
      ),
    }));

const marcas = lerMarcas(html);

/**
 * Diz se um endereço é de um arquivo da pasta `public/`, por caminho relativo.
 *
 * @param {string} endereco O endereço, como está escrito.
 * @param {URL} base O arquivo que o cita.
 * @returns {boolean} `true` se o arquivo existe na pasta.
 */
const ehDaPagina = (endereco, base) => {
  const alvo = new URL(endereco, base);
  return alvo.href.startsWith(PUBLIC.href) && existsSync(alvo);
};

describe("CSP da página", () => {
  const politicas = marcas.filter(
    ({ atributos }) => atributos["http-equiv"] === "Content-Security-Policy",
  );

  it("tem cada diretiva com o valor combinado, e nenhuma a mais", () => {
    assert.equal(politicas.length, 1);
    const diretivas = (politicas[0]?.atributos["content"] ?? "")
      .split(";")
      .map((diretiva) => diretiva.trim().split(/\s+/))
      .map(([nome = "", ...valores]) => [nome, valores.join(" ")]);
    // Em pares, porque a diretiva repetida sumiria num objeto.
    assert.deepEqual(diretivas, Object.entries(CSP));
  });

  it("vem logo depois do charset, antes de qualquer recurso", () => {
    const inicio = marcas.slice(0, 4).map(({ nome, atributos }) => [nome, Object.keys(atributos)]);
    assert.deepEqual(inicio, [
      ["html", ["lang"]],
      ["head", []],
      ["meta", ["charset"]],
      ["meta", ["http-equiv", "content"]],
    ]);
  });
});

describe("recursos da página", () => {
  it("todo arquivo citado no HTML é da própria página", () => {
    const enderecos = marcas
      .filter(({ nome }) => nome !== "a")
      .flatMap(({ atributos }) => [atributos["src"], atributos["href"]])
      .filter((endereco) => endereco !== undefined);
    // Controle: a leitura enxerga o script, a folha, a fonte e o ícone.
    for (const esperado of ["js/conferir-navegador.js", "css/site.css", "favicon.svg"]) {
      assert.ok(enderecos.includes(esperado), `${esperado} não foi encontrado no HTML`);
    }
    const deFora = enderecos.filter((e) => !ehDaPagina(e, new URL("index.html", PUBLIC)));
    assert.deepEqual(deFora, []);
  });

  it("todo arquivo citado no CSS é da própria página", () => {
    const enderecos = [...css.matchAll(/url\("?([^")]+)"?\)/g)].map(
      ([, endereco = ""]) => endereco,
    );
    assert.ok(enderecos.includes("../img/planilha.svg"), "a leitura não achou o desenho do cartão");
    const deFora = enderecos.filter((e) => !ehDaPagina(e, new URL("css/site.css", PUBLIC)));
    assert.deepEqual(deFora, []);
    assert.doesNotMatch(css, /@import/);
  });

  it("não há script, estilo nem evento escrito no HTML", () => {
    const escritos = marcas.filter(
      ({ nome, atributos }) =>
        nome === "style" ||
        (nome === "script" && !atributos["src"]) ||
        Object.keys(atributos).some((atributo) => atributo === "style" || /^on/.test(atributo)),
    );
    assert.deepEqual(escritos, []);
  });
});

describe("links da página", () => {
  const links = marcas.filter(({ nome }) => nome === "a").map(({ atributos }) => atributos);
  const paraFora = links.filter(({ href }) => href !== "./");

  it("só levam ao começo da página ou ao repositório", () => {
    assert.equal(links.length - paraFora.length, 1);
    assert.deepEqual(
      paraFora.map(({ href }) => href),
      [REPOSITORIO, REPOSITORIO, REPOSITORIO, `${REPOSITORIO}/blob/main/LICENSE`],
    );
  });

  it("os que saem abrem em nova aba e avisam disso ao leitor de tela", () => {
    for (const { target, rel } of paraFora) {
      assert.deepEqual({ target, rel }, { target: "_blank", rel: "noopener" });
    }
    const avisos = html.match(/<span class="oculto-visual">&nbsp;\(abre em nova aba\)<\/span>/g);
    assert.equal(avisos?.length, paraFora.length);
  });
});
