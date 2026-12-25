/**
 * @file Ajuda dos testes nos navegadores: abre um servidor que responde o que o teste mandar, para
 * fazer o papel de outro site ou da página com outra política.
 */

// @ts-check

import { once } from "node:events";
import { createServer } from "node:http";

/** @import { RequestListener } from "node:http" */
/** @import { AddressInfo } from "node:net" */
/** @import { TestContext } from "node:test" */

/**
 * Abre um servidor nesta máquina, que fecha com o teste.
 *
 * @param {TestContext} t O teste.
 * @param {RequestListener} atender O que ele responde.
 * @returns {Promise<string>} O endereço, com a barra do fim.
 */
export const abrirServidor = async (t, atender) => {
  const servidor = createServer(atender);
  servidor.listen(0, "127.0.0.1");
  await once(servidor, "listening");
  t.after(() => servidor.close());
  const { port } = /** @type {AddressInfo} */ (servidor.address());
  return `http://127.0.0.1:${port}/`;
};
