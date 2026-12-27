/**
 * @file Configuração flat do ESLint.
 *
 * O Prettier cuida do estilo; o preset recomendado do ESLint 10 não traz regra de formatação, e
 * não há o que desligar.
 *
 * O código de `public/` leva as guardas de privacidade: nada de rede, de navegação, de
 * armazenamento, de console, de HTML montado de texto nem de código montado de texto. O motor, em
 * `public/js/motor/`, e os textos, em `public/js/textos/`, levam as mesmas e ainda ficam isolados
 * da tela e do Node. O comando, em `cli/`, só lê do disco: nada de rede, de gravação nem de
 * console, e só o `git.js` abre um processo, o do Git. As guardas pegam o uso direto, não o
 * disfarçado.
 */

// @ts-check

import js from "@eslint/js";
import globals from "globals";

import importarSoDe from "./eslint/importar-so-de.mjs";

// ---------------------------------------------------------------------------
// AS PASTAS
// ---------------------------------------------------------------------------

// Sem extensão: um `.mjs` em `public/` também leva as guardas.
const SITE = "public/**";

// Fica dentro do site e leva as guardas dele, mais as do isolamento.
const MOTOR = "public/js/motor/**";

// As frases do resultado. Rodam nos dois lugares, como o motor, e levam as mesmas guardas.
const TEXTOS = "public/js/textos/**";

// O único arquivo que cria um worker.
const LEITURA = "public/js/pagina/leitura.js";

// O comando. Roda só no Node, com guardas próprias.
const COMANDO = "cli/**";

// O único arquivo que abre um processo.
const GIT = "cli/git.js";

// ---------------------------------------------------------------------------
// O QUE O SITE NÃO USA
// Cada mensagem diz o motivo ou o que usar no lugar. As listas são constantes porque, no ESLint, o
// bloco mais específico substitui as opções de uma regra em vez de somá-las: o do motor e dos
// textos repete a lista do site e acrescenta a dele.
// ---------------------------------------------------------------------------

const MSG_REDE = "A planilha não sai do computador: o código do site não faz conexão de rede.";
const MSG_NAVEGACAO =
  "A CSP não impede a página de ir a outro endereço, e ele pode levar um dado: os links ficam no HTML.";
const MSG_WORKER =
  "Um worker carregado por endereço não segue a CSP da página: quem o cria é só o leitura.js.";
const MSG_ARMAZENAMENTO =
  "O site não guarda nada no navegador: o que foi lido da planilha vive só na memória da página.";
const MSG_CONSOLE = "O console guardaria o conteúdo da planilha: mostre na página o que importa.";
const MSG_HTML = "Monte a interface com createElement e textContent, nunca com HTML em texto.";
const MSG_SEM_TELA =
  "Este módulo roda igual no navegador e no Node: quem o chama cuida da tela e dos arquivos.";

/**
 * Dá a mesma mensagem a vários nomes.
 *
 * @param {string} message A mensagem do lint.
 * @param {string[]} nomes Os globais proibidos.
 * @returns {{ name: string, message: string }[]} Os itens da `no-restricted-globals`.
 */
const proibir = (message, nomes) => nomes.map((name) => ({ name, message }));

// O `leitura.js` fica com estas; o resto do site, com as de baixo.
const GLOBAIS_DA_LEITURA = [
  ...proibir(MSG_REDE, [
    "fetch",
    "XMLHttpRequest",
    "WebSocket",
    "WebTransport",
    "EventSource",
    "RTCPeerConnection",
    "importScripts",
  ]),
  ...proibir(MSG_NAVEGACAO, ["location", "history", "navigation", "open"]),
  ...proibir(MSG_ARMAZENAMENTO, [
    "localStorage",
    "sessionStorage",
    "indexedDB",
    "caches",
    "cookieStore",
  ]),
  // Aqui, e não na `no-console`: ela não vê `window.console.log()` nem `const { log } = console`.
  ...proibir(MSG_CONSOLE, ["console"]),
  ...proibir(MSG_WORKER, ["SharedWorker"]),
];

const GLOBAIS_DO_SITE = [...GLOBAIS_DA_LEITURA, ...proibir(MSG_WORKER, ["Worker"])];

// A do motor e a dos textos. Soltos, quase todos já seriam nomes desconhecidos ali; a lista pega
// também `globalThis.document` e o `navigator`, que existe no navegador e no Node.
const GLOBAIS_SEM_TELA = [
  ...GLOBAIS_DO_SITE,
  ...proibir(MSG_SEM_TELA, ["document", "window", "navigator", "process", "Buffer"]),
];

