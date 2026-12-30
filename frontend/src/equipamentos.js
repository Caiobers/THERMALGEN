import { Droplets, FlaskConical, Thermometer, Waves, Wind } from 'lucide-react';

// Os cinco tipos com modelo de relatório. `partes: false` = só funciona por .zip.
export const EQUIPAMENTOS = [
  { id: 'termodesinfectora', nome: 'Lavadora Termodesinfectora', descricao: 'Desinfecção por calor úmido, com A0', icone: Droplets, cor: 'from-emerald-500 to-teal-600' },
  { id: 'autoclave', nome: 'Autoclave a vapor', descricao: 'Vapor saturado sob pressão, com F0', icone: FlaskConical, cor: 'from-indigo-500 to-violet-600' },
  { id: 'peroxido', nome: 'Autoclave de peróxido', descricao: 'Esterilização a baixa temperatura', icone: Wind, cor: 'from-fuchsia-500 to-purple-600', partes: false },
  { id: 'ultrassonica', nome: 'Lavadora Ultrassônica', descricao: 'Limpeza por cavitação', icone: Waves, cor: 'from-cyan-500 to-blue-600' },
  { id: 'camara', nome: 'Câmara Térmica / Estufa', descricao: 'Câmaras, estufas, freezers e refrigeradores', icone: Thermometer, cor: 'from-amber-500 to-orange-600' },
];
export const equipamento = (id) => EQUIPAMENTOS.find((e) => e.id === id);

const PADROES = [
  ['peroxido', /peroxido|sterrad|plasma/], ['ultrassonica', /ultrass/], ['termodesinfectora', /lavadora|termodesinf/],
  ['autoclave', /autoclave/], ['camara', /camara|estufa|freezer|refrigerador|geladeira|incubadora/],
];
// Registro digitado à mão não diz o tipo; tenta pelo nome do equipamento.
export function tipoDoRegistro(h) {
  const t = String(h.equipamento || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return h.tipo || PADROES.find(([, re]) => re.test(t))?.[0] || null;
}

const tempo = (d) => { const m = String(d || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : 0; };
export const maisRecentes = (lista) => [...lista].sort((a, b) => tempo(b.data) - tempo(a.data));

// Já saiu o Word final e nada mudou depois.
export const estaPronto = (p) => !!p.gerado && !p.gerado.rascunho && !p.gerado.desatualizado;
