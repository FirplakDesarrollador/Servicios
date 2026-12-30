// Filtros cruzados exactos dentro de cada radicado.
//
// Un radicado puede traer varios productos y problemas: un baño con una falla de fábrica y, además, una cocina que
// se quebró en el transporte. Al filtrar por Baño o por Calidad, el motor de filtros deja pasar el radicado
// completo. Aquí se recorta a lo que sí cumple todos los filtros, para que unidades, inversión, defectos,
// responsables, plantas y grupos sumen solo eso. Los radicados que cumplen completos no se tocan.
//
// Las hojas General e Informe reciben los registros ya recortados: solo suman, no vuelven a filtrar.
// Detalle y "Ver registros" también los reciben recortados: si se filtra Calidad, no aparece el problema de transporte
// del mismo radicado. Agentes y QRR reciben el radicado completo.
import type { FilterState, RegistroMAC } from '../types';
import { categoriaDeProblema } from './categoriasProblema';
import { filtroDeLineas, guardarLineas, lineasDeProblema, type LineaProblema, type ProblemaProducto } from './conteoProblemas';
import { CROSS_KEYS, EN_BLANCO, type CrossKey, type FilterViews } from './filterEngine';

/** Filtros que miran los productos y problemas del radicado; los demás (ciudad, mes, agente...) miran el radicado. */
const DE_PROBLEMA: CrossKey[] = ['defectos', 'responsables', 'productos', 'plantas', 'categorias', 'textoProducto'];
const VALORES = ['valor_servicio', 'valor_flete', 'valor_producto', 'valor_total', '_valorInvertido'];
const FECHAS = ['fecha_compra', 'fecha_fabricacion'];

/** Descripciones y códigos de un producto, como los guarda _productosNombres. */
const nombresDeProducto = (p: Record<string, unknown>): string[] =>
    [p.descripcion || p.nombre || p.sku || p.referencia || 'Desconocido', p.codigo || p.referencia || p.sku || p.codigo_producto || p.cod_producto || p.cod]
        .map((v) => String(v || '').trim()).filter(Boolean);

const nombres = (lineas: LineaProblema[], de: (l: LineaProblema) => string) => [...new Set(lineas.map(de))];
const sinBlanco = (valor: string) => (valor === EN_BLANCO ? undefined : valor);

/** El radicado con solo los problemas que cumplen; el mismo objeto si cumplen todos, o null si no cumple ninguno. */
function recortarRegistro(r: RegistroMAC, cumple: (l: LineaProblema) => boolean): RegistroMAC | null {
    const lineas = lineasDeProblema(r);
    const quedan = lineas.filter(cumple);
    if (quedan.length === lineas.length) return r;
    if (quedan.length === 0) return null;

    const novedad = r.productos_novedad || [];
    const compra = r.productos_compra || [];
    const productos: typeof novedad = [];
    const nuevas: LineaProblema[] = [];
    const copia: RegistroMAC = { ...r, productos_novedad: productos };
    const campos = copia as unknown as Record<string, unknown>;
    let parte = 0;

    novedad.forEach((p, i) => {
        const suyas = lineas.filter((l) => l.indiceProducto === i);
        const cumplen = suyas.filter(cumple);
        if (cumplen.length === 0) return;
        parte += cumplen.length / suyas.length / novedad.length;
        cumplen.forEach((l, k) => nuevas.push({ ...l, r: copia, indiceProducto: productos.length, primera: k === 0 }));
        if (cumplen.length === suyas.length) {
            productos.push(p);
            return;
        }
        const queda = (_: unknown, k: number) => cumple(suyas[k]);
        const problemas = p.problemas.filter(queda);
        const pares: ProblemaProducto[] = p._problemas.filter(queda);
        productos.push({
            ...p, problemas, _problemas: pares,
            tipo_problema_id: problemas[0].tipo_problema_id, responsable_problema_id: problemas[0].responsable_problema_id,
            defecto: sinBlanco(pares[0].defecto), responsable: sinBlanco(pares[0].responsable),
        });
    });

    VALORES.forEach((campo) => { if (campos[campo]) campos[campo] = Number(campos[campo]) * parte; });
    // La fecha es la del radicado completo: sin esto cambiaría al quitar el producto que la trae
    FECHAS.forEach((campo) => { campos[campo] = campos[campo] || [...compra, ...novedad].find((p) => p?.[campo])?.[campo]; });
    copia._defectosNombres = nombres(nuevas, (l) => l.defecto).filter((n) => n !== EN_BLANCO);
    copia._responsablesNombres = nombres(nuevas, (l) => l.responsable).filter((n) => n !== EN_BLANCO);
    copia._plantasNombres = nombres(nuevas, (l) => l.planta.toUpperCase());
    copia._gruposNombres = nombres(nuevas, (l) => l.grupo.toUpperCase());
    const propios = new Set([...compra, ...productos].flatMap(nombresDeProducto));
    copia._productosNombres = (r._productosNombres || []).filter((n) => propios.has(n.trim()));
    copia._categorias = nombres(nuevas, categoriaDeProblema);
    guardarLineas(copia, nuevas);
    return copia;
}

/** Recorta listas de registros con los mismos filtros; cada radicado se recorta una sola vez. */
function crearRecorte(filters: FilterState) {
    if (!DE_PROBLEMA.some((k) => filters[k]?.length)) return (datos: RegistroMAC[]) => datos;
    const cumple = filtroDeLineas(filters);
    const hechos = new Map<RegistroMAC, RegistroMAC | null>();
    return (datos: RegistroMAC[]) => {
        const salida: RegistroMAC[] = [];
        for (const r of datos) {
            let recortado = hechos.get(r);
            if (recortado === undefined) {
                recortado = recortarRegistro(r, cumple);
                hechos.set(r, recortado);
            }
            if (recortado) salida.push(recortado);
        }
        return salida;
    };
}

/** Las mismas vistas del motor de filtros, con cada radicado recortado a lo que cumple. */
export function recortarVistas(vistas: FilterViews, filters: FilterState): FilterViews {
    const conTodos = crearRecorte(filters);
    const except = {} as Record<CrossKey, RegistroMAC[]>;
    for (const k of CROSS_KEYS) {
        const recorte = DE_PROBLEMA.includes(k) ? crearRecorte({ ...filters, [k]: [] }) : conTodos;
        except[k] = recorte(vistas.except[k]);
    }
    return { all: conTodos(vistas.all), except };
}

/** Los radicados completos que quedaron en el recorte, para lo que cuenta radicados y no sus problemas. */
export function completosDe(completos: RegistroMAC[], recortados: RegistroMAC[]): RegistroMAC[] {
    if (completos.length === recortados.length) return completos;
    const ids = new Set(recortados.map((r) => r.id));
    return completos.filter((r) => ids.has(r.id));
}
