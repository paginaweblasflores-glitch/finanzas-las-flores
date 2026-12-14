/** Un libro de Excel con una hoja, sin librerías: el .xlsx es un zip con unos pocos XML. Solo en el navegador. */
export interface FilaExcel {
  celdas: (string | number)[];
  negrita?: boolean;
  /** Sangría de la primera celda, para los niveles de la tabla dinámica. */
  nivel?: number;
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

export function libroExcel(hoja: string, filas: FilaExcel[]): Blob {
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const M = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const P = "http://schemas.openxmlformats.org/package/2006";
  const T = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const ancho = Math.max(1, ...filas.map((f) => f.celdas.length));
  const NIVELES = 4;
  // Estilos: 0-3 texto con sangría, 4-7 lo mismo en negrita, 8 número, 9 número en negrita
  const xf = (i: number, negrita: boolean) => `<xf numFmtId="0" fontId="${negrita ? 1 : 0}" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" indent="${i}"/></xf>`;
  const niveles = Array.from({ length: NIVELES }, (_, i) => i);
  const cuerpo = filas.map((f, r) => `<row r="${r + 1}">${f.celdas.map((v, i) => {
    const ref = `${columna(i)}${r + 1}`;
    if (typeof v === "number") return `<c r="${ref}" s="${f.negrita ? 9 : 8}"><v>${Math.round(v * 100) / 100}</v></c>`;
    return v ? `<c r="${ref}" s="${(i ? 0 : Math.min(f.nivel ?? 0, NIVELES - 1)) + (f.negrita ? NIVELES : 0)}" t="inlineStr"><is><t>${limpio(v)}</t></is></c>` : "";
  }).join("")}</row>`).join("");
  return zip([
    ["[Content_Types].xml", `${X}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${T}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}.styles+xml"/></Types>`],
    ["_rels/.rels", `${X}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${X}<workbook xmlns="${M}" xmlns:r="${R}"><sheets><sheet name="${limpio(hoja).slice(0, 31)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${X}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", `${X}<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="10">${niveles.map((i) => xf(i, false)).join("")}${niveles.map((i) => xf(i, true)).join("")}<xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/></cellXfs></styleSheet>`],
    ["xl/worksheets/sheet1.xml", `${X}<worksheet xmlns="${M}"><cols><col min="1" max="1" width="42" customWidth="1"/><col min="2" max="${ancho + 1}" width="16" customWidth="1"/></cols><sheetData>${cuerpo}</sheetData></worksheet>`],
  ]);
}

export function descargar(archivo: Blob, nombre: string) {
  const url = URL.createObjectURL(archivo);
  const a = Object.assign(document.createElement("a"), { href: url, download: nombre });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
