'use client';
import React, { useMemo, useState } from 'react';
import type { FilterState, RegistroMAC } from '../types';
import { CATEGORIAS, categoriaDeProblema, type CategoriaId } from '../utils/categoriasProblema';
import { resumirPor, type LineaProblema, type Resumen } from '../utils/conteoProblemas';
import { EN_BLANCO } from '../utils/filterEngine';
import { FlechaRama, RamasDefectos } from './ArbolProblemas';

type AlFiltrar = (key: keyof FilterState, value: string, e?: React.MouseEvent) => void;

const fmtN = (v: number) => Math.round(v).toLocaleString('es-CO');
const fmtPct = (v: number | null, decimales = 2) => (v === null ? '—' : `${v.toFixed(decimales)}%`);
/** Porcentaje sin decimales; lo que no llega al 1% no se muestra como 0% */
const parteCorta = (parte: number) => (parte > 0 && parte < 0.01 ? '<1%' : fmtPct(parte * 100, 0));
const plural = (n: number, uno: string, varios: string) => `${fmtN(n)} ${n === 1 ? uno : varios}`;

/** Grupos sin nombre propio al final; los demás, de mayor a menor. */
const ordenarFilas = (filas: Array<{ nombre: string; r: Resumen }>) =>
    filas.sort((a, b) => Number(a.nombre === EN_BLANCO) - Number(b.nombre === EN_BLANCO) || b.r.problemas - a.r.problemas || a.nombre.localeCompare(b.nombre));

const SEPARADOR = '\u0001';

/** Resumen por categoría y, dentro de cada una, por la clave pedida (grupo o defecto). */
function porCategoria(data: RegistroMAC[], claveDe: (l: LineaProblema) => string) {
    const salida = new Map<CategoriaId, Array<{ nombre: string; r: Resumen }>>();
    resumirPor(data, (l) => `${categoriaDeProblema(l)}${SEPARADOR}${claveDe(l)}`).forEach((r, clave) => {
        const [id, nombre] = clave.split(SEPARADOR) as [CategoriaId, string];
        const lista = salida.get(id);
        if (lista) lista.push({ nombre, r });
        else salida.set(id, [{ nombre, r }]);
    });
    salida.forEach(ordenarFilas);
    return salida;
}

/** Apaga lo que no está elegido cuando hay algo elegido. */
const apagado = (elegidos: string[], nombre: string) => elegidos.length > 0 && !elegidos.includes(nombre);

/**
 * Clic en un grupo o defecto de una categoría: filtra las dos cosas a la vez (Calidad y Baño), no el grupo en todas las
 * categorías. Otro clic quita las dos. Con Ctrl se suman o se quitan varios.
 */
function filtrarEnCategoria(filters: FilterState, onFilterToggle: AlFiltrar, categoria: CategoriaId, key: 'productos' | 'defectos', valor: string, e: React.MouseEvent) {
    const conCategoria = filters.categorias.includes(categoria);
    const conValor = filters[key].includes(valor);
    if (e.ctrlKey || e.metaKey) {
        if (!conCategoria) onFilterToggle('categorias', categoria, e);
        if (conCategoria || !conValor) onFilterToggle(key, valor, e);
        return;
    }
    const soloCategoria = conCategoria && filters.categorias.length === 1;
    const soloValor = conValor && filters[key].length === 1;
    const quitar = soloCategoria && soloValor;
    if (quitar || !soloCategoria) onFilterToggle('categorias', categoria);
    if (quitar || !soloValor) onFilterToggle(key, valor);
}

const VISTAS = [
    { id: 'grupo', nombre: 'Por grupo' },
    { id: 'defecto', nombre: 'Por defecto' },
] as const;

/**
 * Hoja General: qué es realmente de calidad, de entregas, de pedidos o de atención, y cómo está cada grupo de producto.
 * Todas las barras usan la misma escala, así que se pueden comparar entre categorías.
 * Cada categoría, grupo y defecto es un filtro cruzado de toda la página. Los registros llegan ya recortados (utils/recorte):
 * dentro de cada categoría solo sale lo que cumple los filtros. De las categorías no elegidas queda el total, para poder cambiar.
 */
