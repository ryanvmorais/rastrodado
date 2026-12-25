/**
 * @file Testes do `scripts/conferir-hospedagem.mjs`, que compara a página no ar com `public/`.
 *
 * Nada sai desta máquina (RNF-05 da spec 005). A conferência recebe uma plataforma de mentira, que
 * responde a partir da `public/` do repositório como a de verdade. Sem defeito, tudo passa: é o
 * controle. Cada caso estraga uma resposta só e espera exatamente um problema. A linha de comando
 * roda num processo filho, com os pedidos desviados para um servidor em 127.0.0.1.
 */

// @ts-check

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { copyFileSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, relative, sep } from "node:path";
import { text } from "node:stream/consumers";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { conferir, conferirComEspera, montarTabela } from "../scripts/conferir-hospedagem.mjs";
import { lerCabecalhos } from "../scripts/hospedagem.mjs";
import { criarPastaTemporaria } from "./ajudas/repositorio-temporario.js";

/** @import { AddressInfo } from "node:net" */
/** @import { Resultado, Site, Verificacao } from "../scripts/conferir-hospedagem.mjs" */

// ---------------------------------------------------------------------------
// A PLATAFORMA DE MENTIRA
// ---------------------------------------------------------------------------

const PUBLIC = fileURLToPath(new URL("../public/", import.meta.url));
const SCRIPT = fileURLToPath(new URL("../scripts/conferir-hospedagem.mjs", import.meta.url));

// O `.invalid` nunca resolve: um pedido que escapasse daqui falharia.
const ORIGEM = "https://pagina.invalid";
const INEXISTENTE = "/conferencia/nao/existe";

// Listados aqui, e não pela função que a conferência usa: um arquivo que ela deixasse de pedir
// reprova o controle.
const CONTEUDOS = new Map(
  readdirSync(PUBLIC, { recursive: true, withFileTypes: true })
    .filter((item) => item.isFile() && item.name !== "_headers")
    .map((item) => join(item.parentPath, item.name))
    .map((caminho) => [relative(PUBLIC, caminho).replaceAll(sep, "/"), readFileSync(caminho)]),
);
const CABECALHOS = lerCabecalhos(readFileSync(join(PUBLIC, "_headers"), "utf8"));

/** @type {Record<string, string>} */
const TIPOS = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/vnd.microsoft.icon",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
  ".xml": "application/xml",
};

/**
 * @typedef {object} Montada Uma resposta antes de sair, que um defeito pode mudar.
 * @property {number} status O status.
 * @property {Headers} cabecalhos Os cabeçalhos.
 * @property {Buffer} corpo O corpo.
 */

/** @typedef {(resposta: Montada) => void} Mudanca */
/** @typedef {(resposta: Montada, endereco: string) => void} Defeito */

/**
 * Lê um arquivo de `public/`.
 *
 * @param {string} arquivo O caminho a partir da pasta.
 * @returns {Buffer} Uma cópia dos bytes, que o defeito pode mudar.
 */
const ler = (arquivo) => {
  const conteudo = CONTEUDOS.get(arquivo);
  assert.ok(conteudo, `${arquivo} não está em public/`);
  return Buffer.from(conteudo);
};

/**
 * Responde como a plataforma, sem defeito.
 *
 * @param {string} endereco O endereço completo.
 * @returns {Montada} A resposta.
 */
const responder = (endereco) => {
  const { protocol, host, pathname } = new URL(endereco);
  const corpo = Buffer.alloc(0);
  if (protocol === "http:") {
    const cabecalhos = new Headers({ Location: `https://${host}${pathname}` });
    return { status: 301, cabecalhos, corpo };
  }
  const cabecalhos = new Headers([...CABECALHOS]);
  // Os dois avisam a plataforma de uma falha de rede. São declarados, e a conferência os aceita.
  cabecalhos.set("NEL", '{"report_to":"cf-nel","max_age":604800}');
  cabecalhos.set("Report-To", '{"group":"cf-nel","endpoints":[{"url":"https://a.invalid"}]}');
  if (pathname === "/index.html" || pathname === "/404.html") {
    cabecalhos.set("Location", pathname === "/index.html" ? "/" : "/404");
    return { status: 307, cabecalhos, corpo };
  }
  const pedido = { "/": "index.html", "/404": "404.html" }[pathname] ?? pathname.slice(1);
  const existe = CONTEUDOS.has(pedido);
  const arquivo = existe ? pedido : "404.html";
  cabecalhos.set("Cache-Control", "public, max-age=0, must-revalidate");
  cabecalhos.set("Content-Type", TIPOS[extname(arquivo)] ?? "");
  return { status: existe ? 200 : 404, cabecalhos, corpo: ler(arquivo) };
};

