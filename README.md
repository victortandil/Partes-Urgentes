# SIPRE Gestión

Parte del ecosistema SIPRE, junto con SIPRE Despacho, SIPRE Móviles y SIPRE Campo. Antes se llamaba Partes Urgentes: los nombres de los archivos, del repositorio y de la carpeta de datos se mantienen para que las actualizaciones funcionen.

Registro, mapa, estadísticas y prevención a partir de los partes urgentes que llegan por mail.

**Este repositorio contiene solo el programa. No subir partes, bases de datos, claves ni datos de personas.**

## Descargar

En [la última versión](https://github.com/victortandil/Partes-Urgentes/releases/latest):

- **PC (Windows 10 u 11 de 64 bits):** `Partes-Urgentes-instalador.exe`. Se instala en una sola PC, la que lee la casilla.
- **Celular (Android 10 o posterior):** `Partes-Urgentes.apk`.
- **SIPRE Coordinación** (Coordinación Zonal de Seguridad Rural Olavarría, once CPR y varias casillas): `SIPRE-Coordinacion-instalador.exe` y `SIPRE-Coordinacion.apk`. Es otra app: no toca los datos de SIPRE Gestión.

Las dos apps avisan cuando hay una versión nueva y se actualizan desde ahí.

## Cómo lee los partes

Cada equipo, la PC y cada celular, lee la casilla de Gmail por su cuenta al abrir la app o al tocar "Actualizar partes". No dependen uno del otro.

Lo hacen con un lector que se instala una sola vez dentro de la cuenta de Google de la casilla (Apps Script, `pc/lector_google.gs`). Tiene permiso solo para ver mails. Entrega los partes únicamente a los equipos que tienen la clave de la app; el código guarda la huella de esa clave, no la clave.

También lee las planillas diarias de móviles y choferes (control A.V.L.) que manda cada CPR, de los últimos 100 días, y las muestra en Móviles: qué salió, quién manejó, por qué no salieron los demás, kilómetros y qué CPR no mandó la del día.

## Cumplimientos y radiogramas

Lee de la casilla los radiogramas en Word y los cumplimientos en Excel (.xlsx y .xls) de los últimos 100 días. En Cumplimientos se consulta personal, licencias, móviles, chalecos, armas, equipos y operativos por CPR, con las diferencias entre planillas. En Vencimientos están las licencias de conducir y los chalecos vencidos o por vencer; el aviso por mail abre un borrador para revisar y enviar, la app no envía nada. De cada tipo de planilla vale la última recibida.

No guarda los Excel originales. Descarta antes de guardar los datos de familia, salud y domicilio particular, y no baja las planillas que son sobre todo eso (teléfonos, vehículos particulares, base compendiada, carpetas médicas, sanciones).

Quien conectó la casilla con una versión anterior a la 1.3.0 tiene que pegar una vez el código nuevo del lector: Ajustes, Casilla de Gmail, Actualizar el lector.

## Celular sin PC

En la primera pantalla, "Conectar desde este celular" genera una clave propia y guía la instalación del lector en la cuenta de Google. No hace falta la PC. Si hay una PC ya conectada, es más rápido escanear su código.

## Pasar la app a otro celular

En **Más, Compartir la app** (o en Ajustes): un QR para bajar la app, el QR de vinculación y, desde un celular, una copia de los datos ya leídos. La copia va cifrada con una clave que sale de la del lector: la abre solo un celular vinculado a la misma casilla. Después cada celular sigue leyendo por su cuenta desde ese punto.

## Control de los CPR

**Más, Control** cruza partes, planillas diarias, operativos, licencias y cumplimientos, y lista lo que no cierra. Cada alerta muestra sus constancias y se puede marcar para informar o aclarada. Son diferencias en lo informado, no prueban una irregularidad.

## Agenda y enviados

**Más, Agenda** toma invitaciones, reuniones y actos del texto de los mails. También se registran los cumplimientos y radiogramas que envía la propia sub coordinación. Eso necesita la versión 3 del lector de Google, y saber quién contestó las órdenes, la 4 (Ajustes, Actualizar el lector). Lo que llega como imagen o PDF no se interpreta.

## Datos personales del personal

Domicilio, grupo sanguíneo, familia, vehículos particulares y fotos se cargan solo en el teléfono donde se activan, cifrados. No van en la copia para otro teléfono salvo que se tilde, y se pueden borrar desde Ajustes. Los diagnósticos y los DNI de familiares no se guardan.

## Celular en segundo plano

La app queda en memoria y lee la casilla cada 15 minutos (de 5 a 120, en Ajustes). La notificación fija muestra si está leyendo, en espera o sin conexión, con los botones Leer ahora y Salir. Atrás en el inicio minimiza; Salir la cierra y deja de leer hasta que se abra de nuevo. Sigue después de reiniciar el teléfono o cerrarla desde recientes. En teléfonos con ahorro de batería agresivo hay que dejarla sin restricciones: Ajustes, En segundo plano, Permitir.

## Primera vez

1. Instalar y abrir en la PC. Si Windows muestra "editor desconocido": Más información, Ejecutar de todas formas.
2. Crear el usuario de la sub coordinación.
3. **Ajustes, Casilla de Gmail, Conectar la casilla:** seguir los pasos que muestra la app.
4. **Ajustes, Celulares, Vincular un celular:** escanear el código desde el teléfono, que tiene que tener PIN, patrón o huella.

Si se pierde un celular, tocar "Se perdió un celular", pegar el código nuevo en el lector y volver a vincular los demás.

## Datos

- En la PC: `%LOCALAPPDATA%\Partes Urgentes Datos`. Tiene la base, los partes originales y 30 copias diarias. Copiar esa carpeta seguido a un disco externo guardado bajo llave. Actualizar o desinstalar la app no la borra.
- En el celular: cifrados, con la clave en el almacén seguro de Android.
- Las correcciones quedan solo en el equipo donde se hacen.

## Publicar una versión

1. Subir `name` y `code` en `version.properties` y escribir `NOVEDADES.md`.
2. Push a `main`. GitHub Actions compila, prueba en Windows y en un Android emulado, y publica.

La firma del APK sale de los secretos `ANDROID_KEYSTORE_BASE64` y `ANDROID_KEYSTORE_PASSWORD`. Si se pierde esa clave, los celulares no pueden actualizarse sin desinstalar.

## Estructura

- `pc`: servidor, lector de partes, lector de Google y pantallas
- `android`: app de Android; usa las pantallas de `pc/static`. `www/lector.js` hace lo mismo que `pc/lector.py`; al cambiar uno hay que cambiar el otro y correr `pruebas/reglas.py`
- `pruebas`: pruebas automáticas con datos inventados

Componentes de terceros: Leaflet, Leaflet.markercluster, leaflet.heat, qrcode-generator, jsQR, Encode Sans, Flask, Waitress, olefile, striprtf, pystray, Pillow. Cartografía: IGN, Natural Earth, GeoNames.
