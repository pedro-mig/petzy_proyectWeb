// =====================================================================
// administrar.js: reemplazo de administrar.jsx (React+Supabase)
// Solo usa fetch + PHP + MySQL. La seguridad real está en el servidor.
// =====================================================================

const ADMIN = {
    usuario: null,
    esAdmin: false,
    esOrg: false,
};

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g,
    (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));

// Normaliza tildes para búsquedas: "vacunación" == "vacunacion"
const normTexto = (t) => String(t ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const srcImagen = (tabla, id) =>
    `api/imagen.php?tabla=${encodeURIComponent(tabla)}&id=${id}`;

const formatearFecha = (f) => {
    if (!f) return '';
    const [a, m, d] = String(f).slice(0, 10).split('-');
    return `${d}/${m}/${a}`;
};

const OPCIONES_ESPECIALIDADES = [
    { valor: 'consulta',       etiqueta: 'Consulta veterinaria' },
    { valor: 'vacunacion',     etiqueta: 'Vacunación' },
    { valor: 'cirugia',        etiqueta: 'Cirugía' },
    { valor: 'estetica',       etiqueta: 'Estética y baño' },
    { valor: 'emergencias',    etiqueta: 'Emergencias' },
    { valor: 'hospitalizacion', etiqueta: 'Hospitalización' },
];

const OPCIONES_ANIMALES = [
    { valor: 'perros', etiqueta: 'Perros' },
    { valor: 'gatos',  etiqueta: 'Gatos' },
    { valor: 'otros',  etiqueta: 'Otras especies' },
];

const etiquetaDe = (opciones, valor) =>
    opciones.find((o) => o.valor === valor)?.etiqueta ?? valor;

// -------------------- INICIALIZACIÓN --------------------

async function inicializarAdministrar() {
    const page = $('administrarPage');
    if (!page || page.dataset.inicializado === 'true') return;
    page.dataset.inicializado = 'true';

    const usuario = await obtenerSesion();
    actualizarNavbar();

    if (!usuario) {
        await exigirSesion();
        return;
    }

    ADMIN.usuario = usuario;
    ADMIN.esAdmin = usuario.rol === 'admin';
    ADMIN.esOrg   = usuario.rol === 'organizacion' || ADMIN.esAdmin;

    construirMenu();

    // Otras páginas pueden pedir abrir una sección concreta:
    //   window.seccionInicialAdmin = 'adopcion';
    const inicial = window.seccionInicialAdmin || 'perdidas';
    window.seccionInicialAdmin = null;
    mostrarSeccion(inicial);
}

function construirMenu() {
    const secciones = [
        { id: 'perdidas', titulo: ADMIN.esAdmin ? 'Mascotas perdidas' : 'Mis mascotas perdidas' },
        // Todos los usuarios pueden publicar y administrar sus adopciones.
        { id: 'adopcion', titulo: ADMIN.esAdmin ? 'Animales en adopción' : 'Mis adopciones' },
    ];

    if (ADMIN.esOrg) {
        secciones.push({ id: 'productos', titulo: 'Productos' });
    }

    if (ADMIN.esAdmin) {
        secciones.push({ id: 'solicitudes', titulo: 'Solicitudes' });
    } else if (ADMIN.esOrg) {
        secciones.push({ id: 'organizacion', titulo: 'Mi organización' });
    } else {
        secciones.push({ id: 'solicitud', titulo: 'Soy veterinaria o refugio' });
    }

    $('adminMenu').innerHTML = secciones.map((s) => `
        <button type="button" class="nav-link text-start" data-seccion="${s.id}">
            ${esc(s.titulo)}
        </button>
    `).join('');

    $('adminMenu').querySelectorAll('button').forEach((b) => {
        b.addEventListener('click', () => mostrarSeccion(b.dataset.seccion));
    });
}

function mostrarSeccion(id) {
    $('adminMenu').querySelectorAll('button').forEach((b) => {
        const activo = b.dataset.seccion === id;
        b.classList.toggle('active', activo);
        b.style.background = activo ? '#3F6655' : '';
        b.style.color = activo ? '' : '#26332D';
    });

    const cont = $('adminContenido');
    cont.innerHTML = '<p class="text-muted">Cargando...</p>';

    const map = {
        perdidas:     () => renderPerdidas(cont),
        adopcion:     () => renderAdopcion(cont),
        productos:    () => renderProductos(cont),
        organizacion: () => renderOrganizacion(cont),
        solicitud:    () => renderSolicitud(cont),
        solicitudes:  () => renderSolicitudes(cont),
    };
    (map[id] || map.perdidas)();
}

// -------------------- HELPERS --------------------

function alerta(cont, tipo, texto) {
    const div = document.createElement('div');
    div.className = `alert alert-${tipo}`;
    div.textContent = texto;
    cont.prepend(div);
    setTimeout(() => div.remove(), 4000);
}

function abrirModal(html) {
    const wrapper = document.createElement('div');
    wrapper.innerHTML = html.trim();
    const modalEl = wrapper.firstElementChild;
    document.body.appendChild(modalEl);

    const modal = new bootstrap.Modal(modalEl);
    modal.show();
    modalEl.addEventListener('hidden.bs.modal', () => modalEl.remove());

    return { modal, el: modalEl };
}

function formDataDe(form) {
    const fd = new FormData(form);
    form.querySelectorAll('input[type=checkbox]:checked').forEach((c) => {
        if (!fd.has(c.name) || c.name.endsWith('[]')) fd.append(c.name, c.value);
    });
    return fd;
}

// -------------------- BUSCADOR REUTILIZABLE --------------------
// Devuelve el HTML del bloque de buscador. Cada sección lo inserta en su
// propio contenedor con sus propias IDs (prefijo distinto).
function htmlBuscador({ prefijo, placeholder, filtroLabel, filtroOpciones }) {
    return `
        <div class="row g-2 mb-3">
            <div class="col-12 col-md-6">
                <div class="input-group">
                    <span class="input-group-text bg-white">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none"
                             stroke="currentColor" stroke-width="2"
                             stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <circle cx="11" cy="11" r="6.5"/>
                            <path d="M16 16l4.5 4.5"/>
                        </svg>
                    </span>
                    <input id="${prefijo}Buscador" type="search" class="form-control"
                           placeholder="${esc(placeholder)}" autocomplete="off">
                    <button type="button" id="${prefijo}Borrar"
                            class="btn btn-outline-secondary d-none"
                            aria-label="Borrar búsqueda">×</button>
                </div>
            </div>
            <div class="col-12 col-md-4">
                <label class="visually-hidden" for="${prefijo}Filtro">${esc(filtroLabel)}</label>
                <select id="${prefijo}Filtro" class="form-select">
                    ${filtroOpciones.map((o) =>
                        `<option value="${esc(o.valor)}">${esc(o.etiqueta)}</option>`
                    ).join('')}
                </select>
            </div>
            <div class="col-12 col-md-2 d-flex align-items-center">
                <span id="${prefijo}Contador"
                      class="small text-body-secondary"
                      role="status" aria-live="polite"></span>
            </div>
        </div>
    `;
}

// -------------------- MASCOTAS PERDIDAS --------------------

async function renderPerdidas(cont) {
    let datos;
    try {
        datos = await llamarApi('api/mascotas_perdidas.php', { accion: 'listar' });
    } catch (e) {
        cont.innerHTML = `<div class="alert alert-danger">${esc(e.message)}</div>`;
        return;
    }

    const mascotas = datos.mascotas;
    const filtro = { texto: '', estado: 'todas' };

    cont.innerHTML = `
        <div class="d-flex justify-content-between align-items-center mb-4">
            <h1 class="h4 fw-bold mb-0">
                ${ADMIN.esAdmin ? 'Mascotas perdidas (todas)' : 'Mis mascotas perdidas'}
            </h1>
            <button class="btn btn-accion btn-sm" id="btnNuevaPerdida">+ Reportar pérdida</button>
        </div>

        <div class="row g-2 g-md-3 mb-4">
            <div class="col-4"><div class="card border-0 p-2 p-md-3" style="background:#f8d7da">
                <small>Perdidas</small>
                <p class="h3 mb-0">${mascotas.filter(m => !Number(m.encontrada)).length}</p>
            </div></div>
            <div class="col-4"><div class="card border-0 p-2 p-md-3" style="background:#d5eddf">
                <small>Encontradas</small>
                <p class="h3 mb-0">${mascotas.filter(m => Number(m.encontrada)).length}</p>
            </div></div>
            <div class="col-4"><div class="card border-0 p-2 p-md-3" style="background:#dce3eb">
                <small>Total</small>
                <p class="h3 mb-0">${mascotas.length}</p>
            </div></div>
        </div>

        <div class="card shadow-sm"><div class="card-body">
            ${htmlBuscador({
                prefijo: 'perdidas',
                placeholder: 'Buscar por nombre, tipo o raza',
                filtroLabel: 'Estado',
                filtroOpciones: [
                    { valor: 'todas',       etiqueta: 'Todos los estados' },
                    { valor: 'perdidas',    etiqueta: 'Solo perdidas' },
                    { valor: 'encontradas', etiqueta: 'Solo encontradas' },
                ],
            })}
            <div id="perdidasTabla"></div>
        </div></div>
    `;

    const inputBuscar = cont.querySelector('#perdidasBuscador');
    const btnBorrar   = cont.querySelector('#perdidasBorrar');
    const selFiltro   = cont.querySelector('#perdidasFiltro');
    const contador    = cont.querySelector('#perdidasContador');
    const contTabla   = cont.querySelector('#perdidasTabla');

    function filtradas() {
        const term = normTexto(filtro.texto.trim());
        return mascotas.filter((m) => {
            const coincideTexto = !term || [m.nombre, m.tipo, m.raza]
                .some((c) => normTexto(c).includes(term));
            const coincideEstado =
                filtro.estado === 'todas'
                || (filtro.estado === 'perdidas'    && !Number(m.encontrada))
                || (filtro.estado === 'encontradas' &&  Number(m.encontrada));
            return coincideTexto && coincideEstado;
        });
    }

    function pintarTabla() {
        const lista = filtradas();

        btnBorrar.classList.toggle('d-none', filtro.texto === '');
        contador.textContent = (filtro.texto || filtro.estado !== 'todas')
            ? `${lista.length} de ${mascotas.length}`
            : `${mascotas.length} ${mascotas.length === 1 ? 'aviso' : 'avisos'}`;

        if (mascotas.length === 0) {
            contTabla.innerHTML = '<p class="text-muted mb-0">Aún no hay avisos.</p>';
            return;
        }
        if (lista.length === 0) {
            contTabla.innerHTML = `
                <div class="text-center py-4">
                    <p class="h6 mb-1">Sin resultados</p>
                    <p class="text-body-secondary small mb-2">
                        No encontramos avisos que coincidan con tu búsqueda.
                    </p>
                    <button type="button" id="perdidasLimpiar"
                            class="btn btn-sm btn-outline-success">Quitar filtros</button>
                </div>`;
            contTabla.querySelector('#perdidasLimpiar')
                ?.addEventListener('click', limpiarFiltros);
            return;
        }

        contTabla.innerHTML = `
            <div class="table-responsive">
                <table class="table table-hover table-striped align-middle text-nowrap mb-0">
                    <thead class="table-dark"><tr>
                        <th>Foto</th><th>Nombre</th><th>Tipo</th><th>Raza</th>
                        <th>Fecha</th><th>Estado</th><th>Acciones</th>
                    </tr></thead>
                    <tbody>
                    ${lista.map(m => `
                        <tr>
                            <td>${m.imagen_mime ? `<img src="${srcImagen('mascotas_perdidas', m.id)}" width="50" height="50" style="object-fit:cover;border-radius:8px" alt="">` : '—'}</td>
                            <td>${esc(m.nombre)}</td>
                            <td>${esc(m.tipo)}</td>
                            <td>${esc(m.raza)}</td>
                            <td>${formatearFecha(m.fecha_perdida)}</td>
                            <td><span class="badge ${Number(m.encontrada) ? 'bg-success' : 'bg-danger'}">${Number(m.encontrada) ? 'Encontrada' : 'Perdida'}</span></td>
                            <td>
                                <button class="btn btn-sm btn-outline-primary me-1" data-accion="editar" data-id="${m.id}">Editar</button>
                                <button class="btn btn-sm btn-outline-success me-1" data-accion="alternar" data-id="${m.id}">${Number(m.encontrada) ? 'Reactivar' : 'Encontrada'}</button>
                                <button class="btn btn-sm btn-outline-danger" data-accion="eliminar" data-id="${m.id}">Eliminar</button>
                            </td>
                        </tr>
                    `).join('')}
                    </tbody>
                </table>
            </div>`;
    }

    function limpiarFiltros() {
        filtro.texto = '';
        filtro.estado = 'todas';
        inputBuscar.value = '';
        selFiltro.value = 'todas';
        pintarTabla();
        inputBuscar.focus();
    }

    inputBuscar.addEventListener('input', (e) => { filtro.texto = e.target.value; pintarTabla(); });
    btnBorrar.addEventListener('click', () => {
        filtro.texto = ''; inputBuscar.value = '';
        pintarTabla(); inputBuscar.focus();
    });
    selFiltro.addEventListener('change', (e) => { filtro.estado = e.target.value; pintarTabla(); });

    // Delegación de acciones (persiste entre repintados)
    contTabla.addEventListener('click', async (e) => {
        const b = e.target.closest('button[data-accion]');
        if (!b) return;
        const id = Number(b.dataset.id);
        const accion = b.dataset.accion;
        if (accion === 'editar') {
            const m = mascotas.find(x => Number(x.id) === id);
            abrirFormPerdida(m, () => renderPerdidas(cont));
        } else if (accion === 'alternar') {
            try { await llamarApi('api/mascotas_perdidas.php', { accion: 'alternar_encontrada', id }); renderPerdidas(cont); }
            catch (err) { alerta(cont, 'danger', err.message); }
        } else if (accion === 'eliminar') {
            if (!confirm('¿Eliminar el aviso?')) return;
            try { await llamarApi('api/mascotas_perdidas.php', { accion: 'eliminar', id }); renderPerdidas(cont); }
            catch (err) { alerta(cont, 'danger', err.message); }
        }
    });

    cont.querySelector('#btnNuevaPerdida').addEventListener('click',
        () => abrirFormPerdida(null, () => renderPerdidas(cont)));

    pintarTabla();
}

function abrirFormPerdida(mascota, alGuardar) {
    const esEdicion = !!mascota;
    const m = mascota || {
        nombre: '', tipo: 'Perro', raza: '', sexo: 'Macho',
        fecha_perdida: '', contacto: '', descripcion: '',
        latitud: 20.5888, longitud: -89.0,
    };

    const hoy = new Date();
    const fechaMax = `${hoy.getFullYear()}-${String(hoy.getMonth()+1).padStart(2,'0')}-${String(hoy.getDate()).padStart(2,'0')}`;

    const { el } = abrirModal(`
        <div class="modal fade" tabindex="-1">
          <div class="modal-dialog modal-lg modal-dialog-scrollable">
            <form class="modal-content">
              <div class="modal-header">
                <h5 class="modal-title">${esEdicion ? 'Editar' : 'Reportar'} pérdida</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
              </div>
              <div class="modal-body">
                <div class="row g-3">
                  <div class="col-md-6">
                    <label class="form-label">Nombre</label>
                    <input class="form-control" name="nombre" value="${esc(m.nombre)}" required>
                  </div>
                  <div class="col-md-3">
                    <label class="form-label">Tipo</label>
                    <select class="form-select" name="tipo">
                      ${['Perro','Gato','Otro'].map(x => `<option ${m.tipo === x ? 'selected' : ''}>${x}</option>`).join('')}
                    </select>
                  </div>
                  <div class="col-md-3">
                    <label class="form-label">Sexo</label>
                    <select class="form-select" name="sexo">
                      ${['Macho','Hembra'].map(x => `<option ${m.sexo === x ? 'selected' : ''}>${x}</option>`).join('')}
                    </select>
                  </div>
                  <div class="col-md-6">
                    <label class="form-label">Raza</label>
                    <input class="form-control" name="raza" value="${esc(m.raza)}" required>
                  </div>
                  <div class="col-md-3">
                    <label class="form-label">Fecha pérdida</label>
                    <input type="date" class="form-control" name="fecha_perdida" value="${esc(m.fecha_perdida)}" max="${fechaMax}" required>
                  </div>
                  <div class="col-md-3">
                    <label class="form-label">Contacto</label>
                    <input type="tel" class="form-control" name="contacto" value="${esc(m.contacto)}" maxlength="10" required>
                  </div>
                  <div class="col-12">
                    <label class="form-label">Descripción</label>
                    <textarea class="form-control" rows="3" name="descripcion" required>${esc(m.descripcion)}</textarea>
                  </div>

                  <div class="col-12">
                    <label class="form-label">Última ubicación</label>
                    <p class="text-muted small mb-2">
                      Haz clic en el mapa o arrastra el marcador para moverla.
                    </p>
                    <div id="mapaPerdida" style="height:280px;width:100%;border-radius:8px"></div>

                    <input type="hidden" name="latitud"  value="${m.latitud}">
                    <input type="hidden" name="longitud" value="${m.longitud}">
                  </div>

                  <div class="col-12">
                    <label class="form-label">Foto ${esEdicion ? '(opcional)' : ''}</label>
                    <input type="file" accept="image/*" class="form-control" name="imagen" ${esEdicion ? '' : 'required'}>
                  </div>
                </div>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancelar</button>
                <button type="submit" class="btn btn-accion">Guardar</button>
              </div>
            </form>
          </div>
        </div>
    `);

    const form = el.querySelector('form');
    const inputLat = form.elements['latitud'];
    const inputLng = form.elements['longitud'];

    let mapa = null;
    let marcador = null;

    if (typeof L === 'undefined') {
        const div = el.querySelector('#mapaPerdida');
        if (div) {
            const aviso = document.createElement('div');
            aviso.className = 'alert alert-warning';
            aviso.textContent = 'Leaflet no está cargado. Agrega el <script> de Leaflet a index.html.';
            div.replaceWith(aviso);
        }
    } else {
        const icono = L.icon({
            iconUrl:       'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
            iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
            shadowUrl:     'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
            iconSize:      [25, 41],
            iconAnchor:    [12, 41],
        });

        const crearMapa = () => {
            if (mapa) return;
            const contenedor = el.querySelector('#mapaPerdida');
            if (!contenedor) return;

            const lat = Number(inputLat.value) || 20.5888;
            const lng = Number(inputLng.value) || -89.0;

            mapa = L.map(contenedor).setView([lat, lng], 15);

            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
            }).addTo(mapa);

            marcador = L.marker([lat, lng], { icon: icono, draggable: true }).addTo(mapa);

            mapa.on('click', (e) => {
                marcador.setLatLng(e.latlng);
                inputLat.value = e.latlng.lat;
                inputLng.value = e.latlng.lng;
            });

            marcador.on('dragend', () => {
                const p = marcador.getLatLng();
                inputLat.value = p.lat;
                inputLng.value = p.lng;
            });
        };

        el.addEventListener('shown.bs.modal', () => {
            crearMapa();
            setTimeout(() => mapa && mapa.invalidateSize(), 250);
        });

        setTimeout(() => {
            crearMapa();
            if (mapa) mapa.invalidateSize();
        }, 300);
    }

    el.addEventListener('hidden.bs.modal', () => {
        if (mapa) { mapa.remove(); mapa = null; marcador = null; }
    });

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        if (!inputLat.value || !inputLng.value) {
            alert('Haz clic en el mapa para indicar la ubicación.');
            return;
        }

        const fd = new FormData(form);
        fd.set('accion', esEdicion ? 'actualizar' : 'crear');
        if (esEdicion) fd.set('id', mascota.id);

        const btn = form.querySelector('button[type=submit]');
        btn.disabled = true; btn.textContent = 'Guardando...';

        try {
            await llamarApi('api/mascotas_perdidas.php', fd);
            bootstrap.Modal.getInstance(el).hide();
            alGuardar();
        } catch (err) {
            alert(err.message);
            btn.disabled = false; btn.textContent = 'Guardar';
        }
    });
}

