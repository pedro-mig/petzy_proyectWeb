
/* ==========================================================================
   pedidos_perfil.js
   Compras y ventas de PETZY.

   Interfaz compacta con Bootstrap 5.3.8.

   Funciones:
   - Buscador de pedidos.
   - Filtros por estado.
   - Listado compacto.
   - Modal con información completa.
   - Seguimiento del pedido.
   - Confirmación de acciones.
   - Mensajes de éxito y error.
   - Estados de carga y recuperación.
   - Accesibilidad.

   Dependencias:
   - Bootstrap 5.3.8 (CSS y JS Bundle).
   - auth.js
   - perfil_vistas.js
   - api/pedidos_perfil.php

   Elementos:
   #perfilPage
   #perfilCompras
   #perfilVentas
   #perfilNavVentas
   #perfilNavVentasContador
   ========================================================================== */

(function () {
    'use strict';

    const API = 'api/pedidos_perfil.php';

    // ======================================================================
    // CONFIGURACIÓN
    // ======================================================================

    const ESTADOS = {
        pendiente: {
            texto: 'Pendiente',
            clase: 'warning',
            descripcion: 'Estamos esperando que se confirme el pago.'
        },
        pagado: {
            texto: 'Pagado',
            clase: 'primary',
            descripcion: 'El pago ha sido confirmado.'
        },
        entregado: {
            texto: 'Entregado',
            clase: 'success',
            descripcion: 'El pedido ha sido completado.'
        },
        cancelado: {
            texto: 'Cancelado',
            clase: 'secondary',
            descripcion: 'Este pedido fue cancelado.'
        }
    };

    const METODOS_PAGO = {
        tarjeta: 'Tarjeta',
        recoger: 'Pago al recoger'
    };

    const FILTROS = [
        ['todos', 'Todos'],
        ['pendiente', 'Pendientes'],
        ['pagado', 'Pagados'],
        ['entregado', 'Entregados'],
        ['cancelado', 'Cancelados']
    ];

    const PASOS = [
        { estado: 'pendiente', texto: 'Realizado' },
        { estado: 'pagado', texto: 'Pagado' },
        { estado: 'entregado', texto: 'Entregado' }
    ];

    const CONFIRMACIONES = {
        cancelar: {
            titulo: '¿Cancelar este pedido?',
            detalle: 'Esta acción no se puede deshacer. Los productos volverán al inventario.',
            boton: 'Sí, cancelar pedido',
            clase: 'btn-danger'
        },

        marcar_pagado: {
            titulo: '¿Confirmar que recibiste el pago?',
            detalle: 'El pedido cambiará al estado Pagado. Confirma solamente si ya recibiste el pago.',
            boton: 'Confirmar pago',
            clase: 'btn-primary'
        },

        marcar_entregado: {
            titulo: '¿Confirmar la entrega?',
            detalle: 'Verifica que el cliente haya recibido sus productos antes de continuar.',
            boton: 'Confirmar entrega',
            clase: 'btn-success'
        }
    };

    // ======================================================================
    // ESTILOS
    // ======================================================================

    function instalarEstilos() {
        if (document.getElementById('pedidosPerfilCSS')) return;

        const css = document.createElement('style');

        css.id = 'pedidosPerfilCSS';

        css.textContent = `
            .ped-contenedor {
                --ped-verde: #aec0b2;
                --ped-verde-oscuro: #496b50;
                --ped-terracota: #c86b3c;
                --ped-fondo: #faf7f2;
                --ped-borde: #e8e5df;
                --ped-texto: #343a35;
                color: var(--ped-texto);
            }

            .ped-encabezado {
                display: flex;
                align-items: center;
                justify-content: space-between;
                flex-wrap: wrap;
                gap: 12px;
                margin-bottom: 18px;
            }

            .ped-encabezado h3 {
                font-weight: 750;
                font-size: 1.35rem;
                margin-bottom: 4px;
            }

            .ped-descripcion {
                font-size: .88rem;
                color: #777d77;
                margin: 0;
            }

            .ped-busqueda {
                margin-bottom: 13px;
            }

            .ped-busqueda .input-group {
                max-width: 100%;
            }

            .ped-busqueda .input-group-text {
                background: #fff;
                border-color: var(--ped-borde);
                color: #777d77;
                padding: 0 12px;
            }

            .ped-busqueda .form-control {
                min-height: 43px;
                border-color: var(--ped-borde);
                font-size: .88rem;
                box-shadow: none;
            }

            .ped-busqueda .form-control:focus {
                border-color: #aebfaf;
                box-shadow: 0 0 0 3px rgba(174,192,178,.18);
            }

            .ped-busqueda .btn {
                border-color: var(--ped-borde);
                background: #fff;
                color: #777d77;
                font-size: 1.1rem;
                padding: 0 13px;
            }

            .ped-busqueda .btn:hover {
                background: #f5f7f4;
                color: #343a35;
            }

            .ped-filtros {
                display: flex;
                flex-wrap: wrap;
                gap: 7px;
                margin-bottom: 16px;
            }

            .ped-filtro {
                border: 1px solid var(--ped-borde);
                background: white;
                color: #555e55;
                padding: 7px 11px;
                border-radius: 7px;
                font-size: .78rem;
                transition: .15s;
            }

            .ped-filtro:hover {
                background: #f5f7f4;
            }

            .ped-filtro.active {
                background: #e8eee9;
                color: #38583e;
                border-color: #a9bca9;
                font-weight: 700;
            }

            .ped-filtro-contador {
                display: inline-block;
                min-width: 19px;
                margin-left: 3px;
                text-align: center;
                border-radius: 4px;
                background: rgba(0,0,0,.06);
                padding: 1px 4px;
            }

            .ped-lista {
                display: flex;
                flex-direction: column;
                gap: 9px;
            }

            .ped-item {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 15px;
                padding: 13px 15px;
                background: white;
                border: 1px solid var(--ped-borde);
                border-radius: 9px;
                transition: border-color .15s, box-shadow .15s;
            }

            .ped-item:hover {
                border-color: #cbd7cc;
                box-shadow: 0 2px 9px rgba(0,0,0,.035);
            }

            .ped-item-info {
                min-width: 0;
                flex: 1;
            }

            .ped-item-numero {
                font-weight: 750;
                font-size: .91rem;
                margin: 0 0 3px;
            }

            .ped-item-secundario {
                color: #777d77;
                font-size: .78rem;
                margin: 0 0 6px;
            }

            .ped-item-derecha {
                display: flex;
                align-items: flex-end;
                flex-direction: column;
                gap: 5px;
                flex-shrink: 0;
            }

            .ped-item-total {
                font-size: .95rem;
                font-weight: 800;
                color: #405d45;
            }

            .ped-badge {
                display: inline-block;
                padding: 4px 8px;
                border-radius: 5px;
                font-size: .72rem;
                font-weight: 700;
                white-space: nowrap;
            }

            .ped-badge-warning {
                background: #fff2d6;
                color: #8a621e;
            }

            .ped-badge-primary {
                background: #e6eff9;
                color: #315d8b;
            }

            .ped-badge-success {
                background: #e4f1e6;
                color: #356744;
            }

            .ped-badge-secondary {
                background: #eeeeec;
                color: #666a66;
            }

            .ped-ver-detalles {
                background: transparent;
                border: 1px solid #dce2dc;
                color: #496b50;
                padding: 5px 10px;
                border-radius: 6px;
                font-size: .76rem;
                font-weight: 650;
                cursor: pointer;
                transition: .15s;
            }

            .ped-ver-detalles:hover {
                background: #eaf0eb;
                border-color: #aebfaf;
            }

            .ped-modal .modal-content {
                border: 0;
                border-radius: 12px;
                overflow: hidden;
            }

            .ped-modal .modal-header {
                padding: 18px 21px;
                border-bottom: 1px solid var(--ped-borde);
            }

            .ped-modal .modal-title {
                font-weight: 750;
                font-size: 1.1rem;
            }

            .ped-modal .modal-body {
                padding: 20px;
            }

            .ped-modal .modal-footer {
                border-top: 1px solid var(--ped-borde);
                padding: 13px 20px;
            }

            .ped-modal-resumen {
                display: flex;
                justify-content: space-between;
                align-items: flex-start;
                flex-wrap: wrap;
                gap: 12px;
                margin-bottom: 18px;
            }

            .ped-modal-total {
                font-size: 1.3rem;
                font-weight: 800;
                color: #405d45;
            }

            .ped-modal-subtitulo {
                font-size: .87rem;
                font-weight: 750;
                margin: 20px 0 10px;
            }

            .ped-modal-parte {
                background: #faf9f6;
                border: 1px solid var(--ped-borde);
                padding: 13px;
                border-radius: 8px;
                margin-top: 12px;
            }

            .ped-modal-parte-titulo {
                color: #777d77;
                font-size: .72rem;
                font-weight: 750;
                text-transform: uppercase;
                margin-bottom: 5px;
            }

            .ped-modal-parte-nombre {
                font-weight: 750;
                font-size: .92rem;
                margin-bottom: 5px;
            }

            .ped-modal-contacto {
                display: flex;
                flex-wrap: wrap;
                gap: 7px;
                margin-top: 10px;
            }

            .ped-modal-contacto a {
                text-decoration: none;
                font-size: .78rem;
                color: #496b50;
                border: 1px solid #dce2dc;
                background: white;
                border-radius: 6px;
                padding: 6px 9px;
            }

            .ped-modal-contacto a:hover {
                background: #edf2ed;
            }

            .ped-tabla {
                min-width: 440px;
                font-size: .81rem;
                margin-bottom: 0;
            }

            .ped-tabla th {
                background: #f7f6f2;
                font-size: .75rem;
                white-space: nowrap;
            }

            .ped-tabla th,
            .ped-tabla td {
                padding: 10px;
                vertical-align: middle;
            }

            .ped-tabla-contenedor {
                overflow-x: auto;
                border: 1px solid var(--ped-borde);
                border-radius: 7px;
            }

            .ped-progreso {
                display: grid;
                grid-template-columns: repeat(3, 1fr);
                position: relative;
                list-style: none;
                padding: 0;
                margin: 22px 0;
            }

            .ped-progreso::before {
                content: '';
                height: 3px;
                background: #e6e8e3;
                position: absolute;
                left: 16%;
                right: 16%;
                top: 10px;
            }

            .ped-paso {
                display: flex;
                flex-direction: column;
                align-items: center;
                position: relative;
                z-index: 1;
                gap: 7px;
                text-align: center;
            }

            .ped-punto {
                width: 22px;
                height: 22px;
                border-radius: 50%;
                border: 3px solid #e0e3dc;
                background: white;
            }

            .ped-paso--listo .ped-punto {
                background: #78947c;
                border-color: #78947c;
            }

            .ped-paso--actual .ped-punto {
                border: 6px solid var(--ped-terracota);
            }

            .ped-paso-texto {
                font-size: .74rem;
                color: #777d77;
            }

            .ped-paso--listo .ped-paso-texto,
            .ped-paso--actual .ped-paso-texto {
                color: #343a35;
                font-weight: 700;
            }

            .ped-vencimiento {
                background: #fff7e6;
                color: #805d22;
                border-left: 3px solid #d5aa55;
                border-radius: 5px;
                padding: 9px 12px;
                font-size: .8rem;
                margin: 14px 0;
            }

            .ped-cancelacion {
                background: #f4f4f2;
                padding: 10px 12px;
                border-radius: 6px;
                font-size: .82rem;
                margin: 13px 0;
            }

            .ped-confirmacion {
                padding: 15px;
                border-radius: 8px;
                border: 1px solid #e7d7b6;
                background: #fffaf0;
                margin-top: 15px;
            }

            .ped-confirmacion--peligro {
                border-color: #edc9c4;
                background: #fff6f4;
            }

            .ped-confirmacion-titulo {
                font-size: .91rem;
                font-weight: 750;
                margin-bottom: 5px;
            }

            .ped-confirmacion-texto {
                color: #70746e;
                font-size: .81rem;
                margin-bottom: 12px;
            }

            .ped-vacio,
            .ped-error,
            .ped-cargando {
                text-align: center;
                padding: 32px 15px;
                background: white;
                border: 1px solid var(--ped-borde);
                border-radius: 9px;
            }

            .ped-vacio h5,
            .ped-error h5 {
                font-size: .95rem;
                font-weight: 750;
            }

            .ped-vacio p,
            .ped-error p,
            .ped-cargando p {
                font-size: .82rem;
                color: #777d77;
                margin-bottom: 0;
            }

            .ped-mensaje {
                padding: 10px 13px;
                font-size: .82rem;
                border-radius: 7px;
                margin-bottom: 13px;
            }

            .ped-mensaje--exito {
                background: #edf5ed;
                color: #365c3c;
                border: 1px solid #d4e5d5;
            }

            .ped-mensaje--error {
                background: #fff1ef;
                color: #91453d;
                border: 1px solid #ebd0cc;
            }

            .ped-spinner {
                width: 23px;
                height: 23px;
                border: 3px solid #e4e9e3;
                border-top-color: #67836b;
                border-radius: 50%;
                animation: ped-spin .8s linear infinite;
                margin: 0 auto 10px;
            }

            @keyframes ped-spin {
                to { transform: rotate(360deg); }
            }

            .ped-modal .btn {
                border-radius: 7px;
                font-size: .83rem;
            }

            .ped-contenedor button:focus-visible,
            .ped-modal button:focus-visible,
            .ped-contenedor input:focus-visible {
                outline: 3px solid rgba(200,107,60,.35);
                outline-offset: 2px;
            }

            @media(max-width: 575px) {
                .ped-item {
                    padding: 11px;
                    gap: 8px;
                }

                .ped-item-numero {
                    font-size: .84rem;
                }

                .ped-item-secundario {
                    font-size: .72rem;
                }

                .ped-item-total {
                    font-size: .86rem;
                }

                .ped-ver-detalles {
                    font-size: .72rem;
                    padding: 5px 7px;
                }

                .ped-filtros {
                    gap: 5px;
                }

                .ped-filtro {
                    padding: 6px 8px;
                    font-size: .72rem;
                }

                .ped-modal .modal-body {
                    padding: 15px;
                }

                .ped-modal .modal-header {
                    padding: 15px;
                }
            }

            @media(prefers-reduced-motion: reduce) {
                .ped-contenedor *,
                .ped-modal * {
                    animation-duration: .01ms !important;
                    transition-duration: .01ms !important;
                }
            }
        `;

        document.head.appendChild(css);
    }

    // ======================================================================
    // UTILIDADES
    // ======================================================================

    function escapar(valor) {
        return String(valor ?? '').replace(/[&<>"']/g, c => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        })[c]);
    }

    function dinero(valor) {
        return Number(valor ?? 0).toLocaleString('es-MX', {
            style: 'currency',
            currency: 'MXN'
        });
    }

    function fechaValida(valor) {
        if (!valor) return null;

        const f = new Date(String(valor).replace(' ', 'T'));

        return Number.isNaN(f.getTime()) ? null : f;
    }

    function fechaTexto(valor) {
        const f = fechaValida(valor);

        if (!f) return valor || 'Fecha no disponible';

        return f.toLocaleString('es-MX', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    function numeros(valor) {
        return String(valor ?? '').replace(/\D/g, '');
    }

    function telefonoTexto(valor) {
        const n = numeros(valor);

        return n.length === 10
            ? `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`
            : String(valor ?? '');
    }

    function mayuscula(valor) {
        const texto = String(valor ?? '');

        return texto.charAt(0).toUpperCase() + texto.slice(1);
    }

    function estadoInfo(estado) {
        return ESTADOS[estado] || {
            texto: estado || 'Desconocido',
            clase: 'secondary',
            descripcion: ''
        };
    }

    function insignia(estado) {
        const e = estadoInfo(estado);

        return `
            <span class="ped-badge ped-badge-${e.clase}">
                ${escapar(e.texto)}
            </span>
        `;
    }

    function describirVencimiento(valor) {
        const f = fechaValida(valor);

        if (!f) return null;

        const minutos = Math.round((f.getTime() - Date.now()) / 60000);
        const absoluto = Math.abs(minutos);

        const duracion = absoluto < 60
            ? `${absoluto} minutos`
            : absoluto < 1440
                ? `${Math.round(absoluto / 60)} horas`
                : `${Math.round(absoluto / 1440)} días`;

        return {
            vencido: minutos < 0,
            texto: minutos >= 0
                ? `El plazo de pago vence en ${duracion}.`
                : `El plazo de pago venció hace ${duracion}.`
        };
    }

    function cantidadProductos(pedido) {
        return Array.isArray(pedido.items)
            ? pedido.items.reduce(
                (total, item) => total + (Number(item.cantidad) || 0),
                0
            )
            : 0;
    }

    function normalizarBusqueda(valor) {
        return String(valor ?? '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .trim();
    }

    // ======================================================================
    // INICIALIZACIÓN
    // ======================================================================

    function montar() {
        const pagina = document.getElementById('perfilPage');

        if (!pagina || pagina.dataset.pedidosIniciados === 'true') return;

        const compras = pagina.querySelector('#perfilCompras');
        const ventas = pagina.querySelector('#perfilVentas');

        if (!compras || !ventas) return;

        if (!window.bootstrap?.Modal) {
            console.error(
                'PETZY: Bootstrap 5.3.8 JS Bundle no está cargado.'
            );

            return;
        }

        pagina.dataset.pedidosIniciados = 'true';

        instalarEstilos();

        (async () => {
            try {
                const usuario =
                    (typeof sesionUsuario !== 'undefined' && sesionUsuario)
                    || await obtenerSesion();

                if (!usuario || !document.body.contains(pagina)) return;

                iniciar(pagina, usuario, compras, ventas);

            } catch (error) {
                console.error('Error al iniciar pedidos:', error);
                pagina.dataset.pedidosIniciados = 'false';
            }
        })();
    }

    // ======================================================================
    // LÓGICA PRINCIPAL
    // ======================================================================

    function iniciar(pagina, usuario, contCompras, contVentas) {

        const puedeVender = ['organizacion', 'admin'].includes(usuario.rol);

        const contenedores = {
            compras: contCompras,
            ventas: contVentas
        };

        const datos = {
            compras: {
                lista: [],
                cargando: true,
                error: '',
                aviso: '',
                filtro: 'todos',
                busqueda: ''
            },

            ventas: {
                lista: [],
                cargando: puedeVender,
                error: '',
                aviso: '',
                filtro: 'todos',
                busqueda: ''
            },

            modal: null,
            pedidoActual: null,
            modoActual: null,
            confirmacion: null,
            procesando: false
        };

        pagina.querySelector('#perfilNavVentas')
            ?.classList.toggle('d-none', !puedeVender);

        // ================================================================
        // MODAL
        // ================================================================

        function crearModal() {
            if (pagina.querySelector('#modalDetallePedido')) return;

            const html = `
                <div class="modal fade ped-modal"
                     id="modalDetallePedido"
                     tabindex="-1"
                     aria-labelledby="modalPedidoTitulo"
                     aria-hidden="true">

                    <div class="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable">

                        <div class="modal-content">

                            <div class="modal-header">

                                <div>
                                    <h5 class="modal-title" id="modalPedidoTitulo">
                                        Detalles del pedido
                                    </h5>

                                    <small class="text-secondary"
                                           id="modalPedidoFecha"></small>
                                </div>

                                <button type="button"
                                        class="btn-close"
                                        data-bs-dismiss="modal"
                                        aria-label="Cerrar">
                                </button>

                            </div>

                            <div class="modal-body" id="modalPedidoContenido">
                            </div>

                            <div class="modal-footer"
                                 id="modalPedidoAcciones">

                                <button type="button"
                                        class="btn btn-outline-secondary"
                                        data-bs-dismiss="modal">
                                    Cerrar
                                </button>

                            </div>

                        </div>

                    </div>

                </div>
            `;

            pagina.insertAdjacentHTML('beforeend', html);

            const elemento = pagina.querySelector('#modalDetallePedido');

            datos.modal = new bootstrap.Modal(elemento, {
                backdrop: 'static',
                keyboard: true
            });

            elemento.addEventListener('hidden.bs.modal', () => {
                datos.pedidoActual = null;
                datos.modoActual = null;
                datos.confirmacion = null;
            });
        }

        crearModal();

        // ================================================================
        // CARGAR PEDIDOS
        // ================================================================

        async function cargar(modo) {
            const seccion = datos[modo];

            if (!seccion) return;

            seccion.cargando = seccion.lista.length === 0;
            seccion.error = '';

            dibujar(modo);

            try {
                const respuesta = await llamarApi(API, {
                    accion: modo
                });

                if (!respuesta || respuesta.exito === false) {
                    throw new Error(
                        respuesta?.mensaje || 'No se pudieron cargar los pedidos.'
                    );
                }

                seccion.lista = Array.isArray(respuesta.pedidos)
                    ? respuesta.pedidos
                    : [];

            } catch (error) {
                seccion.error = error.message
                    || 'Ocurrió un error al cargar los pedidos.';

            } finally {
                seccion.cargando = false;

                dibujar(modo);

                // Actualizar el modal si el pedido sigue abierto.
                if (
                    datos.modoActual === modo
                    && datos.pedidoActual !== null
                ) {
                    const actualizado = seccion.lista.find(
                        p => Number(p.id) === Number(datos.pedidoActual)
                    );

                    if (actualizado) {
                        datos.pedidoActual = actualizado;
                        dibujarModal();
                    } else {
                        datos.modal?.hide();
                    }
                }
            }
        }

        async function cargarTodos() {
            await Promise.all([
                cargar('compras'),
                puedeVender ? cargar('ventas') : Promise.resolve()
            ]);
        }

        // ================================================================
        // FILTRADO Y BÚSQUEDA
        // ================================================================

        function pedidosFiltrados(modo) {
            const seccion = datos[modo];

            const busqueda = normalizarBusqueda(seccion.busqueda);

            return seccion.lista.filter(pedido => {

                const coincideEstado =
                    seccion.filtro === 'todos'
                    || pedido.estado === seccion.filtro;

                if (!coincideEstado) return false;

                if (!busqueda) return true;

                const contraparte = modo === 'compras'
                    ? pedido.vendedor
                    : pedido.comprador;

                const productos = (pedido.items || [])
                    .map(item => item.nombre)
                    .join(' ');

                const texto = [
                    pedido.id,
                    pedido.estado,
                    pedido.metodo_pago,
                    pedido.created_at,
                    contraparte?.nombre,
                    contraparte?.persona,
                    productos
                ].join(' ');

                return normalizarBusqueda(texto).includes(busqueda);
            });
        }

        function contar(lista, estado) {
            return lista.filter(p => p.estado === estado).length;
        }

        // ================================================================
        // BUSCADOR
        // ================================================================

        function crearBuscador(modo) {
            const valor = escapar(datos[modo].busqueda);

            return `
                <div class="ped-busqueda">

                    <div class="input-group">

                        <span class="input-group-text">
                            <svg viewBox="0 0 24 24"
                                 width="16"
                                 height="16"
                                 fill="none"
                                 stroke="currentColor"
                                 stroke-width="2"
                                 stroke-linecap="round"
                                 stroke-linejoin="round"
                                 aria-hidden="true">
                                <circle cx="11" cy="11" r="6.5"/>
                                <path d="M16 16l4.5 4.5"/>
                            </svg>
                        </span>

                        <input type="search"
                               class="form-control"
                               data-ped-busqueda="${modo}"
                               value="${valor}"
                               placeholder="Buscar por pedido, producto o persona..."
                               aria-label="Buscar pedidos"
                               autocomplete="off">

                        <button type="button"
                                class="btn btn-outline-secondary ${valor ? '' : 'd-none'}"
                                data-ped-limpiar="${modo}"
                                aria-label="Limpiar búsqueda">
                            &times;
                        </button>

                    </div>

                </div>
            `;
        }

        // ================================================================
        // FILTROS
        // ================================================================

        function crearFiltros(modo) {
            const seccion = datos[modo];

            return `
                <div class="ped-filtros"
                     role="group"
                     aria-label="Filtrar pedidos">

                    ${FILTROS.map(([valor, texto]) => {

                        const cantidad = valor === 'todos'
                            ? seccion.lista.length
                            : contar(seccion.lista, valor);

                        return `
                            <button type="button"
                                    class="ped-filtro
                                        ${seccion.filtro === valor ? 'active' : ''}"
                                    data-ped-filtro="${valor}"
                                    data-ped-modo="${modo}"
                                    aria-pressed="${seccion.filtro === valor}">

                                ${texto}

                                <span class="ped-filtro-contador">
                                    ${cantidad}
                                </span>

                            </button>
                        `;
                    }).join('')}

                </div>
            `;
        }

        // ================================================================
        // LISTADO COMPACTO
        // ================================================================

        function crearItem(pedido, modo) {
            const contraparte = modo === 'compras'
                ? pedido.vendedor
                : pedido.comprador;

            const nombre = contraparte?.nombre || 'Usuario';

            const fecha = fechaTexto(pedido.created_at);

            const cantidad = cantidadProductos(pedido);

            return `
                <article class="ped-item">

                    <div class="ped-item-info">

                        <h5 class="ped-item-numero">
                            Pedido #${Number(pedido.id)}
                        </h5>

                        <p class="ped-item-secundario">
                            ${escapar(fecha)}
                            &middot;
                            ${escapar(nombre)}
                            &middot;
                            ${cantidad} ${cantidad === 1 ? 'producto' : 'productos'}
                        </p>

                        ${insignia(pedido.estado)}

                    </div>

                    <div class="ped-item-derecha">

                        <span class="ped-item-total">
                            ${dinero(pedido.total)}
                        </span>

                        <button type="button"
                                class="ped-ver-detalles"
                                data-ped-ver="${Number(pedido.id)}"
                                data-ped-modo="${modo}"
                                aria-label="Ver detalles del pedido ${Number(pedido.id)}">
                            Ver detalles
                        </button>

                    </div>

                </article>
            `;
        }

        // ================================================================
        // ESTADOS DE INTERFAZ
        // ================================================================

        function estadoVacio(modo) {
            return `
                <div class="ped-vacio">

                    <h5>
                        ${modo === 'compras'
                            ? 'Todavía no tienes compras'
                            : 'Todavía no tienes ventas'}
                    </h5>

                    <p>
                        Aquí aparecerán tus pedidos cuando realices
                        o recibas una compra.
                    </p>

                </div>
            `;
        }

        function estadoSinResultados() {
            return `
                <div class="ped-vacio">

                    <h5>No encontramos pedidos</h5>

                    <p>
                        Intenta cambiar el filtro o utilizar
                        otras palabras para buscar.
                    </p>

                </div>
            `;
        }

        function estadoError(modo, mensaje) {
            return `
                <div class="ped-error" role="alert">

                    <h5>No se pudieron cargar los pedidos</h5>

                    <p>${escapar(mensaje)}</p>

                    <button type="button"
                            class="btn btn-outline-success btn-sm mt-3"
                            data-ped-reintentar="${modo}">
                        Intentar nuevamente
                    </button>

                </div>
            `;
        }

        function estadoCarga() {
            return `
                <div class="ped-cargando" role="status">

                    <div class="ped-spinner"></div>

                    <p>Cargando pedidos...</p>

                </div>
            `;
        }

        function mensajes(seccion) {
            return `
                ${seccion.aviso
                    ? `
                        <div class="ped-mensaje ped-mensaje--exito"
                             role="status">
                            ${escapar(seccion.aviso)}
                        </div>
                    `
                    : ''}

                ${seccion.error
                    ? `
                        <div class="ped-mensaje ped-mensaje--error"
                             role="alert">
                            ${escapar(seccion.error)}
                        </div>
                    `
                    : ''}
            `;
        }

        // ================================================================
        // DIBUJAR LISTADO
        // ================================================================

        function dibujar(modo) {
            const seccion = datos[modo];

            if (!seccion) return;

            const resultados = pedidosFiltrados(modo);

            if (modo === 'ventas') {
                const pendientes = contar(seccion.lista, 'pendiente');

                const contador = pagina.querySelector(
                    '#perfilNavVentasContador'
                );

                if (contador) {
                    contador.textContent = pendientes;
                    contador.classList.toggle('d-none', pendientes === 0);
                }
            }

            let contenido = '';

            if (seccion.cargando) {
                contenido = estadoCarga();

            } else if (seccion.error && !seccion.lista.length) {
                contenido = estadoError(modo, seccion.error);

            } else if (!seccion.lista.length) {
                contenido = estadoVacio(modo);

            } else if (!resultados.length) {
                contenido = estadoSinResultados();

            } else {
                contenido = `
                    <div class="ped-lista">
                        ${resultados.map(p => crearItem(p, modo)).join('')}
                    </div>
                `;
            }

            contenedores[modo].innerHTML = `
                <section class="ped-contenedor">

                    <header class="ped-encabezado">

                        <div>
                            <h3>
                                ${modo === 'compras' ? 'Mis compras' : 'Mis ventas'}
                            </h3>

                            <p class="ped-descripcion">
                                ${modo === 'compras'
                                    ? 'Consulta y administra tus pedidos.'
                                    : 'Consulta y administra los pedidos de tus clientes.'}
                            </p>
                        </div>

                    </header>

                    ${mensajes(seccion)}

                    ${!seccion.cargando && !seccion.error && seccion.lista.length
                        ? crearBuscador(modo) + crearFiltros(modo)
                        : ''}

                    ${contenido}

                </section>
            `;
        }

        // ================================================================
        // PROGRESO DEL PEDIDO
        // ================================================================

        function crearProgreso(estado) {
            if (estado === 'cancelado') return '';

            const indice = PASOS.findIndex(p => p.estado === estado);

            const terminado = estado === 'entregado';

            return `
                <ol class="ped-progreso" aria-label="Seguimiento del pedido">

                    ${PASOS.map((paso, i) => {

                        const listo = i < indice || terminado;
                        const actual = i === indice && !terminado;

                        return `
                            <li class="ped-paso
                                ${listo ? 'ped-paso--listo' : ''}
                                ${actual ? 'ped-paso--actual' : ''}"
                                ${actual ? 'aria-current="step"' : ''}>

                                <span class="ped-punto"></span>

                                <span class="ped-paso-texto">
                                    ${escapar(paso.texto)}
                                </span>

                            </li>
                        `;
                    }).join('')}

                </ol>
            `;
        }

        // ================================================================
        // DATOS DE CONTACTO
        // ================================================================

        function crearParte(titulo, parte, pedido, modo) {
            if (!parte) return '';

            const telefono = numeros(parte.telefono);

            const etiqueta = parte.tipo === 'organizacion'
                ? mayuscula(parte.tipo_organizacion || 'Organización')
                : parte.tipo === 'admin'
                    ? 'Tienda oficial'
                    : '';

            const recoger = modo === 'compras'
                && pedido.metodo_pago === 'recoger'
                && parte.direccion;

            return `
                <section class="ped-modal-parte">

                    <p class="ped-modal-parte-titulo">
                        ${escapar(titulo)}
                    </p>

                    <p class="ped-modal-parte-nombre">
                        ${escapar(parte.nombre)}
                        ${etiqueta
                            ? `<span class="badge text-bg-light border">
                                ${escapar(etiqueta)}
                               </span>`
                            : ''}
                    </p>

                    ${parte.persona
                        ? `<p class="small text-secondary mb-1">
                            Contacto: ${escapar(parte.persona)}
                           </p>`
                        : ''}

                    ${recoger
                        ? `
                            <p class="small mb-1">
                                <strong>Dirección:</strong>
                                ${escapar(parte.direccion)}
                            </p>

                            ${parte.horario
                                ? `<p class="small text-secondary mb-0">
                                    Horario: ${escapar(parte.horario)}
                                   </p>`
                                : ''}
                          `
                        : ''}

                    <div class="ped-modal-contacto">

                        ${telefono
                            ? `<a href="tel:${escapar(telefono)}">
                                ${escapar(telefonoTexto(parte.telefono))}
                               </a>`
                            : ''}

                        ${telefono.length === 10
                            ? `<a href="https://wa.me/52${escapar(telefono)}"
                                  target="_blank"
                                  rel="noopener noreferrer">
                                WhatsApp
                               </a>`
                            : ''}

                        ${parte.email
                            ? `<a href="mailto:${escapar(parte.email)}">
                                Correo electrónico
                               </a>`
                            : ''}

                    </div>

                </section>
            `;
        }

        // ================================================================
        // PRODUCTOS
        // ================================================================

        function crearProductos(pedido) {
            const items = Array.isArray(pedido.items)
                ? pedido.items
                : [];

            if (!items.length) {
                return `
                    <p class="small text-secondary">
                        No hay productos registrados.
                    </p>
                `;
            }

            return `
                <div class="ped-tabla-contenedor">

                    <table class="table table-sm ped-tabla"
                           aria-label="Productos del pedido">

                        <thead>
                            <tr>
                                <th>Producto</th>
                                <th class="text-center">Cant.</th>
                                <th class="text-end">Precio</th>
                                <th class="text-end">Subtotal</th>
                            </tr>
                        </thead>

                        <tbody>

                            ${items.map(item => {

                                const precio = Number(item.precio_unitario) || 0;
                                const cantidad = Number(item.cantidad) || 0;

                                return `
                                    <tr>
                                        <td>${escapar(item.nombre)}</td>

                                        <td class="text-center">
                                            ${cantidad}
                                        </td>

                                        <td class="text-end text-nowrap">
                                            ${dinero(precio)}
                                        </td>

                                        <td class="text-end text-nowrap">
                                            ${dinero(precio * cantidad)}
                                        </td>
                                    </tr>
                                `;
                            }).join('')}

                        </tbody>

                        <tfoot>
                            <tr>
                                <th colspan="3" class="text-end">
                                    Total
                                </th>

                                <th class="text-end text-nowrap">
                                    ${dinero(pedido.total)}
                                </th>
                            </tr>
                        </tfoot>

                    </table>

                </div>
            `;
        }

        // ================================================================
        // ACCIONES DISPONIBLES
        // ================================================================

        function accionesDisponibles(pedido, modo) {
            const vencimiento = pedido.estado === 'pendiente'
                ? describirVencimiento(pedido.expira_at)
                : null;

            const vencido = Boolean(vencimiento?.vencido);

            const boton = (accion, texto, clase) => `
                <button type="button"
                        class="btn ${clase}"
                        data-ped-accion="${accion}"
                        ${datos.procesando ? 'disabled' : ''}>
                    ${texto}
                </button>
            `;

            if (modo === 'compras') {
                return pedido.estado === 'pendiente'
                    ? boton(
                        'cancelar',
                        'Cancelar pedido',
                        'btn-outline-danger'
                    )
                    : '';
            }

            if (pedido.estado === 'pendiente') {
                return (
                    (!vencido
                        ? boton(
                            'marcar_pagado',
                            'Confirmar pago recibido',
                            'btn-success'
                        )
                        : '') +

                    boton(
                        'marcar_entregado',
                        'Marcar entregado',
                        'btn-outline-success'
                    ) +

                    boton(
                        'cancelar',
                        'Cancelar pedido',
                        'btn-outline-danger'
                    )
                );
            }

            if (pedido.estado === 'pagado') {
                return boton(
                    'marcar_entregado',
                    'Confirmar entrega',
                    'btn-success'
                );
            }

            return '';
        }

        // ================================================================
        // MODAL: INFORMACIÓN COMPLETA
        // ================================================================

        function dibujarModal() {
            const pedido = datos.pedidoActual;
            const modo = datos.modoActual;

            if (!pedido || !modo) return;

            const contraparte = modo === 'compras'
                ? pedido.vendedor
                : pedido.comprador;

            const metodo =
                METODOS_PAGO[pedido.metodo_pago]
                || pedido.metodo_pago
                || 'No especificado';

            const vencimiento = pedido.estado === 'pendiente'
                ? describirVencimiento(pedido.expira_at)
                : null;

            const contenido = `
                <div class="ped-modal-resumen">

                    <div>
                        <h6 class="fw-bold mb-2">
                            Pedido #${Number(pedido.id)}
                        </h6>

                        ${insignia(pedido.estado)}

                        <p class="small text-secondary mt-2 mb-0">
                            ${escapar(fechaTexto(pedido.created_at))}
                        </p>
                    </div>

                    <div class="text-end">

                        <small class="text-secondary d-block">
                            Total
                        </small>

                        <strong class="ped-modal-total">
                            ${dinero(pedido.total)}
                        </strong>

                    </div>

                </div>

                ${crearProgreso(pedido.estado)}

                ${vencimiento
                    ? `
                        <div class="ped-vencimiento" role="status">
                            ${escapar(vencimiento.texto)}
                            ${vencimiento.vencido
                                ? ' No se puede confirmar el pago.'
                                : ''}
                        </div>
                    `
                    : ''}

                ${pedido.estado === 'cancelado'
                    ? `
                        <div class="ped-cancelacion">
                            <strong>Motivo de cancelación</strong>
                            <p class="mb-0 mt-1">
                                ${escapar(
                                    pedido.motivo_cancelacion
                                    || 'Pedido cancelado.'
                                )}
                            </p>
                        </div>
                    `
                    : ''}

                <h6 class="ped-modal-subtitulo">
                    ${modo === 'compras' ? 'Información del vendedor' : 'Información del comprador'}
                </h6>

                ${crearParte(
                    modo === 'compras' ? 'Vendedor' : 'Comprador',
                    contraparte,
                    pedido,
                    modo
                )}

                <h6 class="ped-modal-subtitulo">
                    Productos del pedido
                </h6>

                ${crearProductos(pedido)}

                <h6 class="ped-modal-subtitulo">
                    Información del pago
                </h6>

                <div class="small text-secondary">
                    Método de pago:
                    <strong class="text-dark">
                        ${escapar(metodo)}
                    </strong>
                </div>

                ${datos.confirmacion
                    ? crearConfirmacionModal()
                    : ''}
            `;

            pagina.querySelector('#modalPedidoTitulo').textContent =
                `Pedido #${pedido.id}`;

            pagina.querySelector('#modalPedidoFecha').textContent =
                fechaTexto(pedido.created_at);

            pagina.querySelector('#modalPedidoContenido').innerHTML =
                contenido;

            const acciones = pagina.querySelector('#modalPedidoAcciones');

            acciones.innerHTML = `
                ${!datos.confirmacion
                    ? accionesDisponibles(pedido, modo)
                    : ''}

                <button type="button"
                        class="btn btn-outline-secondary"
                        data-bs-dismiss="modal"
                        ${datos.procesando ? 'disabled' : ''}>
                    Cerrar
                </button>
            `;
        }

        // ================================================================
        // CONFIRMACIÓN EN EL MODAL
        // ================================================================

        function crearConfirmacionModal() {
            const conf = datos.confirmacion;

            if (!conf) return '';

            const textos = CONFIRMACIONES[conf.accion];

            if (!textos) return '';

            return `
                <div class="ped-confirmacion
                    ${conf.accion === 'cancelar'
                        ? 'ped-confirmacion--peligro'
                        : ''}"
                    role="alert">

                    <h6 class="ped-confirmacion-titulo">
                        ${escapar(textos.titulo)}
                    </h6>

                    <p class="ped-confirmacion-texto">
                        ${escapar(textos.detalle)}
                    </p>

                    <div class="d-flex flex-wrap gap-2">

                        <button type="button"
                                class="btn ${textos.clase}"
                                data-ped-confirmar
                                ${datos.procesando ? 'disabled' : ''}>

                            ${datos.procesando
                                ? 'Procesando...'
                                : escapar(textos.boton)}

                        </button>

                        <button type="button"
                                class="btn btn-outline-secondary"
                                data-ped-volver
                                ${datos.procesando ? 'disabled' : ''}>
                            Volver
                        </button>

                    </div>

                </div>
            `;
        }

        // ================================================================
        // ABRIR DETALLES
        // ================================================================

        function abrirPedido(id, modo) {
            const pedido = datos[modo]?.lista.find(
                p => Number(p.id) === Number(id)
            );

            if (!pedido) return;

            datos.pedidoActual = pedido;
            datos.modoActual = modo;
            datos.confirmacion = null;

            dibujarModal();

            datos.modal.show();
        }

        // ================================================================
        // EJECUTAR ACCIÓN
        // ================================================================

        async function ejecutarAccion(accion) {
            if (datos.procesando || !datos.pedidoActual) return;

            const modo = datos.modoActual;
            const id = Number(datos.pedidoActual.id);

            datos.procesando = true;

            datos[modo].aviso = '';
            datos[modo].error = '';

            dibujarModal();

            let mensaje = '';
            let errorMensaje = '';

            try {
                const respuesta = await llamarApi(API, {
                    accion,
                    id
                });

                if (!respuesta || respuesta.exito === false) {
                    throw new Error(
                        respuesta?.mensaje || 'No se pudo completar la acción.'
                    );
                }

                mensaje = respuesta.mensaje || 'Operación realizada correctamente.';

            } catch (error) {
                errorMensaje = error.message
                    || 'No se pudo completar la operación.';
            }

            datos.procesando = false;
            datos.confirmacion = null;

            await cargarTodos();

            datos[modo].aviso = mensaje;
            datos[modo].error = errorMensaje;

            if (errorMensaje) {
                // Mantener el modal abierto para que el usuario
                // pueda leer el error y volver a intentarlo.
                const actualizado = datos[modo].lista.find(
                    p => Number(p.id) === id
                );

                if (actualizado) {
                    datos.pedidoActual = actualizado;
                    dibujarModal();
                }
            } else {
                datos.modal.hide();
            }

            dibujar(modo);
        }

        // ================================================================
        // EVENTOS DE LA INTERFAZ
        // ================================================================

        function manejarClick(evento) {
            const objetivo = evento.target;

            // FILTROS
            const filtro = objetivo.closest('[data-ped-filtro]');

            if (filtro) {
                const modo = filtro.dataset.pedModo;

                datos[modo].filtro = filtro.dataset.pedFiltro;

                dibujar(modo);

                return;
            }

            // LIMPIAR BÚSQUEDA
            const limpiar = objetivo.closest('[data-ped-limpiar]');

            if (limpiar) {
                const modo = limpiar.dataset.pedLimpiar;

                datos[modo].busqueda = '';

                dibujar(modo);

                return;
            }

            // REINTENTAR
            const reintentar = objetivo.closest('[data-ped-reintentar]');

            if (reintentar) {
                cargar(reintentar.dataset.pedReintentar);
                return;
            }

            // ABRIR MODAL
            const ver = objetivo.closest('[data-ped-ver]');

            if (ver) {
                abrirPedido(
                    Number(ver.dataset.pedVer),
                    ver.dataset.pedModo
                );

                return;
            }

            // ACCIÓN DEL PEDIDO
            const accion = objetivo.closest('[data-ped-accion]');

            if (accion && datos.pedidoActual) {
                if (datos.procesando) return;

                const nombreAccion = accion.dataset.pedAccion;

                if (!CONFIRMACIONES[nombreAccion]) return;

                // Comprobar que el pedido todavía tenga ese estado.
                const pedido = datos.pedidoActual;

                if (nombreAccion === 'marcar_pagado') {
                    const vencimiento = describirVencimiento(pedido.expira_at);

                    if (
                        pedido.estado !== 'pendiente'
                        || vencimiento?.vencido
                    ) {
                        return;
                    }
                }

                if (
                    nombreAccion === 'marcar_entregado'
                    && !['pendiente', 'pagado'].includes(pedido.estado)
                ) {
                    return;
                }

                if (
                    nombreAccion === 'cancelar'
                    && pedido.estado !== 'pendiente'
                ) {
                    return;
                }

                datos.confirmacion = {
                    accion: nombreAccion
                };

                dibujarModal();

                return;
            }

            // VOLVER DE LA CONFIRMACIÓN
            const volver = objetivo.closest('[data-ped-volver]');

            if (volver && !datos.procesando) {
                datos.confirmacion = null;
                dibujarModal();

                return;
            }

            // CONFIRMAR ACCIÓN
            const confirmar = objetivo.closest('[data-ped-confirmar]');

            if (confirmar && datos.confirmacion && !datos.procesando) {
                ejecutarAccion(datos.confirmacion.accion);
            }
        }

        pagina.addEventListener('click', manejarClick);

        // BUSCADOR: no reconstruir el input en cada tecla.
        pagina.addEventListener('input', evento => {
            const input = evento.target.closest('[data-ped-busqueda]');

            if (!input) return;

            const modo = input.dataset.pedBusqueda;

            if (!datos[modo]) return;

            datos[modo].busqueda = input.value;

            const seccion = input.closest('.ped-contenedor');

            const lista = seccion?.querySelector('.ped-lista');

            const resultados = pedidosFiltrados(modo);

            if (lista) {
                lista.innerHTML = resultados
                    .map(p => crearItem(p, modo))
                    .join('');
            } else {
                // Actualizar el resultado completo sin perder
                // el foco del buscador.
                const contenedor = contenedores[modo];
                const cuerpo = contenedor.querySelector('.ped-lista, .ped-vacio');

                if (cuerpo) {
                    const temporal = document.createElement('div');

                    temporal.innerHTML = resultados.length
                        ? `<div class="ped-lista">
                            ${resultados.map(p => crearItem(p, modo)).join('')}
                           </div>`
                        : estadoSinResultados();

                    cuerpo.replaceWith(temporal.firstElementChild);
                }
            }

            // Actualizar botón de limpiar sin reemplazar el input.
            const anterior = seccion.querySelector('[data-ped-limpiar]');

            if (input.value && !anterior) {
                const boton = document.createElement('button');

                boton.type = 'button';
                boton.className = 'btn btn-outline-secondary';
                boton.dataset.pedLimpiar = modo;
                boton.setAttribute('aria-label', 'Limpiar búsqueda');
                boton.textContent = '×';

                input.parentElement.appendChild(boton);
            } else if (!input.value && anterior) {
                anterior.remove();
            }
        });

        // ================================================================
        // CAMBIO DE VISTA
        // ================================================================

        function alCambiarVista(evento) {
            if (!document.body.contains(pagina)) {
                document.removeEventListener(
                    'perfil:vista',
                    alCambiarVista
                );

                return;
            }

            const vista = evento.detail?.vista;

            if (vista === 'compras' || (vista === 'ventas' && puedeVender)) {
                datos.confirmacion = null;
                datos[vista].aviso = '';

                cargar(vista);
            }
        }

        document.addEventListener('perfil:vista', alCambiarVista);

        // ================================================================
        // CARGA INICIAL
        // ================================================================

        dibujar('compras');

        if (puedeVender) {
            dibujar('ventas');
        }

        cargarTodos();
    }

    // ======================================================================
    // DETECTAR CARGA DINÁMICA
    // ======================================================================

    const observador = new MutationObserver(() => {
        if (document.getElementById('perfilPage')) {
            montar();
        }
    });

    if (document.body) {
        observador.observe(document.body, {
            childList: true,
            subtree: true
        });
    }

    montar();

})();