/**
 * Monta o site que a conferência recebe.
 *
 * @param {Defeito} [defeito] Muda a resposta antes de ela sair; sem ele, está tudo certo.
 * @returns {{ site: Site, pedidos: string[] }} O site e os endereços que forem pedidos a ele.
 */
const montarSite = (defeito = () => {}) => {
  /** @type {string[]} */
  const pedidos = [];
  /** @type {Site["buscar"]} */
  const buscar = async (endereco) => {
    pedidos.push(endereco);
    const resposta = responder(endereco);
    defeito(resposta, endereco);
    const { status, cabecalhos, corpo } = resposta;
    return new Response(new Uint8Array(corpo), { status, headers: cabecalhos });
  };
  return { site: { origem: ORIGEM, pasta: PUBLIC, buscar }, pedidos };
};

/**
 * Estraga a resposta de um endereço só.
 *
 * @param {string} endereco O endereço completo.
 * @param {Mudanca} mudar O que estragar.
 * @returns {Defeito} O defeito.
 */
const em = (endereco, mudar) => (resposta, pedido) => {
  if (pedido === endereco) mudar(resposta);
};

/**
 * Monta a mudança que troca um cabeçalho.
 *
 * @param {string} nome O nome.
 * @param {string} valor O valor novo.
 * @returns {Mudanca} A mudança.
 */
const trocar =
  (nome, valor) =>
  ({ cabecalhos }) =>
    cabecalhos.set(nome, valor);

/**
 * Monta a mudança que tira um cabeçalho.
 *
 * @param {string} nome O nome.
 * @returns {Mudanca} A mudança.
 */
const tirar =
  (nome) =>
  ({ cabecalhos }) =>
    cabecalhos.delete(nome);

/**
 * Monta a mudança que troca o status.
 *
 * @param {number} status O status novo.
 * @returns {Mudanca} A mudança.
 */
const comStatus = (status) => (resposta) => {
  resposta.status = status;
};

/**
 * Monta a mudança que põe um texto antes e outro depois do corpo.
 *
 * @param {string} antes O texto do começo.
 * @param {string} [depois=""] O texto do fim.
 * @returns {Mudanca} A mudança.
 */
const cercar =
  (antes, depois = "") =>
  (resposta) => {
    resposta.corpo = Buffer.concat([Buffer.from(antes), resposta.corpo, Buffer.from(depois)]);
  };

/**
 * Monta a mudança que falha, como um pedido sem resposta.
 *
 * @param {Error} erro O que o pedido lança.
 * @returns {Mudanca} A mudança.
 */
const falhar = (erro) => () => {
  throw erro;
};

// O bloco que a plataforma pode pôr no começo do robots.txt, no formato dela.
const FIM_DO_BLOCO = "# END Cloudflare Managed Content\n\n";
const BLOCO = `# BEGIN Cloudflare Managed content\n\nUser-agent: *\nAllow: /\n\n${FIM_DO_BLOCO}`;

/**
 * Junta os problemas das verificações que reprovaram.
 *
 * @param {Verificacao[]} verificacoes As verificações.
 * @returns {Record<string, string[]>} Os problemas de cada uma, pelo nome.
 */
const reprovadas = (verificacoes) =>
  Object.fromEntries(
    verificacoes
      .filter(({ problemas }) => problemas.length > 0)
      .map(({ nome, problemas }) => [nome, problemas]),
  );

// ---------------------------------------------------------------------------
// A CONFERÊNCIA
// ---------------------------------------------------------------------------