// -------------------- ADOPCIONES --------------------

async function renderAdopcion(cont) {
    let datos;
    try {
        datos = await llamarApi('api/adopciones.php', { accion: 'listar' });
    } catch (e) {
        cont.innerHTML = `<div class="alert alert-danger">${esc(e.message)}</div>`;
        return;
    }

    const animales = datos.animales;
    const cuenta = (estado) => animales.filter(a => a.estado === estado).length;
    const filtro = { texto: '', estado: 'todos' };

    cont.innerHTML = `
        <div class="d-flex justify-content-between align-items-center mb-4">
            <h1 class="h4 fw-bold mb-0">${ADMIN.esAdmin ? 'Animales en adopción' : 'Mis adopciones'}</h1>
            <button class="btn btn-accion btn-sm" id="btnNuevoAnimal">+ Publicar animal</button>
        </div>

        <div class="row g-2 g-md-3 mb-4">
            <div class="col-4"><div class="card border-0 p-2 p-md-3" style="background:#d5eddf"><small>Disponibles</small><p class="h3 mb-0">${cuenta('Disponible')}</p></div></div>
            <div class="col-4"><div class="card border-0 p-2 p-md-3" style="background:#fff0c2"><small>En proceso</small><p class="h3 mb-0">${cuenta('En proceso')}</p></div></div>
            <div class="col-4"><div class="card border-0 p-2 p-md-3" style="background:#dce3eb"><small>Adoptados</small><p class="h3 mb-0">${cuenta('Adoptado')}</p></div></div>
        </div>

        <div class="card shadow-sm"><div class="card-body">
            ${htmlBuscador({
                prefijo: 'adopcion',
                placeholder: 'Buscar por nombre, especie o raza',
                filtroLabel: 'Estado',
                filtroOpciones: [
                    { valor: 'todos',      etiqueta: 'Todos los estados' },
                    { valor: 'Disponible', etiqueta: 'Disponibles' },
                    { valor: 'En proceso', etiqueta: 'En proceso' },
                    { valor: 'Adoptado',   etiqueta: 'Adoptados' },
                ],
            })}
            <div id="adopcionTabla"></div>
        </div></div>
    `;

    const inputBuscar = cont.querySelector('#adopcionBuscador');
    const btnBorrar   = cont.querySelector('#adopcionBorrar');
    const selFiltro   = cont.querySelector('#adopcionFiltro');
    const contador    = cont.querySelector('#adopcionContador');
    const contTabla   = cont.querySelector('#adopcionTabla');

    function filtrados() {
        const term = normTexto(filtro.texto.trim());
        return animales.filter((a) => {
            const coincideTexto = !term || [a.nombre, a.especie, a.raza]
                .some((c) => normTexto(c).includes(term));
            const coincideEstado = filtro.estado === 'todos' || a.estado === filtro.estado;
            return coincideTexto && coincideEstado;
        });
    }

    function pintarTabla() {
        const lista = filtrados();

        btnBorrar.classList.toggle('d-none', filtro.texto === '');
        contador.textContent = (filtro.texto || filtro.estado !== 'todos')
            ? `${lista.length} de ${animales.length}`
            : `${animales.length} ${animales.length === 1 ? 'animal' : 'animales'}`;

        if (animales.length === 0) {
            contTabla.innerHTML = '<p class="text-muted mb-0">Aún no has publicado animales. Usa «+ Publicar animal» para empezar.</p>';
            return;
        }
        if (lista.length === 0) {
            contTabla.innerHTML = `
                <div class="text-center py-4">
                    <p class="h6 mb-1">Sin resultados</p>
                    <p class="text-body-secondary small mb-2">
                        No encontramos animales que coincidan con tu búsqueda.
                    </p>
                    <button type="button" id="adopcionLimpiar"
                            class="btn btn-sm btn-outline-success">Quitar filtros</button>
                </div>`;
            contTabla.querySelector('#adopcionLimpiar')
                ?.addEventListener('click', limpiarFiltros);
            return;
        }

        contTabla.innerHTML = `
            <div class="table-responsive">
                <table class="table table-hover align-middle text-nowrap mb-0">
                    <thead class="table-dark"><tr>
                        <th>Foto</th><th>Nombre</th><th>Especie</th><th>Raza</th>
                        <th>Edad</th><th>Sexo</th><th>Tamaño</th><th>Estado</th><th>Acciones</th>
                    </tr></thead>
                    <tbody>
                    ${lista.map(a => `
                        <tr>
                            <td>${a.imagen_mime ? `<img src="${srcImagen('animales_adopcion', a.id)}" width="50" height="50" style="object-fit:cover;border-radius:8px" alt="">` : '—'}</td>
                            <td>${esc(a.nombre)}</td>
                            <td>${esc(a.especie)}</td>
                            <td>${esc(a.raza)}</td>
                            <td>${esc(a.edad)}</td>
                            <td>${esc(a.sexo)}</td>
                            <td>${esc(a.tamano)}</td>
                            <td>
                                <select class="form-select form-select-sm" data-estado-id="${a.id}">
                                    ${['Disponible','En proceso','Adoptado'].map(e => `<option ${a.estado === e ? 'selected' : ''}>${e}</option>`).join('')}
                                </select>
                            </td>
                            <td>
                                <button class="btn btn-sm btn-outline-primary me-1" data-editar="${a.id}">Editar</button>
                                <button class="btn btn-sm btn-outline-danger" data-eliminar="${a.id}">Eliminar</button>
                            </td>
                        </tr>
                    `).join('')}
                    </tbody>
                </table>
            </div>`;
    }

    function limpiarFiltros() {
        filtro.texto = '';
        filtro.estado = 'todos';
        inputBuscar.value = '';
        selFiltro.value = 'todos';
        pintarTabla();
        inputBuscar.focus();
    }

    inputBuscar.addEventListener('input', (e) => { filtro.texto = e.target.value; pintarTabla(); });
    btnBorrar.addEventListener('click', () => {
        filtro.texto = ''; inputBuscar.value = '';
        pintarTabla(); inputBuscar.focus();
    });
    selFiltro.addEventListener('change', (e) => { filtro.estado = e.target.value; pintarTabla(); });

    // Delegación para acciones de fila (persiste entre repintados)
    contTabla.addEventListener('click', async (e) => {
        const editar = e.target.closest('[data-editar]');
        if (editar) {
            const a = animales.find(x => String(x.id) === editar.dataset.editar);
            abrirFormAnimal(a, () => renderAdopcion(cont));
            return;
        }
        const eliminar = e.target.closest('[data-eliminar]');
        if (eliminar) {
            if (!confirm('¿Eliminar el animal?')) return;
            try { await llamarApi('api/adopciones.php', { accion: 'eliminar', id: eliminar.dataset.eliminar }); renderAdopcion(cont); }
            catch (err) { alerta(cont, 'danger', err.message); }
        }
    });

    contTabla.addEventListener('change', async (e) => {
        const sel = e.target.closest('[data-estado-id]');
        if (!sel) return;
        try { await llamarApi('api/adopciones.php', { accion: 'cambiar_estado', id: sel.dataset.estadoId, estado: sel.value }); }
        catch (err) { alerta(cont, 'danger', err.message); }
    });

    cont.querySelector('#btnNuevoAnimal').addEventListener('click',
        () => abrirFormAnimal(null, () => renderAdopcion(cont)));

    pintarTabla();
}

