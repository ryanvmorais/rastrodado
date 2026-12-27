/**
 * @file Testes das guardas do código: o que o lint recusa e o que ele deixa passar em `public/` e
 * em `cli/`.
 *
 * Cada trecho passa pelo ESLint com a configuração do repositório e um caminho da pasta, sem que o
 * arquivo exista. As listas daqui são escritas à mão, e não importadas da configuração: um
 * nome retirado de lá derruba o caso dele.
 */

// @ts-check

import assert from "node:assert/strict";
import * as processos from "node:child_process";
import * as criptografia from "node:crypto";
import * as disco from "node:fs";
import { builtinModules } from "node:module";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { ESLint } from "eslint";

const eslint = new ESLint({ cwd: fileURLToPath(new URL("..", import.meta.url)) });

// Um caminho para cada conjunto de regras: a página, o arquivo dela que cria o worker, o motor, os
// textos, o comando, o arquivo dele que abre o Git e o código que roda no Node sem guardas.
const ARQUIVO_SITE = "public/js/exemplo.js";
const ARQUIVO_LEITURA = "public/js/pagina/leitura.js";
const ARQUIVO_MOTOR = "public/js/motor/exemplo.js";
const ARQUIVO_TEXTOS = "public/js/textos/exemplo.js";
const ARQUIVO_COMANDO = "cli/exemplo.js";
const ARQUIVO_GIT = "cli/git.js";
const ARQUIVO_TESTE = "test/exemplo.test.js";

// O trecho entra depois de uma linha de comentário: a linha 1 poderia sair por acaso.
const LINHA_DO_TRECHO = 2;

// A severidade que faz o `pnpm lint` falhar; um aviso (1) deixaria passar.
const ERRO = 2;

// Rodam no navegador e no Node, e recusam o que é só de um dos dois.
const SEM_TELA = /** @type {const} */ ([
  ["no motor", ARQUIVO_MOTOR],
  ["nos textos", ARQUIVO_TEXTOS],
]);

/**
 * Passa um trecho pelo lint do repositório.
 *
 * @param {string} trecho O código, numa linha.
 * @param {string} caminho Onde ele estaria.
 * @returns {Promise<import("eslint").Linter.LintMessage[]>} As mensagens.
 */
const lintar = async (trecho, caminho) => {
  const [resultado] = await eslint.lintText(`// Exemplo.\n${trecho}\n`, { filePath: caminho });
  assert.ok(resultado, `o ESLint não leu ${caminho}`);
  return resultado.messages;
};

/**
 * Resume as mensagens ao que os testes comparam.
 *
 * @param {import("eslint").Linter.LintMessage[]} mensagens As mensagens do lint.
 * @returns {[string | null, number, number][]} A regra, a linha e a severidade de cada uma.
 */
const resumir = (mensagens) => mensagens.map((m) => [m.ruleId, m.line, m.severity]);

/**
 * @typedef {object} Caso
 * @property {string} trecho O código recusado.
 * @property {string} regra A regra que o recusa.
 * @property {RegExp} dica O que a mensagem diz.
 */

/**
 * Monta os casos de uma regra.
 *
 * @param {string} regra A regra que recusa os trechos.
 * @param {RegExp} dica O que a mensagem diz.
 * @param {string[]} trechos Os trechos recusados.
 * @returns {Caso[]} Um caso por trecho.
 */
const recusados = (regra, dica, trechos) => trechos.map((trecho) => ({ trecho, regra, dica }));

// ---------------------------------------------------------------------------
// O QUE O SITE INTEIRO RECUSA
// Um caso por nome proibido. O motor e os textos recusam os mesmos: o bloco deles substitui as
// opções das regras, e um nome esquecido ali só apareceria nestes casos.
// ---------------------------------------------------------------------------

