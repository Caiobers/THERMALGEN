import sys
import os

def encerrar(word, nossos):
    """Fecha o Word que abrimos, a menos que a pessoa tenha um documento nele.

    Um documento aberto durante a conversão pode cair neste Word oculto. Fechar
    com os avisos desligados perderia o que não foi salvo.
    """
    try:
        abertos = [os.path.normcase(d.FullName) for d in word.Documents]
        # Arquivos baixados abrem no modo protegido e não contam em Documents.
        em_uso = word.ProtectedViewWindows.Count > 0 or any(n not in nossos for n in abertos)
    except Exception:
        em_uso = True  # sem saber, melhor deixar aberto do que perder trabalho
    if em_uso:
        for nome, valor in (('DisplayAlerts', -1), ('Visible', True)):  # -1 = wdAlertsAll
            try:
                setattr(word, nome, valor)
            except Exception:
                pass
        print("Word mantido aberto: há outro documento nele")
        return
    try:
        word.Quit()
    except Exception:
        pass


def docx_to_pdf(docx_path, pdf_path):
    import win32com.client
    docx_abs = os.path.abspath(docx_path)
    pdf_abs = os.path.abspath(pdf_path)
    
    if not os.path.exists(docx_abs):
        raise FileNotFoundError(f"Arquivo de origem não encontrado: {docx_abs}")

    # DispatchEx abre um Word só nosso. Com Dispatch, o Quit() do final poderia
    # fechar o Word que a pessoa está usando.
    word = win32com.client.DispatchEx("Word.Application")
    word.Visible = False
    word.DisplayAlerts = 0
    doc = None
    copia = None
    try:
        doc = word.Documents.Open(docx_abs, ReadOnly=True)
        # Atualiza as páginas do índice e guarda numa cópia, que só troca o
        # original depois que o Word fechou. Se falhar, o original fica como está.
        copia = docx_abs + '.indice.docx'
        try:
            for i in range(1, doc.TablesOfContents.Count + 1):
                doc.TablesOfContents(i).UpdatePageNumbers()
            # 16 = wdFormatDocumentDefault (.docx)
            doc.SaveAs(copia, FileFormat=16)
        except Exception as e:
            print(f"Índice não atualizado: {e}")
            copia = None
        # 17 = wdFormatPDF
        doc.SaveAs(pdf_abs, FileFormat=17)
        print(f"Sucesso: {pdf_abs} ({os.path.getsize(pdf_abs)} bytes)")
    finally:
        if doc is not None:
            try:
                doc.Close(False)
            except Exception:
                pass
        encerrar(word, {os.path.normcase(p) for p in (docx_abs, docx_abs + '.indice.docx', pdf_abs)})
    if copia and os.path.exists(copia) and os.path.exists(pdf_abs):
        os.replace(copia, docx_abs)

if __name__ == '__main__':
    if len(sys.argv) < 3:
        print("Uso: python converter_pdf.py <origem.docx> <destino.pdf>")
        sys.exit(1)
    docx_to_pdf(sys.argv[1], sys.argv[2])
