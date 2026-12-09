<?php
/**
 * sesion.php: sesión y control de acceso compartidos.
 *
 * Inclúyelo al inicio de CUALQUIER api que necesite saber quién es el usuario:
 *
 *     require_once __DIR__ . "/sesion.php";
 *     $usuario = requerirLogin();                      // 401 si no hay sesión
 *     $admin   = requerirRol("admin");                 // 403 si no tiene el rol
 *     $org     = requerirRol("organizacion", "admin");
 *
 * El id que devuelven ($usuario["id"]) es el que se le pasa a los
 * procedimientos almacenados (p_usuario). NUNCA lo tomes de $_POST.
 *
 * Importante: este archivo no debe tener NADA (ni una línea en blanco) antes
 * de "<?php", porque eso envía salida antes de las cabeceras y rompe la sesión.
 */

declare(strict_types=1);

require_once __DIR__ . "/conexion.php";

if (session_status() === PHP_SESSION_NONE) {

    $https = (!empty($_SERVER["HTTPS"]) && $_SERVER["HTTPS"] !== "off")
        || (($_SERVER["HTTP_X_FORWARDED_PROTO"] ?? "") === "https");

    session_set_cookie_params([
        "lifetime" => 0,
        "path"     => "/",
        "secure"   => $https,
        "httponly" => true,   // JavaScript no puede leer la cookie
        "samesite" => "Lax",  // protege contra CSRF desde otros sitios
    ]);

    session_start();
}

/** Responde en JSON y termina. */
function responderJson(array $datos, int $codigo = 200): never
{
    http_response_code($codigo);
    header("Content-Type: application/json; charset=utf-8");
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * Usuario de la sesión actual, leído SIEMPRE de la base de datos
 * (usuarios + perfiles). Así, si el admin aprueba una organización o cambia
 * un rol, el cambio se nota al instante sin volver a iniciar sesión.
 * Devuelve null si no hay sesión (o si el usuario ya no existe).
 */
function usuarioActual(): ?array
{
    global $conexion;
    static $cache = false;

    if ($cache !== false) {
        return $cache;
    }

    $id = $_SESSION["id_usuario"] ?? null;

    if (!$id) {
        return $cache = null;
    }

    $consulta = $conexion->prepare(
        "SELECT u.id, u.email, p.nombre, p.apellidos, p.telefono, p.rol
           FROM usuarios u
           JOIN perfiles p ON p.id = u.id
          WHERE u.id = ?
          LIMIT 1"
    );
    $consulta->execute([$id]);
    $fila = $consulta->fetch();

    if (!$fila) {
        // La cuenta fue eliminada: se invalida la sesión.
        $_SESSION = [];
        return $cache = null;
    }

    $fila["id"] = (int) $fila["id"];

    return $cache = $fila;
}

/** Exige sesión iniciada. Responde 401 si no la hay. */
function requerirLogin(): array
{
    $usuario = usuarioActual();

    if ($usuario === null) {
        responderJson([
            "exito"   => false,
            "mensaje" => "Inicia sesión para continuar.",
        ], 401);
    }

    return $usuario;
}

/** Exige sesión y que el rol sea uno de los indicados. Responde 403 si no. */
function requerirRol(string ...$roles): array
{
    $usuario = requerirLogin();

    if (!in_array($usuario["rol"], $roles, true)) {
        responderJson([
            "exito"   => false,
            "mensaje" => "No tienes permiso para hacer esto.",
        ], 403);
    }

    return $usuario;
}
