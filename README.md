# Cuentas de Navidad

Aplicación web para llevar las cuentas del **fondo familiar de regalos de Navidad**: quién aporta a cada bolsa, quién compra los regalos, qué transferencias hay pendientes y cuánto tiene que pagar o recibir cada persona para dejarlo todo cuadrado.

👉 **Aplicación publicada:** [https://turintur.github.io/cuentas-navidad/](https://turintur.github.io/cuentas-navidad/)
📦 **Código:** [github.com/TurinTur/cuentas-navidad](https://github.com/TurinTur/cuentas-navidad)

Es una web **100 % estática**: no tiene backend, no necesita registro y no envía tus datos a ningún servidor. Todo se guarda en el navegador (`localStorage`) y puedes exportar o importar una copia en JSON.

---

## Qué permite hacer

- **Resumen**: presupuesto total, gasto en regalos, dinero restante, liquidación pendiente, estado de cada bolsa y gasto por comprador.
- **Cuotas**: compromisos de aportación de una persona a la bolsa de otra.
- **Regalos**: lista de regalos con destinatario, comprador, importe, notas y opción de marcar regalos devueltos. Incluye búsqueda y filtro por comprador.
- **Transferencias**: dinero que pasa de una persona a otra indicando a qué bolsa corresponde; se puede marcar cada una como pagada o pendiente.
- **Ordenación dinámica**: en las tablas de **Cuotas**, **Regalos** y **Transferencias**, pulsa una cabecera para ordenar de forma ascendente; vuelve a pulsarla para invertir el orden. Al cambiar de columna se empieza de nuevo en ascendente.
- **Prioridad**: en **Datos** puedes marcar qué personas tienen prioridad (por defecto, Nene, Tata y Vero). Si una bolsa con regalos gasta menos que su presupuesto, los aportadores con prioridad pagan al beneficiario la diferencia no gastada en proporción a lo aportado.
- **Liquidación**: saldos por persona, deudas directas pendientes, ajustes por prioridad y propuesta de pagos compensados para cerrar las cuentas. Al pasar el cursor o pulsar sobre las cifras de la tabla (regalos pagados, transferencias netas, parte asignada, pendientes directas y saldo final) se abre un desglose con las partidas que las componen.
- **Datos**: exportar/importar JSON, restaurar los datos de ejemplo, vaciar movimientos, gestionar personas y bolsas (añadir, renombrar, eliminar, marcar prioridad) y consultar las reglas de cálculo.

La interfaz está en español, es responsive y funciona sin instalar nada.

---

## Cómo usar la aplicación

1. **Resumen** muestra el estado general. Desde aquí puedes apuntar un regalo o ir a la liquidación.
2. **Cuotas**: añade quién se compromete a poner dinero en la bolsa de quién. Por ejemplo, «Mamá aporta 60 € a la bolsa de Nene». Pulsa las cabeceras para ordenar por aportador, bolsa, importe o notas.
3. **Regalos**: apunta cada regalo con su destinatario (la bolsa que lo recibe), quién lo compra y su importe. Si algo se devuelve, márcalo como **Regalo devuelto**: queda en la lista como historial, pero no suma ni resta. Puedes buscar, filtrar por comprador y ordenar por cualquiera de sus columnas.
4. **Transferencias**: registra los movimientos de dinero entre personas. Indica la bolsa a la que corresponden (`Persona-regalo`), quién paga (`Aportador`), quién recibe (`Debe a`) y si ya está pagada. También se pueden ordenar por cabecera.
5. **Liquidación**: consulta quién debe pagar a quién y cuánto. En la tabla **De dónde sale cada saldo**, pasa el cursor o pulsa sobre cualquier cifra (excepto *Desembolso neto*, que es la suma directa de las dos anteriores) para ver su desglose: qué regalos componen los regalos pagados, qué transferencias entran en el neto, cómo se reparte la parte asignada, qué deudas directas quedan pendientes y de dónde sale el saldo final. El desglose se fija con clic y se cierra con `Escape`, con el botón de cerrar o pulsando fuera. Si hay ajustes por prioridad, aparecen desglosados bajo la tabla de saldos. Puedes copiar el resumen para pegarlo en el grupo de la familia.
6. **Datos**: marca o desmarca la casilla **Prioridad** de cada persona y consulta las reglas de cálculo. Exporta una copia antes de cambiar de dispositivo o de limpiar el navegador.

### Conceptos

- **Persona o bolsa (beneficiario)**: cada nombre de la lista puede actuar como persona que aporta, compra o recibe dinero, y como bolsa de regalos de un destinatario (por ejemplo, `Nene` o `Vera/Paula`, antiguamente llamada «Niños de tata»). Los grupos como `Erik/Elia` se usan igual que una persona.
- **Cuota**: cantidad que un aportador se compromete a cubrir de la bolsa de otra persona.
- **Aportación directa**: dinero que alguien pone en una bolsa sin cuota explícita, comprando regalos para ella o mediante transferencias.
- **Deuda directa**: transferencia marcada como pendiente cuya bolsa todavía no tiene regalos. Se cobra entre el aportador y quien debe recibirla.
- **Prioridad**: marca opcional por persona. En una bolsa con regalos que gasta menos que su presupuesto, los aportadores con prioridad (distintos del beneficiario) pagan al beneficiario la diferencia no gastada en proporción a su aportación. Los aportadores sin prioridad y el propio beneficiario no participan en ese cargo. En el ejemplo, Nene, Tata y Vero tienen prioridad; Mamá no.

Los nombres se normalizan sin distinguir mayúsculas ni tildes: `nene` y `Nené` se consideran el mismo nombre. Si escribes un nombre nuevo en un formulario, se añade automáticamente a la lista de personas y bolsas.

---

## Reglas de cálculo

Todo el cálculo se hace con **céntimos enteros** para evitar errores de redondeo. Las mismas reglas están explicadas dentro de la pestaña **Datos**.

### 1. Presupuesto de una bolsa

El presupuesto de cada bolsa es la suma de:

- Las **cuotas explícitas** de sus aportadores. Si una persona tiene cuota para una bolsa, esa cuota no se duplica aunque además compre regalos o haga transferencias para esa misma bolsa; cuando la bolsa tiene regalos, marca su parte asignada.
- Las **aportaciones directas** de quienes no tienen cuota explícita para esa bolsa:
  - En bolsas **con regalos**, la aportación de una persona es `regalos comprados para la bolsa + transferencias enviadas − transferencias cobradas` (sin bajar de cero). Lo que cobra por esa bolsa ya lo puso otra persona, por eso se descuenta.
  - En bolsas **sin regalos**, se usa el importe bruto comprometido (regalos y transferencias enviadas).

Las compras propias (regalos que alguien compra para su propia bolsa) no cuentan como aportación a otra bolsa.

### 2. Reparto del coste de los regalos

Solo cuentan los regalos **no devueltos**. En las bolsas que ya tienen algún regalo:

- Cada aportador asume como **parte asignada** su cuota explícita o, si no la tiene, su aportación directa. Si no hay cuota explícita, la aportación directa es `regalos comprados para la bolsa + transferencias enviadas − transferencias cobradas` (sin bajar de cero).
- La diferencia entre el gasto real de la bolsa y lo aportado por los demás es la **parte propia del beneficiario**.
- **Sobrante y prioridad**: si el presupuesto de la bolsa supera el gasto, hay un sobrante igual a la diferencia y se le reconoce al beneficiario. Además, si la bolsa tiene aportadores marcados con **prioridad** (distintos del beneficiario) con aportación positiva, estos le pagan al beneficiario el importe no gastado hasta completar el presupuesto, **en proporción a su aportación**. El reparto se hace en céntimos enteros con el método del mayor resto, de modo que los cargos suman exactamente el sobrante. Los aportadores sin prioridad no pagan ese cargo y el beneficiario no se paga a sí mismo. Si no hay aportadores con prioridad, no hay cargos adicionales.
- En la práctica, cada aportante con prioridad asume `aportación + cargo por prioridad` y el beneficiario asume el resto (su parte asignada baja en la misma cuantía que los cargos). Así, la suma de todas las partes asignadas sigue siendo igual al gasto total en regalos.
- Si alguien paga más de su parte, se le reconoce como adelanto; si paga menos, le queda una deuda.

En las bolsas **sin regalos**, las cuotas y transferencias solo forman su presupuesto disponible; no se reparten como coste, no generan partes asignadas y tampoco generan cargos por prioridad.

### 3. Transferencias

- **Pagadas**:
  - Si la bolsa ya tiene regalos, mueven caja: quien paga suma desembolso y quien cobra lo resta.
  - Si la bolsa no tiene regalos, no generan deuda: quedan como presupuesto disponible de la bolsa.
- **Pendientes**:
  - Si la bolsa ya tiene regalos, ya están reflejadas en el reparto de costes y se compensan en la liquidación.
  - Si la bolsa no tiene regalos, son **deudas directas** entre quien paga y quien debe recibir.

### 4. Saldo por persona y liquidación

```
Desembolso neto = regalos comprados + transferencias netas de bolsas con regalos
Saldo final     = desembolso neto − parte asignada + ajuste de deudas directas netas
```

- Saldo **positivo**: le deben dinero (recibe).
- Saldo **negativo**: debe dinero (paga).
- Saldo **cero**: está en paz.

La suma de todos los saldos es siempre cero. Para cerrar las cuentas, la app empareja deudores y acreedores y propone pagos compensados, de modo que se evitan pagos cruzados innecesarios. Las transferencias pagadas no aparecen en la liquidación porque ya movieron dinero real.

### Ejemplo con los datos precargados

La aplicación arranca con el ejemplo guardado en `seed.json` (hoja familiar 2026, con el Rizador a 17,00 €). Sirve para comprobar que todo funciona. Las 20 cuotas definen el presupuesto de cada bolsa:

- **Hermanos**: Nene, Tata y Vero reciben 135,00 € cada uno (60,00 € de Mamá y 37,50 € de cada uno de los otros dos hermanos).
- **Mamá**: 109,80 € (36,60 € de Tata, 36,60 € de Nene y 36,60 € de Vero).
- **Erik/Elia**: 100,00 € (25,00 € de Tata, 25,00 € de Nene y 50,00 € de Mamá).
- **Vera/Paula** (la antigua «Niños de tata» es la misma entidad): 120,00 € (20,00 € de Nene, 20,00 € de Vero y 80,00 € de Mamá).
- **Angel**: 40,00 € de Mamá y **Francis**: 660,00 € de Vero.

Las transferencias de la hoja original registran los pagos (totales o pendientes) de esas mismas aportaciones. Las personas con prioridad por defecto son **Nene, Tata y Vero**; Mamá no tiene prioridad.

| Concepto | Importe |
| --- | ---: |
| Presupuesto total | 1434,80 € |
| Gastado en regalos | 1172,84 € |
| Restante por gastar | 261,96 € |
| Total en cuotas (20 cuotas) | 1434,80 € |
| Transferencias pagadas | 975,00 € |
| Transferencias pendientes | 75,00 € |
| Cargos por prioridad | 5,00 € |
| Total a liquidar | 11,54 € |

**Presupuesto, gasto y restante por bolsa**

| Bolsa | Presupuesto | Gastado | Restante |
| --- | ---: | ---: | ---: |
| Mamá | 109,80 € | 110,24 € | −0,44 € |
| Nene | 135,00 € | 137,60 € | −2,60 € |
| Tata | 135,00 € | 130,00 € | 5,00 € |
| Vero | 135,00 € | 135,00 € | 0,00 € |
| Francis | 660,00 € | 660,00 € | 0,00 € |
| Erik/Elia | 100,00 € | 0,00 € | 100,00 € |
| Vera/Paula | 120,00 € | 0,00 € | 120,00 € |
| Angel | 40,00 € | 0,00 € | 40,00 € |

**Saldos por persona**

| Persona | Desembolso neto | Parte asignada | Deudas directas netas | Saldo |
| --- | ---: | ---: | ---: | ---: |
| Nene | 130,60 € | 116,70 € | −25,00 € | **−11,10 €** |
| Tata | 81,24 € | 101,60 € | +25,00 € | **+4,64 €** |
| Vero | 781,00 € | 774,10 € | 0,00 € | **+6,90 €** |
| Mamá | 180,00 € | 180,44 € | 0,00 € | **−0,44 €** |

- **Cargos por prioridad**: la bolsa de Tata gasta 130,00 € de 135,00 €, así que sobran 5,00 €. Nene y Vero tienen prioridad y aportaron 37,50 € cada uno a esa bolsa, por lo que le pagan 2,50 € cada uno (5,00 € en total). Mamá no paga porque no tiene prioridad y Tata no se paga a sí misma.
- **Parte asignada**: Nene 116,70 € (36,60 € a Mamá + 37,50 € a Tata + 2,50 € de prioridad sobre la bolsa de Tata + 37,50 € a Vero + 2,60 € de exceso en su bolsa); Tata 101,60 € (37,50 € a Nene + 37,50 € a Vero + 36,60 € a Mamá − 10,00 € de su propia bolsa: 5,00 € de sobrante que recibe y 5,00 € de los cargos de prioridad); Vero 774,10 € (37,50 € a Nene + 2,50 € de prioridad sobre la bolsa de Tata + 37,50 € a Tata + 660,00 € del regalo de Francis + 36,60 € a Mamá); Mamá 180,44 € (60,00 € a cada hermano + 0,44 € de exceso en su bolsa). Las cuotas de bolsas que aún no tienen regalos (Erik/Elia, Vera/Paula y Angel) solo suman presupuesto disponible y todavía no son parte asignada.
- **Pagos propuestos**: `Nene → Vero: 6,90 €`, `Nene → Tata: 4,20 €` y `Mamá → Tata: 0,44 €` (11,54 € en total).
- **Deudas directas pendientes** (bolsas sin regalos): `Tata → Vero: 25,00 €` (Erik/Elia), `Nene → Tata: 25,00 €` (Vera/Paula) y `Vero → Tata: 25,00 €` (Vera/Paula).

---

## Datos y privacidad

- Los datos se guardan solo en **este navegador**, bajo la clave `cuentas-navidad:v1` de `localStorage`. No hay servidor, cuentas ni sincronización automática.
- Si el navegador tenía guardado un ejemplo anterior sin cambios en las cuotas (el original de 4 cuotas, el de 10 o el de 17 con el Rizador a 30 €), la app lo actualiza automáticamente al ejemplo nuevo (17 cuotas, Rizador a 17 €), unifica «Niños de tata» con «Vera/Paula» y añade las prioridades por defecto (Nene, Tata y Vero) si el estado guardado aún no las tenía. Si las cuotas eran propias, se conservan; para volver al ejemplo, usa **Restaurar ejemplo**.
- Si usas otro dispositivo, otro navegador, el modo incógnito o borras los datos de navegación, necesitarás una copia exportada.
- **Exportar JSON** descarga un archivo como `cuentas-navidad-AAAA-MM-DD.json` con esta forma (incluye la lista `priorities`):

```json
{
  "app": "cuentas-navidad",
  "version": 1,
  "exportedAt": "2026-12-27T10:00:00.000Z",
  "data": {
    "version": 1,
    "entities": ["Mamá", "Tata", "..."],
    "priorities": ["Nene", "Tata", "Vero"],
    "quotas": [{ "id": "q1", "giver": "Mamá", "bag": "Nene", "amount": 60, "note": "" }],
    "gifts": [{ "id": "g1", "bag": "Francis", "buyer": "Nene", "item": "Insta360 X6", "amount": 660, "returned": false, "note": "" }],
    "transfers": [{ "id": "t1", "bag": "Erik/Elia", "amount": 25, "giver": "Tata", "payee": "Vero", "paid": false, "note": "" }]
  }
}
```

- **Importar JSON** acepta tanto ese envoltorio como un estado directo (`entities`, `quotas`, `gifts`, `transfers`) y pide confirmación antes de sustituir los datos actuales. Si el archivo no trae `priorities`, se aplican las prioridades por defecto (Nene, Tata y Vero) a los nombres que existan en el archivo.
- **Actualizar los datos de ejemplo (`seed.json`)**: los datos precargados y los que restaura **Restaurar ejemplo** se leen de `seed.json`, en la raíz del repositorio, con el mismo formato que la exportación. Para actualizarlos:
  1. Ajusta los datos en la web y pulsa **Exportar JSON**.
  2. Sube ese archivo al repositorio con el nombre `seed.json`, sustituyendo el existente (o cópialo en la raíz del proyecto con ese nombre).
  3. Haz commit y publica los cambios. Al recargar, ese archivo será el ejemplo por defecto y el que restaure **Restaurar ejemplo**.
  Los navegadores que ya tengan datos propios guardados en `localStorage` no se sobrescriben solos: para cargar el ejemplo nuevo en ese navegador, pulsa **Restaurar ejemplo**.
- Para compartir las cuentas con otra persona: exporta el JSON, envíaselo y que lo importe desde **Datos**.

---

## Estructura del proyecto

```text
.
├── index.html          # Estructura de la página, sprite de iconos y carga de scripts
├── styles.css          # Estilos (diseño responsive, componentes, modales y animaciones)
├── app.js              # Interfaz: vistas, formularios, eventos, persistencia e import/export
├── engine.js           # Motor de cálculo (API global CuentasEngine y export CommonJS)
├── seed.json           # Datos de ejemplo precargados (formato de exportación)
├── favicon.svg         # Icono de la página
├── .nojekyll           # Evita el procesado de Jekyll en GitHub Pages
├── tests/
│   └── engine.test.js  # 29 pruebas del motor con Node
├── package.json        # Scripts de pruebas y servidor local (sin dependencias)
└── README.md
```

No hay paso de compilación ni dependencias externas de JavaScript. Las tipografías (Fraunces y DM Sans) se cargan desde Google Fonts; si no hay conexión, se usan las fuentes de reserva del sistema.

---

## Desarrollo y pruebas

Requisitos: un navegador moderno y, opcionalmente, Node.js para ejecutar las pruebas.

```bash
# Ejecutar las 29 pruebas del motor de cálculo
npm test
# o directamente
node tests/engine.test.js

# Servir la web en local (cualquier servidor estático sirve)
npm start
# y abrir http://127.0.0.1:4173/
```

`npm start` usa `python -m http.server`; también puedes usar `npx serve .`. Hace falta servir la web por HTTP: si abres `index.html` directamente con `file://`, el navegador no permite leer `seed.json`.

### Interfaz y persistencia

- `engine.js` no toca el DOM: recibe el estado y devuelve los cálculos. Se prueba por separado con Node. Las prioridades se leen de `state.priorities` (también acepta `priority` o entidades con `{ name, priority }`), y el resultado incluye `priorityCharges`, `priorities`, `people[].priority`, `bagRows[].priorityChargeCents` y `totals.priorityChargesCents`.
- `app.js` mantiene el estado en memoria, lo guarda en `localStorage` tras cada cambio y vuelve a pintar la vista activa. La navegación usa el hash de la URL (`#resumen`, `#cuotas`, `#regalos`, `#transferencias`, `#liquidacion`, `#datos`). El orden elegido en Cuotas, Regalos y Transferencias se guarda en memoria mientras la página está abierta.
- Los formularios se abren en un `<dialog>` nativo. Los errores de validación se muestran dentro del propio formulario.
- El estado guardado y el importado se normalizan antes de usarlos: se recortan espacios, se unifican nombres por clave sin tildes ni mayúsculas, se conservan las prioridades y se descartan registros incompletos.

---

## Publicación en GitHub Pages

El repositorio es público: [TurinTur/cuentas-navidad](https://github.com/TurinTur/cuentas-navidad). Al ser una web estática, basta con publicar la rama `main` desde la raíz:

1. Sube los cambios a `main`.
2. En GitHub, ve a **Settings → Pages**.
3. En *Build and deployment*, elige **Deploy from a branch**, rama `main`, carpeta `/ (root)` y guarda.
4. En unos instantes la web estará en [https://turintur.github.io/cuentas-navidad/](https://turintur.github.io/cuentas-navidad/).

El archivo `.nojekyll` evita que GitHub Pages procese los archivos con Jekyll. No hace falta configurar nada más: todas las rutas son relativas.

---

## Limitaciones conocidas

- **Sin sincronización**: los cambios no viajan solos entre dispositivos ni entre personas. Para compartir el estado hay que exportar e importar el JSON.
- **Almacenamiento local**: si se borran los datos del navegador o se usa el modo incógnito, se pierde el estado no exportado. El límite de `localStorage` (unos 5 MB por origen) es más que suficiente para estas cuentas.
- **Importar sustituye**: la importación reemplaza por completo las cuotas, regalos y transferencias actuales; no fusiona datos.
- **Cálculo determinista**: la liquidación propuesta es una forma cómoda de saldar los saldos con pocos pagos, no un historial de pagos reales. Los pagos se hacen fuera de la app (Bizum, transferencia, efectivo…).
- **Navegadores**: requiere un navegador moderno con soporte de `<dialog>`, `Intl.NumberFormat` y `localStorage` (Chrome, Edge, Firefox y Safari actuales).
