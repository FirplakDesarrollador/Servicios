# Reglas Globales del Módulo de Indicadores MAC

## Regla de Cierre de Radicados
- **Fecha real de cierre:** La fecha oficial de cierre de un radicado es **únicamente** el campo `Fecha de Verificación`.
- **Casos abiertos:** Si `Fecha de Verificación` está vacío (NULL), el radicado es ABIERTO.
- **Casos cerrados:** Si `Fecha de Verificación` tiene una fecha válida, el radicado es CERRADO.
- **Jerarquía de Fechas:** 
  1. `Fecha de Creación`: Para iniciar conteo y asignar presupuesto.
  2. `Fecha Objetivo de Cierre`: Para mes presupuestado.
  3. `Fecha de Verificación`: Única fecha válida para cierres y SLA.

## Fecha de Cierre (`fecha_cierre`) = el día del agente
- `fecha_verificacion` es la fecha **real** en que se le dio solución al cliente (ej.: el día que le llegó la reposición del lavamanos). Define estado, SLA, tiempos de solución y experiencia del cliente.
- `fecha_cierre` es el día en que el **agente registró** el cierre del consecutivo (puede ser días después de la solución real). Se usa **solo** para medir la productividad del agente: cuántos casos cerró en su día, metas diarias, tendencia diaria del agente.
- Por eso `DetalleMac` cuenta "cerrados hoy" por agente con `d.fecha_cierre || d.fecha_verificacion`: es correcto y no se debe cambiar.
- Nunca usar `fecha_cierre` para estado, SLA ni tiempos de solución.

## Cumplimiento de SLA (definición única)
- **% de cumplimiento oficial** = casos cerrados y abiertos que no han superado 15 días hábiles / total de casos. Un abierto vencido también descuenta.
- **Solo mercado nacional:** el SLA de 15 días hábiles (cumplimiento, fuera de SLA y Presupuesto de Cierre) se mide solo con los casos nacionales ("Sin clasificar" cuenta como nacional). El mercado internacional no tiene meta: solo se muestra su tiempo promedio de cierre (`cierreInternacional`).
- Días del caso: hasta `fecha_verificacion` si está cerrado (`_tiempoCierre`); hasta hoy si sigue abierto (`_diasHabilesAbierta`).
- Se calcula solo con `src/app/indicadores-mac/utils/metricas.ts` (`porcentajeCumplimiento`, `estaFueraDeSla`). No repetir la fórmula en las hojas.

## Conteo de problemas (definición única)
- Un mismo defecto cuenta una vez por cada producto comprado que lo presenta, no por pieza; defectos distintos cuentan aparte. Ej.: 1 mueble con 3 piezas despicadas = 1; 1 mueble con despique, faltante y pieza repetida = 3; 2 muebles con 2 piezas repetidas = 2.
- Responsables, plantas y grupos suman esos mismos problemas. Total de radicados, canales, mercados y agentes siguen contando radicados.
- Se calcula solo con `src/app/indicadores-mac/utils/conteoProblemas.ts`. No repetir la fórmula en las hojas.

## Categorías de problemas (definición única)
- Cada problema cae en una sola categoría: Calidad y producción, Transporte y entregas, Pedidos, Atención y servicio, Falsa queja o Sin clasificar. Sale en General ("Calidad, entregas y pedidos") y en Informe, abierta por grupo de producto.
- **Un tipo de problema cae siempre en la misma categoría**, sin importar el responsable: averías (quebrado, rayado, despicado, tallado…), despacho incompleto, malos despachos y demoras = entregas; error al crear pedido, código incorrecto y pedido repetido = pedidos; lo que no está en ninguna lista es falla del producto = calidad.
- Solo en dos casos decide el responsable: `FALTANTE`, `FALTANTE DE PIEZA` y `PIEZA REPETIDA` son calidad si el responsable es calidad o producción, y entregas si es otro; y responsable "FALSA QUEJA" = Falsa queja.
- Un clic en un grupo o defecto dentro de una categoría filtra las dos cosas a la vez (Calidad + Baño); otro clic quita ambas. Las categorías no elegidas muestran solo su total, apagado.
- Se decide solo en `src/app/indicadores-mac/utils/categoriasProblema.ts`. No repetir la lista en las hojas.

## Filtros cruzados (definición única)
- Todo lo que se elige (grupo, planta, defecto, responsable, categoría...) filtra todas las hojas. El motor (`utils/filterEngine.ts`) decide qué radicados pasan y `utils/recorte.ts` deja de cada radicado solo los productos y problemas que cumplen **todos** los filtros a la vez.
- General, Informe, Detalle y la ventana "Ver registros" reciben los registros ya recortados: solo suman, no vuelven a filtrar. Agentes y QRR reciben el radicado completo.
- La tarjeta del filtro elegido sigue mostrando las demás opciones, apagadas (vista `except`). Un filtro nuevo se agrega a `FilterState`, a `CROSS_KEYS` y, si mira productos o problemas, a `DE_PROBLEMA` en `recorte.ts`.

## Familias de Ventas
- Los grupos se muestran como en los radicados: `ROPAS` = Labores; `HIDROPOR`, `HIDROEMP`, `BAÑERA` = Hidroterapia. `REPUESTO`, `MPDIRECT`, `FINANZAS` y `ESPEJOS` siguen sumando como vendidos y su planta es Comercializado; `OTRASMP`, `PRODUCCN`, `INDIPROD` y los cuarzos sin medida reconocible son planta Muebles; `ESPEJOS` es grupo Baño. `QUARTZSTONE` se reparte por la medida de la descripción: 73, 79 o 94 es Baño; desde 100, Cocinas. Los accesorios y repuestos de hidromasaje (`grupo_articulo` `MPD04` y `REP01`) son grupo Hidroterapia, planta Comercializado, igual que sus novedades; los demás, y cualquier familia no reconocida, quedan en el grupo Comercializados: "En Blanco" es solo para novedades sin categorizar, nunca para ventas (`filterEngine.ts`).

## Categorización de Planta y Familia
- Las categoriza cada agente en la pestaña Clasificación del radicado; los indicadores solo leen esos datos (`familia` y `planta` de `productos_novedad`).
- Un producto con novedad nace sin planta ni familia. Nunca se llena solo desde el catálogo (`sinCategorizar` y `sinPlantaDeCatalogo` en `src/lib/reglasRadicado.ts`).

## Regla de cierre: productos
- Un radicado no se cierra (ni recibe Fecha de Verificación) sin producto de compra, ni con menos productos con novedad que productos de compra: `src/lib/reglasRadicado.ts`.

## Prevención de Errores Comunes de TypeScript
- **Fechas en el RegistroMAC:** `fecha_cierre` existe como opcional en `RegistroMAC`; úsala solo para productividad del agente (ver arriba). Para cierres, SLA y estado usar siempre `fecha_verificacion` o el campo calculado respectivo (`_fechaCierre`, `_tiempoCierre`, que también salen de la verificación).
- **Tipado de Arrays en Hooks/Variables:** Siempre tipar explícitamente los arrays vacíos (por ejemplo, `const res: any[] = [];` o usando su tipo/interfaz específica) para evitar el error estricto de compilación en Vercel `Variable 'res' implicitly has type 'any[]'`.
