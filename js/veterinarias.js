// =====================================================================
// veterinarias.js: listado público de veterinarias. PHP + MySQL.
// =====================================================================

(function () {

    const ETIQUETAS_ESPECIALIDAD = {
        consulta:       'Consulta veterinaria',
        vacunacion:     'Vacunación',
        cirugia:        'Cirugía',
        estetica:       'Estética y baño',
        emergencias:    'Emergencias',
        hospitalizacion: 'Hospitalización',
    };

    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));

    const normalizar = (t = '') =>
        String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

    const soloDigitos = (t = '') => String(t).replace(/\D/g, '');

    const formatoTelefono = (t = '') => {
        const d = soloDigitos(t);
        return d.length === 10 ? `${d.slice(0,3)} ${d.slice(3,6)} ${d.slice(6)}` : t;
    };

    window.iniciarVeterinarias = function (raiz) {

        const seccion = raiz || document.getElementById('veterinarias');
        if (!seccion || seccion.dataset.inicializado === 'true') return;
        seccion.dataset.inicializado = 'true';

        const $ = (id) => seccion.querySelector('#' + id);

        const estado = {
            lista: [],
            cargando: true,
            error: false,
            busqueda: '',
            especialidad: 'todas',
        };

        const inputBuscador       = $('vetBuscador');
        const selectEspecialidad  = $('vetEspecialidad');
        const btnLimpiar          = $('vetLimpiar');

        // ───── Cargar datos ─────
        async function cargar() {
            estado.cargando = true;
            estado.error = false;
            pintar();

            try {
                const resp = await fetch('api/veterinarias.php');
                const res = await resp.json();
                if (!resp.ok || !res.exito) throw new Error(res.mensaje || 'Error al cargar.');
                estado.lista = res.veterinarias || [];
            } catch (e) {
                console.error(e);
                estado.error = true;
            }

            estado.cargando = false;
            pintar();
        }

        // ───── Filtrado ─────
        function filtradas() {
            const term = normalizar(estado.busqueda.trim());
            return estado.lista.filter((v) => {
                const coincideTexto = !term
                    || [v.nombre, v.direccion, v.servicios]
                        .some((c) => normalizar(c ?? '').includes(term));

                const coincideEspecialidad = estado.especialidad === 'todas'
                    || (Array.isArray(v.especialidades) && v.especialidades.includes(estado.especialidad));

                return coincideTexto && coincideEspecialidad;
            });
        }

        // ───── Render tarjeta ─────
        function imagenHtml(v) {
            if (v.imagen_url) {
                return `<img src="${esc(v.imagen_url)}"
                             alt="Foto de ${esc(v.nombre)}"
                             class="img-fluid rounded imagen-veterinaria"
                             loading="lazy">`;
            }
            const letra = (v.nombre || '?').trim().charAt(0).toUpperCase();
            return `<div class="imagen-vacia" role="img" aria-label="Sin foto de ${esc(v.nombre)}">
                        <span aria-hidden="true">${esc(letra)}</span>
                    </div>`;
        }

        function badgesEspecialidades(v) {
            if (!Array.isArray(v.especialidades) || v.especialidades.length === 0) return '';
            return v.especialidades
                .map((clave) => ETIQUETAS_ESPECIALIDAD[clave] || clave)
                .map((texto) => `<span class="badge text-bg-success-subtle text-success-emphasis badge-especialidad me-1 mb-1">${esc(texto)}</span>`)
                .join('');
        }

        function tarjeta(v) {
            const direccion = v.direccion ? `
                <p class="mb-2">
                    <strong>Dirección:</strong> ${esc(v.direccion)}
                </p>` : '';

            const telefono = v.telefono ? `
                <p class="mb-2">
                    <strong>Teléfono:</strong>
                    <a href="tel:${esc(soloDigitos(v.telefono))}" class="text-decoration-none">
                        ${esc(formatoTelefono(v.telefono))}
                    </a>
                </p>` : '';

            const horario = v.horario ? `
                <p class="mb-2">
                    <strong>Horario:</strong> ${esc(v.horario)}
                </p>` : '';

            const servicios = v.servicios ? `
                <p class="mb-2">
                    <strong>Servicios:</strong> ${esc(v.servicios)}
                </p>` : '';

            const badges = badgesEspecialidades(v);
            const bloqueBadges = badges
                ? `<div class="mb-3">${badges}</div>`
                : '';

            return `
                <div class="row align-items-center vet-card py-4">

                    <div class="col-12 col-md-4">
                        ${imagenHtml(v)}
                    </div>

                    <div class="col-12 col-md-8 mt-3 mt-md-0">

                        <h3 class="fw-semibold text-success mb-2">
                            ${esc(v.nombre)}
                        </h3>

                        ${direccion}
                        ${telefono}
                        ${horario}
                        ${servicios}
                        ${bloqueBadges}

                        <button type="button"
                                class="btn btn-outline-success"
                                data-vet-ver="${v.id}">
                            Ver información
                        </button>

                    </div>

                </div>`;
        }

        // ───── Render general ─────
        function pintar() {
            const lista = $('vetLista');
            const error = $('vetError');
            const cargando = $('vetCargando');
            const sinRes = $('vetSinResultados');
            const sinResTitulo = $('vetSinResultadosTitulo');
            const sinResTexto = $('vetSinResultadosTexto');

            const mostrarError = estado.error && !estado.cargando;
            error.classList.toggle('d-none', !mostrarError);
            error.classList.toggle('d-flex', mostrarError);

            cargando.classList.toggle('d-none', !estado.cargando);

            const visibles = estado.cargando || estado.error ? [] : filtradas();
            const hayFiltros = estado.busqueda.trim() !== '' || estado.especialidad !== 'todas';

            const listaVacia = !estado.cargando && !estado.error && estado.lista.length === 0;
            const sinCoincidencias = !estado.cargando && !estado.error && estado.lista.length > 0 && hayFiltros && visibles.length === 0;

            if (listaVacia) {
                sinResTitulo.textContent = 'Por ahora no hay veterinarias registradas';
                sinResTexto.textContent = 'Cuando una veterinaria se una, aparecerá aquí.';
                sinRes.classList.remove('d-none');
            } else if (sinCoincidencias) {
                sinResTitulo.textContent = 'No encontramos veterinarias con esos criterios';
                sinResTexto.textContent = 'Revisa la ortografía, prueba con una palabra más corta o cambia los filtros.';
                sinRes.classList.remove('d-none');
            } else {
                sinRes.classList.add('d-none');
            }

            btnLimpiar.classList.toggle('d-none', !hayFiltros);

            if (estado.cargando || estado.error || visibles.length === 0) {
                lista.innerHTML = '';
                return;
            }

            lista.innerHTML = visibles.map(tarjeta).join('');
        }

        // ───── Modal de detalle ─────
        function abrirModal(v) {
            const modalEl = $('vetModal');
            const titulo  = $('vetModalTitulo');
            const sub     = $('vetModalSubtitulo');
            const cont    = $('vetModalContenido');

            titulo.textContent = v.nombre;
            sub.textContent = v.contacto ? `Contacto: ${v.contacto}` : '';

            const esp = Array.isArray(v.especialidades) && v.especialidades.length
                ? `<div class="mb-3">
                       <p class="fw-semibold mb-2">Especialidades</p>
                       ${badgesEspecialidades(v)}
                   </div>`
                : '';

            const dir = v.direccion ? `
                <p class="mb-2"><strong>Dirección:</strong> ${esc(v.direccion)}</p>` : '';

            const tel = v.telefono ? `
                <p class="mb-2"><strong>Teléfono:</strong>
                    <a href="tel:${esc(soloDigitos(v.telefono))}">${esc(formatoTelefono(v.telefono))}</a>
                </p>` : '';

            const hor = v.horario ? `
                <p class="mb-2"><strong>Horario:</strong> ${esc(v.horario)}</p>` : '';

            const serv = v.servicios ? `
                <p class="mb-2"><strong>Servicios:</strong> ${esc(v.servicios)}</p>` : '';

            const foto = v.imagen_url
                ? `<img src="${esc(v.imagen_url)}"
                        alt="Foto de ${esc(v.nombre)}"
                        class="img-fluid rounded mb-3"
                        style="max-height:280px;width:100%;object-fit:cover">`
                : '';

            cont.innerHTML = `
                ${foto}
                ${dir}
                ${tel}
                ${hor}
                ${serv}
                ${esp}
            `;

            bootstrap.Modal.getOrCreateInstance(modalEl).show();
        }

        // ───── Eventos ─────
        inputBuscador.addEventListener('input', (e) => {
            estado.busqueda = e.target.value;
            pintar();
        });

        selectEspecialidad.addEventListener('change', (e) => {
            estado.especialidad = e.target.value;
            pintar();
        });

        btnLimpiar.addEventListener('click', () => {
            estado.busqueda = '';
            estado.especialidad = 'todas';
            inputBuscador.value = '';
            selectEspecialidad.value = 'todas';
            pintar();
            inputBuscador.focus();
        });

        $('vetReintentar').addEventListener('click', cargar);

        // Delegación para "Ver información"
        $('vetLista').addEventListener('click', (e) => {
            const btn = e.target.closest('[data-vet-ver]');
            if (!btn) return;
            const id = Number(btn.dataset.vetVer);
            const vet = estado.lista.find((v) => v.id === id);
            if (vet) abrirModal(vet);
        });

        // ───── Inicio ─────
        cargar();
    };

})();