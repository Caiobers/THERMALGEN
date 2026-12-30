"""Ajusta os modelos Word para as tags novas (revisor, insumos, fases, conclusão...).

Rodar uma vez sobre os modelos antigos:  python scripts/ajustar_modelos.py
É seguro rodar de novo: o que já foi ajustado é pulado.
"""
import copy
import os
import re
import sys
import zipfile
from lxml import etree

W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
q = lambda t: f'{{{W}}}{t}'
PASTA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'templates')


def texto(e):
    return ''.join(t.text or '' for t in e.iter(q('t')))


def por_texto(p, novo):
    """Troca o texto do parágrafo mantendo a formatação do 1º pedaço com texto."""
    runs = [r for r in p.iter(q('r')) if r.find(q('t')) is not None]
    if not runs:
        raise SystemExit(f'Parágrafo sem texto: {novo}')
    base = max(runs, key=lambda r: len(texto(r))) if len(runs) > 1 else runs[0]
    for r in runs:
        if r is not base:
            r.getparent().remove(r)
    ts = base.findall(q('t'))
    for t in ts[1:]:
        base.remove(t)
    ts[0].text = novo
    ts[0].set('{http://www.w3.org/XML/1998/namespace}space', 'preserve')


def trocar(p, de, para):
    """Troca um trecho que pode estar quebrado em vários pedaços."""
    ts = list(p.iter(q('t')))
    cheio = ''.join(t.text or '' for t in ts)
    i = cheio.find(de)
    if i < 0:
        raise SystemExit(f'Não achei "{de}" em "{cheio[:80]}"')
    fim, pos, posto = i + len(de), 0, False
    for t in ts:
        s = t.text or ''
        a, b = max(i, pos), min(fim, pos + len(s))
        if a < b:
            t.text = s[:a - pos] + ('' if posto else para) + s[b - pos:]
            t.set('{http://www.w3.org/XML/1998/namespace}space', 'preserve')
            posto = True
        pos += len(s)


class Modelo:
    def __init__(self, nome):
        self.caminho = os.path.join(PASTA, nome)
        with zipfile.ZipFile(self.caminho) as z:
            self.itens = [(i, z.read(i.filename)) for i in z.infolist()]
        self.raiz = etree.fromstring(dict((i.filename, d) for i, d in self.itens)['word/document.xml'])
        self.corpo = self.raiz.find(q('body'))

    def ps(self):
        return [e for e in self.corpo if e.tag == q('p')]

    def achar(self, inicio, depois=None, todos=False):
        ps = self.ps()
        if depois is not None:
            ps = ps[ps.index(depois) + 1:]
        r = [p for p in ps if texto(p).strip().startswith(inicio)]
        if todos:
            return r
        if not r:
            raise SystemExit(f'{self.caminho}: não achei "{inicio}"')
        return r[0]

    def tag_antes(self, alvo, tag, modelo):
        p = self.novo(modelo, tag)
        alvo.addprevious(p)
        return p

    def tag_depois(self, alvo, tag, modelo):
        p = self.novo(modelo, tag)
        alvo.addnext(p)
        return p

    def novo(self, modelo, txt):
        p = copy.deepcopy(modelo)
        for b in p.xpath('.//*[local-name()="bookmarkStart" or local-name()="bookmarkEnd"]'):
            b.getparent().remove(b)
        por_texto(p, txt)
        return p

    def salvar(self):
        xml = etree.tostring(self.raiz, xml_declaration=True, encoding='UTF-8', standalone=True)
        with zipfile.ZipFile(self.caminho, 'w', zipfile.ZIP_DEFLATED) as z:
            for i, d in self.itens:
                z.writestr(i, xml if i.filename == 'word/document.xml' else d)
        print('ok', os.path.basename(self.caminho))