describe("conferir, com a página certa", () => {
  it("passa, e pede cada arquivo e cada caso à parte uma vez", async () => {
    const { site, pedidos } = montarSite();
    assert.deepEqual(await conferir(site), [
      { nome: "Cada arquivo", pedidos: CONTEUDOS.size, problemas: [] },
      { nome: "Endereço com .html", pedidos: 2, problemas: [] },
      { nome: "Página de erro", pedidos: 1, problemas: [] },
      { nome: "_headers não é servido", pedidos: 1, problemas: [] },
      { nome: "http:// vai para https://", pedidos: 1, problemas: [] },
    ]);
    const comuns = [...CONTEUDOS.keys()].filter((arquivo) => !arquivo.endsWith(".html"));
    assert.ok(comuns.includes("js/motor/digitos.js"));
    assert.deepEqual(
      pedidos.sort(),
      [
        ...["", "404", ...comuns].map((caminho) => `${ORIGEM}/${caminho}`),
        `${ORIGEM}/index.html`,
        `${ORIGEM}/404.html`,
        ORIGEM + INEXISTENTE,
        `${ORIGEM}/_headers`,
        "http://pagina.invalid/",
      ].sort(),
    );
  });

  it("passa com e sem o charset=utf-8 no tipo", async () => {
    const { site } = montarSite(({ cabecalhos }) => {
      const [tipo = ""] = cabecalhos.get("Content-Type")?.split(";") ?? [];
      if (tipo !== "") cabecalhos.set("Content-Type", tipo);
    });
    assert.deepEqual(reprovadas(await conferir(site)), {});
  });

  it("passa com o bloco da plataforma no começo do robots.txt", async () => {
    const { site } = montarSite(em(`${ORIGEM}/robots.txt`, cercar(BLOCO)));
    assert.deepEqual(reprovadas(await conferir(site)), {});
  });
});

