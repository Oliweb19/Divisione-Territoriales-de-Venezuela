const estadoSelect = document.getElementById('estado');
const municipioSelect = document.getElementById('municipio');
const parroquiaSelect = document.getElementById('parroquia');
const comunidadSelect = document.getElementById('comunidad');
const refreshButton = document.getElementById('refresh');
const statusElement = document.getElementById('status');
const detailsElement = document.getElementById('details');

function showStatus(message, isError = false) {
  statusElement.textContent = message;
  statusElement.classList.toggle('error', isError);
}

function resetSelect(select, placeholderText) {
  select.innerHTML = '';
  const option = document.createElement('option');
  option.value = '';
  option.textContent = placeholderText;
  select.appendChild(option);
  select.value = '';
  select.disabled = true;
}

function getFirstField(item, keys) {
  if (!item || typeof item !== 'object') {
    return '';
  }
  for (const key of keys) {
    if (key in item && item[key] != null && item[key] !== '') {
      return String(item[key]);
    }
  }
  return '';
}

function populateSelect(select, items, valueKeys, labelKeys, placeholderText) {
  resetSelect(select, placeholderText);
  if (Array.isArray(items) && items.length > 0) {
    items.forEach((item, index) => {
      const option = document.createElement('option');
      const value = getFirstField(item, valueKeys);
      const label = getFirstField(item, labelKeys) || `Item ${index + 1}`;
      option.value = value || label;
      option.textContent = label;
      select.appendChild(option);
    });
    select.disabled = false;
  } else {
    select.disabled = true;
  }
}

async function requestData(endpoint) {
  try {
    const response = await fetch(endpoint);
    if (!response.ok) {
      throw new Error(`${response.status} ${response.statusText}`);
    }
    return await response.json();
  } catch (error) {
    showStatus(`Error: ${error.message}`, true);
    return null;
  }
}

function formatSelectedDetails() {
  const estadoText = estadoSelect.selectedOptions[0]?.textContent || 'No seleccionado';
  const municipioText = municipioSelect.selectedOptions[0]?.textContent || 'No seleccionado';
  const parroquiaText = parroquiaSelect.selectedOptions[0]?.textContent || 'No seleccionado';
  const comunidadText = comunidadSelect.selectedOptions[0]?.textContent || 'No seleccionado';

  detailsElement.innerHTML = `
    <p><strong>Estado:</strong> ${estadoText}</p>
    <p><strong>Municipio:</strong> ${municipioText}</p>
    <p><strong>Parroquia:</strong> ${parroquiaText}</p>
    <p><strong>Comunidad:</strong> ${comunidadText}</p>
  `;
}

function renderCommunityList(comunidades) {
  if (!Array.isArray(comunidades) || comunidades.length === 0) {
    detailsElement.innerHTML = '<p>No hay comunidades disponibles para la parroquia seleccionada.</p>';
    return;
  }

  const listItems = comunidades
    .map(item => {
      const label = getFirstField(item, ['comunidad_ine', 'comunidad', 'nombre', 'descripcion', 'nombre_comunidad']);
      return `<li>${label || JSON.stringify(item)}</li>`;
    })
    .join('');

  detailsElement.innerHTML = `
    <p>Se encontraron <strong>${comunidades.length}</strong> comunidades.</p>
    <ul>${listItems}</ul>
  `;
}

async function loadEstados() {
  showStatus('Cargando estados...');
  const response = await requestData('/api/v1/listadoEntidad');
  if (response?.data) {
    populateSelect(estadoSelect, response.data, ['cod_entidad_ine', 'cod_entidad'], ['entidad_ine', 'entidad'], 'Seleccione un estado');
    showStatus('Estados cargados. Seleccione un estado para continuar.');
  } else {
    showStatus('No se pudieron cargar los estados.', true);
  }
}

async function loadMunicipios(codEntidad) {
  resetSelect(municipioSelect, 'Cargando municipios...');
  resetSelect(parroquiaSelect, 'Seleccione un municipio primero');
  resetSelect(comunidadSelect, 'Seleccione una parroquia primero');
  detailsElement.innerHTML = '<p>Seleccione un municipio para continuar.</p>';

  const response = await requestData(`/api/v1/listadoMunicipio?codEntidad=${encodeURIComponent(codEntidad)}`);
  if (response?.data) {
    populateSelect(municipioSelect, response.data, ['cod_municipio_ine', 'cod_municipio'], ['municipio_ine', 'municipio', 'nombre'], 'Seleccione un municipio');
    showStatus(`Municipios cargados para la entidad ${codEntidad}.`);
  } else {
    showStatus('No se pudieron cargar los municipios.', true);
  }
}

