# Cuentas de Navidad

Aplicación web para llevar las cuentas del **fondo familiar de regalos de Navidad**: quién aporta a cada bolsa, quién compra los regalos, qué transferencias hay pendientes y cuánto tiene que pagar o recibir cada persona para dejarlo todo cuadrado.

👉 **Aplicación publicada:** [https://turintur.github.io/cuentas-navidad/](https://turintur.github.io/cuentas-navidad/)

Es una web **100 % estática**: no tiene backend, no necesita registro y no envía tus datos a ningún servidor. Todo se guarda en el navegador (`localStorage`) y puedes exportar o importar una copia en JSON.

---

## Qué permite hacer

- **Resumen**: presupuesto total, gasto en regalos, dinero restante, liquidación pendiente, estado de cada bolsa y gasto por comprador.
- **Cuotas**: compromisos de aportación de una persona a la bolsa de otra.
- **Regalos**: lista de regalos con destinatario, comprador, importe, notas y opción de marcar regalos devueltos. Incluye búsqueda y filtro por comprador.
- **Transferencias**: dinero que pasa de una persona a otra indicando a qué bolsa corresponde; se puede marcar cada una como pagada o pendiente.
- **Liquidación**: saldos por persona, deudas directas pendientes y propuesta de pagos compensados para cerrar las cuentas.
- **Datos**: exportar/importar JSON, restaurar los datos de ejemplo, vaciar movimientos, gestionar personas y bolsas (añadir, renombrar, eliminar) y consultar las reglas de cálculo.

La interfaz está en español, es responsive y funciona sin instalar nada.

---

## Cómo usar la aplicación

1. **Resumen** muestra el estado general. Desde aquí puedes apuntar un regalo o ir a la liquidación.
2. **Cuotas**: añade quién se compromete a poner dinero en la bolsa de quién. Por ejemplo, «Mamá aporta 60 € a la bolsa de Nene».
3. **Regalos**: apunta cada regalo con su destinatario (la bolsa que lo recibe), quién lo compra y su importe. Si algo se devuelve, márcalo como **Regalo devuelto**: queda en la lista como historial, pero no suma ni resta.
4. **Transferencias**: registra los movimientos de dinero entre personas. Indica la bolsa a la que corresponden (`Persona-regalo`), quién paga (`Aportador`), quién recibe (`Debe a`) y si ya está pagada.
5. **Liquidación**: consulta quién debe pagar a quién y cuánto. Puedes copiar el resumen para pegarlo en el grupo de la familia.
6. **Datos**: exporta una copia antes de cambiar de dispositivo o de limpiar el navegador.

### Conceptos

- **Persona o bolsa (beneficiario)**: cada nombre de la lista puede actuar como persona que aporta, compra o recibe dinero, y como bolsa de regalos de un destinatario (por ejemplo, `Nene` o `Vera/Paula`, antiguamente llamada «Niños de tata»). Los grupos como `Erik/Elia` se usan igual que una persona.
- **Cuota**: cantidad que un aportador se compromete a cubrir de la bolsa de otra persona.
- **Aportación directa**: dinero que alguien pone en una bolsa sin cuota explícita, comprando regalos para ella o mediante transferencias.
- **Deuda directa**: transferencia marcada como pendiente cuya bolsa todavía no tiene regalos. Se cobra entre el aportador y quien debe recibirla.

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

- Cada aportador asume como **parte asignada** su cuota explícita o, si no la tiene, su aportación directa.
- La diferencia entre el gasto real de la bolsa y lo aportado por los demás es la **parte propia del beneficiario**. Si el presupuesto supera el gasto, esa diferencia queda como sobrante de la bolsa.
- Si alguien paga más de su parte, se le reconoce como adelanto; si paga menos, le queda una deuda.

En las bolsas **sin regalos**, las cuotas y transferencias solo forman su presupuesto disponible; no se reparten como coste ni generan partes asignadas.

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

La aplicación arranca con el ejemplo de la hoja familiar original. Sirve para comprobar que todo funciona. Las 17 cuotas definen el presupuesto de cada bolsa:

- **Hermanos**: Nene, Tata y Vero reciben 135,00 € cada uno (60,00 € de Mamá y 37,50 € de cada uno de los otros dos hermanos).
- **Erik/Elia**: 100,00 € (25,00 € de Tata, 25,00 € de Nene y 50,00 € de Mamá).
- **Vera/Paula** (la antigua «Niños de tata» es la misma entidad): 120,00 € (20,00 € de Nene, 20,00 € de Vero y 80,00 € de Mamá).
- **Angel**: 40,00 € de Mamá y **Francis**: 660,00 € de Vero.

Las transferencias de la hoja original registran los pagos (totales o pendientes) de esas mismas aportaciones.

| Concepto | Importe |
| --- | ---: |
| Presupuesto total | 1325,00 € |
| Gastado en regalos | 1075,60 € |
| Restante por gastar | 249,40 € |
| Total en cuotas (17 cuotas) | 1325,00 € |
| Transferencias pagadas | 975,00 € |
| Transferencias pendientes | 65,00 € |
| Regalos activos | 15 (más 1 devuelto) |
| Total a liquidar | 33,00 € |

**Presupuesto, gasto y restante por bolsa**

| Bolsa | Presupuesto | Gastado | Restante |
| --- | ---: | ---: | ---: |
| Nene | 135,00 € | 137,60 € | −2,60 € |
| Tata | 135,00 € | 143,00 € | −8,00 € |
| Vero | 135,00 € | 135,00 € | 0,00 € |
| Francis | 660,00 € | 660,00 € | 0,00 € |
| Erik/Elia | 100,00 € | 0,00 € | 100,00 € |
| Vera/Paula | 120,00 € | 0,00 € | 120,00 € |
| Angel | 40,00 € | 0,00 € | 40,00 € |

Mamá no tiene bolsa propia con presupuesto ni gasto.

**Saldos por persona**

| Persona | Desembolso neto | Parte asignada | Deudas directas netas | Saldo |
| --- | ---: | ---: | ---: | ---: |
| Nene | 130,60 € | 77,60 € | −20,00 € | **+33,00 €** |
| Tata | 64,00 € | 83,00 € | +15,00 € | **−4,00 €** |
| Vero | 701,00 € | 735,00 € | +5,00 € | **−29,00 €** |
| Mamá | 180,00 € | 180,00 € | 0,00 € | **0,00 €** |

- **Parte asignada**: Nene 77,60 € (37,50 € a Tata + 37,50 € a Vero + 2,60 € de exceso en su bolsa); Tata 83,00 € (37,50 € a Nene + 37,50 € a Vero + 8,00 € de exceso en su bolsa); Vero 75,00 € (37,50 € a Nene + 37,50 € a Tata) más 660,00 € del regalo de Francis; Mamá 180,00 € (60,00 € a cada hermano). Las cuotas de bolsas que aún no tienen regalos (Erik/Elia, Vera/Paula y Angel) solo suman presupuesto disponible y todavía no son parte asignada.
- **Pagos propuestos**: `Vero → Nene: 29,00 €` y `Tata → Nene: 4,00 €` (33,00 € en total).
- **Deudas directas pendientes** (bolsas sin regalos): `Tata → Vero: 25,00 €` (Erik/Elia), `Nene → Tata: 20,00 €` (Vera/Paula) y `Vero → Tata: 20,00 €` (Vera/Paula).

---

## Datos y privacidad

- Los datos se guardan solo en **este navegador**, bajo la clave `cuentas-navidad:v1` de `localStorage`. No hay servidor, cuentas ni sincronización automática.
- Si el navegador tenía guardado un ejemplo anterior sin cambios en las cuotas (el original de 4 cuotas o el de 10), la app lo actualiza automáticamente al ejemplo nuevo (17 cuotas) y unifica «Niños de tata» con «Vera/Paula». Si las cuotas eran propias, se conservan; para volver al ejemplo, usa **Restaurar ejemplo**.
- Si usas otro dispositivo, otro navegador, el modo incógnito o borras los datos de navegación, necesitarás una copia exportada.
- **Exportar JSON** descarga un archivo como `cuentas-navidad-AAAA-MM-DD.json` con esta forma:

```json
{
  "app": "cuentas-navidad",
  "version": 1,
  "exportedAt": "2026-12-27T10:00:00.000Z",
  "data": {
    "version": 1,
    "entities": ["Mamá", "Tata", "..."],
    "quotas": [{ "id": "q1", "giver": "Mamá", "bag": "Nene", "amount": 60, "note": "" }],
    "gifts": [{ "id": "g1", "bag": "Francis", "buyer": "Nene", "item": "Insta360 X6", "amount": 660, "returned": false, "note": "" }],
    "transfers": [{ "id": "t1", "bag": "Erik/Elia", "amount": 25, "giver": "Tata", "payee": "Vero", "paid": false, "note": "" }]
  }
}
```

- **Importar JSON** acepta tanto ese envoltorio como un estado directo (`entities`, `quotas`, `gifts`, `transfers`) y pide confirmación antes de sustituir los datos actuales.
- Para compartir las cuentas con otra persona: exporta el JSON, envíaselo y que lo importe desde **Datos**.

---

## Estructura del proyecto

```text
.
├── index.html          # Estructura de la página, sprite de iconos y carga de scripts
├── styles.css          # Estilos (diseño responsive, componentes, modales y animaciones)
├── app.js              # Interfaz: vistas, formularios, eventos, persistencia e import/export
├── engine.js           # Motor de cálculo (API global CuentasEngine y export CommonJS)
├── seed.js             # Datos de ejemplo precargados
├── favicon.svg         # Icono de la página
├── .nojekyll           # Evita el procesado de Jekyll en GitHub Pages
├── tests/
│   └── engine.test.js  # 19 pruebas del motor con Node
├── package.json        # Scripts de pruebas y servidor local (sin dependencias)
└── README.md
```

No hay paso de compilación ni dependencias externas de JavaScript. Las tipografías (Fraunces y DM Sans) se cargan desde Google Fonts; si no hay conexión, se usan las fuentes de reserva del sistema.

---

## Desarrollo y pruebas

Requisitos: un navegador moderno y, opcionalmente, Node.js para ejecutar las pruebas.

```bash
# Ejecutar las 19 pruebas del motor de cálculo
npm test
# o directamente
node tests/engine.test.js

# Servir la web en local (cualquier servidor estático sirve)
npm start
# y abrir http://127.0.0.1:4173/
```

`npm start` usa `python -m http.server`; también puedes usar `npx serve .` o abrir `index.html` directamente en el navegador.

### Interfaz y persistencia

- `engine.js` no toca el DOM: recibe el estado y devuelve los cálculos. Se prueba por separado con Node.
- `app.js` mantiene el estado en memoria, lo guarda en `localStorage` tras cada cambio y vuelve a pintar la vista activa. La navegación usa el hash de la URL (`#resumen`, `#cuotas`, `#regalos`, `#transferencias`, `#liquidacion`, `#datos`).
- Los formularios se abren en un `<dialog>` nativo. Los errores de validación se muestran dentro del propio formulario.
- El estado guardado y el importado se normalizan antes de usarlos: se recortan espacios, se unifican nombres por clave sin tildes ni mayúsculas y se descartan registros incompletos.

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