def comuns(m, corpo_txt):
    for p in m.raiz.iter(q('p')):
        if re.search(r'Nome:\s*Thiago Gomes', texto(p)):
            trocar(p, 'Thiago Gomes', '{revisor_ltl_nome}')
            irmaos = list(p.getparent().iter(q('p')))
            for o in irmaos[irmaos.index(p):]:
                t = texto(o)
                if re.match(r'\s*Departamento:\s*Qualidade', t):
                    trocar(o, 'Qualidade', '{revisor_ltl_depto}')
                elif re.match(r'\s*Responsabilidade:\s*Revisão', t):
                    trocar(o, 'Revisão', '{revisor_ltl_resp}')
            break
    por_texto(m.achar('Todos os critérios de aceitação foram atendidos'), '{conclusao}')
    inc = m.achar('A incerteza de medição considerada')
    a = m.tag_depois(inc, '{#tem_comentarios}', corpo_txt)
    b = m.tag_depois(a, '{comentarios}', inc)
    m.tag_depois(b, '{/tem_comentarios}', corpo_txt)


def tabelas_por_fase(m, com_pressao=False):
    """Cada bloco de estatística vira dois: um simples e um com as fases do ciclo."""
    for tag in ('sem_f0', 'tem_f0'):
        abre = m.achar('{#%s}' % tag)
        fecha = m.achar('{/%s}' % tag)
        filhos = list(m.corpo)
        bloco = filhos[filhos.index(abre):filhos.index(fecha) + 1]
        prefixo = 'f0' if tag == 'tem_f0' else 'sem_f0'
        copia = [copy.deepcopy(e) for e in bloco]
        por_texto(abre, '{#%s_simples}' % prefixo)
        por_texto(fecha, '{/%s_simples}' % prefixo)
        ancora = fecha
        for e in copia:
            ancora.addnext(e)
            ancora = e
        por_texto(copia[0], '{#%s_fases}' % prefixo)
        por_texto(copia[-1], '{/%s_fases}' % prefixo)
        tbl = next(e for e in copia if e.tag == q('tbl'))
        linhas = tbl.findall(q('tr'))
        titulo, cab, val = linhas[0], linhas[1], linhas[2]
        fase = copy.deepcopy(titulo)
        ps = [p for p in fase.iter(q('p')) if texto(p).strip()]
        por_texto(ps[0], '{#fases}{fase_nome}')
        cab.addprevious(fase)
        for campo in ('t_min', 't_max', 't_media'):
            alvo = next(p for p in val.iter(q('p')) if '{%s}' % campo in texto(p))
            trocar(alvo, '{%s}' % campo, '{fase_%s}' % campo + ('{/fases}' if campo == 't_media' else ''))


