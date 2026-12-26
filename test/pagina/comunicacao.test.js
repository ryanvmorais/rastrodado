/**
 * @file Testes do apoio à comunicação de incidente: o texto inteiro de cada situação.
 *
 * As planilhas passam pelo motor de verdade. As perguntas e as opções do formulário da ANPD estão
 * escritas aqui por extenso, como no formulário conferido, e não vêm do módulo: mudar uma lá sem
 * mudar aqui reprova (RNF-03 da spec 006).
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { lerPlanilha } from "../../public/js/motor/planilha/ler-planilha.js";
import { escreverComunicacao, montarConteudo } from "../../public/js/pagina/comunicacao.js";
import { juntarAnalise } from "../ajudas/juntar-analise.js";
import { juntarEventos } from "../ajudas/juntar-eventos.js";
import { montarCnpjs, montarCpfs, pontuarCpf } from "../ajudas/montar-documentos.js";
import { celulaDeTexto, montarFolha, montarZip, partesComAbas } from "../ajudas/montar-xlsx.js";

/** @import { Conteudo } from "../../public/js/pagina/comunicacao.js" */

const [A = "", B = "", C = ""] = montarCpfs(3).map(pontuarCpf);
const [CNPJ = ""] = montarCnpjs(1);

/**
 * Monta o conteúdo do apoio de alguns arquivos, analisados juntos.
 *
 * @param {Record<string, string | Uint8Array<ArrayBuffer>>} arquivos O que há em cada um, pelo
 *   nome.
 * @param {boolean} [exemplo] Se é a planilha de exemplo.
 * @returns {Promise<Conteudo | null>} O conteúdo.
 */
const montar = async (arquivos, exemplo) => {
  const { itens, conjunto } = await juntarAnalise(
    Object.values(arquivos).map((conteudo) => new Blob([conteudo])),
  );
  return montarConteudo(Object.keys(arquivos), itens, conjunto, exemplo);
};

/**
 * Escreve o texto de apoio de alguns arquivos em que há pelo menos um dado.
 *
 * @param {Record<string, string | Uint8Array<ArrayBuffer>>} arquivos Como no `montar`.
 * @param {boolean} [exemplo] Como no `montar`.
 * @returns {Promise<string>} O texto.
 */
const escrever = async (arquivos, exemplo) => {
  const conteudo = await montar(arquivos, exemplo);
  assert.ok(conteudo, "nada foi encontrado");
  return escreverComunicacao(conteudo);
};

/**
 * Monta uma aba.
 *
 * @param {string[][]} linhas As células de cada linha, a partir da A1.
 * @returns {string} A folha.
 */
const montarAba = (linhas) =>
  montarFolha(
    linhas
      .map((valores, i) => {
        const celulas = valores.map((valor, j) =>
          celulaDeTexto(`${String.fromCharCode(65 + j)}${i + 1}`, valor),
        );
        return `<row r="${i + 1}">${celulas.join("")}</row>`;
      })
      .join(""),
  );

const PROTECAO =
  "- Os dados violados estavam protegidos de forma a impossibilitar a identificação de seus titulares? Há CPFs com uma parte escondida, mas outros dados da planilha podem identificar as pessoas.";

const UM_ARQUIVO = {
  ressalva: "Só vale se este arquivo for o que o incidente afetou.",
  analisados: "Arquivo analisado",
  respostas: "O QUE A PLANILHA RESPONDE",
};

const VARIOS_ARQUIVOS = {
  ressalva: "Só vale se estes arquivos forem os que o incidente afetou.",
  analisados: "Arquivos analisados",
  respostas: "O QUE AS PLANILHAS RESPONDEM",
};

/**
 * Completa o texto esperado com o que todo texto tem.
 *
 * @param {string[]} arquivos O nome de cada arquivo.
 * @param {string[]} linhas O que as planilhas respondem.
 * @param {string[]} [naoLidos=[]] O que não foi lido, uma linha por arquivo ou parte.
 * @returns {string} O texto inteiro.
 */
