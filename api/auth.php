<?php
/**
 * auth.php: registro, inicio de sesión, consulta de sesión y cierre de sesión.
 * Todas las acciones se envían por POST con el campo "accion".
 */

declare(strict_types=1);

require_once __DIR__ . "/sesion.php";

const PASSWORD_MIN = 6;
const PASSWORD_MAX = 72; // bcrypt ignora lo que pase de 72 bytes

// Hash de relleno: se compara aunque el correo no exista, para que el tiempo
// de respuesta no revele qué correos están registrados.
const HASH_RELLENO = '$2y$10$xBOGPamZzRsJlRi0qdlsIu8A738DeBN/ZdBficnQXng4wpSUTk3ui';

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
    responderJson(["exito" => false, "mensaje" => "Método no permitido."], 405);
}

/** Datos públicos del usuario que se envían al navegador. */
function datosPublicos(array $u): array
{
    return [
        "id"        => (int) $u["id"],
        "nombre"    => $u["nombre"],
        "apellidos" => $u["apellidos"],
        "email"     => $u["email"],
        "telefono"  => $u["telefono"] ?? null,
        "rol"       => $u["rol"],
    ];
}

/** Inicia la sesión de un usuario (id nuevo de sesión para evitar fijación). */
function abrirSesion(int $idUsuario): void
{
    session_regenerate_id(true);
    $_SESSION = ["id_usuario" => $idUsuario];
}

$accion = $_POST["accion"] ?? "";