function abrirFormAnimal(animal, alGuardar) {
    const esEdicion = !!animal;
    const a = animal || {
        nombre: '', especie: 'Perro', raza: '', edad: '',
        sexo: 'Macho', tamano: 'Mediano', ubicacion: '', descripcion: '',
    };

    const { el } = abrirModal(`
        <div class="modal fade" tabindex="-1">
          <div class="modal-dialog modal-lg">
            <form class="modal-content">
              <div class="modal-header">
                <h5 class="modal-title">${esEdicion ? 'Editar' : 'Publicar'} animal</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
              </div>
              <div class="modal-body">
                <div class="row g-3">
                  <div class="col-md-4"><label class="form-label">Nombre</label><input class="form-control" name="nombre" value="${esc(a.nombre)}" required></div>
                  <div class="col-md-4"><label class="form-label">Especie</label>
                    <select class="form-select" name="especie">
                      ${['Perro','Gato','Otro'].map(x => `<option ${a.especie === x ? 'selected' : ''}>${x}</option>`).join('')}
                    </select>
                  </div>
                  <div class="col-md-4"><label class="form-label">Raza</label><input class="form-control" name="raza" value="${esc(a.raza)}"></div>
                  <div class="col-md-3"><label class="form-label">Edad</label><input class="form-control" name="edad" value="${esc(a.edad)}"></div>
                  <div class="col-md-3"><label class="form-label">Sexo</label>
                    <select class="form-select" name="sexo">
                      ${['Macho','Hembra'].map(x => `<option ${a.sexo === x ? 'selected' : ''}>${x}</option>`).join('')}
                    </select>
                  </div>
                  <div class="col-md-3"><label class="form-label">Tamaño</label>
                    <select class="form-select" name="tamano">
                      ${['Pequeño','Mediano','Grande'].map(x => `<option ${a.tamano === x ? 'selected' : ''}>${x}</option>`).join('')}
                    </select>
                  </div>
                  <div class="col-md-3"><label class="form-label">Ubicación</label><input class="form-control" name="ubicacion" value="${esc(a.ubicacion)}"></div>
                  <div class="col-12"><label class="form-label">Descripción</label><textarea class="form-control" rows="3" name="descripcion">${esc(a.descripcion)}</textarea></div>
                  <div class="col-12"><label class="form-label">Foto ${esEdicion ? '(opcional)' : ''}</label><input type="file" accept="image/*" class="form-control" name="imagen"></div>
                </div>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancelar</button>
                <button type="submit" class="btn btn-accion">Guardar</button>
              </div>
            </form>
          </div>
        </div>
    `);

    el.querySelector('form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = formDataDe(e.target);
        fd.append('accion', esEdicion ? 'actualizar' : 'crear');
        if (esEdicion) fd.append('id', animal.id);

        const btn = e.target.querySelector('button[type=submit]');
        btn.disabled = true; btn.textContent = 'Guardando...';

        try {
            await llamarApi('api/adopciones.php', fd);
            bootstrap.Modal.getInstance(el).hide();
            alGuardar();
        } catch (err) {
            alert(err.message);
            btn.disabled = false; btn.textContent = 'Guardar';
        }
    });
}

