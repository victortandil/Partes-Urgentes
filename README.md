# Partes Urgentes

Registro, mapa, estadísticas y prevención a partir de los partes urgentes que llegan por mail.

**Este repositorio contiene solo el programa. No subir partes, bases de datos, claves ni datos de personas.**

## Descargar

En [la última versión](https://github.com/victortandil/Partes-Urgentes/releases/latest):

- **PC (Windows 10 u 11 de 64 bits):** `Partes-Urgentes-instalador.exe`. Se instala en una sola PC, la que lee la casilla.
- **Celular (Android 10 o posterior):** `Partes-Urgentes.apk`.

Las dos apps avisan cuando hay una versión nueva y se actualizan desde ahí.

## Primera vez en la PC

1. Instalar y abrir. Si Windows muestra "editor desconocido": Más información, Ejecutar de todas formas.
2. Crear el usuario de la sub coordinación.
3. **Ajustes, Casilla de Gmail:** poner la dirección y una contraseña de aplicación (https://myaccount.google.com/apppasswords, requiere verificación en dos pasos). La app solo lee: no marca, mueve ni borra mails.
4. **Ajustes, Celulares:** seguir los pasos de Firebase y tocar "Probar y conectar".

## Vincular un celular

En la PC, Ajustes, Celulares, "Vincular un celular". En el teléfono, "Escanear el código". El teléfono necesita tener PIN, patrón o huella. Si se pierde, tocar "Se perdió un celular" y volver a vincular los demás.

## Datos

- En la PC: `%LOCALAPPDATA%\Partes Urgentes Datos`. Tiene la base, los partes originales y 30 copias diarias. Copiar esa carpeta seguido a un disco externo guardado bajo llave. Actualizar o desinstalar la app no la borra.
- En Firebase: una copia cifrada con AES-256. La clave se crea en la PC y pasa al celular solo por el QR.
- La PC tiene que estar prendida para leer mails nuevos y recibir correcciones. Si está apagada, los celulares muestran la última copia.

## Publicar una versión

1. Subir `name` y `code` en `version.properties` y escribir `NOVEDADES.md`.
2. Push a `main`. GitHub Actions compila, prueba en Windows y en un Android emulado, y publica.

La firma del APK sale de los secretos `ANDROID_KEYSTORE_BASE64` y `ANDROID_KEYSTORE_PASSWORD`. Si se pierde esa clave, los celulares no pueden actualizarse sin desinstalar.

## Estructura

- `pc`: servidor, lector de partes, copia a Firebase y pantallas
- `android`: app de Android; usa las pantallas de `pc/static`
- `pruebas`: pruebas automáticas con datos inventados

Componentes de terceros: Leaflet, Leaflet.markercluster, leaflet.heat, qrcode-generator, jsQR, Encode Sans, Flask, Waitress, olefile, striprtf, cryptography, pystray, Pillow. Cartografía: IGN, Natural Earth, GeoNames.
