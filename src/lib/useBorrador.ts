'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

const PREFIJO = 'borrador:';

/** Al cerrar sesión no debe quedar información de clientes en el equipo. */
export function borrarBorradores(): void {
    try {
        Object.keys(sessionStorage).filter(k => k.startsWith(PREFIJO)).forEach(k => sessionStorage.removeItem(k));
    } catch { /* sin almacenamiento no hay nada que borrar */ }
}

const vacio = (v: unknown): boolean =>
    v === null || v === undefined || v === '' || v === false || (Array.isArray(v) && v.length === 0);

/**
 * Guarda lo que se va escribiendo en un formulario y lo devuelve si la página se recarga o el
 * usuario sale y vuelve. Vive en sessionStorage: solo en esa pestaña y hasta cerrarla.
 * Los archivos adjuntos no se pueden guardar así; hay que volver a elegirlos.
 *
 * @param valores   Lo que se guarda. Los valores iniciales no cuentan como avance.
 * @param restaurar Recibe lo guardado y lo pone en el formulario.
 * @param activo    Solo guarda y restaura cuando el formulario ya cargó.
 */
export function useBorrador<T extends Record<string, unknown>>(clave: string, valores: T, restaurar: (v: T) => void, activo = true) {
    const [recuperado, setRecuperado] = useState(false);
    const listo = useRef(false);
    const inicial = useRef<string | null>(null);
    const [version, setVersion] = useState(0);
    const versionVista = useRef(0);
    const llave = PREFIJO + clave;
    const texto = JSON.stringify(valores);

    useEffect(() => {
        if (!activo) return;
        if (!listo.current) {
            listo.current = true;
            inicial.current = texto;
            try {
                const guardado = JSON.parse(sessionStorage.getItem(llave) || 'null') as T | null;
                if (guardado && Object.values(guardado).some(v => !vacio(v))) {
                    restaurar(guardado);
                    setRecuperado(true);
                }
            } catch { /* borrador dañado o sin almacenamiento: se empieza en blanco */ }
            return;
        }
        if (versionVista.current !== version) {
            versionVista.current = version;
            inicial.current = texto;
            return;
        }
        const espera = setTimeout(() => {
            try {
                if (texto === inicial.current) sessionStorage.removeItem(llave);
                else sessionStorage.setItem(llave, texto);
            } catch { /* sin espacio: el formulario sigue funcionando sin borrador */ }
        }, 400);
        return () => clearTimeout(espera);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- restaurar solo se usa al montar
    }, [texto, activo, llave, version]);

    /** Se llama cuando el formulario se envió bien o el usuario lo limpia. */
    const olvidar = useCallback(() => {
        try { sessionStorage.removeItem(llave); } catch { /* nada guardado */ }
        setRecuperado(false);
        setVersion(v => v + 1);
    }, [llave]);

    return { recuperado, olvidar, ocultarAviso: () => setRecuperado(false) };
}
