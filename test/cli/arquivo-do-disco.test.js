/**
 * @file Testes do arquivo do disco: o que muda no meio da análise e o que fica aberto.
 *
 * O motor lê cada planilha mais de uma vez, e a mudança precisa cair entre uma leitura e outra. O
 * `open` do Node é trocado por um que a faz antes de abrir: a hora fica certa, sem esperar nada.
 */

// @ts-check

import assert from "node:assert/strict";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { describe, it } from "node:test";

import { criarArquivoDoDisco } from "../../cli/arquivo-do-disco.js";
import { montarCpfs, pontuarCpf } from "../ajudas/montar-documentos.js";
import { montarConteudo, montarZip, partesComAbas } from "../ajudas/montar-xlsx.js";
import { gravarArquivos, rodarComando } from "../ajudas/rodar-comando.js";

const CPFS = montarCpfs(3).map(pontuarCpf);

/** @type {Record<string, string | Uint8Array>} */
const PLANILHAS = {
  "clientes.csv": `CPF\n${CPFS.join("\n")}\n`,
  "clientes.xlsx": montarZip(
    partesComAbas([
      { nome: "Loja", conteudo: montarConteudo([["CPF"], ...CPFS.map((cpf) => [cpf])]) },
    ]),
  ),
};

const NAO_LIDO =
  "Não foi lido. O sistema não conseguiu ler o arquivo até o fim. Veja se ele foi movido, apagado ou alterado e tente de novo.";

/**
 * Troca o `open` do Node por um que avisa antes de cada abertura.
 *
 * @param {import("node:test").TestContext} t O contexto do teste, que desfaz a troca.
 * @param {(vez: number) => void} antesDeAbrir Recebe quantas aberturas houve, com esta.
 * @returns {() => number} Conta as aberturas até agora.
 */
const vigiarAberturas = (t, antesDeAbrir) => {
  const original = fs.open;
  let vezes = 0;
  t.mock.method(fs, "open", (/** @type {Parameters<typeof fs.open>} */ ...argumentos) => {
    vezes += 1;
    antesDeAbrir(vezes);
    return original(...argumentos);
  });
  // Quem importa a função pelo nome só vê a troca depois disto.
  syncBuiltinESMExports();
  t.after(() => {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  });
  return () => vezes;
};

describe("o arquivo do disco: alterado depois de escolhido", () => {
  /** @type {Record<string, (endereco: string) => void>} */
  const MUDANCAS = {
    "ganhou uma linha": (endereco) => fs.appendFileSync(endereco, "\n"),
    "tem outro tamanho e a mesma data": (endereco) => {
      const antes = fs.statSync(endereco).mtime;
      fs.appendFileSync(endereco, "\n");
      fs.utimesSync(endereco, antes, antes);
    },
    "perdeu o fim": (endereco) => fs.truncateSync(endereco, 10),
    "tem o mesmo tamanho e outra data": (endereco) => fs.utimesSync(endereco, 1, 1),
    "foi apagado": (endereco) => fs.rmSync(endereco),
  };

  for (const [nome, conteudo] of Object.entries(PLANILHAS)) {
    it(`${nome}, sem mudar, é lido mais de uma vez e termina em 1`, async (t) => {
      const pasta = gravarArquivos(t, { [nome]: conteudo });
      const contar = vigiarAberturas(t, () => {});

      const { codigo, saida } = await rodarComando(pasta, [nome]);

      assert.equal(codigo, 1);
      assert.equal(saida.split("\n")[1], "- 3 pessoas, contadas pelos CPFs diferentes.");
      assert.ok(contar() >= 2, "só houve uma leitura: não há meio em que mudar o arquivo");
    });

    for (const [caso, mudar] of Object.entries(MUDANCAS)) {
      it(`${nome}, que ${caso} antes da última leitura, sai como não lido`, async (t) => {
        // Uma rodada sem mudança diz qual é a última leitura: ali, o motor já viu a planilha toda.
        const pasta = gravarArquivos(t, { [nome]: conteudo });
        // Uma data sem fração de milissegundo, para um dos casos poder repô-la igual.
        fs.utimesSync(join(pasta, nome), 1_000, 1_000);
        let mudarNa = Infinity;
        const contar = vigiarAberturas(t, (vez) => {
          if (vez === mudarNa) mudar(join(pasta, nome));
        });
        assert.equal((await rodarComando(pasta, [nome])).codigo, 1);
        mudarNa = contar() * 2;

        const { codigo, saida, erro } = await rodarComando(pasta, [nome]);

        assert.equal(contar(), mudarNa, "a mudança não caiu na última leitura");
        assert.deepEqual([codigo, erro], [2, ""]);
        assert.deepEqual(saida.split("\n").slice(0, 4), [
          nome,
          NAO_LIDO,
          "",
          "1 planilha, não lida.",
        ]);
      });
    }
  }
});

