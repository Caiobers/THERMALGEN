import sys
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
NSMAP = {'w': W_NS, 'r': R_NS, 'a': A_NS, 'v': V_NS, 'o': O_NS, 'mc': MC_NS}

def is_empty_p(elem):
    if etree.QName(elem).localname != 'p':
        return False
    txt = ''.join(elem.itertext()).strip()
    if txt:
        return False
    # Preserva se tiver desenho, imagem, objeto ou forma
    if elem.xpath('.//w:drawing | .//w:pict | .//w:object | .//a:blip | .//v:imagedata', namespaces=NSMAP):
        return False
    return True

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

def merge_anexo(relatorio_path, anexo_path=None, output_path=None):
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

    # Se houver arquivo de Anexo A para mesclar
    if anexo_path and os.path.exists(anexo_path):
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

        elements_to_copy = raw_elements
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
        media_count = 0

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

        # Insere elementos do anexo no relatório
        if target_idx != -1:
            print(f'Inserindo Anexo A na posição do placeholder (índice {target_idx})')
            placeholder_elem = rel_body[target_idx]
            insert_pos = target_idx
            for elem in elements_to_copy:
                rel_body.insert(insert_pos, elem)
                insert_pos += 1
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

    # Colapsa espaços vazios excessivos no corpo do relatório
    colapsar_espacos_vazios(rel_body)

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
    }
    existing_exts = {e.attrib.get('Extension', '').lower() for e in ct_root.findall(f'{{{CT_NS}}}Default')}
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
        print('Uso: python mesclar_anexo.py <relatorio.docx> [anexo.docx] [saida.docx]')
        sys.exit(1)

    rel_p = sys.argv[1]
    anx_p = sys.argv[2] if len(sys.argv) > 2 and sys.argv[2].strip() and sys.argv[2] != 'None' else None
    out_p = sys.argv[3] if len(sys.argv) > 3 else rel_p

    merge_anexo(rel_p, anx_p, out_p)
