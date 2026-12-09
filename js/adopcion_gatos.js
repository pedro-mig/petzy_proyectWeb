// =====================================================================
// adopcion.js: página "Adopción" (solo gatos). PHP + MySQL, sin React.
// =====================================================================

(function () {

    const ORDEN_ESTADO = { Disponible: 0, 'En proceso': 1, Adoptado: 2 };
    const CLASE_ESTADO = {
        Disponible:    'text-bg-success',
        'En proceso':  'text-bg-warning',
        Adoptado:      'text-bg-secondary',
    };
    const DESCRIPCION_LARGA = 110;

    // Rutas de las páginas (ajústalas si las tuyas se llaman distinto).
    const PAGINA_ADOPCION = 'pages/adopcion_gatos.html';
    const PAGINA_PERFIL   = 'pages/perfil.html';
    const API_SOLICITUDES = 'api/solicitudes_adopcion.php';

    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => (
        { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]
    ));

    const normalizar = (t = '') =>
        String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

    const soloDigitos = (t = '') => String(t).replace(/\D/g, '');

    const formatoTelefono = (t = '') => {
        const d = soloDigitos(t);
        return d.length === 10 ? `${d.slice(0,3)} ${d.slice(3,6)} ${d.slice(6)}` : t;
    };

    const formatoEdad = (edad) => {
        if (!edad) return null;
        const t = String(edad).trim();
        return /^\d+$/.test(t) ? `${t} ${t === '1' ? 'año' : 'años'}` : t;
    };

    // ─── SVG inline ───
    const IcoUbicacion = () => `<svg class="ad-icono" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>`;
    const IcoTelefono  = () => `<svg class="ad-icono" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>`;

    window.iniciarAdopcion = function (raiz) {

        const seccion = raiz || document.getElementById('adopcion');
        if (!seccion || seccion.dataset.inicializado === 'true') return;
        seccion.dataset.inicializado = 'true';

        const $ = (id) => seccion.querySelector('#' + id);

        const estado = {
            gatos: [],
            cargando: true,
            error: false,
            busqueda: '',
            filtroEstado: 'todos',
            filtroSexo: 'todos',
            formAbierto: null,       // id del gato con el formulario de solicitud abierto
            borradores: {},          // { [id]: { mensaje, vivienda, otras } } texto a medio escribir
            errores: {},             // { [id]: 'mensaje de error del formulario' }
            avisos: {},              // { [id]: 'solicitud enviada' }
            enviando: null,          // id del gato cuya solicitud se está enviando
            leidas: {},              // { [id]: true } descripciones desplegadas
        };

        const inputBusqueda = $('adBuscador');

        // Atajo "/"
        if (window.__adopcionTecla) window.removeEventListener('keydown', window.__adopcionTecla);
        window.__adopcionTecla = (e) => {
            const enCampo = ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName);
            if (e.key === '/' && !enCampo) {
                e.preventDefault();
                inputBusqueda.focus();
            }
        };
        window.addEventListener('keydown', window.__adopcionTecla);

        // ───── Cargar datos ─────
        async function cargar() {
            estado.cargando = true;
            estado.error = false;
            pintarTodo();

            try {
                const resp = await fetch('api/adopcion_gatos.php');
                const res = await resp.json();
                if (!resp.ok || !res.exito) throw new Error(res.mensaje || 'Error al cargar.');
                estado.gatos = res.gatos || [];
            } catch (e) {
                console.error(e);
                estado.error = true;
            }
            estado.cargando = false;
            pintarTodo();
        }

        // ───── Derivados ─────
        function conteoPor(campo) {
            const c = {};
            estado.gatos.forEach((g) => { if (g[campo]) c[g[campo]] = (c[g[campo]] || 0) + 1; });
            return c;
        }

        function filtrados() {
            const term = normalizar(estado.busqueda.trim());
            return estado.gatos.filter((g) => {
                const coincideTexto = !term
                    || [g.nombre, g.raza, g.descripcion, g.ubicacion]
                        .some((c) => normalizar(c ?? '').includes(term));
                return coincideTexto
                    && (estado.filtroEstado === 'todos' || g.estado === estado.filtroEstado)
                    && (estado.filtroSexo === 'todos' || g.sexo === estado.filtroSexo);
            });
        }

        const hayFiltros = () =>
            estado.busqueda.trim() !== ''
            || estado.filtroEstado !== 'todos'
            || estado.filtroSexo !== 'todos';

        function limpiarFiltros() {
            estado.busqueda = '';
            estado.filtroEstado = 'todos';
            estado.filtroSexo = 'todos';
            inputBusqueda.value = '';
            $('adBorrar').classList.add('d-none');
            pintarTodo();
        }

        // ───── Render: filtros (chips) ─────
        function pintarGruposFiltro() {
            const conteoEstado = conteoPor('estado');
            const opcionesEstado = Object.entries(conteoEstado)
                .sort((a, b) => (ORDEN_ESTADO[a[0]] ?? 9) - (ORDEN_ESTADO[b[0]] ?? 9));
            const conteoSexo = conteoPor('sexo');
            const opcionesSexo = Object.entries(conteoSexo)
                .sort((a, b) => a[0].localeCompare(b[0], 'es'));

            $('adGrupoEstado').innerHTML = renderGrupo(
                'ad-g-estado', 'Estado',
                opcionesEstado, estado.filtroEstado, estado.gatos.length
            );
            $('adGrupoSexo').innerHTML = renderGrupo(
                'ad-g-sexo', 'Sexo',
                opcionesSexo, estado.filtroSexo, estado.gatos.length
            );
        }

        function renderGrupo(id, titulo, opciones, valor, total) {
            if (opciones.length < 2) return '';
            const chips = opciones.map(([clave, cuenta]) => `
                <button type="button" class="ad-chip" aria-pressed="${valor === clave}"
                        data-filtro-grupo="${id}" data-filtro-valor="${esc(clave)}">
                    ${esc(clave)} <small>${cuenta}</small>
                </button>
            `).join('');
            return `
                <p class="ad-grupo-titulo" id="${id}">${titulo}</p>
                <div class="ad-chips" role="group" aria-labelledby="${id}">
                    <button type="button" class="ad-chip" aria-pressed="${valor === 'todos'}"
                            data-filtro-grupo="${id}" data-filtro-valor="todos">
                        Todos <small>${total}</small>
                    </button>
                    ${chips}
                </div>`;
        }

        // ───── Render: tarjetas ─────
        function tarjeta(g) {
            const adoptado   = g.estado === 'Adoptado';
            const enProceso  = g.estado === 'En proceso';
            const abierto    = estado.formAbierto === g.id;
            const leida      = !!estado.leidas[g.id];
            const desc       = g.descripcion ?? '';
            const larga      = desc.length > DESCRIPCION_LARGA;
            const resumen    = [g.raza, g.sexo, formatoEdad(g.edad)].filter(Boolean).join(' · ');
            const idForm     = `ad-form-${g.id}`;
            const idDesc     = `ad-desc-${g.id}`;

            const fotoHtml = g.imagen_url
                ? `<img class="ad-foto" src="${esc(g.imagen_url)}" alt="Foto de ${esc(g.nombre)}" loading="lazy">`
                : `<div class="ad-foto ad-foto--vacia" role="img" aria-label="Sin foto de ${esc(g.nombre)}">
                       <span aria-hidden="true">${esc(g.nombre.trim().charAt(0).toUpperCase())}</span>
                   </div>`;

            const datosHtml = (g.tamano || g.ubicacion) ? `
                <ul class="ad-datos">
                    ${g.tamano ? `<li>Tamaño ${esc(String(g.tamano).toLowerCase())}</li>` : ''}
                    ${g.ubicacion ? `
                        <li class="ad-meta">
                            ${IcoUbicacion()}
                            <span><span class="visually-hidden">Ubicación: </span>${esc(g.ubicacion)}</span>
                        </li>` : ''}
                </ul>` : '';

            const irPerfil = (texto) =>
                `<button type="button" class="btn btn-link btn-sm p-0 ad-enlace" data-ir-perfil>${texto}</button>`;

            const interesados = (g.pendientes > 0 && !adoptado)
                ? `<p class="ad-nota">${g.pendientes} ${g.pendientes === 1 ? 'persona ya solicitó' : 'personas ya solicitaron'} adoptar a ${esc(g.nombre)}.</p>`
                : '';

            const aviso = estado.avisos[g.id]
                ? `<p class="ad-nota text-success fw-semibold" role="status">${esc(estado.avisos[g.id])} ${irPerfil('Ver mi solicitud')}</p>`
                : '';

            // ¿Puede esta persona solicitar? (no es suya, no está adoptado, no tiene solicitud activa)
            const puedeSolicitar = !adoptado && !g.es_mio && !g.mi_estado;

            let accionesHtml;
            if (adoptado) {
                accionesHtml = `
                    <button type="button" class="btn btn-sm btn-outline-secondary" disabled>Ya fue adoptado</button>
                    <p class="ad-nota">${esc(g.nombre)} ya encontró familia.</p>`;
            } else if (g.es_mio) {
                accionesHtml = `
                    <p class="ad-nota mt-0">Esta es tu publicación. ${irPerfil('Ver solicitudes recibidas')}</p>
                    ${interesados}`;
            } else if (g.mi_estado === 'aceptada') {
                accionesHtml = `
                    <button type="button" class="btn btn-sm btn-success" data-ir-perfil>¡Te eligieron! Ver contacto</button>
                    <p class="ad-nota">Tus datos de seguimiento están en tu perfil.</p>`;
            } else if (g.mi_estado === 'pendiente') {
                accionesHtml = `
                    <button type="button" class="btn btn-sm btn-outline-success" disabled>Solicitud enviada</button>
                    <p class="ad-nota">${irPerfil('Ver el seguimiento en mi perfil')}</p>
                    ${interesados}`;
            } else {
                accionesHtml = `
                    <button type="button" class="btn btn-sm btn-accion"
                            aria-expanded="${abierto}" aria-controls="${idForm}"
                            data-toggle-form="${g.id}">
                        ${abierto ? 'Cerrar formulario' : (enProceso ? 'Unirme a la lista de espera' : 'Solicitar adopción')}
                    </button>
                    ${enProceso ? `<p class="ad-nota">${esc(g.nombre)} ya tiene a una persona elegida. Si el trámite no se concreta, quien publica podrá elegir a otra.</p>` : ''}
                    ${interesados}`;
            }

            const b = estado.borradores[g.id] || {};
            const error = estado.errores[g.id];
            const enviando = estado.enviando === g.id;
            const opcion = (valor, texto, actual) =>
                `<option value="${valor}" ${String(actual ?? '') === valor ? 'selected' : ''}>${texto}</option>`;

            const formHtml = puedeSolicitar ? `
                <form id="${idForm}" class="ad-contacto" data-form-solicitud="${g.id}" ${abierto ? '' : 'hidden'} novalidate>
                    <p class="ad-contacto-nombre">Solicitud para adoptar a ${esc(g.nombre)}</p>
                    <p>Cuéntale a quien lo publica por qué quieres adoptarlo. Tus datos de contacto solo se comparten si aceptan tu solicitud.</p>

                    <label class="form-label small mb-1" for="${idForm}-msg">¿Por qué quieres adoptarlo?</label>
                    <textarea id="${idForm}-msg" class="form-control form-control-sm mb-2" rows="4" maxlength="1000"
                              data-borrador="mensaje" required>${esc(b.mensaje || '')}</textarea>

                    <label class="form-label small mb-1" for="${idForm}-viv">Dónde vivirá <span class="text-body-secondary">(opcional)</span></label>
                    <select id="${idForm}-viv" class="form-select form-select-sm mb-2" data-borrador="vivienda">
                        ${opcion('', 'Prefiero no decir', b.vivienda)}
                        ${opcion('casa', 'Casa', b.vivienda)}
                        ${opcion('departamento', 'Departamento', b.vivienda)}
                        ${opcion('otro', 'Otro', b.vivienda)}
                    </select>

                    <label class="form-label small mb-1" for="${idForm}-otras">¿Tienes otras mascotas? <span class="text-body-secondary">(opcional)</span></label>
                    <select id="${idForm}-otras" class="form-select form-select-sm mb-3" data-borrador="otras">
                        ${opcion('', 'Prefiero no decir', b.otras)}
                        ${opcion('1', 'Sí', b.otras)}
                        ${opcion('0', 'No', b.otras)}
                    </select>

                    ${error ? `<div class="alert alert-danger py-2 small" role="alert">${esc(error)}</div>` : ''}

                    <div class="ad-contacto-botones">
                        <button type="submit" class="btn btn-sm btn-success" ${enviando ? 'disabled' : ''}>
                            ${enviando ? 'Enviando…' : 'Enviar solicitud'}
                        </button>
                        <button type="button" class="btn btn-sm btn-link text-secondary" data-toggle-form="${g.id}">Cancelar</button>
                    </div>
                </form>` : '';

            return `
                <li class="col">
                    <article class="ad-card ${adoptado ? 'ad-card--adoptado' : ''}">
                        <div class="ad-foto-wrap">
                            ${fotoHtml}
                            <span class="badge ad-estado ${CLASE_ESTADO[g.estado] ?? 'text-bg-secondary'}">
                                ${esc(g.estado)}
                            </span>
                        </div>
                        <div class="ad-cuerpo">
                            <h3 class="ad-nombre">${esc(g.nombre)}</h3>
                            ${resumen ? `<p class="ad-resumen">${esc(resumen)}</p>` : ''}
                            ${datosHtml}

                            ${desc ? `
                                <p id="${idDesc}" class="ad-desc ${leida ? 'ad-desc--abierta' : ''}">
                                    ${esc(desc)}
                                </p>
                                ${larga ? `
                                    <button type="button" class="ad-leer btn btn-link btn-sm p-0"
                                            aria-expanded="${leida}" aria-controls="${idDesc}"
                                            data-leer="${g.id}">
                                        ${leida ? 'Leer menos' : 'Leer más'}
                                    </button>` : ''}
                            ` : ''}

                            <div class="ad-acciones">${aviso}${accionesHtml}</div>
                            ${formHtml}
                        </div>
                    </article>
                </li>`;
        }

        // ───── Solicitudes ─────
        function pedirLogin() {
            // Tras iniciar sesión, auth.js regresa a esta página.
            if (typeof paginaPendiente !== 'undefined') paginaPendiente = PAGINA_ADOPCION;
            return exigirSesion();
        }

        async function alternarFormulario(id) {
            if (estado.formAbierto === id) {
                estado.formAbierto = null;
                pintarTodo();
                return;
            }
            if (!(typeof sesionUsuario !== 'undefined' && sesionUsuario)) {
                await pedirLogin();
                return;
            }
            estado.formAbierto = id;
            pintarTodo();
            seccion.querySelector(`#ad-form-${id}-msg`)?.focus();
        }

        async function enviarSolicitud(id) {
            const b = estado.borradores[id] || {};
            const mensaje = (b.mensaje || '').trim();

            if (mensaje.length < 10) {
                estado.errores[id] = 'Cuéntanos un poco más (mínimo 10 caracteres).';
                pintarTodo();
                seccion.querySelector(`#ad-form-${id}-msg`)?.focus();
                return;
            }

            delete estado.errores[id];
            estado.enviando = id;
            pintarTodo();

            try {
                await llamarApi(API_SOLICITUDES, {
                    accion: 'crear',
                    animal_id: id,
                    mensaje,
                    tipo_vivienda: b.vivienda || '',
                    otras_mascotas: b.otras ?? '',
                });

                const g = estado.gatos.find((x) => x.id === id);
                if (g) { g.mi_estado = 'pendiente'; g.pendientes = (g.pendientes || 0) + 1; }
                estado.formAbierto = null;
                delete estado.borradores[id];
                estado.avisos[id] = 'Solicitud enviada.';
            } catch (err) {
                if (err.estado === 401) {
                    estado.enviando = null;
                    pintarTodo();
                    await pedirLogin();
                    return;
                }
                estado.errores[id] = err.message;
            }

            estado.enviando = null;
            pintarTodo();
        }

        // ───── Render: general ─────
        function pintarTodo() {
            pintarGruposFiltro();

            $('adBorrar').classList.toggle('d-none', estado.busqueda === '');

            const texto = estado.cargando
                ? 'Cargando gatos…'
                : estado.error
                    ? ''
                    : hayFiltros()
                        ? `Mostrando ${filtrados().length} de ${estado.gatos.length} ${estado.gatos.length === 1 ? 'gato' : 'gatos'}`
                        : `${estado.gatos.length} ${estado.gatos.length === 1 ? 'gato' : 'gatos'}`;
            $('adEstado').textContent = texto;
            $('adLimpiar').classList.toggle('d-none', !(hayFiltros() && !estado.cargando && !estado.error));

            $('adError').classList.toggle('d-none', !estado.error || estado.cargando);
            $('adError').classList.toggle('d-flex', estado.error && !estado.cargando);

            const lista = $('adLista');

            if (estado.cargando) {
                lista.innerHTML = [0, 1, 2].map(() => `
                    <li class="col" aria-hidden="true">
                        <div class="ad-card placeholder-glow">
                            <div class="ad-foto-wrap"><span class="placeholder w-100 h-100 d-block"></span></div>
                            <div class="ad-cuerpo">
                                <span class="placeholder col-6 mb-2"></span>
                                <span class="placeholder col-8 mb-3"></span>
                                <span class="placeholder col-12 mb-1"></span>
                                <span class="placeholder col-10 mb-4"></span>
                                <span class="placeholder col-5 btn btn-sm disabled"></span>
                            </div>
                        </div>
                    </li>`).join('');
            } else if (estado.error) {
                lista.innerHTML = '';
            } else {
                const listaFiltrada = filtrados();
                lista.innerHTML = listaFiltrada.map(tarjeta).join('');
                lista.querySelectorAll('img').forEach((img) => {
                    img.addEventListener('error', () => {
                        img.replaceWith(divFotoVacia(img.alt));
                    }, { once: true });
                });
            }

            // vacío
            const listaFiltrada = filtrados();
            const vacio = !estado.cargando && !estado.error && listaFiltrada.length === 0;
            $('adVacio').classList.toggle('d-none', !vacio);
            if (vacio) {
                if (estado.gatos.length === 0) {
                    $('adVacioTitulo').textContent = 'Por ahora no hay gatos en adopción';
                    $('adVacioTexto').textContent = 'Cuando un albergue publique una ficha aparecerá aquí.';
                    $('adVerTodos').classList.add('d-none');
                } else {
                    $('adVacioTitulo').textContent = 'No encontramos gatos con esos criterios';
                    $('adVacioTexto').textContent = 'Revisa la ortografía, prueba con una palabra más corta o cambia los filtros.';
                    $('adVerTodos').classList.toggle('d-none', !hayFiltros());
                }
            }
        }

        function divFotoVacia(alt) {
            const m = alt.match(/Foto de (.+)/);
            const nombre = m ? m[1] : 'Gato';
            const div = document.createElement('div');
            div.className = 'ad-foto ad-foto--vacia';
            div.setAttribute('role', 'img');
            div.setAttribute('aria-label', 'Sin foto de ' + nombre);
            div.innerHTML = `<span aria-hidden="true">${esc(nombre.trim().charAt(0).toUpperCase())}</span>`;
            return div;
        }

        // ───── Eventos ─────
        inputBusqueda.addEventListener('input', (e) => {
            estado.busqueda = e.target.value;
            pintarTodo();
        });

        $('adBorrar').addEventListener('click', () => {
            estado.busqueda = '';
            inputBusqueda.value = '';
            pintarTodo();
            inputBusqueda.focus();
        });

        // Delegación para filtros (chips)
        seccion.addEventListener('click', (e) => {
            const chip = e.target.closest('[data-filtro-grupo]');
            if (chip) {
                const grupo = chip.dataset.filtroGrupo;
                const valor = chip.dataset.filtroValor;
                if (grupo === 'ad-g-estado') {
                    estado.filtroEstado = (estado.filtroEstado === valor) ? 'todos' : valor;
                } else if (grupo === 'ad-g-sexo') {
                    estado.filtroSexo = (estado.filtroSexo === valor) ? 'todos' : valor;
                }
                pintarTodo();
                return;
            }

            // "Leer más"
            const btnLeer = e.target.closest('[data-leer]');
            if (btnLeer) {
                const id = Number(btnLeer.dataset.leer);
                estado.leidas[id] = !estado.leidas[id];
                pintarTodo();
                return;
            }

            // Abrir / cerrar el formulario de solicitud
            const btnForm = e.target.closest('[data-toggle-form]');
            if (btnForm) {
                alternarFormulario(Number(btnForm.dataset.toggleForm));
                return;
            }

            // Ir al perfil (seguimiento de solicitudes)
            if (e.target.closest('[data-ir-perfil]')) {
                cargarPaginaProtegida(PAGINA_PERFIL);
            }
        });

        // Guarda lo escrito para que no se pierda si la lista se vuelve a pintar.
        seccion.addEventListener('input', (e) => {
            const campo = e.target.closest('[data-borrador]');
            const form = e.target.closest('[data-form-solicitud]');
            if (!campo || !form) return;
            const id = Number(form.dataset.formSolicitud);
            estado.borradores[id] = { ...(estado.borradores[id] || {}), [campo.dataset.borrador]: campo.value };
        });

        seccion.addEventListener('submit', (e) => {
            const form = e.target.closest('[data-form-solicitud]');
            if (!form) return;
            e.preventDefault();
            enviarSolicitud(Number(form.dataset.formSolicitud));
        });

        $('adLimpiar').addEventListener('click', limpiarFiltros);
        $('adVerTodos').addEventListener('click', limpiarFiltros);
        $('adReintentar').addEventListener('click', cargar);

        // ───── Inicio ─────
        cargar();
    };

})();