const esperar = (arquivos, linhas, naoLidos = []) => {
  const { ressalva, analisados, respostas } = arquivos.length === 1 ? UM_ARQUIVO : VARIOS_ARQUIVOS;
  return [
    "Rastrodado: apoio à comunicação de incidente à ANPD",
    "",
    `Ajuda a preencher uma parte do formulário da ANPD e não é a comunicação. ${ressalva}`,
    `${analisados}: ${arquivos.join("; ")}`,
    "",
    respostas,
    "",
    ...linhas,
    ...(naoLidos.length === 0
      ? []
      : [
          "",
          "O QUE NÃO FOI LIDO",
          "",
          ...naoLidos,
          "No que não foi lido, pode haver outros tipos de dados e outros titulares.",
        ]),
    "",
    "O QUE FALTA VOCÊ RESPONDER",
    "",
    "- Se aplicável, quais os tipos de dados pessoais sensíveis foram violados? Saúde, religião, opinião política, origem racial ou étnica, biometria e outros.",
    "- Quais os demais tipos de dados pessoais violados? O Rastrodado só procura CPF, CNPJ, e-mail e telefone. Confira se há outros, como nome, endereço, data de nascimento, RG, cartão e senha.",
    ...(linhas.some((linha) => linha.startsWith("- CPF mascarado,")) ? [PROTECAO] : []),
    "- Qual o número total de titulares cujos dados são tratados nas atividades afetadas pelo incidente? Todas as pessoas cujos dados a atividade usa, e não só as da planilha.",
    "- Crianças e/ou adolescentes: Quantos dos titulares afetados são crianças ou adolescentes.",
    "- Outros titulares vulneráveis: Quantos são. O regulamento pede também o número de idosos.",
    "- Informe o quantitativo de titulares afetados, por categoria: Clientes, funcionários, alunos, pacientes e outras.",
    "",
    "As outras partes do formulário, como datas, causa, riscos e medidas de segurança, também dependem de você.",
    "Os tipos de dados e o número de titulares também servem ao registro interno do incidente, que o regulamento pede mesmo quando não há comunicação.",
    "",
    "Os prazos e os casos em que é preciso comunicar estão na página da ANPD. O formulário foi conferido em 25/12/2026 e pode ter mudado.",
    "https://www.gov.br/anpd/pt-br/canais_atendimento/agente-de-tratamento/comunicado-de-incidente-de-seguranca-cis/comunicacao-de-incidentes-de-seguranca",
  ].join("\n");
};

// ---------------------------------------------------------------------------
// O TEXTO INTEIRO
// ---------------------------------------------------------------------------

