/**
 * @file Monta na memória a planilha de "Ver com uma planilha de exemplo".
 *
 * Ela não é um arquivo do site: buscá-lo pediria rede, e o repositório não guarda CPF nem CNPJ
 * válido (ADR-5 da spec 004). Os documentos daqui são números em sequência, com os verificadores
 * calculados na hora, e a planilha passa pelo motor como qualquer outra.
 *
 * O começo da página mostra um trecho do resultado dela. Uma mudança aqui muda também o
 * `index.html`, e o `test/pagina/exemplo.test.js` compara os dois.
 */

// @ts-check

import { completarCnpj, completarCpf } from "../motor/digitos.js";
import { somarCrc32 } from "../motor/planilha/xlsx/crc32.js";
import { letraDaColuna } from "../textos/frases.js";

/**
 * O valor de uma célula; `null` na que fica vazia.
 *
 * @typedef {string | number | null} Celula
 */

// ---------------------------------------------------------------------------
// OS DADOS
// ---------------------------------------------------------------------------

// As linhas de cada aba, sem a do cabeçalho.
const CLIENTES = 512;
const FORNECEDORES = 38;

// Os primeiros clientes têm o CPF gravado como número, que perde os zeros do começo; os últimos não
// têm nenhum. No meio, alguns compram mais de uma vez.
const SEM_OS_ZEROS = 23;
const COM_CPF = 489;
const CPFS_DIFERENTES = 363;
// O e-mail e o celular se repetem a partir daqui.
const CONTATOS_DIFERENTES = 400;

// Uma coluna em que nada é procurado: ela aparece na lista das colunas sem achado.
const CIDADES = ["Recife", "Olinda", "Caruaru", "Natal"];

/**
 * Cria um CPF fictício com a pontuação de costume.
 *
 * @param {number} ordem A posição dele na sequência, a partir de 1.
 * @returns {string} O CPF.
 */
const criarCpf = (ordem) =>
  completarCpf(`2${String(ordem).padStart(8, "0")}`).replace(
    /^(...)(...)(...)(..)$/,
    "$1.$2.$3-$4",
  );

/**
 * Cria um CNPJ fictício com a pontuação de costume.
 *
 * @param {number} ordem A posição dele na sequência, a partir de 1.
 * @returns {string} O CNPJ.
 */
const criarCnpj = (ordem) =>
  completarCnpj(`20${String(ordem).padStart(6, "0")}0001`).replace(
    /^(..)(...)(...)(....)(..)$/,
    "$1.$2.$3/$4-$5",
  );

/**
 * Cria o que está na coluna do CPF de um cliente.
 *
 * @param {number} i A posição do cliente, a partir de 0.
 * @returns {Celula} O CPF como texto, como número ou nenhum.
 */
const criarDocumento = (i) => {
  if (i < SEM_OS_ZEROS) return Number(completarCpf(`051${String(i + 1).padStart(6, "0")}`));
  return i < COM_CPF ? criarCpf((i % CPFS_DIFERENTES) + 1) : null;
};

/**
 * Cria a aba dos clientes.
 *
 * @returns {Celula[][]} As linhas, com a do cabeçalho.
 */
const criarClientes = () => {
  // Os CPFs que passam despercebidos, pelo número da linha na planilha. Não se repetem na coluna.
  /** @type {Record<number, string>} */
  const comCpf = {
    43: `nota no CPF ${criarCpf(381)}, da irmã`,
    189: `retirada por ${criarCpf(382)}`,
    308: `CPF do marido: ${criarCpf(383)}`,
  };
  return [
    [
      "Pedido",
      "Cliente",
      "Documento",
      "E-mail",
      "Celular",
      "Cidade",
      "Observações",
      "Cadastro antigo",
    ],
    ...Array.from({ length: CLIENTES }, (_, i) => {
      const contato = i % CONTATOS_DIFERENTES;
      return [
        // Com 11 dígitos, como um CPF: alguns passam no cálculo por acaso.
        String(70_000_000_000 + i * 7_919),
        `Cliente ${i + 1}`,
        criarDocumento(i),
        i % 6 === 0 ? null : `cliente${contato}@exemplo.com.br`,
        `(81) 9${8_000 + contato}-${1_000 + contato * 7}`,
        CIDADES[i % CIDADES.length] ?? null,
        comCpf[i + 2] ?? (i % 9 === 0 ? "entregar à tarde" : null),
        i % 3 === 0 ? `***.${100 + i}.${200 + i}-**` : null,
      ];
    }),
  ];
};