// -------------------- PRODUCTOS --------------------

const CATEGORIAS = {
    Alimentos:       ['Perro', 'Gato'],
    Cuidado:         ['Higiene', 'Salud'],
    Material:        ['Correas y collares', 'Camas y casas'],
    Entretenimiento: ['Juguetes perro', 'Juguetes gato'],
};

async function renderProductos(cont) {
    let datos;
    try {
        datos = await llamarApi('api/productos.php', { accion: 'listar' });
    } catch (e) {
        cont.innerHTML = `<div class="alert alert-danger">${esc(e.message)}</div>`;
        return;
    }

    const productos = datos.productos;
    const filtro = { texto: '', categoria: '' };

    cont.innerHTML = `
        <div class="d-flex justify-content-between align-items-center mb-4">
            <h1 class="h4 fw-bold mb-0">Productos</h1>
            <button class="btn btn-accion btn-sm" id="btnNuevoProd">+ Publicar producto</button>
        </div>

        <div class="card shadow-sm"><div class="card-body">
            ${htmlBuscador({
                prefijo: 'prod',
                placeholder: 'Buscar por nombre, categoría o subcategoría',
                filtroLabel: 'Categoría',
                filtroOpciones: [
                    { valor: '', etiqueta: 'Todas las categorías' },
                    ...Object.keys(CATEGORIAS).map((c) => ({ valor: c, etiqueta: c })),
                ],
            })}
            <div id="prodTabla"></div>
        </div></div>
    `;

    const inputBuscar = cont.querySelector('#prodBuscador');
    const btnBorrar   = cont.querySelector('#prodBorrar');
    const selFiltro   = cont.querySelector('#prodFiltro');
    const contador    = cont.querySelector('#prodContador');
    const contTabla   = cont.querySelector('#prodTabla');

    function filtrados() {
        const term = normTexto(filtro.texto.trim());
        return productos.filter((p) => {
            const coincideTexto = !term || [p.nombre, p.categoria, p.subcategoria]
                .some((c) => normTexto(c).includes(term));
            const coincideCat = !filtro.categoria || p.categoria === filtro.categoria;
            return coincideTexto && coincideCat;
        });
    }

    function pintarTabla() {
        const lista = filtrados();

        btnBorrar.classList.toggle('d-none', filtro.texto === '');
        contador.textContent = (filtro.texto || filtro.categoria)
            ? `${lista.length} de ${productos.length}`
            : `${productos.length} ${productos.length === 1 ? 'producto' : 'productos'}`;

        if (productos.length === 0) {
            contTabla.innerHTML = '<p class="text-muted mb-0">Aún no hay productos.</p>';
            return;
        }
        if (lista.length === 0) {
            contTabla.innerHTML = `
                <div class="text-center py-4">
                    <p class="h6 mb-1">Sin resultados</p>
                    <p class="text-body-secondary small mb-2">
                        No encontramos productos que coincidan con tu búsqueda.
                    </p>
                    <button type="button" id="prodLimpiar"
                            class="btn btn-sm btn-outline-success">Quitar filtros</button>
                </div>`;
            contTabla.querySelector('#prodLimpiar')
                ?.addEventListener('click', limpiarFiltros);
            return;
        }

        contTabla.innerHTML = `
            <div class="table-responsive">
                <table class="table table-hover align-middle text-nowrap mb-0">
                    <thead class="table-dark"><tr>
                        <th>Imagen</th><th>Nombre</th><th>Categoría</th><th>Subcategoría</th>
                        <th>Precio</th><th>Existencias</th><th>Acciones</th>
                    </tr></thead>
                    <tbody>
                    ${lista.map(p => `
                        <tr>
                            <td>${p.imagen_mime ? `<img src="${srcImagen('productos', p.id)}" width="50" height="50" style="object-fit:cover;border-radius:8px" alt="">` : '—'}</td>
                            <td>${esc(p.nombre)}</td>
                            <td>${esc(p.categoria)}</td>
                            <td>${esc(p.subcategoria)}</td>
                            <td>$${Number(p.precio).toFixed(2)}</td>
                            <td>${Number(p.existencias) < 1
                                ? '<span class="badge text-bg-secondary">Agotado</span>'
                                : Number(p.existencias) <= 5
                                    ? `<span class="badge text-bg-warning">${p.existencias}</span>`
                                    : p.existencias}</td>
                            <td>
                                <button class="btn btn-sm btn-outline-success me-1" data-reponer="${p.id}">Reponer</button>
                                <button class="btn btn-sm btn-outline-primary me-1" data-editar="${p.id}">Editar</button>
                                <button class="btn btn-sm btn-outline-danger" data-eliminar="${p.id}">Eliminar</button>
                            </td>
                        </tr>
                    `).join('')}
                    </tbody>
                </table>
            </div>`;
    }

    function limpiarFiltros() {
        filtro.texto = '';
        filtro.categoria = '';
        inputBuscar.value = '';
        selFiltro.value = '';
        pintarTabla();
        inputBuscar.focus();
    }

    inputBuscar.addEventListener('input', (e) => { filtro.texto = e.target.value; pintarTabla(); });
    btnBorrar.addEventListener('click', () => {
        filtro.texto = ''; inputBuscar.value = '';
        pintarTabla(); inputBuscar.focus();
    });
    selFiltro.addEventListener('change', (e) => { filtro.categoria = e.target.value; pintarTabla(); });

    // Delegación de acciones (persiste entre repintados)
    contTabla.addEventListener('click', async (e) => {
        const editar = e.target.closest('[data-editar]');
        if (editar) {
            const p = productos.find(x => String(x.id) === editar.dataset.editar);
            abrirFormProducto(p, () => renderProductos(cont));
            return;
        }
        const reponer = e.target.closest('[data-reponer]');
        if (reponer) {
            const p = productos.find(x => String(x.id) === reponer.dataset.reponer);
            abrirReponer(p, () => renderProductos(cont));
            return;
        }
        const eliminar = e.target.closest('[data-eliminar]');
        if (eliminar) {
            if (!confirm('¿Eliminar producto?')) return;
            try { await llamarApi('api/productos.php', { accion: 'eliminar', id: eliminar.dataset.eliminar }); renderProductos(cont); }
            catch (err) { alerta(cont, 'danger', err.message); }
        }
    });

    cont.querySelector('#btnNuevoProd').addEventListener('click',
        () => abrirFormProducto(null, () => renderProductos(cont)));

    pintarTabla();
}