def lavadora():
    m = Modelo('modelo_lavadora.docx')
    if '{conclusao}' in texto(m.raiz):
        return print('já ajustado: lavadora')
    marca = m.achar('{#programas}')
    comuns(m, marca)
    trocar(m.achar('Material lavado:'), '{programa_tempo_secagem}', '{programa_material}')
    vaz, car = m.achar('Executou-se ', todos=True)[:2]
    for p, t in ((vaz, 'vazio'), (car, 'carga')):
        trocar(p, 'quatro (04) estudos consecutivos', '{qtd_estudos_%s}' % t)
        trocar(p, 'para cada programa conforme', 'conforme')
    trocar(m.achar('A temperatura para análise do tempo'), '80', '{a0_temperatura_minima}')
    trocar(m.achar('t1 e t2'), 'maior ou igual a 80', 'maior ou igual a {a0_temperatura_minima}')

    # testes de limpeza: só saem os que foram feitos
    soil = m.achar('Teste de eficiência da limpeza com Soil', todos=True)[-1]
    prot = m.achar('Teste de residual de proteína', todos=True)[-1]
    sono = m.achar('Teste de eficiência da limpeza com Sono', todos=True)[-1]
    fim = m.achar('Estudo de distribuição de temperatura', todos=True)[-1]
    for ini, prox, tag in ((soil, prot, 'teste_soil'), (prot, sono, 'teste_proteina'), (sono, fim, 'teste_sono')):
        m.tag_antes(ini, '{#%s}' % tag, marca)
        m.tag_antes(prox, '{/%s}' % tag, marca)

    # insumos em lista
    nome = m.achar('Soil Test', depois=fim)
    cert = m.achar('Certificados de Calibração', depois=nome)
    fab, lote, val = (m.achar(x, depois=nome) for x in ('Fabricante:', 'Lote:', 'Validade:'))
    filhos = list(m.corpo)
    dentro = filhos[filhos.index(nome):filhos.index(cert)]
    vazio = next((e for e in dentro if e.tag == q('p') and not texto(e).strip()), None)
    for p, t in ((nome, '{insumo_nome}'), (fab, 'Fabricante: {insumo_fabricante}'), (lote, 'Lote: {insumo_lote}'), (val, 'Validade: {insumo_validade}')):
        por_texto(p, t)
    for e in dentro:
        if e not in (nome, fab, lote, val, vazio) and e.find('.//' + q('sectPr')) is None:
            m.corpo.remove(e)
    if vazio is not None:
        m.corpo.remove(vazio)
        val.addnext(vazio)
    m.tag_antes(nome, '{#insumos}', marca)
    m.tag_depois(vazio if vazio is not None else val, '{/insumos}', marca)

    por_texto(m.achar('Sistema validador:'), 'Sistema validador: {sistema_validador}')
    por_texto(m.achar('Certificado:'), 'Certificado: {certificado_validador}')
    s = m.achar('Sensores utilizados:')
    por_texto(s, 'Sensores utilizados: {sensores_utilizados}')
    m.tag_antes(s, '{#tem_sensores}', marca)
    m.tag_depois(s, '{/tem_sensores}', marca)
    tabelas_por_fase(m)
    m.salvar()


def autoclave():
    m = Modelo('modelo_autoclave.docx')
    if '{conclusao}' in texto(m.raiz):
        return print('já ajustado: autoclave')
    comuns(m, m.achar('{#programas}'))
    trocar(m.achar('Executaram-se três'), 'três (03) estudos consecutivos de câmara vazia para cada programa', '{qtd_estudos_vazio} de câmara vazia')
    car = m.achar('Executou-se três')
    trocar(car, 'três (03) estudos consecutivos', '{qtd_estudos_carga}')
    trocar(car, ' para cada programa', '')
    trocar(m.achar('A letalidade mínima requerida'), 'XX,XX', '{f0_minimo_requerido}')
    for titulo, pref in (('Indicador Microbiológico', 'indicador_micro'), ('Integrador Químico', 'integrador_quimico')):
        t = m.achar(titulo)
        for rot, campo in (('Fabricante', 'fabricante'), ('Modelo', 'modelo'), ('Lote', 'lote'), ('Validade', 'validade')):
            por_texto(m.achar(rot, depois=t), '%s: {%s_%s}' % (rot, pref, campo))
    por_texto(m.achar('Sistema validador:'), 'Sistema validador: {sistema_validador}')
    c1, c2 = m.achar('Certificado:', todos=True)[:2]
    por_texto(c1, 'Certificado: {certificado_validador}')
    por_texto(c2, 'Certificado: {calibracao_transdutor}')
    por_texto(m.achar('Sensores utilizados:'), 'Sensores utilizados: {sensores_utilizados}')
    por_texto(m.achar('Transdutor de pressão'), 'Transdutor de pressão: {transdutor_pressao}')
    m.salvar()


def camara():
    m = Modelo('modelo_camara.docx')
    if '{conclusao}' in texto(m.raiz):
        return print('já ajustado: camara')
    comuns(m, m.achar('{#sem_umidade}'))
    m.salvar()


