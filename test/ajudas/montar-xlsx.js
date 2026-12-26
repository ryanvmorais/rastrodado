/**
 * @file Ajuda dos testes do leitor: monta os bytes de um ZIP e de um XLSX, certos ou defeituosos.
 *
 * Nenhuma planilha é versionada: cada teste monta a sua, com dados inventados, e troca só a parte
 * ou o número de que o caso trata.
 */

// @ts-check

import { crc32, deflateRawSync } from "node:zlib";

/**
 * @typedef {object} Parte
 * @property {string} nome O caminho dela dentro do ZIP.
 * @property {string | Uint8Array} conteudo O que ela guarda.
 * @property {boolean} [comprimida=true] `false` para guardar os bytes como são.
 * @property {boolean} [cifrada=false] `true` para dizer que ela pede senha. O conteúdo não muda.
 * @property {number} [metodo] O método que o ZIP informa, no lugar do verdadeiro.
 * @property {number} [tamanho] O tamanho do conteúdo que o ZIP informa, no lugar do verdadeiro.
 * @property {number} [soma] O CRC-32 que o ZIP informa, no lugar do verdadeiro.
 * @property {number} [inicio] A posição que o diretório informa, no lugar da verdadeira.
 * @property {number[]} [extras] Os bytes dos campos extras dela no diretório, no lugar dos de
 *   costume.
 */

/**
 * @typedef {object} Diretorio
 * @property {number} quantidade Quantas partes ele diz ter.
 * @property {number} tamanho Os bytes dele.
 * @property {number} inicio A posição dele no arquivo.
 */

/**
 * @typedef {object} OpcoesDoZip
 * @property {boolean} [zip64=false] `true` para gravar os números no formato dos arquivos grandes.
 * @property {boolean} [tamanhosDepois=false] `true` para gravar a soma e os tamanhos de cada parte
 *   depois dela, como faz quem monta o arquivo sem voltar atrás. No lugar de costume, ficam zeros.
 * @property {string} [comentario=""] O comentário do arquivo, que vem no fim de tudo.
 * @property {(certo: Diretorio) => Partial<Diretorio>} [trocarFim] Recebe o que o fim do diretório
 *   diria e devolve o que muda.
 */

// No formato ZIP64, os campos curtos levam este valor, e o verdadeiro vai para outro lugar.
const NO_ZIP64 = 0xffffffff;
const QUANTIDADE_NO_ZIP64 = 0xffff;

/**
 * Escreve números em sequência, do byte menor para o maior.
 *
 * @param {[bytes: 2 | 4 | 8, valor: number][]} campos O tamanho e o valor de cada um.
 * @returns {Buffer} Os bytes.
 */
const escrever = (campos) => {
  const saida = Buffer.alloc(campos.reduce((total, [bytes]) => total + bytes, 0));
  let posicao = 0;
  for (const [bytes, valor] of campos) {
    if (bytes === 8) saida.writeBigUInt64LE(BigInt(valor), posicao);
    else saida.writeUIntLE(valor, posicao, bytes);
    posicao += bytes;
  }
  return saida;
};

/**
 * Estraga os bytes compactados de uma parte. O tamanho e o CRC-32 continuam os da parte certa.
 *
 * @param {Parte} parte A parte.
 * @param {(bytes: Buffer) => Uint8Array} estragar Recebe os bytes compactados e devolve os que vão
 *   para o arquivo.
 * @returns {Parte} A parte estragada.
 */
export const estragarParte = ({ nome, conteudo }, estragar) => {
  const original = Buffer.from(conteudo);
  return {
    nome,
    conteudo: estragar(deflateRawSync(original)),
    comprimida: false,
    metodo: 8,
    tamanho: original.length,
    soma: crc32(original),
  };
};

/**
 * Corta os bytes de uma parte no meio, para o `estragarParte`.
 *
 * @param {Buffer} bytes Os bytes compactados.
 * @returns {Buffer} A primeira metade.
 */
export const cortarNoMeio = (bytes) => bytes.subarray(0, Math.floor(bytes.length / 2));

/**
 * Monta um ZIP.
 *
 * @param {Parte[]} partes As partes, na ordem.
 * @param {OpcoesDoZip} [opcoes={}] O que foge do comum.
 * @returns {Uint8Array<ArrayBuffer>} Os bytes.
 */
