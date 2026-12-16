# Tablero de Control DIDE

Sitio estático para GitHub Pages. Todos los archivos van en la raíz del repositorio.

| Archivo | Función |
|---|---|
| `index.html` | Inicio |
| `compromisos.html`, `compromisos.js` | A. Compromisos DIDE PND 2026-2030 y PAA 2027 |
| `seguimiento.html`, `seguimiento.js`, `reportes.js` | B. Herramienta de Seguimiento |
| `indicadores.html`, `graficas.js`, `indicadores.js` | C. Indicadores Meta (`indicadores.js` = datos y pronósticos) |
| `comun.js`, `estilo.css`, `config.js` | Código común, estilo, configuración |
| `logo_dnp.png`, `bandera.png` | Imágenes de la plantilla DNP |
| `PAA_Productos.xlsx`, `Bases_PND.xlsx` | Datos (el tablero los lee directamente) |
| `Indicadores_Meta.ipynb`, `datos_indicadores.csv` | Cuaderno Colab y series históricas |
| `Codigo_AppsScript.gs` | Reportes compartidos (Google Sheets) |

## Antes de publicar

Con GitHub Free, Pages exige un repositorio **público**: los dos Excel, el texto de las bases del PND y el logo
quedan visibles para cualquiera. Confirme con su entidad que puede publicarlos.

## 1. Publicar en GitHub personal

1. Ingrese a <https://github.com> → botón **+** → **New repository**.
2. Nombre: `tablero-dide` · **Public** → **Create repository**.
3. Clic en **uploading an existing file**. Descomprima el ZIP, seleccione **todos los archivos** y arrástrelos.
4. **Commit changes**.
5. **Settings** → **Pages** → *Source*: **Deploy from a branch** → *Branch*: `main`, carpeta `/ (root)` → **Save**.
6. Espere unos minutos y abra `https://SU_USUARIO.github.io/tablero-dide/`.

## 2. Reportes compartidos y en tiempo real (obligatorio para el jefe de operaciones)

Sin este paso el tablero queda en **MODO LOCAL**: cada navegador guarda solo sus propios reportes.

1. Cree una hoja de cálculo nueva en Google Sheets (privada).
2. **Extensiones → Apps Script**. Borre el contenido y pegue `Codigo_AppsScript.gs`. Guarde.
3. **Configuración del proyecto** (engranaje) → **Propiedades de la secuencia de comandos** → agregue la propiedad
   `CLAVE` con una clave larga que usará el equipo.
4. **Implementar → Nueva implementación → Aplicación web**. *Ejecutar como*: **Yo**. *Quién tiene acceso*:
   **Cualquier usuario**. Autorice y copie la URL que termina en `/exec`.
5. En GitHub abra `config.js` → lápiz → pegue la URL en `APPS_SCRIPT_URL` → **Commit changes**.
6. En el tablero, cada persona escribe la clave en **Clave de equipo** (queda guardada en su navegador).

No escriba la clave en ningún archivo del repositorio. La pantalla se actualiza sola cada 30 segundos.
Si cambia el código de Apps Script: **Implementar → Administrar implementaciones → Editar → Nueva versión**.

## 3. Actualizar indicadores (Colab)

1. En el tablero, sección C → **Actualizar en Colab**.
2. Opcional: en la primera celda escriba `REPO = "SU_USUARIO/tablero-dide"`; si lo deja vacío, Colab pide subir `datos_indicadores.csv`.
3. **Entorno de ejecución → Ejecutar todo**. Se descarga `indicadores.js`.
4. En GitHub: **Add file → Upload files** → suba `indicadores.js` (reemplaza el anterior).

PIB, servicios, IED e I+D se consultan en el Banco Mundial. Para bienes no minero-energéticos y visitantes
agregue el año nuevo en `datos_indicadores.csv`. Para usar un cuaderno propio por indicador, pegue su enlace en
`config.js` → `COLAB`. Las metas oficiales se agregan en `METAS` (primera celda).

## 4. Actualizar actividades

Reemplace `PAA_Productos.xlsx` o `Bases_PND.xlsx` en GitHub conservando nombres y encabezados.
Si cambia el nombre de una actividad que ya tiene reportes, esos reportes quedan en la hoja de Google pero
dejan de mostrarse junto a ella.

## Método de pronóstico

Estadístico y referencial (no oficial): tendencia amortiguada para niveles y reversión a la media para el PIB,
intervalo del 80 %. 2020-2021 no alimentan la tendencia de servicios, IED, visitantes y PIB.

## Fuentes de las series (`datos_indicadores.csv`)

- Banco Mundial (PIB, servicios, IED, I+D 2000-2020): https://api.worldbank.org/v2/country/COL/
- I+D 2021-2023 (OCyT): https://colaboracion.dnp.gov.co/CDT/Desarrollo%20Empresarial/Actualizacion%20marco%20ID.pdf
- Bienes no minero-energéticos: https://www.mincit.gov.co/prensa/noticias/comercio/colombia-cerro-2025-positivo-con-exportaciones-nme
  (años anteriores: notas de prensa de MinCIT, Analdex y prensa económica; 2018 es aproximado)
- Visitantes no residentes: informes de MinCIT / Migración Colombia (2025 preliminar; las cifras se revisan)
