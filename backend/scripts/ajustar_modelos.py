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


def ultrassonica():
    m = Modelo('modelo_ultrassonica.docx')
    if '{conclusao}' in texto(m.raiz):
        return print('já ajustado: ultrassonica')
    comuns(m, m.achar('{#estudos}'))
    vaz, car = m.achar('Executou-se três', todos=True)[:2]
    trocar(vaz, 'três (03) estudos consecutivos', '{qtd_estudos_vazio}')
    trocar(car, 'três (03) estudos consecutivos', '{qtd_estudos_carga}')
    m.salvar()


if __name__ == '__main__':
    lavadora()
    autoclave()
    camara()
    ultrassonica()
