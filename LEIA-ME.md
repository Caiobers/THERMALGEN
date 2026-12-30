# ThermalGen — como rodar

Precisa do Node.js 20+ instalado (https://nodejs.org).

1. Abra o terminal DENTRO da pasta `thermalgen` e rode (só na primeira vez):

       npm run instalar

2. Ligue tudo:

       npm run dev

3. Abra no navegador: http://localhost:5173

## Relatório a partir de um .zip

Em **Início**, envie o .zip do técnico (um por equipamento). O programa:

1. abre o zip e reconhece cada arquivo pelo conteúdo;
2. mostra em **Dados lidos** o que já está preenchido, com a tabela de estudos;
3. em **Dúvidas**, pergunta o que falta (trava o relatório final) e o que
   conferir, uma coisa por vez, com o documento ao lado. **Ver a lista completa** mostra todas;
4. gera o Word quando não sobrar nada. Antes disso, só rascunho, com
   `[PENDENTE]` no lugar do que falta.

**Deixar em branco** pula a dúvida e faz o dado sair vazio no Word, sem
`[PENDENTE]`. O que é arquivo ou estudo faltando não pode ficar em branco. Enquanto
houver dado em branco, o Word sai como rascunho.

O zip precisa ter: ficha de ensaio (.xlsx), Anexo A (.docx), certificado do
validador e, de cada estudo, o PDF com a estatística (no ValSuite, o PDF de
gráficos com o Relatório de Estatísticas). Os arquivos .v8x e .dhe não bastam.

Se vierem duas fichas ou dois Anexos A que se completam, escolha **Usar os 2
arquivos juntos** na revisão. Cada PDF é ligado ao estudo por data, programa e
Vazio/Carga, e o estudo sai com o número do PDF. O que ficar em dúvida o app
pergunta.

Quando os arquivos se contradizem, a revisão mostra as opções achadas (A, B, C...)
com a origem de cada uma, e um campo para digitar outro valor. O relatório final
só sai depois da resposta. Se os arquivos mudarem, a pergunta volta.

O número do relatório e o cliente vêm da ficha. Se ela não trouxer, entram o
número do nome do zip e o cliente da ordem de serviço. O endereço vem da ordem de
serviço ou de um certificado de calibração feito para o mesmo cliente. Se os dois
trouxerem endereços diferentes, vira dúvida.

Os relatórios em aberto ficam em **Continue de onde parou**. Se o técnico mandar um
zip mais completo, abra o relatório e use **Trocar o zip e manter o que preenchi**:
o que mudou nos arquivos volta para conferência.

O **Histórico** fica em `backend/dados/historico.json` (os Words, em
`backend/saida`). Inclua essas pastas e `backend/uploads` no seu backup.

Para atualizar o programa, feche a janela preta, atualize os arquivos, rode
`Instalar_Dependencias.bat` uma vez e abra o programa de novo. Ele não percebe
mudanças no código sozinho; para programar, use `npm run dev:recarregar --prefix backend`.

## Testes

    npm test --prefix backend

O número do estudo vem do nome do PDF (`07_...pdf` é o estudo 7). Na estufa e na
câmara, os quadros de porta e energia saem dos marcadores de tempo do ValSuite.
A autoclave de peróxido tem modelo próprio e só funciona pelo envio do .zip.

Para conferir zips reais, comparando com o relatório pronto que houver dentro:

    node backend/scripts/conferir_zips.js "C:\pasta\com\zips"

Não coloque arquivos de clientes neste repositório.

## Onde mexer

| O que você quer                          | Arquivo                          |
|------------------------------------------|----------------------------------|
| Ligar uma tag do Word a um dado (de/para)| `backend/src/mapping.js`         |
| Ajustar a leitura da matriz do PDF       | `backend/src/extratores/pdf.js`  |
| Reconhecer um tipo novo de arquivo do zip| `backend/src/ingestao/classificar.js` |
| Mudar o que falta / o que conferir       | `backend/src/ingestao/pendencias.js`  |
| Trocar o template Word                   | `backend/templates/modelo_<equipamento>.docx` |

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