def celula(modelo, txt, colunas=1, negrito=None):
    tc = copy.deepcopy(modelo)
    ps = tc.findall(q('p'))
    for p in ps[1:]:
        tc.remove(p)
    por_texto(ps[0], txt)
    pr = tc.find(q('tcPr'))
    for e in pr.findall(q('gridSpan')):
        pr.remove(e)
    if colunas > 1:
        g = etree.Element(q('gridSpan'))
        g.set(q('val'), str(colunas))
        pr.find(q('tcW')).addnext(g)
    if negrito:
        for rpr in tc.iter(q('rPr')):
            if rpr.find(q('b')) is None:
                fontes = rpr.find(q('rFonts'))
                b = etree.Element(q('b'))
                rpr.insert(0, b) if fontes is None else fontes.addnext(b)
    return tc


def quadro(base, titulo, linhas):
    """Quadro no desenho da tabela de estatísticas do modelo (4 colunas)."""
    t = copy.deepcopy(base)
    trs = t.findall(q('tr'))
    cab, val = trs[0], trs[1]
    for tr in trs[2:]:
        t.remove(tr)
    cinza, branca = cab.findall(q('tc'))[1], val.findall(q('tc'))[1]
    larguras = [int(g.get(q('w'))) for g in t.find(q('tblGrid'))]

    def linha(origem, cels):
        tr = copy.deepcopy(origem)
        for tc in tr.findall(q('tc')):
            tr.remove(tc)
        for e in tr.iter(q('tblHeader')):
            e.getparent().remove(e)
            break
        pos = 0
        for modelo, txt, n in cels:
            c = celula(modelo, txt, n)
            c.find(q('tcPr')).find(q('tcW')).set(q('w'), str(sum(larguras[pos:pos + n])))
            pos += n
            tr.append(c)
        return tr

    novas = [linha(cab, [(cinza, titulo, 4)])]
    for l in linhas:
        if len(l) == 2:
            novas.append(linha(val, [(branca, l[0], 1), (branca, l[1], 3)]))
        else:
            tipo = cinza if l[1].startswith('T. ') else branca
            novas.append(linha(cab if tipo is cinza else val, [(tipo, x, 1) for x in l]))
    t.remove(cab)
    t.remove(val)
    for n in novas:
        t.append(n)
    return t


T = ('T. Mínima (ºC)', 'T. Máxima (ºC)', 'T. Média (ºC)')
fase = lambda rot, n: (rot, '{fase%d_min}' % n, '{fase%d_max}' % n, '{fase%d_media}' % n)
DH = 'Data / Horário '


def aprovadores_em_lista(m):
    """Um bloco de assinatura por responsável do cliente (o modelo só tinha um)."""
    p = next(p for p in m.raiz.iter(q('p')) if '{aprovador1_nome}' in texto(p))
    tr = next(a for a in p.iterancestors() if a.tag == q('tr'))
    for o in tr.iter(q('p')):
        for de, para in (('{aprovador1_nome}', '{nome}'), ('{aprovador1_depto}', '{depto}'), ('{aprovador1_resp}', '{resp}')):
            if de in texto(o):
                trocar(o, de, para)
    primeira = next(o for o in tr.iter(q('p')) if 'Nome:' in texto(o))
    trocar(primeira, 'Nome:', '{#aprovadores}Nome:')
    ultima = list(tr.iter(q('p')))[-1]
    r = etree.SubElement(ultima, q('r'))
    etree.SubElement(r, q('t')).text = '{/aprovadores}'


