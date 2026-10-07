const texto = `
Statistic's name: Relatório de A0
Interval : 
Start: 04/09/26 17:28:08
End: 04/09/26 17:33:08
F Config. - Custom, Z Value= +10,0 °C; Tb Temp.= +80,0 °C; Min. Temp. To Calc. P Value= +65,0 °C
F Acc. 31,42 30,54 32,73 30,60 32,32 32,12 32,84 31,73 31,53 31,62 31,19 29,59
`;

function testar(bloco) {
    let letalidadeMinima = null;
    const matchFAcc = bloco.match(/F Acc\.\s+([\d,\.\s]+)/i);
    if (matchFAcc) {
        const numbers = matchFAcc[1].trim().split(/\s+/).map(n => parseFloat(n.replace(',', '.')));
        const validNumbers = numbers.filter(n => !isNaN(n));
        if (validNumbers.length > 0) {
            letalidadeMinima = Math.min(...validNumbers);
        }
    }
    console.log("Letalidade Mínima:", letalidadeMinima);
}

testar(texto);
