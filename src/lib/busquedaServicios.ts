// Búsqueda por texto sobre filas de query_servicios ya cargadas en pantalla.

const sinTildes = (v: unknown): string =>
    String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const soloDigitos = (v: unknown): string => String(v ?? '').replace(/\D/g, '');

const CAMPOS_TEXTO = [
    'consecutivo', 'consecutivo_sap', 'numero_de_pedido', 'tipo_de_servicio',
    'consumidor_contacto', 'consumidor_cedula', 'consumidor_telefono', 'consumidor_ciudad', // cliente final
    'cliente_nombre', // distribuidor
    'ubicacion_nombre', 'ubicacion_contacto', 'ubicacion_nit', 'ubicacion_telefono', 'ubicacion_ciudad', // sala u obra
    'asesor_nombre', 'tecnico_nombre', 'asesor_mac_nombre', 'coordinador_nombre',
];

const CAMPOS_NUMERICOS = ['consumidor_cedula', 'consumidor_telefono', 'ubicacion_nit', 'ubicacion_telefono'];

/**
 * Devuelve la función que dice si un servicio coincide con lo escrito. Todas las palabras deben
 * aparecer, en cualquier orden y sin importar tildes ("belen gonzalez" encuentra "MARÍA DE BELÉN
 * GONZÁLEZ"). Cédulas, NIT y celulares coinciden con o sin puntos, espacios o +57.
 */
export function crearFiltroServicios(termino: string): (servicio: Record<string, unknown>) => boolean {
    const palabras = sinTildes(termino).split(/\s+/).filter(Boolean);
    if (palabras.length === 0) return () => true;

    let numero = /^[\d\s.,()+-]+$/.test(termino) ? soloDigitos(termino) : '';
    if (numero.length === 12 && numero.startsWith('573')) numero = numero.slice(2);

    return (servicio) => {
        const texto = CAMPOS_TEXTO.map(c => sinTildes(servicio[c])).join('\n');
        if (palabras.every(p => texto.includes(p))) return true;
        return numero !== '' && CAMPOS_NUMERICOS.some(c => soloDigitos(servicio[c]).includes(numero));
    };
}