def camara_estudos():
    """Um quadro por estudo, com os horários e os tempos de retorno."""
    m = Modelo('modelo_camara.docx')
    if '{#aberturas}' in texto(m.raiz):
        return print('já ajustado: camara (estudos)')
    marca = m.achar('{#sem_umidade}')
    aprovadores_em_lista(m)

    # 5.2: umidade só quando houver
    u = m.achar('Umidade de exposição:')
    m.tag_antes(u, '{#tem_umidade}', marca)
    m.tag_depois(u, '{/tem_umidade}', marca)

    # 5.3: só o que foi feito
    dist = m.achar('Estudo de distribuição de temperatura e umidade')
    for p, tag, txt in (
        (dist, 'tem_estudos_24h', 'Estudo de distribuição de temperatura{#tem_umidade} e umidade{/tem_umidade} ({condicoes_24h})'),
        (m.achar('Estudo de abertura de porta', depois=dist), 'tem_abertura_porta', None),
        (m.achar('Estudo de queda de energia', depois=dist), 'tem_queda_energia', None),
    ):
        if txt:
            por_texto(p, txt)
        m.tag_antes(p, '{#%s}' % tag, marca)
        m.tag_depois(p, '{/%s}' % tag, marca)

    # 5.4: uma dupla máxima/mínima por faixa
    mx, mn = m.achar('Temperatura máxima ≤'), m.achar('Temperatura mínima ≥')
    trocar(mx, '{criterio_temp_max}', '{max}')
    trocar(mn, '{criterio_temp_min}', '{min}')
    m.tag_antes(mx, '{#criterios}', marca)
    m.tag_depois(mn, '{/criterios}', marca)
    livre = m.novo(mn, '{criterios_aceitacao_texto}')
    fim = m.achar('{/criterios}')
    fim.addnext(livre)
    m.tag_antes(livre, '{^criterios}', marca)
    m.tag_depois(livre, '{/criterios}', marca)
    ux, un = m.achar('Umidade máxima ≤'), m.achar('Umidade mínima ≥')
    m.tag_antes(ux, '{#tem_umidade}', marca)
    m.tag_depois(un, '{/tem_umidade}', marca)

    # 5.6: uma linha por estudo
    resumo = next(e for e in m.corpo if e.tag == q('tbl') and '{e24_vazio_num}' in texto(e))
    trs = resumo.findall(q('tr'))
    for tr in trs[2:]:
        resumo.remove(tr)
    cels = trs[1].findall(q('tc'))
    modelo = cels[1]
    for tc, t in zip(cels, ('{#estudos}Estudo {numero}', '{programa}', '{tipo}', '{resultado}{/estudos}')):
        novo = celula(modelo, t)
        novo.find(q('tcPr')).find(q('tcW')).set(q('w'), tc.find(q('tcPr')).find(q('tcW')).get(q('w')))
        trs[1].replace(tc, novo)

    # 5.7: quadros
    base = next(e for e in m.corpo if e.tag == q('tbl') and '{ap_fase1_min}' in texto(e))
    blocos = (
        ('estudos_24h', 'Estudo {numero} - {horas} horas ({condicao}) {setpoint}', [
            (DH + 'de início do estudo', '{inicio}'),
            (DH + 'final do estudo', '{fim}'),
            ('Resultado',) + T,
            ('{horas} horas', '{t_min}', '{t_max}', '{t_media}'),
        ]),
        ('aberturas', 'Estudo {numero} - Simulação de abertura de porta {setpoint}', [
            (DH + 'de início do estudo', '{inicio}'),
            (DH + 'da abertura de porta', '{abertura}'),
            (DH + 'em que o primeiro sensor saiu dos critérios', '{primeiro_fora}'),
            (DH + 'do fechamento de porta', '{fechamento}'),
            (DH + 'em que o último sensor retornou aos critérios', '{ultimo_retorno}'),
            (DH + 'final do estudo', '{fim}'),
            ('Resultado',) + T,
            fase('Início do estudo a abertura de porta', 1),
            fase('Abertura ao fechamento de porta', 2),
            fase('Equipamento estabilizado ao final do estudo', 3),
            ('Tempo total em que todos os sensores de temperatura retornam aos critérios de aceitação após o fechamento da porta.', '{tempo_retorno}'),
        ]),
        ('quedas', 'Estudo {numero} - Simulação de queda de energia {setpoint}', [
            (DH + 'de início do estudo', '{inicio}'),
            (DH + 'da queda de energia', '{queda}'),
            (DH + 'em que o primeiro sensor saiu dos critérios', '{primeiro_fora}'),
            (DH + 'do restabelecimento de energia', '{restabelecimento}'),
            (DH + 'em que o último sensor retornou aos critérios', '{ultimo_retorno}'),
            (DH + 'final do estudo', '{fim}'),
            ('Resultado',) + T,
            fase('Início do estudo a queda de energia', 1),
            fase('Queda ao restabelecimento de energia', 2),
            fase('Equipamento estabilizado ao final do estudo', 3),
            ('Tempo total em que todos os sensores de temperatura retornam aos critérios de aceitação após o restabelecimento da energia (se aplicável).', '{tempo_retorno}'),
            ('Tempo total que o equipamento permaneceu dentro dos critérios de aceitação sem o fornecimento de energia.', '{tempo_sem_energia}'),
        ]),
    )
    pos = marca
    for tag, titulo, linhas in blocos:
        abre = m.novo(marca, '{#%s}' % tag)
        t = quadro(base, titulo, linhas)
        vazio = etree.Element(q('p'))
        fecha = m.novo(marca, '{/%s}' % tag)
        for e in (abre, t, vazio, fecha):
            pos.addnext(e)
            pos = e
    m.corpo.remove(base)
    m.salvar()


