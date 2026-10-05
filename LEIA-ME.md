# ThermalGen — como rodar

Precisa do Node.js 20+ instalado (https://nodejs.org).

1. Abra o terminal DENTRO da pasta `thermalgen` e rode (só na primeira vez):

       npm run instalar

2. Ligue tudo:

       npm run dev

3. Abra no navegador: http://localhost:5173

## Onde mexer

| O que você quer                          | Arquivo                          |
|------------------------------------------|----------------------------------|
| Ligar uma tag do Word a um dado (de/para)| `backend/src/mapping.js`         |
| Ajustar a leitura da matriz do PDF       | `backend/src/extratores/pdf.js`  |
| Trocar o template Word                   | `backend/templates/modelo.docx`  |

## Como criar um campo novo (3 passos)

1. No Word (`modelo.docx`), escreva a tag onde quiser: `{equipamento_serie}`
   (digite a tag toda de uma vez, sem trocar a formatação no meio).
2. Em `backend/src/mapping.js`, dentro de `CAMPOS`, adicione:

       equipamento_serie: { origem: 'xlsx', rotulo: 'Nº de Série' },

3. Salve e gere o relatório de novo. Tag sem dado = fica em branco.

## Tabelas dinâmicas no Word

Tabela que cresce conforme os estudos: deixe UMA linha no modelo, ponha
`{#estudos}` na primeira célula e `{/estudos}` na última (veja a tabela
"Resumo dos resultados"). Colunas: `{tipo}` `{programa}` `{resultado}`
`{t_min}` `{t_max}` `{t_media}` `{p_min}` `{p_max}` `{p_media}` `{f0}`.
Só ciclos vazios: `{#estudos_vazio}...{/estudos_vazio}`. Só com carga:
`{#estudos_carga}...{/estudos_carga}`.

Tabelas fixas (Estudo 1, 2, 3…): `{estudo1_t_min}` `{estudo1_t_max}`
`{estudo2_t_media}` … até `estudo12_`.

`modelo_original.docx` é o seu arquivo sem nenhuma tag (backup).
