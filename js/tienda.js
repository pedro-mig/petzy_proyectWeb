// =====================================================================
// tienda.js: catálogo, carrito y pedido (PHP + MySQL, sin React/Supabase).
// =====================================================================

(function () {

    const MENU = [
        { titulo: 'Alimentos',       items: ['Perro', 'Gato'] },
        { titulo: 'Cuidado',         items: ['Higiene', 'Salud'] },
        { titulo: 'Material',        items: ['Correas y collares', 'Camas y casas'] },
        { titulo: 'Entretenimiento', items: ['Juguetes perro', 'Juguetes gato'] },
    ];

    const METODOS = [
        {
            valor: 'tarjeta',
            titulo: 'Pagar con tarjeta',
            detalle: 'Pagas ahora con tu tarjeta y después pasas a recoger tu pedido.',
        },
        {
            valor: 'recoger',
            titulo: 'Pagar al recoger',
            detalle: 'Pagas en la tienda cuando pases por tu pedido. Tienes 24 horas; si no pasas, el pedido se cancela automáticamente.',
        },
    ];

    const MAX_POR_PRODUCTO = 10;
    const POCAS_EXISTENCIAS = 5;

    const IMG_RESPALDO =
        'data:image/svg+xml;utf8,' +
        encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300">' +
            '<rect width="100%" height="100%" fill="#f1f3f5"/>' +
            '<text x="50%" y="50%" fill="#868e96" font-family="sans-serif" font-size="16" text-anchor="middle">Sin imagen</text>' +
            '</svg>'
        );

    const moneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
    const formatoFecha = new Intl.DateTimeFormat('es-MX', { dateStyle: 'full', timeStyle: 'short' });

    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => (
        { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]
    ));

    const tope = (producto) => Math.min(MAX_POR_PRODUCTO, Number(producto.existencias ?? MAX_POR_PRODUCTO));

    function leerCarritoGuardado() {
        try { return JSON.parse(localStorage.getItem('petzy-carrito')) || {}; }
        catch { return {}; }
    }

    window.iniciarTienda = function (raiz) {

        const seccion = raiz || document.getElementById('tienda');
        if (!seccion || seccion.dataset.inicializado === 'true') return;
        seccion.dataset.inicializado = 'true';

        const $ = (id) => seccion.querySelector('#' + id);

        // --- navbar sticky ---
        const nav = document.querySelector('#navbar nav');
        seccion.style.setProperty('--alto-nav', (nav ? nav.offsetHeight : 0) + 'px');

        // ───────── ESTADO ─────────
        const estado = {
            productos: [],
            cargando: true,
            error: false,

            busqueda: '',
            categoriaActiva: 'Todos',
            orden: 'relevancia',
            grupoAbierto: null,

            carrito: leerCarritoGuardado(),   // { [id]: { producto, cantidad } }
            carritoAbierto: false,
            paso: 'carrito',                  // 'carrito' | 'pago' | 'confirmacion'
            metodo: null,
            procesando: false,
            errorPedido: '',
            pedidosCreados: [],
            tarjeta: { nombre: '', numero: '', vence: '', cvv: '' },
            aviso: null,
        };

        let temporizadorAviso = null;

        const inputBusqueda = $('tiendaBuscador');

        // ───────── SESIÓN: para comprar hay que iniciar sesión ─────────
        function pintarAvisoSesion() {
            $('tiendaAvisoSesion').classList.toggle('d-none', !!sesionUsuario);
        }

        function irALogin() {
            paginaPendiente = 'pages/tienda.html';   // al entrar, vuelve a la tienda
            cargarPagina('pages/formularios/login.html');
        }

        $('tiendaIrLogin').addEventListener('click', irALogin);
        pintarAvisoSesion();
        obtenerSesion().then(() => { actualizarNavbar(); pintarAvisoSesion(); });

        // ───────── ATAJOS ─────────
        if (window.__tiendaTecla) window.removeEventListener('keydown', window.__tiendaTecla);
        window.__tiendaTecla = (e) => {
            const enCampo = ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName);
            if (e.key === '/' && !enCampo) {
                e.preventDefault();
                inputBusqueda.focus();
            }
            if (e.key === 'Escape' && estado.carritoAbierto && !estado.procesando) {
                cerrarCarrito();
            }
        };
        window.addEventListener('keydown', window.__tiendaTecla);

        // ───────── DATOS ─────────
        async function cargarProductos(silencioso = false) {
            if (!silencioso) { estado.cargando = true; pintarTodo(); }
            estado.error = false;

            try {
                const resp = await fetch('api/tienda.php?accion=listar');
                const res = await resp.json();
                if (!resp.ok || !res.exito) throw new Error(res.mensaje || 'Error al cargar.');
                estado.productos = res.productos || [];
            } catch (e) {
                console.error(e);
                estado.error = true;
            }

            estado.cargando = false;
            ajustarCarritoAExistencias();
            pintarTodo();
        }

        function ajustarCarritoAExistencias() {
            if (estado.error) return;
            let cambio = false;
            const nuevo = {};
            Object.values(estado.carrito).forEach(({ producto, cantidad }) => {
                const fresco = estado.productos.find((p) => p.id === producto.id);
                if (!fresco || fresco.existencias < 1) { cambio = true; return; }
                const ajustada = Math.min(cantidad, tope(fresco));
                if (ajustada !== cantidad) cambio = true;
                nuevo[fresco.id] = { producto: fresco, cantidad: ajustada };
            });
            if (cambio) {
                estado.carrito = nuevo;
                guardarCarrito();
                mostrarAviso('Ajustamos tu carrito a las existencias disponibles.');
            }
        }

        function guardarCarrito() {
            try { localStorage.setItem('petzy-carrito', JSON.stringify(estado.carrito)); }
            catch { /* almacenamiento no disponible */ }
        }

        // ───────── DERIVADOS ─────────
        function productosFiltrados() {
            const term = estado.busqueda.trim().toLowerCase();
            let lista = estado.productos.filter((p) => {
                const coincide = `${p.nombre} ${p.categoria} ${p.subcategoria}`.toLowerCase().includes(term);
                const cat = estado.categoriaActiva === 'Todos'
                    || p.categoria === estado.categoriaActiva
                    || p.subcategoria === estado.categoriaActiva;
                return coincide && cat;
            });
            if (estado.orden === 'precioAsc')  lista.sort((a,b) => a.precio - b.precio);
            if (estado.orden === 'precioDesc') lista.sort((a,b) => b.precio - a.precio);
            if (estado.orden === 'nombre')     lista.sort((a,b) => a.nombre.localeCompare(b.nombre, 'es'));
            return lista;
        }

        const lineas = () => Object.values(estado.carrito);
        const totalUnidades = () => lineas().reduce((s, l) => s + l.cantidad, 0);
        const totalPrecio  = () => lineas().reduce((s, l) => s + l.cantidad * Number(l.producto.precio), 0);
        const cantidadTiendas = () => new Set(lineas().map((l) => l.producto.user_id).filter(Boolean)).size;
        const hayFiltros = () => estado.busqueda.trim() !== '' || estado.categoriaActiva !== 'Todos';

        function grupoDeCategoriaActiva() {
            return MENU.find((g) => g.items.includes(estado.categoriaActiva))?.titulo ?? null;
        }

        // ───────── AVISO ─────────
        function mostrarAviso(mensaje, deshacer) {
            clearTimeout(temporizadorAviso);
            estado.aviso = { mensaje, deshacer };
            pintarAviso();
            temporizadorAviso = setTimeout(() => {
                estado.aviso = null;
                pintarAviso();
            }, 6000);
        }

        function pintarAviso() {
            const cont = $('tiendaAviso');
            if (!estado.aviso) { cont.innerHTML = ''; return; }
            const { mensaje, deshacer } = estado.aviso;
            cont.innerHTML = `
                <div class="toast-tienda">
                    <div class="toast show align-items-center text-bg-dark border-0" role="status" aria-live="polite">
                        <div class="d-flex align-items-center">
                            <div class="toast-body">${esc(mensaje)}</div>
                            ${deshacer ? `<button type="button" class="btn btn-link btn-sm text-warning" data-deshacer>Deshacer</button>` : ''}
                            <button type="button" class="btn-close btn-close-white me-2 m-auto" aria-label="Cerrar aviso" data-cerrar-aviso></button>
                        </div>
                    </div>
                </div>`;
            const btnDeshacer = cont.querySelector('[data-deshacer]');
            if (btnDeshacer) btnDeshacer.addEventListener('click', () => { deshacer(); estado.aviso = null; pintarAviso(); });
            cont.querySelector('[data-cerrar-aviso]').addEventListener('click', () => { estado.aviso = null; pintarAviso(); });
        }

        // ───────── CARRITO: acciones ─────────
        function cambiarCantidad(producto, delta) {
            const previa = estado.carrito[producto.id]?.cantidad ?? 0;
            const nueva = Math.min(tope(producto), Math.max(0, previa + delta));
            if (nueva === 0) delete estado.carrito[producto.id];
            else estado.carrito[producto.id] = { producto, cantidad: nueva };
            guardarCarrito();
            pintarTodo();
        }

        function agregarProducto(producto) {
            if (!sesionUsuario) {
                mostrarAviso('Inicia sesión para comprar.');
                pintarAvisoSesion();
                $('tiendaAvisoSesion').scrollIntoView({ behavior: 'smooth', block: 'center' });
                return;
            }
            const cantidad = estado.carrito[producto.id]?.cantidad ?? 0;
            if (cantidad >= tope(producto)) {
                mostrarAviso(
                    producto.existencias < MAX_POR_PRODUCTO
                        ? `Solo hay ${producto.existencias} ${producto.existencias === 1 ? 'disponible' : 'disponibles'} de "${producto.nombre}".`
                        : `Máximo ${MAX_POR_PRODUCTO} unidades de "${producto.nombre}" por pedido.`
                );
                return;
            }
            cambiarCantidad(producto, 1);
        }

        function vaciarCarrito() {
            const respaldo = JSON.parse(JSON.stringify(estado.carrito));
            estado.carrito = {};
            guardarCarrito();
            pintarTodo();
            mostrarAviso('Carrito vaciado.', () => {
                estado.carrito = respaldo;
                guardarCarrito();
                pintarTodo();
            });
        }

        // ───────── PEDIDO: acciones ─────────
        async function irAPago() {
            const usuario = await obtenerSesion();
            actualizarNavbar();
            if (!usuario) {
                mostrarAviso('Inicia sesión para hacer tu pedido.');
                pintarAvisoSesion();
                return;
            }
            estado.errorPedido = '';
            estado.paso = 'pago';
            pintarCarrito();
        }

        function validarTarjeta() {
            const numero = estado.tarjeta.numero.replace(/\s/g, '');
            if (estado.tarjeta.nombre.trim().length < 3) return 'Escribe el nombre como aparece en la tarjeta.';
            if (!/^\d{16}$/.test(numero)) return 'El número de tarjeta debe tener 16 dígitos.';
            const m = estado.tarjeta.vence.match(/^(\d{2})\/(\d{2})$/);
            if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) return 'La fecha de vencimiento debe tener el formato MM/AA.';
            if (new Date(2000 + Number(m[2]), Number(m[1]), 1) <= new Date()) return 'La tarjeta está vencida.';
            if (!/^\d{3,4}$/.test(estado.tarjeta.cvv)) return 'El código de seguridad debe tener 3 o 4 dígitos.';
            return '';
        }

        async function confirmarPedido() {
            if (!estado.metodo || estado.procesando) return;

            if (estado.metodo === 'tarjeta') {
                const problema = validarTarjeta();
                if (problema) { estado.errorPedido = problema; pintarCarrito(); return; }
            }

            estado.procesando = true;
            estado.errorPedido = '';
            pintarCarrito();

            const items = lineas().map(({ producto, cantidad }) => ({ id: producto.id, cantidad }));

            try {
                const r = await llamarApi('api/pedidos.php', {
                    accion: 'crear',
                    metodo: estado.metodo,
                    items: JSON.stringify(items),
                });

                estado.pedidosCreados = r.pedidos || [];
                estado.carrito = {};
                estado.tarjeta = { nombre: '', numero: '', vence: '', cvv: '' };
                estado.metodo = null;
                estado.paso = 'confirmacion';
                guardarCarrito();
            } catch (err) {
                estado.errorPedido = err.message || 'No pudimos crear tu pedido. Inténtalo de nuevo.';
                cargarProductos(true);
            }

            estado.procesando = false;
            pintarTodo();
        }

        // ───────── CARRITO: abrir/cerrar ─────────
        function abrirCarrito() {
            estado.paso = 'carrito';
            estado.errorPedido = '';
            estado.carritoAbierto = true;
            pintarCarrito();
        }

        function cerrarCarrito() {
            if (estado.procesando) return;
            estado.carritoAbierto = false;
            pintarCarrito();
        }

        // ───────── RENDER: categorías ─────────
        function pintarCategorias() {
            const grupoActivo = grupoDeCategoriaActiva();
            const abierto = (titulo) => (estado.grupoAbierto ?? grupoActivo) === titulo;
            const cont = $('tiendaCategorias');

            cont.innerHTML = `
                <button type="button"
                        class="list-group-item list-group-item-action ${estado.categoriaActiva === 'Todos' ? 'active' : ''}"
                        data-cat="Todos">
                    Todos los productos
                </button>
                ${MENU.map((grupo) => {
                    const abiertoG = abierto(grupo.titulo);
                    return `
                        <div>
                            <button type="button" class="list-group-item list-group-item-action d-flex justify-content-between align-items-center"
                                    data-toggle-grupo="${esc(grupo.titulo)}"
                                    aria-expanded="${abiertoG}">
                                ${esc(grupo.titulo)}
                                <span aria-hidden="true">${abiertoG ? '▴' : '▾'}</span>
                            </button>
                            <div class="submenu ${abiertoG ? '' : 'd-none'}">
                                ${grupo.items.map((item) => `
                                    <button type="button"
                                            class="list-group-item list-group-item-action ${estado.categoriaActiva === item ? 'active' : ''}"
                                            data-cat="${esc(item)}">
                                        ${esc(item)}
                                    </button>
                                `).join('')}
                            </div>
                        </div>`;
                }).join('')}
            `;
        }

        function seleccionarCategoria(cat) {
            estado.categoriaActiva = cat;
            pintarTodo();
        }

        // ───────── RENDER: productos ─────────
        function pintarProductos() {
            const lista = productosFiltrados();
            const grid = $('tiendaGrid');
            const estadoEl = $('tiendaEstado');
            const vacio = $('tiendaVacio');
            const errorBox = $('tiendaError');
            const filtrosBox = $('tiendaFiltrosActivos');
            const badge = $('tiendaCarritoBadge');

            // badge carrito
            const unidades = totalUnidades();
            if (unidades > 0) {
                badge.textContent = unidades;
                badge.classList.remove('d-none');
                $('tiendaAbrirCarrito').setAttribute('aria-label',
                    `Abrir carrito, ${unidades} ${unidades === 1 ? 'producto' : 'productos'}`);
            } else {
                badge.classList.add('d-none');
                $('tiendaAbrirCarrito').setAttribute('aria-label', 'Abrir carrito, 0 productos');
            }

            // miga
            const miga = $('tiendaMiga');
            if (estado.categoriaActiva === 'Todos') {
                miga.classList.add('d-none');
            } else {
                miga.classList.remove('d-none');
                const grupo = grupoDeCategoriaActiva();
                miga.textContent = grupo ? `${grupo} · ${estado.categoriaActiva}` : estado.categoriaActiva;
            }

            // estado / filtros
            estadoEl.textContent = estado.cargando
                ? 'Cargando productos…'
                : estado.error
                    ? ''
                    : `${lista.length} ${lista.length === 1 ? 'producto' : 'productos'}`;

            filtrosBox.innerHTML = '';
            if (!estado.cargando && !estado.error) {
                if (estado.categoriaActiva !== 'Todos') {
                    const btn = document.createElement('button');
                    btn.className = 'btn btn-sm btn-outline-success';
                    btn.innerHTML = `${esc(estado.categoriaActiva)} <span aria-hidden="true">×</span><span class="visually-hidden">Quitar filtro de categoría</span>`;
                    btn.addEventListener('click', () => seleccionarCategoria('Todos'));
                    filtrosBox.appendChild(btn);
                }
                if (estado.busqueda.trim()) {
                    const btn = document.createElement('button');
                    btn.className = 'btn btn-sm btn-outline-success';
                    btn.innerHTML = `“${esc(estado.busqueda.trim())}” <span aria-hidden="true">×</span><span class="visually-hidden">Quitar búsqueda</span>`;
                    btn.addEventListener('click', () => { estado.busqueda = ''; inputBusqueda.value = ''; pintarTodo(); });
                    filtrosBox.appendChild(btn);
                }
                if (hayFiltros()) {
                    const btn = document.createElement('button');
                    btn.className = 'btn btn-link btn-sm';
                    btn.textContent = 'Quitar todos los filtros';
                    btn.addEventListener('click', () => {
                        estado.busqueda = ''; estado.categoriaActiva = 'Todos';
                        inputBusqueda.value = '';
                        pintarTodo();
                    });
                    filtrosBox.appendChild(btn);
                }
            }

            // error
            errorBox.classList.toggle('d-none', !estado.error || estado.cargando);
            errorBox.classList.toggle('d-flex', estado.error && !estado.cargando);

            // skeletons o tarjetas
            if (estado.cargando) {
                grid.innerHTML = Array.from({ length: 6 }).map(() => `
                    <div class="col" aria-hidden="true">
                        <div class="card h-100 placeholder-glow">
                            <div class="imagen-cuadrada"><span class="placeholder w-50 h-50 rounded"></span></div>
                            <div class="card-body">
                                <span class="placeholder col-4 mb-2"></span>
                                <span class="placeholder col-10 mb-3"></span>
                                <span class="placeholder col-5"></span>
                            </div>
                        </div>
                    </div>`).join('');
            } else if (estado.error) {
                grid.innerHTML = '';
            } else {
                grid.innerHTML = lista.map(tarjetaProducto).join('');
                grid.querySelectorAll('img').forEach((img) => {
                    img.addEventListener('error', () => { img.src = IMG_RESPALDO; }, { once: true });
                });
                grid.querySelectorAll('[data-agregar]').forEach((b) => {
                    b.addEventListener('click', () => {
                        const id = Number(b.dataset.agregar);
                        const p = estado.productos.find((x) => x.id === id);
                        if (p) agregarProducto(p);
                    });
                });
                grid.querySelectorAll('[data-menos],[data-mas]').forEach((b) => {
                    b.addEventListener('click', () => {
                        const id = Number(b.dataset.menos ?? b.dataset.mas);
                        const delta = b.hasAttribute('data-menos') ? -1 : 1;
                        const p = estado.productos.find((x) => x.id === id);
                        if (p) cambiarCantidad(p, delta);
                    });
                });
            }

            // vacío
            const vacioVisible = !estado.cargando && !estado.error && lista.length === 0;
            vacio.classList.toggle('d-none', !vacioVisible);
        }

        function tarjetaProducto(p) {
            const enCarrito = estado.carrito[p.id]?.cantidad ?? 0;
            const agotado = p.existencias < 1;
            const pocas = !agotado && p.existencias <= POCAS_EXISTENCIAS;

            return `
                <div class="col">
                    <article class="card h-100 producto-card ${agotado ? 'producto-agotado' : ''}">
                        <div class="imagen-cuadrada">
                            <img src="${esc(p.imagen_url || IMG_RESPALDO)}"
                                 class="producto-img"
                                 alt="${esc(p.nombre)}"
                                 loading="lazy">
                        </div>
                        <div class="card-body d-flex flex-column">
                            <span class="text-body-secondary small">
                                ${esc(p.subcategoria || p.categoria)}
                            </span>
                            <h2 class="card-title h6 mb-2">${esc(p.nombre)}</h2>

                            <div class="small mb-3">
                                ${agotado
                                    ? '<span class="badge text-bg-secondary">Agotado</span>'
                                    : pocas
                                        ? `<span class="badge text-bg-warning">${p.existencias === 1 ? '¡Solo queda 1!' : `¡Solo quedan ${p.existencias}!`}</span>`
                                        : `<span class="text-body-secondary">${p.existencias} disponibles</span>`}
                            </div>

                            <div class="mt-auto d-flex justify-content-between align-items-center">
                                <span class="fw-bold fs-5">${moneda.format(Number(p.precio))}</span>

                                ${enCarrito === 0
                                    ? `<button type="button"
                                               class="btn btn-dark btn-sm"
                                               data-agregar="${p.id}"
                                               ${agotado ? 'disabled' : ''}>
                                           ${agotado ? 'Agotado' : 'Agregar'}
                                       </button>`
                                    : `<div class="btn-group btn-group-sm" role="group" aria-label="Cantidad de ${esc(p.nombre)}">
                                           <button type="button" class="btn btn-outline-dark" data-menos="${p.id}">−</button>
                                           <span class="btn btn-dark disabled opacity-100">${enCarrito}</span>
                                           <button type="button" class="btn btn-outline-dark"
                                                   data-mas="${p.id}"
                                                   ${enCarrito >= tope(p) ? 'disabled' : ''}>+</button>
                                       </div>`}
                            </div>
                        </div>
                    </article>
                </div>`;
        }

        // ───────── RENDER: carrito (offcanvas) ─────────
        function pintarCarrito() {
            const cont = $('tiendaCarritoPanel');

            if (!estado.carritoAbierto) { cont.innerHTML = ''; return; }

            const titulo = estado.paso === 'pago'
                ? 'Finalizar pedido'
                : estado.paso === 'confirmacion'
                    ? 'Pedido confirmado'
                    : `Tu carrito (${totalUnidades()})`;

            let cuerpo = '';
            let pie = '';

            if (estado.paso === 'confirmacion') {
                cuerpo = `
                    <p>${estado.pedidosCreados.some((p) => p.metodo_pago === 'recoger')
                        ? 'Tu pedido quedó reservado. Pasa a recogerlo y pagarlo antes de la fecha límite; después se cancela automáticamente.'
                        : 'Pago recibido. Pasa a recoger tu pedido en la tienda.'}</p>
                    ${estado.pedidosCreados.map((p) => `
                        <div class="card mb-3">
                            <div class="card-body">
                                <div class="fw-semibold">${esc(p.org_nombre || 'Tienda')}</div>
                                ${p.direccion ? `<div class="small">${esc(p.direccion)}</div>` : ''}
                                ${p.horario ? `<div class="small text-body-secondary">Horario: ${esc(p.horario)}</div>` : ''}
                                ${p.telefono ? `<div class="small text-body-secondary">Teléfono: ${esc(p.telefono)}</div>` : ''}
                                ${p.metodo_pago === 'recoger'
                                    ? `<div class="fw-bold mt-2">Total a pagar en la tienda: ${moneda.format(Number(p.total))}</div>
                                       <div class="alert alert-warning py-2 small mt-2 mb-0" role="note">
                                           Recógelo antes de ${formatoFecha.format(new Date(p.expira_at))}.
                                       </div>`
                                    : `<div class="fw-bold mt-2">
                                           Pagado: ${moneda.format(Number(p.total))}
                                           <span class="badge text-bg-success">Listo para recoger</span>
                                       </div>`}
                            </div>
                        </div>
                    `).join('')}
                `;
                pie = `<div class="offcanvas-footer border-top p-3 d-grid">
                           <button type="button" class="btn btn-success" data-cerrar-carrito>Seguir comprando</button>
                       </div>`;
            } else if (lineas().length === 0) {
                cuerpo = `
                    <div class="text-center text-body-secondary mt-4">
                        <p>Aún no agregaste productos.</p>
                        <button type="button" class="btn btn-success" data-cerrar-carrito>Seguir comprando</button>
                    </div>`;
            } else if (estado.paso === 'pago') {
                cuerpo = `
                    <fieldset ${estado.procesando ? 'disabled' : ''}>
                        <legend class="h6 mb-3">¿Cómo quieres pagar?</legend>
                        ${METODOS.map((m) => `
                            <label class="metodo-pago form-check border rounded p-3 ps-5 mb-2 d-block">
                                <input type="radio" name="metodo-pago" class="form-check-input"
                                       value="${m.valor}" ${estado.metodo === m.valor ? 'checked' : ''}>
                                <span class="fw-semibold d-block">${esc(m.titulo)}</span>
                                <span class="small text-body-secondary d-block">${esc(m.detalle)}</span>
                            </label>
                        `).join('')}
                    </fieldset>

                    ${estado.metodo === 'tarjeta' ? `
                        <fieldset class="mt-3" ${estado.procesando ? 'disabled' : ''}>
                            <legend class="visually-hidden">Datos de la tarjeta</legend>
                            <div class="mb-2">
                                <label class="form-label small mb-1">Nombre en la tarjeta</label>
                                <input class="form-control" id="tarjetaNombre" value="${esc(estado.tarjeta.nombre)}" autocomplete="cc-name">
                            </div>
                            <div class="mb-2">
                                <label class="form-label small mb-1">Número de tarjeta</label>
                                <input class="form-control" id="tarjetaNumero" inputmode="numeric" autocomplete="cc-number"
                                       placeholder="1234 5678 9012 3456" value="${esc(estado.tarjeta.numero)}">
                            </div>
                            <div class="row g-2">
                                <div class="col-6">
                                    <label class="form-label small mb-1">Vence (MM/AA)</label>
                                    <input class="form-control" id="tarjetaVence" inputmode="numeric" autocomplete="cc-exp"
                                           placeholder="08/29" value="${esc(estado.tarjeta.vence)}">
                                </div>
                                <div class="col-6">
                                    <label class="form-label small mb-1">CVV</label>
                                    <input class="form-control" id="tarjetaCvv" inputmode="numeric" maxlength="4"
                                           autocomplete="cc-csc" placeholder="123" value="${esc(estado.tarjeta.cvv)}">
                                </div>
                            </div>
                        </fieldset>` : ''}

                    ${cantidadTiendas() > 1 ? `
                        <p class="small text-body-secondary mt-3 mb-0">
                            Tu carrito tiene productos de ${cantidadTiendas()} tiendas. Se generará un pedido por
                            tienda y tendrás que recogerlos en cada una.
                        </p>` : ''}

                    ${estado.errorPedido ? `<div class="alert alert-danger mt-3 mb-0" role="alert">${esc(estado.errorPedido)}</div>` : ''}
                `;
                pie = `
                    <div class="offcanvas-footer border-top p-3">
                        <div class="d-flex justify-content-between fs-5 fw-bold mb-3">
                            <span>Total (${totalUnidades()} ${totalUnidades() === 1 ? 'producto' : 'productos'})</span>
                            <span>${moneda.format(totalPrecio())}</span>
                        </div>
                        <div class="d-grid gap-2">
                            <button type="button" class="btn btn-success btn-lg" data-confirmar
                                    ${(!estado.metodo || estado.procesando) ? 'disabled' : ''}>
                                ${estado.procesando
                                    ? 'Procesando…'
                                    : estado.metodo === 'tarjeta'
                                        ? `Pagar ${moneda.format(totalPrecio())}`
                                        : estado.metodo === 'recoger'
                                            ? 'Reservar pedido'
                                            : 'Elige cómo pagar'}
                            </button>
                            <button type="button" class="btn btn-outline-secondary" data-volver-carrito ${estado.procesando ? 'disabled' : ''}>
                                Volver al carrito
                            </button>
                        </div>
                    </div>`;
            } else {
                // paso 'carrito'
                cuerpo = `
                    <ul class="list-unstyled mb-0">
                        ${lineas().map(({ producto, cantidad }) => `
                            <li class="d-flex gap-3 align-items-center py-3 border-bottom">
                                <img src="${esc(producto.imagen_url || IMG_RESPALDO)}" alt=""
                                     width="56" height="56" class="rounded border" style="object-fit:contain">
                                <div class="flex-grow-1">
                                    <div class="small fw-semibold">${esc(producto.nombre)}</div>
                                    <div class="small text-body-secondary">${moneda.format(Number(producto.precio))} c/u</div>
                                    ${Number(producto.existencias) <= cantidad ? `<div class="small text-warning-emphasis">Máximo disponible</div>` : ''}
                                    <div class="btn-group btn-group-sm mt-1" role="group">
                                        <button type="button" class="btn btn-outline-secondary" data-menos-carrito="${producto.id}">−</button>
                                        <span class="btn btn-outline-secondary disabled opacity-100">${cantidad}</span>
                                        <button type="button" class="btn btn-outline-secondary"
                                                data-mas-carrito="${producto.id}" ${cantidad >= tope(producto) ? 'disabled' : ''}>+</button>
                                    </div>
                                </div>
                                <div class="text-end">
                                    <div class="fw-bold">${moneda.format(cantidad * Number(producto.precio))}</div>
                                    <button type="button" class="btn btn-link btn-sm text-danger p-0" data-quitar-carrito="${producto.id}">Quitar</button>
                                </div>
                            </li>
                        `).join('')}
                    </ul>`;
                pie = `
                    <div class="offcanvas-footer border-top p-3">
                        <div class="d-flex justify-content-between fs-5 fw-bold mb-3">
                            <span>Total</span>
                            <span>${moneda.format(totalPrecio())}</span>
                        </div>
                        <div class="d-grid gap-2">
                            <button type="button" class="btn btn-success btn-lg" data-ir-pago>Continuar con el pedido</button>
                            <button type="button" class="btn btn-outline-secondary" data-vaciar>Vaciar carrito</button>
                        </div>
                    </div>`;
            }

            cont.innerHTML = `
                <div class="offcanvas-backdrop fade show" data-backdrop></div>
                <div class="offcanvas offcanvas-end show" style="visibility:visible"
                     role="dialog" aria-modal="true" aria-labelledby="tiendaCarritoTitulo">
                    <div class="offcanvas-header border-bottom">
                        <h2 class="offcanvas-title h5" id="tiendaCarritoTitulo">${esc(titulo)}</h2>
                        <button type="button" class="btn-close" aria-label="Cerrar carrito" data-cerrar-carrito
                                ${estado.procesando ? 'disabled' : ''}></button>
                    </div>
                    <div class="offcanvas-body">${cuerpo}</div>
                    ${pie}
                </div>
            `;

            // listeners del panel
            cont.querySelectorAll('[data-cerrar-carrito],[data-backdrop]').forEach((el) => {
                el.addEventListener('click', cerrarCarrito);
            });
            cont.querySelectorAll('[data-volver-carrito]').forEach((el) => {
                el.addEventListener('click', () => { estado.paso = 'carrito'; estado.errorPedido = ''; pintarCarrito(); });
            });
            cont.querySelectorAll('[data-vaciar]').forEach((el) => el.addEventListener('click', vaciarCarrito));
            cont.querySelectorAll('[data-ir-pago]').forEach((el) => el.addEventListener('click', irAPago));
            cont.querySelectorAll('[data-confirmar]').forEach((el) => el.addEventListener('click', confirmarPedido));

            cont.querySelectorAll('[data-menos-carrito]').forEach((el) => {
                el.addEventListener('click', () => {
                    const p = estado.productos.find((x) => x.id === Number(el.dataset.menosCarrito));
                    if (p) cambiarCantidad(p, -1);
                });
            });
            cont.querySelectorAll('[data-mas-carrito]').forEach((el) => {
                el.addEventListener('click', () => {
                    const p = estado.productos.find((x) => x.id === Number(el.dataset.masCarrito));
                    if (p) cambiarCantidad(p, 1);
                });
            });
            cont.querySelectorAll('[data-quitar-carrito]').forEach((el) => {
                el.addEventListener('click', () => {
                    const p = estado.productos.find((x) => x.id === Number(el.dataset.quitarCarrito));
                    if (p) cambiarCantidad(p, -estado.carrito[p.id].cantidad);
                });
            });

            // radios de método
            cont.querySelectorAll('input[name="metodo-pago"]').forEach((r) => {
                r.addEventListener('change', () => { estado.metodo = r.value; estado.errorPedido = ''; pintarCarrito(); });
            });

            // campos de tarjeta
            const num = cont.querySelector('#tarjetaNumero');
            if (num) num.addEventListener('input', (e) => {
                estado.tarjeta.numero = e.target.value.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim();
                e.target.value = estado.tarjeta.numero;
            });
            const venc = cont.querySelector('#tarjetaVence');
            if (venc) venc.addEventListener('input', (e) => {
                const d = e.target.value.replace(/\D/g, '').slice(0, 4);
                estado.tarjeta.vence = d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
                e.target.value = estado.tarjeta.vence;
            });
            const cvv = cont.querySelector('#tarjetaCvv');
            if (cvv) cvv.addEventListener('input', (e) => {
                estado.tarjeta.cvv = e.target.value.replace(/\D/g, '').slice(0, 4);
                e.target.value = estado.tarjeta.cvv;
            });
            const nom = cont.querySelector('#tarjetaNombre');
            if (nom) nom.addEventListener('input', (e) => { estado.tarjeta.nombre = e.target.value; });
        }

        // ───────── RENDER: general ─────────
        function pintarTodo() {
            pintarCategorias();
            pintarProductos();
            pintarCarrito();
            pintarAviso();
        }

        // ───────── EVENTOS DE LA PÁGINA ─────────
        inputBusqueda.addEventListener('input', (e) => {
            estado.busqueda = e.target.value;
            $('tiendaBorrarBusqueda').classList.toggle('d-none', estado.busqueda === '');
            pintarProductos();
        });

        $('tiendaBorrarBusqueda').addEventListener('click', () => {
            estado.busqueda = '';
            inputBusqueda.value = '';
            $('tiendaBorrarBusqueda').classList.add('d-none');
            pintarProductos();
            inputBusqueda.focus();
        });

        $('tiendaOrden').addEventListener('change', (e) => {
            estado.orden = e.target.value;
            pintarProductos();
        });

        $('tiendaIrTodos').addEventListener('click', () => seleccionarCategoria('Todos'));

        $('tiendaCategorias').addEventListener('click', (e) => {
            const btnGrupo = e.target.closest('[data-toggle-grupo]');
            if (btnGrupo) {
                estado.grupoAbierto = btnGrupo.dataset.toggleGrupo;
                pintarCategorias();
                return;
            }
            const btn = e.target.closest('[data-cat]');
            if (btn) {
                seleccionarCategoria(btn.dataset.cat);
                
                // Cierra el menú automáticamente si estamos en móvil
                const offcanvasEl = $('tiendaPanelCategorias');
                if (offcanvasEl) {
                    const inst = bootstrap.Offcanvas.getInstance(offcanvasEl);
                    if (inst) inst.hide();
                }
            }
        });

        $('tiendaAbrirCarrito').addEventListener('click', abrirCarrito);
        $('tiendaVerTodos').addEventListener('click', () => {
            estado.busqueda = ''; estado.categoriaActiva = 'Todos';
            inputBusqueda.value = '';
            $('tiendaBorrarBusqueda').classList.add('d-none');
            pintarTodo();
        });
        $('tiendaReintentar').addEventListener('click', () => cargarProductos());

        // ───────── INICIO ─────────
        cargarProductos();
    };

})();