import fs from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({ path: path.join(process.cwd(), '.env') });

const API_BASE = 'https://apisegen.apn.gob.ve/api/v1';
const TOKEN = process.env.TOKEN_API;
const root = process.cwd();

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function normalizeId(item, keys) {
  if (!item || typeof item !== 'object') return '';
  for (const key of keys) {
    if (key in item && item[key] != null && item[key] !== '') {
      return String(item[key]);
    }
  }
  return '';
}

async function readJson(fileName) {
  const filePath = path.join(root, fileName);
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch {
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
  return response.json();
}

async function fetchAll() {
  if (!TOKEN) {
    console.error('ERROR: TOKEN_API no está configurado en .env');
    process.exit(1);
  }

  const states = await fetchFromApi('listadoEntidad');
  if (!states?.data || !Array.isArray(states.data)) {
    throw new Error('Respuesta de estados inválida');
  }

  console.log(`Estados encontrados: ${states.data.length}`);
  await writeJson('Estados.json', states);

  const municipiosBackup = (await readJson('Municipios.json')) || { version: 2, byEntidad: {} };
  const parroquiasBackup = (await readJson('Parroquias.json')) || { version: 1, byEntidad: {} };
  const comunidadesBackup = (await readJson('Comunidades.json')) || { version: 1, byEntidad: {} };
  const errors = [];

  for (const estado of states.data) {
    const codEntidad = normalizeId(estado, ['cod_entidad_ine', 'cod_entidad']);
    if (!codEntidad) {
      errors.push(`Estado sin código válido: ${JSON.stringify(estado)}`);
      continue;
    }

    console.log(`\n--- Estado ${codEntidad}: ${estado.entidad_ine || estado.entidad || 'SIN NOMBRE'}`);
    try {
      const municipiosResponse = await fetchFromApi('listadoMunicipio', { codEntidad });
      const municipiosData = Array.isArray(municipiosResponse.data) ? municipiosResponse.data : [];
      municipiosBackup.byEntidad[codEntidad] = municipiosData;
      await writeJson('Municipios.json', municipiosBackup);
      console.log(`Municipios guardados: ${municipiosData.length}`);

      parroquiasBackup.byEntidad[codEntidad] = parroquiasBackup.byEntidad[codEntidad] || {};
      comunidadesBackup.byEntidad[codEntidad] = comunidadesBackup.byEntidad[codEntidad] || {};

      for (const municipio of municipiosData) {
        const codMunicipio = normalizeId(municipio, ['cod_municipio_ine', 'cod_municipio']);
        if (!codMunicipio) {
          errors.push(`Municipio sin código válido en estado ${codEntidad}: ${JSON.stringify(municipio)}`);
          continue;
        }

        console.log(`  Municipio ${codMunicipio}: ${municipio.municipio_ine || municipio.municipio || municipio.nombre || 'SIN NOMBRE'}`);
        try {
          const parroquiasResponse = await fetchFromApi('listadoParroquia', { codEntidad, codMunicipio });
          const parroquiasData = Array.isArray(parroquiasResponse.data) ? parroquiasResponse.data : [];
          parroquiasBackup.byEntidad[codEntidad][codMunicipio] = parroquiasData;
          await writeJson('Parroquias.json', parroquiasBackup);
          console.log(`    Parroquias guardadas: ${parroquiasData.length}`);

          comunidadesBackup.byEntidad[codEntidad][codMunicipio] = comunidadesBackup.byEntidad[codEntidad][codMunicipio] || {};

          for (const parroquia of parroquiasData) {
            const codParroquia = normalizeId(parroquia, ['cod_parroquia_ine', 'cod_parroquia']);
            if (!codParroquia) {
              errors.push(`Parroquia sin código válido en municipio ${codMunicipio} del estado ${codEntidad}: ${JSON.stringify(parroquia)}`);
              continue;
            }

            process.stdout.write(`    Parroquia ${codParroquia}... `);
            try {
              const comunidadesResponse = await fetchFromApi('listadoComunidad', { codEntidad, codMunicipio, codParroquia });
              const comunidadesData = Array.isArray(comunidadesResponse.data) ? comunidadesResponse.data : [];
              comunidadesBackup.byEntidad[codEntidad][codMunicipio][codParroquia] = comunidadesData;
              await writeJson('Comunidades.json', comunidadesBackup);
              console.log(`guardadas ${comunidadesData.length}`);
            } catch (error) {
              console.log(`ERROR`);
              errors.push(`Error comunidad ${codEntidad}/${codMunicipio}/${codParroquia}: ${error.message}`);
            }
            await delay(150);
          }
        } catch (error) {
          errors.push(`Error parroquias ${codEntidad}/${codMunicipio}: ${error.message}`);
          console.warn(`    No se pudo cargar parroquias para municipio ${codMunicipio}: ${error.message}`);
        }
        await delay(250);
      }
    } catch (error) {
      errors.push(`Error municipios ${codEntidad}: ${error.message}`);
      console.warn(`  No se pudo cargar municipios para estado ${codEntidad}: ${error.message}`);
    }
    await delay(300);
  }

  console.log('\nDescarga completa.');
  if (errors.length > 0) {
    console.log(`Se encontraron ${errors.length} errores:`);
    errors.forEach(error => console.log(`- ${error}`));
  } else {
    console.log('No se encontraron errores.');
  }
}

fetchAll().catch(error => {
  console.error('ERROR FATAL:', error.message);
  process.exit(1);
});