describe("escreverComunicacao: um arquivo", () => {
  /** @type {{ caso: string, nome: string, conteudo: string | Uint8Array<ArrayBuffer>, linhas: string[], naoLidos?: string[] }[]} */
  const casos = [
    {
      caso: "todos os tipos, em várias abas e fora das linhas da tabela",
      nome: "clientes.xlsx",
      conteudo: montarZip(
        partesComAbas([
          {
            nome: "Clientes",
            conteudo: montarAba([
              ["enviada por ana@exemplo.com.br"],
              ["Documento", "Recado", "Celular", "Cadastro antigo"],
              [A, "ok", "(81) 98765-4321", "***.201.301-**"],
              [B, `falar com ${C}`, "(81) 98765-1234", "***.202.302-**"],
            ]),
          },
          {
            nome: `Loja ${CNPJ}`,
            conteudo: montarAba([
              ["CNPJ", `Ficha ${A}`],
              [CNPJ, "bia@exemplo.com.br"],
            ]),
          },
        ]),
      ),
      linhas: [
        "Quais os demais tipos de dados pessoais violados?",
        '- Marque "Número de documentos de identificação oficial" (CPF e CPF mascarado)',
        '- Marque "Dados de contato" (e-mail e telefone)',
        "Pode haver outras opções a marcar: veja o que falta responder.",
        "",
        "Descreva os tipos de dados pessoais não sensíveis violados",
        "- CPF, 4 no total",
        "  - aba Clientes, coluna A (Documento): 2",
        "  - aba Clientes, coluna B (Recado): 1",
        "  - aba 2, fora das linhas da tabela: 1",
        "- CPF mascarado, 2 no total",
        "  - aba Clientes, coluna D (Cadastro antigo): 2",
        "- CNPJ, 1 no total",
        "  - aba 2, coluna A (CNPJ): 1",
        "- E-mail, 2 no total",
        "  - aba Clientes, fora das linhas da tabela: 1",
        "  - aba 2, coluna B (nome omitido): 1",
        "- Telefone, 2 no total",
        "  - aba Clientes, coluna C (Celular): 2",
        "O CPF mascarado está com uma parte do número escondida.",
        "O CNPJ identifica empresas e não entra na conta de pessoas. O de um MEI ou de um empresário individual está ligado a uma pessoa.",
        "",
        "Total de titulares afetados",
        "3 pessoas, contadas pelos CPFs diferentes. Titulares são as pessoas a quem os dados se referem. Outras 2 linhas têm dado pessoal, mas nenhum CPF. Pode haver mais gente nelas.",
      ],
    },
    {
      caso: "só um tipo, num CSV, sem linhas fora da conta",
      nome: "contatos.csv",
      conteudo: "Turma;\n1;a@exemplo.com.br\n2;b@exemplo.com.br\n",
      linhas: [
        "Quais os demais tipos de dados pessoais violados?",
        '- Marque "Dados de contato" (e-mail)',
        "Pode haver outras opções a marcar: veja o que falta responder.",
        "",
        "Descreva os tipos de dados pessoais não sensíveis violados",
        "- E-mail, 2 no total",
        "  - coluna B (sem nome): 2",
        "",
        "Total de titulares afetados",
        "2 pessoas, contadas pelos e-mails diferentes. Titulares são as pessoas a quem os dados se referem.",
      ],
    },
    {
      caso: "só CNPJ, sem opção a marcar e sem um total",
      nome: "fornecedores.csv",
      conteudo: `Empresa;CNPJ\nLoja;${CNPJ}\n`,
      linhas: [
        "Quais os demais tipos de dados pessoais violados?",
        "Nenhuma opção do formulário corresponde ao que foi encontrado. Pode haver outras a marcar: veja o que falta responder.",
        "",
        "Descreva os tipos de dados pessoais não sensíveis violados",
        "- CNPJ, 1 no total",
        "  - coluna B (CNPJ): 1",
        "O CNPJ identifica empresas e não entra na conta de pessoas. O de um MEI ou de um empresário individual está ligado a uma pessoa.",
        "",
        "Total de titulares afetados",
        "Não há como contar as pessoas. Só foram encontrados CNPJs, que identificam empresas. Titulares são as pessoas a quem os dados se referem.",
      ],
    },
    {
      caso: "só CPF mascarado, com a pergunta da proteção e sem um total",
      nome: "servidores.csv",
      conteudo: "Ordem;CPF\n1;***.201.301-**\n2;***.202.302-**\n",
      linhas: [
        "Quais os demais tipos de dados pessoais violados?",
        '- Marque "Número de documentos de identificação oficial" (CPF mascarado)',
        "Pode haver outras opções a marcar: veja o que falta responder.",
        "",
        "Descreva os tipos de dados pessoais não sensíveis violados",
        "- CPF mascarado, 2 no total",
        "  - coluna B (CPF): 2",
        "O CPF mascarado está com uma parte do número escondida.",
        "",
        "Total de titulares afetados",
        "Não há como contar as pessoas. Os CPFs estão com uma parte escondida, e a parte visível não basta para saber se dois são da mesma pessoa. Titulares são as pessoas a quem os dados se referem.",
      ],
    },
    {
      caso: "uma aba que não foi lida, com o total parcial",
      nome: "vendas.xlsx",
      conteudo: montarZip(
        partesComAbas([
          { nome: "Vendas", conteudo: montarAba([["CPF"], [A], [B]]) },
          { nome: "Metas", conteudo: "isto não é XML" },
        ]),
      ),
      linhas: [
        "Quais os demais tipos de dados pessoais violados?",
        '- Marque "Número de documentos de identificação oficial" (CPF)',
        "Pode haver outras opções a marcar: veja o que falta responder.",
        "",
        "Descreva os tipos de dados pessoais não sensíveis violados",
        "- CPF, 2 no total",
        "  - aba Vendas, coluna A (CPF): 2",
        "",
        "Total de titulares afetados",
        "Pelo menos 2 pessoas, contadas pelos CPFs diferentes. Titulares são as pessoas a quem os dados se referem.",
      ],
      naoLidos: ["- A aba 2 não foi lida, porque está danificada."],
    },
  ];

  for (const { caso, nome, conteudo, linhas, naoLidos } of casos) {
    it(`escreve: ${caso}`, async () => {
      assert.equal(await escrever({ [nome]: conteudo }), esperar([nome], linhas, naoLidos));
    });
  }

  it("troca pela posição o nome de arquivo com um dos dados procurados", async () => {
    const texto = await escrever({ [`ficha ${A}.csv`]: `CPF\n${B}\n` });
    // A falha não mostra a linha, que pode trazer o documento.
    assert.ok(
      texto.split("\n")[3] ===
        "Arquivo analisado: arquivo 1 (nome omitido, porque contém um dos dados procurados)",
      "o nome não saiu como devia",
    );
  });
});

