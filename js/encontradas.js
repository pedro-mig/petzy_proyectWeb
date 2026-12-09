// =====================================================================
// encontradas.js: página "Mascotas encontradas".
// Llama a api/encontradas.php (endpoint dedicado, encontrada=1).
// =====================================================================

(function () {

    const TIPOS = [
        { valor: "todos", etiqueta: "Todos" },
        { valor: "Perro", etiqueta: "Perros" },
        { valor: "Gato",  etiqueta: "Gatos" },
        { valor: "Otro",  etiqueta: "Otros" }
    ];

    const IMG_RESPALDO = "https://placehold.co/600x450?text=Sin+fotografia";
    const LARGO_DESCRIPCION = 110;

    const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => (
        { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
    ));

    const aFecha = (texto) => {
        if (!texto) return null;
        const [anio, mes, dia] = String(texto).split("-").map(Number);
        const fecha = new Date(anio, mes - 1, dia);
        return Number.isNaN(fecha.getTime()) ? null : fecha;
    };

    const formatearFecha = (texto) => {
        const f = aFecha(texto);
        return f
            ? f.toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })
            : "Fecha no indicada";
    };

    window.iniciarEncontradas = function (raiz) {

        const seccion = raiz || document.getElementById("encontradas");
        if (!seccion || seccion.dataset.inicializado === "true") return;
        seccion.dataset.inicializado = "true";

        const $ = (id) => seccion.querySelector("#" + id);

        const estado = {
            mascotas: [],
            busqueda: "",
            tipo: "todos",
            orden: "recientes",
            cargando: true,
            error: "",
            expandidas: {},   // { [id]: true } para descripciones largas
        };

        const inputBusqueda = $("buscarEncontrada");

        // --- navbar sticky ---
        const nav = document.querySelector("#navbar nav");
        seccion.style.setProperty("--alto-nav", (nav ? nav.offsetHeight : 0) + "px");

        // ───────── Datos ─────────
        async function cargar() {
            estado.cargando = true;
            estado.error = "";
            pintar();

            try {
                const resp = await fetch("api/encontradas.php?accion=listar");
                const res = await resp.json();
                if (!resp.ok || !res.exito) throw new Error(res.mensaje || "Error al cargar.");
                estado.mascotas = res.mascotas || [];
            } catch (e) {
                console.error(e);
                estado.error = "Ups, no pudimos cargar las mascotas. Revisa tu conexión e inténtalo otra vez.";
            }
            estado.cargando = false;
            pintar();
        }

        // ───────── Derivados ─────────
        function filtradas() {
            const term = estado.busqueda.trim().toLowerCase();

            let lista = estado.mascotas.filter((m) => {
                const txt = `${m.nombre} ${m.raza} ${m.descripcion} ${m.sexo} ${m.tipo}`.toLowerCase();
                return txt.includes(term) && (estado.tipo === "todos" || m.tipo === estado.tipo);
            });

            if (estado.orden === "antiguos") lista = [...lista].reverse();
            if (estado.orden === "nombre") {
                lista = [...lista].sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es"));
            }
            return lista;
        }

        function conteoPorTipo() {
            const c = { todos: estado.mascotas.length };
            estado.mascotas.forEach((m) => { c[m.tipo] = (c[m.tipo] || 0) + 1; });
            return c;
        }

        // ───────── Pintado ─────────
        function pintar() {
            const lista = filtradas();
            const hayFiltros = estado.busqueda.trim() !== "" || estado.tipo !== "todos";
            const conteo = conteoPorTipo();

            // Botones de tipo
            $("encTipos").innerHTML = TIPOS.map((t) => `
                <button type="button"
                        class="btn btn-sm ${estado.tipo === t.valor ? "btn-success" : "btn-outline-success"}"
                        aria-pressed="${estado.tipo === t.valor}"
                        data-tipo="${t.valor}">
                    ${t.etiqueta}
                    ${!estado.cargando && !estado.error
                        ? `<span class="ms-1 opacity-75">(${conteo[t.valor] || 0})</span>` : ""}
                </button>
            `).join("");

            $("encBorrarBusqueda").classList.toggle("d-none", estado.busqueda === "");

            // Error
            const cajaError = $("encError");
            cajaError.classList.toggle("d-none", !estado.error);
            cajaError.classList.toggle("d-flex", !!estado.error);
            $("encErrorTexto").textContent = estado.error;

            // Estado / filtros activos
            const cajaEstado = $("encEstado");
            cajaEstado.classList.toggle("d-none", !!estado.error);

            if (!estado.error) {
                const total = estado.mascotas.length;
                let html = `<small class="text-body-secondary">${
                    estado.cargando
                        ? "Buscando historias…"
                        : `Mostrando ${lista.length} de ${total} ${total === 1 ? "mascota" : "mascotas"}`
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

            // Tarjetas
            const cont = $("encLista");

            if (estado.cargando) {
                cont.innerHTML = [1, 2, 3].map(() => `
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
                cont.innerHTML = "";
            } else {
                cont.innerHTML = lista.map(tarjeta).join("");
                cont.querySelectorAll("img").forEach((img) => {
                    img.addEventListener("error", () => { img.src = IMG_RESPALDO; }, { once: true });
                });
            }

            // Sin resultados
            const vacio = !estado.cargando && !estado.error && lista.length === 0;
            $("encVacio").classList.toggle("d-none", !vacio);

            if (vacio) {
                const sinAvisos = estado.mascotas.length === 0;
                $("encVacioTitulo").textContent = sinAvisos
                    ? "Aún no hay reencuentros publicados"
                    : "No encontramos a nadie con esa búsqueda";
                $("encVacioTexto").textContent = sinAvisos
                    ? "Cuando una mascota vuelva a casa, su historia aparecerá aquí."
                    : "Prueba con otra palabra, revisa cómo está escrita o cambia el tipo de animal.";
                $("encVerTodos").classList.toggle("d-none", !hayFiltros);
            }
        }

        function tarjeta(m) {
            const desc = m.descripcion || "";
            const larga = desc.length > LARGO_DESCRIPCION;
            const abierta = !!estado.expandidas[m.id];

            const texto = larga && !abierta
                ? `${esc(desc.slice(0, LARGO_DESCRIPCION).trimEnd())}…`
                : esc(desc);

            return `
                <div class="col-12 col-sm-6 col-lg-4">
                    <article class="card tarjeta h-100 border overflow-hidden rounded-3">
                        <div class="position-relative">
                            <div class="ratio ratio-4x3">
                                <img src="${esc(m.imagen_url || IMG_RESPALDO)}"
                                     class="card-img-top"
                                     alt="${esc(m.tipo)} encontrado: ${esc(m.nombre)}"
                                     style="object-fit:cover" loading="lazy">
                            </div>
                            <span class="badge rounded-2 bg-white text-success-emphasis border position-absolute top-0 end-0 m-3 px-3 py-2 fw-medium">
                                <span class="punto text-success" aria-hidden="true"></span>Ya está en casa
                            </span>
                        </div>

                        <div class="card-body d-flex flex-column p-3">
                            <h2 class="card-title h5 fw-bold mb-1 titulo-serif">${esc(m.nombre)}</h2>
                            <p class="text-body-secondary small mb-3">
                                ${esc([m.tipo, m.raza, m.sexo].filter(Boolean).join(" · "))}
                            </p>

                            <dl class="row small mb-3 border-top pt-3">
                                <dt class="col-5 fw-normal text-body-secondary">Se perdió el</dt>
                                <dd class="col-7 fw-medium mb-0">${esc(formatearFecha(m.fecha_perdida))}</dd>
                            </dl>

                            ${desc ? `
                                <div class="mt-auto">
                                    <p class="card-text small text-body-secondary mb-1">${texto}</p>
                                    ${larga ? `
                                        <button type="button" class="btn btn-link btn-sm text-success p-0"
                                                aria-expanded="${abierta}" data-leer-mas="${m.id}">
                                            ${abierta ? "Leer menos" : "Leer más"}
                                            <span class="visually-hidden"> sobre ${esc(m.nombre)}</span>
                                        </button>` : ""}
                                </div>` : ""}
                        </div>
                    </article>
                </div>`;
        }

        // ───────── Eventos ─────────
        const limpiarFiltros = () => {
            estado.busqueda = "";
            estado.tipo = "todos";
            inputBusqueda.value = "";
            pintar();
        };

        inputBusqueda.addEventListener("input", (e) => {
            estado.busqueda = e.target.value;
            pintar();
        });

        $("encBorrarBusqueda").addEventListener("click", () => {
            estado.busqueda = "";
            inputBusqueda.value = "";
            pintar();
            inputBusqueda.focus();
        });

        $("encOrden").addEventListener("change", (e) => {
            estado.orden = e.target.value;
            pintar();
        });

        $("encTipos").addEventListener("click", (e) => {
            const btn = e.target.closest("[data-tipo]");
            if (btn) { estado.tipo = btn.dataset.tipo; pintar(); }
        });

        $("encEstado").addEventListener("click", (e) => {
            const btn = e.target.closest("[data-quitar]");
            if (!btn) return;
            if (btn.dataset.quitar === "tipo") {
                estado.tipo = "todos";
                pintar();
            } else if (btn.dataset.quitar === "busqueda") {
                estado.busqueda = "";
                inputBusqueda.value = "";
                pintar();
            } else {
                limpiarFiltros();
            }
        });

        // Delegación para "Leer más"
        $("encLista").addEventListener("click", (e) => {
            const btn = e.target.closest("[data-leer-mas]");
            if (!btn) return;
            const id = Number(btn.dataset.leerMas);
            estado.expandidas[id] = !estado.expandidas[id];
            pintar();
        });

        $("encReintentar").addEventListener("click", cargar);
        $("encVerTodos").addEventListener("click", limpiarFiltros);

        // Atajo "/" para enfocar el buscador
        if (window.__encTecla) window.removeEventListener("keydown", window.__encTecla);
        window.__encTecla = (e) => {
            const enCampo = ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName);
            if (e.key === "/" && !enCampo) {
                e.preventDefault();
                inputBusqueda.focus();
            }
        };
        window.addEventListener("keydown", window.__encTecla);

        cargar();
    };

})();