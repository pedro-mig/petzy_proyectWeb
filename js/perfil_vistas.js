// perfil_vistas.js
// Cambia entre las secciones de pages/perfil.html (datos, adopciones,
// compras y ventas) y avisa al resto de los módulos con el evento
// "perfil:vista" ({ detail: { vista } }). Es el único que escucha los
// botones [data-perfil-vista]; adopciones_perfil.js y pedidos_perfil.js solo
// reaccionan al evento.
//
// Otra página puede abrir una vista concreta antes de cargar el perfil:
//   window.vistaInicialPerfil = 'enviadas';
//   cargarPaginaProtegida('pages/perfil.html');

(function () {

    const SECCION_POR_VISTA_PERFIL = {
        datos:     'perfilVistaDatos',
        enviadas:  'perfilAdopciones',
        recibidas: 'perfilAdopciones',
        compras:   'perfilCompras',
        ventas:    'perfilVentas',
    };

    const IDS_SECCIONES_PERFIL = [...new Set(Object.values(SECCION_POR_VISTA_PERFIL))];

    function activarVistaPerfil(vistaPedida) {
        const paginaPerfil = document.getElementById('perfilPage');
        if (!paginaPerfil) return;

        const vista = SECCION_POR_VISTA_PERFIL[vistaPedida] ? vistaPedida : 'datos';
        paginaPerfil.dataset.vistaActual = vista;

        paginaPerfil.querySelectorAll('[data-perfil-vista]').forEach((boton) => {
            const activo = boton.dataset.perfilVista === vista;
            boton.classList.toggle('active', activo);
            boton.style.background = activo ? '#3F6655' : '';
            boton.style.color = activo ? '' : '#26332D';
        });

        IDS_SECCIONES_PERFIL.forEach((id) => {
            paginaPerfil.querySelector('#' + id)
                ?.classList.toggle('d-none', id !== SECCION_POR_VISTA_PERFIL[vista]);
        });

        document.dispatchEvent(new CustomEvent('perfil:vista', { detail: { vista } }));
    }

    document.addEventListener('click', (evento) => {
        const boton = evento.target.closest('#perfilPage [data-perfil-vista]');
        if (boton) activarVistaPerfil(boton.dataset.perfilVista);
    });

    // Cada vez que se carga una página de perfil nueva se parte de "datos",
    // salvo que otra página haya pedido una vista.
    function prepararPaginaPerfil() {
        const paginaPerfil = document.getElementById('perfilPage');
        if (!paginaPerfil || paginaPerfil.dataset.vistasIniciadas === 'true') return;

        paginaPerfil.dataset.vistasIniciadas = 'true';
        paginaPerfil.dataset.vistaActual = 'datos';

        if (window.vistaInicialPerfil) {
            const vista = window.vistaInicialPerfil;
            window.vistaInicialPerfil = null;
            activarVistaPerfil(vista);
        }
    }

    new MutationObserver(prepararPaginaPerfil).observe(document.body, { childList: true, subtree: true });
    prepararPaginaPerfil();

    window.activarVistaPerfil = activarVistaPerfil;

})();