/**
 * @file Serve a pasta `public/` neste computador, para usar a página a partir de um clone e para os
 * testes nos navegadores; é o script `servir` do `package.json`.
 *
 * O navegador não carrega módulos de um arquivo aberto pelo disco, e por isso a página precisa de
 * um servidor (ADR-9 da spec 004). Este atende só a própria máquina e não serve para publicar, mas
 * manda os cabeçalhos da hospedagem: o que eles quebrariam no ar quebra aqui primeiro (ADR-3 da
 * spec 005).
 */

// @ts-check

import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { ARQUIVO_DE_CABECALHOS, lerCabecalhos } from "./hospedagem.mjs";

/** @import { Server } from "node:http" */
/** @import { AddressInfo } from "node:net" */

const PUBLIC = fileURLToPath(new URL("../public", import.meta.url));
const PAGINA_DE_ERRO = join(PUBLIC, "404.html");
const CABECALHOS = join(PUBLIC, ARQUIVO_DE_CABECALHOS);

// Só esta máquina: em `0.0.0.0`, qualquer aparelho da rede abriria a página.
const ENDERECO = "127.0.0.1";
const PORTA = 8000;

/** @type {Record<string, string>} */
const TIPOS = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".woff2": "font/woff2",
  ".xml": "application/xml",
};

/**
 * Acha o arquivo de um pedido.
 *
 * @param {string} pedido O endereço pedido, como veio.
 * @returns {string | null} O caminho no disco; `null` se ele sai da pasta, está malformado ou é o
 *   `_headers`, que a hospedagem não serve.
 */
const acharArquivo = (pedido) => {
  try {
    // Decodificado antes de conferir: `%2e%2e%5c` também sobe de pasta.
    const caminho = decodeURIComponent(new URL(pedido, "http://servidor.invalid").pathname);
    const arquivo = join(PUBLIC, caminho.endsWith("/") ? `${caminho}index.html` : caminho);
    return arquivo.startsWith(PUBLIC + sep) && arquivo !== CABECALHOS ? arquivo : null;
  } catch {
    return null;
  }
};

/**
 * Lê um arquivo, se ele existe.
 *
 * @param {string | null} arquivo O caminho no disco.
 * @returns {Promise<Buffer | null>} O conteúdo; `null` se não há arquivo ali.
 */
const lerSeExiste = async (arquivo) => {
  if (arquivo === null) return null;
  try {
    return await readFile(arquivo);
  } catch {
    // Não existe ou é uma pasta: para quem pediu, dá no mesmo.
    return null;
  }
};

/**
 * Começa a servir a pasta `public/`.
 *
 * @param {number} [porta=PORTA] A porta; com `0`, o sistema escolhe uma livre.
 * @returns {Promise<{ endereco: string, servidor: Server }>} O endereço da página e o servidor, que
 *   quem chamou fecha.
 * @throws {Error} Se a porta está ocupada ou não é uma porta.
 */
export const servir = async (porta = PORTA) => {
  const servidor = createServer(async (pedido, resposta) => {
    // Lidos a cada pedido e sem cache: recarregar mostra tudo como está agora.
    resposta.setHeaders(lerCabecalhos(await readFile(CABECALHOS, "utf8")));
    resposta.setHeader("Cache-Control", "no-store");
    const arquivo = acharArquivo(pedido.url ?? "/");
    const conteudo = await lerSeExiste(arquivo);
    if (arquivo === null || conteudo === null) {
      resposta.writeHead(404, { "Content-Type": TIPOS[".html"] });
      resposta.end(await readFile(PAGINA_DE_ERRO));
      return;
    }
    resposta.writeHead(200, {
      "Content-Type": TIPOS[extname(arquivo).toLowerCase()] ?? "application/octet-stream",
    });
    resposta.end(conteudo);
  });

  servidor.listen(porta, ENDERECO);
  // Um erro ao abrir a porta sai por aqui.
  await once(servidor, "listening");
  const { port } = /** @type {AddressInfo} */ (servidor.address());
  return { endereco: `http://${ENDERECO}:${port}/`, servidor };
};

if (import.meta.main) {
  const [, , pedida] = process.argv;
  try {
    const { endereco } = await servir(pedida === undefined ? PORTA : Number(pedida));
    console.log(`A página está em ${endereco} (Ctrl+C encerra)`);
  } catch (erro) {
    const motivo = erro instanceof Error ? erro.message : String(erro);
    console.error(`O servidor não abriu: ${motivo}\nPara usar outra porta: pnpm servir 8001`);
    process.exitCode = 1;
  }
}
