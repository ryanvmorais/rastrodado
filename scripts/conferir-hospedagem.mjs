/**
 * @file Compara a página que está no ar com a pasta `public/` deste clone; é o script
 * `hospedagem:conferir` do `package.json`.
 *
 * A hospedagem fica entre o repositório e quem abre a página: uma configuração dela pode pôr um
 * script no HTML, reescrever um arquivo ou deixar de mandar um cabeçalho, e nenhum teste veria
 * isso. Aqui, cada arquivo é pedido ao endereço público e comparado byte a byte (ADR-6 da spec
 * 005). Só usa módulos do Node: roda no deploy e num clone sem instalar nada.
 *
 * A tabela sai no terminal e, no GitHub Actions, também no resumo do run. O código de saída é 1 se
 * algo continua diferente depois das novas tentativas.
 */

// @ts-check

import { appendFileSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  ARQUIVO_DE_CABECALHOS,
  arquivosServidos,
  enderecoDe,
  lerCabecalhos,
  origemPublica,
} from "./hospedagem.mjs";

/**
 * @typedef {object} Site O que conferir, e contra o quê.
 * @property {string} origem A origem pública, sem a barra do fim.
 * @property {string} pasta A pasta `public/`.
 * @property {(endereco: string) => Promise<Response>} buscar Faz um pedido, sem seguir
 *   redirecionamento.
 */

/**
 * @typedef {object} Caso Um pedido e o que a resposta tem de ser.
 * @property {string} endereco O endereço completo.
 * @property {(resposta: Response, corpo: Buffer) => string[]} comparar Diz o que veio diferente;
 *   vazia se a resposta é a esperada.
 */

/**
 * @typedef {object} Verificacao Uma linha da tabela.
 * @property {string} nome O que ela confere.
 * @property {number} pedidos Quantos pedidos fez.
 * @property {string[]} problemas O que veio diferente, com o endereço na frente; vazia se passou.
 */

/**
 * @typedef {object} Resultado
 * @property {Verificacao[]} verificacoes As da última tentativa.
 * @property {boolean} ok Se todas passaram.
 * @property {number} tentativa Em que tentativa saiu o resultado, a partir de 1.
 */

const RAIZ = fileURLToPath(new URL("../", import.meta.url));

// O que a plataforma manda em cada extensão, lido no `wrangler dev`. O servidor local difere no
// `.ico`, e o navegador aceita os dois.
/** @type {Record<string, string>} */
const TIPOS = {
  ".css": "text/css",
  ".html": "text/html",
  ".ico": "image/vnd.microsoft.icon",
  ".js": "text/javascript",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
  ".xml": "application/xml",
};

// O padrão da plataforma: o navegador pergunta se o arquivo mudou antes de reusar a cópia, e não
// mistura versões (RF-04).
const CACHE = "public, max-age=0, must-revalidate";

// Um cookie marcaria quem visita; os outros dois fazem o navegador pedir o que a página não pede.
// O `NEL` e o `Report-To` passam: a documentação os declara (ADR-9).
const PROIBIDOS = ["Set-Cookie", "Speculation-Rules", "Link"];

// Com subpastas: a página de erro vale em qualquer nível.
const CAMINHO_INEXISTENTE = "/conferencia/nao/existe";

// A última linha do bloco que a plataforma pode pôr no começo do `robots.txt`.
const FIM_DO_BLOCO = "# END Cloudflare Managed Content";

// Sem limite, uma conexão que abre e não responde prenderia o deploy.
const TEMPO_LIMITE_MS = 30_000;

// Logo depois do deploy, um ponto da rede ainda pode servir a versão anterior.
const TENTATIVAS = 4;
const PAUSA_MS = 30_000;

// ---------------------------------------------------------------------------
// COMPARAÇÕES
// Cada uma devolve a lista do que veio diferente, vazia se a resposta é a esperada.
// ---------------------------------------------------------------------------