export const montarZip = (
  partes,
  { zip64 = false, tamanhosDepois = false, comentario = "", trocarFim = () => ({}) } = {},
) => {
  /** @type {Buffer[]} */
  const dados = [];
  /** @type {Buffer[]} */
  const entradas = [];
  let posicao = 0;

  for (const descricao of partes) {
    const { nome, conteudo, comprimida = true, cifrada = false, inicio = posicao } = descricao;
    const bytesDoNome = Buffer.from(nome);
    const original = Buffer.from(conteudo);
    const guardado = comprimida ? deflateRawSync(original) : original;
    const { metodo = comprimida ? 8 : 0, tamanho = original.length } = descricao;
    const { soma = crc32(original) } = descricao;
    /** @type {[2 | 4, number][]} */
    const comuns = [
      [2, zip64 ? 45 : 20], // a versão que o leitor precisa conhecer
      [2, (cifrada ? 1 : 0) + (tamanhosDepois ? 8 : 0)],
      [2, metodo],
      [4, 0], // a data e a hora
    ];
    /** @type {[4, number][]} */
    const medidas = [
      [4, soma],
      [4, guardado.length],
      [4, tamanho],
    ];

    // Com tamanho diferente do dos campos extras do diretório: o leitor não pode supor que são
    // iguais.
    const extraDaParte = escrever([
      [2, 0x9999],
      [2, 4],
      [4, 0],
    ]);
    const parte = Buffer.concat([
      Buffer.from("PK\x03\x04"),
      escrever([
        ...comuns,
        ...(tamanhosDepois ? medidas.map(() => /** @type {[4, number]} */ ([4, 0])) : medidas),
        [2, bytesDoNome.length],
        [2, extraDaParte.length],
      ]),
      bytesDoNome,
      extraDaParte,
      guardado,
      ...(tamanhosDepois ? [Buffer.from("PK\x07\x08"), escrever(medidas)] : []),
    ]);

    // Um campo de outro tipo antes, porque o do ZIP64 pode não ser o primeiro.
    const deCostume = zip64
      ? escrever([
          [2, 0x9999],
          [2, 2],
          [2, 0],
          [2, 0x0001],
          [2, 24],
          [8, tamanho],
          [8, guardado.length],
          [8, inicio],
        ])
      : Buffer.alloc(0);
    const extraDoDiretorio = descricao.extras ? Buffer.from(descricao.extras) : deCostume;
    entradas.push(
      Buffer.from("PK\x01\x02"),
      escrever([
        [2, 45], // a versão de quem gravou
        ...comuns,
        [4, soma],
        [4, zip64 ? NO_ZIP64 : guardado.length],
        [4, zip64 ? NO_ZIP64 : tamanho],
        [2, bytesDoNome.length],
        [2, extraDoDiretorio.length],
        [2, 0], // o comentário da parte
        [2, 0], // o disco
        [2, 0], // os atributos
        [4, 0],
        [4, zip64 ? NO_ZIP64 : inicio],
      ]),
      bytesDoNome,
      extraDoDiretorio,
    );
    dados.push(parte);
    posicao += parte.length;
  }

  const diretorio = Buffer.concat(entradas);
  const certo = { quantidade: partes.length, tamanho: diretorio.length, inicio: posicao };
  const { quantidade, tamanho, inicio } = { ...certo, ...trocarFim(certo) };

  const fimZip64 = zip64
    ? [
        Buffer.from("PK\x06\x06"),
        escrever([
          [8, 44], // o tamanho do resto deste registro
          [2, 45],
          [2, 45],
          [4, 0],
          [4, 0],
          [8, quantidade],
          [8, quantidade],
          [8, tamanho],
          [8, inicio],
        ]),
        Buffer.from("PK\x06\x07"),
        escrever([
          [4, 0],
          [8, posicao + diretorio.length],
          [4, 1],
        ]),
      ]
    : [];
  const bytesDoComentario = Buffer.from(comentario);
  const fim = [
    Buffer.from("PK\x05\x06"),
    escrever([
      [4, 0],
      [2, zip64 ? QUANTIDADE_NO_ZIP64 : quantidade],
      [2, zip64 ? QUANTIDADE_NO_ZIP64 : quantidade],
      [4, zip64 ? NO_ZIP64 : tamanho],
      [4, zip64 ? NO_ZIP64 : inicio],
      [2, bytesDoComentario.length],
    ]),
    bytesDoComentario,
  ];
  return new Uint8Array(Buffer.concat([...dados, diretorio, ...fimZip64, ...fim]));
};

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const TIPOS = "http://schemas.openxmlformats.org/package/2006/content-types";
const RELACOES = "http://schemas.openxmlformats.org/package/2006/relationships";
const RELACOES_DO_OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PLANILHA = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const TIPO_DA_PLANILHA = "application/vnd.openxmlformats-officedocument.spreadsheetml";

