/**
 * @file Testes do resumo: o texto inteiro de cada situação, e nenhum valor da planilha nele.
 *
 * As planilhas passam pelo motor de verdade, e o texto esperado está escrito aqui por inteiro: ele
 * sai do computador da pessoa, e uma linha a mais ou a menos importa.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { lerPlanilha } from "../../public/js/motor/planilha/ler-planilha.js";
import { COMANDO } from "../../public/js/textos/frases.js";
import { escreverItem, escreverResumo } from "../../public/js/textos/resumo.js";
import { juntarAnalise } from "../ajudas/juntar-analise.js";
import { juntarEventos } from "../ajudas/juntar-eventos.js";
import { montarCnpjs, montarCpfs, pontuarCpf } from "../ajudas/montar-documentos.js";
import {
  celulaDeTexto,
  cortarNoMeio,
  estragarParte,
  montarFolha,
  montarZip,
  partesComAbas,
} from "../ajudas/montar-xlsx.js";

const [A = "", B = "", C = ""] = montarCpfs(3).map(pontuarCpf);
const [CNPJ = ""] = montarCnpjs(1);

/**
 * Escreve o resumo de alguns arquivos, analisados juntos.
 *
 * @param {Record<string, string | Uint8Array<ArrayBuffer>>} arquivos O conteúdo de cada um, pelo
 *   nome.
 * @returns {Promise<string>} O resumo.
 */
const resumir = async (arquivos) => {
  const { itens, conjunto } = await juntarAnalise(
    Object.values(arquivos).map((conteudo) => new Blob([conteudo])),
  );
  return escreverResumo(Object.keys(arquivos), itens, conjunto);
};

/**
 * Monta o conteúdo de uma aba.
 *
 * @param {string[][]} linhas As células de cada linha, a partir da A1.
 * @param {string} [descricao=""] A descrição das colunas, para esconder uma.
 * @returns {string} A folha.
 */
const montarConteudo = (linhas, descricao = "") =>
  montarFolha(
    linhas
      .map((valores, i) => {
        const celulas = valores.map((valor, j) =>
          celulaDeTexto(`${String.fromCharCode(65 + j)}${i + 1}`, valor),
        );
        return `<row r="${i + 1}">${celulas.join("")}</row>`;
      })
      .join(""),
    "",
    descricao,
  );

/**
 * Completa o texto esperado com o que todo resumo tem.
 *
 * @param {string[]} linhas As linhas do meio.
 * @returns {string} O resumo inteiro.
 */
const esperar = (...linhas) =>
  [
    "Rastrodado: resumo da análise",
    "",
    ...linhas,
    "",
    "Procurados: CPF, CNPJ, e-mail e telefone.",
    "Nomes, endereços, datas de nascimento e outros dados não são procurados.",
  ].join("\n");

const LOJA = montarConteudo([
  ["Produto", "Preço"],
  ["Lápis", "3,90"],
]);

// ---------------------------------------------------------------------------
// CADA SITUAÇÃO
// ---------------------------------------------------------------------------