export function CategoriasProblemaCard({ data, dataCategorias, filters, onFilterToggle }: {
    data: RegistroMAC[];
    /** Registros sin el filtro de categorías: solo para el total de cada una */
    dataCategorias: RegistroMAC[];
    filters: FilterState;
    onFilterToggle: AlFiltrar;
}) {
    const [vista, setVista] = useState<(typeof VISTAS)[number]['id']>('grupo');

    const totales = useMemo(() => resumirPor(dataCategorias, categoriaDeProblema), [dataCategorias]);
    const filas = useMemo(() => porCategoria(data, (l) => (vista === 'grupo' ? l.grupo : l.defecto)), [data, vista]);

    const total = [...totales.values()].reduce((a, r) => a + r.problemas, 0);
    const principales = CATEGORIAS.filter((c) => c.id !== 'falsa' && c.id !== 'sin');
    const aparte = CATEGORIAS.filter((c) => (c.id === 'falsa' || c.id === 'sin') && totales.get(c.id)?.problemas);
    const mayor = Math.max(1, ...principales.flatMap((c) => (filas.get(c.id) || []).map((f) => f.r.problemas)));

    const activos: string[] = vista === 'grupo' ? filters.productos.filter((p) => p.startsWith('GF:')).map((p) => p.slice(3)) : filters.defectos;
    const alternar = (c: CategoriaId, nombre: string, e: React.MouseEvent) => (vista === 'grupo'
        ? filtrarEnCategoria(filters, onFilterToggle, c, 'productos', `GF:${nombre}`, e)
        : filtrarEnCategoria(filters, onFilterToggle, c, 'defectos', nombre, e));

    return (
        <section className="mt-6 bg-white p-5 rounded-2xl shadow-sm border border-border">
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 mb-4">
                <div>
                    <h3 className="text-sm font-bold text-brand-dark uppercase tracking-wider">Calidad, entregas y pedidos</h3>
                    <p className="text-[11px] text-stone-500 mt-1">
                        De qué son realmente los {plural(total, 'problema', 'problemas')}, sin importar el nombre del defecto
                    </p>
                </div>
                <div className="flex p-0.5 rounded-lg bg-cream-light border border-border shrink-0" role="group" aria-label="Ver las categorías">
                    {VISTAS.map((v) => (
                        <button
                            key={v.id}
                            onClick={() => setVista(v.id)}
                            aria-pressed={vista === v.id}
                            className={`h-7 px-3 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${vista === v.id ? 'bg-white text-brand shadow-[0_1px_3px_rgba(37,65,83,0.15)]' : 'text-stone-500 hover:text-brand-dark'}`}
                        >
                            {v.nombre}
                        </button>
                    ))}
                </div>
            </div>

            <div className="@container">
                <div className="grid grid-cols-1 @xl:grid-cols-2 @4xl:grid-cols-4 gap-4">
                {principales.map((c) => {
                    const resumen = totales.get(c.id);
                    const problemas = resumen?.problemas || 0;
                    const lista = filas.get(c.id) || [];
                    const suma = lista.reduce((a, f) => a + f.r.problemas, 0) || 1;
                    return (
                        <div key={c.id} className={`min-w-0 flex flex-col rounded-xl border p-4 transition ${filters.categorias.includes(c.id) ? 'border-brand-light bg-sage-soft/60' : 'border-border bg-cream-light/50'} ${apagado(filters.categorias, c.id) ? 'opacity-45 hover:opacity-100' : ''}`}>
                            <button
                                onClick={(e) => onFilterToggle('categorias', c.id, e)}
                                aria-pressed={filters.categorias.includes(c.id)}
                                title={filters.categorias.includes(c.id) ? 'Quitar el filtro' : `Filtrar toda la página por ${c.nombre}`}
                                className="block w-[calc(100%+1rem)] text-left -mx-2 -mt-2 mb-1 px-2 pt-2 pb-2 rounded-lg hover:bg-white transition cursor-pointer"
                            >
                                <span className="flex items-center gap-2">
                                    <span aria-hidden className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                                    <span className="text-[13px] font-bold text-brand-dark">{c.nombre}</span>
                                </span>
                                <span className="block text-[11px] text-stone-500 mt-0.5">{c.descripcion}</span>
                                <span className="flex items-baseline gap-2 mt-2">
                                    <span className="text-2xl font-bold text-brand-dark tabular-nums leading-none">{fmtN(problemas)}</span>
                                    <span className="text-[11px] font-medium text-stone-500">{fmtPct(total > 0 ? (problemas / total) * 100 : null, 1)} de los problemas</span>
                                </span>
                            </button>
                            {lista.length === 0 ? (
                                <p className="text-[11px] text-stone-500 py-1">{problemas > 0 ? 'Haz clic en el título para ver esta categoría.' : 'Sin problemas para los filtros actuales.'}</p>
                            ) : (
                                <ul className="-mx-2 max-h-[264px] overflow-y-auto custom-scrollbar">
                                    {lista.map((f) => (
                                        <li key={f.nombre}>
                                            <button
                                                onClick={(e) => alternar(c.id, f.nombre, e)}
                                                aria-pressed={filters.categorias.includes(c.id) && activos.includes(f.nombre)}
                                                title={`${c.nombre} · ${f.nombre}: ${plural(f.r.problemas, 'problema', 'problemas')}, ${plural(f.r.unidades, 'unidad', 'unidades')} en ${plural(f.r.radicados.size, 'radicado', 'radicados')}`}
                                                className={`w-full text-left px-2 py-1.5 rounded-lg transition cursor-pointer ${activos.includes(f.nombre) ? 'bg-sage-soft' : 'hover:bg-white'}`}
                                            >
                                                <span className="flex items-baseline justify-between gap-2">
                                                    <span className="text-[11px] font-medium text-stone-700 truncate">{f.nombre}</span>
                                                    <span className="text-[11px] tabular-nums shrink-0 text-stone-500">
                                                        <strong className="font-bold text-brand-dark">{fmtN(f.r.problemas)}</strong>
                                                        <span className="inline-block w-11 text-right">{parteCorta(f.r.problemas / suma)}</span>
                                                    </span>
                                                </span>
                                                <span className="block h-1.5 mt-1 rounded-full bg-stone-200/70 overflow-hidden">
                                                    <span className="block h-full rounded-full" style={{ width: `${Math.max(1.5, (f.r.problemas / mayor) * 100)}%`, backgroundColor: c.color }} />
                                                </span>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    );
                })}
                </div>
            </div>

            {aparte.length > 0 && (
                <p className="text-[11px] text-stone-500 mt-3">
                    Aparte:{' '}
                    {aparte.map((c, i) => (
                        <React.Fragment key={c.id}>
                            {i > 0 && ' · '}
                            <button
                                onClick={(e) => onFilterToggle('categorias', c.id, e)}
                                aria-pressed={filters.categorias.includes(c.id)}
                                className={`px-1 -mx-1 rounded text-left transition cursor-pointer ${filters.categorias.includes(c.id) ? 'bg-sage-soft' : apagado(filters.categorias, c.id) ? 'opacity-45 hover:opacity-100' : 'hover:bg-cream-light'}`}
                            >
                                <strong className="font-bold text-stone-700">{fmtN(totales.get(c.id)!.problemas)}</strong> {c.nombre.toLowerCase()} ({c.descripcion.charAt(0).toLowerCase() + c.descripcion.slice(1)})
                            </button>
                        </React.Fragment>
                    ))}
                </p>
            )}
        </section>
    );
}

export interface VentasDeGrupo {
    unidadesVendidas: number;
    ventasTotales: number;
}

/** Hoja Informe: cada categoría abierta por grupo de producto y cruzada con lo vendido. */
export function CategoriasPorGrupo({ data, dataCategorias, gruposDelFiltro, ventas, variacion, periodoAnterior, filters, onFilterToggle, fmtVar }: {
    data: RegistroMAC[];
    /** Registros sin el filtro de categorías: solo para el total de cada una */
    dataCategorias: RegistroMAC[];
    /** Grupos filtrados, en mayúsculas; vacío = todos */
    gruposDelFiltro: string[];
    ventas: Map<string, VentasDeGrupo>;
    /** Variación contra el periodo anterior; sin grupo es la de toda la categoría */
    variacion: (categoria: CategoriaId, grupo?: string) => number | null;
    periodoAnterior: string;
    filters: FilterState;
    onFilterToggle: AlFiltrar;
    fmtVar: (v: number | null) => React.ReactNode;
}) {
    const [cerradas, setCerradas] = useState<Set<string>>(new Set(['falsa', 'sin']));
    const [abiertos, setAbiertos] = useState<Set<string>>(new Set());
    const alternarEn = (set: React.Dispatch<React.SetStateAction<Set<string>>>, id: string) => set((actual) => {
        const siguiente = new Set(actual);
        if (!siguiente.delete(id)) siguiente.add(id);
        return siguiente;
    });

    const clavesGrupos = gruposDelFiltro.join(SEPARADOR);
    const { totales, filas, vendido, total } = useMemo(() => {
        const elegidos = clavesGrupos ? clavesGrupos.split(SEPARADOR) : [];
        const enGrupo = (grupo: string) => elegidos.length === 0 || elegidos.includes(grupo.toUpperCase());
        const totales = resumirPor(dataCategorias, categoriaDeProblema);
        const vendido = { unidadesVendidas: 0, ventasTotales: 0 };
        ventas.forEach((v, grupo) => {
            if (!enGrupo(grupo)) return;
            vendido.unidadesVendidas += v.unidadesVendidas;
            vendido.ventasTotales += v.ventasTotales;
        });
        return {
            totales,
            vendido,
            filas: porCategoria(data, (l) => l.grupo),
            total: [...totales.values()].reduce((a, r) => a + r.problemas, 0),
        };
    }, [data, dataCategorias, ventas, clavesGrupos]);

    const celdas = (r: Resumen, v: VentasDeGrupo | undefined, cambio: number | null, parte: number) => (
        <>
            <td className="p-3 text-right tabular-nums">{fmtN(r.problemas)}</td>
            <td className="p-3 text-right tabular-nums font-medium text-stone-500">{fmtPct(parte, 1)}</td>
            <td className="p-3 text-right tabular-nums">{fmtN(v?.unidadesVendidas || 0)}</td>
            <td className="p-3 text-right tabular-nums font-medium text-[var(--c-alerta)]">{fmtN(r.unidades)}</td>
            <td className="p-3 text-right tabular-nums font-bold">{fmtPct(v?.unidadesVendidas ? (r.unidades / v.unidadesVendidas) * 100 : null)}</td>
            <td className="p-3 text-right tabular-nums font-bold">{fmtPct(v?.ventasTotales ? (r.inversion / v.ventasTotales) * 100 : null)}</td>
            <td className="p-3 text-right">{fmtVar(cambio)}</td>
        </>
    );

    return (
        <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden flex flex-col">
            <div className="p-4 border-b border-border bg-cream-light">
                <h3 className="text-sm font-bold text-[var(--c-navy-texto)] uppercase">Calidad, entregas y pedidos por grupo de producto</h3>
                <p className="text-[11px] text-stone-500 mt-1">De qué es realmente cada problema, sin importar el nombre del defecto. Abre un grupo para ver sus defectos.</p>
            </div>
            <div className="overflow-auto">
                <table className="w-full text-left text-xs whitespace-nowrap">
                    <thead className="bg-white shadow-sm">
                        <tr>
                            <th className="p-3 font-bold text-[var(--c-oliva-texto)]">Categoría y grupo</th>
                            <th className="p-3 font-bold text-[var(--c-oliva-texto)] text-right" title="Un mismo defecto cuenta una vez por producto comprado">Problemas</th>
                            <th className="p-3 font-bold text-[var(--c-oliva-texto)] text-right" title="En la categoría: parte del total de problemas. En el grupo: parte de su categoría">% Part.</th>
                            <th className="p-3 font-bold text-[var(--c-oliva-texto)] text-right">Unds Vend.</th>
                            <th className="p-3 font-bold text-[var(--c-oliva-texto)] text-right">Unds Nov.</th>
                            <th className="p-3 font-bold text-[var(--c-oliva-texto)] text-right" title="Unidades con novedad sobre lo vendido">% Nov.</th>
                            <th className="p-3 font-bold text-[var(--c-oliva-texto)] text-right" title="Inversión sobre lo vendido">% Inv.</th>
                            <th className="p-3 font-bold text-[var(--c-oliva-texto)] text-right" title={`Problemas vs ${periodoAnterior}`}>Var. reg.</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                        {total === 0 && (
                            <tr><td colSpan={8} className="p-6 text-center text-stone-400">Sin problemas para los filtros actuales.</td></tr>
                        )}
                        {CATEGORIAS.map((c) => {
                            const lista = filas.get(c.id) || [];
                            const resumen = totales.get(c.id);
                            if (!resumen) return null;
                            const suma = lista.reduce((a, f) => a + f.r.problemas, 0) || 1;
                            const abierta = !cerradas.has(c.id);
                            const elegida = filters.categorias.includes(c.id);
                            const apagada = apagado(filters.categorias, c.id);
                            return (
                                <React.Fragment key={c.id}>
                                    <tr
                                        onClick={(e) => onFilterToggle('categorias', c.id, e)}
                                        title={elegida ? 'Quitar el filtro' : `Filtrar todo el informe por ${c.nombre}`}
                                        className={`cursor-pointer transition font-semibold ${elegida ? 'bg-brand-soft/70' : 'bg-cream-light hover:bg-stone-100'} ${apagada ? 'opacity-50 hover:opacity-100' : ''}`}
                                    >
                                        <td className="p-3 text-[var(--c-tinta)]">
                                            {lista.length > 0
                                                ? <FlechaRama abierto={abierta} onClick={() => alternarEn(setCerradas, c.id)} nombre={c.nombre} />
                                                : <span aria-hidden className="inline-block w-6 mr-1" />}
                                            <span aria-hidden className="inline-block w-2.5 h-2.5 rounded-full mr-2 align-middle" style={{ backgroundColor: c.color }} />
                                            <span className="font-bold align-middle" title={c.descripcion}>{c.nombre}</span>
                                        </td>
                                        {celdas(resumen, vendido, variacion(c.id), total > 0 ? (resumen.problemas / total) * 100 : 0)}
                                    </tr>
                                    {abierta && lista.map((f) => {
                                        const id = `${c.id}${SEPARADOR}${f.nombre}`;
                                        const elegido = elegida && filters.productos.includes(`GF:${f.nombre}`);
                                        const v = ventas.get(f.nombre);
                                        return (
                                            <React.Fragment key={id}>
                                                <tr
                                                    onClick={(e) => filtrarEnCategoria(filters, onFilterToggle, c.id, 'productos', `GF:${f.nombre}`, e)}
                                                    title={`${c.nombre} · ${f.nombre}`}
                                                    className={`transition cursor-pointer ${elegido ? 'bg-brand-soft/70' : 'hover:bg-cream-light'}`}
                                                >
                                                    <td className="p-3 pl-9 font-medium text-[var(--c-tinta)]">
                                                        <FlechaRama abierto={abiertos.has(id)} onClick={() => alternarEn(setAbiertos, id)} nombre={`${c.nombre}, ${f.nombre}`} />
                                                        {f.nombre}
                                                    </td>
                                                    {celdas(f.r, v, variacion(c.id, f.nombre), (f.r.problemas / suma) * 100)}
                                                </tr>
                                                {abiertos.has(id) && (
                                                    <RamasDefectos
                                                        data={data}
                                                        filtro={(l) => l.grupo === f.nombre && categoriaDeProblema(l) === c.id}
                                                        vendidas={v?.unidadesVendidas || 0}
                                                        ventasTotales={v?.ventasTotales || 0}
                                                        parteDe={f.r.problemas}
                                                    />
                                                )}
                                            </React.Fragment>
                                        );
                                    })}
                                </React.Fragment>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
