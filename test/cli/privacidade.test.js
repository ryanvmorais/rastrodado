/**
 * @file Testes do que o comando nunca escreve: um valor da planilha, um dado num nome e o que mexe
 * com o terminal.
 *
 * As falhas não mostram o que vazou: o log do CI é público.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { escreverCaminho, temNomeOmitido } from "../../cli/caminhos.js";
import { lerPlanilha } from "../../public/js/motor/planilha/ler-planilha.js";
import { juntarEventos } from "../ajudas/juntar-eventos.js";
import { montarCnpjs, montarCpfs, pontuarCnpj, pontuarCpf } from "../ajudas/montar-documentos.js";
import { montarConteudo, montarZip, partesComAbas } from "../ajudas/montar-xlsx.js";
import { gravarArquivos, rodarComando } from "../ajudas/rodar-comando.js";

const [A = "", B = "", NO_CABECALHO = "", NA_ABA = "", NO_TITULO = ""] =
  montarCpfs(5).map(pontuarCpf);
const [NO_ARQUIVO = "", NA_PASTA = "", NA_OPCAO = ""] = montarCpfs(3, "7").map(pontuarCpf);
const EMAIL = "plantado@exemplo.com.br";
const TELEFONE = "(81) 98765-4321";
const TEXTO = "texto comum plantado";

/**
 * Lista quais valores aparecem num texto, sem mostrar nenhum.
 *
 * @param {readonly string[]} valores Os valores.
 * @param {string} texto Onde procurar.
 * @returns {number[]} A posição de cada um que aparece, com ou sem a pontuação.
 */
const achar = (valores, texto) =>
  valores.flatMap((valor, i) =>
    texto.includes(valor) || texto.includes(valor.replace(/[.\-/]/g, "")) ? [i] : [],
  );