function abrirFormProducto(prod, alGuardar) {
    const esEdicion = !!prod;
    const p = prod || { nombre: '', categoria: '', subcategoria: '', precio: '', existencias: 0 };

    const { el } = abrirModal(`
        <div class="modal fade" tabindex="-1">
          <div class="modal-dialog modal-lg">
            <form class="modal-content">
              <div class="modal-header">
                <h5 class="modal-title">${esEdicion ? 'Editar' : 'Publicar'} producto</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
              </div>
              <div class="modal-body">
                <div class="row g-3">
                  <div class="col-md-6"><label class="form-label">Nombre</label><input class="form-control" name="nombre" value="${esc(p.nombre)}" required></div>
                  <div class="col-md-6"><label class="form-label">Precio (MXN)</label><input type="number" step="0.01" min="0" class="form-control" name="precio" value="${p.precio}" required></div>
                  <div class="col-md-6"><label class="form-label">Categoría</label>
                    <select class="form-select" name="categoria" id="prodCat" required>
                      <option value="">Selecciona</option>
                      ${Object.keys(CATEGORIAS).map(c => `<option ${p.categoria === c ? 'selected' : ''}>${c}</option>`).join('')}
                    </select>
                  </div>
                  <div class="col-md-6"><label class="form-label">Subcategoría</label>
                    <select class="form-select" name="subcategoria" id="prodSub" required></select>
                  </div>
                  ${!esEdicion ? `<div class="col-md-6"><label class="form-label">Existencias iniciales</label><input type="number" min="0" class="form-control" name="existencias" value="0" required></div>` : ''}
                  <div class="col-12"><label class="form-label">Imagen ${esEdicion ? '(opcional)' : ''}</label><input type="file" accept="image/*" class="form-control" name="imagen"></div>
                  ${esEdicion ? `<div class="col-12"><small class="text-muted">Existencias actuales: <strong>${p.existencias}</strong>. Para cambiarlas usa el botón "Reponer".</small></div>` : ''}
                </div>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancelar</button>
                <button type="submit" class="btn btn-accion">Guardar</button>
              </div>
            </form>
          </div>
        </div>
    `);

    const catSel = el.querySelector('#prodCat');
    const subSel = el.querySelector('#prodSub');

    const actualizarSubs = () => {
        const subs = CATEGORIAS[catSel.value] || [];
        subSel.innerHTML = '<option value="">Selecciona</option>' +
            subs.map(s => `<option ${p.subcategoria === s ? 'selected' : ''}>${s}</option>`).join('');
    };
    actualizarSubs();
    catSel.addEventListener('change', actualizarSubs);

    el.querySelector('form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = formDataDe(e.target);
        fd.append('accion', esEdicion ? 'actualizar' : 'crear');
        if (esEdicion) fd.append('id', prod.id);

        const btn = e.target.querySelector('button[type=submit]');
        btn.disabled = true; btn.textContent = 'Guardando...';

        try {
            await llamarApi('api/productos.php', fd);
            bootstrap.Modal.getInstance(el).hide();
            alGuardar();
        } catch (err) {
            alert(err.message);
            btn.disabled = false; btn.textContent = 'Guardar';
        }
    });
}

