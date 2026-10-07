const texto = `
Advanced Statistics :
Temp: Min(min) - #109 : 86.77°C, Min. Average - #112 : 87,774°C, Max Single-Point Negative Deviation : -1.32°C,
 Max(max) - #104 : 89.03°C, Max. Average - #107 : 88,307°C, Max Single-Point Positive Deviation : +0.94°C,
 Delta = Max(max) - Min(min) : +2.260°C, Overall Mean : 88,091°C, Max Average Negative Deviation : -0.32°C,
 Max Average Positive Deviation : +0.22°C;
`;

function testar(bloco) {
    const result = { min: null, max: null, media: null };
    const mMin = bloco.match(/Min\(min\).*?:\s*(-?\d+(?:[.,]\d+)?)/i);
    const mMax = bloco.match(/Max\(max\).*?:\s*(-?\d+(?:[.,]\d+)?)/i);
    const mMedia = bloco.match(/Overall Mean\s*:\s*(-?\d+(?:[.,]\d+)?)/i);
    if(mMin) result.min = parseFloat(mMin[1].replace(',', '.'));
    if(mMax) result.max = parseFloat(mMax[1].replace(',', '.'));
    if(mMedia) result.media = parseFloat(mMedia[1].replace(',', '.'));
    console.log(result);
}
testar(texto);
