
// Cambia en cada carga de la app: evita que el navegador use JS viejo en caché.
const VERSION_RECURSOS = Date.now();

// FUNCIÓN PARA EJECUTAR LOS SCRIPTS DEL HTML
async function ejecutarScripts(contenedor, pagina) {

    const scripts = [...contenedor.querySelectorAll("script")];

    for (const original of scripts) {

        const nuevo = document.createElement("script");

        // Copiar atributos (type, src, etc.)
        for (const atributo of original.attributes) {
            nuevo.setAttribute(atributo.name, atributo.value);
        }

        if (original.src) {

            // Resolver la ruta respecto al HTML cargado
            const urlScript = new URL(original.getAttribute("src"), pagina);
            urlScript.searchParams.set("v", VERSION_RECURSOS);
            nuevo.src = urlScript.href;

            // Mantener el orden de ejecución
            nuevo.async = false;

            await new Promise((resolve, reject) => {
                nuevo.onload = resolve;
                nuevo.onerror = () => reject(
                    new Error(`No se pudo cargar el script: ${nuevo.src}`)
                );

                original.replaceWith(nuevo);
            });

        } else {

            // Ejecutar JavaScript interno
            nuevo.textContent = original.textContent;
            original.replaceWith(nuevo);
        }
    }
}


// FUNCIÓN PARA CARGAR PÁGINAS
async function cargarPagina(pagina) {

    try {

        const respuesta = await fetch(pagina, { cache: "no-store" });

        if (!respuesta.ok) {
            throw new Error("No se pudo cargar la página.");
        }

        const html = await respuesta.text();

        const contenido = document.getElementById("contenido");

        contenido.innerHTML = html;

        // Ejecutar scripts del HTML
        await ejecutarScripts(contenido, new URL(pagina, location.href));

        // Ejecutar inicializadores data-init
        for (const el of contenido.querySelectorAll("[data-init]")) {

            const nombre = el.dataset.init;

            if (typeof window[nombre] === "function") {

                try {
                    await window[nombre](el);

                } catch (err) {
                    console.error(`Error en ${nombre}:`, err);
                }

            } else {
                console.warn(
                    `No existe window.${nombre}. Revisa su archivo JS.`
                );
            }
        }

        // Inicializar perfil
        if (document.getElementById("perfilPage")) {
            await inicializarPerfil();
        }

        // Inicializar administración
        if (document.getElementById("administrarPage")) {
            await inicializarAdministrar();
        }

    } catch (error) {

        console.error(error);

        document.getElementById("contenido").innerHTML = `
            <div class="alert alert-danger m-4">
                No se pudo cargar la página.
            </div>
        `;
    }
}


// CARGAR NAVBAR Y SESIÓN
async function iniciarApp() {

    try {

        const [respuesta] = await Promise.all([
            fetch("pages/navbar.html", { cache: "no-store" }),
            obtenerSesion()
        ]);

        if (!respuesta.ok) {
            throw new Error("No se pudo cargar el navbar");
        }

        document.getElementById("navbar").innerHTML =
            await respuesta.text();

        actualizarNavbar();

    } catch (error) {
        console.error(error);
    }
}


// INICIAR APLICACIÓN
iniciarApp();

cargarPagina("pages/inicio.html");