def remover_entre(m, primeiro, ultimo):
    filhos = list(m.corpo)
    for e in filhos[filhos.index(primeiro):filhos.index(ultimo)]:
        if e.find('.//' + q('sectPr')) is None:
            m.corpo.remove(e)


def peroxido():
    """Modelo do esterilizador por peróxido, derivado do de vapor sem o que é só de vapor."""
    destino = os.path.join(PASTA, 'modelo_peroxido.docx')
    if os.path.exists(destino):
        return print('já existe: peroxido')
    m = Modelo('modelo_autoclave.docx')
    m.caminho = destino
    marca = m.achar('{#programas}')

    norma = m.achar('ABNT NBR ISO 17665-1')
    remover_entre(m, m.achar('ABNT ISO/TS 17665-2'), m.achar('Métodos'))
    por_texto(norma, '{norma};')
    m.tag_antes(norma, '{#normas}', marca)
    m.tag_depois(norma, '{/normas}', marca)
    m.corpo.remove(m.achar('Tempo de secagem:'))

    estanq = m.achar('Ensaio de estanqueidade', depois=m.achar('Ensaios realizados', todos=True)[-1])
    remover_entre(m, estanq, m.achar('Estudo de temperatura (ciclo vazio)', depois=estanq))
    for quando, fim in (('vazio', 'Estudo de temperatura (ciclo com carga)'), ('carga', 'Para atender o método')):
        ini = m.achar('Temperatura mínima maior ou igual à de esterilização', depois=m.achar('Ensaios realizados', todos=True)[-1])
        mx = m.achar('Temperatura máxima menor ou igual a 3ºC', depois=ini)
        dif = m.achar('Diferença entre a temperatura', depois=mx)
        tempo = m.achar('O tempo de exposição (esterilização)', depois=dif)
        por_texto(ini, 'Temperatura mínima maior ou igual a {criterio_%s_min} durante a exposição;' % quando)
        por_texto(mx, 'Temperatura máxima menor ou igual a {criterio_%s_max} durante a exposição;' % quando)
        m.corpo.remove(dif)
        por_texto(tempo, 'O tempo de exposição não deve ser inferior a {criterio_tempo}.')
        m.tag_antes(tempo, '{#tem_criterio_tempo}', marca)
        m.tag_depois(tempo, '{/tem_criterio_tempo}', marca)
    remover_entre(m, m.achar('Para atender o método'), m.achar('Abaixo são descritas as informações do indicador'))
    transdutor = m.achar('Transdutor de pressão')
    m.corpo.remove(m.achar('Certificado:', depois=transdutor))
    m.corpo.remove(transdutor)

    # estatística: sem pressão e sem letalidade
    ini, fim = m.achar('{#tem_f0}'), m.achar('{/tem_f0}')
    filhos = list(m.corpo)
    for e in filhos[filhos.index(ini):filhos.index(fim) + 1]:
        m.corpo.remove(e)
    tbl = next(e for e in m.corpo if e.tag == q('tbl') and '{p_min}' in texto(e))
    for tr in tbl.findall(q('tr')):
        if 'P. Mínima' in texto(tr) or '{p_min}' in texto(tr):
            tbl.remove(tr)
    m.salvar()