describe("conferir, com um defeito", () => {
  const CSS = ler("css/site.css").length;
  const ROBOTS = ler("robots.txt").length;
  const ERRO = ler("404.html").length;
  const PROIBIR = "Disallow: /\n";
  const DEPOIS = FIM_DO_BLOCO + PROIBIR;

  // O caso, o endereço, a mudança na resposta certa e o único problema esperado.
  /** @type {Record<string, [caso: string, caminho: string, mudar: Mudanca, problema: string][]>} */
  const casos = {
    "Cada arquivo": [
      [
        "um byte trocado",
        "/css/site.css",
        ({ corpo }) => corpo.write("#", corpo.length - 1),
        `corpo diferente (${CSS} bytes, esperados ${CSS})`,
      ],
      ["outro status", "/favicon.svg", comStatus(203), "status 203, esperado 200"],
      [
        "um cabeçalho a menos",
        "/",
        tirar("X-Content-Type-Options"),
        "falta X-Content-Type-Options",
      ],
      [
        "um cabeçalho repetido",
        "/",
        ({ cabecalhos }) => cabecalhos.append("X-Content-Type-Options", "nosniff"),
        "X-Content-Type-Options diferente: nosniff, nosniff",
      ],
      [
        "um cache longo",
        "/js/motor/digitos.js",
        trocar("Cache-Control", "public, max-age=14400"),
        "Cache-Control diferente: public, max-age=14400",
      ],
      ["nenhum cache declarado", "/404", tirar("Cache-Control"), "falta Cache-Control"],
      [
        "um tipo que o navegador recusa",
        "/js/motor/digitos.js",
        trocar("Content-Type", "application/octet-stream"),
        "Content-Type diferente: application/octet-stream",
      ],
      [
        "outro charset",
        "/",
        trocar("Content-Type", "text/html; charset=iso-8859-1"),
        "Content-Type diferente: text/html; charset=iso-8859-1",
      ],
      ["nenhum tipo", "/site.webmanifest", tirar("Content-Type"), "Content-Type diferente: nenhum"],
      [
        "o robots.txt mudado depois do bloco",
        "/robots.txt",
        cercar(BLOCO, PROIBIR),
        `corpo diferente (${ROBOTS + PROIBIR.length} bytes, esperados ${ROBOTS})`,
      ],
      [
        "o robots.txt mudado depois de um segundo fim de bloco",
        "/robots.txt",
        cercar(BLOCO, DEPOIS),
        `corpo diferente (${ROBOTS + DEPOIS.length} bytes, esperados ${ROBOTS})`,
      ],
      [
        "o bloco da plataforma em outro arquivo",
        "/css/site.css",
        cercar(BLOCO),
        `corpo diferente (${BLOCO.length + CSS} bytes, esperados ${CSS})`,
      ],
      ["um cookie", "/", trocar("Set-Cookie", "a=segredo"), "traz Set-Cookie"],
      [
        "um Speculation-Rules",
        "/",
        trocar("Speculation-Rules", '"/cdn-cgi/speculation"'),
        "traz Speculation-Rules",
      ],
      ["um Link", "/", trocar("Link", "<https://a.invalid>; rel=preconnect"), "traz Link"],
      [
        "uma conexão recusada",
        "/sitemap.xml",
        falhar(new TypeError("fetch failed", { cause: new Error("connect ECONNREFUSED") })),
        "não respondeu (connect ECONNREFUSED)",
      ],
      [
        "um pedido que passa do tempo limite",
        "/sitemap.xml",
        falhar(new DOMException("tempo esgotado", "TimeoutError")),
        "não respondeu (tempo esgotado)",
      ],
    ],
    "Endereço com .html": [
      ["a página ali mesmo", "/index.html", comStatus(200), "status 200, sem redirecionar"],
      ["um erro com destino", "/404.html", comStatus(400), "status 400, sem redirecionar"],
      ["nenhum destino", "/404.html", tirar("Location"), "status 307, sem redirecionar"],
      ["outra página", "/404.html", trocar("Location", "/"), "redireciona para /"],
      [
        "outra origem",
        "/404.html",
        trocar("Location", "https://a.invalid/404"),
        "redireciona para https://a.invalid/404",
      ],
      [
        "um destino malformado",
        "/404.html",
        trocar("Location", "https://["),
        "redireciona para https://[",
      ],
    ],
    "Página de erro": [
      ["o status 200", INEXISTENTE, comStatus(200), "status 200, esperado 404"],
      [
        "outra página de erro",
        INEXISTENTE,
        cercar("", "<script></script>"),
        `corpo diferente (${ERRO + "<script></script>".length} bytes, esperados ${ERRO})`,
      ],
      [
        "um cabeçalho a menos",
        INEXISTENTE,
        tirar("Content-Security-Policy"),
        "falta Content-Security-Policy",
      ],
      [
        "outro tipo",
        INEXISTENTE,
        trocar("Content-Type", "text/plain"),
        "Content-Type diferente: text/plain",
      ],
      ["um cookie", INEXISTENTE, trocar("Set-Cookie", "a=segredo"), "traz Set-Cookie"],
    ],
    "_headers não é servido": [
      ["o arquivo servido", "/_headers", comStatus(200), "status 200, esperado 404"],
    ],
  };

  for (const [verificacao, lista] of Object.entries(casos)) {
    for (const [caso, caminho, mudar, problema] of lista) {
      it(`${verificacao}: acusa ${caso}, e só isso`, async () => {
        const { site } = montarSite(em(ORIGEM + caminho, mudar));
        assert.deepEqual(reprovadas(await conferir(site)), {
          [verificacao]: [`${ORIGEM}${caminho}: ${problema}`],
        });
      });
    }
  }

  for (const [caso, mudar, problema] of /** @type {[string, Mudanca, string][]} */ ([
    ["a página sem HTTPS", comStatus(200), "status 200, sem redirecionar"],
    ["o destino sem HTTPS", trocar("Location", "/"), "redireciona para /"],
    [
      "outra origem",
      trocar("Location", "https://a.invalid/"),
      "redireciona para https://a.invalid/",
    ],
  ])) {
    it(`http://: acusa ${caso}, e só isso`, async () => {
      const { site } = montarSite(em("http://pagina.invalid/", mudar));
      assert.deepEqual(reprovadas(await conferir(site)), {
        "http:// vai para https://": [`http://pagina.invalid/: ${problema}`],
      });
    });
  }

  it("numa resposta com vários, acusa todos", async () => {
    const { site } = montarSite(
      em(`${ORIGEM}/`, (resposta) => {
        resposta.status = 500;
        resposta.corpo = Buffer.alloc(0);
        resposta.cabecalhos = new Headers({ "Set-Cookie": "a=segredo" });
      }),
    );
    assert.deepEqual(reprovadas(await conferir(site)), {
      "Cada arquivo": [
        "status 500, esperado 200",
        `corpo diferente (0 bytes, esperados ${ler("index.html").length})`,
        "Content-Type diferente: nenhum",
        "falta Content-Security-Policy",
        "falta Strict-Transport-Security",
        "falta X-Content-Type-Options",
        "falta Referrer-Policy",
        "falta Permissions-Policy",
        "falta Cross-Origin-Resource-Policy",
        "falta Cache-Control",
        "traz Set-Cookie",
      ].map((problema) => `${ORIGEM}/: ${problema}`),
    });
  });

  it("recusa um arquivo de tipo desconhecido, antes de pedir qualquer coisa", async (t) => {
    const { pasta } = criarPastaTemporaria(t);
    writeFileSync(join(pasta, "_headers"), "/*\n  X-Um: a\n");
    writeFileSync(join(pasta, "404.html"), "");
    writeFileSync(join(pasta, "foto.avif"), "");
    const { site, pedidos } = montarSite();
    await assert.rejects(conferir({ ...site, pasta }), { message: "tipo desconhecido: foto.avif" });
    assert.deepEqual(pedidos, []);
  });
});

