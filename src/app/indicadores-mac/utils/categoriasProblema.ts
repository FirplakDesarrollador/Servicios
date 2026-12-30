// En qué categoría cae cada problema: qué es realmente de calidad, de entregas o de pedidos.
//
// Cada tipo de problema va en una sola categoría, sin importar el responsable, igual que en el informe
// de quejas por categoría. Los tipos que ese informe no nombra siguen el origen con el que se han registrado en
// SAP y su definición en "Defectos SAP Explicados".
// Dos excepciones, en las que decide el responsable:
//  - Faltantes y piezas repetidas: si es calidad o producción, el error fue de fábrica y van a Calidad y producción.
//  - Falsa queja: el problema no es una falla nuestra y va aparte.
//
// Lo que no está en estas listas es una falla del producto: Calidad y producción. Si se crea en el catálogo un
// tipo nuevo de entrega, pedido o atención, hay que agregarlo aquí.
import { EN_BLANCO } from './filterEngine';

export type CategoriaId = 'calidad' | 'entregas' | 'pedidos' | 'atencion' | 'falsa' | 'sin';

export interface CategoriaProblema {
    id: CategoriaId;
    nombre: string;
    descripcion: string;
    color: string;
}

/** En orden de presentación. */
export const CATEGORIAS: CategoriaProblema[] = [
    { id: 'calidad', nombre: 'Calidad y producción', descripcion: 'Fallas del producto o de fábrica', color: 'var(--serie-navy)' },
    { id: 'entregas', nombre: 'Transporte y entregas', descripcion: 'Averías, faltantes y malos despachos', color: 'var(--serie-ambar)' },
    { id: 'pedidos', nombre: 'Pedidos', descripcion: 'Errores al tomar o digitar el pedido', color: 'var(--serie-oliva)' },
    { id: 'atencion', nombre: 'Atención y servicio', descripcion: 'Atención, instalación y servicio técnico', color: 'var(--serie-violeta)' },
    { id: 'falsa', nombre: 'Falsa queja', descripcion: 'No es una falla de FIRPLAK', color: 'var(--serie-arena)' },
    { id: 'sin', nombre: 'Sin clasificar', descripcion: 'El agente no ha puesto el tipo de problema', color: 'var(--serie-arena)' },
];

const normal = (s: string) => String(s || '').trim().toUpperCase().replace(/\s+/g, ' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const TIPOS = new Map<string, CategoriaId>();
const fijar = (id: CategoriaId, defectos: string[]) => defectos.forEach((d) => TIPOS.set(normal(d), id));

fijar('falsa', ['FALSA QUEJA', 'QUEJA DOBLE']);
fijar('entregas', [
    // Averías: daño físico por transporte o manipulación
    'QUEBRADO TRANSPORTE', 'QUEBRADO', 'RAYADO', 'TALLADO', 'PIEZA TALLADA', 'PIEZA PARTIDA', 'PIEZA PELADA', 'PIEZA MARCADA',
    'DESPICADO', 'HUNDIDO', 'MALA MANIPULACION', 'EMPAQUE DETERIORADO',
    // Llegó incompleto, repetido o equivocado
    'DESPACHO INCOMPLETO', 'DESPACHO INCOMP LOG', 'PEDIDO INCOMPLETO', 'FALTANTE', 'FALTANTE DE PIEZA', 'SOBRANTES', 'PIEZA REPETIDA',
    'MAL DESPACHO', 'MAL DESPACHO DOC', 'MAL ETIQUETAD', 'MERCANCIA TROCADA', 'MANIJA TROCADA', 'REFERENCIA INCORRECTA', 'RIEL INCORRECTO',
    // Demoras y entregas mal hechas
    'DEMORA EN LA ENTREGA', 'INCUMPLIMIENTO FECHA', 'FACTURADO SIN DESPAC', 'MALA ENTREGA', 'HURTO - EXTRAVIADA', 'INFO NO REPORTADA',
]);
fijar('pedidos', [
    'ERROR AL CREAR PEDID', 'CODIGO INCORRECTO', 'FORMATO COD INCORREC', 'MALA CODIFICACION', 'ERROR EN SAP', 'PEDIDO REPETIDO',
    'PEDIDO NO SOLICITADO',
]);
fijar('atencion', [
    'ATENCION', 'INCONFORMIDAD ATENCION', 'SUGERENCIA', 'PRECIO ELEVADO', 'TICKET MINIMO', 'INVENTARIO PROMOTOR', 'COMPORTAM INADECUADO',
    'DEV X FALTA DE SOLUC', 'SERVICIO MAL PRESTAD', 'MALA INSTALACION',
]);
fijar('sin', ['PDTE REPORTE TECNICO', EN_BLANCO]);

/** Van a calidad cuando el responsable es calidad o producción; si no, siguen en entregas. */
const SEGUN_RESPONSABLE = new Set(['FALTANTE', 'FALTANTE DE PIEZA', 'PIEZA REPETIDA']);
const DE_FABRICA = new Set(['CALIDAD', 'PRODUCCION']);

export function categoriaDeProblema({ defecto, responsable }: { defecto: string; responsable: string }): CategoriaId {
    const quien = normal(responsable);
    const tipo = normal(defecto) || normal(EN_BLANCO);
    if (quien === 'FALSA QUEJA') return 'falsa';
    if (SEGUN_RESPONSABLE.has(tipo) && DE_FABRICA.has(quien)) return 'calidad';
    return TIPOS.get(tipo) || 'calidad';
}
