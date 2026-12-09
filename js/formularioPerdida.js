// =====================================================================
// formularioPerdida.js: página "Reportar mascota perdida".
// POST api/perdidos.php?accion=crear con FormData (incluye imagen).
// =====================================================================

(function () {

    const $ = (id) => document.getElementById(id);

    function mostrarError(msg) {
        const box = $("fpError");
        if (!box) return;
        box.textContent = msg;
        box.classList.remove("d-none");
        box.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    function mostrarExito(msg) {
        const box = $("fpExito");
        if (!box) return;
        box.textContent = msg;
        box.classList.remove("d-none");
        box.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    window.iniciarFormularioPerdida = async function (raiz) {

        const seccion = raiz || $("formularioPerdida");
        if (!seccion) return;
        if (seccion.dataset.inicializado === "true") return;
        seccion.dataset.inicializado = "true";

        // --- 1) Sesión requerida ---
        const usuario = await obtenerSesion();
        actualizarNavbar();

        if (!usuario) {
            seccion.querySelector(".container").innerHTML = `
                <div class="container py-5" style="max-width:520px">
                    <div class="card shadow-sm">
                        <div class="card-body text-center p-4">
                            <h1 class="h5 mb-3">Necesitas iniciar sesión</h1>
                            <p class="text-muted">Para reportar una mascota perdida debes tener una cuenta.</p>
                            <button class="btn btn-success me-2" id="fpIrLogin">Iniciar sesión</button>
                            <button class="btn btn-outline-secondary" id="fpIrInicio">Volver al inicio</button>
                        </div>
                    </div>
                </div>`;
            $("fpIrLogin").addEventListener("click", () => cargarPagina("pages/formularios/login.html"));
            $("fpIrInicio").addEventListener("click", () => cargarPagina("pages/inicio.html"));
            return;
        }

        // --- 2) Leaflet debe estar cargado ---
        if (typeof L === "undefined") {
            const div = $("fpMapa");
            const aviso = document.createElement("div");
            aviso.className = "alert alert-warning";
            aviso.textContent = "Leaflet no está cargado. Revisa index.html.";
            div.replaceWith(aviso);
            return;
        }

        // --- 3) Fecha máxima = hoy ---
        const hoy = new Date();
        $("fpFecha").max = [
            hoy.getFullYear(),
            String(hoy.getMonth() + 1).padStart(2, "0"),
            String(hoy.getDate()).padStart(2, "0"),
        ].join("-");

        // --- 4) Mapa ---
        const icono = L.icon({
            iconUrl:       "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png",
            iconRetinaUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png",
            shadowUrl:     "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
            iconSize:      [25, 41],
            iconAnchor:    [12, 41],
        });

        const mapa = L.map("fpMapa").setView([20.9, -89.0], 8);

        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        }).addTo(mapa);

        let marcador = null;

        const actualizarCoords = (lat, lng) => {
            $("fpLat").value = Number(lat).toFixed(6);
            $("fpLng").value = Number(lng).toFixed(6);
            $("fpCoords").textContent =
                `Latitud: ${Number(lat).toFixed(6)} — Longitud: ${Number(lng).toFixed(6)}`;
        };

        const colocarMarcador = (lat, lng) => {
            if (marcador) {
                marcador.setLatLng([lat, lng]);
            } else {
                marcador = L.marker([lat, lng], { icon: icono, draggable: true }).addTo(mapa);
                marcador.on("dragend", () => {
                    const p = marcador.getLatLng();
                    actualizarCoords(p.lat, p.lng);
                });
            }
            actualizarCoords(lat, lng);
            mapa.flyTo([lat, lng], 16);
        };

        mapa.on("click", (e) => colocarMarcador(e.latlng.lat, e.latlng.lng));

        // --- 5) Geolocalización ---
        $("fpGeo").addEventListener("click", () => {
            if (!navigator.geolocation) {
                mostrarError("Tu navegador no soporta geolocalización.");
                return;
            }
            const btn = $("fpGeo");
            const original = btn.textContent;
            btn.disabled = true;
            btn.textContent = "Obteniendo ubicación...";

            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    colocarMarcador(pos.coords.latitude, pos.coords.longitude);
                    btn.disabled = false;
                    btn.textContent = original;
                },
                (err) => {
                    btn.disabled = false;
                    btn.textContent = original;
                    mostrarError(err.code === err.PERMISSION_DENIED
                        ? "Debes permitir el acceso a tu ubicación."
                        : "No se pudo obtener tu ubicación.");
                },
                { enableHighAccuracy: true, timeout: 15000 }
            );
        });

        // --- 6) Submit ---
        $("formPerdida").addEventListener("submit", async (e) => {
            e.preventDefault();

            $("fpError").classList.add("d-none");
            $("fpExito").classList.add("d-none");

            if (!$("fpLat").value || !$("fpLng").value) {
                mostrarError("Selecciona la ubicación en el mapa.");
                return;
            }
            if (!$("fpImagen").files[0]) {
                mostrarError("Selecciona una foto de tu mascota.");
                return;
            }

            const fd = new FormData(e.target);
            fd.append("accion", "crear");

            const btn = $("fpSubmit");
            btn.disabled = true;
            btn.textContent = "Publicando...";

            try {
                await llamarApi("api/perdidos.php", fd);
                mostrarExito("¡Aviso publicado! Redirigiendo…");
                setTimeout(() => cargarPagina("pages/Perdidos.html"), 900);
            } catch (err) {
                mostrarError(err.message || "No se pudo publicar el aviso.");
                btn.disabled = false;
                btn.textContent = "Publicar mascota perdida";
            }
        });
    };

})();