// ---------------------------------------------------------------------------
// A REPETIÇÃO
// ---------------------------------------------------------------------------

describe("conferirComEspera", () => {
  /**
   * Confere uma página que serve uma folha antiga nas primeiras tentativas.
   *
   * @param {number} antigas Em quantas tentativas ela vem antiga.
   * @returns {Promise<{ resultado: Resultado, pausas: number[], avisos: string[] }>} O resultado,
   *   as pausas pedidas e os avisos.
   */
  const conferirComAntigas = async (antigas) => {
    /** @type {number[]} */
    const pausas = [];
    /** @type {string[]} */
    const avisos = [];
    const { site } = montarSite(
      em(`${ORIGEM}/css/site.css`, (resposta) => {
        if (pausas.length < antigas) resposta.corpo = Buffer.from("antiga");
      }),
    );
    const resultado = await conferirComEspera(site, {
      esperar: async (ms) => pausas.push(ms),
      avisar: (texto) => avisos.push(texto),
    });
    return { resultado, pausas, avisos };
  };

  it("com a página certa, passa na primeira, sem pausa nem aviso", async () => {
    const { resultado, pausas, avisos } = await conferirComAntigas(0);
    assert.deepEqual([resultado.ok, resultado.tentativa], [true, 1]);
    assert.deepEqual([pausas, avisos], [[], []]);
  });

  it("com a versão anterior na primeira, passa na segunda e avisa o que falhou", async () => {
    const { resultado, pausas, avisos } = await conferirComAntigas(1);
    assert.deepEqual([resultado.ok, resultado.tentativa], [true, 2]);
    assert.deepEqual(reprovadas(resultado.verificacoes), {});
    assert.deepEqual(pausas, [30_000]);
    assert.equal(avisos.length, 1);
    assert.match(avisos[0] ?? "", /^Falhou na tentativa 1 de 4\.$/m);
    assert.match(avisos[0] ?? "", /\/css\/site\.css: corpo diferente \(6 bytes, /);
    assert.match(avisos[0] ?? "", /^De novo em 30 s\.$/m);
  });

  it("com o defeito em todas, reprova na quarta", async () => {
    const { resultado, pausas, avisos } = await conferirComAntigas(Infinity);
    assert.deepEqual([resultado.ok, resultado.tentativa], [false, 4]);
    assert.deepEqual(Object.keys(reprovadas(resultado.verificacoes)), ["Cada arquivo"]);
    assert.deepEqual(pausas, [30_000, 30_000, 30_000]);
    assert.equal(avisos.length, 3);
  });
});

// ---------------------------------------------------------------------------
// A SAÍDA
// ---------------------------------------------------------------------------

describe("montarTabela", () => {
  it("tem uma linha por verificação, e o que veio do servidor não abre outra coluna", () => {
    const verificacoes = [
      { nome: "Uma", pedidos: 2, problemas: [] },
      { nome: "Outra", pedidos: 3, problemas: ["a | b", "c \\| d"] },
    ];
    assert.equal(
      montarTabela({ ok: false, tentativa: 4, verificacoes }),
      [
        "## Conferência da hospedagem",
        "",
        "Falhou na tentativa 4 de 4.",
        "",
        "| Verificação | Pedidos | Resultado |",
        "| --- | --- | --- |",
        "| Uma | 2 | ok |",
        "| Outra | 3 | a \\| b<br>c \\\\\\| d |",
      ].join("\n"),
    );
  });
});

describe("pnpm hospedagem:conferir", () => {
  /**
   * Roda o script como o deploy o roda, com os pedidos desviados para um servidor local e a pausa
   * de 30 s zerada.
   *
   * @param {Defeito} [defeito] O que estragar.
   * @param {string} [resumo=""] O arquivo do resumo do run, se há.
   * @returns {Promise<{ codigo: number, saida: string, erros: string, pedidos: string[] }>} O
   *   código de saída, o que foi escrito e os endereços pedidos.
   */
  const rodar = async (defeito = () => {}, resumo = "") => {
    /** @type {string[]} */
    const pedidos = [];
    const servidor = createServer((pedido, resposta) => {
      const endereco = decodeURIComponent((pedido.url ?? "").slice(1));
      pedidos.push(endereco);
      const montada = responder(endereco);
      defeito(montada, endereco);
      resposta.setHeaders(montada.cabecalhos).writeHead(montada.status).end(montada.corpo);
    });
    servidor.listen(0, "127.0.0.1");
    await once(servidor, "listening");
    const { port } = /** @type {AddressInfo} */ (servidor.address());

    // Sem o `redirect: "manual"`, o `fetch` seguiria o redirecionamento até o endereço público.
    const desvio = `
      const { fetch, setTimeout } = globalThis;
      globalThis.fetch = (endereco, opcoes) => {
        if (opcoes.redirect !== "manual") throw new Error("pedido que segue redirecionamento");
        if (!(opcoes.signal instanceof AbortSignal)) throw new Error("pedido sem tempo limite");
        return fetch("http://127.0.0.1:${port}/" + encodeURIComponent(endereco), opcoes);
      };
      globalThis.setTimeout = (funcao, ms, ...resto) =>
        setTimeout(funcao, ms === 30_000 ? 0 : ms, ...resto);
    `;
    const filho = spawn(
      process.execPath,
      ["--import", `data:text/javascript,${encodeURIComponent(desvio)}`, SCRIPT],
      { env: { ...process.env, GITHUB_STEP_SUMMARY: resumo } },
    );
    try {
      const [saida, erros, [codigo]] = await Promise.all([
        text(filho.stdout),
        text(filho.stderr),
        once(filho, "close"),
      ]);
      return { codigo, saida, erros, pedidos };
    } finally {
      servidor.closeAllConnections();
      servidor.close();
    }
  };

  it("confere o endereço do wrangler.json contra public/ e sai com 0", async () => {
    const { codigo, saida, erros, pedidos } = await rodar();
    assert.equal(erros, "");
    assert.equal(
      saida,
      [
        "## Conferência da hospedagem",
        "",
        "Passou na tentativa 1 de 4.",
        "",
        "| Verificação | Pedidos | Resultado |",
        "| --- | --- | --- |",
        `| Cada arquivo | ${CONTEUDOS.size} | ok |`,
        "| Endereço com .html | 2 | ok |",
        "| Página de erro | 1 | ok |",
        "| _headers não é servido | 1 | ok |",
        "| http:// vai para https:// | 1 | ok |",
        "",
      ].join("\n"),
    );
    assert.equal(codigo, 0);
    assert.deepEqual(
      [...new Set(pedidos.map((endereco) => new URL(endereco).host))],
      ["rastrodado.ryanmorais.com.br"],
    );
  });

  it("num Node sem o import.meta.main, sai com 1 e diz a versão que falta", async (t) => {
    // Uma cópia que pergunta por uma propriedade que nenhum Node tem, como o antigo faria.
    const { pasta } = criarPastaTemporaria(t);
    const copia = join(pasta, "conferir-hospedagem.mjs");
    const texto = readFileSync(SCRIPT, "utf8");
    assert.match(texto, /import\.meta\.main\b/);
    writeFileSync(copia, texto.replaceAll("import.meta.main", "import.meta.inexistente"));
    copyFileSync(join(dirname(SCRIPT), "hospedagem.mjs"), join(pasta, "hospedagem.mjs"));
    const filho = spawn(process.execPath, [copia]);
    const [saida, erros, [codigo]] = await Promise.all([
      text(filho.stdout),
      text(filho.stderr),
      once(filho, "close"),
    ]);
    assert.equal(codigo, 1);
    assert.equal(saida, "");
    assert.match(erros, /^Error: A conferência precisa do Node 26 ou mais novo$/m);
  });

  it("com um defeito que persiste, sai com 1 e põe só a última tabela no resumo", async (t) => {
    const resumo = join(criarPastaTemporaria(t).pasta, "resumo.md");
    writeFileSync(resumo, "o que já estava\n");
    const { codigo, saida, erros } = await rodar((resposta, endereco) => {
      if (endereco.endsWith("/_headers")) resposta.status = 200;
    }, resumo);
    assert.equal(erros, "");
    assert.equal(codigo, 1);
    assert.deepEqual(saida.match(/^Falhou na tentativa . de 4\.$/gm), [
      "Falhou na tentativa 1 de 4.",
      "Falhou na tentativa 2 de 4.",
      "Falhou na tentativa 3 de 4.",
      "Falhou na tentativa 4 de 4.",
    ]);
    const ultima = saida.slice(saida.lastIndexOf("## Conferência"));
    assert.match(ultima, /\/_headers: status 200, esperado 404 \|$/m);
    assert.equal(readFileSync(resumo, "utf8"), `o que já estava\n${ultima}`);
  });
});