function abrirReponer(prod, alGuardar) {
    const { el } = abrirModal(`
        <div class="modal fade" tabindex="-1">
          <div class="modal-dialog">
            <form class="modal-content">
              <div class="modal-header">
                <h5 class="modal-title">Reponer "${esc(prod.nombre)}"</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
              </div>
              <div class="modal-body">
                <p>Existencias actuales: <strong>${prod.existencias}</strong></p>
                <label class="form-label">Unidades que llegaron</label>
                <input type="number" step="1" class="form-control" name="cantidad" required autofocus>
                <small class="text-muted">Negativo para corregir un error (ej. -3).</small>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancelar</button>
                <button type="submit" class="btn btn-accion">Aplicar</button>
              </div>
            </form>
          </div>
        </div>
    `);

    el.querySelector('form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const cantidad = parseInt(new FormData(e.target).get('cantidad'), 10);
        const btn = e.target.querySelector('button[type=submit]');
        btn.disabled = true;

        try {
            await llamarApi('api/productos.php', { accion: 'reponer', id: prod.id, cantidad });
            bootstrap.Modal.getInstance(el).hide();
            alGuardar();
        } catch (err) {
            alert(err.message);
            btn.disabled = false;
        }
    });
}

// -------------------- MI ORGANIZACIÓN --------------------