const REDE = [
  ...recusados("no-restricted-globals", /não faz conexão de rede/, [
    "export const f = () => fetch('/x');",
    "export const f = () => new XMLHttpRequest();",
    "export const f = () => new WebSocket('wss://exemplo.invalid');",
    "export const f = () => new WebTransport('https://exemplo.invalid');",
    "export const f = () => new EventSource('/x');",
    "export const f = () => new RTCPeerConnection();",
    "export const f = () => globalThis.importScripts('/x.js');",
    "export const f = () => globalThis.fetch('/x');",
  ]),
  ...recusados("no-restricted-properties", /não faz conexão de rede/, [
    "export const f = () => navigator.sendBeacon('/x');",
    "export const f = () => globalThis.navigator.sendBeacon('/x');",
  ]),
];

const NAVEGACAO = [
  ...recusados("no-restricted-globals", /ir a outro endereço/, [
    "export const f = (a) => { location.href = a; };",
    "export const f = (a) => globalThis.location.assign(a);",
    "export const f = (a) => history.pushState(null, '', a);",
    "export const f = (a) => navigation.navigate(a);",
    "export const f = (a) => open(a);",
    "export const f = (a) => globalThis.open(a);",
  ]),
  ...recusados("no-restricted-properties", /ir a outro endereço/, [
    "export const f = (a) => { document.location = a; };",
    "export const f = (link) => link.click();",
    "export const f = (formulario) => formulario.submit();",
    "export const f = (formulario) => formulario.requestSubmit();",
  ]),
  ...recusados("no-restricted-syntax", /ir a outro endereço/, [
    "export const f = (a) => { window.document.location = a; };",
    "export const f = (a) => globalThis.document.location.assign(a);",
  ]),
];

const WORKER = recusados("no-restricted-globals", /só o leitura\.js/, [
  "export const f = () => new Worker(new URL('./leitor.js', import.meta.url));",
  "export const f = () => new globalThis.Worker('/x.js');",
  "export const f = () => new SharedWorker('/x.js');",
]);

const ARMAZENAMENTO = [
  ...recusados("no-restricted-globals", /não guarda nada no navegador/, [
    "export const f = () => localStorage.getItem('x');",
    "export const f = () => sessionStorage.getItem('x');",
    "export const f = () => indexedDB.open('x');",
    "export const f = () => caches.open('x');",
    "export const f = () => cookieStore.get('x');",
  ]),
  ...recusados("no-restricted-properties", /não guarda nada no navegador/, [
    "export const f = () => document.cookie;",
  ]),
  // A `no-restricted-properties` só vê o `document` solto; o do objeto global é de outra regra.
  ...recusados("no-restricted-syntax", /não guarda nada no navegador/, [
    "export const f = () => window.document.cookie;",
    "export const f = () => globalThis.document.cookie;",
  ]),
];

const CONSOLE = recusados("no-restricted-globals", /mostre na página/, [
  "export const f = () => console.log('x');",
  "export const f = () => console.error('x');",
  "export const { log } = console;",
  "export const f = () => globalThis.console.log('x');",
]);

const HTML_DE_TEXTO = [
  ...recusados("no-restricted-properties", /createElement e textContent/, [
    "export const f = (el, texto) => { el.innerHTML = texto; };",
    "export const f = (el, texto) => { el.outerHTML = texto; };",
    "export const f = (el, texto) => el.insertAdjacentHTML('beforeend', texto);",
    "export const f = (el, texto) => el.setHTMLUnsafe(texto);",
    "export const f = (texto) => Document.parseHTMLUnsafe(texto);",
    "export const f = (faixa, texto) => faixa.createContextualFragment(texto);",
    "export const f = (quadro, texto) => { quadro.srcdoc = texto; };",
    "export const f = (texto) => document.write(texto);",
    "export const f = (texto) => document.writeln(texto);",
  ]),
  ...recusados("no-restricted-syntax", /createElement e textContent/, [
    "export const f = (texto) => window.document.write(texto);",
    "export const f = (texto) => self.document.writeln(texto);",
  ]),
];

