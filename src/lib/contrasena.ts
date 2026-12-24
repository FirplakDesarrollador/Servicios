// Sin letras ni números que se confundan al dictarla (0/O, 1/l/I)
const LETRAS = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
const NUMEROS = '23456789';

const alAzar = (de: string, cuantos: number) =>
    Array.from(crypto.getRandomValues(new Uint32Array(cuantos)), n => de[n % de.length]).join('');

/** Contraseña inicial fácil de dictar, ej. "jLmdnRku-5325". */
export const generarContrasena = () => `${alAzar(LETRAS, 8)}-${alAzar(NUMEROS, 4)}`;
