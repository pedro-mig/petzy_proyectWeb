// =====================================================================
// refugios.js: listado público de refugios. PHP + MySQL.
// =====================================================================

(function () {

    const ETIQUETAS_ANIMAL = {
        perros: 'Perros',
        gatos:  'Gatos',
        otros:  'Otras especies',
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

    window.iniciarRefugios = function (raiz) {

        const seccion = raiz || document.getElementById('refugios');
        if (!seccion || seccion.dataset.inicializado === 'true') return;
        seccion.dataset.inicializado = 'true';

        const $ = (id) => seccion.querySelector('#' + id);

        const estado = {
            lista: [],
            cargando: true,
            error: false,
            busqueda: '',
            tipoAnimal: 'todos',
        };

        const inputBuscador      = $('refBuscador');
        const selectTipoAnimal   = $('refTipoAnimal');
        const btnLimpiar         = $('refLimpiar');

        // ───── Cargar datos ─────
        async function cargar() {
            estado.cargando = true;
            estado.error = false;
            pintar();

            try {
                const resp = await fetch('api/refugios.php');
                const res = await resp.json();
                if (!resp.ok || !res.exito) throw new Error(res.mensaje || 'Error al cargar.');
                estado.lista = res.refugios || [];
            } catch (e) {
                console.error(e);
                estado.error = true;
            }

            estado.cargando = false;
            pintar();
        }

        // ───── Filtrado ─────
        function filtrados() {
            const term = normalizar(estado.busqueda.trim());
            return estado.lista.filter((r) => {
                const coincideTexto = !term
                    || [r.nombre, r.direccion, r.servicios]
                        .some((c) => normalizar(c ?? '').includes(term));

                const coincideAnimal = estado.tipoAnimal === 'todos'
                    || (Array.isArray(r.animales) && r.animales.includes(estado.tipoAnimal));

                return coincideTexto && coincideAnimal;
            });
        }

        // ───── Render tarjeta ─────
        function imagenHtml(r) {
            if (r.imagen_url) {
                return `<img src="${esc(r.imagen_url)}"
                             alt="Foto de ${esc(r.nombre)}"
                             class="img-fluid rounded imagen-refugio"
                             loading="lazy">`;
            }
            const letra = (r.nombre || '?').trim().charAt(0).toUpperCase();
            return `<div class="imagen-vacia" role="img" aria-label="Sin foto de ${esc(r.nombre)}">
                        <span aria-hidden="true">${esc(letra)}</span>
                    </div>`;
        }

        function badgesAnimales(r) {
            if (!Array.isArray(r.animales) || r.animales.length === 0) return '';
            return r.animales
                .map((clave) => ETIQUETAS_ANIMAL[clave] || clave)
                .map((texto) => `<span class="badge text-bg-success-subtle text-success-emphasis badge-animal me-1 mb-1">${esc(texto)}</span>`)
                .join('');
        }

        function tarjeta(r) {
            const direccion = r.direccion ? `
                <p class="mb-2">
                    <strong>Dirección:</strong> ${esc(r.direccion)}
                </p>` : '';

            const telefono = r.telefono ? `
                <p class="mb-2">
                    <strong>Teléfono:</strong>
                    <a href="tel:${esc(soloDigitos(r.telefono))}" class="text-decoration-none">
                        ${esc(formatoTelefono(r.telefono))}
                    </a>
                </p>` : '';

            const horario = r.horario ? `
                <p class="mb-2">
                    <strong>Horario de visita:</strong> ${esc(r.horario)}
                </p>` : '';

            const badges = badgesAnimales(r);
            const bloqueAnimales = badges
                ? `<p class="mb-2"><strong>Animales en adopción:</strong></p>
                   <div class="mb-3">${badges}</div>`
                : '';

            const servicios = r.servicios ? `
                <p class="mb-3">
                    <strong>Servicios:</strong> ${esc(r.servicios)}
                </p>` : '';

            return `
                <div class="row align-items-center refugio-card py-4">

                    <div class="col-12 col-md-4">
                        ${imagenHtml(r)}
                    </div>

                    <div class="col-12 col-md-8 mt-3 mt-md-0">

                        <h3 class="fw-semibold text-success mb-2">
                            ${esc(r.nombre)}
                        </h3>

                        ${direccion}
                        ${telefono}
                        ${horario}
                        ${bloqueAnimales}
                        ${servicios}

                        <button type="button"
                                class="btn btn-outline-success"
                                data-ref-ver="${r.id}">
                            Ver información
                        </button>

                    </div>

                </div>`;
        }

        // ───── Render general ─────
        function pintar() {
            const lista = $('refLista');
            const error = $('refError');
            const cargando = $('refCargando');
            const sinRes = $('refSinResultados');
            const sinResTitulo = $('refSinResultadosTitulo');
            const sinResTexto = $('refSinResultadosTexto');

            const mostrarError = estado.error && !estado.cargando;
            error.classList.toggle('d-none', !mostrarError);
            error.classList.toggle('d-flex', mostrarError);

            cargando.classList.toggle('d-none', !estado.cargando);

            const visibles = estado.cargando || estado.error ? [] : filtrados();
            const hayFiltros = estado.busqueda.trim() !== '' || estado.tipoAnimal !== 'todos';

            const listaVacia = !estado.cargando && !estado.error && estado.lista.length === 0;
            const sinCoincidencias = !estado.cargando && !estado.error && estado.lista.length > 0 && hayFiltros && visibles.length === 0;

            if (listaVacia) {
                sinResTitulo.textContent = 'Por ahora no hay refugios registrados';
                sinResTexto.textContent = 'Cuando un refugio se una, aparecerá aquí.';
                sinRes.classList.remove('d-none');
            } else if (sinCoincidencias) {
                sinResTitulo.textContent = 'No encontramos refugios con esos criterios';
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
        function abrirModal(r) {
            const modalEl = $('refModal');
            const titulo  = $('refModalTitulo');
            const sub     = $('refModalSubtitulo');
            const cont    = $('refModalContenido');

            titulo.textContent = r.nombre;
            sub.textContent = r.contacto ? `Contacto: ${r.contacto}` : '';

            const badges = badgesAnimales(r);
            const bloqueAnimales = badges
                ? `<div class="mb-3">
                       <p class="fw-semibold mb-2">Animales en adopción</p>
                       ${badges}
                   </div>`
                : '';

            const dir = r.direccion ? `
                <p class="mb-2"><strong>Dirección:</strong> ${esc(r.direccion)}</p>` : '';

            const tel = r.telefono ? `
                <p class="mb-2"><strong>Teléfono:</strong>
                    <a href="tel:${esc(soloDigitos(r.telefono))}">${esc(formatoTelefono(r.telefono))}</a>
                </p>` : '';

            const hor = r.horario ? `
                <p class="mb-2"><strong>Horario de visita:</strong> ${esc(r.horario)}</p>` : '';

            const serv = r.servicios ? `
                <p class="mb-2"><strong>Servicios:</strong> ${esc(r.servicios)}</p>` : '';

            const foto = r.imagen_url
                ? `<img src="${esc(r.imagen_url)}"
                        alt="Foto de ${esc(r.nombre)}"
                        class="img-fluid rounded mb-3"
                        style="max-height:280px;width:100%;object-fit:cover">`
                : '';

            cont.innerHTML = `
                ${foto}
                ${dir}
                ${tel}
                ${hor}
                ${bloqueAnimales}
                ${serv}
            `;

            bootstrap.Modal.getOrCreateInstance(modalEl).show();
        }

        // ───── Eventos ─────
        inputBuscador.addEventListener('input', (e) => {
            estado.busqueda = e.target.value;
            pintar();
        });

        selectTipoAnimal.addEventListener('change', (e) => {
            estado.tipoAnimal = e.target.value;
            pintar();
        });

        btnLimpiar.addEventListener('click', () => {
            estado.busqueda = '';
            estado.tipoAnimal = 'todos';
            inputBuscador.value = '';
            selectTipoAnimal.value = 'todos';
            pintar();
            inputBuscador.focus();
        });

        $('refReintentar').addEventListener('click', cargar);

        // Delegación para "Ver información"
        $('refLista').addEventListener('click', (e) => {
            const btn = e.target.closest('[data-ref-ver]');
            if (!btn) return;
            const id = Number(btn.dataset.refVer);
            const ref = estado.lista.find((r) => r.id === id);
            if (ref) abrirModal(ref);
        });

        // ───── Inicio ─────
        cargar();
    };

})();