def ultrassonica_insumos():
    """Insumos e testes de limpeza variam: viram lista e escolha, como na lavadora."""
    m = Modelo('modelo_ultrassonica.docx')
    if '{#insumos}' in texto(m.raiz):
        return print('já ajustado: ultrassonica (insumos)')
    marca = m.achar('{#estudos}')
    titulo = m.achar('Ensaios realizados', todos=True)[-1]
    testes = [('soil', 'Teste de eficiência da limpeza com Soil'), ('proteina', 'Teste de residual de proteína'),
              ('sono', 'Teste de eficiência da limpeza com Sono'), ('gke', 'Teste de eficiência da limpeza com Gke'),
              ('washcheck', 'Teste de eficiência da limpeza com Wash')]
    ps = [m.achar(t, depois=titulo) for _, t in testes] + [m.achar('Estudo de temperatura (ciclo vazio)', depois=titulo)]
    for (tag, _), ini, prox in zip(testes, ps, ps[1:]):
        m.tag_antes(ini, '{#teste_%s}' % tag, marca)
        m.tag_antes(prox, '{/teste_%s}' % tag, marca)

    nome = m.achar('Soil Test', depois=ps[-1])
    cert = m.achar('Certificados de Calibração', depois=nome)
    fab, lote, val = (m.achar(x, depois=nome) for x in ('Fabricante:', 'Lote:', 'Validade:'))
    for p, t in ((nome, '{insumo_nome}'), (fab, 'Fabricante: {insumo_fabricante}'), (lote, 'Lote: {insumo_lote}'), (val, 'Validade: {insumo_validade}')):
        por_texto(p, t)
    filhos = list(m.corpo)
    for e in filhos[filhos.index(val) + 1:filhos.index(cert)]:
        if e.find('.//' + q('sectPr')) is None:
            m.corpo.remove(e)
    m.tag_antes(nome, '{#insumos}', marca)
    m.tag_depois(val, '{/insumos}', marca)
    m.salvar()


def ultrassonica():
    m = Modelo('modelo_ultrassonica.docx')
    if '{conclusao}' in texto(m.raiz):
        return print('já ajustado: ultrassonica')
    comuns(m, m.achar('{#estudos}'))
    vaz, car = m.achar('Executou-se três', todos=True)[:2]
    trocar(vaz, 'três (03) estudos consecutivos', '{qtd_estudos_vazio}')
    trocar(car, 'três (03) estudos consecutivos', '{qtd_estudos_carga}')
    m.salvar()