try {

    // ==========================================
    // REGISTRO
    // ==========================================
    if ($accion === "registro") {

        $nombre    = trim($_POST["nombre"] ?? "");
        $apellidos = trim($_POST["apellidos"] ?? "");
        $telefono  = trim($_POST["telefono"] ?? "");
        $email     = strtolower(trim($_POST["email"] ?? ""));
        $password  = $_POST["password"] ?? "";
        $confirmar = $_POST["confirmarPassword"] ?? "";

        if ($nombre === "" || $apellidos === "" || $telefono === ""
            || $email === "" || $password === "" || $confirmar === "") {
            throw new InvalidArgumentException("Completa todos los campos.");
        }

        if (mb_strlen($nombre) > 100 || mb_strlen($apellidos) > 150) {
            throw new InvalidArgumentException("El nombre o los apellidos son demasiado largos.");
        }

        // Teléfono: se guardan solo los dígitos (10 dígitos, formato México).
        $telefono = preg_replace("/\D+/", "", $telefono);
        if (strlen($telefono) !== 10) {
            throw new InvalidArgumentException("Ingresa un teléfono de 10 dígitos.");
        }

        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 255) {
            throw new InvalidArgumentException("Ingresa un correo válido.");
        }

        if (!str_ends_with($email, "@gmail.com")) {
            throw new InvalidArgumentException("Solo se permiten correos de Gmail.");
        }

        if (strlen($password) < PASSWORD_MIN) {
            throw new InvalidArgumentException(
                "La contraseña debe tener al menos " . PASSWORD_MIN . " caracteres."
            );
        }

        if (strlen($password) > PASSWORD_MAX) {
            throw new InvalidArgumentException("La contraseña es demasiado larga.");
        }

        if ($password !== $confirmar) {
            throw new InvalidArgumentException("Las contraseñas no coinciden.");
        }

        $hash = password_hash($password, PASSWORD_DEFAULT);

        // El procedimiento crea la fila en `usuarios` y su fila en `perfiles`
        // dentro de UNA transacción: o se crean las dos o no se crea ninguna.
        try {
            $conexion->prepare("CALL registrar_usuario(?, ?, ?, ?, ?, @nuevo_id)")
                     ->execute([$email, $hash, $nombre, $apellidos, $telefono]);
        } catch (PDOException $e) {
            // 1062 = llave duplicada (el correo ya existe)
            if ((int) ($e->errorInfo[1] ?? 0) === 1062) {
                throw new InvalidArgumentException("Este correo ya está registrado.");
            }
            throw $e;
        }

        $idNuevo = (int) $conexion->query("SELECT @nuevo_id")->fetchColumn();

        if ($idNuevo <= 0) {
            throw new RuntimeException("No se pudo crear la cuenta.");
        }

        // Al registrarse, el usuario queda con la sesión iniciada.
        abrirSesion($idNuevo);

        responderJson([
            "exito"   => true,
            "mensaje" => "Cuenta creada correctamente.",
            "usuario" => datosPublicos(usuarioActual()),
        ], 201);
    }

    // ==========================================
    // INICIO DE SESIÓN
    // ==========================================
    if ($accion === "login") {

        $email    = strtolower(trim($_POST["email"] ?? ""));
        $password = $_POST["password"] ?? "";

        if ($email === "" || $password === "") {
            throw new InvalidArgumentException("Ingresa tu correo y contraseña.");
        }

        $consulta = $conexion->prepare(
            "SELECT id, contrasena_hash FROM usuarios WHERE email = ? LIMIT 1"
        );
        $consulta->execute([$email]);
        $fila = $consulta->fetch();

        // Siempre se ejecuta password_verify (con hash de relleno si no existe
        // el usuario o si la cuenta aún no tiene contraseña).
        $tieneHash = $fila && !empty($fila["contrasena_hash"]);
        $valido = password_verify($password, $tieneHash ? $fila["contrasena_hash"] : HASH_RELLENO)
                  && $tieneHash;

        if (!$valido) {
            usleep(400000); // frena un poco los intentos por fuerza bruta
            responderJson([
                "exito"   => false,
                "mensaje" => "Correo o contraseña incorrectos.",
            ], 401);
        }

        // Si PHP mejoró su algoritmo por defecto, se actualiza el hash guardado.
        if (password_needs_rehash($fila["contrasena_hash"], PASSWORD_DEFAULT)) {
            $conexion->prepare("UPDATE usuarios SET contrasena_hash = ? WHERE id = ?")
                     ->execute([password_hash($password, PASSWORD_DEFAULT), $fila["id"]]);
        }

        abrirSesion((int) $fila["id"]);

        $usuario = usuarioActual();
        if ($usuario === null) {
            // Existe en `usuarios` pero no en `perfiles`: datos incompletos.
            $_SESSION = [];
            throw new RuntimeException("La cuenta no tiene perfil. Contacta al administrador.");
        }

        responderJson([
            "exito"   => true,
            "mensaje" => "Inicio de sesión correcto.",
            "usuario" => datosPublicos($usuario),
        ]);
    }

    // ==========================================
    // CONSULTAR SESIÓN ACTUAL
    // ==========================================
    if ($accion === "sesion") {

        $usuario = usuarioActual();

        if ($usuario === null) {
            responderJson(["exito" => false, "mensaje" => "No hay una sesión activa."]);
        }

        responderJson(["exito" => true, "usuario" => datosPublicos($usuario)]);
    }

    // ==========================================
    // CERRAR SESIÓN
    // ==========================================
    if ($accion === "logout") {

        $_SESSION = [];

        if (ini_get("session.use_cookies")) {
            $p = session_get_cookie_params();
            setcookie(session_name(), "", [
                "expires"  => time() - 42000,
                "path"     => $p["path"],
                "domain"   => $p["domain"],
                "secure"   => $p["secure"],
                "httponly" => $p["httponly"],
                "samesite" => $p["samesite"] ?: "Lax",
            ]);
        }

        session_destroy();

        responderJson(["exito" => true, "mensaje" => "Sesión cerrada correctamente."]);
    }

    throw new InvalidArgumentException("Acción no válida.");

} catch (InvalidArgumentException $e) {

    // Errores de validación: el mensaje es seguro para mostrarse.
    responderJson(["exito" => false, "mensaje" => $e->getMessage()], 400);

} catch (Throwable $e) {

    // Errores internos: se registran, pero no se muestran al usuario.
    error_log("auth.php: " . $e->getMessage());
    responderJson(["exito" => false, "mensaje" => "Ocurrió un error al procesar la solicitud."], 500);
}
