/**
 * @file Testes do HTML da página e da página de erro, lido como texto: a CSP, os recursos, os
 * links, os ícones e os dados do link compartilhado.
 *
 * A CSP é o que barra a saída da planilha no navegador, e uma diretiva afrouxada não muda nada na
 * tela. O que o navegador faz com ela é conferido em `test/navegadores/pagina.navegador.js`.
 */

// @ts-check

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { lerOpcoes } from "../../cli/opcoes.js";
import { ENDERECO_DA_ANPD } from "../../public/js/pagina/comunicacao.js";
import { origemPublica } from "../../scripts/hospedagem.mjs";

const PUBLIC = new URL("../../public/", import.meta.url);
const REPOSITORIO = "https://github.com/ryanvmorais/rastrodado";
const GUIA_DO_COMANDO = "docs/linha-de-comando.md";
// Não existe: serve para resolver os endereços como o navegador faz.
const SITE = "http://pagina.test";

const ORIGEM = origemPublica(JSON.parse(readFileSync(new URL("../wrangler.json", PUBLIC), "utf8")));

const css = readFileSync(new URL("css/site.css", PUBLIC), "utf8");

// Escrita aqui à mão, e não lida das páginas: afrouxar uma diretiva exige mudar os quatro lugares.
// O outro é o `public/_headers`, que o `test/hospedagem.test.js` compara com as páginas.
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

/**
 * Lê uma página como o teste a confere.
 *
 * @param {string} arquivo O nome do arquivo em `public/`.
 * @param {string} aberta O endereço em que ela aparece, de que os caminhos relativos dependem.
 * @param {string} inicio O endereço do começo da página, como ela o escreve nos links.
 * @returns {{ arquivo: string, aberta: URL, inicio: string, html: string, marcas: Marca[] }} A
 *   página.
 */
const lerPagina = (arquivo, aberta, inicio) => {
  const html = readFileSync(new URL(arquivo, PUBLIC), "utf8");
  return { arquivo, aberta: new URL(aberta, SITE), inicio, html, marcas: lerMarcas(html) };
};

const COMECO = lerPagina("index.html", "/", "./");
// Num endereço com pastas: um caminho relativo, que ali não acha nada, reprova.
const ERRO = lerPagina("404.html", "/pasta/que/nao-existe", "/");

/**
 * Acha o arquivo de `public/` que um endereço pede, como o navegador o resolve.
 *
 * @param {string} endereco O endereço, como está escrito.
 * @param {URL} base O endereço de quem o cita.
 * @returns {URL | null} O arquivo; `null` se o endereço é de outra origem ou o arquivo não existe.
 */
const acharArquivo = (endereco, base) => {
  const { origin, pathname } = new URL(endereco, base);
  const arquivo = new URL(`.${pathname}`, PUBLIC);
  return origin === SITE && existsSync(arquivo) ? arquivo : null;
};

/**
 * Lê o tamanho de um PNG no próprio arquivo, e se ele pode ter transparência.
 *
 * @param {Buffer} bytes O arquivo.
 * @returns {{ tamanho: string, transparente: boolean }} O tamanho, como `180x180`.
 */
const lerPng = (bytes) => {
  assert.equal(bytes.toString("latin1", 0, 8), "\x89PNG\r\n\x1a\n");
  // No tipo de cor, o bit 4 é o canal de transparência.
  return {
    tamanho: `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`,
    transparente: (bytes.readUInt8(25) & 4) !== 0,
  };
};

/**
 * Lê o tamanho de cada imagem de um ICO, nas imagens e não no índice, que poderia mentir.
 *
 * @param {Buffer} bytes O arquivo, com imagens em PNG.
 * @returns {string[]} Os tamanhos, na ordem.
 */
const lerIco = (bytes) =>
  Array.from({ length: bytes.readUInt16LE(4) }, (_, i) => {
    const entrada = 6 + 16 * i;
    const comeco = bytes.readUInt32LE(entrada + 12);
    const imagem = bytes.subarray(comeco, comeco + bytes.readUInt32LE(entrada + 8));
    const { tamanho } = lerPng(imagem);
    assert.equal(`${bytes[entrada]}x${bytes[entrada + 1]}`, tamanho);
    return tamanho;
  });

