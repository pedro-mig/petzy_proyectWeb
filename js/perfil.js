
async function inicializarPerfil() {
    const page = document.getElementById("perfilPage");

    if (!page || page.dataset.inicializado === "true") return;

    // Evita inicializar dos veces la misma página.
    page.dataset.inicializado = "true";

    const usuario = await obtenerSesion();
    actualizarNavbar();

    if (!usuario) {
        await exigirSesion();
        return;
    }

    const badgeRol = document.getElementById("perfilRol");
    const inputNombre = document.getElementById("perfilNombre");
    const inputApellidos = document.getElementById("perfilApellidos");
    const inputTelefono = document.getElementById("perfilTelefono");
    const inputEmail = document.getElementById("perfilEmail");
    const formPerfil = document.getElementById("formPerfil");
    const btnGuardar = document.getElementById("btnGuardarPerfil");
    const alertaError = document.getElementById("perfilError");
    const alertaExito = document.getElementById("perfilMensaje");

    const etiquetasRol = {
        usuario: "Usuario",
        organizacion: "Veterinaria / Refugio",
        admin: "Administrador"
    };

    function ocultarAlertas() {
        alertaError?.classList.add("d-none");
        alertaExito?.classList.add("d-none");
    }

    function mostrarError(mensaje) {
        ocultarAlertas();

        if (alertaError) {
            alertaError.textContent = mensaje;
            alertaError.classList.remove("d-none");
        }
    }

    function mostrarExito(mensaje) {
        ocultarAlertas();

        if (alertaExito) {
            alertaExito.textContent = mensaje;
            alertaExito.classList.remove("d-none");
        }
    }

    // CARGAR DATOS DEL PERFIL
    try {
        const respuesta = await llamarApi("api/perfil.php", {
            accion: "obtener"
        });

        const perfil = respuesta.perfil;

        if (!perfil) {
            throw new Error("No se recibieron los datos del perfil.");
        }

        if (badgeRol) {
            badgeRol.textContent =
                etiquetasRol[perfil.rol] || perfil.rol;
        }

        if (inputNombre) inputNombre.value = perfil.nombre ?? "";
        if (inputApellidos) inputApellidos.value = perfil.apellidos ?? "";
        if (inputTelefono) inputTelefono.value = perfil.telefono ?? "";
        if (inputEmail) inputEmail.value = perfil.email ?? "";

    } catch (error) {
        mostrarError(
            error.message || "No se pudieron cargar los datos del perfil."
        );
        return;
    }

    // ACTUALIZAR DATOS DEL PERFIL
    formPerfil?.addEventListener("submit", async (e) => {
        e.preventDefault();
        ocultarAlertas();

        const nombre = inputNombre.value.trim();
        const apellidos = inputApellidos.value.trim();
        const telefono = inputTelefono.value.replace(/\D+/g, "");

        if (!nombre || !apellidos) {
            mostrarError("Completa tu nombre y apellidos.");
            return;
        }

        if (telefono.length !== 10) {
            mostrarError("Ingresa un teléfono de 10 dígitos.");
            return;
        }

        btnGuardar.disabled = true;

        try {
            const respuesta = await llamarApi("api/perfil.php", {
                accion: "actualizar",
                nombre,
                apellidos,
                telefono
            });

            inputTelefono.value = telefono;

            if (typeof sesionUsuario === "object" && sesionUsuario) {
                sesionUsuario.nombre = nombre;
                sesionUsuario.apellidos = apellidos;
                sesionUsuario.telefono = telefono;

                if (typeof actualizarNavbar === "function") {
                    actualizarNavbar();
                }
            }

            mostrarExito(
                respuesta.mensaje || "Perfil actualizado correctamente."
            );

        } catch (error) {
            mostrarError(
                error.message || "No se pudo actualizar el perfil."
            );
        } finally {
            btnGuardar.disabled = false;
        }
    });
}

// DETECTAR CUANDO SE CARGA LA PÁGINA DE PERFIL
function detectarPaginaPerfil() {
    if (document.getElementById("perfilPage")) {
        inicializarPerfil();
    }
}

// Observar el contenido porque las páginas se cargan dinámicamente.
const observadorPerfil = new MutationObserver(() => {
    detectarPaginaPerfil();
});

observadorPerfil.observe(document.body, {
    childList: true,
    subtree: true
});

// Comprobar si el perfil ya está cargado.
detectarPaginaPerfil();
