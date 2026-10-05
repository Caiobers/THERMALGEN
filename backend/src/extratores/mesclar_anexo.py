import sys
import os
import win32com.client
import subprocess

def extrair_e_mesclar(caminho_relatorio, caminho_anexo):
    caminho_relatorio = os.path.abspath(caminho_relatorio)
    caminho_anexo = os.path.abspath(caminho_anexo)
    


    word = win32com.client.Dispatch("Word.Application")
    word.Visible = False
    word.DisplayAlerts = False
    
    try:
        doc_anexo = word.Documents.Open(caminho_anexo, ReadOnly=True, AddToRecentFiles=False)
        
        start_pos = -1
        end_pos = -1
        
        for p in doc_anexo.Paragraphs:
            l_str = p.Range.ListFormat.ListString.strip()
            if l_str.startswith('1.1') and start_pos == -1:
                start_pos = p.Range.Start
            elif l_str.startswith('1.3') and start_pos != -1:
                end_pos = p.Range.Start
                break
                
        if start_pos == -1:
            # Fallback: tentar buscar no texto
            rng = doc_anexo.Range()
            rng.Find.Execute(FindText="1.1", Forward=True)
            if rng.Find.Found:
                start_pos = rng.Start
            else:
                doc_anexo.Close(False)
                raise Exception("Não encontrou a seção 1.1 no Anexo A")
                
        if end_pos == -1:
            end_pos = doc_anexo.Range().End
            
        rng_copia = doc_anexo.Range(start_pos, end_pos)
        rng_copia.Copy()
        doc_anexo.Close(False)
        
        doc_relatorio = word.Documents.Open(caminho_relatorio, ReadOnly=False, AddToRecentFiles=False)
        
        rng_alvo = doc_relatorio.Range()
        rng_alvo.Find.Execute(FindText="[cole o anexo A aqui]", Forward=True)
            
        if rng_alvo.Find.Found:
            rng_alvo.Paste()
        else:
            # Cola no final se não achar
            rng_fim = doc_relatorio.Range()
            rng_fim.Collapse(Direction=0)
            rng_fim.Paste()
            
        doc_relatorio.Save()
        doc_relatorio.Close(False)
        print("SUCESSO")
        
    except Exception as e:
        print(f"ERRO: {str(e)}")
        for doc in word.Documents:
            try: doc.Close(False)
            except: pass
    finally:
        word.Quit()

if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Uso: python mesclar_anexo.py <relatorio.docx> <anexo.docx>")
        sys.exit(1)
    
    extrair_e_mesclar(sys.argv[1], sys.argv[2])