describe("escreverComunicacao: vários arquivos", () => {
  // O recusado fica no meio: um nome tirado da posição errada apareceria no arquivo seguinte.
  const clientes = montarZip(
    partesComAbas([
      {
        nome: "Clientes",
        conteudo: montarAba([
          ["Documento", "E-mail"],
          [A, "a@exemplo.com.br"],
          [B, "b@exemplo.com.br"],
        ]),
      },
      { nome: "Metas", conteudo: "isto não é XML" },
    ]),
  );
  const alunos = `Documento;Celular\n${B};(81) 98765-4321\n${C};\n;(81) 98765-1234\n`;

  it("traz o total do conjunto, o arquivo em cada lugar e o que não foi lido", async () => {
    const arquivos = { "clientes.xlsx": clientes, "vazia.csv": "", "alunos.csv": alunos };
    assert.equal(
      await escrever(arquivos),
      esperar(
        Object.keys(arquivos),
        [
          "Quais os demais tipos de dados pessoais violados?",
          '- Marque "Número de documentos de identificação oficial" (CPF)',
          '- Marque "Dados de contato" (e-mail e telefone)',
          "Pode haver outras opções a marcar: veja o que falta responder.",
          "",
          "Descreva os tipos de dados pessoais não sensíveis violados",
          "- CPF, 4 no total",
          "  - clientes.xlsx, aba Clientes, coluna A (Documento): 2",
          "  - alunos.csv, coluna A (Documento): 2",
          "- E-mail, 2 no total",
          "  - clientes.xlsx, aba Clientes, coluna B (E-mail): 2",
          "- Telefone, 2 no total",
          "  - alunos.csv, coluna B (Celular): 2",
          "",
          "Total de titulares afetados",
          "Pelo menos 3 pessoas, contadas pelos CPFs diferentes. Titulares são as pessoas a quem os dados se referem. Outra linha tem dado pessoal, mas nenhum CPF. Pode haver mais gente nela.",
        ],
        [
          "- clientes.xlsx: A aba 2 não foi lida, porque está danificada.",
          "- vazia.csv: não foi lido. O arquivo está vazio.",
        ],
      ),
    );
  });

  it("todos lidos inteiros: o total é exato, e não há a parte do que não foi lido", async () => {
    const arquivos = { "a.csv": `CPF\n${A}\n${B}\n`, "b.csv": `CPF\n${B}\n` };
    assert.equal(
      await escrever(arquivos),
      esperar(Object.keys(arquivos), [
        "Quais os demais tipos de dados pessoais violados?",
        '- Marque "Número de documentos de identificação oficial" (CPF)',
        "Pode haver outras opções a marcar: veja o que falta responder.",
        "",
        "Descreva os tipos de dados pessoais não sensíveis violados",
        "- CPF, 3 no total",
        "  - a.csv, coluna A (CPF): 2",
        "  - b.csv, coluna A (CPF): 1",
        "",
        "Total de titulares afetados",
        "2 pessoas, contadas pelos CPFs diferentes. Titulares são as pessoas a quem os dados se referem.",
      ]),
    );
  });
});

describe("escreverComunicacao: a planilha de exemplo", () => {
  it("diz no título que é um exemplo, e o resto não muda", async () => {
    const arquivos = { "a.csv": `CPF\n${A}\n` };
    const [titulo, ...resto] = (await escrever(arquivos, true)).split("\n");
    assert.equal(
      titulo,
      "Rastrodado: apoio à comunicação de incidente à ANPD, com uma planilha de exemplo",
    );
    assert.deepEqual(resto, (await escrever(arquivos)).split("\n").slice(1));
  });
});

