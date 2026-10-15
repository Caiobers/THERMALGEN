const fs = require('fs');
const PizZip = require('pizzip');
const Docxtemplater = require('docxtemplater');

function normalizarFontesZip(zip) {
  // 1. styles.xml
  if (zip.files['word/styles.xml']) {
    let sXml = zip.files['word/styles.xml'].asText();
    sXml = sXml.replace(/w:(ascii|hAnsi|cs|eastAsia)="Times New Roman"/g, 'w:$1="Arial"');
    sXml = sXml.replace(
      /<w:docDefaults>[\s\S]*?<\/w:docDefaults>/g,
      '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:eastAsia="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="20"/><w:szCs w:val="20"/><w:lang w:val="pt-BR" w:eastAsia="pt-BR" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault/></w:docDefaults>'
    );
    // Estilo Normal
    sXml = sXml.replace(
      /(<w:style[^>]*w:styleId="Normal"[^>]*>[\s\S]*?<w:rPr>)([\s\S]*?)(<\/w:rPr>)/g,
      (match, p1, inner, p2) => {
        let r = inner;
        if (!r.includes('<w:rFonts')) r = '<w:rFonts w:ascii="Arial" w:eastAsia="Arial" w:hAnsi="Arial" w:cs="Arial"/>' + r;
        if (r.includes('<w:sz ')) r = r.replace(/<w:sz\s+w:val="[^"]*"\/>/g, '<w:sz w:val="20"/>');
        else r += '<w:sz w:val="20"/>';
        if (r.includes('<w:szCs ')) r = r.replace(/<w:szCs\s+w:val="[^"]*"\/>/g, '<w:szCs w:val="20"/>');
        else r += '<w:szCs w:val="20"/>';
        return `${p1}${r}${p2}`;
      }
    );
    zip.file('word/styles.xml', sXml);
  }

  // 2. document.xml
  if (zip.files['word/document.xml']) {
    let dXml = zip.files['word/document.xml'].asText();
    dXml = dXml.replace(/w:(ascii|hAnsi|cs|eastAsia)="Times New Roman"/g, 'w:$1="Arial"');

    // Em todas as tabelas: todo texto deve ser Arial 10pt (w:sz=20)
    dXml = dXml.replace(/<w:tbl\b[\s\S]*?<\/w:tbl>/g, (tblXml) => {
      return tblXml.replace(/<w:r\b([^>]*)>([\s\S]*?)<\/w:r>/g, (rXml, rAttrs, rInner) => {
        if (rInner.includes('<w:drawing')) return rXml;

        let rPr = '';
        let rContent = rInner;
        const mRPr = rInner.match(/^<w:rPr>([\s\S]*?)<\/w:rPr>/);
        if (mRPr) {
          rPr = mRPr[1];
          rContent = rInner.slice(mRPr[0].length);
        }

        if (rPr.includes('<w:rFonts')) {
          rPr = rPr.replace(/<w:rFonts[^>]*\/>/g, '<w:rFonts w:ascii="Arial" w:eastAsia="Arial" w:hAnsi="Arial" w:cs="Arial"/>');
        } else {
          rPr = '<w:rFonts w:ascii="Arial" w:eastAsia="Arial" w:hAnsi="Arial" w:cs="Arial"/>' + rPr;
        }

        if (rPr.includes('<w:sz ')) {
          rPr = rPr.replace(/<w:sz\s+w:val="[^"]*"\/>/g, '<w:sz w:val="20"/>');
        } else {
          rPr += '<w:sz w:val="20"/>';
        }

        if (rPr.includes('<w:szCs ')) {
          rPr = rPr.replace(/<w:szCs\s+w:val="[^"]*"\/>/g, '<w:szCs w:val="20"/>');
        } else {
          rPr += '<w:szCs w:val="20"/>';
        }

        return `<w:r${rAttrs}><w:rPr>${rPr}</w:rPr>${rContent}</w:r>`;
      });
    });

    // Nos parágrafos comuns: se tiver run sem fonte ou com tamanho 24 (12pt padrão do Normal), padroniza para Arial 10pt (20)
    dXml = dXml.replace(/<w:r\b([^>]*)>([\s\S]*?)<\/w:r>/g, (rXml, rAttrs, rInner) => {
      if (rInner.includes('<w:drawing')) return rXml;

      let rPr = '';
      let rContent = rInner;
      const mRPr = rInner.match(/^<w:rPr>([\s\S]*?)<\/w:rPr>/);
      if (mRPr) {
        rPr = mRPr[1];
        rContent = rInner.slice(mRPr[0].length);
      }

      // Se já tem fonte diferente ou título grande (ex: sz="56"), mantém
      const szMatch = rPr.match(/<w:sz\s+w:val="(\d+)"\/>/);
      if (szMatch && parseInt(szMatch[1], 10) > 24) {
        return rXml; // Título grande da capa
      }

      if (rPr.includes('<w:rFonts')) {
        rPr = rPr.replace(/<w:rFonts[^>]*\/>/g, '<w:rFonts w:ascii="Arial" w:eastAsia="Arial" w:hAnsi="Arial" w:cs="Arial"/>');
      } else {
        rPr = '<w:rFonts w:ascii="Arial" w:eastAsia="Arial" w:hAnsi="Arial" w:cs="Arial"/>' + rPr;
      }

      if (!szMatch || parseInt(szMatch[1], 10) === 24) {
        if (rPr.includes('<w:sz ')) {
          rPr = rPr.replace(/<w:sz\s+w:val="[^"]*"\/>/g, '<w:sz w:val="20"/>');
        } else {
          rPr += '<w:sz w:val="20"/>';
        }
        if (rPr.includes('<w:szCs ')) {
          rPr = rPr.replace(/<w:szCs\s+w:val="[^"]*"\/>/g, '<w:szCs w:val="20"/>');
        } else {
          rPr += '<w:szCs w:val="20"/>';
        }
      }

      return `<w:r${rAttrs}><w:rPr>${rPr}</w:rPr>${rContent}</w:r>`;
    });

    zip.file('word/document.xml', dXml);
  }
}

module.exports = { normalizarFontesZip };
