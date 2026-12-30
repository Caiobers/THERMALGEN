// Lê a Ficha de Ensaio (Excel) e transforma TODAS as células preenchidas
// numa lista simples. O mapeamento (mapping.js) escolhe depois o que usar.
const ExcelJS = require('exceljs');

function valorSimples(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) {
    // Célula só de hora vem como 30/12/1899: devolve a duração, não uma data falsa.
    if (v.getUTCFullYear() < 1901) return v.toISOString().slice(11, 19);
    return v.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
  }
  if (typeof v === 'object') {
    if (Array.isArray(v.richText)) return v.richText.map((t) => t.text).join('').trim();
    if ('result' in v) return valorSimples(v.result); // célula com fórmula
    if ('text' in v) return String(v.text).trim(); // hyperlink
    if ('error' in v) return '';
    return '';
  }
  return typeof v === 'string' ? v.trim() : v;
}

async function lerFicha(origem) {
  const wb = new ExcelJS.Workbook();
  if (Buffer.isBuffer(origem)) {
    await wb.xlsx.load(origem);
  } else {
    await wb.xlsx.readFile(origem);
  }

  const abas = [];
  const grade = []; // { aba, endereco, linha, coluna, valor }

  wb.eachSheet((ws) => {
    abas.push(ws.name);
    ws.eachRow({ includeEmpty: false }, (row) => {
      row.eachCell({ includeEmpty: false }, (cell) => {
        const valor = valorSimples(cell.value);
        if (valor === '' || valor === null) return;
        grade.push({
          aba: ws.name,
          endereco: cell.address,
          linha: Number(cell.row),
          coluna: Number(cell.col),
          valor,
          // Se for data, guarda também o valor numérico (para achar a primeira e a última).
          ...(cell.value instanceof Date && cell.value.getUTCFullYear() > 1900 ? { data: cell.value.getTime() } : {}),
        });
      });
    });
  });

  return { abas, grade };
}

module.exports = { lerFicha };