const CODIGO_DE_TEXTO = [
  ...recusados("no-eval", /eval/, ["export const f = (texto) => eval(texto);"]),
  ...recusados("no-new-func", /Function/, ["export const f = (texto) => new Function(texto);"]),
  ...recusados("no-implied-eval", /passing a function/, [
    "export const f = () => setTimeout('x()', 0);",
  ]),
];

const IMPORT_DE_FORA = recusados("local/importar-so-de", /por caminho relativo/, [
  "import 'https://exemplo.invalid/a.js';",
  "import '//exemplo.invalid/a.js';",
  "import 'data:text/javascript,1';",
  "import 'node:fs';",
  "import 'pacote';",
  "import '/js/a.js';",
  "import '../../../test/a.js';",
  "import './%2e%2e/%2e%2e/%2e%2e/test/a.js';",
  "export { a } from 'pacote';",
  "export * from 'pacote';",
  "export const f = () => import('pacote');",
  "export const f = () => import(`pacote`);",
]);

const IMPORT_SEM_TEXTO_FIXO = recusados("local/importar-so-de", /texto fixo/, [
  "export const f = (origem) => import(origem);",
  "export const f = (nome) => import(`./${nome}.js`);",
]);

for (const [grupo, casos] of /** @type {const} */ ([
  ["rede (RF-03)", REDE],
  ["import de fora (RF-03)", IMPORT_DE_FORA],
  ["import sem texto fixo (RF-03)", IMPORT_SEM_TEXTO_FIXO],
  ["navegação (RNF-02 da spec 004)", NAVEGACAO],
  ["worker (ADR-1 da spec 004)", WORKER],
  ["armazenamento (RF-04)", ARMAZENAMENTO],
  ["console (RF-05)", CONSOLE],
  ["HTML a partir de texto (RF-06)", HTML_DE_TEXTO],
  ["código montado de texto", CODIGO_DE_TEXTO],
])) {
  describe(`guardas do lint: ${grupo}`, () => {
    for (const { trecho, regra, dica } of casos) {
      it(`na página, recusa: ${trecho}`, async () => {
        const mensagens = await lintar(trecho, ARQUIVO_SITE);

        assert.deepEqual(resumir(mensagens), [[regra, LINHA_DO_TRECHO, ERRO]]);
        assert.match(mensagens[0]?.message ?? "", dica);
      });

      for (const [lugar, caminho] of SEM_TELA) {
        it(`${lugar}, recusa: ${trecho}`, async () => {
          // Ali o mesmo trecho pode cair também noutra guarda (`document` é desconhecido): confere
          // só a regra do caso, pela mensagem dela.
          const mensagens = (await lintar(trecho, caminho)).filter(
            (m) => m.ruleId === regra && dica.test(m.message),
          );

          assert.deepEqual(resumir(mensagens), [[regra, LINHA_DO_TRECHO, ERRO]]);
        });
      }
    }
  });
}

describe("guardas do lint: pelo objeto global da página", () => {
  for (const trecho of [
    "export const f = () => window.fetch('/x');",
    "export const f = () => self.fetch('/x');",
    "export const f = () => window.localStorage;",
    "export const f = () => window.console.log('x');",
    "export const f = () => window.location.reload();",
    "export const f = () => window.open('/x');",
    "export const f = () => new window.Worker('/x.js');",
  ]) {
    it(`recusa: ${trecho}`, async () => {
      assert.deepEqual(resumir(await lintar(trecho, ARQUIVO_SITE)), [
        ["no-restricted-globals", LINHA_DO_TRECHO, ERRO],
      ]);
    });
  }
});

// ---------------------------------------------------------------------------
// O QUE SÓ O MOTOR E OS TEXTOS RECUSAM
// ---------------------------------------------------------------------------