async function loadParroquias(codEntidad, codMunicipio) {
  resetSelect(parroquiaSelect, 'Cargando parroquias...');
  resetSelect(comunidadSelect, 'Seleccione una parroquia primero');
  detailsElement.innerHTML = '<p>Seleccione una parroquia para continuar.</p>';

  const response = await requestData(`/api/v1/listadoParroquia?codEntidad=${encodeURIComponent(codEntidad)}&codMunicipio=${encodeURIComponent(codMunicipio)}`);
  if (response?.data) {
    populateSelect(parroquiaSelect, response.data, ['cod_parroquia_ine', 'cod_parroquia'], ['parroquia_ine', 'parroquia', 'nombre'], 'Seleccione una parroquia');
    showStatus(`Parroquias cargadas para el municipio ${codMunicipio}.`);
  } else {
    showStatus('No se pudieron cargar las parroquias.', true);
  }
}

async function loadComunidades(codEntidad, codMunicipio, codParroquia) {
  resetSelect(comunidadSelect, 'Cargando comunidades...');
  detailsElement.innerHTML = '<p>Buscando comunidades...</p>';

  const response = await requestData(`/api/v1/listadoComunidad?codEntidad=${encodeURIComponent(codEntidad)}&codMunicipio=${encodeURIComponent(codMunicipio)}&codParroquia=${encodeURIComponent(codParroquia)}`);
  if (response?.data) {
    populateSelect(comunidadSelect, response.data, ['cod_comunidad_ine', 'cod_comunidad', 'id_comunidad_ine'], ['comunidad_ine', 'comunidad', 'nombre', 'descripcion', 'nombre_comunidad'], 'Seleccione una comunidad');
    renderCommunityList(response.data);
    showStatus(`Comunidades cargadas para la parroquia ${codParroquia}.`);
  } else {
    showStatus('No se pudieron cargar las comunidades.', true);
  }
}

estadoSelect.addEventListener('change', async () => {
  const codEntidad = estadoSelect.value;
  if (!codEntidad) {
    resetSelect(municipioSelect, 'Seleccione un estado primero');
    resetSelect(parroquiaSelect, 'Seleccione un municipio primero');
    resetSelect(comunidadSelect, 'Seleccione una parroquia primero');
    detailsElement.innerHTML = '<p>Seleccione un Estado para comenzar.</p>';
    return;
  }

  await loadMunicipios(codEntidad);
  formatSelectedDetails();
});

municipioSelect.addEventListener('change', async () => {
  const codEntidad = estadoSelect.value;
  const codMunicipio = municipioSelect.value;
  if (!codMunicipio) {
    resetSelect(parroquiaSelect, 'Seleccione un municipio primero');
    resetSelect(comunidadSelect, 'Seleccione una parroquia primero');
    detailsElement.innerHTML = '<p>Seleccione un Municipio para continuar.</p>';
    return;
  }

  await loadParroquias(codEntidad, codMunicipio);
  formatSelectedDetails();
});

parroquiaSelect.addEventListener('change', async () => {
  const codEntidad = estadoSelect.value;
  const codMunicipio = municipioSelect.value;
  const codParroquia = parroquiaSelect.value;
  if (!codParroquia) {
    resetSelect(comunidadSelect, 'Seleccione una parroquia primero');
    detailsElement.innerHTML = '<p>Seleccione una Parroquia para continuar.</p>';
    return;
  }

  await loadComunidades(codEntidad, codMunicipio, codParroquia);
  formatSelectedDetails();
});

comunidadSelect.addEventListener('change', () => {
  formatSelectedDetails();
});

refreshButton.addEventListener('click', async () => {
  const selectedEstado = estadoSelect.value;
  if (selectedEstado) {
    await loadMunicipios(selectedEstado);
    if (municipioSelect.value) {
      await loadParroquias(selectedEstado, municipioSelect.value);
      if (parroquiaSelect.value) {
        await loadComunidades(selectedEstado, municipioSelect.value, parroquiaSelect.value);
      }
    }
  } else {
    await loadEstados();
  }
});

window.addEventListener('load', async () => {
  await loadEstados();
});
