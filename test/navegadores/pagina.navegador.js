/**
 * @file A página no Chromium, no Firefox e no WebKit, servida pelo `scripts/servir.mjs`.
 *
 * Confere o que só o navegador mostra: a CSP em vigor, a recusa de aparecer dentro de outro site,
 * as fontes, a mensagem para quem está sem JavaScript ou num navegador antigo, a acessibilidade e
 * as larguras.
 *
 * O nome não termina em `.test.js` de propósito: `pnpm test` não pede navegador instalado. Este
 * arquivo roda com `pnpm test:navegadores`.
 */

// @ts-check

import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, before, describe, it } from "node:test";

import { servir } from "../../scripts/servir.mjs";
import { NAVEGADORES } from "../ajudas/abrir-navegador.js";
import { abrirServidor } from "../ajudas/abrir-servidor.js";

/** @import { Server } from "node:http" */
/** @import { Browser, BrowserContextOptions, Page } from "playwright" */

const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

const COMECO = "Encontre CPFs, e-mails e telefones na sua planilha e saiba de quantas pessoas são";
const SEM_SUPORTE = "A página não funciona neste navegador";
const NAO_ENCONTRADA = "Página não encontrada";

// Não existe, e tem pastas: um caminho relativo da página de erro não acharia nada a partir daqui.
const ENDERECO_ERRADO = "pasta/que/nao-existe";

/** @type {("light" | "dark")[]} */
const TEMAS = ["light", "dark"];

// A menor que a página atende, as duas do desenho e as vizinhas de cada quebra do leiaute.
const LARGURAS = [360, 390, 719, 720, 899, 900, 1280, 1440];

// Onde a página aberta guarda o que a CSP recusou, para o teste ler.
const RECUSAS = "recusasDaCsp";

/**
 * Lê o que a CSP recusou desde que a página começou a abrir. O evento é usado no lugar do console
 * porque o Firefox não conta ali as recusas.
 *
 * @param {Page} pagina A página aberta.
 * @returns {Promise<string[]>} A diretiva de cada recusa.
 */
const lerRecusas = (pagina) => pagina.evaluate((nome) => Reflect.get(globalThis, nome), RECUSAS);

/**
 * Lê as cores que o navegador calculou para as partes da mensagem.
 *
 * @param {Page} pagina A página, com a mensagem à vista.
 * @returns {Promise<string[]>} O fundo e o texto da página e da faixa, e a linha do rodapé.
 */
const lerCores = async (pagina) => {
  const corpo = pagina.locator("body");
  const faixa = pagina.locator("#sem-suporte");
  const rodape = pagina.locator("footer");
  /** @type {[import("playwright").Locator, string][]} */
  const partes = [
    [corpo, "background-color"],
    [corpo, "color"],
    [faixa, "background-color"],
    [faixa, "color"],
    [rodape, "border-top-color"],
  ];
  return Promise.all(
    partes.map(([parte, propriedade]) =>
      parte.evaluate((no, nome) => getComputedStyle(no).getPropertyValue(nome), propriedade),
    ),
  );
};