describe("guardas do lint: o motor (RF-07) e os textos (ADR-2 da spec 007) isolados", () => {
  for (const [lugar, caminho] of SEM_TELA) {
    for (const nome of ["document", "window", "navigator", "process", "Buffer"]) {
      for (const uso of [nome, `globalThis.${nome}`]) {
        it(`${lugar}, recusa ${uso}`, async () => {
          const mensagens = await lintar(`export const f = () => ${uso};`, caminho);

          const daLista = mensagens.filter((m) => m.ruleId === "no-restricted-globals");
          assert.deepEqual(resumir(daLista), [["no-restricted-globals", LINHA_DO_TRECHO, ERRO]]);
          assert.match(daLista[0]?.message ?? "", /igual no navegador e no Node/);
        });
      }
    }

    // O que existe só na página ou só no Node e não está em lista nenhuma.
    for (const nome of ["alert", "HTMLElement", "setImmediate", "require"]) {
      it(`${lugar}, não conhece ${nome}`, async () => {
        assert.deepEqual(resumir(await lintar(`export const f = () => ${nome};`, caminho)), [
          ["no-undef", LINHA_DO_TRECHO, ERRO],
        ]);
      });
    }
  }

  for (const [caminho, origem, raiz] of /** @type {const} */ ([
    [ARQUIVO_MOTOR, "../tela.js", "public/js/motor"],
    [ARQUIVO_MOTOR, "../motor-antigo/a.js", "public/js/motor"],
    [ARQUIVO_MOTOR, "../textos/frases.js", "public/js/motor"],
    ["public/js/motor/leitores/exemplo.js", "../../tela.js", "public/js/motor"],
    [ARQUIVO_TEXTOS, "../../inicio.js", "public/js"],
    [ARQUIVO_TEXTOS, "../../../cli/a.js", "public/js"],
  ])) {
    it(`em ${caminho}, recusa o import de ${origem}`, async () => {
      const mensagens = await lintar(`import '${origem}';`, caminho);

      assert.deepEqual(resumir(mensagens), [["local/importar-so-de", LINHA_DO_TRECHO, ERRO]]);
      assert.ok(mensagens[0]?.message.startsWith(`Importe só módulos de ${raiz}/,`));
    });
  }
});

// ---------------------------------------------------------------------------
// O QUE PASSA
// Uma regra que recusasse tudo passaria os casos acima.
// ---------------------------------------------------------------------------

describe("guardas do lint: o que a página pode usar", () => {
  for (const trecho of [
    "export const f = (texto) => { document.createElement('p').textContent = texto; };",
    "export const f = (g) => setTimeout(g, 0);",
    "export const f = () => navigator.language;",
    // Campos do próprio código com o nome de uma API: nada sai nem fica guardado.
    "export const f = (opcoes) => [opcoes.fetch, opcoes.localStorage, opcoes.console];",
    "export const f = (pedido) => pedido.cookie;",
    "export const f = (fluxo, bytes) => fluxo.write(bytes);",
    "export const f = (envio, bytes) => [envio.pedido.cookie, envio.fluxo.write(bytes)];",
    "export const f = () => window.document.title;",
    "export const f = (celula) => [celula.location, celula.history, celula.open()];",
    "export const f = (campo) => campo.showPicker();",
    "export const f = (botao, g) => botao.addEventListener('click', g);",
    "import './outro.js';",
    "import '../inicio.js';",
    "import './motor/digitos.js';",
    "export { a } from './outro.js';",
    "export * from './outro.js';",
    "export const f = () => import('./outro.js');",
    "export const f = () => import(`./outro.js`);",
  ]) {
    it(`aceita: ${trecho}`, async () => {
      assert.deepEqual(await lintar(trecho, ARQUIVO_SITE), []);
    });
  }
});