/**
 * Lê um arquivo que a página cita e que tem de existir.
 *
 * @param {string} endereco O endereço, como está escrito.
 * @param {URL} base O endereço de quem o cita.
 * @returns {Buffer} O conteúdo.
 */
const lerCitado = (endereco, base) => {
  const arquivo = acharArquivo(endereco, base);
  assert.ok(arquivo, `${endereco} não existe em public/`);
  return readFileSync(arquivo);
};

for (const { arquivo, aberta, inicio, html, marcas } of [COMECO, ERRO]) {
  describe(`CSP do ${arquivo}`, () => {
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

    it("é o único cabeçalho escrito no HTML", () => {
      // Um "refresh" levaria a outro endereço sem script, e nenhuma diretiva da CSP o impede.
      const cabecalhos = marcas.flatMap(({ atributos }) => atributos["http-equiv"] ?? []);
      assert.deepEqual(cabecalhos, ["Content-Security-Policy"]);
    });

    it("vem logo depois do charset, antes de qualquer recurso", () => {
      const comeco = marcas
        .slice(0, 4)
        .map(({ nome, atributos }) => [nome, Object.keys(atributos)]);
      assert.deepEqual(comeco, [
        ["html", ["lang"]],
        ["head", []],
        ["meta", ["charset"]],
        ["meta", ["http-equiv", "content"]],
      ]);
    });
  });

  describe(`recursos do ${arquivo}`, () => {
    it("todo arquivo citado é da própria página", () => {
      const enderecos = marcas
        // O canonical é a única exceção: o navegador não o carrega. O valor é conferido abaixo.
        .filter(({ nome, atributos }) => nome !== "a" && atributos["rel"] !== "canonical")
        .flatMap(({ atributos }) => [atributos["src"], atributos["href"]])
        .filter((endereco) => endereco !== undefined);
      // Controle: a leitura enxerga a folha, a fonte e o ícone.
      const lidos = enderecos.map((endereco) => new URL(endereco, aberta).pathname);
      for (const esperado of ["/css/site.css", "/fontes/literata.woff2", "/favicon.svg"]) {
        assert.ok(lidos.includes(esperado), `${esperado} não foi encontrado no HTML`);
      }
      const deFora = enderecos.filter((endereco) => acharArquivo(endereco, aberta) === null);
      assert.deepEqual(deFora, []);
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

    it("cita os ícones e o manifesto, cada um com o tamanho que tem", () => {
      const citados = marcas
        .filter(
          ({ nome, atributos }) => nome === "link" && /icon|manifest/.test(atributos["rel"] ?? ""),
        )
        .map(({ atributos: { rel, href = "", sizes } }) => {
          return [rel, new URL(href, aberta).pathname, sizes];
        });
      assert.deepEqual(citados, [
        ["icon", "/favicon.ico", "16x16 32x32 48x48"],
        ["icon", "/favicon.svg", undefined],
        ["apple-touch-icon", "/apple-touch-icon.png", undefined],
        ["manifest", "/site.webmanifest", undefined],
      ]);
    });
  });

  describe(`links do ${arquivo}`, () => {
    const links = marcas.filter(({ nome }) => nome === "a").map(({ atributos }) => atributos);
    const paraFora = links.filter(({ href }) => href !== inicio);

    it("só levam ao começo da página, ao repositório, ao guia do comando ou à página da ANPD", () => {
      const daAnpd = paraFora.filter(({ href }) => href === ENDERECO_DA_ANPD);
      const doGuia = paraFora.filter(
        ({ href }) => href === `${REPOSITORIO}/blob/main/${GUIA_DO_COMANDO}`,
      );
      const doRepositorio = paraFora.filter(
        ({ href }) => href === REPOSITORIO || href === `${REPOSITORIO}/blob/main/LICENSE`,
      );
      assert.equal(daAnpd.length + doGuia.length + doRepositorio.length, paraFora.length);
      // O mesmo endereço do texto de apoio, e só em quem o mostra.
      assert.equal(daAnpd.length, arquivo === "404.html" ? 0 : 1);
      assert.equal(doGuia.length, arquivo === "404.html" ? 0 : 1);
      // O nome no cabeçalho e um botão: o da página de erro ou o de recarregar, da falha.
      assert.equal(links.length - paraFora.length, 2);
      assert.equal(paraFora.length, arquivo === "404.html" ? 2 : 6);
    });

    it("os que saem abrem em nova aba e avisam disso ao leitor de tela", () => {
      for (const { target, rel } of paraFora) {
        assert.deepEqual({ target, rel }, { target: "_blank", rel: "noopener" });
      }
      // O Prettier pode quebrar a linha dentro da marca.
      const avisos = html.match(
        /<span class="oculto-visual"\s*>&nbsp;\(abre em nova aba\)<\/span\s*>/g,
      );
      assert.equal(avisos?.length, paraFora.length);
    });
  });
}

describe("site.css", () => {
  it("todo arquivo citado é da própria página", () => {
    const enderecos = [...css.matchAll(/url\("?([^")]+)"?\)/g)].map(
      ([, endereco = ""]) => endereco,
    );
    assert.ok(enderecos.includes("../img/planilha.svg"), "a leitura não achou o desenho do cartão");
    const folha = new URL("/css/site.css", SITE);
    const deFora = enderecos.filter((endereco) => acharArquivo(endereco, folha) === null);
    assert.deepEqual(deFora, []);
    assert.doesNotMatch(css, /@import/);
  });
});

describe("404.html", () => {
  it("não usa script e fica fora das buscas", () => {
    assert.deepEqual(
      ERRO.marcas.filter(({ nome }) => nome === "script"),
      [],
    );
    const robos = ERRO.marcas.filter(({ atributos }) => atributos["name"] === "robots");
    assert.deepEqual(
      robos.map(({ atributos }) => atributos["content"]),
      ["noindex"],
    );
  });
});

describe("canonical", () => {
  for (const [pagina, esperados] of /** @type {const} */ ([
    [COMECO, [["link", `${ORIGEM}/`]]],
    // Ela aparece em qualquer endereço, e nenhum deles é o dela.
    [ERRO, []],
  ])) {
    it(`o ${pagina.arquivo} tem ${esperados.length}`, () => {
      const lidos = pagina.marcas
        .filter(({ atributos }) => atributos["rel"] === "canonical")
        .map(({ nome, atributos }) => [nome, atributos["href"]]);
      assert.deepEqual(lidos, esperados);
    });
  }
});

describe("ícones", () => {
  it("o favicon.ico tem os três tamanhos anunciados", () => {
    assert.deepEqual(lerIco(lerCitado("/favicon.ico", COMECO.aberta)), ["16x16", "32x32", "48x48"]);
  });

  it("o do iPhone tem 180 px e nenhuma transparência, que sairia preta", () => {
    assert.deepEqual(lerPng(lerCitado("/apple-touch-icon.png", COMECO.aberta)), {
      tamanho: "180x180",
      transparente: false,
    });
  });

  it("os do manifesto têm o tamanho anunciado, e só o recortável é um quadrado cheio", () => {
    const endereco = new URL("/site.webmanifest", SITE);
    const manifesto = JSON.parse(lerCitado(endereco.href, endereco).toString("utf8"));
    /** @type {{ src: string, sizes: string, type: string, purpose?: string }[]} */
    const icones = manifesto.icons;
    const lidos = icones.map(({ src, sizes, type, purpose = "any" }) => {
      const { tamanho, transparente } = lerPng(lerCitado(src, endereco));
      assert.deepEqual([sizes, type], [tamanho, "image/png"]);
      return [purpose, tamanho, transparente];
    });
    assert.deepEqual(lidos, [
      ["any", "192x192", true],
      ["any", "512x512", true],
      ["maskable", "512x512", false],
    ]);
    // Sem internet a página não abre: ela não se oferece como aplicativo instalado.
    assert.equal(manifesto.display, "browser");
    assert.equal(new URL(manifesto.start_url, endereco).pathname, "/");
  });
});

describe("Quando usar", () => {
  it("diz as três situações, e na última, que há apoio para o formulário da ANPD", () => {
    const secao = COMECO.html.match(/<h2[^>]*>Quando usar<\/h2>\s*<ul>([\s\S]*?)<\/ul>/)?.[1] ?? "";
    const itens = [...secao.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(([, item = ""]) =>
      item.replaceAll(/\s+/g, " ").trim(),
    );
    assert.deepEqual(itens, [
      "<b>Antes de enviar</b> uma planilha a um colega ou fornecedor.",
      "<b>Antes de publicar</b> ou guardar uma planilha.",
      "<b>Depois de um envio errado,</b> para saber quantas pessoas estavam nele e o que responder no formulário da ANPD sobre os dados.",
    ]);
  });
});

describe("Para quem usa o terminal", () => {
  const secao =
    COMECO.html.match(/<section class="bloco terminal trilho">([\s\S]*?)<\/section>/)?.[1] ?? "";

  it("mostra três comandos que a linha de comando aceita, cada um para o seu uso", () => {
    const usos = [
      ...secao.matchAll(/<b>([^<]+)<\/b>[\s\S]*?<pre><code>npx rastrodado ([^<]+)<\/code>/g),
    ].map(([, uso = "", argumentos = ""]) => {
      const opcoes = lerOpcoes(argumentos.split(" "));
      assert.ok(!("erro" in opcoes), `${argumentos} não é aceito`);
      const { acao, caminhos, historico, json } = opcoes;
      return { uso, acao, caminhos, historico, json };
    });
    const analise = { acao: "analisar", historico: false, json: false };
    assert.deepEqual(usos, [
      { ...analise, uso: "Uma pasta inteira", caminhos: ["planilhas/"] },
      { ...analise, uso: "O histórico do Git", caminhos: ["."], historico: true },
      { ...analise, uso: "Um script ou um hook", caminhos: ["planilhas/"], json: true },
    ]);
  });

  it("pede a mesma versão do Node que o pacote exige", () => {
    const pacote = JSON.parse(readFileSync(new URL("../package.json", PUBLIC), "utf8"));
    const versao = secao.match(/Precisa do Node (\d+) ou mais novo/)?.[1];
    assert.equal(`>=${versao}`, pacote.engines.node);
  });

  it("leva a um guia que existe no repositório", () => {
    assert.ok(existsSync(new URL(`../${GUIA_DO_COMANDO}`, PUBLIC)));
  });
});

describe("o que chega ao navegador", () => {
  it("não vem de nenhum pacote: o package.json só tem ferramentas de desenvolvimento", () => {
    const pacote = JSON.parse(readFileSync(new URL("../package.json", PUBLIC), "utf8"));
    const listas = Object.keys(pacote).filter((chave) => /dependencies$/i.test(chave));
    assert.deepEqual(listas, ["devDependencies"]);
  });
});

describe("link compartilhado", () => {
  /** @type {Record<string, string | undefined>} */
  const dados = Object.fromEntries(
    COMECO.marcas
      .filter(({ nome }) => nome === "meta")
      .map(({ atributos }) => [atributos["property"] ?? atributos["name"], atributos["content"]]),
  );

  it("mostra o título e a descrição da própria página", () => {
    const titulo = COMECO.html.match(/<title>([^<]+)<\/title>/)?.[1];
    assert.equal(titulo, "Rastrodado: encontre CPF, e-mail e telefone em planilhas");
    assert.equal(dados["og:title"], titulo);
    assert.ok(dados["description"]?.startsWith("Veja em quais colunas"));
    assert.equal(dados["og:description"], dados["description"]);
  });

  it("leva ao endereço público", () => {
    assert.equal(dados["og:url"], `${ORIGEM}/`);
  });

  it("mostra a imagem social, com o tamanho anunciado e uma descrição", () => {
    assert.equal(dados["og:image"], `${ORIGEM}/img/social.png`);
    const { tamanho } = lerPng(lerCitado("/img/social.png", COMECO.aberta));
    assert.equal(tamanho, "1280x640");
    assert.equal(`${dados["og:image:width"]}x${dados["og:image:height"]}`, tamanho);
    assert.match(dados["og:image:alt"] ?? "", /^Sua planilha tem dados de quantas pessoas\?/);
    assert.equal(dados["twitter:card"], "summary_large_image");
  });
});