async function renderOrganizacion(cont) {
    let datos;
    try {
        datos = await llamarApi('api/organizaciones.php', { accion: 'obtener' });
    } catch (e) {
        cont.innerHTML = `<div class="alert alert-danger">${esc(e.message)}</div>`;
        return;
    }

    const o = datos.organizacion || {
        tipo: 'refugio', nombre: '', direccion: '', telefono: '',
        horario: '', servicios: '', especialidades: [], animales: [],
    };

    const esVet = o.tipo === 'veterinaria';
    const opciones = esVet ? OPCIONES_ESPECIALIDADES : OPCIONES_ANIMALES;
    const seleccion = esVet ? (o.especialidades || []) : (o.animales || []);

    cont.innerHTML = `
        <h1 class="h4 fw-bold mb-4">Mi organización</h1>

        <form class="card shadow-sm p-4" id="formOrg">
          <div class="row g-3">
            <div class="col-md-4"><label class="form-label">Tipo</label><input class="form-control" value="${esc(o.tipo)}" disabled></div>
            <div class="col-md-8"><label class="form-label">Nombre</label><input class="form-control" name="nombre" value="${esc(o.nombre)}" required></div>
            <div class="col-md-8"><label class="form-label">Dirección</label><input class="form-control" name="direccion" value="${esc(o.direccion)}" required></div>
            <div class="col-md-4"><label class="form-label">Teléfono</label><input class="form-control" name="telefono" value="${esc(o.telefono)}" maxlength="10" required></div>
            <div class="col-12"><label class="form-label">Horario</label><input class="form-control" name="horario" value="${esc(o.horario)}"></div>

            <div class="col-12">
              <label class="form-label">${esVet ? 'Servicios' : 'Animales que recibe'}</label>
              <div class="row g-2">
                ${opciones.map(opt => `
                  <div class="col-sm-6 col-md-4"><div class="form-check">
                    <input type="checkbox" class="form-check-input" data-servicio
                           value="${opt.valor}" id="chk-${opt.valor}"
                           ${seleccion.includes(opt.valor) ? 'checked' : ''}>
                    <label class="form-check-label" for="chk-${opt.valor}">${esc(opt.etiqueta)}</label>
                  </div></div>
                `).join('')}
              </div>
            </div>

            <div class="col-12"><label class="form-label">Otros servicios</label><textarea class="form-control" rows="3" name="servicios">${esc(o.servicios)}</textarea></div>

            <div class="col-12">
              <label class="form-label">Foto (opcional)</label>
              <input type="file" accept="image/*" class="form-control" name="imagen">
              ${o.imagen_mime ? `<img src="${srcImagen('organizaciones', o.id)}" alt="" style="width:90px;height:90px;object-fit:cover;border-radius:8px;margin-top:8px">` : ''}
            </div>
          </div>

          <div class="mt-4"><button type="submit" class="btn btn-accion">Guardar cambios</button></div>
        </form>
    `;

    $('formOrg').addEventListener('submit', async (e) => {
        e.preventDefault();
        const form = e.target;
        const fd = formDataDe(form);
        fd.append('accion', 'actualizar');

        const campo = esVet ? 'especialidades' : 'animales';
        const otros = esVet ? 'animales' : 'especialidades';
        const valores = [...form.querySelectorAll('[data-servicio]:checked')].map(c => c.value);

        fd.set(campo, JSON.stringify(valores));
        fd.set(otros, JSON.stringify(esVet ? (o.animales || []) : (o.especialidades || [])));

        const btn = form.querySelector('button[type=submit]');
        btn.disabled = true; btn.textContent = 'Guardando...';

        try {
            await llamarApi('api/organizaciones.php', fd);
            alerta(cont, 'success', 'Datos actualizados.');
            renderOrganizacion(cont);
        } catch (err) {
            alert(err.message);
            btn.disabled = false; btn.textContent = 'Guardar cambios';
        }
    });
}

// -------------------- SOLICITUD (usuario) --------------------

async function renderSolicitud(cont) {
    let datos;
    try {
        datos = await llamarApi('api/solicitudes.php', { accion: 'listar' });
    } catch (e) {
        cont.innerHTML = `<div class="alert alert-danger">${esc(e.message)}</div>`;
        return;
    }

    const ultima = datos.solicitudes[0];
    const puedeEnviar = !ultima || ultima.estado !== 'pendiente';

    const bloqueEstado = !ultima ? '' :
        ultima.estado === 'pendiente'
            ? `<div class="alert alert-info"><strong>Solicitud en revisión.</strong> Enviaste los datos de <strong>${esc(ultima.nombre)}</strong>.</div>`
            : ultima.estado === 'rechazada'
                ? `<div class="alert alert-warning">Tu solicitud anterior no fue aprobada. Puedes corregir y reenviar.</div>`
                : '';

    cont.innerHTML = `
        <h1 class="h4 fw-bold mb-2">¿Eres veterinaria o refugio?</h1>
        <p class="text-muted">Envíanos tus datos y verificaremos tu organización.</p>
        ${bloqueEstado}

        ${puedeEnviar ? `
        <form class="card shadow-sm p-4" id="formSolicitud">
          <div class="row g-3">
            <div class="col-md-4"><label class="form-label">Tipo</label>
              <select class="form-select" name="tipo" id="solTipo">
                <option value="refugio">Refugio</option>
                <option value="veterinaria">Veterinaria</option>
              </select>
            </div>
            <div class="col-md-8"><label class="form-label">Nombre</label><input class="form-control" name="nombre" required></div>
            <div class="col-md-8"><label class="form-label">Dirección</label><input class="form-control" name="direccion" required></div>
            <div class="col-md-4"><label class="form-label">Teléfono</label><input class="form-control" name="telefono" maxlength="10" required></div>
            <div class="col-12"><label class="form-label">Horario</label><input class="form-control" name="horario"></div>

            <div class="col-12"><label class="form-label">Servicios / animales</label>
              <div id="solCampos" class="row g-2"></div>
            </div>

            <div class="col-12"><label class="form-label">Otros detalles</label><textarea class="form-control" rows="2" name="servicios"></textarea></div>
            <div class="col-12"><label class="form-label">Foto del lugar</label><input type="file" accept="image/*" name="imagen" required></div>
            <div class="col-12"><label class="form-label">Mensaje (opcional)</label><textarea class="form-control" rows="2" name="mensaje"></textarea></div>
          </div>
          <div class="mt-4"><button type="submit" class="btn btn-accion">Enviar solicitud</button></div>
        </form>` : ''}
    `;

    if (!puedeEnviar) return;

    const renderCampos = () => {
        const tipo = $('solTipo').value;
        const esVet = tipo === 'veterinaria';
        const opciones = esVet ? OPCIONES_ESPECIALIDADES : OPCIONES_ANIMALES;
        $('solCampos').innerHTML = opciones.map(opt => `
            <div class="col-sm-6 col-md-4"><div class="form-check">
              <input type="checkbox" class="form-check-input" data-servicio value="${opt.valor}" id="solchk-${opt.valor}">
              <label class="form-check-label" for="solchk-${opt.valor}">${esc(opt.etiqueta)}</label>
            </div></div>
        `).join('');
    };

    renderCampos();
    $('solTipo').addEventListener('change', renderCampos);

    $('formSolicitud').addEventListener('submit', async (e) => {
        e.preventDefault();
        const form = e.target;
        const tipo = $('solTipo').value;
        const campo = tipo === 'veterinaria' ? 'especialidades' : 'animales';
        const otros = tipo === 'veterinaria' ? 'animales' : 'especialidades';
        const valores = [...form.querySelectorAll('[data-servicio]:checked')].map(c => c.value);

        if (valores.length === 0) {
            alert('Selecciona al menos una opción.');
            return;
        }

        const fd = formDataDe(form);
        fd.append('accion', 'enviar');
        fd.set(campo, JSON.stringify(valores));
        fd.set(otros, '[]');

        const btn = form.querySelector('button[type=submit]');
        btn.disabled = true; btn.textContent = 'Enviando...';

        try {
            await llamarApi('api/solicitudes.php', fd);
            renderSolicitud(cont);
        } catch (err) {
            alert(err.message);
            btn.disabled = false; btn.textContent = 'Enviar solicitud';
        }
    });
}