/**
 * Compara o status.
 *
 * @param {Response} resposta A resposta.
 * @param {number} esperado O status certo.
 * @returns {string[]} O problema, se há.
 */
const compararStatus = (resposta, esperado) =>
  resposta.status === esperado ? [] : [`status ${resposta.status}, esperado ${esperado}`];

/**
 * Compara o corpo, byte a byte.
 *
 * @param {Buffer} corpo O corpo recebido, já descomprimido.
 * @param {Buffer} esperado O arquivo de `public/`.
 * @returns {string[]} O problema, se há.
 */
const compararCorpo = (corpo, esperado) =>
  corpo.equals(esperado)
    ? []
    : [`corpo diferente (${corpo.length} bytes, esperados ${esperado.length})`];

/**
 * Compara cabeçalhos pelo valor exato. O que chega duas vezes vem com os valores unidos por
 * vírgula, e por isso também reprova.
 *
 * @param {Response} resposta A resposta.
 * @param {Map<string, string>} esperados O valor de cada cabeçalho.
 * @returns {string[]} Um problema por cabeçalho que faltou ou veio com outro valor.
 */
const compararCabecalhos = (resposta, esperados) =>
  [...esperados].flatMap(([nome, valor]) => {
    const recebido = resposta.headers.get(nome);
    if (recebido === valor) return [];
    return [recebido === null ? `falta ${nome}` : `${nome} diferente: ${recebido}`];
  });

/**
 * Compara o tipo do conteúdo. A plataforma manda uns com `charset=utf-8` e outros sem; qualquer
 * outro `charset` reprova.
 *
 * @param {Response} resposta A resposta.
 * @param {string} arquivo O arquivo de `public/`.
 * @returns {string[]} O problema, se há.
 */
const compararTipo = (resposta, arquivo) => {
  const recebido = resposta.headers.get("Content-Type") ?? "nenhum";
  return recebido.replace(/; ?charset=utf-8$/i, "") === TIPOS[extname(arquivo)]
    ? []
    : [`Content-Type diferente: ${recebido}`];
};

/**
 * Confere se a resposta redireciona para um endereço.
 *
 * @param {Response} resposta A resposta.
 * @param {string} pedido O endereço pedido: um `Location` relativo parte dele.
 * @param {string} destino O endereço certo, completo.
 * @returns {string[]} O problema, se há.
 */
const compararDestino = (resposta, pedido, destino) => {
  const local = resposta.headers.get("Location");
  if (resposta.status < 300 || resposta.status > 399 || local === null) {
    return [`status ${resposta.status}, sem redirecionar`];
  }
  return URL.parse(local, pedido)?.href === destino ? [] : [`redireciona para ${local}`];
};

/**
 * Tira do `robots.txt` o bloco que a plataforma pode pôr no começo dele.
 *
 * @param {Buffer} corpo O arquivo como chegou.
 * @returns {Buffer} O que vem depois do bloco e das linhas vazias que o separam; sem bloco, o corpo
 *   intacto.
 */
const semBloco = (corpo) => {
  const texto = corpo.toString("utf8");
  const fim = texto.indexOf(FIM_DO_BLOCO);
  if (fim === -1) return corpo;
  return Buffer.from(texto.slice(fim + FIM_DO_BLOCO.length).replace(/^[\r\n]+/, ""));
};

// ---------------------------------------------------------------------------
// CONFERÊNCIA
// ---------------------------------------------------------------------------

/**
 * Faz um pedido e compara a resposta. A falha de conexão é um problema deste pedido, e não o fim da
 * conferência: a tabela mostra tudo de uma vez.
 *
 * @param {Site["buscar"]} buscar Faz o pedido.
 * @param {Caso} caso O pedido e a comparação.
 * @returns {Promise<string[]>} Os problemas, com o endereço na frente.
 */
