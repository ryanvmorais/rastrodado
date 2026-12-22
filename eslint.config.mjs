/**
 * @file Configuração flat do ESLint.
 *
 * O Prettier cuida do estilo; o preset recomendado do ESLint 10 não traz regra de formatação, e
 * não há o que desligar.
 */

// @ts-check

import js from "@eslint/js";
import globals from "globals";

export default [
  {
    // O ESLint já ignora `node_modules/`; a cobertura é gerada.
    ignores: ["coverage/"],
  },
  js.configs.recommended,
  {
    // Tudo o que roda no Node: testes, scripts e as próprias configurações. O código de `public/`
    // roda no navegador e fica de fora: lá, `process` é um nome desconhecido.
    files: ["**/*.js", "**/*.mjs"],
    ignores: ["public/**"],
    languageOptions: {
      globals: globals.node,
    },
  },
];