// Um XLSX mínimo, que o Excel abre: uma aba, com o texto escrito na própria célula.
const PARTES_DO_XLSX = {
  "[Content_Types].xml":
    `${XML}<Types xmlns="${TIPOS}">` +
    '<Default Extension="rels" ' +
    'ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    `<Override PartName="/xl/workbook.xml" ContentType="${TIPO_DA_PLANILHA}.sheet.main+xml"/>` +
    '<Override PartName="/xl/worksheets/sheet1.xml" ' +
    `ContentType="${TIPO_DA_PLANILHA}.worksheet+xml"/></Types>`,
  "_rels/.rels":
    `${XML}<Relationships xmlns="${RELACOES}">` +
    `<Relationship Id="rId1" Type="${RELACOES_DO_OFFICE}/officeDocument" ` +
    'Target="xl/workbook.xml"/></Relationships>',
  "xl/workbook.xml":
    `${XML}<workbook xmlns="${PLANILHA}" xmlns:r="${RELACOES_DO_OFFICE}">` +
    '<sheets><sheet name="Clientes" sheetId="1" r:id="rId1"/></sheets></workbook>',
  "xl/_rels/workbook.xml.rels":
    `${XML}<Relationships xmlns="${RELACOES}">` +
    `<Relationship Id="rId1" Type="${RELACOES_DO_OFFICE}/worksheet" ` +
    'Target="worksheets/sheet1.xml"/></Relationships>',
  "xl/worksheets/sheet1.xml":
    `${XML}<worksheet xmlns="${PLANILHA}"><sheetData>` +
    '<row r="1"><c r="A1" t="inlineStr"><is><t>nome</t></is></c>' +
    '<c r="B1" t="inlineStr"><is><t>idade</t></is></c></row>' +
    '<row r="2"><c r="A2" t="inlineStr"><is><t>Ana</t></is></c><c r="B2"><v>31</v></c></row>' +
    "</sheetData></worksheet>",
};

/**
 * Lista as partes de um XLSX.
 *
 * @param {Record<string, string | Uint8Array | null>} [trocas={}] O conteúdo novo de cada parte,
 *   pelo nome: a que não existe é acrescentada, e `null` tira a parte.
 * @returns {Parte[]} As partes, para mudar uma delas antes de montar o ZIP.
 */
export const partesDoXlsx = (trocas = {}) =>
  Object.entries({ ...PARTES_DO_XLSX, ...trocas }).flatMap(([nome, conteudo]) =>
    conteudo === null ? [] : [{ nome, conteudo }],
  );

/**
 * Escreve o XML de uma aba.
 *
 * @param {string} linhas Os elementos `row`.
 * @param {string} [depois=""] O que vem depois dos dados.
 * @param {string} [antes=""] O que vem antes deles, como a descrição das colunas.
 * @returns {string} A parte inteira.
 */
export const montarFolha = (linhas, depois = "", antes = "") =>
  `${XML}<worksheet xmlns="${PLANILHA}">${antes}<sheetData>${linhas}</sheetData>${depois}` +
  "</worksheet>";

/**
 * Escreve o XML da lista de textos.
 *
 * @param {string} itens Os elementos `si`.
 * @returns {string} A parte inteira.
 */
export const montarTextos = (itens) => `${XML}<sst xmlns="${PLANILHA}">${itens}</sst>`;

/**
 * Escreve uma célula com o texto nela mesma.
 *
 * @param {string} endereco O endereço, como "A1".
 * @param {string} texto O texto, já com as referências do XML.
 * @returns {string} O elemento `c`.
 */
export const celulaDeTexto = (endereco, texto) =>
  `<c r="${endereco}" t="inlineStr"><is><t>${texto}</t></is></c>`;

/**
 * Escreve uma célula que aponta para a lista de textos.
 *
 * @param {string} endereco O endereço, como "A1".
 * @param {number} indice A posição do texto na lista, a partir de 0.
 * @returns {string} O elemento `c`.
 */
export const celulaDaLista = (endereco, indice) => `<c r="${endereco}" t="s"><v>${indice}</v></c>`;

