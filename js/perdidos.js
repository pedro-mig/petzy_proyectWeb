// =====================================================================
// perdidos.js: lógica de pages/Perdidos.html (mascotas perdidas).
// cargarPagina() llama a iniciarPerdidos() cada vez que se abre la página
// (por el atributo data-init de la página).
// =====================================================================

(function () {

    const TIPOS = [
        { valor: "todos", etiqueta: "Todos" },
        { valor: "Perro", etiqueta: "Perros" },
        { valor: "Gato",  etiqueta: "Gatos" },
        { valor: "Otro",  etiqueta: "Otros" }
    ];

    const IMG_RESPALDO = "https://placehold.co/600x450?text=Sin+fotografia";

    const ICONO = () => L.icon({
        iconUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png",
        iconRetinaUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png",
        shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
        iconSize: [25, 41],
        iconAnchor: [12, 41]
    });


    // ───────── Utilidades ─────────

    // Escapa texto del usuario antes de meterlo en HTML (evita XSS).
    const esc = (valor) => String(valor ?? "").replace(/[&<>"']/g, (c) => (
        { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
    ));

    const aFecha = (texto) => {
        if (!texto) return null;
        const [anio, mes, dia] = String(texto).split("-").map(Number);
        const fecha = new Date(anio, mes - 1, dia);
        return Number.isNaN(fecha.getTime()) ? null : fecha;
    };

    const formatearFecha = (texto) => {
        const fecha = aFecha(texto);
        return fecha
            ? fecha.toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })
            : "Fecha no indicada";
    };

    // "hoy", "ayer", "hace 5 días", "hace 3 semanas"…
    const haceCuanto = (texto) => {
        const fecha = aFecha(texto);
        if (!fecha) return "";
        const hoy = new Date();
        hoy.setHours(0, 0, 0, 0);
        const dias = Math.round((hoy - fecha) / 86400000);
        if (dias <= 0) return "hoy";
        if (dias === 1) return "ayer";
        if (dias < 14) return `hace ${dias} días`;
        if (dias < 60) return `hace ${Math.floor(dias / 7)} semanas`;
        return `hace ${Math.floor(dias / 30)} meses`;
    };

    const coordenadasValidas = (m) => {
        const lat = Number(m.latitud);
        const lng = Number(m.longitud);
        return (
            m.latitud !== null && m.longitud !== null &&
            Number.isFinite(lat) && Number.isFinite(lng) &&
            Math.abs(lat) <= 90 && Math.abs(lng) <= 180
        );
    };


    // ───────── Página ─────────

    window.iniciarPerdidos = function (raiz) {

        const $ = (id) => raiz.querySelector("#" + id);

        const estado = {
            mascotas: [],
            busqueda: "",
            tipo: "todos",
            orden: "recientes",
            cargando: true,
            error: ""
        };

        let seleccionada = null;
        let mapa = null;
        let botonOrigen = null;
        let temporizadorCopia = null;

        const modalEl = $("modalMascota");
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);

        // El buscador "pegajoso" debe quedar debajo del navbar.
        const nav = document.querySelector("#navbar nav");
        raiz.style.setProperty("--alto-nav", (nav ? nav.offsetHeight : 0) + "px");


        // ───────── Datos ─────────
        async function cargarMascotas() {

            estado.cargando = true;
            estado.error = "";
            pintar();

            try {

                const respuesta = await fetch("api/perdidos.php?accion=listar");
                const resultado = await respuesta.json();

                if (!respuesta.ok || !resultado.exito) {
                    throw new Error(resultado.mensaje || "Error al cargar.");
                }

                estado.mascotas = resultado.mascotas;

            } catch (error) {

                console.error(error);
                estado.error = "Ups, no pudimos cargar los avisos. Revisa tu conexión e inténtalo otra vez.";

            }

            estado.cargando = false;
            pintar();
        }


        // ───────── Derivados ─────────
        function filtradas() {

            const termino = estado.busqueda.trim().toLowerCase();

            let lista = estado.mascotas.filter((m) => {
                const texto = `${m.nombre} ${m.raza} ${m.descripcion} ${m.sexo} ${m.tipo}`.toLowerCase();
                return texto.includes(termino) && (estado.tipo === "todos" || m.tipo === estado.tipo);
            });

            // El servidor ya las manda de más reciente a más antigua.
            if (estado.orden === "antiguos") lista = [...lista].reverse();
            if (estado.orden === "nombre") {
                lista = [...lista].sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es"));
            }

            return lista;
        }

        function conteoPorTipo() {
            const conteo = { todos: estado.mascotas.length };
            estado.mascotas.forEach((m) => { conteo[m.tipo] = (conteo[m.tipo] || 0) + 1; });
            return conteo;
        }


        // ───────── Pintado ─────────
        function pintar() {

            const lista = filtradas();
            const hayFiltros = estado.busqueda.trim() !== "" || estado.tipo !== "todos";
            const conteo = conteoPorTipo();

            // Botones de tipo
            $("pTipos").innerHTML = TIPOS.map((t) => `
                <button type="button"
                        class="btn btn-sm ${estado.tipo === t.valor ? "btn-success" : "btn-outline-success"}"
                        aria-pressed="${estado.tipo === t.valor}"
                        data-tipo="${t.valor}">
                    ${t.etiqueta}
                    ${!estado.cargando && !estado.error
                        ? `<span class="ms-1 opacity-75">(${conteo[t.valor] || 0})</span>` : ""}
                </button>`).join("");

            $("borrarBusqueda").classList.toggle("d-none", estado.busqueda === "");

            // Error
            const cajaError = $("pError");
            cajaError.classList.toggle("d-none", !estado.error);
            cajaError.classList.toggle("d-flex", !!estado.error);
            $("pErrorTexto").textContent = estado.error;

            // Contador y filtros activos
            const cajaEstado = $("pEstado");
            cajaEstado.classList.toggle("d-none", !!estado.error);

            if (!estado.error) {

                const total = estado.mascotas.length;
                let html = `<small class="text-body-secondary">${
                    estado.cargando
                        ? "Buscando avisos…"
                        : `Mostrando ${lista.length} de ${total} ${total === 1 ? "aviso" : "avisos"}`
                }</small>`;

                if (!estado.cargando && estado.tipo !== "todos") {
                    const et = TIPOS.find((t) => t.valor === estado.tipo)?.etiqueta;
                    html += `<button type="button" class="btn btn-sm btn-outline-success" data-quitar="tipo">
                                ${esc(et)} <span aria-hidden="true">×</span>
                                <span class="visually-hidden">Quitar filtro de tipo</span></button>`;
                }
                if (!estado.cargando && estado.busqueda.trim()) {
                    html += `<button type="button" class="btn btn-sm btn-outline-success" data-quitar="busqueda">
                                “${esc(estado.busqueda.trim())}” <span aria-hidden="true">×</span>
                                <span class="visually-hidden">Quitar búsqueda</span></button>`;
                }
                if (!estado.cargando && hayFiltros) {
                    html += `<button type="button" class="btn btn-link btn-sm text-success p-0" data-quitar="todo">
                                Quitar todos los filtros</button>`;
                }

                cajaEstado.innerHTML = html;
            }

            // Tarjetas (o esqueletos mientras carga)
            const contenedor = $("pLista");

            if (estado.cargando) {

                contenedor.innerHTML = [1, 2, 3].map(() => `
                    <div class="col-12 col-sm-6 col-lg-4" aria-hidden="true">
                        <div class="card h-100 border rounded-3 overflow-hidden placeholder-glow">
                            <div class="ratio ratio-4x3"><span class="placeholder w-100 h-100 rounded-0"></span></div>
                            <div class="card-body">
                                <span class="placeholder col-6 mb-3"></span>
                                <span class="placeholder col-12"></span>
                                <span class="placeholder col-10"></span>
                                <span class="placeholder col-8"></span>
                            </div>
                        </div>
                    </div>`).join("");

            } else if (estado.error) {

                contenedor.innerHTML = "";

            } else {

                contenedor.innerHTML = lista.map(tarjeta).join("");

                contenedor.querySelectorAll("img").forEach((img) => {
                    img.addEventListener("error", () => { img.src = IMG_RESPALDO; }, { once: true });
                });
            }

            // Sin resultados
            const vacio = !estado.cargando && !estado.error && lista.length === 0;
            $("pVacio").classList.toggle("d-none", !vacio);

            if (vacio) {
                const sinAvisos = estado.mascotas.length === 0;
                $("pVacioTitulo").textContent = sinAvisos
                    ? "Por ahora no hay mascotas perdidas"
                    : "No encontramos a nadie con esa búsqueda";
                $("pVacioTexto").textContent = sinAvisos
                    ? "¡Buena señal! Si alguien publica un aviso, aparecerá aquí."
                    : "Prueba con otra palabra, revisa cómo está escrita o cambia el tipo de animal.";
                $("pVerTodos").classList.toggle("d-none", !hayFiltros);
            }
        }

        function tarjeta(m) {

            const tieneMapa = coordenadasValidas(m);
            const detalle = [m.tipo, m.raza, m.sexo].filter(Boolean).join(" · ");

            return `
            <div class="col-12 col-sm-6 col-lg-4">
                <article class="card tarjeta h-100 border overflow-hidden rounded-3">

                    <div class="position-relative">
                        <div class="ratio ratio-4x3">
                            <img src="${esc(m.imagen_url || IMG_RESPALDO)}"
                                 class="card-img-top"
                                 alt="${esc(m.tipo)} perdido: ${esc(m.nombre)}"
                                 style="object-fit: cover;"
                                 loading="lazy">
                        </div>
                        <span class="badge rounded-2 bg-white text-danger-emphasis border position-absolute top-0 end-0 m-3 px-3 py-2 fw-medium">
                            Se perdió ${esc(haceCuanto(m.fecha_perdida))}
                        </span>
                    </div>

                    <div class="card-body d-flex flex-column p-3">
                        <h2 class="card-title h5 fw-bold mb-1 titulo-serif">${esc(m.nombre)}</h2>
                        <p class="text-body-secondary small mb-3">${esc(detalle)}</p>

                        <dl class="row small mb-3 border-top pt-3">
                            <dt class="col-5 fw-normal text-body-secondary">Se perdió el</dt>
                            <dd class="col-7 fw-medium mb-2">${esc(formatearFecha(m.fecha_perdida))}</dd>
                            ${m.contacto ? `
                            <dt class="col-5 fw-normal text-body-secondary">Contacto de la familia</dt>
                            <dd class="col-7 fw-medium mb-0 text-break">${esc(m.contacto)}</dd>` : ""}
                        </dl>

                        <p class="card-text small text-body-secondary mb-3"
                           style="display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; min-height:4.5em;">
                            ${esc(m.descripcion)}
                        </p>

                        <div class="mt-auto d-grid gap-2">
                            <button type="button" class="btn btn-success" data-id="${m.id}">
                                ${tieneMapa
                                    ? `Conocer a ${esc(m.nombre)} y ver dónde se perdió`
                                    : `Conocer a ${esc(m.nombre)}`}
                            </button>
                        </div>
                    </div>

                </article>
            </div>`;
        }


        // ───────── Modal ─────────
        function abrirModal(mascota, boton) {

            seleccionada = mascota;
            botonOrigen = boton;

            $("titulo-modal").textContent = mascota.nombre;
            $("modalSubtitulo").textContent =
                [mascota.tipo, mascota.raza, mascota.sexo].filter(Boolean).join(" · ") +
                ` — perdido ${haceCuanto(mascota.fecha_perdida)} (${formatearFecha(mascota.fecha_perdida)})`;

            const desc = $("modalDescripcion");
            desc.textContent = mascota.descripcion || "";
            desc.classList.toggle("d-none", !mascota.descripcion);

            const contacto = $("modalContacto");
            contacto.textContent = mascota.contacto ? "Contacto de la familia: " + mascota.contacto : "";
            contacto.classList.toggle("d-none", !mascota.contacto);

            const btnCopiar = $("btnCopiar");
            btnCopiar.textContent = "Copiar contacto de la familia";
            btnCopiar.classList.toggle("d-none", !mascota.contacto);

            const hayMapa = coordenadasValidas(mascota);
            $("modalMapa").classList.toggle("d-none", !hayMapa);
            $("modalSinMapa").classList.toggle("d-none", hayMapa);

            const enlace = $("btnComoLlegar");
            enlace.classList.toggle("d-none", !hayMapa);
            if (hayMapa) {
                enlace.href = "https://www.google.com/maps/dir/?api=1&destination=" +
                    Number(mascota.latitud) + "," + Number(mascota.longitud);
            }

            modal.show();
        }

        // El mapa se crea cuando el modal ya es visible (si no, Leaflet mide mal).
        modalEl.addEventListener("shown.bs.modal", () => {

            if (!seleccionada || !coordenadasValidas(seleccionada)) return;

            const lat = Number(seleccionada.latitud);
            const lng = Number(seleccionada.longitud);

            mapa = L.map($("modalMapa"), { scrollWheelZoom: false }).setView([lat, lng], 16);

            L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
                attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            }).addTo(mapa);

            L.marker([lat, lng], { icon: ICONO() }).addTo(mapa);
        });

        modalEl.addEventListener("hidden.bs.modal", () => {

            if (mapa) {
                mapa.remove();
                mapa = null;
            }

            seleccionada = null;

            if (botonOrigen && document.body.contains(botonOrigen)) {
                botonOrigen.focus();
            }
        });

        async function copiarContacto() {

            if (!seleccionada?.contacto) return;

            const boton = $("btnCopiar");

            try {
                await navigator.clipboard.writeText(seleccionada.contacto);
                boton.textContent = "¡Contacto copiado!";
            } catch {
                boton.textContent = "No se pudo copiar; selecciónalo arriba";
            }

            clearTimeout(temporizadorCopia);
            temporizadorCopia = setTimeout(() => {
                boton.textContent = "Copiar contacto de la familia";
            }, 2500);
        }


        // ───────── Eventos ─────────
        const limpiarFiltros = () => {
            estado.busqueda = "";
            estado.tipo = "todos";
            $("buscarMascota").value = "";
            pintar();
        };

        $("buscarMascota").addEventListener("input", (e) => {
            estado.busqueda = e.target.value;
            pintar();
        });

        $("borrarBusqueda").addEventListener("click", () => {
            estado.busqueda = "";
            $("buscarMascota").value = "";
            pintar();
            $("buscarMascota").focus();
        });

        $("ordenAvisos").addEventListener("change", (e) => {
            estado.orden = e.target.value;
            pintar();
        });

        $("pTipos").addEventListener("click", (e) => {
            const boton = e.target.closest("[data-tipo]");
            if (boton) {
                estado.tipo = boton.dataset.tipo;
                pintar();
            }
        });

        $("pEstado").addEventListener("click", (e) => {
            const boton = e.target.closest("[data-quitar]");
            if (!boton) return;

            if (boton.dataset.quitar === "tipo") {
                estado.tipo = "todos";
                pintar();
            } else if (boton.dataset.quitar === "busqueda") {
                estado.busqueda = "";
                $("buscarMascota").value = "";
                pintar();
            } else {
                limpiarFiltros();
            }
        });

        $("pLista").addEventListener("click", (e) => {
            const boton = e.target.closest("[data-id]");
            if (!boton) return;

            const mascota = estado.mascotas.find((m) => m.id === Number(boton.dataset.id));
            if (mascota) abrirModal(mascota, boton);
        });

        $("pReintentar").addEventListener("click", cargarMascotas);
        $("pVerTodos").addEventListener("click", limpiarFiltros);
        $("btnCopiar").addEventListener("click", copiarContacto);

        // "/" enfoca el buscador (un solo listener aunque se abra la página varias veces)
        if (window.__perdidosTecla) {
            window.removeEventListener("keydown", window.__perdidosTecla);
        }

        window.__perdidosTecla = (e) => {
            const buscador = document.getElementById("buscarMascota");
            const enCampo = ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName);

            if (e.key === "/" && buscador && !enCampo && !seleccionada) {
                e.preventDefault();
                buscador.focus();
            }
        };

        window.addEventListener("keydown", window.__perdidosTecla);

        cargarMascotas();
    };

})();
