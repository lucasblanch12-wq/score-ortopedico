# Scores Ortopédicos

App instalable (PWA) para cargar scores ortopédicos en una base de datos única (Google Sheets).

Scores incluidos: KOOS, Lysholm, Tegner, Clasificación clínica SANTI (AMI), KSS 1989, KSS 2011 y ACL-DSM.

- `index.html`, `app.js`, `styles.css`, `sw.js`, `manifest.webmanifest`: la app, publicada con GitHub Pages.
- `apps-script/Codigo.gs`: el backend en Google Apps Script. Crea los formularios y la planilla, calcula los puntajes y expone la API web de la app.
- `docs/`: instrucciones de instalación.

Para agregar un score nuevo, sumá su definición al array `SCORES` de `Codigo.gs`, ejecutá `instalar()` y publicá una nueva versión de la implementación web. La app lo muestra sola.