// ---------------------------------------------------------------------------
// O QUE NÃO PODE SAIR
// ---------------------------------------------------------------------------

describe("escreverComunicacao: os valores da planilha", () => {
  it("nenhum aparece, estejam onde estiverem", async () => {
    const [noCabecalho = "", naAba = "", noTitulo = "", noArquivo = "", noRecusado = ""] =
      montarCpfs(5, "7");
    const naCelula = [A, "plantado@exemplo.com.br", "(81) 98765-4321", "texto comum plantado"];
    const conteudo = montarZip(
      partesComAbas([
        {
          nome: `Ficha ${naAba}`,
          conteudo: montarAba([
            [`Relação de ${noTitulo}`],
            ["Documento", "E-mail", "Celular", "Recado", `Ficha ${noCabecalho}`],
            [...naCelula, `ver ${CNPJ}`],
            [B, "b@exemplo.com.br", "(81) 98765-1234", `avisar ${C}`, "ok"],
          ]),
        },
      ]),
    );
    const plantados = [...naCelula, B, C, CNPJ, noCabecalho, naAba, noTitulo];

    // Controle: o leitor entrega todos eles.
    const lido = JSON.stringify(await juntarEventos(lerPlanilha(new Blob([conteudo]))));
    assert.equal(plantados.filter((valor) => lido.includes(valor)).length, plantados.length);

    const texto = await escrever({
      [`ficha ${noArquivo}.xlsx`]: conteudo,
      [`vazia ${noRecusado}.csv`]: "",
    });
    // Os lugares e o recusado desta análise estão mesmo ali, sem os nomes.
    const omitido = "(nome omitido, porque contém um dos dados procurados)";
    for (const linha of [
      `  - arquivo 1 ${omitido}, aba 1, coluna C (Celular): 2`,
      `  - arquivo 1 ${omitido}, aba 1, coluna E (nome omitido): 1`,
      `- arquivo 2 ${omitido}: não foi lido. O arquivo está vazio.`,
    ]) {
      assert.ok(texto.split("\n").includes(linha), `falta a linha: ${linha}`);
    }
    // A falha mostra só quantos são: o valor pode ser um documento.
    const nomes = [noArquivo, noRecusado];
    assert.equal([...plantados, ...nomes].filter((valor) => texto.includes(valor)).length, 0);
  });
});

// ---------------------------------------------------------------------------
// O CONTEÚDO
// ---------------------------------------------------------------------------

describe("montarConteudo", () => {
  it("não há conteúdo sem nenhum achado, e um CPF no mesmo arquivo basta para haver", async () => {
    const estoque = "Produto;Preço\nLápis;3,90\n";
    assert.equal(await montar({ "estoque.csv": estoque }), null);
    const conteudo = await montar({ "estoque.csv": `${estoque}Caneta;${A}\n` });
    assert.deepEqual(
      conteudo?.descricao.map(({ tipo, quantos }) => [tipo, quantos]),
      [["cpf", 1]],
    );
  });

  it("o nome da aba e o da coluna ficam separados do resto da frase", async () => {
    const abas = [{ nome: "Clientes", conteudo: montarAba([["Documento"], [A], [B]]) }];
    const conteudo = await montar({ "a.xlsx": montarZip(partesComAbas(abas)) });
    assert.deepEqual(conteudo?.descricao[0]?.lugares, [
      ["aba ", { nome: "Clientes" }, ", ", "coluna A (", { nome: "Documento" }, ")", ": 2"],
    ]);
  });

  it("com vários, o nome do arquivo também fica separado", async () => {
    const conteudo = await montar({ "a.csv": `CPF\n${A}\n`, "b.csv": "" });
    assert.deepEqual(conteudo?.descricao[0]?.lugares, [
      [{ nome: "a.csv" }, ", ", "coluna A (", { nome: "CPF" }, ")", ": 1"],
    ]);
    assert.deepEqual(conteudo?.naoLidos, [
      [{ nome: "b.csv" }, ": ", "não foi lido. O arquivo está vazio."],
    ]);
  });
});