// -------------------- SOLICITUDES (admin) --------------------

async function renderSolicitudes(cont) {
    let datos;
    try {
        datos = await llamarApi('api/solicitudes.php', { accion: 'listar' });
    } catch (e) {
        cont.innerHTML = `<div class="alert alert-danger">${esc(e.message)}</div>`;
        return;
    }

    const solicitudes = datos.solicitudes;
    const pendientes  = solicitudes.filter(s => s.estado === 'pendiente');
    const filtro = { texto: '', estado: 'todas' };

    cont.innerHTML = `
        <h1 class="h4 fw-bold mb-3">Solicitudes
            ${pendientes.length ? `<span class="badge bg-danger">${pendientes.length} pendientes</span>` : ''}
        </h1>

        ${solicitudes.length === 0 ? '<p class="text-muted">No hay solicitudes.</p>' : `
            <div class="card shadow-sm mb-3"><div class="card-body">
                ${htmlBuscador({
                    prefijo: 'sol',
                    placeholder: 'Buscar por nombre, correo o tipo',
                    filtroLabel: 'Estado',
                    filtroOpciones: [
                        { valor: 'todas',     etiqueta: 'Todos los estados' },
                        { valor: 'pendiente', etiqueta: 'Pendientes' },
                        { valor: 'aprobada',  etiqueta: 'Aprobadas' },
                        { valor: 'rechazada', etiqueta: 'Rechazadas' },
                    ],
                })}
            </div></div>

            <div id="solicitudesLista"></div>
        `}
    `;

    if (solicitudes.length === 0) return;

    const inputBuscar = cont.querySelector('#solBuscador');
    const btnBorrar   = cont.querySelector('#solBorrar');
    const selFiltro   = cont.querySelector('#solFiltro');
    const contador    = cont.querySelector('#solContador');
    const contLista   = cont.querySelector('#solicitudesLista');

    function filtradas() {
        const term = normTexto(filtro.texto.trim());
        return solicitudes.filter((s) => {
            const coincideTexto = !term || [
                s.nombre,
                s.email,
                s.tipo === 'refugio' ? 'refugio' : 'veterinaria',
            ].some((c) => normTexto(c).includes(term));
            const coincideEstado = filtro.estado === 'todas' || s.estado === filtro.estado;
            return coincideTexto && coincideEstado;
        });
    }

    function pintarLista() {
        const lista = filtradas();

        btnBorrar.classList.toggle('d-none', filtro.texto === '');
        contador.textContent = (filtro.texto || filtro.estado !== 'todas')
            ? `${lista.length} de ${solicitudes.length}`
            : `${solicitudes.length} ${solicitudes.length === 1 ? 'solicitud' : 'solicitudes'}`;

        if (lista.length === 0) {
            contLista.innerHTML = `
                <div class="text-center py-4 card shadow-sm"><div class="card-body">
                    <p class="h6 mb-1">Sin resultados</p>
                    <p class="text-body-secondary small mb-2">
                        No encontramos solicitudes que coincidan con tu búsqueda.
                    </p>
                    <button type="button" id="solLimpiar"
                            class="btn btn-sm btn-outline-success">Quitar filtros</button>
                </div></div>`;
            contLista.querySelector('#solLimpiar')
                ?.addEventListener('click', limpiarFiltros);
            return;
        }

        contLista.innerHTML = lista.map(s => {
            const campo    = s.tipo === 'veterinaria' ? 'especialidades' : 'animales';
            const opciones = s.tipo === 'veterinaria' ? OPCIONES_ESPECIALIDADES : OPCIONES_ANIMALES;
            const etiquetas = (s[campo] || []).map(v => etiquetaDe(opciones, v));
            const colorEstado = s.estado === 'pendiente' ? 'bg-warning text-dark'
                              : s.estado === 'aprobada'  ? 'bg-success'
                              : 'bg-secondary';

            return `
            <div class="card shadow-sm mb-3"><div class="card-body">
              <div class="d-flex justify-content-between flex-wrap gap-2 mb-2">
                <div>
                  <h5 class="mb-1">${esc(s.nombre)}</h5>
                  <span class="badge bg-success">${s.tipo === 'refugio' ? 'Refugio' : 'Veterinaria'}</span>
                  <span class="badge ${colorEstado}">${esc(s.estado)}</span>
                </div>
                <small class="text-muted">${formatearFecha(s.created_at)}</small>
              </div>
              <hr>
              <p class="mb-1"><strong>Correo:</strong> ${esc(s.email)}</p>
              <p class="mb-1"><strong>Teléfono:</strong> ${esc(s.telefono)}</p>
              <p class="mb-1"><strong>Dirección:</strong> ${esc(s.direccion)}</p>
              ${s.horario ? `<p class="mb-1"><strong>Horario:</strong> ${esc(s.horario)}</p>` : ''}
              ${etiquetas.length ? `<p class="mb-1"><strong>${campo === 'especialidades' ? 'Servicios' : 'Animales'}:</strong> ${etiquetas.map(e => `<span class="badge bg-secondary me-1">${esc(e)}</span>`).join('')}</p>` : ''}
              ${s.servicios ? `<p class="mb-1"><strong>Otros:</strong> ${esc(s.servicios)}</p>` : ''}
              ${s.mensaje ? `<p class="mb-1"><strong>Mensaje:</strong> ${esc(s.mensaje)}</p>` : ''}
              ${s.estado === 'pendiente' ? `
                <div class="mt-3">
                  <button class="btn btn-sm btn-accion me-2" data-resolver="aprobar" data-id="${s.id}">Aprobar</button>
                  <button class="btn btn-sm btn-outline-danger" data-resolver="rechazar" data-id="${s.id}">Rechazar</button>
                </div>` : ''}
            </div></div>`;
        }).join('');
    }

    function limpiarFiltros() {
        filtro.texto = '';
        filtro.estado = 'todas';
        inputBuscar.value = '';
        selFiltro.value = 'todas';
        pintarLista();
        inputBuscar.focus();
    }

    inputBuscar.addEventListener('input', (e) => { filtro.texto = e.target.value; pintarLista(); });
    btnBorrar.addEventListener('click', () => {
        filtro.texto = ''; inputBuscar.value = '';
        pintarLista(); inputBuscar.focus();
    });
    selFiltro.addEventListener('change', (e) => { filtro.estado = e.target.value; pintarLista(); });

    // Delegación de acciones (persiste entre repintados)
    contLista.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-resolver]');
        if (!b) return;
        const accion = b.dataset.resolver;
        if (!confirm(`¿${accion === 'aprobar' ? 'Aprobar' : 'Rechazar'} esta solicitud?`)) return;
        try {
            await llamarApi('api/solicitudes.php', { accion, id: b.dataset.id });
            renderSolicitudes(cont);
        } catch (err) {
            alerta(cont, 'danger', err.message);
        }
    });

    pintarLista();
}