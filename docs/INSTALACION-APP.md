# App instalable de scores: puesta en marcha

La app se instala en Android, iPhone y PC desde un link, como cualquier app. Por detrás usa el mismo script y la misma planilla de Google que ya armamos. Las fórmulas se calculan en el servidor, así que al agregar un score en el script, la app lo muestra sola.

## 1. Actualizar el script de Google (5 min)
1. En script.google.com, abrí el proyecto "Scores ortopédicos" y reemplazá todo el código por la versión nueva de `Codigo.gs`. Guardá.
2. Ejecutá **instalar** de nuevo. No duplica nada: agrega lo que falte y genera la **clave de lectura**, que queda anotada en la pestaña "Índice de formularios" de la planilla.
3. Andá a **Implementar → Nueva implementación**. En el engranaje, elegí **Aplicación web** y configurá:
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier usuario**
4. Tocá **Implementar**, autorizá si te lo pide y copiá la **URL de la aplicación web**, que termina en `/exec`.

> Si más adelante cambiás el código, usá **Implementar → Administrar implementaciones → ✎ → Versión: nueva versión**. Así la URL no cambia.

## 2. Publicar la app (elegí una opción)
- **Opción A, la recomendada**: conectá GitHub en Claude y yo la publico gratis en GitHub Pages.
- **Opción B, manual (5 min)**: entrá a https://app.netlify.com/drop, creá una cuenta gratis y arrastrá la carpeta `app-pwa` (o el zip descomprimido). Te da una dirección del tipo `https://algo.netlify.app`.

## 3. Configurar y compartir
1. Abrí la app y pegá la URL `/exec` en Configuración.
2. En Configuración → "Compartir la app", copiá el link. Ese link abre la app ya configurada.
3. Mandá ese link a quienes cargan datos. Al abrirlo:
   - **Android / PC (Chrome o Edge)**: aparece el botón "Instalar la app en este dispositivo".
   - **iPhone (Safari)**: Compartir → "Agregar a pantalla de inicio".

## Cómo funciona
- **Cargar**: cualquiera con el link. Los datos del paciente se completan una sola vez y se pueden reutilizar en otro score con "Otra evaluación de este paciente". Lo que se va cargando queda guardado como borrador.
- **Sin señal**: la evaluación queda guardada en el teléfono y se envía sola cuando vuelve la conexión. Se ve en "Cargas pendientes".
- **Leer**: "Ver resultados" pide la clave de lectura. Ahí se puede filtrar por score o paciente y descargar un CSV para Excel. Compartí la clave solo con los lectores. Para cambiarla, borrá la propiedad `CLAVE_LECTURA` en Configuración del proyecto del script y ejecutá instalar.
- Los formularios de Google siguen funcionando en paralelo, y todo termina en la misma pestaña "Resultados".

## Seguridad
- Con la URL `/exec` se puede cargar datos, pero no leerlos sin la clave. Las respuestas no incluyen nombres: el paciente se identifica con un código.
- La clave de lectura es una protección simple. Si más adelante necesitan usuarios con contraseña individual, se puede migrar a un backend con cuentas.