describe("o comando: nenhum valor da planilha sai", () => {
  const valores = [A, B, EMAIL, TELEFONE, TEXTO, NO_CABECALHO, NA_ABA, NO_TITULO];
  const xlsx = montarZip(
    partesComAbas([
      {
        nome: `Ficha ${NA_ABA}`,
        conteudo: montarConteudo([
          [`Relação de ${NO_TITULO}`],
          ["Documento", "E-mail", "Celular", "Recado", `Ficha ${NO_CABECALHO}`],
          [A, EMAIL, TELEFONE, TEXTO, "ok"],
          [B, "b@exemplo.com.br", "(81) 98765-1234", "ok", "ok"],
        ]),
      },
    ]),
  );

  it("controle: a mesma busca acha todos na entrada", async () => {
    const lido = JSON.stringify(await juntarEventos(lerPlanilha(new Blob([xlsx]))));
    assert.deepEqual(achar(valores, lido), [...valores.keys()]);
  });

  it("nem da célula, nem do cabeçalho, nem do nome da aba", async (t) => {
    const pasta = gravarArquivos(t, { "clientes.xlsx": xlsx });

    const { codigo, saida, erro } = await rodarComando(pasta, ["clientes.xlsx"]);

    assert.equal(codigo, 1);
    // O resultado desta planilha está mesmo ali.
    assert.ok(saida.includes("- aba 1, coluna C (Celular): 2 de Telefone. Na coluna inteira."));
    assert.deepEqual(achar(valores, saida + erro), []);
  });

  it("nem do nome do arquivo e da pasta, que dão lugar ao aviso de que foram omitidos", async (t) => {
    const caminho = `lojas/${NA_PASTA}/ficha ${NO_ARQUIVO}.csv`;
    const pasta = gravarArquivos(t, { [caminho]: `CPF\n${A}\n` });

    const { codigo, saida, erro } = await rodarComando(pasta, [caminho]);

    assert.deepEqual([codigo, erro], [1, ""]);
    assert.ok(saida.startsWith("lojas/[nome omitido]/[nome omitido]\n"), "o caminho saiu errado");
    assert.deepEqual(achar([A, NA_PASTA, NO_ARQUIVO], saida), []);
  });

  it("em JSON, nem da planilha, nem do arquivo e da pasta, nem do que ficou de fora", async (t) => {
    const pasta = gravarArquivos(t, {
      "clientes.xlsx": xlsx,
      [`lojas/${NA_PASTA}/ficha ${NO_ARQUIVO}.csv`]: `CPF\n${A}\n`,
    });
    const argumentos = [
      "clientes.xlsx",
      "lojas",
      `lojas/${NO_ARQUIVO}`,
      "--json",
      "--ignorar",
      `lojas/${NA_OPCAO}*`,
    ];

    const { codigo, saida, erro } = await rodarComando(pasta, argumentos);

    assert.equal(codigo, 2);
    // Lido, e não só o texto: um valor escapado passaria pela busca.
    const documento = JSON.parse(saida);
    const lido = JSON.stringify(documento);
    assert.deepEqual(achar([...valores, NA_PASTA, NO_ARQUIVO, NA_OPCAO], saida + lido + erro), []);
    // Os três lugares estão mesmo no documento, com o aviso de que o nome foi omitido.
    const { arquivos, foraDaAnalise } = documento;
    const [ficha] = arquivos[0].tabelas;
    assert.ok(
      [ficha, ficha.colunas[4]].every(
        ({ nome, nomeOmitido }) => nome === null && nomeOmitido === "contem-dado",
      ),
      "o nome da aba ou o da coluna não foi omitido",
    );
    const caminhos = arquivos.map(
      (/** @type {{ caminho: string, caminhoOmitido: boolean }} */ um) =>
        `${um.caminho}: ${um.caminhoOmitido}`,
    );
    assert.ok(
      caminhos.join("\n") ===
        "clientes.xlsx: false\nlojas/[nome omitido]/[nome omitido] (arquivo 2 de 3): true",
      "os caminhos saíram errados",
    );
    assert.ok(
      foraDaAnalise.naoAbertos[0].caminho === "lojas/[nome omitido] (arquivo 3 de 3)" &&
        foraDaAnalise.padroesSemUso[0] === "lojas/[nome omitido]",
      "o que ficou de fora saiu errado",
    );
  });

  it("com vários arquivos, a posição na lista vem ao lado do nome omitido", async (t) => {
    const pasta = gravarArquivos(t, {
      "estoque.csv": "Produto;Preço\nLápis;3,90\n",
      [`lojas/${NO_ARQUIVO}.csv`]: `CPF\n${A}\n`,
    });
    const lista = [
      "estoque.csv",
      // O repetido não ocupa uma posição.
      "./estoque.csv",
      `lojas/${NA_PASTA}.csv`,
      `lojas/${NO_ARQUIVO}.csv`,
    ];

    const { codigo, saida, erro } = await rodarComando(pasta, lista);

    assert.equal(codigo, 2);
    // Também o que não existe tem uma: é por ela que a pessoa o acha no que digitou.
    assert.ok(
      erro === "Não encontrei lojas/[nome omitido] (arquivo 2 de 3).\n",
      "a mensagem de erro não é a esperada",
    );
    assert.ok(saida.startsWith("lojas/[nome omitido] (arquivo 3 de 3)\n"), "o caminho saiu errado");
    assert.deepEqual(achar([A, NA_PASTA, NO_ARQUIVO], saida + erro), []);
  });

  it("nem do nome de uma subpasta, no resultado e no aviso do que não foi aberto", async (t) => {
    const pasta = gravarArquivos(t, {
      "estoque.csv": "Produto;Preço\nLápis;3,90\n",
      [`lojas/${NA_PASTA}/clientes.csv`]: `CPF\n${A}\n`,
    });

    const { codigo, saida, erro } = await rodarComando(pasta, [".", `lojas/${NO_ARQUIVO}`]);

    assert.equal(codigo, 2);
    assert.ok(
      erro === "Não encontrei lojas/[nome omitido] (arquivo 3 de 3).\n",
      "a mensagem de erro não é a esperada",
    );
    assert.ok(
      saida.startsWith("lojas/[nome omitido]/clientes.csv (arquivo 2 de 3)\n"),
      "o caminho saiu errado",
    );
    assert.deepEqual(achar([A, NA_PASTA, NO_ARQUIVO], saida + erro), []);
  });

  it("nem do nome da pasta em que não havia nenhuma planilha", async (t) => {
    const pasta = gravarArquivos(t, { [`${NA_PASTA}/leia.md`]: "x" });

    const { codigo, saida, erro } = await rodarComando(pasta, [NA_PASTA]);

    assert.deepEqual([codigo, erro], [0, ""]);
    assert.ok(
      saida === "Nenhuma planilha encontrada em [nome omitido]. Nada foi analisado.\n",
      "a mensagem não é a esperada",
    );
  });

  it("nem do padrão do --ignorar que não serviu para nada", async (t) => {
    const pasta = gravarArquivos(t, { "estoque.csv": "Produto;Preço\nLápis;3,90\n" });
    const argumentos = ["estoque.csv", "--ignorar", `lojas/${NA_OPCAO}*`];

    const { codigo, erro } = await rodarComando(pasta, argumentos);

    assert.equal(codigo, 0);
    assert.ok(
      erro ===
        "Nenhum arquivo casou com --ignorar lojas/[nome omitido]. Confira se ele está escrito certo.\n",
      "a mensagem de erro não é a esperada",
    );
  });

  for (const { caso, argumentos, esperado } of [
    {
      caso: "do caminho que não existe",
      argumentos: [`lojas/${NO_ARQUIVO}.csv`],
      esperado: "Não encontrei lojas/[nome omitido].\n",
    },
    {
      caso: "da opção errada",
      argumentos: [`--${NA_OPCAO}`],
      esperado: "Não conheço a opção [nome omitido]. Veja as opções com: rastrodado --ajuda\n",
    },
    {
      caso: "do valor de uma opção errada",
      argumentos: [`--procurar=${NA_OPCAO}`],
      esperado: "Não conheço a opção --procurar. Veja as opções com: rastrodado --ajuda\n",
    },
    {
      caso: "do tipo que não existe",
      argumentos: ["a.csv", "--tipos", `cpf,${NA_OPCAO}`],
      esperado:
        "Não conheço o tipo [nome omitido]. Os tipos são: cpf, cpf-mascarado, cnpj, email e telefone.\n",
    },
  ]) {
    it(`nem ${caso}`, async (t) => {
      const { codigo, saida, erro } = await rodarComando(gravarArquivos(t), argumentos);

      assert.deepEqual([codigo, saida], [2, ""]);
      assert.ok(erro === esperado, "a mensagem de erro não é a esperada");
    });
  }
});

