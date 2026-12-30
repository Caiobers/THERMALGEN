import sys
import re
import unicodedata
import mimetypes
import os
import zipfile
import urllib.parse
from lxml import etree

W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
A_NS = 'http://schemas.openxmlformats.org/drawingml/2006/main'
V_NS = 'urn:schemas-microsoft-com:vml'
O_NS = 'urn:schemas-microsoft-com:office:office'
MC_NS = 'http://schemas.openxmlformats.org/markup-compatibility/2006'
NSMAP = {'w': W_NS, 'r': R_NS, 'a': A_NS, 'v': V_NS, 'o': O_NS, 'mc': MC_NS,
         'wp': 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing'}
MANTER = 'thermalgen-manter'  # marca provisória; sai antes de salvar

def is_empty_p(elem):
    if elem.get(MANTER):
        return False
    if etree.QName(elem).localname != 'p':
        return False
    # Preserva se tiver quebra de página, quebra de seção ou objetos visuais
    if elem.xpath('.//w:br | .//w:pageBreakBefore | .//w:sectPr | .//w:drawing | .//w:pict | .//w:object | .//a:blip | .//v:imagedata', namespaces=NSMAP):
        return False
    txt = ''.join(elem.itertext()).strip()
    if txt:
        return False
    return True

def garantir_quebra_capa_e_tabelas(body):
    """
    Garante que a Capa (Página 1) termine com uma quebra de página limpa antes
    da primeira tabela ('ELABORAÇÃO E REVISÃO - LTL' e 'REVISÃO E APROVAÇÃO - CLIENTE', Página 2),
    e que ambas as tabelas de aprovação fiquem juntas na Página 2, sem quebra indevida entre elas.
    """
    all_tbls = body.findall(f'{{{W_NS}}}tbl')
    if not all_tbls:
        return

    first_tbl = all_tbls[0]
    tbl_idx = body.index(first_tbl)

    # Remove parágrafos vazios redundantes logo antes da primeira tabela
    while tbl_idx > 0 and is_empty_p(body[tbl_idx - 1]):
        body.remove(body[tbl_idx - 1])
        tbl_idx -= 1

    # Verifica se o elemento imediatamente anterior já possui quebra de página
    has_page_break = False
    if tbl_idx > 0:
        prev_elem = body[tbl_idx - 1]
        if prev_elem.xpath('.//w:br[@w:type="page"] | .//w:pageBreakBefore', namespaces=NSMAP):
            has_page_break = True

    if not has_page_break:
        # Insere a quebra de página oficial do Word antes da tabela de Elaboração
        p_break = etree.Element(f'{{{W_NS}}}p')
        r_break = etree.SubElement(p_break, f'{{{W_NS}}}r')
        etree.SubElement(r_break, f'{{{W_NS}}}br', attrib={f'{{{W_NS}}}type': 'page'})
        body.insert(tbl_idx, p_break)

    # Se houver uma segunda tabela ('REVISÃO E APROVAÇÃO - CLIENTE'),
    # garante que não haja quebra de página forçada dentro dela ou entre ela e a primeira,
    # para que ambas permaneçam unidas e elegantes na Página 2
    if len(all_tbls) > 1:
        tbl_rev = all_tbls[1]
        for br in tbl_rev.xpath('.//w:br[@w:type="page"]', namespaces=NSMAP):
            br.getparent().remove(br)

def colapsar_espacos_vazios(body):
    """
    Colapsa múltiplos parágrafos vazios consecutivos no nível raiz de body para no máximo 1.
    Garante espaçamento fiel ao template original entre tabelas e seções.
    """
    consecutive_empty = []
    to_remove = []

    for child in body:
        if is_empty_p(child):
            consecutive_empty.append(child)
        else:
            if len(consecutive_empty) > 1:
                for p in consecutive_empty[1:]:
                    to_remove.append(p)
            consecutive_empty = []

    if len(consecutive_empty) > 1:
        for p in consecutive_empty[1:]:
            to_remove.append(p)

    for p in to_remove:
        try:
            body.remove(p)
        except Exception:
            pass

def w(nome):
    return f'{{{W_NS}}}{nome}'

def simplificar(txt):
    txt = unicodedata.normalize('NFD', txt or '')
    txt = ''.join(c for c in txt if not unicodedata.combining(c)).lower()
    return re.sub(r'[^a-z0-9]+', ' ', txt).strip()

def texto_visivel(elem):
    """Texto do elemento, sem o das caixas flutuantes (as etiquetas dos sensores)."""
    return ''.join(t.text or '' for t in elem.iter(w('t'))
                   if not any(a.tag in (w('txbxContent'), w('drawing'), w('pict')) for a in t.iterancestors()))

def marcar_paragrafo(p, nome):
    """Liga keepNext / pageBreakBefore na posição que o Word exige."""
    ppr = p.find(w('pPr'))
    if ppr is None:
        ppr = etree.Element(w('pPr'))
        p.insert(0, ppr)
    if ppr.find(w(nome)) is not None:
        return
    antes = {'pStyle', 'keepNext', 'keepLines'} if nome == 'pageBreakBefore' else {'pStyle'}
    pos = 0
    for i, filho in enumerate(ppr):
        if etree.QName(filho).localname in antes:
            pos = i + 1
    ppr.insert(pos, etree.Element(w(nome)))

def titulo_sem_numero(p):
    """Os subtítulos do Anexo não entram no índice nem na numeração do relatório."""
    ppr = p.find(w('pPr'))
    if ppr is None:
        return
    for nome in ('pStyle', 'numPr', 'outlineLvl', 'ind'):
        for e in ppr.findall(w(nome)):
            ppr.remove(e)
    for r in p.iter(w('r')):
        rpr = r.find(w('rPr'))
        if rpr is not None:
            r.remove(rpr)
        rpr = etree.Element(w('rPr'))
        etree.SubElement(rpr, w('rFonts'), {w('ascii'): 'Arial', w('hAnsi'): 'Arial', w('cs'): 'Arial'})
        etree.SubElement(rpr, w('b'))
        etree.SubElement(rpr, w('sz'), {w('val'): '20'})
        etree.SubElement(rpr, w('szCs'), {w('val'): '20'})
        r.insert(0, rpr)

def tirar_fotos_vazias(elementos):
    """Tira o quadro azul que o Word mostra onde ninguém colou a foto."""
    saida, tirou = [], False
    for e in elementos:
        vazias = [s for s in e.xpath('descendant-or-self::w:sdt', namespaces=NSMAP)
                  if s.xpath('w:sdtPr[w:picture and w:showingPlcHdr]', namespaces=NSMAP)]
        tirou = tirou or bool(vazias)
        if e in vazias:
            continue
        for s in vazias:
            pai = s.getparent()
            linha = next(s.iterancestors(w('tr')), None)
            pai.remove(s)
            if pai.tag == w('tc') and pai.find(w('p')) is None:
                pai.append(etree.Element(w('p')))
            if linha is not None and not texto_visivel(linha).strip() \
                    and not linha.xpath('.//w:drawing | .//w:pict', namespaces=NSMAP):
                tabela = linha.getparent()
                if tabela is not None and tabela.tag == w('tbl'):
                    tabela.remove(linha)
        if e.tag == w('tbl') and e.find('.//' + w('tr')) is None:
            continue
        saida.append(e)

    # seção "câmara vazia" que só tinha o espaço da foto sai inteira
    eh_titulo = lambda e: bool(re.match(r'apresenta o posicionamento|detalhe (da )?montagem|identificacao do equipamento',
                                        simplificar(texto_visivel(e))))
    prontas, i = [], 0
    while i < len(saida):
        j = i + 1
        if eh_titulo(saida[i]) and 'vazi' in simplificar(texto_visivel(saida[i])):
            while j < len(saida) and not eh_titulo(saida[j]):
                j += 1
            secao = saida[i:j]
            tem_imagem = any(x.xpath('.//w:drawing | .//w:pict', namespaces=NSMAP) for x in secao)
            if not tem_imagem and tirou:
                i = j
                continue
        prontas.extend(saida[i:j])
        i = j
    return prontas


def organizar_anexo(elementos):
    """
    No Anexo A a separação de páginas é feita com parágrafos vazios e as etiquetas
    dos sensores são caixas flutuantes presas ao parágrafo ANTES da foto. Fora do
    arquivo original isso desmonta: aqui cada carga começa em página nova e o
    título, as etiquetas e a foto andam juntos.
    """
    capa = {'anexo a', 'posicionamento dos sensores', 'distribuicao dos sensores'}
    while elementos and (is_empty_p(elementos[0]) or (
            elementos[0].tag == w('p') and simplificar(texto_visivel(elementos[0])) in capa)):
        elementos.pop(0)

    tem_foto = lambda e: bool(e.xpath('.//wp:inline | .//w:pict | .//w:object', namespaces=NSMAP))
    flutuante = lambda e: e.tag == w('p') and bool(e.xpath('.//wp:anchor', namespaces=NSMAP)) and not texto_visivel(e).strip()
    tipos = []
    for e in elementos:
        t = simplificar(texto_visivel(e))
        if is_empty_p(e):
            tipos.append('vazio')
        elif t.startswith('apresenta o posicionamento'):
            tipos.append('titulo')
        elif t.startswith('identificacao do equipamento') and e.tag == w('p'):
            tipos.append('titulo')
        elif re.match(r'detalhe (da )?montagem', t) and not tem_foto(e):
            tipos.append('carga')
        elif flutuante(e):
            tipos.append('etiquetas')
        elif tem_foto(e):
            tipos.append('foto')
        else:
            tipos.append('texto')

    saida, anterior, desde_foto = [], None, None
    for i, (e, tipo) in enumerate(zip(elementos, tipos)):
        if tipo == 'vazio':
            # espaço das etiquetas que ficam abaixo da foto: não pode encolher
            prox = next((t for t in tipos[i:] if t != 'vazio'), None)
            if (desde_foto and prox == 'etiquetas') or desde_foto == 'etiquetas' and prox == 'texto':
                e.set(MANTER, '1')
                saida.append(e)
            elif prox in ('texto', None) and saida and not is_empty_p(saida[-1]):
                saida.append(e)
            continue
        if tipo in ('titulo', 'carga'):
            if tipo == 'titulo':
                titulo_sem_numero(e)
            if anterior is not None and not (tipo == 'carga' and anterior == 'titulo'):
                marcar_paragrafo(e if e.tag == w('p') else next(e.iter(w('p'))), 'pageBreakBefore')
            desde_foto = None
        if tipo == 'foto':
            desde_foto = 'foto'
            for tr in e.iter(w('tr')):
                trpr = tr.find(w('trPr'))
                if trpr is None:
                    trpr = etree.Element(w('trPr'))
                    tr.insert(1 if tr.find(w('tblPrEx')) is not None else 0, trpr)
                if trpr.find(w('cantSplit')) is None:
                    trpr.insert(0, etree.Element(w('cantSplit')))
        elif desde_foto and tipo == 'etiquetas':
            desde_foto = 'etiquetas'
        elif tipo in ('titulo', 'carga', 'etiquetas'):
            for p in ([e] if e.tag == w('p') else e.iter(w('p'))):
                marcar_paragrafo(p, 'keepNext')
        saida.append(e)
        anterior = tipo

    # texto que passava da margem da folha
    for e in saida:
        for ind in e.iter(w('ind')):
            if (ind.get(w('right')) or '').startswith('-'):
                del ind.attrib[w('right')]
    return saida

def formatar_tabela_resumo_estudos(body):
    """
    Na tabela 5.5 'Resumo dos resultados', garante que todas as células das linhas
    de dados (especialmente a coluna 'Estudo', e também as demais) fiquem rigorosamente
    formatadas em Arial 10, sem negrito (não bold), e sem qualquer realce amarelo/destaque.
    """
    for tbl in body.xpath('.//w:tbl', namespaces=NSMAP):
        rows = tbl.xpath('.//w:tr', namespaces=NSMAP)
        if len(rows) < 2:
            continue
        
        # Identifica a tabela pelo cabeçalho (Row 0)
        row0_cells = rows[0].xpath('.//w:tc', namespaces=NSMAP)
        row0_text = [''.join(c.itertext()).strip().lower() for c in row0_cells]
        
        # Cabeçalho típico: ['estudo', 'programa' ou 'tipo de estudo', 'vazio/carga', 'resultado']
        if not (len(row0_text) >= 4 and 'estudo' in row0_text[0] and ('resultado' in row0_text[-1] or 'vazio/carga' in row0_text[2])):
            continue

        # Para todas as linhas de dados (row 1 em diante)
        for tr in rows[1:]:
            cells = tr.xpath('.//w:tc', namespaces=NSMAP)
            for tc in cells:
                for p in tc.xpath('.//w:p', namespaces=NSMAP):
                    pPr = p.find(f'{{{W_NS}}}pPr')
                    if pPr is not None:
                        p_rPr = pPr.find(f'{{{W_NS}}}rPr')
                        if p_rPr is not None:
                            for b in p_rPr.xpath('.//w:b | .//w:bCs', namespaces=NSMAP):
                                p_rPr.remove(b)
                    for r in p.xpath('.//w:r', namespaces=NSMAP):
                        rPr = r.find(f'{{{W_NS}}}rPr')
                        if rPr is None:
                            rPr = etree.SubElement(r, f'{{{W_NS}}}rPr')
                        
                        # Remove negrito e destaques/amarelo
                        for b in rPr.xpath('.//w:b | .//w:bCs | .//w:highlight', namespaces=NSMAP):
                            rPr.remove(b)
                            
                        # Garante fonte Arial
                        rFonts = rPr.find(f'{{{W_NS}}}rFonts')
                        if rFonts is None:
                            rFonts = etree.SubElement(rPr, f'{{{W_NS}}}rFonts')
                        rFonts.attrib[f'{{{W_NS}}}ascii'] = 'Arial'
                        rFonts.attrib[f'{{{W_NS}}}hAnsi'] = 'Arial'
                        rFonts.attrib[f'{{{W_NS}}}cs'] = 'Arial'
                        rFonts.attrib[f'{{{W_NS}}}eastAsia'] = 'Arial'
                        
                        # Garante tamanho Arial 10 (val="20" = 10 pt)
                        sz = rPr.find(f'{{{W_NS}}}sz')
                        if sz is None:
                            sz = etree.SubElement(rPr, f'{{{W_NS}}}sz')
                        sz.attrib[f'{{{W_NS}}}val'] = '20'
                        
                        szCs = rPr.find(f'{{{W_NS}}}szCs')
                        if szCs is None:
                            szCs = etree.SubElement(rPr, f'{{{W_NS}}}szCs')
                        szCs.attrib[f'{{{W_NS}}}val'] = '20'

def importar_numeracao(rel_files, rel_rels_root, anexo_path, elementos):
    """
    Listas do Anexo A apontam para numeração do próprio arquivo. Copia essas
    definições com ids novos, senão os marcadores viram os do relatório.
    """
    usados = [n for e in elementos for n in e.iter(f'{{{W_NS}}}numId')]
    with zipfile.ZipFile(anexo_path) as z:
        if not usados or 'word/numbering.xml' not in z.namelist() or 'word/numbering.xml' not in rel_files:
            return
        origem = etree.fromstring(z.read('word/numbering.xml'))
    destino = etree.fromstring(rel_files['word/numbering.xml'])
    val, aid, nid = (f'{{{W_NS}}}{x}' for x in ('val', 'abstractNumId', 'numId'))
    prox_abs = max([int(a.get(aid)) for a in destino.findall(f'{{{W_NS}}}abstractNum')] + [0]) + 1
    prox_num = max([int(a.get(nid)) for a in destino.findall(f'{{{W_NS}}}num')] + [0]) + 1
    abstratos = {a.get(aid): a for a in origem.findall(f'{{{W_NS}}}abstractNum')}
    nums = {n.get(nid): n for n in origem.findall(f'{{{W_NS}}}num')}
    novos = {}
    for ref in usados:
        antigo = ref.get(val)
        if antigo == '0' or antigo not in nums:
            continue
        if antigo not in novos:
            num = nums[antigo]
            abstrato = abstratos.get(num.find(aid).get(val))
            if abstrato is None:
                continue
            for x in abstrato.findall(f'{{{W_NS}}}nsid'):
                abstrato.remove(x)
            abstrato.set(aid, str(prox_abs))
            primeiro_num = destino.find(f'{{{W_NS}}}num')
            copia = etree.fromstring(etree.tostring(abstrato))
            if primeiro_num is not None:
                primeiro_num.addprevious(copia)
            else:
                destino.append(copia)
            novo = etree.Element(f'{{{W_NS}}}num', attrib={nid: str(prox_num)})
            limpeza = destino.find(f'{{{W_NS}}}numIdMacAtCleanup')
            if limpeza is not None:
                limpeza.addprevious(novo)
            else:
                destino.append(novo)
            etree.SubElement(novo, aid, attrib={val: str(prox_abs)})
            novos[antigo] = str(prox_num)
            # outra lista pode usar o mesmo desenho: volta o id para achar de novo
            abstrato.set(aid, num.find(aid).get(val))
            prox_abs += 1
            prox_num += 1
        ref.set(val, novos[antigo])
    rel_files['word/numbering.xml'] = etree.tostring(destino, xml_declaration=True, encoding='UTF-8', standalone=True)

def tirar_identificacao_repetida(elementos, tamanho_imagem):
    """A partir do segundo Anexo A, a "Identificação do equipamento" só fica se tiver foto de verdade."""
    saida, i = [], 0
    while i < len(elementos):
        t = simplificar(texto_visivel(elementos[i]))
        if not t.startswith('identificacao do equipamento'):
            saida.append(elementos[i])
            i += 1
            continue
        j = i + 1
        while j < len(elementos) and not re.match(r'apresenta o posicionamento|detalhe (da )?montagem|identificacao do equipamento',
                                                 simplificar(texto_visivel(elementos[j]))):
            j += 1
        secao = elementos[i:j]
        rids = [v for e in secao for v in e.xpath('.//@r:embed | .//@r:id', namespaces=NSMAP)]
        if any(tamanho_imagem(x) > 5000 for x in rids):
            saida.extend(secao)
        i = j
    return saida


def merge_anexo(relatorio_path, anexos=(), output_path=None):
    """Junta ao relatório um ou mais Anexos A, na ordem recebida."""
    if output_path is None:
        output_path = relatorio_path

    with zipfile.ZipFile(relatorio_path, 'r') as z_rel:
        rel_files = {name: z_rel.read(name) for name in z_rel.namelist()}

    rel_doc_root = etree.fromstring(rel_files['word/document.xml'])
    try:
        rel_rels_root = etree.fromstring(rel_files['word/_rels/document.xml.rels'])
    except KeyError:
        rel_rels_root = etree.fromstring(b'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>')

    rel_body = rel_doc_root.find(f'{{{W_NS}}}body')

    # Identifica a posição do placeholder no relatório (se houver)
    target_idx = -1
    for idx, child in enumerate(rel_body):
        txt = ''.join(child.itertext()).strip().lower()
        if 'cole o anexo' in txt or 'cole aqui' in txt or ('anexo a' in txt and 'cole' in txt):
            target_idx = idx
            break

    media_count = 0
    todos = []
    for n_anexo, anexo_path in enumerate(anexos):
        with zipfile.ZipFile(anexo_path, 'r') as z_anexo:
            anexo_doc_xml = z_anexo.read('word/document.xml')
            try:
                anexo_rels_xml = z_anexo.read('word/_rels/document.xml.rels')
            except KeyError:
                anexo_rels_xml = b'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>'

            anexo_media = {}
            for f in z_anexo.namelist():
                if f.startswith('word/media/'):
                    base = os.path.basename(f)
                    anexo_media[base] = z_anexo.read(f)
                    anexo_media[urllib.parse.unquote(base)] = anexo_media[base]

        anexo_doc_root = etree.fromstring(anexo_doc_xml)
        anexo_rels_root = etree.fromstring(anexo_rels_xml)

        anexo_rels = {}
        for rel in anexo_rels_root:
            r_id = rel.attrib.get('Id')
            r_type = rel.attrib.get('Type')
            r_target = rel.attrib.get('Target')
            anexo_rels[r_id] = {'Type': r_type, 'Target': r_target}

        anexo_body = anexo_doc_root.find(f'{{{W_NS}}}body')

        # Coleta TODO o conteúdo do corpo do Anexo A (sem filtrar seções ou títulos)
        raw_elements = []
        for child in anexo_body:
            tag = etree.QName(child).localname
            if tag == 'sectPr':
                continue

            # Remove referências de cabeçalho, rodapé e moldura de página das propriedades de seção
            for sp in child.xpath('.//w:sectPr', namespaces=NSMAP):
                for ref in sp.xpath('.//w:headerReference | .//w:footerReference | .//w:pgBorders', namespaces=NSMAP):
                    ref.getparent().remove(ref)

            raw_elements.append(child)

        # Remove apenas parágrafos vazios do início e fim do anexo
        while raw_elements and is_empty_p(raw_elements[0]):
            raw_elements.pop(0)
        while raw_elements and is_empty_p(raw_elements[-1]):
            raw_elements.pop()

        raw_elements = tirar_fotos_vazias(raw_elements)
        if n_anexo:
            tamanho = lambda rid: len(anexo_media.get(os.path.basename((anexo_rels.get(rid) or {}).get('Target') or ''), b''))
            raw_elements = tirar_identificacao_repetida(raw_elements, tamanho)
        elements_to_copy = organizar_anexo(raw_elements)
        if n_anexo and todos and elements_to_copy:
            # cada Anexo começa em página nova
            primeiro = elements_to_copy[0]
            p1 = primeiro if primeiro.tag == w('p') else next(primeiro.iter(w('p')), None)
            if p1 is not None:
                marcar_paragrafo(p1, 'pageBreakBefore')
        importar_numeracao(rel_files, rel_rels_root, anexo_path, elements_to_copy)
        print(f'Total de elementos copiados do Anexo A: {len(elements_to_copy)}')

        # Mapeia e importa relacionamentos e imagens
        max_id_num = 0
        for rel in rel_rels_root:
            rid = rel.attrib.get('Id', '')
            if rid.startswith('rId'):
                try:
                    num = int(rid[3:])
                    if num > max_id_num:
                        max_id_num = num
                except ValueError:
                    pass

        rid_mapping = {}
        REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships'

        for elem in elements_to_copy:
            attr_nodes = elem.xpath('.//*[@r:embed or @r:id or @r:href or @r:link or @o:relid] | self::*[@r:embed or @r:id or @r:href or @r:link or @o:relid]', namespaces=NSMAP)
            for attr_elem in attr_nodes:
                for attr_qname in [f'{{{R_NS}}}embed', f'{{{R_NS}}}id', f'{{{R_NS}}}href', f'{{{R_NS}}}link', f'{{{O_NS}}}relid']:
                    old_rid = attr_elem.attrib.get(attr_qname)
                    if old_rid and old_rid in anexo_rels:
                        if old_rid not in rid_mapping:
                            max_id_num += 1
                            new_rid = f'rId{max_id_num}'
                            rel_info = anexo_rels[old_rid]
                            old_target = rel_info['Target']
                            base_filename = os.path.basename(old_target.replace('\\', '/'))
                            decoded_base = urllib.parse.unquote(base_filename)

                            matched_key = base_filename if base_filename in anexo_media else (decoded_base if decoded_base in anexo_media else None)

                            if matched_key:
                                media_count += 1
                                ext = os.path.splitext(matched_key)[1]
                                new_media_name = f'anexo_{media_count}_{os.path.splitext(matched_key)[0]}{ext}'
                                new_target = f'media/{new_media_name}'
                                rel_files[f'word/{new_target}'] = anexo_media[matched_key]
                                print(f'Copiando imagem: {matched_key} -> {new_media_name} ({len(anexo_media[matched_key])} bytes)')
                            else:
                                new_target = old_target

                            etree.SubElement(
                                rel_rels_root,
                                f'{{{REL_NS}}}Relationship',
                                attrib={'Id': new_rid, 'Type': rel_info['Type'], 'Target': new_target}
                            )
                            rid_mapping[old_rid] = new_rid

                        attr_elem.attrib[attr_qname] = rid_mapping[old_rid]

        todos.extend(elements_to_copy)

    if anexos:
        elements_to_copy = todos
        # Insere elementos do anexo no relatório
        if target_idx != -1:
            print(f'Inserindo Anexo A na posição do placeholder (índice {target_idx})')
            placeholder_elem = rel_body[target_idx]
            insert_pos = target_idx
            for elem in elements_to_copy:
                rel_body.insert(insert_pos, elem)
                insert_pos += 1
            # a posição dos sensores abre página própria
            titulo = next((rel_body[i] for i in range(target_idx - 1, -1, -1) if not is_empty_p(rel_body[i])), None)
            if titulo is not None and simplificar(texto_visivel(titulo)) == 'distribuicao dos sensores':
                marcar_paragrafo(titulo, 'keepNext')
                marcar_paragrafo(titulo, 'pageBreakBefore')
            rel_body.remove(placeholder_elem)
        else:
            print('Aviso: Placeholder não encontrado, anexando antes da última seção.')
            sect_pr = rel_body.find(f'{{{W_NS}}}sectPr')
            if sect_pr is not None:
                for elem in elements_to_copy:
                    rel_body.insert(rel_body.index(sect_pr), elem)
            else:
                for elem in elements_to_copy:
                    rel_body.append(elem)
    else:
        # Se não há Anexo A, remove o placeholder para não ficar texto solto no documento
        if target_idx != -1:
            placeholder_elem = rel_body[target_idx]
            rel_body.remove(placeholder_elem)

    # Garante quebra de página da capa antes das tabelas de aprovação (Página 2)
    garantir_quebra_capa_e_tabelas(rel_body)

    # Formata a tabela 5.5 Resumo dos resultados (Arial 10, sem negrito)
    formatar_tabela_resumo_estudos(rel_body)

    # Colapsa espaços vazios excessivos no corpo do relatório
    colapsar_espacos_vazios(rel_body)

    for e in rel_body:
        e.attrib.pop(MANTER, None)

    # Remove qualquer destaque/realce amarelo em cabeçalhos (ex: ref LTL)
    for fname in list(rel_files.keys()):
        if 'header' in fname and fname.endswith('.xml'):
            try:
                h_root = etree.fromstring(rel_files[fname])
                h_mod = False
                for r in h_root.xpath('.//w:r', namespaces=NSMAP):
                    rPr = r.find(f'{{{W_NS}}}rPr')
                    if rPr is not None:
                        for hl in rPr.findall(f'{{{W_NS}}}highlight'):
                            rPr.remove(hl)
                            h_mod = True
                if h_mod:
                    rel_files[fname] = etree.tostring(h_root, xml_declaration=True, encoding='UTF-8', standalone=True)
            except Exception:
                pass

    # Garante content-types para todas as extensões de imagem possíveis
    ct_root = etree.fromstring(rel_files['[Content_Types].xml'])
    CT_NS = 'http://schemas.openxmlformats.org/package/2006/content-types'
    ext_types = {
        'png': 'image/png',
        'jpeg': 'image/jpeg',
        'jpg': 'image/jpeg',
        'emf': 'image/x-emf',
        'wmf': 'image/x-wmf',
        'tiff': 'image/tiff',
        'tif': 'image/tiff',
        'gif': 'image/gif',
        'webp': 'image/webp',
        'bmp': 'image/bmp',
        'svg': 'image/svg+xml',
        'wdp': 'image/vnd.ms-photo',
    }
    existing_exts = {e.attrib.get('Extension', '').lower() for e in ct_root.findall(f'{{{CT_NS}}}Default')}
    # Uma extensão sem tipo declarado faz o Word acusar arquivo corrompido.
    for fname in rel_files:
        ext = os.path.splitext(fname)[1].lstrip('.').lower()
        if fname.startswith('word/media/') and ext and ext not in ext_types:
            ext_types[ext] = mimetypes.guess_type(fname)[0] or 'application/octet-stream'
    for ext, ctype in ext_types.items():
        if ext not in existing_exts:
            etree.SubElement(ct_root, f'{{{CT_NS}}}Default', attrib={'Extension': ext, 'ContentType': ctype})

    # Salva arquivos de volta no arquivo de destino
    rel_files['word/document.xml'] = etree.tostring(rel_doc_root, xml_declaration=True, encoding='UTF-8', standalone=True)
    rel_files['word/_rels/document.xml.rels'] = etree.tostring(rel_rels_root, xml_declaration=True, encoding='UTF-8', standalone=True)
    rel_files['[Content_Types].xml'] = etree.tostring(ct_root, xml_declaration=True, encoding='UTF-8', standalone=True)

    with zipfile.ZipFile(output_path, 'w', compression=zipfile.ZIP_DEFLATED) as z_out:
        for fname, data in rel_files.items():
            z_out.writestr(fname, data)
    print('SUCESSO')

if __name__ == '__main__':
    if len(sys.argv) < 2:
        print('Uso: python mesclar_anexo.py <relatorio.docx> [anexo.docx ...]')
        sys.exit(1)

    merge_anexo(sys.argv[1], [a for a in sys.argv[2:] if a.strip() and a != 'None'])