/**
 * Monta o conteúdo de uma aba.
 *
 * @param {string[][]} linhas As células de cada linha, a partir da A1.
 * @param {string} [descricao=""] A descrição das colunas, para esconder uma.
 * @returns {string} A folha.
 */
export const montarConteudo = (linhas, descricao = "") =>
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
 * @typedef {object} RelacaoMontada
 * @property {string} tipo O nome do tipo, como `drawing`, ou o endereço inteiro, se não é um dos
 *   comuns do Office.
 * @property {string} alvo O caminho da outra parte.
 * @property {string} [id] Como a parte de origem a cita; sem ele, a posição dela na lista.
 */

/**
 * Escreve o XML das relações de uma parte.
 *
 * @param {RelacaoMontada[]} relacoes As relações.
 * @returns {string} A parte inteira.
 */
export const montarRelacoes = (relacoes) => {
  const elementos = relacoes.map(({ tipo, alvo, id }, indice) => {
    const endereco = tipo.includes("/") ? tipo : `${RELACOES_DO_OFFICE}/${tipo}`;
    return `<Relationship Id="${id ?? `r${indice + 1}`}" Type="${endereco}" Target="${alvo}"/>`;
  });
  return `${XML}<Relationships xmlns="${RELACOES}">${elementos.join("")}</Relationships>`;
};

/**
 * @typedef {object} AbaMontada
 * @property {string} nome O nome dela, já com as referências do XML.
 * @property {string | null} conteudo O XML da parte; `null` para ela faltar no arquivo.
 * @property {string} [parte] O caminho da parte no ZIP.
 * @property {string} [alvo] Como a pasta a aponta, se não for pelo caminho a partir de `xl/`.
 * @property {string} [estado] Se ela aparece ou está oculta; sem ele, o arquivo não diz.
 * @property {string} [tipo="worksheet"] O tipo da relação que a aponta.
 * @property {RelacaoMontada[] | string} [relacoes] As que saem dela, ou o XML delas, para a parte
 *   defeituosa; sem ele, a aba não tem nenhuma.
 */

/**
 * Lista as partes de um XLSX com as abas que o teste quer.
 *
 * @param {AbaMontada[]} abas As abas, na ordem em que o programa as mostra.
 * @param {string | null} [textos] O XML da lista de textos; `null` para a pasta apontar uma que
 *   falta no arquivo. Sem ele, a pasta não aponta nenhuma.
 * @param {RelacaoMontada[]} [outras=[]] O que mais a pasta aponta.
 * @returns {Parte[]} As partes. As das abas vêm na ordem inversa: a do ZIP não quer dizer nada.
 */
export const partesComAbas = (abas, textos, outras = []) => {
  const descritas = abas.map((aba, indice) => {
    const { parte = `xl/worksheets/sheet${indice + 1}.xml` } = aba;
    return { alvo: parte.replace("xl/", ""), ...aba, parte, id: `rId${indice + 1}` };
  });
  const daPasta = descritas.map(
    ({ nome, id, estado }, indice) =>
      `<sheet name="${nome}" sheetId="${indice + 1}" ` +
      `${estado === undefined ? "" : `state="${estado}" `}r:id="${id}"/>`,
  );
  /** @type {RelacaoMontada[]} */
  const relacoes = descritas.map(({ id, alvo, tipo = "worksheet" }) => ({ id, tipo, alvo }));
  if (textos !== undefined) {
    relacoes.push({ id: "textos", tipo: "sharedStrings", alvo: "sharedStrings.xml" });
  }
  const dasAbas = descritas.flatMap(({ parte, relacoes: daAba }) => {
    if (daAba === undefined) return [];
    const caminho = parte.replace(/[^/]*$/, "_rels/$&.rels");
    return [[caminho, typeof daAba === "string" ? daAba : montarRelacoes(daAba)]];
  });
  return partesDoXlsx({
    "xl/worksheets/sheet1.xml": null,
    "xl/workbook.xml":
      `${XML}<workbook xmlns="${PLANILHA}" xmlns:r="${RELACOES_DO_OFFICE}">` +
      `<sheets>${daPasta.join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": montarRelacoes([...relacoes, ...outras]),
    "xl/sharedStrings.xml": textos ?? null,
    ...Object.fromEntries(descritas.map(({ parte, conteudo }) => [parte, conteudo]).reverse()),
    ...Object.fromEntries(dasAbas),
  });
};