describe("escreverResumo: um arquivo", () => {
  /** @type {{ caso: string, nome: string, conteudo: string | Uint8Array<ArrayBuffer>, linhas: string[] }[]} */
  const casos = [
    {
      caso: "um CSV, com linhas fora da conta e uma coluna sem nome",
      nome: "clientes.csv",
      conteudo: `Documento;;Turma\n${A};a@exemplo.com.br;1\n${B};b@exemplo.com.br;1\n;c@exemplo.com.br;2\n`,
      linhas: [
        "2 pessoas, contadas pelos CPFs diferentes.",
        "Outra linha tem dado pessoal, mas nenhum CPF. Pode haver mais gente nela.",
        "",
        "clientes.csv",
        "- coluna A (Documento): 2 de CPF. Na coluna inteira.",
        "- coluna B (sem nome): 3 de E-mail. Na coluna inteira.",
      ],
    },
    {
      caso: "um XLSX, com a aba em cada linha e o que está oculto",
      nome: "clientes.xlsx",
      conteudo: montarZip(
        partesComAbas([
          {
            nome: "Clientes",
            conteudo: montarConteudo([
              ["enviada por ana@exemplo.com.br"],
              ["Documento", "Recado", "Turma"],
              [A, "ok", "tarde"],
              [B, `falar com ${C}`, "noite"],
            ]),
            relacoes: [{ tipo: "comments", alvo: "../comments1.xml" }],
          },
          { nome: `Loja ${CNPJ}`, conteudo: montarConteudo([["CNPJ"], [CNPJ]]), estado: "hidden" },
          {
            nome: "Avisos",
            conteudo: montarConteudo(
              [["E-mail"], ["bia@exemplo.com.br"]],
              '<cols><col min="1" max="1" hidden="1"/></cols>',
            ),
          },
        ]),
      ),
      linhas: [
        "3 pessoas, contadas pelos CPFs diferentes.",
        "Outras 2 linhas têm dado pessoal, mas nenhum CPF. Pode haver mais gente nelas.",
        "",
        "clientes.xlsx",
        "- Fora das linhas da tabela, aba Clientes: E-mail, na linha 1.",
        "- aba Clientes, coluna A (Documento): 2 de CPF. Na coluna inteira.",
        "- aba Clientes, coluna B (Recado): 1 de CPF. No meio de outros valores, na linha 4.",
        "- Aviso, aba Clientes: Esta aba tem comentários, que não são lidos. Só as células são.",
        "- aba 2 (oculta), coluna A (CNPJ): 1 de CNPJ. Na coluna inteira.",
        "- aba Avisos, coluna A (E-mail, oculta): 1 de E-mail. Na coluna inteira.",
      ],
    },
    {
      caso: "nada encontrado",
      nome: "estoque.csv",
      conteudo: "Produto;Preço\nLápis;3,90\n",
      linhas: [
        "Nenhum CPF, CNPJ, e-mail ou telefone encontrado.",
        "",
        "estoque.csv",
        "- Nenhum dos dados procurados foi encontrado.",
      ],
    },
    {
      caso: "nada encontrado, com uma aba não lida e um aviso do arquivo",
      nome: "estoque.xlsx",
      conteudo: montarZip(
        partesComAbas([
          { nome: "Loja", conteudo: LOJA },
          { nome: "Metas", conteudo: "isto não é XML" },
          {
            nome: "Painel",
            conteudo: "<chartsheet/>",
            tipo: "chartsheet",
            parte: "xl/chartsheets/sheet1.xml",
          },
        ]),
      ),
      linhas: [
        "Nenhum CPF, CNPJ, e-mail ou telefone na parte lida.",
        "",
        "estoque.xlsx",
        "- Faltou ler: A aba 2 não foi lida, porque está danificada.",
        "- Nenhum dos dados procurados foi encontrado na parte lida.",
        "- Aviso: A aba 3 é só um gráfico e não tem células para ler.",
      ],
    },
    {
      caso: "o total parcial",
      nome: "vendas.xlsx",
      conteudo: montarZip(
        partesComAbas([
          {
            nome: "Vendas",
            conteudo: montarConteudo([
              ["CPF"],
              ...Array.from({ length: 2_000 }, (_, i) => [i % 2 === 0 ? A : B]),
            ]),
          },
        ]).map((parte) =>
          parte.nome === "xl/worksheets/sheet1.xml" ? estragarParte(parte, cortarNoMeio) : parte,
        ),
      ),
      linhas: [
        "Pelo menos 2 pessoas, contadas pelos CPFs diferentes.",
        "",
        "vendas.xlsx",
        "- Faltou ler: Uma parte da aba Vendas está danificada e não foi lida.",
        "- aba Vendas, coluna A (CPF): # de CPF. Em toda a parte lida da coluna.",
      ],
    },
    {
      caso: "sem como contar as pessoas",
      nome: "servidores.csv",
      conteudo: `CPF;Empresa\n***.201.301-**;${CNPJ}\n***.202.302-**;${CNPJ}\n`,
      linhas: [
        "Não há como contar as pessoas. Os CNPJs identificam empresas. Os CPFs estão com uma parte escondida, e a parte visível não basta para saber se dois são da mesma pessoa.",
        "",
        "servidores.csv",
        "- coluna A (CPF): 2 de CPF mascarado. Na coluna inteira.",
        "- coluna B (Empresa): 2 de CNPJ. Na coluna inteira.",
      ],
    },
    {
      caso: "uma primeira linha que pode não ser um cabeçalho",
      nome: "lista.csv",
      conteudo: "Ana;Recife\nBia;Olinda\nCarla;avisar em carla@exemplo.com.br\n",
      linhas: [
        "1 pessoa, contada pelos e-mails diferentes.",
        "",
        "lista.csv",
        "- coluna B (nome omitido): 1 de E-mail. No meio de outros valores, na linha 3.",
        "- Aviso: Não dá para saber se a primeira linha é um cabeçalho. Os nomes das colunas foram omitidos, porque podem ser os dados de alguém.",
      ],
    },
  ];

  for (const { caso, nome, conteudo, linhas } of casos) {
    it(`escreve: ${caso}`, async () => {
      const resumo = await resumir({ [nome]: conteudo });
      // Quantas linhas saem da aba cortada antes da falha não é o assunto daqui.
      const semQuantos =
        caso === "o total parcial" ? resumo.replace(/: \d\S* de /, ": # de ") : resumo;
      assert.equal(semQuantos, esperar(...linhas));
    });
  }
});

