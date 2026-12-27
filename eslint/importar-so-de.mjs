/**
 * @file Regra local do ESLint: os imports de um arquivo ficam dentro de uma pasta.
 *
 * Uma expressão regular sobre o texto do import não serve, porque não sabe onde o arquivo está:
 * `../a.js` é certo numa subpasta do motor e errado na raiz dele. A regra resolve o endereço como
 * o navegador o resolve e confere se o resultado continua na pasta.
 *
 * Opções: `{ raiz: "<pasta>", modulos: ["node:<nome>"] }`. A raiz é relativa à pasta do
 * `eslint.config.mjs`; `modulos` são os de fora dela que o arquivo também pode importar.
 */

// @ts-check

import { join, sep } from "node:path";
import { pathToFileURL } from "node:url";

// Só o que começa assim é caminho relativo. O resto é pacote, `node:`, endereço completo ou caminho
// a partir da raiz do site, que o Node procuraria na raiz do disco.
const RELATIVO = /^\.{1,2}\//;

/**
 * O nó da origem de um import, tirado dos tipos do ESLint: o pacote dos tipos da árvore vem só
 * por dentro dele, e o pnpm não o deixa importar daqui.
 *
 * @typedef {import("eslint").Rule.RuleListener} Visitantes
 * @typedef {Parameters<NonNullable<Visitantes["ImportExpression"]>>[0]["source"]} Origem
 */

/**
 * Lê o texto fixo de uma origem de import.
 *
 * @param {Origem} no O nó da origem.
 * @returns {string | undefined} O texto, ou `undefined` se ele só existe ao rodar.
 */
const textoFixo = (no) => {
  if (no.type === "Literal" && typeof no.value === "string") return no.value;
  if (no.type === "TemplateLiteral" && no.expressions.length === 0) {
    return no.quasis[0]?.value.cooked ?? undefined;
  }
  return undefined;
};

/** @type {import("eslint").Rule.RuleModule} */
export default {
  meta: {
    type: "problem",
    docs: { description: "Recusa import que sai de uma pasta" },
    schema: [
      {
        type: "object",
        properties: {
          raiz: { type: "string", minLength: 1 },
          modulos: { type: "array", items: { type: "string" }, uniqueItems: true },
        },
        required: ["raiz"],
        additionalProperties: false,
      },
    ],
    messages: {
      fora: 'Importe só módulos de {{raiz}}/, por caminho relativo: "{{origem}}" não é um deles.',
      foraDaLista:
        "Importe só módulos do repositório, por caminho relativo, e {{modulos}}: " +
        '"{{origem}}" não é um deles.',
      semTextoFixo:
        "Escreva a origem do import() como texto fixo: montada ao rodar, ela pode apontar para " +
        "fora de {{raiz}}/.",
    },
  },

  create(context) {
    const { raiz, modulos = [] } = context.options[0];
    const arquivo = pathToFileURL(context.filename);
    // Com a barra no fim, a pasta vizinha de nome parecido (`motor-antigo/`) não passa por ela.
    const pasta = pathToFileURL(join(context.cwd, raiz) + sep).href;

    /**
     * Confere a origem de um import, de um `import()` ou de um reexport.
     *
     * @param {{ source?: Origem | null }} no O nó; sem origem num `export` que não é
     *   reexport.
     * @returns {void}
     */
    const conferir = ({ source }) => {
      if (!source) return;
      const origem = textoFixo(source);
      if (origem === undefined) {
        context.report({ node: source, messageId: "semTextoFixo", data: { raiz } });
        return;
      }
      // A classe URL desfaz o que uma comparação de texto não vê, como `%2e%2e` no lugar de `..`.
      if (RELATIVO.test(origem) && new URL(origem, arquivo).href.startsWith(pasta)) return;
      if (modulos.includes(origem)) return;
      const messageId = modulos.length === 0 ? "fora" : "foraDaLista";
      const data = { raiz, origem, modulos: modulos.join(", ") };
      context.report({ node: source, messageId, data });
    };

    return {
      ImportDeclaration: conferir,
      ImportExpression: conferir,
      ExportAllDeclaration: conferir,
      ExportNamedDeclaration: conferir,
    };
  },
};
