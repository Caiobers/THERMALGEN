import sys
import os
import zipfile
from lxml import etree

def merge_anexo(relatorio_path, anexo_path, output_path=None):
    if output_path is None:
        output_path = relatorio_path

    W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
    R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
    A_NS = 'http://schemas.openxmlformats.org/drawingml/2006/main'
    V_NS = 'urn:schemas-microsoft-com:vml'
    NSMAP = {'w': W_NS, 'r': R_NS, 'a': A_NS, 'v': V_NS}

    # 1. Read anexo docx
    with zipfile.ZipFile(anexo_path, 'r') as z_anexo:
        anexo_doc_xml = z_anexo.read('word/document.xml')
        try:
            anexo_rels_xml = z_anexo.read('word/_rels/document.xml.rels')
        except KeyError:
            anexo_rels_xml = b'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>'
        
        # Read media files from anexo
        anexo_media = {}
        for f in z_anexo.namelist():
            if f.startswith('word/media/'):
                anexo_media[f] = z_anexo.read(f)

    # 2. Read relatorio docx
    with zipfile.ZipFile(relatorio_path, 'r') as z_rel:
        rel_files = {name: z_rel.read(name) for name in z_rel.namelist()}

    anexo_doc_root = etree.fromstring(anexo_doc_xml)
    anexo_rels_root = etree.fromstring(anexo_rels_xml)
    
    anexo_rels = {}
    for rel in anexo_rels_root:
        r_id = rel.attrib.get('Id')
        r_type = rel.attrib.get('Type')
        r_target = rel.attrib.get('Target')
        anexo_rels[r_id] = {'Type': r_type, 'Target': r_target}

    # 3. Select elements to copy from anexo
    anexo_body = anexo_doc_root.find(f'{{{W_NS}}}body')
    
    # Identify start: look for 'DISTRIBUIÇÃO DOS SENSORES' or 'Apresenta o posicionamento' or '1.1'
    start_idx = 0
    for idx, child in enumerate(anexo_body):
        txt = ''.join(child.itertext()).strip()
        if 'DISTRIBUI' in txt.upper() or 'POSICIONAMENTO' in txt.upper() or '1.1' in txt:
            start_idx = idx
            break

    # Skip any leading empty paragraphs if starting from 0
    while start_idx < len(anexo_body):
        child = anexo_body[start_idx]
        if etree.QName(child).localname == 'p':
            txt = ''.join(child.itertext()).strip()
            drawings = child.xpath('.//w:drawing | .//w:pict', namespaces=NSMAP)
            if not txt and not drawings:
                start_idx += 1
                continue
        break
            
    print(f'Starting extraction from anexo element index {start_idx}')
    
    raw_elements = []
    for idx in range(start_idx, len(anexo_body)):
        child = anexo_body[idx]
        tag = etree.QName(child).localname
        if tag == 'sectPr':
            continue
        raw_elements.append(child)

    # Compress multiple consecutive empty paragraphs to at most 1
    elements_to_copy = []
    consecutive_empty = 0
    for elem in raw_elements:
        tag = etree.QName(elem).localname
        if tag == 'p':
            txt = ''.join(elem.itertext()).strip()
            drawings = elem.xpath('.//w:drawing | .//w:pict', namespaces=NSMAP)
            if not txt and not drawings:
                consecutive_empty += 1
                if consecutive_empty > 1:
                    continue
            else:
                consecutive_empty = 0
        else:
            consecutive_empty = 0
        elements_to_copy.append(elem)

    # Trim trailing empty paragraphs
    while elements_to_copy:
        last = elements_to_copy[-1]
        if etree.QName(last).localname == 'p':
            txt = ''.join(last.itertext()).strip()
            drawings = last.xpath('.//w:drawing | .//w:pict', namespaces=NSMAP)
            if not txt and not drawings:
                elements_to_copy.pop()
                continue
        break

    print(f'Elements to copy: {len(elements_to_copy)}')

    # 4. Parse relatorio XML and rels
    rel_doc_root = etree.fromstring(rel_files['word/document.xml'])
    try:
        rel_rels_root = etree.fromstring(rel_files['word/_rels/document.xml.rels'])
    except KeyError:
        rel_rels_root = etree.fromstring(b'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>')

    # Find highest rId number in relatorio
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

    # Map old rId from anexo to new rId in relatorio
    rid_mapping = {}
    REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships'
    
    for elem in elements_to_copy:
        # Find all r:embed and r:id attributes in drawings/pict/hyperlinks
        for attr_elem in elem.xpath('.//*[@r:embed or @r:id]', namespaces=NSMAP):
            for attr_name in [f'{{{R_NS}}}embed', f'{{{R_NS}}}id']:
                old_rid = attr_elem.attrib.get(attr_name)
                if old_rid and old_rid in anexo_rels:
                    if old_rid not in rid_mapping:
                        max_id_num += 1
                        new_rid = f'rId{max_id_num}'
                        rel_info = anexo_rels[old_rid]
                        
                        old_target = rel_info['Target']
                        # If media target
                        if 'media/' in old_target:
                            filename = os.path.basename(old_target)
                            new_media_name = f'anexo_{filename}'
                            new_target = f'media/{new_media_name}'
                            anexo_media_key = f'word/{old_target}' if not old_target.startswith('word/') else old_target
                            if anexo_media_key in anexo_media:
                                rel_files[f'word/{new_target}'] = anexo_media[anexo_media_key]
                                print(f'Copied media {new_media_name} ({len(anexo_media[anexo_media_key])} bytes)')
                        else:
                            new_target = old_target

                        # Add new relationship to rel_rels_root
                        etree.SubElement(
                            rel_rels_root,
                            f'{{{REL_NS}}}Relationship',
                            attrib={'Id': new_rid, 'Type': rel_info['Type'], 'Target': new_target}
                        )
                        rid_mapping[old_rid] = new_rid

                    attr_elem.attrib[attr_name] = rid_mapping[old_rid]

    # 5. Insert elements into relatorio body where [cole o anexo A aqui] is located
    rel_body = rel_doc_root.find(f'{{{W_NS}}}body')
    target_idx = -1
    for idx, child in enumerate(rel_body):
        txt = ''.join(child.itertext())
        if 'cole o anexo' in txt.lower():
            target_idx = idx
            break

    if target_idx != -1:
        print(f'Found placeholder at index {target_idx}')
        placeholder_elem = rel_body[target_idx]
        insert_pos = target_idx
        for elem in elements_to_copy:
            rel_body.insert(insert_pos, elem)
            insert_pos += 1
        rel_body.remove(placeholder_elem)
    else:
        print('Placeholder not found! Appending before sectPr')
        sect_pr = rel_body.find(f'{{{W_NS}}}sectPr')
        if sect_pr is not None:
            for elem in elements_to_copy:
                rel_body.insert(rel_body.index(sect_pr), elem)
        else:
            for elem in elements_to_copy:
                rel_body.append(elem)

    # 6. Ensure Content_Types has extensions for media
    ct_root = etree.fromstring(rel_files['[Content_Types].xml'])
    CT_NS = 'http://schemas.openxmlformats.org/package/2006/content-types'
    ext_types = {
        'png': 'image/png',
        'jpeg': 'image/jpeg',
        'jpg': 'image/jpeg',
        'emf': 'image/x-emf',
        'wmf': 'image/x-wmf',
    }
    existing_exts = {e.attrib.get('Extension', '').lower() for e in ct_root.findall(f'{{{CT_NS}}}Default')}
    for ext, ctype in ext_types.items():
        if ext not in existing_exts:
            etree.SubElement(ct_root, f'{{{CT_NS}}}Default', attrib={'Extension': ext, 'ContentType': ctype})

    # Save back
    rel_files['word/document.xml'] = etree.tostring(rel_doc_root, xml_declaration=True, encoding='UTF-8', standalone=True)
    rel_files['word/_rels/document.xml.rels'] = etree.tostring(rel_rels_root, xml_declaration=True, encoding='UTF-8', standalone=True)
    rel_files['[Content_Types].xml'] = etree.tostring(ct_root, xml_declaration=True, encoding='UTF-8', standalone=True)

    with zipfile.ZipFile(output_path, 'w', compression=zipfile.ZIP_DEFLATED) as z_out:
        for fname, data in rel_files.items():
            z_out.writestr(fname, data)
    print('SUCESSO')

if __name__ == '__main__':
    if len(sys.argv) < 3:
        print('Uso: python mesclar_anexo.py <relatorio.docx> <anexo.docx> [saida.docx]')
        sys.exit(1)
    
    out = sys.argv[3] if len(sys.argv) > 3 else sys.argv[1]
    merge_anexo(sys.argv[1], sys.argv[2], out)