describe("escreverResumo: a planilha de exemplo", () => {
  it("diz no título que é um exemplo, e o resto não muda", async () => {
    const { itens, conjunto } = await juntarAnalise([new Blob([`CPF\n${A}\n`])]);
    const [titulo, ...resto] = escreverResumo(["a.csv"], itens, conjunto, true).split("\n");
    assert.equal(titulo, "Rastrodado: resumo da análise de uma planilha de exemplo");
    assert.deepEqual(resto, escreverResumo(["a.csv"], itens, conjunto).split("\n").slice(1));
  });
});

describe("escreverResumo: vários arquivos", () => {
  it("traz o total do conjunto, cada arquivo e por que um não foi lido", async () => {
    const resumo = await resumir({
      "primeira.csv": `CPF\n${A}\n${B}\n`,
      "vazia.csv": "",
      "segunda.csv": `CPF\n${B}\n${C}\n`,
    });
    assert.equal(
      resumo,
      esperar(
        "Pelo menos 3 pessoas, contadas pelos CPFs diferentes.",
        "Quem aparece em mais de um arquivo conta uma vez.",
        "",
        "primeira.csv",
        "- 2 pessoas, contadas pelos CPFs diferentes.",
        "- coluna A (CPF): 2 de CPF. Na coluna inteira.",
        "",
        "vazia.csv",
        "Não foi lido. O arquivo está vazio. Confira se é o arquivo certo.",
        "",
        "segunda.csv",
        "- 2 pessoas, contadas pelos CPFs diferentes.",
        "- coluna A (CPF): 2 de CPF. Na coluna inteira.",
      ),
    );
  });

  it("sem achados, diz que é só da parte lida se um foi recusado", async () => {
    const resumo = await resumir({ "estoque.csv": "Produto;Preço\nLápis;3,90\n", "vazia.csv": "" });
    const [, , conta] = resumo.split("\n");
    assert.equal(conta, "Nenhum CPF, CNPJ, e-mail ou telefone na parte lida.");
  });
});

describe("escreverItem: quando quem fala é o comando", () => {
  it("diz o comando na recusa", async () => {
    const { itens } = await juntarAnalise([new Blob([""])]);
    const [item] = itens;
    assert.ok(item?.tipo === "recusa");
    assert.deepEqual(escreverItem({ ...item, motivo: "falha-interna" }, true, COMANDO), [
      "Não foi lido. O comando teve um erro ao ler este arquivo. Tente de novo. Se o erro continuar, avise pelo código-fonte, sem anexar a planilha.",
    ]);
  });

  it("diz o comando no que faltou ler", async () => {
    const { itens } = await juntarAnalise([new Blob([`CPF\n${A}\n`])]);
    const [item] = itens;
    assert.ok(item?.tipo === "planilha");
    const comFalta = {
      ...item,
      avisos: [{ codigo: /** @type {const} */ ("limite-de-distintos") }],
    };
    assert.equal(
      escreverItem(comFalta, true, COMANDO)[0],
      "- Faltou ler: Há mais valores diferentes do que o comando consegue guardar.",
    );
  });
});

