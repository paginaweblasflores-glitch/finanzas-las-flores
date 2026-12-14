/** Un libro de Excel con una hoja, sin librerías: el .xlsx es un zip con unos pocos XML. Solo en el navegador. */
export type CeldaExcel = string | number | { fecha: string } | { entero: number };
export interface ColumnaExcel {
  titulo: string;
  /** Ancho en caracteres. */
  ancho: number;
  /** Fondo del encabezado, en hexadecimal sin «#». */
  fondo: string;
  letraBlanca: boolean;
}
export interface LibroExcel {
  hoja: string;
  /** Primera fila, sobre los encabezados. */
  titulos: string[];
  columnas: ColumnaExcel[];
  filas: { celdas: CeldaExcel[]; negrita?: boolean }[];
  /** Columnas de la izquierda que quedan fijas al desplazarse. */
  fijas: number;
}

const limpio = (t: string) => t.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const columna = (i: number): string => (i >= 26 ? columna(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));

function crc32(b: Uint8Array): number {
  let c = ~0;
  for (const x of b) {
    c ^= x;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return ~c >>> 0;
}

/** Zip sin comprimir. */
function zip(archivos: [string, string][]): Blob {
  const txt = new TextEncoder();
  const partes: Uint8Array<ArrayBuffer>[] = [];
  const indice: Uint8Array<ArrayBuffer>[] = [];
  let pos = 0;
  for (const [nombre, contenido] of archivos) {
    const n = txt.encode(nombre);
    const d = txt.encode(contenido);
    const comun = new DataView(new ArrayBuffer(26));
    comun.setUint16(0, 20, true);
    comun.setUint16(8, 0x21, true); // 1/1/1980: la fecha no importa
    comun.setUint32(10, crc32(d), true);
    comun.setUint32(14, d.length, true);
    comun.setUint32(18, d.length, true);
    comun.setUint16(22, n.length, true);
    const c = new Uint8Array(comun.buffer);
    partes.push(new Uint8Array([0x50, 0x4b, 3, 4, ...c, ...n]), d);
    const fin = new DataView(new ArrayBuffer(14));
    fin.setUint32(10, pos, true);
    indice.push(new Uint8Array([0x50, 0x4b, 1, 2, 20, 0, ...c, ...new Uint8Array(fin.buffer).slice(0, 14), ...n]));
    pos += 30 + n.length + d.length;
  }
  const largo = indice.reduce((s, x) => s + x.length, 0);
  const cierre = new DataView(new ArrayBuffer(22));
  cierre.setUint32(0, 0x06054b50, true);
  cierre.setUint16(8, archivos.length, true);
  cierre.setUint16(10, archivos.length, true);
  cierre.setUint32(12, largo, true);
  cierre.setUint32(16, pos, true);
  return new Blob([...partes, ...indice, new Uint8Array(cierre.buffer)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

/** La última fila es el total: queda fuera del filtro. Encabezados con su color, montos y fechas de verdad (no texto), y los negativos en rojo. */
export function libroExcel({ hoja, titulos, columnas, filas, fijas }: LibroExcel): Blob {
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const M = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const P = "http://schemas.openxmlformats.org/package/2006";
  const T = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  // Estilos: texto, monto y fecha; +3 en negrita; desde el 6, un encabezado por color
  const colores = [...new Set(columnas.map((c) => `${c.fondo}|${c.letraBlanca ? 2 : 1}`))];
  const celda = (v: CeldaExcel, r: number, i: number, negrita = false) => {
    const ref = `r="${columna(i)}${r}"`;
    const extra = negrita ? 3 : 0;
    if (typeof v === "number") return `<c ${ref} s="${1 + extra}"><v>${Math.round(v * 100) / 100}</v></c>`;
    if (typeof v === "object" && "entero" in v) return `<c ${ref} s="${extra}"><v>${v.entero}</v></c>`;
    if (typeof v === "object") return `<c ${ref} s="${2 + extra}"><v>${Date.parse(`${v.fecha}T00:00:00Z`) / 86_400_000 + 25_569}</v></c>`;
    return v ? `<c ${ref} s="${extra}" t="inlineStr"><is><t>${limpio(v)}</t></is></c>` : "";
  };
  const cabecera = columnas.map((c, i) => `<c r="${columna(i)}2" s="${6 + colores.indexOf(`${c.fondo}|${c.letraBlanca ? 2 : 1}`)}" t="inlineStr"><is><t>${limpio(c.titulo)}</t></is></c>`).join("");
  const cuerpo = `<row r="1">${titulos.map((t, i) => celda(t, 1, i, true)).join("")}</row><row r="2">${cabecera}</row>`
    + filas.map((f, n) => `<row r="${n + 3}">${f.celdas.map((v, i) => celda(v, n + 3, i, f.negrita)).join("")}</row>`).join("");
  const base = (negrita: number) => [0, 164, 165].map((n) => `<xf numFmtId="${n}" fontId="${negrita}" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>`).join("");
  return zip([
    ["[Content_Types].xml", `${X}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${T}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}.styles+xml"/></Types>`],
    ["_rels/.rels", `${X}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${X}<workbook xmlns="${M}" xmlns:r="${R}"><sheets><sheet name="${limpio(hoja).slice(0, 31)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${X}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", `${X}<styleSheet xmlns="${M}"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00;[Red]-#,##0.00"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="${2 + colores.length}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${colores.map((c) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${c.split("|")[0].toUpperCase()}"/></patternFill></fill>`).join("")}</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${6 + colores.length}">${base(0)}${base(1)}${colores.map((c, i) => `<xf numFmtId="0" fontId="${c.split("|")[1]}" fillId="${2 + i}" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center"/></xf>`).join("")}</cellXfs></styleSheet>`],
    ["xl/worksheets/sheet1.xml", `${X}<worksheet xmlns="${M}"><sheetViews><sheetView workbookViewId="0"><pane ${fijas ? `xSplit="${fijas}" ` : ""}ySplit="2" topLeftCell="${columna(fijas)}3" activePane="${fijas ? "bottomRight" : "bottomLeft"}" state="frozen"/></sheetView></sheetViews><cols>${columnas.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.ancho}" customWidth="1"/>`).join("")}</cols><sheetData>${cuerpo}</sheetData><autoFilter ref="A2:${columna(columnas.length - 1)}${filas.length + 1}"/></worksheet>`],
  ]);
}

export function descargar(archivo: Blob, nombre: string) {
  const url = URL.createObjectURL(archivo);
  const a = Object.assign(document.createElement("a"), { href: url, download: nombre });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
