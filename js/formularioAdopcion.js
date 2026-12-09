// =====================================================================
// publicar_adopcion.js: Sube una mascota a adopción.
// =====================================================================

(function () {

    window.iniciarPublicarAdopcion = function (raiz) {

        const seccion = raiz || document.getElementById('publicarAdopcion');
        if (!seccion || seccion.dataset.inicializado === 'true') return;
        seccion.dataset.inicializado = 'true';

        const form = seccion.querySelector('#formPublicarAdopcion');
        const btnGuardar = seccion.querySelector('#btnPublicar');
        const alertaError = seccion.querySelector('#pubError');
        const alertaExito = seccion.querySelector('#pubMensaje');

        function ocultarAlertas() {
            alertaError.classList.add('d-none');
            alertaExito.classList.add('d-none');
        }

        function mostrarError(mensaje) {
            ocultarAlertas();
            alertaError.textContent = mensaje;
            alertaError.classList.remove('d-none');
            window.scrollTo({ top: 0, behavior: 'smooth' }); // Subir para ver el error
        }

        function mostrarExito(mensaje) {
            ocultarAlertas();
            alertaExito.textContent = mensaje;
            alertaExito.classList.remove('d-none');
        }

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            ocultarAlertas();

            // Validar que haya subido una imagen (el required de HTML a veces falla con JS)
            const inputImagen = seccion.querySelector('#pubImagen');
            if (!inputImagen.files || inputImagen.files.length === 0) {
                mostrarError('Por favor, selecciona una foto para la mascota.');
                return;
            }

            // Validar sesión antes de enviar (opcional, el backend igual lo verifica)
            if (typeof sesionUsuario !== 'undefined' && !sesionUsuario) {
                mostrarError('Debes iniciar sesión para publicar una adopción.');
                return;
            }

            btnGuardar.disabled = true;
            btnGuardar.textContent = 'Publicando...';

            const formData = new FormData(form);

            try {
                // Usamos llamarApi de auth.js, que ya sabe manejar FormData y sesiones
                const respuesta = await llamarApi('api/publicar_adopcion.php', formData);

                form.reset();
                mostrarExito(respuesta.mensaje || 'Adopción publicada correctamente.');
                
                // Llevar al usuario a administrar sus adopciones
                setTimeout(() => {
                    window.seccionInicialAdmin = 'adopcion';
                    cargarPaginaProtegida('pages/administrar.html');
                }, 1500);

            } catch (err) {
                if (err.estado === 401) {
                    mostrarError('Tu sesión ha expirado. Inicia sesión de nuevo.');
                    // Aquí podrías llamar a exigirSesion() si lo deseas
                } else {
                    mostrarError(err.message || 'No se pudo publicar la adopción.');
                }
            } finally {
                btnGuardar.disabled = false;
                btnGuardar.textContent = 'Publicar adopción';
            }
        });
    };

})();