// ---------------------------------------------------------------------------
// O QUE NÃO PODE SAIR
// ---------------------------------------------------------------------------

describe("escreverResumo: os nomes que vêm de fora", () => {
  const OMITIDO = "arquivo 2 (nome omitido, porque contém um dos dados procurados)";
  const semPontos = A.replace(/\D/g, "");

  for (const { caso, nome, escrito } of [
    { caso: "com um CPF", nome: `ficha ${A}.csv`, escrito: OMITIDO },
    { caso: "com um e-mail", nome: "de ana@exemplo.com.br.csv", escrito: OMITIDO },
    {
      caso: "com um CPF que um caractere de inversão divide",
      nome: `${semPontos.slice(0, 5)}\u{202E}${semPontos.slice(5)}.csv`,
      escrito: OMITIDO,
    },
    {
      caso: "com um CPF que um caractere de controle divide",
      nome: `${semPontos.slice(0, 5)}\u{7}${semPontos.slice(5)}.csv`,
      escrito: OMITIDO,
    },
    {
      caso: "com um CPF que o corte dividiria",
      nome: `${"x".repeat(112)} ${semPontos}.csv`,
      escrito: OMITIDO,
    },
    { caso: "só com caracteres que não aparecem", nome: "\u{202E}\u{7}", escrito: "arquivo 2" },
    {
      caso: "com uma quebra de linha e uma inversão",
      nome: "a\nb\u{202E}.csv",
      escrito: "a b.csv",
    },
  ]) {
    it(`o arquivo ${caso}`, async () => {
      const resumo = await resumir({ "um.csv": `CPF\n${B}\n`, [nome]: `CPF\n${C}\n` });
      // A linha do nome do segundo: depois do total, do primeiro e das linhas em branco. A falha
      // não mostra o nome, que pode trazer um documento.
      assert.ok(resumo.split("\n")[9] === escrito, "o nome não saiu como devia");
    });
  }

  it("a aba e a coluna também saem numa linha só, sem inversão", async () => {
    const nome = "Ven\u{202E}das";
    const conteudo = montarConteudo([["Do\u{202E}cumento&#10;principal"], [A], [B]]);
    const resumo = await resumir({ "a.xlsx": montarZip(partesComAbas([{ nome, conteudo }])) });
    assert.ok(resumo.includes("\n- aba Vendas, coluna A (Documento principal): 2 de CPF."));
  });
});

describe("escreverResumo: os valores da planilha", () => {
  it("nenhum aparece, estejam onde estiverem", async () => {
    const [noCabecalho = "", naAba = "", noTitulo = "", noArquivo = ""] = montarCpfs(4, "7");
    const naCelula = [A, "plantado@exemplo.com.br", "(81) 98765-4321", "texto comum plantado"];
    const conteudo = montarZip(
      partesComAbas([
        {
          nome: `Ficha ${naAba}`,
          conteudo: montarConteudo([
            [`Relação de ${noTitulo}`],
            ["Documento", "E-mail", "Celular", "Recado", `Ficha ${noCabecalho}`],
            [...naCelula, "ok"],
            [B, "b@exemplo.com.br", "(81) 98765-1234", `avisar ${C}`, "ok"],
          ]),
        },
      ]),
    );
    const plantados = [...naCelula, B, C, noCabecalho, naAba, noTitulo];

    // Controle: o leitor entrega todos eles.
    const lido = JSON.stringify(await juntarEventos(lerPlanilha(new Blob([conteudo]))));
    assert.equal(plantados.filter((valor) => lido.includes(valor)).length, plantados.length);

    const resumo = await resumir({ [`ficha ${noArquivo}.xlsx`]: conteudo });
    // O resultado desta planilha está mesmo ali.
    assert.ok(resumo.includes("coluna C (Celular): 2 de Telefone."));
    assert.equal([...plantados, noArquivo].filter((valor) => resumo.includes(valor)).length, 0);
  });
});