describe("escreverCaminho", () => {
  const [CNPJ = ""] = montarCnpjs(1).map(pontuarCnpj);
  const semPontos = A.replace(/\D/g, "");

  for (const { caso, caminho, escrito } of [
    { caso: "um caminho comum", caminho: "lojas/2026/a b.csv", escrito: "lojas/2026/a b.csv" },
    { caso: "a partir da raiz", caminho: "/lojas/a.csv", escrito: "/lojas/a.csv" },
    { caso: "com pastas acima", caminho: "../../a.csv", escrito: "../../a.csv" },
    {
      caso: "com um nome longo, que não é cortado",
      caminho: `${"x".repeat(200)}.csv`,
      escrito: `${"x".repeat(200)}.csv`,
    },
    {
      caso: "com um e-mail numa pasta: o resto fica",
      caminho: `lojas/${EMAIL}/a.csv`,
      escrito: "lojas/[nome omitido]/a.csv",
    },
    {
      caso: "com um CNPJ cuja barra separa as pastas",
      caminho: `lojas/${CNPJ}.csv`,
      escrito: "lojas/[nome omitido]/[nome omitido]",
    },
    {
      caso: "com um CPF que um caractere de inversão divide",
      caminho: `${semPontos.slice(0, 5)}\u{202E}${semPontos.slice(5)}.csv`,
      escrito: "[nome omitido]",
    },
    {
      caso: "com um CNPJ que tem a meia-risca no lugar do hífen e a barra que separa as pastas",
      caminho: `lojas/${CNPJ.replace("-", "\u{2013}")}.csv`,
      escrito: "lojas/[nome omitido]/[nome omitido]",
    },
    {
      caso: "com sequências que mudam a cor, apagam a tela e voltam a linha",
      caminho: "a\u{1B}[31m\u{1B}[2J\r\u{9B}0m.csv",
      escrito: "a[31m[2J 0m.csv",
    },
    {
      caso: "com uma quebra de linha e uma inversão",
      caminho: "a\nb\u{202E}.csv",
      escrito: "a b.csv",
    },
    {
      caso: "com uma pasta de nome invisível",
      caminho: "lojas/\u{202E}/a.csv",
      escrito: "lojas/[nome omitido]/a.csv",
    },
  ]) {
    it(caso, () => {
      assert.ok(escreverCaminho(caminho) === escrito, "o caminho não saiu como devia");
    });
  }

  it("um nome que se parece com o aviso não é um nome omitido", () => {
    assert.equal(temNomeOmitido("lojas/[nome omitido].csv"), false);
    assert.equal(escreverCaminho("lojas/[nome omitido]", 2, 3), "lojas/[nome omitido]");
    assert.equal(temNomeOmitido(`lojas/${EMAIL}/a.csv`), true);
  });

  it("a posição só aparece com um nome omitido e mais de um arquivo na lista", () => {
    assert.equal(escreverCaminho("lojas/a.csv", 3, 40), "lojas/a.csv");
    assert.ok(escreverCaminho(`${A}.csv`, 1, 1) === "[nome omitido]", "com um só, saiu errado");
    assert.ok(
      escreverCaminho(`${A}.csv`, 1234, 5678) === "[nome omitido] (arquivo 1.234 de 5.678)",
      "com vários, saiu errado",
    );
  });

  it("com a barra invertida: separa as pastas no Windows e faz parte do nome nos outros", () => {
    const esperado = process.platform === "win32" ? "lojas/a.csv" : "lojas\\a.csv";
    assert.equal(escreverCaminho("lojas\\a.csv"), esperado);
  });
});