describe("o arquivo do disco: encurtado durante uma leitura", () => {
  it("a leitura falha, em vez de esperar os bytes que não existem mais", async (t) => {
    const pasta = gravarArquivos(t, { "a.csv": "x".repeat(200_000) });
    const endereco = join(pasta, "a.csv");
    const leitor = criarArquivoDoDisco(endereco, fs.statSync(endereco)).stream().getReader();
    assert.equal((await leitor.read()).done, false);

    fs.truncateSync(endereco, 10);

    await assert.rejects(leitor.read(), { message: "o arquivo acabou antes" });
  });
});

describe("o arquivo do disco: nada fica aberto", () => {
  /**
   * Descobre o próximo descritor livre. O sistema entrega sempre o menor: se um arquivo ficou
   * aberto, o próximo é outro.
   *
   * @param {string} pasta Uma pasta com o arquivo `marca`.
   * @returns {number} O descritor.
   */
  const proximoLivre = (pasta) => {
    const descritor = fs.openSync(join(pasta, "marca"), "r");
    fs.closeSync(descritor);
    return descritor;
  };

  for (const { caso, nome, conteudo, codigo } of [
    { caso: "um CSV lido inteiro", nome: "a.csv", conteudo: PLANILHAS["clientes.csv"], codigo: 1 },
    { caso: "um XLSX", nome: "a.xlsx", conteudo: PLANILHAS["clientes.xlsx"], codigo: 1 },
    {
      caso: "um arquivo recusado",
      nome: "a.csv",
      conteudo: "<!DOCTYPE html><html></html>",
      codigo: 2,
    },
  ]) {
    it(`depois de ${caso}`, async (t) => {
      const pasta = gravarArquivos(t, { marca: "", [nome]: conteudo ?? "" });
      const antes = proximoLivre(pasta);

      assert.equal((await rodarComando(pasta, [nome])).codigo, codigo);

      assert.equal(proximoLivre(pasta), antes);
    });
  }

  it("depois de uma leitura cancelada no meio, como a do motor que desiste do arquivo", async (t) => {
    const pasta = gravarArquivos(t, { marca: "", "a.csv": "x".repeat(200_000) });
    const endereco = join(pasta, "a.csv");
    const antes = proximoLivre(pasta);
    const leitor = criarArquivoDoDisco(endereco, fs.statSync(endereco)).stream().getReader();
    assert.equal((await leitor.read()).done, false);
    assert.notEqual(proximoLivre(pasta), antes, "o arquivo devia estar aberto no meio da leitura");

    await leitor.cancel();

    assert.equal(proximoLivre(pasta), antes);
  });

  it("depois de um arquivo que mudou no meio", async (t) => {
    const nome = "clientes.csv";
    const pasta = gravarArquivos(t, { marca: "", [nome]: PLANILHAS[nome] ?? "" });
    const antes = proximoLivre(pasta);
    vigiarAberturas(t, (vez) => {
      if (vez === 2) fs.appendFileSync(join(pasta, nome), "\n");
    });

    assert.equal((await rodarComando(pasta, [nome])).codigo, 2);

    assert.equal(proximoLivre(pasta), antes);
  });

  it("controle: um arquivo esquecido aberto muda o próximo livre", (t) => {
    const pasta = gravarArquivos(t, { marca: "" });
    const antes = proximoLivre(pasta);
    const esquecido = fs.openSync(join(pasta, "marca"), "r");
    t.after(() => fs.closeSync(esquecido));

    assert.notEqual(proximoLivre(pasta), antes);
  });
});
