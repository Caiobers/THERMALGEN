import docx
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
import copy
import sys

sys.stdout.reconfigure(encoding='utf-8')

src_path = r'C:\Users\Caio\Downloads\Relatório Completo Ultrassônica.docx'
out_path = r'backend\templates\modelo_ultrassonica.docx'

doc = docx.Document(src_path)

# 1. Header (cabeçalho)
for s in doc.sections:
    for t in s.header.tables:
        for r in t.rows:
            for c in r.cells:
                if 'LXXTXXL2026-XXX' in c.text:
                    for p in c.paragraphs:
                        if 'LXXTXXL2026-XXX' in p.text:
                            p.text = p.text.replace('LXXTXXL2026-XXX', '{numero_relatorio}')

# 2. Capa e seções do documento
replace_map = {
    'Data da emissão do relatório:': 'Data da emissão do relatório: {data_emissao}',
    'Cliente:': 'Cliente: {cliente_nome}',
    'Endereço:': 'Endereço: {cliente_endereco}',
    'Data do ensaio:': 'Data do ensaio: {data_ensaio}',
    'Equipamento:': 'Equipamento: {equipamento_nome}',
    'Fabricante:': 'Fabricante: {equipamento_fabricante}',
    'Modelo:': 'Modelo: {equipamento_modelo}',
    'Número de série:': 'Número de série: {equipamento_serie}',
    'TAG / Identificação:': 'TAG / Identificação: {equipamento_tag}',
    'Ano de fabricação:': 'Ano de fabricação: {equipamento_ano}',
    'Localização:': 'Localização: {equipamento_local}',
    'Temperatura:': 'Temperatura: {ambiente_temperatura}',
    'Umidade:': 'Umidade: {ambiente_umidade}',
    'Nome do programa:': 'Nome do programa: {programa_nome}',
    'Temperatura de controle (setpoint):': 'Temperatura de controle (setpoint): {programa_temperatura}',
    'Tempo de lavagem:': 'Tempo de lavagem: {programa_tempo_exposicao}',
    'Material lavado:': 'Material lavado: {material_lavado}',
    'Sistema validador:': 'Sistema validador: {sistema_validador}',
    'Certificado:': 'Certificado: {certificado_validador}',
    'Sensores utilizados:': 'Sensores utilizados: {sensores_utilizados}',
}

# Tratamento específico para insumos (pois aparecem múltiplos "Fabricante:", "Lote:", "Validade:")
insumos_state = None

for i, p in enumerate(doc.paragraphs):
    txt = p.text.strip()
    
    # Rastrear insumos
    if txt == 'Soil Test':
        insumos_state = 'soil_test'
        continue
    elif txt == 'Sono Check':
        insumos_state = 'sono_check'
        continue
    elif txt == 'Detergente enzimático':
        insumos_state = 'detergente_enzimatico'
        continue
    elif txt == 'Certificados de Calibração':
        insumos_state = None
    
    if insumos_state:
        if txt.startswith('Fabricante:'):
            p.text = f'Fabricante: {{{insumos_state}_fabricante}}'
            continue
        elif txt.startswith('Lote:'):
            p.text = f'Lote: {{{insumos_state}_lote}}'
            continue
        elif txt.startswith('Validade:'):
            p.text = f'Validade: {{{insumos_state}_validade}}'
            continue
            
    for k, v in replace_map.items():
        if txt == k or txt == k + ' ':
            p.text = v
            break

# 3. Tabela 0 (Elaboração e Revisão - LTL)
tbl0 = doc.tables[0]
for c in [tbl0.rows[2].cells[0], tbl0.rows[2].cells[1]]:
    c.text = 'Nome: {elaborador_nome}\nDepartamento: {elaborador_departamento}\nResponsabilidade: {elaborador_responsabilidade}'
for c in [tbl0.rows[6].cells[0], tbl0.rows[6].cells[1]]:
    c.text = 'Nome: {revisor_ltl_nome}\nDepartamento: {revisor_ltl_depto}\nResponsabilidade: {revisor_ltl_resp}'

# 4. Tabela 1 (Revisão e Aprovação - Cliente)
tbl1 = doc.tables[1]
# Coloca o loop de aprovadores na row 2
for c in [tbl1.rows[2].cells[0], tbl1.rows[2].cells[1]]:
    c.text = '{#aprovadores}Nome: {nome}\nDepartamento: {depto}\nResponsabilidade: {resp}'
tbl1.rows[2].cells[5].text = '{/aprovadores}'

# Remove linhas 3 e 4 da Tabela 1 (de trás pra frente)
for r_idx in [4, 3]:
    tr = tbl1.rows[r_idx]._tr
    tbl1._tbl.remove(tr)

