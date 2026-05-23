# División Territorial de Venezuela

Página web para navegar Estados, Municipios, Parroquias y Comunidades usando la API de `https://apisegen.apn.gob.ve`.

## Qué incluye

- `public/index.html`: interfaz de consulta.
- `public/app.js`: lógica de carga y respaldo.
- `public/styles.css`: estilos.
- `server.js`: servidor proxy que lee el token desde `.env`, consulta la API y guarda respaldos.
- `Estados.json`, `Municipios.json`, `Parroquias.json`, `Comunidades.json`: archivos de respaldo offline.

## Uso

1. Instala dependencias:

```powershell
npm install
```

2. Asegúrate de que `.env` contenga la variable `TOKEN_API` con tu token.

3. Inicia el servidor:

```powershell
npm start
```

4. Genera todos los datos JSON de respaldo para estados, municipios, parroquias y comunidades:

```powershell
npm run fetch-all
```

5. Abre en tu navegador:

```text
http://localhost:3000
```

## Cómo funciona

- El servidor usa el token del archivo `.env` para llamar a la API remota.
- Si la API responde, guarda los datos en archivos JSON para respaldo.
- Si la API no está disponible, la página obtiene datos desde los archivos JSON locales.

## Notas

- Si el token no está configurado en `.env`, el servidor mostrará una advertencia y solo funcionará con respaldos existentes.
- Los datos de `Parroquias` y `Comunidades` se almacenan en `Parroquias.json` y `Comunidades.json` después de las primeras consultas exitosas.