for (const { nome, motor } of NAVEGADORES) {
  describe(`a página no ${nome}`, () => {
    /** @type {Server} */
    let servidor;
    /** @type {string} */
    let endereco;
    /** @type {Browser} */
    let navegador;

    before(async () => {
      ({ servidor, endereco } = await servir(0));
      navegador = await motor.launch();
    });

    after(async () => {
      await navegador?.close();
      servidor?.close();
    });

    /**
     * Abre a página numa sessão nova, que fecha com o teste.
     *
     * @param {import("node:test").TestContext} t O teste.
     * @param {BrowserContextOptions} [opcoes] O tema, a largura e o JavaScript.
     * @param {(pagina: Page) => Promise<unknown>} [preparar] O que fazer antes de abrir.
     * @param {string} [caminho] O que abrir, a partir da raiz; sem ele, o começo da página.
     * @returns {Promise<{ pagina: Page, pedidos: string[], erros: string[] }>} A página, os
     *   endereços pedidos e os erros que o navegador escreveu.
     */
    const abrir = async (t, opcoes = {}, preparar = async () => {}, caminho = "") => {
      const sessao = await navegador.newContext(opcoes);
      t.after(() => sessao.close());
      const pagina = await sessao.newPage();
      /** @type {string[]} */
      const pedidos = [];
      /** @type {string[]} */
      const erros = [];
      pagina.on("request", (pedido) => pedidos.push(pedido.url()));
      pagina.on("pageerror", (erro) => erros.push(erro.message));
      pagina.on("console", (msg) => {
        if (msg.type() === "error" || msg.type() === "warning") erros.push(msg.text());
      });
      await pagina.addInitScript((nome) => {
        /** @type {string[]} */
        const recusas = [];
        Reflect.set(globalThis, nome, recusas);
        document.addEventListener("securitypolicyviolation", (evento) => {
          recusas.push(evento.effectiveDirective);
        });
      }, RECUSAS);
      await preparar(pagina);
      await pagina.goto(endereco + caminho);
      return { pagina, pedidos, erros };
    };

    /**
     * Tira do navegador um recurso de que a página precisa, antes de ela abrir.
     *
     * @param {Page} pagina A página.
     * @returns {Promise<unknown>} Quando o recurso não existe mais.
     */
    const semDescompactacao = (pagina) =>
      pagina.addInitScript(() => Reflect.deleteProperty(globalThis, "DecompressionStream"));

    /**
     * Confere o título à vista, que diz qual das duas partes a página mostra.
     *
     * @param {Page} pagina A página aberta.
     * @param {string} titulo O título esperado.
     * @returns {Promise<void>} Quando ele foi conferido.
     */
    const conferirTitulo = async (pagina, titulo) => {
      const vistos = await pagina.locator("h1:visible").allInnerTexts();
      assert.deepEqual(vistos, [titulo]);
    };

    it("mostra o começo, só com arquivos da própria página e sem nenhum erro", async (t) => {
      const { pagina, pedidos, erros } = await abrir(t);
      await conferirTitulo(pagina, COMECO);
      const fontes = await pagina.evaluate(async () => {
        await document.fonts.ready;
        return [...document.fonts].map((f) => `${f.family.replaceAll('"', "")}: ${f.status}`);
      });
      assert.deepEqual(fontes.sort(), ["Literata: loaded", "Source Sans 3: loaded"]);
      // O `blob:` é o do worker, feito pela própria página.
      assert.deepEqual(
        pedidos.filter((pedido) => !pedido.replace(/^blob:/, "").startsWith(endereco)),
        [],
      );
      // Controle: os pedidos foram mesmo anotados.
      assert.ok(pedidos.includes(`${endereco}css/site.css`));
      assert.deepEqual(erros, []);
      assert.deepEqual(await lerRecusas(pagina), []);
    });

    it("a CSP barra uma conexão, e a recusa é anotada", async (t) => {
      const { pagina, pedidos } = await abrir(t);
      const saiu = await pagina.evaluate(async () => {
        // Duas: a política da `<meta>` e a do cabeçalho valem juntas, e cada uma avisa da sua.
        /** @type {Promise<void>} */
        const recusas = new Promise((resolve) => {
          let faltam = 2;
          document.addEventListener("securitypolicyviolation", () => {
            faltam--;
            if (faltam === 0) resolve();
          });
        });
        // Com uma só, o teste falha na contagem em vez de esperar para sempre.
        const prazo = new Promise((resolve) => setTimeout(resolve, 5_000));
        const chegou = await fetch("/favicon.svg?tentativa").then(
          () => true,
          () => false,
        );
        // Se a conexão passou, não há recusa a esperar.
        if (!chegou) await Promise.race([recusas, prazo]);
        return chegou;
      });
      assert.equal(saiu, false);
      assert.deepEqual(await lerRecusas(pagina), ["connect-src", "connect-src"]);
      // Pelo endereço, e não pela quantidade: os workers ainda podem estar carregando.
      assert.deepEqual(
        pedidos.filter((pedido) => pedido.endsWith("?tentativa")),
        [],
      );
    });

    it("outro site não consegue mostrar a página dentro dele", async (t) => {
      // Um servidor só deste teste: um pedido atrasado de outro entraria na conta.
      const daPagina = await servir(0);
      t.after(() => daPagina.servidor.close());
      /** @type {string[]} */
      const pedidos = [];
      daPagina.servidor.on("request", ({ url = "" }) => pedidos.push(url));
      // O controle: a mesma página, sem o `frame-ancestors`.
      const semProtecao = await abrirServidor(t, async (pedido, resposta) => {
        // Os outros arquivos são os mesmos: quem os entrega é o servidor da página.
        if (pedido.url !== "/") {
          daPagina.servidor.emit("request", pedido, resposta);
          return;
        }
        const original = await fetch(daPagina.endereco);
        const politica = original.headers.get("Content-Security-Policy") ?? "";
        resposta.setHeader("Content-Type", "text/html; charset=utf-8");
        resposta.setHeader(
          "Content-Security-Policy",
          politica.replace("; frame-ancestors 'none'", ""),
        );
        resposta.end(await original.text());
      });
      // Outra porta já é outra origem. Outro nome derruba a aba do Firefox do Playwright.
      const outroSite = await abrirServidor(t, (pedido, resposta) => {
        const alvo = pedido.url === "/sem-protecao" ? semProtecao : daPagina.endereco;
        resposta.setHeader("Content-Type", "text/html; charset=utf-8");
        resposta.end(`<!doctype html><title>Outro site</title><iframe src="${alvo}"></iframe>`);
      });
      const sessao = await navegador.newContext();
      t.after(() => sessao.close());
      const pagina = await sessao.newPage();

      // Recusada, a página é pedida, mas não chega a pedir a folha nem os módulos dela, que o
      // evento de carga espera. O quadro não é consultado: no Firefox, a consulta nunca responde.
      await pagina.goto(outroSite);
      assert.deepEqual(pedidos, ["/"]);

      await pagina.goto(`${outroSite}sem-protecao`);
      await pagina.frameLocator("iframe").getByRole("heading", { name: COMECO }).waitFor();
      assert.ok(pedidos.includes("/css/site.css"));
    });

    it("com o JavaScript desligado, diz que não funciona ali e onde funciona", async (t) => {
      const { pagina } = await abrir(t, { javaScriptEnabled: false });
      await conferirTitulo(pagina, SEM_SUPORTE);
      assert.ok(await pagina.getByText("Funciona no Chrome 123").isVisible());
      // O link da tela da falha e o da ANPD esperam escondidos no HTML, e aqui nenhum script os
      // tira dali.
      for (const link of ["#recarregar", "#link-da-anpd"]) {
        assert.equal(await pagina.locator(link).count(), 1);
        assert.equal(await pagina.locator(link).isVisible(), false, link);
      }
    });

    it("sem um recurso de que precisa, mostra a mesma mensagem", async (t) => {
      const { pagina } = await abrir(t, {}, semDescompactacao);
      await conferirTitulo(pagina, SEM_SUPORTE);
    });

    for (const javaScriptEnabled of [true, false]) {
      const comOuSem = javaScriptEnabled ? "com" : "sem";
      it(`um endereço errado mostra a página de erro, ${comOuSem} JavaScript`, async (t) => {
        const { pagina, pedidos } = await abrir(
          t,
          { javaScriptEnabled },
          undefined,
          ENDERECO_ERRADO,
        );
        await conferirTitulo(pagina, NAO_ENCONTRADA);
        assert.equal(await pagina.title(), "Página não encontrada | Rastrodado");
        // A folha e o desenho chegaram, e só da própria página.
        const faixa = pagina.locator(".faixa");
        assert.equal(
          await faixa.evaluate((no) => getComputedStyle(no).color),
          "rgb(255, 255, 255)",
        );
        const largura = await pagina
          .locator(".marca img")
          .evaluate((no) => /** @type {HTMLImageElement} */ (no).naturalWidth);
        assert.ok(largura > 0);
        assert.deepEqual(
          pedidos.filter((pedido) => !pedido.startsWith(endereco)),
          [],
        );
        await pagina.getByRole("link", { name: "Ir para a análise de planilhas" }).click();
        await pagina.waitForURL(endereco);
        await conferirTitulo(pagina, javaScriptEnabled ? COMECO : SEM_SUPORTE);
      });
    }

    it("a página de erro abre sem nenhum erro da CSP", async (t) => {
      // Pelo arquivo, que responde 200: o Chromium escreve como erro todo endereço com 404.
      const { pagina, erros } = await abrir(t, {}, undefined, "404.html");
      await conferirTitulo(pagina, NAO_ENCONTRADA);
      assert.deepEqual(erros, []);
      assert.deepEqual(await lerRecusas(pagina), []);
    });

    it("o botão da página de erro continua legível com o mouse em cima", async (t) => {
      const { pagina } = await abrir(t, {}, undefined, ENDERECO_ERRADO);
      const botao = pagina.locator("a.button");
      await botao.hover();
      const cor = await botao.evaluate((no) => getComputedStyle(no).color);
      assert.equal(cor, "rgb(58, 33, 117)");
    });

    for (const tema of TEMAS) {
      it(`num navegador sem light-dark(), a mensagem tem as mesmas cores (${tema})`, async (t) => {
        const novo = await abrir(t, { colorScheme: tema }, semDescompactacao);
        // O navegador antigo descarta a função que não conhece: um nome que não existe tem o mesmo
        // efeito.
        const antigo = await abrir(t, { colorScheme: tema }, async (pagina) => {
          await pagina.addInitScript(() => {
            CSS.supports = () => false;
          });
          await pagina.route("**/*.css", async (rota) => {
            const resposta = await rota.fetch();
            const folha = await resposta.text();
            await rota.fulfill({ response: resposta, body: folha.replaceAll("light-dark(", "x(") });
          });
        });
        await conferirTitulo(antigo.pagina, SEM_SUPORTE);
        const cores = await lerCores(antigo.pagina);
        assert.deepEqual(cores, await lerCores(novo.pagina));
        // As cores do desenho, para as duas não errarem juntas.
        assert.deepEqual(
          cores.slice(0, 3),
          tema === "light"
            ? ["rgb(255, 255, 255)", "rgb(29, 24, 48)", "rgb(75, 46, 145)"]
            : ["rgb(19, 16, 28)", "rgb(240, 237, 248)", "rgb(51, 32, 106)"],
        );
      });

      for (const [parte, preparar, caminho] of /** @type {const} */ ([
        ["o começo", async () => {}, ""],
        ["a mensagem", semDescompactacao, ""],
        ["a página de erro", async () => {}, ENDERECO_ERRADO],
      ])) {
        it(`o axe não acha falha: ${parte} (${tema})`, async (t) => {
          const { pagina } = await abrir(
            t,
            { colorScheme: tema },
            async (nova) => {
              await preparar(nova);
              await nova.addInitScript({ path: AXE });
            },
            caminho,
          );
          for (const width of [390, 1280]) {
            await pagina.setViewportSize({ width, height: 800 });
            const { falhas, conferidas } = await pagina.evaluate(async () => {
              const { axe } = /** @type {{ axe: typeof import("axe-core") }} */ (
                /** @type {unknown} */ (globalThis)
              );
              const { violations, passes } = await axe.run();
              return {
                falhas: violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`),
                conferidas: passes.map(({ id }) => id),
              };
            });
            assert.deepEqual(falhas, [], `a ${width} px`);
            // Controle: o axe mediu mesmo o contraste.
            assert.ok(conferidas.includes("color-contrast"));
          }
        });
      }
    }

    it("a tabela do começo cabe no quadro também no zoom de 400%", async (t) => {
      const { pagina } = await abrir(t);
      // O zoom de 400% numa tela de 1280 px deixa 320; em 360, a letra volta para o lado do nome.
      for (const [width, direcao] of /** @type {const} */ ([
        [320, "column"],
        [359, "column"],
        [360, "row"],
      ])) {
        await pagina.setViewportSize({ width, height: 800 });
        const { sobra, ...visto } = await pagina.locator(".exemplo .painel").evaluate((quadro) => {
          const tabela = quadro.querySelector("table");
          const coluna = quadro.querySelector("tbody .coluna");
          if (tabela === null || coluna === null) throw new Error("O começo está sem a tabela");
          const { paddingRight, borderRightWidth } = getComputedStyle(quadro);
          const dentro =
            quadro.getBoundingClientRect().right -
            parseFloat(paddingRight) -
            parseFloat(borderRightWidth);
          return {
            sobra: tabela.getBoundingClientRect().right - dentro,
            direcao: getComputedStyle(coluna).flexDirection,
          };
        });
        assert.ok(sobra < 1, `a ${width} px, passa ${sobra.toFixed(1)} px`);
        assert.deepEqual(visto, { direcao }, `a ${width} px`);
      }
    });

    for (const [parte, caminho] of [
      ["o começo", ""],
      ["a página de erro", ENDERECO_ERRADO],
    ]) {
      it(`não rola para o lado em nenhuma largura: ${parte}`, async (t) => {
        const { pagina } = await abrir(t, {}, undefined, caminho);
        for (const width of LARGURAS) {
          await pagina.setViewportSize({ width, height: 800 });
          // O `overflow-x: clip` do corpo esconderia a sobra: cada elemento é medido.
          const sobras = await pagina.evaluate(() =>
            [...document.querySelectorAll("body *")]
              .filter((no) => !no.closest(".oculto-visual"))
              .filter(
                (no) => no.getBoundingClientRect().right > document.documentElement.clientWidth,
              )
              .map((no) => no.outerHTML.slice(0, 80)),
          );
          assert.deepEqual(sobras, [], `a ${width} px`);
        }
      });
    }
  });
}
