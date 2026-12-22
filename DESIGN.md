# Diseño: casita holograma

La casita de FIRPLAK en 3D es la protagonista y todo lo que se puede tocar responde con luz. De noche es un holograma sobre azul casi negro; de día, azul FIRPLAK sobre blanco. Es una herramienta de trabajo: las tablas y los números siempre se leen primero.

## Color
Paleta institucional: azul `#254153`, verde grisáceo `#749094`, negro `#1D1D1B` y blanco. **Sin beige, crema ni arena**: donde iban, va blanco (los tokens `crema` y `arena` conservan el nombre, no el color). Los tokens viven en `src/app/globals.css` y cambian por tema. Los que se llaman `oliva` conservan el nombre de la paleta anterior: hoy son el verde grisáceo.

Los valores de cada tema están al inicio de `globals.css`. Los papeles principales:

| Papel | Token |
|---|---|
| Fondo de la página | `--lienzo` |
| Azul de botones y activos | `--c-navy` |
| Luz del cursor, bordes activos y foco | `--luz`, `--luz-viva` |
| Texto / texto secundario | `--c-tinta`, `--c-apagado` |
| Texto de estado | `--t-bien`, `--t-info`, `--t-aviso`, `--t-alerta`, `--t-peligro` |
| Estado de un servicio | `--e-agendado`, `--e-sin`, `--e-terminado`… |
| Series de gráficas | `--serie-*` (validadas para daltonismo en ambos temas) |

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

## Casita
`src/components/casita/`: `motor.ts` la dibuja en 3D a partir del contorno oficial y `Casita.tsx` la entrega en varios tamaños.

- `CasitaGrande`: menú, inicio de sesión, estados vacíos y portada de Indicadores. En Indicadores va **pequeña** (8 rem de alto), al lado del % de SLA; pasa a naranja si está bajo la meta.
- `CasitaMini`: encabezado de cada pantalla. `CargaCasita` y `CargaEnLinea`: esperas.
- `chispas(elemento)`: al finalizar un servicio, la ficha se deshace en luz hacia la casita. No toca los datos.
- Con `prefers-reduced-motion` queda quieta.

## Luz en los botones
`LuzCursor.tsx` sigue el cursor y enciende el botón o la ficha bajo él. Clases: `.boton` (principal), `.boton-2` (secundario), `.boton-icono`, `.pestana` y `.vista` (selector de opciones). Viven en `@layer components`, así que las utilidades de Tailwind pueden ajustarlas.

## Encabezado
`Encabezado.tsx` reúne la flecha de volver, la casita, el título y las acciones. Toda pantalla nueva lo usa.

## Apariencia
`src/components/Apariencia.tsx`: tema Claro, Oscuro o Sistema y transparencia de 5 a 70 %, guardados por usuario en su navegador. Disponible en el botón flotante y en Configuración. El tema se aplica antes de pintar con `SCRIPT_APARIENCIA`.

## Tipografía
Outfit en toda la interfaz; números tabulares en datos.