describe("guardas do lint: o que o motor e os textos podem usar (RF-07)", () => {
  for (const [lugar, caminho] of SEM_TELA) {
    for (const nome of ["Blob", "TextDecoder", "DecompressionStream", "Intl"]) {
      it(`${lugar}, aceita ${nome}, que existe no navegador e no Node`, async () => {
        assert.deepEqual(await lintar(`export const f = () => ${nome};`, caminho), []);
      });
    }
  }

  for (const [caminho, origem] of /** @type {const} */ ([
    [ARQUIVO_MOTOR, "./digitos.js"],
    [ARQUIVO_MOTOR, "./leitores/csv.js"],
    ["public/js/motor/leitores/exemplo.js", "../digitos.js"],
    [ARQUIVO_TEXTOS, "./frases.js"],
    [ARQUIVO_TEXTOS, "../motor/digitos.js"],
  ])) {
    it(`em ${caminho}, aceita o import de ${origem}`, async () => {
      assert.deepEqual(await lintar(`import '${origem}';`, caminho), []);
    });
  }
});

describe("guardas do lint: o arquivo que cria o worker", () => {
  it("aceita o Worker", async () => {
    const trecho = "export const f = (endereco) => new Worker(endereco, { type: 'module' });";
    assert.deepEqual(await lintar(trecho, ARQUIVO_LEITURA), []);
  });

  // O bloco dele substitui a lista do site: um nome esquecido ali só apareceria nestes casos.
  for (const { trecho, regra } of [
    ...REDE,
    ...NAVEGACAO,
    ...ARMAZENAMENTO,
    ...CONSOLE,
    ...WORKER.filter(({ trecho }) => trecho.includes("SharedWorker")),
  ]) {
    it(`recusa: ${trecho}`, async () => {
      assert.deepEqual(resumir(await lintar(trecho, ARQUIVO_LEITURA)), [
        [regra, LINHA_DO_TRECHO, ERRO],
      ]);
    });
  }
});

// ---------------------------------------------------------------------------
// A SINTAXE DO CONFERIR-NAVEGADOR
// Um navegador antigo descarta o arquivo inteiro na primeira sintaxe que não conhece.
// ---------------------------------------------------------------------------

describe("guardas do lint: o conferir-navegador.js roda em navegador antigo", () => {
  const caminho = "public/js/conferir-navegador.js";

  it("aceita a sintaxe antiga", async () => {
    assert.deepEqual(await lintar("(function () { var a = 1; return a; })();", caminho), []);
  });

  for (const trecho of ["const a = 1;", "(() => 1)();", "import './outro.js';", "window?.CSS;"]) {
    it(`recusa: ${trecho}`, async () => {
      // Sem regra: é o erro de quem lê a sintaxe.
      assert.deepEqual(resumir(await lintar(trecho, caminho)), [[null, LINHA_DO_TRECHO, ERRO]]);
    });
  }
});

// ---------------------------------------------------------------------------
// O QUE O COMANDO RECUSA (RNF-01 da spec 007)
// Um caso por nome proibido, e ao lado o que ele usa de verdade.
// ---------------------------------------------------------------------------

