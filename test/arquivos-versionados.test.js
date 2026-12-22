/**
 * @file Testes da leitura do índice do Git, de que as guardas de conteúdo dependem.
 *
 * Se ela lesse a pasta, devolvesse uma lista vazia ou pulasse no CI, as guardas passariam sem
 * conferir o que o commit leva.
 */

// @ts-check

import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { lerVersionados } from "./ajudas/arquivos-versionados.js";
import { criarPastaTemporaria, criarRepositorio } from "./ajudas/repositorio-temporario.js";

describe("lerVersionados", () => {
  it("devolve o que foi adicionado, não o que está na pasta", (t) => {
    const { pasta, ambiente, git } = criarRepositorio(t);
    writeFileSync(join(pasta, "a.txt"), "adicionado\n");
    git("add", "a.txt");
    writeFileSync(join(pasta, "a.txt"), "corrigido depois\n");
    writeFileSync(join(pasta, "b.txt"), "nunca adicionado\n");

    const { arquivos, pulo } = lerVersionados({ raiz: pasta, ambiente });

    assert.equal(pulo, false);
    assert.deepEqual(
      arquivos.map(({ caminho, conteudo }) => [caminho, conteudo.toString("utf8")]),
      [["a.txt", "adicionado\n"]],
    );
  });

  it("mantém os bytes e os caminhos, inclusive vazio, binário, acento e espaço", (t) => {
    const { pasta, ambiente, git } = criarRepositorio(t);
    // O binário tem quebra de linha e byte zero no meio, e o vazio vem antes de outro arquivo:
    // são os casos em que uma leitura por linha se perderia.
    const esperados = [
      { caminho: "a-binario.bin", conteudo: Buffer.from([0x0a, 0x00, 0xff, 0x0a, 0x0a]) },
      { caminho: "b-vazio.txt", conteudo: Buffer.alloc(0) },
      { caminho: "c maçã.txt", conteudo: Buffer.from("sem quebra no fim") },
    ];
    for (const { caminho, conteudo } of esperados) writeFileSync(join(pasta, caminho), conteudo);
    git("add", ".");

    assert.deepEqual(lerVersionados({ raiz: pasta, ambiente }).arquivos, esperados);
  });

  it("lê um arquivo maior que o teto de saída padrão do Node", (t) => {
    const { pasta, ambiente, git } = criarRepositorio(t);
    const tamanho = 2 * 1024 * 1024;
    writeFileSync(join(pasta, "grande.txt"), "x".repeat(tamanho));
    git("add", ".");

    const { arquivos } = lerVersionados({ raiz: pasta, ambiente });

    assert.deepEqual(
      arquivos.map(({ conteudo }) => conteudo.length),
      [tamanho],
    );
  });

  it("sem .git, devolve o motivo do pulo", (t) => {
    const { pasta, ambiente } = criarPastaTemporaria(t);

    assert.deepEqual(lerVersionados({ raiz: pasta, ambiente }), {
      arquivos: [],
      pulo: "sem repositório Git nesta pasta: nada a conferir",
    });
  });

  it("sem .git no CI, falha em vez de pular", (t) => {
    const { pasta, ambiente } = criarPastaTemporaria(t);

    assert.throws(() => lerVersionados({ raiz: pasta, ambiente: { ...ambiente, CI: "true" } }), {
      message:
        "No CI as guardas de conteúdo não podem pular: " +
        "sem repositório Git nesta pasta: nada a conferir",
    });
  });
});