/**
 * Cria a aba dos fornecedores.
 *
 * @returns {Celula[][]} As linhas, com a do cabeçalho.
 */
const criarFornecedores = () => {
  // O microempreendedor individual pode ter o CPF no nome da empresa.
  /** @type {Record<number, string>} */
  const comCpf = {
    8: `Fornecedor 7 ${criarCpf(391)}`,
    23: `Fornecedor 22 ${criarCpf(392)}`,
  };
  return [
    ["Razão social", "CNPJ", "Telefone"],
    ...Array.from({ length: FORNECEDORES }, (_, i) => [
      comCpf[i + 2] ?? `Fornecedor ${i + 1} Ltda`,
      criarCnpj(i + 1),
      `(81) 3${333 + i}-44${10 + i}`,
    ]),
  ];
};

// ---------------------------------------------------------------------------
// O XLSX
// Só o que esta planilha usa. Os textos são todos daqui, e nenhum tem um caractere que o XML peça
// para trocar por uma referência.
// ---------------------------------------------------------------------------

// Os nomes que o formato exige, iguais em toda planilha.
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const DO_PACOTE = "http://schemas.openxmlformats.org/package/2006";
const DO_OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const DA_PLANILHA = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const TIPO = "application/vnd.openxmlformats-officedocument.spreadsheetml";

/**
 * Escreve uma aba.
 *
 * @param {Celula[][]} linhas As linhas, a partir da primeira.
 * @param {string} [colunas=""] A descrição das colunas, para esconder uma.
 * @returns {string} O XML dela.
 */
const escreverAba = (linhas, colunas = "") => {
  const escritas = linhas.map((valores, i) => {
    const celulas = valores.map((valor, j) => {
      if (valor === null) return "";
      const endereco = `${letraDaColuna(j + 1)}${i + 1}`;
      return typeof valor === "number"
        ? `<c r="${endereco}"><v>${valor}</v></c>`
        : `<c r="${endereco}" t="inlineStr"><is><t>${valor}</t></is></c>`;
    });
    return `<row r="${i + 1}">${celulas.join("")}</row>`;
  });
  return `${XML}<worksheet xmlns="${DA_PLANILHA}">${colunas}<sheetData>${escritas.join("")}</sheetData></worksheet>`;
};

/**
 * Escreve o que uma parte aponta.
 *
 * @param {[tipo: string, alvo: string][]} alvos O tipo e o caminho de cada parte apontada.
 * @returns {string} O XML das relações, numeradas a partir de `r1`.
 */
const escreverRelacoes = (alvos) => {
  const relacoes = alvos.map(
    ([tipo, alvo], i) =>
      `<Relationship Id="r${i + 1}" Type="${DO_OFFICE}/${tipo}" Target="${alvo}"/>`,
  );
  return `${XML}<Relationships xmlns="${DO_PACOTE}/relationships">${relacoes.join("")}</Relationships>`;
};

/**
 * Escreve as partes da planilha.
 *
 * @returns {[caminho: string, conteudo: string][]} O caminho de cada uma dentro do ZIP e o XML.
 */