/** @type {Caso[]} */
const RECUSADOS_NO_COMANDO = [
  ...recusados("no-restricted-globals", /não faz conexão de rede/, [
    "export const f = () => fetch('/x');",
    "export const f = () => globalThis.fetch('/x');",
    "export const f = () => new WebSocket('wss://exemplo.invalid');",
    "export const f = () => new globalThis.EventSource('/x');",
  ]),
  ...recusados("no-restricted-globals", /não grava nada/, [
    "export const f = () => localStorage;",
    "export const f = () => sessionStorage;",
  ]),
  ...recusados("no-restricted-globals", /o console contorna/, [
    "export const f = () => console.log('x');",
    "export const f = () => globalThis.console.error('x');",
  ]),
  ...recusados("no-restricted-globals", /escapa do lint/, [
    "export const f = () => require('node:http');",
    "export const f = () => module;",
  ]),
  ...recusados("no-restricted-properties", /escapa do lint/, [
    "export const f = () => process.getBuiltinModule('node:http');",
    "export const f = () => globalThis.process.getBuiltinModule('node:http');",
    "export const f = () => process.binding('fs');",
    "export const f = () => process.dlopen({}, 'x');",
    "export const f = () => process.mainModule;",
    "export const f = () => process.execve('x');",
  ]),
  ...recusados("no-restricted-properties", /não grava nada/, [
    "export const f = () => process.report.writeReport();",
  ]),
  ...recusados("no-restricted-syntax", /escapa do lint/, [
    "export const f = () => import('./outro.js');",
  ]),
  ...recusados("no-restricted-syntax", /não grava nada/, [
    "import { open } from 'node:fs'; export const f = (a, g) => open(a, g);",
    "import { open } from 'node:fs'; export const f = (a, g) => open(a, 'w', g);",
    "import { open } from 'node:fs'; export const f = (a, modo, g) => open(a, modo, g);",
    "import { open } from 'node:fs'; export const f = (g) => g(open);",
  ]),
  ...recusados("no-restricted-imports", /não grava nada/, [
    "import { writeFile } from 'node:fs'; writeFile;",
    "import { rmSync } from 'node:fs'; rmSync;",
    "import { promises } from 'node:fs'; promises;",
    "import { writeFile as ler } from 'node:fs'; ler;",
    "import fs from 'node:fs'; fs;",
    "import * as fs from 'node:fs'; fs;",
    "export { writeFile } from 'node:fs';",
    "export * from 'node:fs';",
  ]),
  ...recusados("local/importar-so-de", /Importe só módulos do repositório/, [
    "import 'node:http';",
    "import 'node:net';",
    "import 'node:module';",
    "import 'node:process';",
    "import 'node:fs/promises';",
    "import 'fs';",
    "import 'pacote';",
    "import '../../fora.js';",
    "export * from 'node:http';",
  ]),
  ...CODIGO_DE_TEXTO,
];

const ACEITOS_NO_COMANDO = [
  "import { close, fstat, open, read } from 'node:fs'; [close, fstat, open, read];",
  "import { realpath, stat } from 'node:fs'; [realpath.native, stat];",
  "import { lstat, readdir } from 'node:fs'; [lstat, readdir];",
  "import { open } from 'node:fs'; export const f = (a, g) => open(a, 'r', g);",
  "import { stat } from 'node:fs'; export const f = (g) => g(stat);",
  "import { resolve } from 'node:path'; resolve('x');",
  "import { fileURLToPath } from 'node:url'; fileURLToPath;",
  "import { parseArgs } from 'node:util'; parseArgs;",
  "import './outro.js';",
  "import '../public/js/motor/digitos.js';",
  "import pacote from '../package.json' with { type: 'json' }; pacote.version;",
  "export const f = () => [process.argv, process.cwd(), process.versions.node];",
  "export const f = (texto) => process.stdout.write(texto);",
  // Um método com o nome da função, num objeto que não é o `node:fs`.
  "export const f = (caixa) => caixa.open();",
];

/**
 * Acha, entre todos os nomes possíveis, os que uma regra deixa passar. Os casos acima provam que
 * alguns são recusados; só isto mostra que a lista do que é aceito não cresceu.
 *
 * @param {readonly string[]} nomes Os nomes.
 * @param {(nome: string) => string} montar Escreve o import de um nome.
 * @param {string} regra A regra que o recusa.
 * @param {string} caminho O arquivo em que ele estaria.
 * @returns {Promise<string[]>} Os aceitos, em ordem alfabética.
 */
const acharAceitos = async (nomes, montar, regra, caminho) => {
  const aceitos = [];
  for (const nome of nomes) {
    const mensagens = await lintar(montar(nome), caminho);
    if (!mensagens.some(({ ruleId }) => ruleId === regra)) aceitos.push(nome);
  }
  return aceitos.sort();
};

