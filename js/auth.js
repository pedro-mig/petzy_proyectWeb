// =====================================================================
// auth.js: sesión del usuario en el navegador.
//
// Para usar el login en cualquier otra página:
//
//   const usuario = await exigirSesion();                // pide login si no hay
//   const admin   = await exigirSesion(["admin"]);       // y valida el rol
//
//   sesionUsuario   -> usuario actual ({id, nombre, email, rol...}) o null
//   llamarApi(url, datos) -> POST al servidor con la cookie de sesión
//
// IMPORTANTE: esto solo controla qué se muestra. La seguridad real está en
// el servidor (requerirLogin() / requerirRol() en api/sesion.php).
// =====================================================================

let sesionUsuario = null;

// Página que el usuario quería abrir antes de ser mandado al login.
let paginaPendiente = null;


// POST con FormData/objeto; devuelve el JSON. Lanza Error con el mensaje del servidor.
async function llamarApi(url, datos = {}) {

    const cuerpo = datos instanceof FormData ? datos : new URLSearchParams(datos);

    const respuesta = await fetch(url, {
        method: "POST",
        body: cuerpo,
        credentials: "same-origin"
    });

    let resultado;

    try {
        resultado = await respuesta.json();
    } catch {
        throw new Error("El servidor respondió algo inesperado.");
    }

    if (!respuesta.ok || !resultado.exito) {
        const error = new Error(resultado.mensaje || "Ocurrió un error.");
        error.estado = respuesta.status;
        throw error;
    }

    return resultado;
}


// Consulta al servidor quién es el usuario actual.
async function obtenerSesion() {

    try {
        const r = await llamarApi("api/auth.php", { accion: "sesion" });
        sesionUsuario = r.usuario;
    } catch {
        sesionUsuario = null;
    }

    return sesionUsuario;
}


// Muestra "Iniciar sesión" o el nombre del usuario según haya sesión.
function actualizarNavbar() {

    const invitado = document.getElementById("navInvitado");
    const usuario = document.getElementById("navUsuario");

    if (!invitado || !usuario) {
        return;
    }

    invitado.classList.toggle("d-none", sesionUsuario !== null);
    usuario.classList.toggle("d-none", sesionUsuario === null);

    // El enlace "Perfil" solo existe para quien inició sesión.
    document.getElementById("navPerfil")
        ?.classList.toggle("d-none", sesionUsuario === null);

    if (sesionUsuario) {
        document.getElementById("navNombre").textContent = sesionUsuario.nombre;
    }
}


async function cerrarSesion() {

    try {
        await llamarApi("api/auth.php", { accion: "logout" });
    } catch (error) {
        console.error(error);
    }

    sesionUsuario = null;
    paginaPendiente = null;
    actualizarNavbar();
    cargarPagina("pages/inicio.html");
}


// Devuelve el usuario si hay sesión (y rol permitido). Si no, lleva al login.
async function exigirSesion(rolesPermitidos = []) {

    const usuario = await obtenerSesion();
    actualizarNavbar();

    if (!usuario) {
        await cargarPagina("pages/formularios/login.html");

        const aviso = document.querySelector("#formLogin .mensaje");
        if (aviso) {
            aviso.textContent = "Inicia sesión para continuar.";
            aviso.className = "mensaje text-center mb-3 text-muted";
        }

        return null;
    }

    if (rolesPermitidos.length && !rolesPermitidos.includes(usuario.rol)) {
        document.getElementById("contenido").innerHTML = `
            <div class="alert alert-warning m-4">
                No tienes permiso para ver esta sección.
            </div>`;
        return null;
    }

    return usuario;
}


// Carga una página solo si hay sesión (si no, manda al login).
// Úsala en los enlaces de páginas privadas:
//   onclick="cargarPaginaProtegida('pages/perfil.html'); return false;"
async function cargarPaginaProtegida(pagina, rolesPermitidos = []) {

    paginaPendiente = pagina;

    if (await exigirSesion(rolesPermitidos)) {
        paginaPendiente = null;
        cargarPagina(pagina);
    }
}


// Envío de los formularios de login y registro.
document.addEventListener("submit", async function (e) {

    const formulario = e.target;

    if (formulario.id !== "formLogin" && formulario.id !== "formRegistro") {
        return;
    }

    e.preventDefault();

    const esRegistro = formulario.id === "formRegistro";
    const boton = formulario.querySelector('button[type="submit"]');
    const mensaje = formulario.querySelector(".mensaje");

    const mostrar = (texto, clase) => {
        if (mensaje) {
            mensaje.textContent = texto;
            mensaje.className = "mensaje text-center mb-3 " + clase;
        }
    };

    if (esRegistro && formulario.password.value !== formulario.confirmarPassword.value) {
        mostrar("Las contraseñas no coinciden.", "text-danger");
        return;
    }

    const datos = new FormData(formulario);
    datos.append("accion", esRegistro ? "registro" : "login");

    boton.disabled = true;
    mostrar("Procesando...", "text-muted");

    try {

        const resultado = await llamarApi("api/auth.php", datos);

        // El servidor ya creó la sesión (también al registrarse).
        sesionUsuario = resultado.usuario;
        actualizarNavbar();
        formulario.reset();

        const destino = paginaPendiente || "pages/inicio.html";
        paginaPendiente = null;
        cargarPagina(destino);

    } catch (error) {

        mostrar(error.message, "text-danger");
        boton.disabled = false;

    }

});