const PROPRIEDADES_DO_SITE = [
  { property: "sendBeacon", message: MSG_REDE },
  { object: "document", property: "location", message: MSG_NAVEGACAO },
  // Acionar um link ou enviar um formulário pelo código também leva a outro endereço.
  { property: "click", message: MSG_NAVEGACAO },
  { property: "submit", message: MSG_NAVEGACAO },
  { property: "requestSubmit", message: MSG_NAVEGACAO },
  { object: "document", property: "cookie", message: MSG_ARMAZENAMENTO },
  { property: "innerHTML", message: MSG_HTML },
  { property: "outerHTML", message: MSG_HTML },
  { property: "insertAdjacentHTML", message: MSG_HTML },
  { property: "setHTMLUnsafe", message: MSG_HTML },
  { property: "parseHTMLUnsafe", message: MSG_HTML },
  { property: "createContextualFragment", message: MSG_HTML },
  { property: "srcdoc", message: MSG_HTML },
  // Só no `document`: escrever num fluxo de dados também se chama `write`.
  { object: "document", property: "write", message: MSG_HTML },
  { object: "document", property: "writeln", message: MSG_HTML },
];

// As mesmas quatro propriedades do `document` quando ele vem do objeto global (`window.document`,
// `globalThis.document`): a `no-restricted-properties` compara só o nome solto.
const DOCUMENTO_PELO_GLOBAL = [
  {
    selector: "MemberExpression[object.property.name='document'][property.name='location']",
    message: MSG_NAVEGACAO,
  },
  {
    selector: "MemberExpression[object.property.name='document'][property.name='cookie']",
    message: MSG_ARMAZENAMENTO,
  },
  {
    selector: "MemberExpression[object.property.name='document'][property.name=/^write(ln)?$/]",
    message: MSG_HTML,
  },
];

// ---------------------------------------------------------------------------
// O QUE O COMANDO NÃO USA (RNF-01 das specs 007 e 008)
// ---------------------------------------------------------------------------

const MSG_REDE_DO_COMANDO = "A planilha não sai do computador: o comando não faz conexão de rede.";
const MSG_GRAVACAO = "O comando não grava nada: ele só lê do disco e escreve nas duas saídas.";
const MSG_CONSOLE_DO_COMANDO =
  "Escreva pela `saida` ou pelo `erro` que o `executar` recebe: o console contorna as duas.";
const MSG_MODULO =
  "Importe no começo do arquivo: um módulo carregado de outro jeito escapa do lint.";

const MSG_PROCESSO =
  'O comando só roda o Git: spawn("git", …), escrito assim e sem um interpretador de comandos.';

// O que o comando usa do `node:fs`: nenhuma destas grava, desde que o `open` abra só para leitura.
const FUNCOES_DO_DISCO = ["close", "fstat", "lstat", "open", "read", "readdir", "realpath", "stat"];

const GLOBAIS_DO_COMANDO = [
  ...proibir(MSG_REDE_DO_COMANDO, ["fetch", "WebSocket", "EventSource"]),
  ...proibir(MSG_GRAVACAO, ["localStorage", "sessionStorage"]),
  ...proibir(MSG_CONSOLE_DO_COMANDO, ["console"]),
  ...proibir(MSG_MODULO, ["require", "module"]),
];

const PROPRIEDADES_DO_COMANDO = [
  { property: "getBuiltinModule", message: MSG_MODULO },
  { property: "binding", message: MSG_MODULO },
  { property: "dlopen", message: MSG_MODULO },
  { property: "mainModule", message: MSG_MODULO },
  // Troca o processo por outro programa.
  { property: "execve", message: MSG_MODULO },
  { property: "writeReport", message: MSG_GRAVACAO },
];

const SINTAXE_DO_COMANDO = [
  { selector: "ImportExpression", message: MSG_MODULO },
  // Com outro modo, o `open` grava, cria ou esvazia o arquivo.
  {
    selector: "CallExpression[callee.name='open']:not([arguments.1.value='r'])",
    message: MSG_GRAVACAO,
  },
  // Entregue a outra função, como o `promisify`, o modo deixaria de ser visto aqui.
  { selector: "CallExpression > Identifier.arguments[name='open']", message: MSG_GRAVACAO },
];

const MODULOS_DO_COMANDO = ["node:fs", "node:path", "node:url", "node:util"];

const IMPORTS_DO_COMANDO = [
  { name: "node:fs", allowImportNames: FUNCOES_DO_DISCO, message: MSG_GRAVACAO },
];

// As do `git.js`, a mais: o programa é sempre o mesmo, e nenhum texto passa por um interpretador.
const SINTAXE_DO_GIT = [
  {
    selector: "CallExpression[callee.name='spawn']:not([arguments.0.value='git'])",
    message: MSG_PROCESSO,
  },
  // Entregue a outra função ou guardado com outro nome, o programa deixaria de ser visto aqui.
  { selector: "CallExpression > Identifier.arguments[name='spawn']", message: MSG_PROCESSO },
  {
    selector: ":not(CallExpression, ImportSpecifier) > Identifier[name='spawn']",
    message: MSG_PROCESSO,
  },
  {
    selector: "ImportSpecifier[imported.name='spawn']:not([local.name='spawn'])",
    message: MSG_PROCESSO,
  },
  { selector: "Property[key.name='shell']", message: MSG_PROCESSO },
  { selector: "Property[key.value='shell']", message: MSG_PROCESSO },
  { selector: "MemberExpression[property.name='shell']", message: MSG_PROCESSO },
];