// Alguns só existem com o prefixo, e a lista do Node já os traz assim.
const MODULOS_DO_NODE = builtinModules.map((nome) => `node:${nome.replace(/^node:/, "")}`);

for (const [caminho, modulos, funcoes] of /** @type {const} */ ([
  [ARQUIVO_COMANDO, [], []],
  [
    ARQUIVO_GIT,
    ["node:child_process", "node:crypto"],
    [
      ["node:child_process", processos, ["spawn"]],
      ["node:crypto", criptografia, ["createHash"]],
    ],
  ],
])) {
  describe(`guardas do lint: tudo o que ${caminho} pode usar do Node`, () => {
    it("são estes módulos, e nenhum outro", async () => {
      const aceitos = await acharAceitos(
        MODULOS_DO_NODE,
        (nome) => `import '${nome}';`,
        "local/importar-so-de",
        caminho,
      );
      const daBase = ["node:fs", "node:path", "node:url", "node:util"];
      assert.deepEqual(aceitos, [...modulos, ...daBase].sort());
    });

    for (const [modulo, conteudo, esperados] of /** @type {const} */ ([
      [
        "node:fs",
        disco,
        ["close", "fstat", "lstat", "open", "read", "readdir", "realpath", "stat"],
      ],
      ...funcoes,
    ])) {
      it(`do ${modulo}, são estas funções, e nenhuma outra`, async () => {
        const aceitas = await acharAceitos(
          Object.keys(conteudo),
          (nome) => `import { ${nome} as x } from '${modulo}'; x;`,
          "no-restricted-imports",
          caminho,
        );
        assert.deepEqual(aceitas, esperados);
      });
    }
  });
}

for (const [lugar, caminho] of /** @type {const} */ ([
  ["o comando só lê do disco", ARQUIVO_COMANDO],
  // O bloco dele substitui as listas do comando: um item esquecido ali só apareceria aqui.
  ["o arquivo que abre o Git também", ARQUIVO_GIT],
])) {
  describe(`guardas do lint: ${lugar}`, () => {
    for (const { trecho, regra, dica } of RECUSADOS_NO_COMANDO) {
      it(`recusa: ${trecho}`, async () => {
        const mensagens = await lintar(trecho, caminho);

        assert.deepEqual(resumir(mensagens), [[regra, LINHA_DO_TRECHO, ERRO]]);
        assert.match(mensagens[0]?.message ?? "", dica);
      });
    }

    for (const trecho of ACEITOS_NO_COMANDO) {
      it(`aceita: ${trecho}`, async () => {
        assert.deepEqual(await lintar(trecho, caminho), []);
      });
    }
  });
}