# 5. Tabela 2 (Resumo dos resultados)
tbl2 = doc.tables[2]
tbl2.rows[1].cells[0].text = '{#estudos}Estudo {numero}'
tbl2.rows[1].cells[1].text = '{programa}'
tbl2.rows[1].cells[2].text = '{tipo}'
tbl2.rows[1].cells[3].text = '{resultado}{/estudos}'

# Remove linhas 2 a 6 da Tabela 2 (de trás pra frente)
for r_idx in range(len(tbl2.rows) - 1, 1, -1):
    tr = tbl2.rows[r_idx]._tr
    tbl2._tbl.remove(tr)

# 6. Seção 5.6 Estatísticas:
# Tabela 3 é a primeira tabela de estudo
tbl3 = doc.tables[3]
# Row 0: Estudo {numero}
for c in tbl3.rows[0].cells:
    c.text = 'Estudo {numero}'
# Row 2: tags
tbl3.rows[2].cells[0].text = '{t_min}'
tbl3.rows[2].cells[1].text = '{t_max}'
tbl3.rows[2].cells[2].text = '{t_media}'

# Cria uma cópia da Tabela 3 para versão com Letalidade A0
# Para ter suporte a {#tem_f0} caso haja letalidade A0
tbl_com_f0 = copy.deepcopy(tbl3._tbl)
# Adiciona uma linha na tabela com f0
tr_f0 = parse_xml(r'''
    <w:tr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:tc>
            <w:tcPr><w:gridSpan w:val="2"/></w:tcPr>
            <w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>Letalidade mínima A0</w:t></w:r></w:p>
        </w:tc>
        <w:tc>
            <w:tcPr><w:gridSpan w:val="1"/></w:tcPr>
            <w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t>{f0}</w:t></w:r></w:p>
        </w:tc>
    </w:tr>
''')
tbl_com_f0.append(tr_f0)

# Localiza o parágrafo "Estatísticas" e insere a estrutura do loop
# {#estudos}
# {#sem_f0}
# [tbl3]
# {/sem_f0}
# {#tem_f0}
# [tbl_com_f0]
# {/tem_f0}
# {/estudos}

p_estat = None
for p in doc.paragraphs:
    if p.text.strip() == 'Estatísticas':
        p_estat = p
        break

if p_estat:
    # Insere tags de bloco ao redor da tabela
    # No python-docx, inserimos elementos XML diretamente antes de tbl3
    tbl3_elem = tbl3._tbl
    parent = tbl3_elem.getparent()
    tbl3_idx = parent.index(tbl3_elem)
    
    # Parágrafo {#estudos}
    p_loop_open = parse_xml(r'<w:p xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:r><w:t>{#estudos}</w:t></w:r></w:p>')
    parent.insert(tbl3_idx, p_loop_open)
    tbl3_idx += 1
    
    # Parágrafo {#sem_f0}
    p_sem_f0_open = parse_xml(r'<w:p xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:r><w:t>{#sem_f0}</w:t></w:r></w:p>')
    parent.insert(tbl3_idx, p_sem_f0_open)
    tbl3_idx += 1 # agora tbl3 está aqui
    
    # Após tbl3: {/sem_f0}
    p_sem_f0_close = parse_xml(r'<w:p xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:r><w:t>{/sem_f0}</w:t></w:r></w:p>')
    parent.insert(tbl3_idx + 1, p_sem_f0_close)
    
    # {#tem_f0}
    p_tem_f0_open = parse_xml(r'<w:p xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:r><w:t>{#tem_f0}</w:t></w:r></w:p>')
    parent.insert(tbl3_idx + 2, p_tem_f0_open)
    
    # Tabela com f0
    parent.insert(tbl3_idx + 3, tbl_com_f0)
    
    # {/tem_f0}
    p_tem_f0_close = parse_xml(r'<w:p xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:r><w:t>{/tem_f0}</w:t></w:r></w:p>')
    parent.insert(tbl3_idx + 4, p_tem_f0_close)
    
    # {/estudos}
    p_loop_close = parse_xml(r'<w:p xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:r><w:t>{/estudos}</w:t></w:r></w:p>')
    parent.insert(tbl3_idx + 5, p_loop_close)

# Remove as tabelas antigas 4, 5, 6, 7 (de trás pra frente)
# Note que como doc.tables é avaliado no início, as tabelas originais 4..7 são:
tables_to_remove = [doc.tables[i] for i in range(len(doc.tables) - 1, 3, -1)]
for t in tables_to_remove:
    t._tbl.getparent().remove(t._tbl)

# Salva template gerado
doc.save(out_path)
print(f'Template salvo com sucesso em: {out_path}')
