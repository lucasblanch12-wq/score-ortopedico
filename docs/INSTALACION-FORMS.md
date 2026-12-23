# Scores ortopédicos en Google Forms + Sheets: instalación

## Qué se crea
- **Una planilla única**, "Base de datos - Scores ortopédicos", con estas pestañas:
  - **Resultados**: todas las evaluaciones con sus puntajes ya calculados. Hay una fila por subescala con código de paciente, fecha, lado, instancia y meses postop. Es la pestaña para analizar o exportar.
  - **Una pestaña de respuestas crudas por formulario**, que Google crea sola.
  - **Índice de formularios**: los links para cargar datos.
- **Siete formularios**: KOOS, Lysholm, Tegner, SANTI AMI, KSS 1989, KSS 2011 y ACL-DSM. Todos empiezan con los mismos datos: código de paciente, fecha, rodilla, instancia, meses postop y evaluador.

## Instalación (una sola vez, unos 5 minutos, desde la computadora)
1. Entrá a https://script.google.com con la cuenta de Google que va a ser dueña de los datos (idealmente una cuenta del servicio o del grupo, no una personal).
2. Hacé clic en **Nuevo proyecto** y ponele de nombre "Scores ortopédicos".
3. Borrá el contenido de `Código.gs` y pegá todo el archivo `Codigo.gs`. Guardá con Ctrl+S.
4. Arriba, en el selector de funciones, elegí **instalar** y tocá **Ejecutar**.
5. Google pide permisos para Forms, Sheets y disparadores. Tocá *Revisar permisos*, elegí tu cuenta y después *Configuración avanzada → Ir a Scores ortopédicos (no seguro)*. El aviso aparece porque el script es tuyo y no está publicado. Por último, tocá *Permitir*.
6. Cuando termine, el registro de ejecución muestra el link de la planilla. Los formularios quedan en tu Google Drive.

## Permisos: carga abierta, lectura restringida
- **Quienes cargan datos (sin límite)**: compartiles el *link para cargar* de cada formulario, que está en la pestaña Índice. Con ese link solo pueden enviar respuestas y no ven los datos de nadie. Funciona en el celular, y se puede guardar en la pantalla de inicio.
  - Opcional: en cada formulario, *Configuración → Respuestas → Restringir a usuarios de [tu organización]* o exigir inicio de sesión de Google. Así se evitan cargas anónimas.
- **Quienes ven los datos (pocos)**: compartí **solo la planilla**, con *Compartir → agregar sus correos*. Usá el rol "Lector" si solo tienen que ver los datos, o "Editor" si tienen que poder corregir.
- No compartas la planilla con "Cualquier persona con el enlace".

## Privacidad
- Los formularios no piden nombre ni correo. El paciente se identifica con un código, como el N° de historia clínica o un código del estudio.
- La tabla que relaciona cada código con el paciente se guarda fuera de esta planilla.

## Agregar un score nuevo
1. Copiá el bloque de un score parecido dentro de `SCORES` en el script, por ejemplo Lysholm, y cambiá el id, el nombre, los ítems, las opciones con sus puntos y la función `calcular`.
2. Ejecutá **instalar** otra vez. Solo se crea el formulario nuevo y los existentes no se tocan.

Si se corrige una fórmula, ejecutá **reprocesarTodo** para recalcular la pestaña Resultados desde todas las respuestas guardadas.

## Pendientes a validar
- **KOOS**: los textos son una adaptación al español. Para publicar conviene reemplazarlos por los de la versión oficial (koos.nu).
- **SANTI AMI**: hay que confirmar contra el paper la redacción de los grados 1B, 2B y 3.
- **KSS 2011, sección "Caminar y estar de pie"**: tu ficha da solo los extremos, de 0 a 15 puntos. Los cortes intermedios de 0-5, 6-15, 16-30, 31-60 y más de 60 minutos (3, 6, 9 y 12 puntos) son una suposición mía.
- **Límite de Google**: unos 20 disparadores por script. Este script usa uno solo para todos los formularios, así que no hay problema al sumar scores.
