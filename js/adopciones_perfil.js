
 // =====================================================================
 // adopciones_perfil.js
 // Sección "Adopciones" dentro de la página Perfil.
 //
 // Requiere auth.js (llamarApi, sesionUsuario, obtenerSesion).
 // Compatible con Bootstrap 5.3.8 y Bootstrap Icons.
 // =====================================================================

(function () {

    const API = 'api/solicitudes_adopcion.php';

    const ETIQUETAS = {
        pendiente:  ['En revisión', 'text-bg-warning'],
        aceptada:   ['Aceptada', 'text-bg-success'],
        rechazada:  ['Rechazada', 'text-bg-danger'],
        cancelada:  ['Cancelada', 'text-bg-secondary'],
        completada: ['Adopción completada', 'text-bg-primary'],
    };

    const VIVIENDA = {
        casa: 'Casa',
        departamento: 'Departamento',
        otro: 'Otro tipo de vivienda'
    };

    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => (
        {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        }[c]
    ));

    const digitos = (t = '') => String(t).replace(/\D/g, '');

    const telFormato = (t = '') => {
        const d = digitos(t);

        return d.length === 10
            ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`
            : (t || '');
    };

    const fecha = (s) => {
        if (!s) return '';

        const d = new Date(String(s).replace(' ', 'T'));

        return isNaN(d)
            ? s
            : d.toLocaleDateString('es-MX', {
                day: 'numeric',
                month: 'short',
                year: 'numeric'
            });
    };

    const edad = (e) => {
        if (!e) return null;

        const t = String(e).trim();

        return /^\d+$/.test(t)
            ? `${t} ${t === '1' ? 'año' : 'años'}`
            : t;
    };

    const badge = (est, extra = '') => {
        const [txt, clase] = ETIQUETAS[est] || [
            est,
            'text-bg-secondary'
        ];

        return `<span class="badge ${clase}">${esc(extra || txt)}</span>`;
    };

    // =================================================================
    // MINIATURA DEL ANIMAL
    // =================================================================

    const miniatura = (a) => a.imagen_url
        ? `<img
                src="${esc(a.imagen_url)}"
                alt="Foto de ${esc(a.nombre)}"
                class="rounded flex-shrink-0"
                style="width:72px;height:72px;object-fit:cover"
                loading="lazy">`

        : `<div
                class="rounded flex-shrink-0 d-flex align-items-center justify-content-center fw-semibold fs-3 bg-success-subtle text-success"
                style="width:72px;height:72px"
                role="img"
                aria-label="Sin foto de ${esc(a.nombre)}">
                ${esc((a.nombre || '?').trim().charAt(0).toUpperCase())}
           </div>`;

    // =================================================================
    // BLOQUE DE CONTACTO
    // =================================================================

    function bloqueContacto(titulo, c, nota) {

        const nombre = [c.nombre, c.apellidos]
            .filter(Boolean)
            .join(' ');

        const mapa = c.direccion
            ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.direccion)}`
            : null;

        return `
            <div class="border border-success-subtle bg-success-subtle rounded p-3 mt-3">

                <p class="fw-semibold mb-1">
                    ${esc(titulo)}
                </p>

                ${nota
                    ? `<p class="small mb-2">${esc(nota)}</p>`
                    : ''}

                ${c.organizacion
                    ? `<p class="mb-0 fw-semibold">${esc(c.organizacion)}</p>`
                    : ''}

                ${nombre
                    ? `<p class="mb-0">${esc(nombre)}</p>`
                    : ''}

                ${c.direccion
                    ? `<p class="mb-0 small">
                        ${esc(c.direccion)}
                        ${c.horario ? ' · ' + esc(c.horario) : ''}
                       </p>`
                    : ''}

                ${c.telefono
                    ? `<p class="small mb-0 mt-2">
                        <span class="fw-semibold">Teléfono:</span>
                        ${esc(telFormato(c.telefono))}
                       </p>`
                    : ''}

                ${c.email
                    ? `<p class="small mb-0">
                        <span class="fw-semibold">Correo:</span>
                        ${esc(c.email)}
                       </p>`
                    : ''}

                ${mapa
                    ? `<div class="mt-2">
                        <a
                            class="btn btn-sm btn-outline-success"
                            href="${esc(mapa)}"
                            target="_blank"
                            rel="noopener noreferrer">
                            <i class="bi bi-geo-alt me-1"></i>
                            Cómo llegar
                        </a>
                       </div>`
                    : ''}

            </div>`;
    }

    // =================================================================
    // INICIALIZACIÓN
    // =================================================================

    async function montar() {

        const pagina = document.getElementById('perfilPage');

        if (!pagina || pagina.dataset.adopcionesInit === 'true') {
            return;
        }

        pagina.dataset.adopcionesInit = 'true';

        const usuario =
            (typeof sesionUsuario !== 'undefined' && sesionUsuario)
            || await obtenerSesion();

        if (!usuario || !document.body.contains(pagina)) {
            return;
        }

        const raiz = pagina.querySelector('#perfilAdopciones');

        if (!raiz) return;

        iniciar(raiz, usuario, pagina);
    }

    // =================================================================
    // LÓGICA PRINCIPAL
    // =================================================================

    function iniciar(raiz, usuario, pagina) {

        // Cualquier usuario puede publicar animales, así que todos pueden recibir solicitudes.
        const puedeRecibir = true;

        const st = {
            tab: 'enviadas',
            enviadas: [],
            recibidas: [],
            cargando: true,
            error: '',
            aviso: '',
            confirmar: null,
            ocupado: false,
            historial: {},
            errEnv: '',   // error al cargar "las que hice"
            errRec: ''    // error al cargar "las que recibí"
        };

        raiz.innerHTML = `
            <h3 class="mb-1" id="adpTitulo"></h3>
            <p class="text-body-secondary mb-4" id="adpSubtitulo"></p>
            <div id="adpAviso" role="status" aria-live="polite"></div>
            <div id="adpPanel"></div>
        `;

        pagina.querySelector('#perfilNavRecibidas')
            ?.classList.toggle('d-none', !puedeRecibir);

        // =================================================================
        // CAMBIO DE VISTAS
        // perfil_vistas.js muestra/oculta las secciones y avisa con el
        // evento "perfil:vista". Aquí solo se elige qué lista pintar.
        // =================================================================

        function alCambiarVista(vista) {

            if (vista !== 'enviadas' && vista !== 'recibidas') return;

            st.tab = vista;
            st.aviso = '';
            st.error = '';
            st.confirmar = null;

            pintar();
        }

        function escucharVista(e) {

            // Si el perfil ya no está en pantalla, deja de escuchar.
            if (!document.body.contains(pagina)) {
                document.removeEventListener('perfil:vista', escucharVista);
                return;
            }

            alCambiarVista(e.detail.vista);
        }

        document.addEventListener('perfil:vista', escucharVista);

        // Si otra página pidió abrir una vista antes de que esto cargara.
        const vistaPrevia = pagina.dataset.vistaActual;
        if (vistaPrevia === 'recibidas') st.tab = 'recibidas';

        const $ = (id) => raiz.querySelector('#' + id);

        // =================================================================
        // IMÁGENES ROTAS
        // =================================================================

        raiz.addEventListener('error', (e) => {

            if (e.target.tagName !== 'IMG') return;

            const letra = (
                e.target.alt
                    .replace(/^Foto de /, '')
                    .trim()
                    .charAt(0) || '?'
            ).toUpperCase();

            const d = document.createElement('div');

            d.className = `
                rounded flex-shrink-0
                d-flex align-items-center justify-content-center
                fw-semibold fs-3 bg-success-subtle text-success
            `;

            d.style.cssText = 'width:72px;height:72px';
            d.textContent = letra;

            e.target.replaceWith(d);

        }, true);

        // =================================================================
        // CARGAR SOLICITUDES
        // =================================================================

        async function cargar() {

            st.cargando = true;
            st.error = '';

            pintar();

            st.errEnv = '';
            st.errRec = '';

            // Cada lista se carga por separado: si una falla, la otra se muestra igual.
            const [env, rec] = await Promise.allSettled([
                llamarApi(API, { accion: 'mis_solicitudes' }),
                puedeRecibir
                    ? llamarApi(API, { accion: 'recibidas' })
                    : Promise.resolve({ solicitudes: [] })
            ]);

            if (env.status === 'fulfilled') {
                st.enviadas = env.value.solicitudes || [];
            } else {
                st.enviadas = [];
                st.errEnv = env.reason?.message
                    || 'No se pudieron cargar las solicitudes que hiciste.';
            }

            if (rec.status === 'fulfilled') {
                st.recibidas = rec.value.solicitudes || [];
            } else {
                st.recibidas = [];
                st.errRec = rec.reason?.message
                    || 'No se pudieron cargar las solicitudes recibidas.';
            }

            st.cargando = false;

            pintar();
        }

        // =================================================================
        // EJECUTAR ACCIONES
        // =================================================================

        async function ejecutar(accion, id, motivo) {

            if (st.ocupado) return;

            st.ocupado = true;
            st.error = '';

            pintar();

            try {

                const r = await llamarApi(API, {
                    accion,
                    id,
                    motivo: motivo || ''
                });

                st.aviso = r.mensaje || 'Listo.';
                st.confirmar = null;
                st.historial = {};

            } catch (err) {

                st.error = err.message;
                st.confirmar = null;

            }

            st.ocupado = false;

            await cargar();
        }

        // =================================================================
        // VER U OCULTAR SEGUIMIENTO
        // =================================================================

        async function alternarHistorial(id) {

            if (st.historial[id]) {

                delete st.historial[id];

                pintar();

                return;
            }

            st.historial[id] = 'cargando';

            pintar();

            try {

                const r = await llamarApi(API, {
                    accion: 'historial',
                    id
                });

                st.historial[id] = r.historial || [];

            } catch (err) {

                delete st.historial[id];
                st.error = err.message;

            }

            pintar();
        }

        // =================================================================
        // PANEL DE HISTORIAL
        // =================================================================

        function panelHistorial(id) {

            const h = st.historial[id];

            if (!h) return '';

            if (h === 'cargando') {
                return `
                    <p class="small text-body-secondary mt-2 mb-0">
                        Cargando seguimiento…
                    </p>
                `;
            }

            if (!h.length) {
                return `
                    <p class="small text-body-secondary mt-2 mb-0">
                        Todavía no hay movimientos registrados.
                    </p>
                `;
            }

            return `
                <ol class="list-unstyled small border-start ps-3 mt-3 mb-0">

                    ${h.map((e) => {

                        const quien = e.actor_id === usuario.id
                            ? 'Tú'
                            : (e.actor_nombre || 'Alguien');

                        const [txt] = ETIQUETAS[e.estado_nuevo]
                            || [e.estado_nuevo];

                        return `
                            <li class="mb-3">

                                <span class="fw-semibold">
                                    ${esc(txt)}
                                </span>

                                <span class="text-body-secondary">
                                    · ${esc(fecha(e.created_at))}
                                    · ${esc(quien)}
                                </span>

                                ${e.nota
                                    ? `<br><span>${esc(e.nota)}</span>`
                                    : ''}

                            </li>
                        `;

                    }).join('')}

                </ol>
            `;
        }

        // =================================================================
        // PANEL DE CONFIRMACIÓN
        // =================================================================

        function panelConfirmar(s, nombrePersona) {

            if (!st.confirmar || st.confirmar.id !== s.id) {
                return '';
            }

            const { accion } = st.confirmar;

            const textos = {

                cancelar: [
                    '¿Cancelar tu solicitud?',
                    'Podrás volver a solicitar este animal más adelante.',
                    'Sí, cancelar solicitud',
                    'btn-danger',
                    true
                ],

                rechazar: [
                    '¿Rechazar esta solicitud?',
                    s.estado === 'aceptada'
                        ? 'El animal volverá a estar disponible para elegir a otra persona.'
                        : 'La persona verá que fue rechazada.',
                    'Sí, rechazar',
                    'btn-danger',
                    true
                ],

                aceptar: [
                    `¿Elegir a ${nombrePersona}?`,
                    'El animal pasará a "En proceso" y esta persona podrá ver tus datos de contacto.',
                    'Sí, elegir a esta persona',
                    'btn-success',
                    false
                ],

                completar: [
                    '¿La adopción ya se concretó?',
                    'El animal quedará como adoptado y las demás solicitudes pendientes se rechazarán.',
                    'Sí, adopción completada',
                    'btn-success',
                    false
                ]

            }[accion];

            return `
                <div
                    class="border rounded p-3 mt-3 bg-body-tertiary"
                    role="group"
                    aria-label="Confirmar acción">

                    <p class="fw-semibold mb-1">
                        ${esc(textos[0])}
                    </p>

                    <p class="small mb-2">
                        ${esc(textos[1])}
                    </p>

                    ${textos[4]
                        ? `
                            <label
                                class="form-label small mb-1"
                                for="adpMotivo-${s.id}">
                                Motivo (opcional)
                            </label>

                            <textarea
                                id="adpMotivo-${s.id}"
                                class="form-control form-control-sm mb-2"
                                rows="2"
                                maxlength="500"></textarea>
                        `
                        : ''
                    }

                    <div class="d-flex flex-wrap gap-2">

                        <button
                            type="button"
                            class="btn btn-sm ${textos[3]}"
                            data-confirmar-si="${s.id}"
                            ${st.ocupado ? 'disabled' : ''}>
                            ${esc(textos[2])}
                        </button>

                        <button
                            type="button"
                            class="btn btn-sm btn-outline-secondary"
                            data-confirmar-no>
                            Volver
                        </button>

                    </div>

                </div>
            `;
        }

        // =================================================================
        // BOTÓN DE SEGUIMIENTO
        // =================================================================

        const btnHistorial = (id) => `
            <button
                type="button"
                class="btn btn-sm btn-outline-success d-inline-flex align-items-center gap-2"
                data-historial="${id}"
                aria-expanded="${!!st.historial[id]}">

                <i class="bi ${st.historial[id]
                    ? 'bi-chevron-up'
                    : 'bi-clock-history'}"></i>

                <span>
                    ${st.historial[id]
                        ? 'Ocultar seguimiento'
                        : 'Seguimiento de la solicitud'}
                </span>

            </button>
        `;

        // =================================================================
        // PESTAÑA: MIS SOLICITUDES
        // =================================================================

        function tarjetaEnviada(s) {

            const a = s.animal;

            const activa = ['pendiente', 'aceptada'].includes(s.estado);

            const enEspera =
                s.estado === 'pendiente' &&
                a.estado === 'En proceso';

            const resumen = [
                a.raza,
                a.sexo,
                edad(a.edad)
            ].filter(Boolean).join(' · ');

            let mensajeEstado = '';

            if (s.estado === 'pendiente') {

                mensajeEstado = enEspera
                    ? 'Quien publica ya eligió a otra persona. Sigues en lista de espera por si ese trámite no se concreta.'
                    : 'Quien publica está revisando las solicitudes. Aquí verás la respuesta.';

            } else if (s.estado === 'rechazada') {

                mensajeEstado = s.motivo
                    ? `Motivo: ${s.motivo}`
                    : 'No fue seleccionada esta vez.';

            } else if (s.estado === 'cancelada') {

                mensajeEstado = 'Cancelaste esta solicitud.' +
                    (s.motivo ? ` Motivo: ${s.motivo}` : '');

            } else if (s.estado === 'completada') {

                mensajeEstado = `¡Felicidades! ${a.nombre} ya es parte de tu familia.`;

            }

            return `
                <article class="card mb-3">

                    <div class="card-body">

                        <div class="d-flex gap-3">

                            ${miniatura(a)}

                            <div class="flex-grow-1">

                                <div class="d-flex flex-wrap justify-content-between gap-2">

                                    <h3 class="h5 mb-0">
                                        ${esc(a.nombre)}
                                    </h3>

                                    ${badge(
                                        s.estado,
                                        enEspera ? 'En lista de espera' : ''
                                    )}

                                </div>

                                ${resumen
                                    ? `<p class="text-body-secondary small mb-1">${esc(resumen)}</p>`
                                    : ''}

                                <p class="small mb-1">
                                    Solicitud enviada el ${esc(fecha(s.created_at))}
                                </p>

                                ${mensajeEstado
                                    ? `<p class="small mb-0">${esc(mensajeEstado)}</p>`
                                    : ''}

                            </div>

                        </div>

                        ${s.contacto
                            ? bloqueContacto(
                                s.estado === 'completada'
                                    ? 'Datos de contacto'
                                    : '¡Te eligieron! Ponte en contacto',

                                s.contacto,

                                s.estado === 'aceptada'
                                    ? 'Comunícate para coordinar cuándo conocer a ' + a.nombre + ' y los pasos para adoptarlo.'
                                    : ''
                            )
                            : ''
                        }

                        <details
                            class="mt-3"
                            data-detalle="mensaje-${s.id}">

                            <summary class="small">
                                Lo que escribiste
                            </summary>

                            <p
                                class="small mt-2 mb-0"
                                style="white-space:pre-line">
                                ${esc(s.mensaje)}
                            </p>

                        </details>

                        <div class="d-flex flex-wrap gap-2 align-items-center mt-3">

                            ${btnHistorial(s.id)}

                            ${activa
                                ? `
                                    <button
                                        type="button"
                                        class="btn btn-sm btn-outline-danger"
                                        data-pedir="cancelar"
                                        data-id="${s.id}">
                                        Cancelar solicitud
                                    </button>
                                `
                                : ''
                            }

                        </div>

                        ${panelConfirmar(s, '')}

                        ${panelHistorial(s.id)}

                    </div>

                </article>
            `;
        }

        function vistaEnviadas() {

            if (!st.enviadas.length) {

                return `
                    <div class="text-center py-4">

                        <p class="h6">
                            Aún no has enviado ninguna solicitud de adopción
                        </p>

                        <p class="text-body-secondary mb-0">
                            Cuando solicites adoptar un animal aparecerá aquí con su seguimiento.
                        </p>

                    </div>
                `;
            }

            return st.enviadas.map(tarjetaEnviada).join('');
        }

        // =================================================================
        // PESTAÑA: SOLICITUDES RECIBIDAS
        // =================================================================

        function filaRecibida(s) {

            const p = s.solicitante;

            const nombre = [
                p.nombre,
                p.apellidos
            ].filter(Boolean).join(' ') || 'Solicitante';

            const a = s.animal;

            const detalles = [

                s.tipo_vivienda
                    ? VIVIENDA[s.tipo_vivienda] || s.tipo_vivienda
                    : null,

                s.otras_mascotas === true
                    ? 'Tiene otras mascotas'
                    : (
                        s.otras_mascotas === false
                            ? 'No tiene otras mascotas'
                            : null
                    )

            ].filter(Boolean);

            let acciones = '';

            if (s.estado === 'pendiente') {

                const libre = a.estado === 'Disponible';

                acciones = `
                    <button
                        type="button"
                        class="btn btn-sm btn-success"
                        data-pedir="aceptar"
                        data-id="${s.id}"
                        ${libre ? '' : 'disabled'}
                        ${libre ? '' : 'title="Ya elegiste a otra persona para este animal"'}>
                        <i class="bi bi-check-lg me-1"></i>
                        Elegir a esta persona
                    </button>

                    <button
                        type="button"
                        class="btn btn-sm btn-outline-danger"
                        data-pedir="rechazar"
                        data-id="${s.id}">
                        <i class="bi bi-x-lg me-1"></i>
                        Rechazar
                    </button>
                `;

            } else if (s.estado === 'aceptada') {

                acciones = `
                    <button
                        type="button"
                        class="btn btn-sm btn-success"
                        data-pedir="completar"
                        data-id="${s.id}">
                        <i class="bi bi-check-circle me-1"></i>
                        Adopción completada
                    </button>

                    <button
                        type="button"
                        class="btn btn-sm btn-outline-danger"
                        data-pedir="rechazar"
                        data-id="${s.id}">
                        Liberar / rechazar
                    </button>
                `;

            }

            return `
                <div class="border rounded p-3 mb-2">

                    <div class="d-flex flex-wrap justify-content-between gap-2">

                        <div>

                            <p class="fw-semibold mb-0">
                                ${esc(nombre)}
                            </p>

                            <p class="small text-body-secondary mb-0">

                                Solicitó el ${esc(fecha(s.created_at))}

                                ${detalles.length
                                    ? ' · ' + esc(detalles.join(' · '))
                                    : ''
                                }

                            </p>

                        </div>

                        ${badge(s.estado)}

                    </div>

                    <p
                        class="small mt-2 mb-2"
                        style="white-space:pre-line">
                        ${esc(s.mensaje)}
                    </p>

                    ${s.motivo && ['rechazada', 'cancelada'].includes(s.estado)
                        ? `
                            <p class="small text-body-secondary mb-2">
                                Motivo: ${esc(s.motivo)}
                            </p>
                        `
                        : ''
                    }

                    ${(s.estado === 'aceptada' || s.estado === 'completada')
                        ? bloqueContacto(
                            'Datos de contacto de ' + nombre,
                            {
                                nombre: '',
                                telefono: p.telefono,
                                email: p.email
                            },
                            s.estado === 'aceptada'
                                ? 'Ponte en contacto para coordinar la entrega.'
                                : ''
                        )
                        : ''
                    }

                    <div class="d-flex flex-wrap gap-2 align-items-center mt-2">

                        ${acciones}

                        ${btnHistorial(s.id)}

                    </div>

                    ${panelConfirmar(s, nombre)}

                    ${panelHistorial(s.id)}

                </div>
            `;
        }

        function vistaRecibidas() {

            if (!st.recibidas.length) {

                return `
                    <div class="text-center py-4">

                        <p class="h6">
                            Todavía no recibes solicitudes
                        </p>

                        <p class="text-body-secondary mb-0">
                            Cuando alguien quiera adoptar uno de tus animales lo verás aquí.
                        </p>

                    </div>
                `;
            }

            // Agrupar solicitudes por animal.
            const grupos = new Map();

            st.recibidas.forEach((s) => {

                if (!grupos.has(s.animal.id)) {

                    grupos.set(s.animal.id, {
                        animal: s.animal,
                        items: []
                    });

                }

                grupos.get(s.animal.id).items.push(s);

            });

            return [...grupos.values()].map(({ animal, items }) => {

                const vigentes = items.filter((s) =>
                    ['pendiente', 'aceptada'].includes(s.estado)
                );

                const cerradas = items.filter((s) =>
                    !['pendiente', 'aceptada'].includes(s.estado)
                );

                const hayAceptada = items.some((s) =>
                    s.estado === 'aceptada'
                );

                const claseAnimal = {
                    Disponible: 'text-bg-success',
                    'En proceso': 'text-bg-warning',
                    Adoptado: 'text-bg-secondary'
                }[animal.estado] || 'text-bg-secondary';

                return `
                    <article class="card mb-4">

                        <div class="card-body">

                            <div class="d-flex gap-3 align-items-center mb-3">

                                ${miniatura(animal)}

                                <div>

                                    <h3 class="h5 mb-1">
                                        ${esc(animal.nombre)}
                                    </h3>

                                    <span class="badge ${claseAnimal}">
                                        ${esc(animal.estado)}
                                    </span>

                                    <span class="small text-body-secondary ms-1">
                                        ${vigentes.length}
                                        ${vigentes.length === 1
                                            ? 'solicitud vigente'
                                            : 'solicitudes vigentes'
                                        }
                                    </span>

                                </div>

                            </div>

                            ${hayAceptada
                                ? `
                                    <p class="small text-body-secondary">
                                        Ya elegiste a una persona. Si el trámite no se concreta puedes liberarla y elegir a otra.
                                    </p>
                                `
                                : ''
                            }

                            ${vigentes.length
                                ? vigentes.map(filaRecibida).join('')
                                : '<p class="small text-body-secondary">No hay solicitudes vigentes.</p>'
                            }

                            ${cerradas.length
                                ? `
                                    <details
                                        class="mt-3"
                                        data-detalle="historial-${animal.id}">

                                        <summary class="d-flex align-items-center justify-content-between border rounded p-3 bg-body-tertiary"
                                                 style="cursor:pointer;list-style:none;">

                                            <span class="d-flex align-items-center gap-2">

                                                <i class="bi bi-archive text-secondary"></i>

                                                <span class="fw-semibold">
                                                    Solicitudes anteriores
                                                </span>

                                                <span class="badge text-bg-secondary">
                                                    ${cerradas.length}
                                                </span>

                                            </span>

                                            <i class="bi bi-chevron-down text-secondary"></i>

                                        </summary>

                                        <div class="mt-3 ps-2">
                                            ${cerradas.map(filaRecibida).join('')}
                                        </div>

                                    </details>
                                `
                                : ''
                            }

                        </div>

                    </article>
                `;

            }).join('');
        }

        // =================================================================
        // RENDERIZADO
        // Conserva abiertos los elementos details al actualizar.
        // =================================================================

        function pintar() {

            const pendientesRecibidas = st.recibidas.filter(
                (s) => s.estado === 'pendiente'
            ).length;

            const contador = pagina.querySelector('#perfilNavRecibidasContador');

            if (contador) {

                contador.textContent = pendientesRecibidas;

                contador.classList.toggle(
                    'd-none',
                    pendientesRecibidas === 0
                );

            }

            const enRecibidas =
                st.tab === 'recibidas' && puedeRecibir;

            $('adpTitulo').textContent = enRecibidas
                ? 'Solicitudes recibidas'
                : 'Solicitudes de adopción que hice';

            $('adpSubtitulo').textContent = enRecibidas
                ? 'Personas que quieren adoptar a tus animales. Elige a una por animal.'
                : 'Sigue el estado de los animales que has solicitado.';

            $('adpAviso').innerHTML =

                (st.aviso
                    ? `<div class="alert alert-success py-2">${esc(st.aviso)}</div>`
                    : ''
                ) +

                (st.error
                    ? `<div class="alert alert-danger py-2" role="alert">${esc(st.error)}</div>`
                    : ''
                );

            const panel = $('adpPanel');

            // Guardar los detalles que estaban abiertos.
            const detallesAbiertos = new Set(

                [...panel.querySelectorAll('details[data-detalle]')]

                    .filter((detalle) => detalle.open)

                    .map((detalle) => detalle.dataset.detalle)

            );

            // Actualizar el panel.
            const errorDeLaLista = enRecibidas ? st.errRec : st.errEnv;

            panel.innerHTML = st.cargando

                ? '<p class="text-body-secondary">Cargando solicitudes…</p>'

                : (
                    errorDeLaLista
                        ? `<div class="alert alert-danger" role="alert">
                                <p class="mb-2">${esc(errorDeLaLista)}</p>
                                <button type="button" class="btn btn-sm btn-outline-danger" data-reintentar>
                                    Reintentar
                                </button>
                           </div>`
                        : (
                            enRecibidas
                                ? vistaRecibidas()
                                : vistaEnviadas()
                        )
                );

            // Restaurar los detalles abiertos.
            panel.querySelectorAll('details[data-detalle]').forEach((detalle) => {

                detalle.open = detallesAbiertos.has(
                    detalle.dataset.detalle
                );

            });

        }

        // =================================================================
        // EVENTOS
        // =================================================================

        raiz.addEventListener('click', (e) => {

            // Solicitar una acción.
            const pedir = e.target.closest('[data-pedir]');

            if (pedir) {

                st.aviso = '';
                st.error = '';

                st.confirmar = {
                    accion: pedir.dataset.pedir,
                    id: Number(pedir.dataset.id)
                };

                pintar();

                return;
            }

            // Reintentar la carga de las listas.
            if (e.target.closest('[data-reintentar]')) {

                cargar();

                return;
            }

            // Cancelar confirmación.
            if (e.target.closest('[data-confirmar-no]')) {

                st.confirmar = null;

                pintar();

                return;
            }

            // Confirmar acción.
            const si = e.target.closest('[data-confirmar-si]');

            if (si && st.confirmar) {

                const id = Number(si.dataset.confirmarSi);

                const motivo = raiz
                    .querySelector(`#adpMotivo-${id}`)
                    ?.value.trim() || '';

                ejecutar(
                    st.confirmar.accion,
                    id,
                    motivo
                );

                return;
            }

            // Ver u ocultar seguimiento.
            const h = e.target.closest('[data-historial]');

            if (h) {

                alternarHistorial(
                    Number(h.dataset.historial)
                );

            }

        });

        // Carga inicial.
        cargar();
    }

    // =================================================================
    // OBSERVAR PÁGINAS CARGADAS DINÁMICAMENTE
    // =================================================================

    new MutationObserver(() => {

        if (document.getElementById('perfilPage')) {
            montar();
        }

    }).observe(document.body, {
        childList: true,
        subtree: true
    });

    if (document.getElementById('perfilPage')) {
        montar();
    }

})();
