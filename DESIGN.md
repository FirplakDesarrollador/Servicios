# Diseño: vidrio líquido

Superficies de vidrio sobre un fondo de formas líquidas que cambian lentamente. Es una herramienta de trabajo: el efecto vive en el fondo y en los bordes; las tablas y los números siempre se leen primero.

## Color
Paleta institucional: azul `#254153`, verde grisáceo `#749094`, negro `#1D1D1B`, beige `#F5F1EA` y blanco. Los tokens viven en `src/app/globals.css` y cambian por tema. Los que se llaman `oliva` conservan el nombre de la paleta anterior: hoy son el verde grisáceo.

| Papel | Claro | Oscuro |
|---|---|---|
| Lienzo | `#ffffff` | `#0c1119` |
| Azul (rellenos) | `#254153` | `#2e5066` |
| Verde grisáceo (acento) | `#749094` | `#5d7a7e` |
| Texto | `#1d1d1b` | `#f4efe2` |
| Alerta | `#a4622a` | `#dd9a5d` |

- No escribir colores a mano: usar `--c-*` y `--serie-*`, o las clases de Tailwind.
- `slate`, `stone` y `gray` son los neutros de la paleta; `indigo`, `blue` y `sky` son navy; `emerald`, `green` y `teal` son verde grisáceo.
- `#749094` no alcanza el contraste mínimo como texto sobre blanco: para leer se usa `--c-oliva-texto` y para rellenos con texto blanco, `--o-600`.
- `red` y `amber` quedan para estados de error y advertencia.

## Vidrio
- Tarjetas: toda `.bg-white` redondeada recibe el vidrio desde `globals.css`. No hay que añadir clases.
- Las tarjetas no usan `backdrop-filter`: confina modales y menús internos y pesa con muchas tarjetas. El fondo ya está desenfocado.
- `backdrop-filter` real solo en lo que flota sobre contenido: encabezados fijos y modales.
- Menús, modales, encabezados de tabla pegajosos y campos van casi opacos para que se lean.

## Celular y tableta
La capa móvil está al final de `globals.css`. El escritorio (desde 1024 px) no la usa.

- **Navegación:** `NavMovil.tsx` muestra un menú inferior fijo en menos de 1024 px. Lee los módulos de `src/lib/modulos.ts` y solo enseña los que el usuario ya tiene en `acceso_a_modulos`. Lo que flote abajo debe respetar `--alto-nav`.
- **Regresar:** toda pantalla lleva la flecha de volver en un encabezado que queda fijo arriba.
- **Tablas:** `TablasMovil.tsx` convierte cada fila en tarjeta en menos de 768 px. Para dejar una tabla como está: `data-tabla="fija"`.
- **Filtros:** `PanelFiltros.tsx` los pliega en un botón que dice cuántos hay activos. La búsqueda queda siempre a la vista.
- **Tamaños:** botones de solo icono de 44 px, de texto de 40 px, letra mínima de 11 px y campos de 16 px (con menos, el iPhone amplía la pantalla).
- **Formularios:** `useBorrador` guarda lo escrito mientras la pestaña siga abierta y `AvisoBorrador` avisa cuando se recupera; se borra al guardar y al cerrar sesión. Los archivos adjuntos no se guardan.
- **Fotos:** `BotonCamara` abre la cámara en pantallas táctiles y `optimizarImagen` reduce las fotos antes de subirlas.
- **Conexión:** `EstadoConexion.tsx` avisa cuando se cae y cuando vuelve.

## Logo de fondo
La casita de FIRPLAK (`public/logo-firplak-casita.svg`) va grande y centrada, fija detrás de todo, entre las formas líquidas y las tarjetas. Su color se ajusta con `--logo-fondo` en cada tema. Exportes en 4K: `logo-firplak-casita-4k.png` (transparente) y `logo-firplak-casita-4k-fondo-oscuro.png`.

## Liquid Morph
- Fondo: cuatro formas con `border-radius` y `transform` animados, entre 29 y 47 segundos.
- Tarjetas: cambian de forma despacio al pasar el cursor.
- Se detiene con `prefers-reduced-motion`. Sin movimiento dentro de los datos.

## Menú principal
Sin tarjetas: cada módulo es una gota azul con su icono en crema y su nombre debajo. Las gotas cambian de forma despacio y sin parar, cada una a su ritmo. Al pasar el cursor o con el foco del teclado, la gota pasa a verde grisáceo, crece y se agita. Con movimiento reducido solo cambia el color.

## Apariencia
`src/components/Apariencia.tsx`: tema Claro, Oscuro o Sistema y transparencia de 5 a 70 %, guardados por usuario en su navegador. Disponible en el botón flotante y en Configuración. El tema se aplica antes de pintar con `SCRIPT_APARIENCIA`.

## Tipografía
Outfit en toda la interfaz; números tabulares en datos.