def ultrassonica_quadros():
    """Valores no centro, um espaço entre os quadros e sensores só quando houver."""
    m = Modelo('modelo_ultrassonica.docx')
    if '{#tem_sensores}' in texto(m.raiz):
        return print('já ajustado: ultrassonica (quadros)')
    marca = m.achar('{#estudos}')
    sensores = m.achar('Sensores utilizados')
    m.tag_antes(sensores, '{#tem_sensores}', marca)
    m.tag_depois(sensores, '{/tem_sensores}', marca)
    for tbl in m.corpo.iter(q('tbl')):
        if '{t_min}' not in texto(tbl) and '{#estudos}' not in texto(tbl):
            continue
        for p in tbl.iter(q('p')):
            ppr = p.find(q('pPr'))
            if ppr is None:
                ppr = etree.Element(q('pPr'))
                p.insert(0, ppr)
            jc = ppr.find(q('jc'))
            if jc is None:
                jc = etree.Element(q('jc'))
                rpr = ppr.find(q('rPr'))
                ppr.insert(len(ppr) if rpr is None else list(ppr).index(rpr), jc)
            jc.set(q('val'), 'center')
        if tbl.getparent() is m.corpo and '{t_min}' in texto(tbl):
            tbl.addnext(etree.Element(q('p')))
    # o título do índice caía no fim da página das assinaturas
    indice = next(p for p in m.corpo.iter(q('p')) if re.fullmatch(r'[ÍI]NDICE', texto(p).strip()))
    ppr = indice.find(q('pPr'))
    if ppr is None:
        ppr = etree.Element(q('pPr'))
        indice.insert(0, ppr)
    ppr.insert(1 if ppr.find(q('pStyle')) is not None else 0, etree.Element(q('pageBreakBefore')))
    m.salvar()


def camara_selo():
    """Selo na capa e linha de acreditação no cabeçalho, iguais aos dos outros modelos."""
    destino = os.path.join(PASTA, 'modelo_camara.docx')
    with zipfile.ZipFile(destino) as z:
        arq = [(i, z.read(i.filename)) for i in z.infolist()]
    dados = {i.filename: d for i, d in arq}
    if 'CRL 1633' in dados['word/header2.xml'].decode('utf-8'):
        return print('já ajustado: camara (selo)')
    with zipfile.ZipFile(os.path.join(PASTA, 'modelo_autoclave.docx')) as z:
        dados['word/header2.xml'] = z.read('word/header2.xml')
        selo = z.read('word/media/image1.png')
        origem = etree.fromstring(z.read('word/document.xml')).find(q('body'))
    desenho = copy.deepcopy(origem[0].find('.//' + q('drawing')))
    r = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'
    for e in desenho.iter():
        if e.get(r + 'embed'):
            e.set(r + 'embed', 'rIdSelo')
    raiz = etree.fromstring(dados['word/document.xml'])
    etree.SubElement(raiz.find(q('body'))[0], q('r')).append(desenho)
    # título um pouco à esquerda, como nos outros, para não ficar sob o selo
    for p in raiz.find(q('body')).findall(q('p'))[:6]:
        if re.match(r'RELATÓRIO DE|QUALIFICAÇÃO', texto(p).strip()):
            ind = etree.Element(q('ind'))
            ind.set(q('left'), '-567')
            ind.set(q('right'), '-143')
            p.find(q('pPr')).find(q('jc')).addprevious(ind)
    dados['word/document.xml'] = etree.tostring(raiz, xml_declaration=True, encoding='UTF-8', standalone=True)
    rels = etree.fromstring(dados['word/_rels/document.xml.rels'])
    etree.SubElement(rels, rels[0].tag, Id='rIdSelo', Type=r[1:-1] + '/image', Target='media/selo.png')
    dados['word/_rels/document.xml.rels'] = etree.tostring(rels, xml_declaration=True, encoding='UTF-8', standalone=True)
    tipos = etree.fromstring(dados['[Content_Types].xml'])
    if not any(t.get('Extension') == 'png' for t in tipos):
        tipos.insert(0, etree.Element(tipos[0].tag.split('}')[0] + '}Default', Extension='png', ContentType='image/png'))
    dados['[Content_Types].xml'] = etree.tostring(tipos, xml_declaration=True, encoding='UTF-8', standalone=True)
    with zipfile.ZipFile(destino, 'w', zipfile.ZIP_DEFLATED) as z:
        for i, _ in arq:
            z.writestr(i.filename, dados[i.filename])
        z.writestr('word/media/selo.png', selo)
    print('ok modelo_camara.docx (selo)')


if __name__ == '__main__':
    lavadora()
    autoclave()
    camara()
    camara_estudos()
    camara_selo()
    ultrassonica()
    ultrassonica_insumos()
    ultrassonica_quadros()
    peroxido()
