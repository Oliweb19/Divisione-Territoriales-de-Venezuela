import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({ path: path.join(process.cwd(), '.env') });

const app = express();
const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const API_BASE = 'https://apisegen.apn.gob.ve/api/v1';
const TOKEN = process.env.TOKEN_API;
const root = process.cwd();

function makeResponse(code, message, data = []) {
  return { code, message, data };
}

async function readJson(fileName) {
  const filePath = path.join(root, fileName);
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch (error) {
    return null;
  }
}

async function writeJson(fileName, value) {
  const filePath = path.join(root, fileName);
  await fs.writeFile(filePath, JSON.stringify(value, null, 2), 'utf-8');
}

async function fetchFromApi(endpoint, params = {}) {
  if (!TOKEN) {
    throw new Error('TOKEN_API no está configurado en .env');
  }

  const url = new URL(`${API_BASE}/${endpoint}`);
  url.searchParams.set('token', TOKEN);
  Object.entries(params).forEach(([key, value]) => {
    if (value != null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  });

  const response = await fetch(url.toString());
  if (!response.ok) {
    throw new Error(`API remota retornó ${response.status} ${response.statusText}`);
  }

  return await response.json();
}

async function getMunicipiosBackup(codEntidad) {
  const file = await readJson('Municipios.json');
  if (!file) return null;
  if (file.version === 2 && file.byEntidad) {
    return file.byEntidad[codEntidad] ?? null;
  }
  if (Array.isArray(file.data)) {
    return file.data;
  }
  return null;
}

async function saveMunicipiosBackup(codEntidad, response) {
  const file = await readJson('Municipios.json');
  const backup = file && file.version === 2 && file.byEntidad ? file : { version: 2, byEntidad: {}, legacy: file || null };
  backup.byEntidad[codEntidad] = Array.isArray(response.data) ? response.data : [];
  await writeJson('Municipios.json', backup);
}

async function getParroquiasBackup(codEntidad, codMunicipio) {
  const file = await readJson('Parroquias.json');
  return file?.byEntidad?.[codEntidad]?.[codMunicipio] ?? null;
}

async function saveParroquiasBackup(codEntidad, codMunicipio, response) {
  const file = (await readJson('Parroquias.json')) || { version: 1, byEntidad: {} };
  file.byEntidad[codEntidad] = file.byEntidad[codEntidad] || {};
  file.byEntidad[codEntidad][codMunicipio] = Array.isArray(response.data) ? response.data : [];
  await writeJson('Parroquias.json', file);
}

async function getComunidadesBackup(codEntidad, codMunicipio, codParroquia) {
  const file = await readJson('Comunidades.json');
  return file?.byEntidad?.[codEntidad]?.[codMunicipio]?.[codParroquia] ?? null;
}

async function saveComunidadesBackup(codEntidad, codMunicipio, codParroquia, response) {
  const file = (await readJson('Comunidades.json')) || { version: 1, byEntidad: {} };
  file.byEntidad[codEntidad] = file.byEntidad[codEntidad] || {};
  file.byEntidad[codEntidad][codMunicipio] = file.byEntidad[codEntidad][codMunicipio] || {};
  file.byEntidad[codEntidad][codMunicipio][codParroquia] = Array.isArray(response.data) ? response.data : [];
  await writeJson('Comunidades.json', file);
}

async function handleApiRequest(req, res, endpoint, params, backupHandler, backupKey) {
  try {
    const response = await fetchFromApi(endpoint, params);
    if (backupHandler) {
      await backupHandler(response);
    }
    return res.json(response);
  } catch (error) {
    const backupData = backupKey ? await backupKey() : null;
    if (backupData) {
      return res.json({ code: 200, message: 'Datos de respaldo local', data: backupData });
    }
    return res.status(500).json(makeResponse(500, error.message));
  }
}

app.use(express.static(path.join(root, 'public')));

app.get('/api/v1/listadoEntidad', async (req, res) => {
  const backup = await readJson('Estados.json');
  if (backup) {
    return res.json({ code: 200, message: 'Datos locales de Estados', data: backup.data ?? backup });
  }
  return res.status(404).json(makeResponse(404, 'No se encontró el archivo Estados.json'));
});

app.get('/api/v1/listadoMunicipio', async (req, res) => {
  const { codEntidad } = req.query;
  if (!codEntidad) {
    return res.status(400).json(makeResponse(400, 'codEntidad es requerido'));
  }

  const backupData = await getMunicipiosBackup(String(codEntidad));
  if (backupData) {
    return res.json({ code: 200, message: 'Datos locales de Municipios', data: backupData });
  }
  return res.status(404).json(makeResponse(404, `No se encontró Municipios para entidad ${codEntidad}`));
});

app.get('/api/v1/listadoParroquia', async (req, res) => {
  const { codEntidad, codMunicipio } = req.query;
  if (!codEntidad || !codMunicipio) {
    return res.status(400).json(makeResponse(400, 'codEntidad y codMunicipio son requeridos'));
  }

  const backupData = await getParroquiasBackup(String(codEntidad), String(codMunicipio));
  if (backupData) {
    return res.json({ code: 200, message: 'Datos locales de Parroquias', data: backupData });
  }
  return res.status(404).json(makeResponse(404, `No se encontró Parroquias para entidad ${codEntidad}, municipio ${codMunicipio}`));
});

app.get('/api/v1/listadoComunidad', async (req, res) => {
  const { codEntidad, codMunicipio, codParroquia } = req.query;
  if (!codEntidad || !codMunicipio || !codParroquia) {
    return res.status(400).json(makeResponse(400, 'codEntidad, codMunicipio y codParroquia son requeridos'));
  }

  const backupData = await getComunidadesBackup(String(codEntidad), String(codMunicipio), String(codParroquia));
  if (backupData) {
    return res.json({ code: 200, message: 'Datos locales de Comunidades', data: backupData });
  }
  return res.status(404).json(makeResponse(404, `No se encontró Comunidades para entidad ${codEntidad}, municipio ${codMunicipio}, parroquia ${codParroquia}`));
});

app.get('*', (req, res) => {
  res.sendFile(path.join(root, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Servidor iniciado en http://localhost:${PORT}`);
  if (!TOKEN) {
    console.warn('ATENCIÓN: TOKEN_API no se encontró en .env. La API remota no funcionará hasta configurarlo.');
  }
});