const conferirCaso = async (buscar, { endereco, comparar }) => {
  /** @type {Response} */
  let resposta;
  /** @type {Buffer} */
  let corpo;
  try {
    resposta = await buscar(endereco);
    corpo = Buffer.from(await resposta.arrayBuffer());
  } catch (erro) {
    // O `fetch` só diz "fetch failed"; o motivo, como a conexão recusada, vem na causa.
    const causa = erro instanceof Error && erro.cause instanceof Error ? erro.cause : erro;
    return [`${endereco}: não respondeu (${causa instanceof Error ? causa.message : causa})`];
  }
  return [
    ...comparar(resposta, corpo),
    // Só o nome: o valor de um cookie não tem por que ir ao log do deploy, que é público.
    ...PROIBIDOS.filter((nome) => resposta.headers.has(nome)).map((nome) => `traz ${nome}`),
  ].map((problema) => `${endereco}: ${problema}`);
};

/**
 * Confere a página uma vez.
 *
 * @param {Site} site O que conferir, e contra o quê.
 * @returns {Promise<Verificacao[]>} As verificações, na ordem da tabela.
 * @throws {Error} Se o `_headers` tem erro ou se a pasta tem um arquivo de tipo desconhecido: sem
 *   isso, não há com o que comparar.
 */
export const conferir = async ({ origem, pasta, buscar }) => {
  // 1. O que o repositório manda servir.
  const cabecalhos = lerCabecalhos(readFileSync(join(pasta, ARQUIVO_DE_CABECALHOS), "utf8"));
  const paginaDeErro = readFileSync(join(pasta, "404.html"));
  const arquivos = arquivosServidos(pasta);
  const desconhecido = arquivos.find((arquivo) => !Object.hasOwn(TIPOS, extname(arquivo)));
  if (desconhecido !== undefined) throw new Error(`tipo desconhecido: ${desconhecido}`);
  const semHttps = `${origem.replace("https:", "http:")}/`;

  // 2. Cada pedido, com o que a resposta tem de ser.
  /** @type {[nome: string, casos: Caso[]][]} */
  const verificacoes = [
    [
      "Cada arquivo",
      arquivos.map((arquivo) => ({
        endereco: origem + enderecoDe(arquivo),
        comparar: (resposta, corpo) => [
          ...compararStatus(resposta, 200),
          ...compararCorpo(
            arquivo === "robots.txt" ? semBloco(corpo) : corpo,
            readFileSync(join(pasta, arquivo)),
          ),
          ...compararTipo(resposta, arquivo),
          ...compararCabecalhos(resposta, new Map([...cabecalhos, ["Cache-Control", CACHE]])),
        ],
      })),
    ],
    [
      "Endereço com .html",
      arquivos
        .filter((arquivo) => arquivo.endsWith(".html"))
        .map((arquivo) => ({
          endereco: `${origem}/${arquivo}`,
          comparar: (resposta) =>
            compararDestino(resposta, `${origem}/${arquivo}`, origem + enderecoDe(arquivo)),
        })),
    ],
    [
      "Página de erro",
      [
        {
          endereco: origem + CAMINHO_INEXISTENTE,
          comparar: (resposta, corpo) => [
            ...compararStatus(resposta, 404),
            ...compararCorpo(corpo, paginaDeErro),
            ...compararTipo(resposta, "404.html"),
            ...compararCabecalhos(resposta, cabecalhos),
          ],
        },
      ],
    ],
    [
      "_headers não é servido",
      [
        {
          endereco: `${origem}/${ARQUIVO_DE_CABECALHOS}`,
          comparar: (resposta) => compararStatus(resposta, 404),
        },
      ],
    ],
    [
      "http:// vai para https://",
      [
        {
          endereco: semHttps,
          comparar: (resposta) => compararDestino(resposta, semHttps, `${origem}/`),
        },
      ],
    ],
  ];

  // 3. Os pedidos. Os de uma verificação saem juntos: com a página fora do ar, a espera é a de um
  // tempo limite por verificação, e não a soma de todos.
  /** @type {Verificacao[]} */
  const feitas = [];
  for (const [nome, casos] of verificacoes) {
    const problemas = await Promise.all(casos.map((caso) => conferirCaso(buscar, caso)));
    feitas.push({ nome, pedidos: casos.length, problemas: problemas.flat() });
  }
  return feitas;
};