/**
 * Monta a opção da `no-restricted-globals`.
 *
 * @param {{ name: string, message: string }[]} nomes Os globais proibidos.
 * @returns {["error", object]} A regra; o `checkGlobalObject` pega também `window.fetch`,
 *   `self.fetch` e `globalThis.fetch`.
 */
const semGlobais = (nomes) => ["error", { checkGlobalObject: true, globals: nomes }];

export default [
  {
    // O ESLint já ignora `node_modules/`, mas não lê o `.gitignore`: a cobertura e os temporários
    // do Wrangler são gerados.
    ignores: [".wrangler/", "coverage/"],
  },
  js.configs.recommended,
  {
    // Tudo o que roda no Node: testes, scripts e as próprias configurações. O código de `public/`
    // roda no navegador e fica de fora: lá, `process` é um nome desconhecido.
    files: ["**/*.js", "**/*.mjs"],
    ignores: [SITE],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    // Aqui, parte do código roda dentro da página aberta pelo teste.
    files: ["test/navegadores/**"],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    // Os globais da página não chegam ao motor nem aos textos: entre blocos eles se somam, e um
    // `document` dado aqui não teria como ser retirado depois.
    files: [SITE],
    ignores: [MOTOR, TEXTOS],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    files: [SITE],
    // Um comentário no arquivo não desliga uma guarda nem declara um global: liberar uma delas é
    // mudar esta configuração.
    linterOptions: { noInlineConfig: true },
    plugins: { local: { rules: { "importar-so-de": importarSoDe } } },
    rules: {
      "no-restricted-globals": semGlobais(GLOBAIS_DO_SITE),
      "no-restricted-properties": ["error", ...PROPRIEDADES_DO_SITE],
      "no-restricted-syntax": ["error", ...DOCUMENTO_PELO_GLOBAL],
      "local/importar-so-de": ["error", { raiz: "public" }],
      // Código montado de texto.
      "no-eval": "error",
      "no-new-func": "error",
      "no-implied-eval": "error",
    },
  },
  {
    // O worker que ele cria segue a CSP da página (ADR-1 da spec 004).
    files: [LEITURA],
    rules: {
      "no-restricted-globals": semGlobais(GLOBAIS_DA_LEITURA),
    },
  },
  {
    // Quem roda este arquivo pode ser um navegador antigo: uma sintaxe nova, ou um módulo, o
    // impediria de responder.
    files: ["public/js/conferir-navegador.js"],
    languageOptions: { ecmaVersion: 5, sourceType: "script" },
  },
  {
    // Só o que existe no navegador e no Node.
    files: [MOTOR, TEXTOS],
    languageOptions: {
      globals: globals["shared-node-browser"],
    },
    rules: {
      "no-restricted-globals": semGlobais(GLOBAIS_SEM_TELA),
    },
  },
  {
    // O motor só importa módulos dele mesmo.
    files: [MOTOR],
    rules: {
      "local/importar-so-de": ["error", { raiz: "public/js/motor" }],
    },
  },
  {
    // As frases usam o motor, e nada de fora de `public/js/`.
    files: [TEXTOS],
    rules: {
      "local/importar-so-de": ["error", { raiz: "public/js" }],
    },
  },
  {
    files: [COMANDO],
    // Como em `public/`: liberar uma guarda é mudar esta configuração.
    linterOptions: { noInlineConfig: true },
    plugins: { local: { rules: { "importar-so-de": importarSoDe } } },
    rules: {
      "no-restricted-globals": semGlobais(GLOBAIS_DO_COMANDO),
      "no-restricted-properties": ["error", ...PROPRIEDADES_DO_COMANDO],
      "no-restricted-syntax": ["error", ...SINTAXE_DO_COMANDO],
      "no-restricted-imports": ["error", { paths: IMPORTS_DO_COMANDO }],
      "local/importar-so-de": ["error", { raiz: ".", modulos: MODULOS_DO_COMANDO }],
      "no-eval": "error",
      "no-new-func": "error",
      "no-implied-eval": "error",
    },
  },
  {
    // As três regras repetem as listas do comando: um bloco substitui as opções do anterior.
    files: [GIT],
    rules: {
      "no-restricted-syntax": ["error", ...SINTAXE_DO_COMANDO, ...SINTAXE_DO_GIT],
      "no-restricted-imports": [
        "error",
        {
          paths: [
            ...IMPORTS_DO_COMANDO,
            { name: "node:child_process", allowImportNames: ["spawn"], message: MSG_PROCESSO },
            // Só a conta do identificador: o `setEngine` carregaria uma biblioteca.
            { name: "node:crypto", allowImportNames: ["createHash"], message: MSG_MODULO },
          ],
        },
      ],
      "local/importar-so-de": [
        "error",
        { raiz: ".", modulos: [...MODULOS_DO_COMANDO, "node:child_process", "node:crypto"] },
      ],
    },
  },
];
