import type { CellValue, Workbook } from 'exceljs';

export type CeldaExcel = CellValue;

export interface HojaExcel {
  nombre: string;
  /** Objetos con las mismas claves: el orden de columnas es el de la primera aparición de cada clave. */
  objetos?: ReadonlyArray<Record<string, CeldaExcel>>;
  /** Primera fila = encabezados, el resto son datos. Conserva columnas aunque no haya datos. */
  aoa?: CeldaExcel[][];
  /** Ancho en caracteres, en el mismo orden que las columnas. */
  anchos?: number[];
  autofiltro?: boolean;
}

type ModuloExcel = typeof import('exceljs');

async function cargarExcelJS(): Promise<ModuloExcel> {
  // El entry de Node arrastra unzipper (lectura de zip). En el navegador basta el build que ya trae Workbook y writeBuffer.
  // @ts-expect-error el build minificado no publica declaraciones; el tipo se afirma en la línea siguiente.
  const cargado = await import('exceljs/dist/exceljs.min.js');
  const mod = cargado as ModuloExcel & { default?: ModuloExcel };
  if (typeof mod.Workbook === 'function') return mod;
  if (mod.default && typeof mod.default.Workbook === 'function') return mod.default;
  throw new Error('No se pudo cargar exceljs');
}

function columnasDeObjetos(filas: ReadonlyArray<Record<string, CeldaExcel>>): string[] {
  const vistas = new Set<string>();
  const columnas: string[] = [];
  for (const fila of filas) {
    for (const clave of Object.keys(fila)) {
      if (vistas.has(clave)) continue;
      vistas.add(clave);
      columnas.push(clave);
    }
  }
  return columnas;
}

function aoaDeHoja(hoja: HojaExcel): CeldaExcel[][] {
  if (hoja.aoa) return hoja.aoa;
  const objetos = hoja.objetos ?? [];
  const columnas = columnasDeObjetos(objetos);
  if (columnas.length === 0) return [];
  return [
    columnas,
    ...objetos.map((fila) => columnas.map((clave) => (clave in fila ? fila[clave] : null))),
  ];
}

export async function crearLibroExcel(hojas: HojaExcel[]): Promise<Workbook> {
  const ExcelJS = await cargarExcelJS();
  const libro = new ExcelJS.Workbook();
  for (const hoja of hojas) {
    const ws = libro.addWorksheet(hoja.nombre);
    const aoa = aoaDeHoja(hoja);
    for (const fila of aoa) ws.addRow(fila);
    hoja.anchos?.forEach((ancho, i) => {
      ws.getColumn(i + 1).width = ancho;
    });
    if (hoja.autofiltro && aoa.length > 1 && aoa[0].length > 0) {
      ws.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: aoa.length, column: aoa[0].length },
      };
    }
  }
  return libro;
}

export async function descargarExcel(nombreArchivo: string, hojas: HojaExcel[]): Promise<void> {
  const libro = await crearLibroExcel(hojas);
  const buffer = await libro.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombreArchivo;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  URL.revokeObjectURL(url);
}