const escreverPartes = () => [
  [
    "[Content_Types].xml",
    `${XML}<Types xmlns="${DO_PACOTE}/content-types">` +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      `<Override PartName="/xl/workbook.xml" ContentType="${TIPO}.sheet.main+xml"/>` +
      `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="${TIPO}.worksheet+xml"/>` +
      `<Override PartName="/xl/worksheets/sheet2.xml" ContentType="${TIPO}.worksheet+xml"/>` +
      `<Override PartName="/xl/comments1.xml" ContentType="${TIPO}.comments+xml"/></Types>`,
  ],
  ["_rels/.rels", escreverRelacoes([["officeDocument", "xl/workbook.xml"]])],
  [
    "xl/workbook.xml",
    `${XML}<workbook xmlns="${DA_PLANILHA}" xmlns:r="${DO_OFFICE}"><sheets>` +
      '<sheet name="Clientes" sheetId="1" r:id="r1"/>' +
      '<sheet name="Fornecedores" sheetId="2" state="hidden" r:id="r2"/></sheets></workbook>',
  ],
  [
    "xl/_rels/workbook.xml.rels",
    escreverRelacoes([
      ["worksheet", "worksheets/sheet1.xml"],
      ["worksheet", "worksheets/sheet2.xml"],
    ]),
  ],
  [
    "xl/worksheets/sheet1.xml",
    escreverAba(criarClientes(), '<cols><col min="8" max="8" width="9" hidden="1"/></cols>'),
  ],
  ["xl/worksheets/_rels/sheet1.xml.rels", escreverRelacoes([["comments", "../comments1.xml"]])],
  ["xl/worksheets/sheet2.xml", escreverAba(criarFornecedores())],
  [
    "xl/comments1.xml",
    `${XML}<comments xmlns="${DA_PLANILHA}"><authors><author>Vendas</author></authors>` +
      '<commentList><comment ref="G2" authorId="0"><text><t>Confirmar o horário</t></text>' +
      "</comment></commentList></comments>",
  ],
];

// ---------------------------------------------------------------------------
// O ZIP
// ---------------------------------------------------------------------------

/**
 * Um número e quantos bytes ele ocupa.
 *
 * @typedef {[bytes: 2 | 4, valor: number]} Campo
 */

/**
 * Escreve números em sequência, do byte menor para o maior.
 *
 * @param {Campo[]} campos Os números.
 * @returns {Uint8Array<ArrayBuffer>} Os bytes.
 */
const escreverCampos = (campos) => {
  const saida = new Uint8Array(campos.reduce((total, [bytes]) => total + bytes, 0));
  const visao = new DataView(saida.buffer);
  let posicao = 0;
  for (const [bytes, valor] of campos) {
    if (bytes === 2) visao.setUint16(posicao, valor, true);
    else visao.setUint32(posicao, valor, true);
    posicao += bytes;
  }
  return saida;
};

/**
 * Soma o tamanho de vários trechos.
 *
 * @param {Uint8Array[]} trechos Os trechos.
 * @returns {number} Os bytes de todos.
 */
const medir = (trechos) => trechos.reduce((total, { length }) => total + length, 0);

/**
 * Junta as partes num ZIP, sem compactar.
 *
 * @param {[caminho: string, conteudo: string][]} partes O caminho e o texto de cada uma.
 * @returns {Uint8Array<ArrayBuffer>[]} Os bytes, em trechos.
 */
const montarZip = (partes) => {
  const utf8 = new TextEncoder();
  /** @type {Uint8Array<ArrayBuffer>[]} */
  const dados = [];
  /** @type {Uint8Array<ArrayBuffer>[]} */
  const diretorio = [];
  for (const [caminho, texto] of partes) {
    const nome = utf8.encode(caminho);
    const conteudo = utf8.encode(texto);
    const inicio = medir(dados);
    /** @type {Campo[]} */
    const descricao = [
      [2, 20], // a versão que o leitor precisa conhecer
      [2, 0], // sem senha
      [2, 0], // sem compactação
      [4, 0], // a data e a hora
      [4, somarCrc32(0, conteudo)],
      [4, conteudo.length], // o tamanho guardado
      [4, conteudo.length], // e o original
      [2, nome.length],
      [2, 0], // os campos extras
    ];
    dados.push(escreverCampos([[4, 0x04034b50], ...descricao]), nome, conteudo);
    diretorio.push(
      escreverCampos([
        [4, 0x02014b50],
        [2, 20], // a versão de quem gravou
        ...descricao,
        [2, 0], // o comentário
        [2, 0], // o disco
        [2, 0], // os atributos
        [4, 0],
        [4, inicio],
      ]),
      nome,
    );
  }
  const fim = escreverCampos([
    [4, 0x06054b50],
    [4, 0], // os discos
    [2, partes.length],
    [2, partes.length],
    [4, medir(diretorio)],
    [4, medir(dados)], // onde o diretório começa
    [2, 0], // o comentário
  ]);
  return [...dados, ...diretorio, fim];
};

/**
 * Monta a planilha de exemplo.
 *
 * @returns {File} Um XLSX com duas abas, a segunda oculta, uma coluna oculta e um comentário.
 */
export const montarExemplo = () => new File(montarZip(escreverPartes()), "clientes-2025.xlsx");