/**
 * Confere a página e, enquanto algo vem diferente, confere de novo depois de uma pausa: a versão
 * nova pode demorar a chegar a toda a rede, e um defeito de verdade falha em todas as tentativas.
 *
 * @param {Site} site O que conferir, e contra o quê.
 * @param {object} espera Como esperar e avisar.
 * @param {(ms: number) => Promise<unknown>} espera.esperar Faz a pausa.
 * @param {(texto: string) => void} espera.avisar Recebe a tabela de cada tentativa que se repete:
 *   se a seguinte passa, o que falhou só fica ali.
 * @returns {Promise<Resultado>} O resultado da última tentativa.
 * @throws {Error} O mesmo que o `conferir`: um erro no repositório não melhora com a espera.
 */
export const conferirComEspera = async (site, { esperar, avisar }) => {
  for (let tentativa = 1; ; tentativa += 1) {
    const verificacoes = await conferir(site);
    const ok = verificacoes.every(({ problemas }) => problemas.length === 0);
    const resultado = { verificacoes, ok, tentativa };
    if (ok || tentativa === TENTATIVAS) return resultado;
    avisar(`${montarTabela(resultado)}\n\nDe novo em ${PAUSA_MS / 1000} s.\n`);
    await esperar(PAUSA_MS);
  }
};

// ---------------------------------------------------------------------------
// SAÍDA
// ---------------------------------------------------------------------------

/**
 * Monta a tabela do resultado, em Markdown.
 *
 * @param {Resultado} resultado O que a conferência devolveu.
 * @returns {string} O título, a tentativa e uma linha por verificação.
 */
export const montarTabela = ({ verificacoes, ok, tentativa }) => {
  // O problema traz valores que o servidor mandou, e uma barra vertical abriria outra coluna. A
  // invertida vem antes, senão o escape dela estragaria o da outra.
  /** @param {string} texto */
  const celula = (texto) => texto.replaceAll("\\", "\\\\").replaceAll("|", "\\|");
  return [
    "## Conferência da hospedagem",
    "",
    `${ok ? "Passou" : "Falhou"} na tentativa ${tentativa} de ${TENTATIVAS}.`,
    "",
    "| Verificação | Pedidos | Resultado |",
    "| --- | --- | --- |",
    ...verificacoes.map(({ nome, pedidos, problemas }) => {
      const resultado = problemas.length === 0 ? "ok" : problemas.map(celula).join("<br>");
      return `| ${nome} | ${pedidos} | ${resultado} |`;
    }),
  ].join("\n");
};

// Num Node sem o `import.meta.main`, o script sairia com 0 sem conferir nada, e quem o rodou leria
// nisso que está tudo igual.
if (import.meta.main === undefined) {
  throw new Error("A conferência precisa do Node 26 ou mais novo");
}

if (import.meta.main) {
  const resultado = await conferirComEspera(
    {
      origem: origemPublica(JSON.parse(readFileSync(join(RAIZ, "wrangler.json"), "utf8"))),
      pasta: join(RAIZ, "public"),
      buscar: (endereco) =>
        fetch(endereco, { redirect: "manual", signal: AbortSignal.timeout(TEMPO_LIMITE_MS) }),
    },
    {
      esperar: (ms) => new Promise((resolver) => setTimeout(resolver, ms)),
      avisar: console.log,
    },
  );
  const tabela = montarTabela(resultado);
  console.log(tabela);
  const resumo = process.env["GITHUB_STEP_SUMMARY"];
  if (resumo) appendFileSync(resumo, `${tabela}\n`);
  process.exitCode = resultado.ok ? 0 : 1;
}
