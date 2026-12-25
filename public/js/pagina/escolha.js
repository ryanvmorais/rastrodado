/**
 * @file Recebe os arquivos que a pessoa escolhe pelo botão ou solta em qualquer ponto da janela.
 */

// @ts-check

// O mesmo nome está no `site.css`, que dá o contorno ao cartão.
const CLASSE_DO_ARRASTO = "recebendo";

/**
 * Diz se o que está sendo arrastado são arquivos. Um texto ou um link arrastado na própria página
 * segue o caminho normal do navegador.
 *
 * @param {DragEvent} evento O evento.
 * @returns {boolean} `true` se há arquivos.
 */
const trazArquivos = (evento) => evento.dataTransfer?.types.includes("Files") ?? false;

/**
 * Separa os arquivos das pastas no que foi solto. Na lista de arquivos do navegador, uma pasta
 * aparece como um arquivo que não se consegue ler.
 *
 * @param {DataTransfer} transferencia O que foi solto.
 * @returns {{ arquivos: File[], temPasta: boolean }} Os arquivos, na ordem, e se havia uma pasta.
 */
const separar = ({ items }) => {
  const itens = Array.from(items).filter(({ kind }) => kind === "file");
  const arquivos = itens
    .filter((item) => !item.webkitGetAsEntry()?.isDirectory)
    .map((item) => item.getAsFile())
    .filter((arquivo) => arquivo !== null);
  return { arquivos, temPasta: itens.some((item) => item.webkitGetAsEntry()?.isDirectory) };
};

/**
 * @typedef {object} Destino
 * @property {() => boolean} aceita Se a página pode receber arquivos agora.
 * @property {(arquivos: File[], temPasta: boolean) => void} receber Recebe os arquivos, e se havia
 *   uma pasta junto. Sem nenhum arquivo, só havia pastas.
 */

/**
 * Liga o campo de arquivos.
 *
 * @param {HTMLInputElement} campo O campo, escondido: quem o abre é um botão.
 * @param {Destino} destino Quem recebe os arquivos.
 * @returns {() => void} Abre a janela de escolha do sistema.
 */
export const ligarCampo = (campo, destino) => {
  campo.addEventListener("change", () => {
    const arquivos = Array.from(campo.files ?? []);
    // Sem isto, escolher de novo o mesmo arquivo não avisaria ninguém.
    campo.value = "";
    if (arquivos.length > 0 && destino.aceita()) destino.receber(arquivos, false);
  });
  return () => campo.showPicker();
};

/**
 * Liga o arrastar e soltar na janela inteira: fora do cartão, o navegador abriria o arquivo no
 * lugar da página.
 *
 * @param {Destino} destino Quem recebe os arquivos.
 * @returns {void}
 */
export const ligarArrasto = (destino) => {
  /**
   * @param {boolean} recebendo Se há um arquivo por cima da página.
   * @returns {void}
   */
  const marcar = (recebendo) => {
    document.body.classList.toggle(CLASSE_DO_ARRASTO, recebendo);
  };

  addEventListener("dragover", (evento) => {
    if (!trazArquivos(evento)) return;
    evento.preventDefault();
    const aceita = destino.aceita();
    if (evento.dataTransfer) evento.dataTransfer.dropEffect = aceita ? "copy" : "none";
    marcar(aceita);
  });
  // Sai também ao passar de um elemento a outro; o `dragover` seguinte devolve o contorno.
  addEventListener("dragleave", () => marcar(false));
  addEventListener("drop", (evento) => {
    marcar(false);
    if (!evento.dataTransfer || !trazArquivos(evento)) return;
    evento.preventDefault();
    const { arquivos, temPasta } = separar(evento.dataTransfer);
    if ((arquivos.length > 0 || temPasta) && destino.aceita()) destino.receber(arquivos, temPasta);
  });
};