describe("guardas do lint: só o git.js abre um processo, e só o Git (RNF-01 da spec 008)", () => {
  const IMPORT = "import { spawn } from 'node:child_process';";

  for (const caminho of [ARQUIVO_COMANDO, "cli/a/git.js", "cli/historico.js"]) {
    it(`em ${caminho}, recusa o módulo que abre processos`, async () => {
      const mensagens = await lintar(`${IMPORT} spawn('git', []);`, caminho);
      assert.deepEqual(resumir(mensagens), [["local/importar-so-de", LINHA_DO_TRECHO, ERRO]]);
    });
  }

  for (const trecho of [
    `${IMPORT} export const f = (a) => spawn('git', a);`,
    `${IMPORT} export const f = (a, sinal) => spawn('git', [...a], { signal: sinal });`,
    "import { createHash } from 'node:crypto'; export const f = () => createHash('sha1');",
  ]) {
    it(`aceita: ${trecho}`, async () => {
      assert.deepEqual(await lintar(trecho, ARQUIVO_GIT), []);
    });
  }

  for (const { trecho, regra } of [
    ...recusados("no-restricted-syntax", /./, [
      `${IMPORT} export const f = () => spawn('node', []);`,
      `${IMPORT} export const f = (programa) => spawn(programa, []);`,
      `${IMPORT} export const f = () => spawn('git.exe', []);`,
      `${IMPORT} export const f = () => spawn();`,
      `${IMPORT} export const f = (g) => g(spawn);`,
      `${IMPORT} export const abrir = spawn;`,
      `${IMPORT} export const f = () => ({ abrir: spawn });`,
      `${IMPORT} export const f = (a) => spawn.call(null, a);`,
      "import { spawn as abrir } from 'node:child_process'; abrir('x');",
      `${IMPORT} export const f = () => spawn('git', [], { shell: true });`,
      `${IMPORT} export const f = () => spawn('git', [], { 'shell': true });`,
      `${IMPORT} export const f = (o) => { o.shell = true; return spawn('git', [], o); };`,
    ]),
    ...recusados("no-restricted-imports", /./, [
      "import { exec } from 'node:child_process'; exec;",
      "import { execFileSync } from 'node:child_process'; execFileSync;",
      "import { fork } from 'node:child_process'; fork;",
      "import processos from 'node:child_process'; processos;",
      "import * as processos from 'node:child_process'; processos;",
      "export * from 'node:child_process';",
    ]),
  ]) {
    it(`recusa: ${trecho}`, async () => {
      const mensagens = await lintar(trecho, ARQUIVO_GIT);

      assert.deepEqual(resumir(mensagens), [[regra, LINHA_DO_TRECHO, ERRO]]);
      assert.match(mensagens[0]?.message ?? "", /O comando só roda o Git/);
    });
  }

  for (const trecho of [
    "import { setEngine } from 'node:crypto'; setEngine;",
    "import crypto from 'node:crypto'; crypto;",
  ]) {
    it(`do node:crypto, só a conta de um hash: recusa ${trecho}`, async () => {
      assert.deepEqual(resumir(await lintar(trecho, ARQUIVO_GIT)), [
        ["no-restricted-imports", LINHA_DO_TRECHO, ERRO],
      ]);
    });
  }
});

// ---------------------------------------------------------------------------
// ONDE AS GUARDAS VALEM
// ---------------------------------------------------------------------------

describe("guardas do lint: alcance", () => {
  for (const caminho of [
    "public/inicio.js",
    "public/js/telas/a/b.js",
    "public/js/leitor.mjs",
    "cli/a/b.js",
    "cli/leitor.mjs",
  ]) {
    it(`valem em ${caminho}`, async () => {
      assert.deepEqual(resumir(await lintar("fetch('/x');", caminho)), [
        ["no-restricted-globals", LINHA_DO_TRECHO, ERRO],
      ]);
    });
  }

  for (const caminho of [ARQUIVO_TESTE, "scripts/exemplo.mjs"]) {
    for (const trecho of [
      "console.log('x');",
      "fetch('/x');",
      "process.exit();",
      "import 'node:fs';",
    ]) {
      it(`em ${caminho}, aceita: ${trecho}`, async () => {
        assert.deepEqual(await lintar(trecho, caminho), []);
      });
    }
  }

  for (const caminho of [ARQUIVO_SITE, ARQUIVO_MOTOR, ARQUIVO_TEXTOS, ARQUIVO_COMANDO]) {
    it(`em ${caminho}, um comentário não desliga a guarda`, async () => {
      const mensagens = await lintar("fetch('/x'); // eslint-disable-line", caminho);

      assert.deepEqual(
        resumir(mensagens).filter(([regra]) => regra !== null),
        [["no-restricted-globals", LINHA_DO_TRECHO, ERRO]],
      );
    });

    it(`em ${caminho}, um comentário não declara um global`, async () => {
      const mensagens = await lintar("/* global inventado */ inventado();", caminho);

      assert.deepEqual(
        resumir(mensagens).filter(([regra]) => regra !== null),
        [["no-undef", LINHA_DO_TRECHO, ERRO]],
      );
    });
  }
});
