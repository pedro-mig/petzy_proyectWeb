<?php
declare(strict_types=1);

require_once __DIR__ . "/sesion.php";

$usuario = requerirLogin();

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
    responderJson([
        "exito" => false,
        "mensaje" => "Método no permitido."
    ], 405);
}

$accion = $_POST["accion"] ?? "";

try {

    // CONSULTAR PERFIL
    if ($accion === "obtener") {
        responderJson([
            "exito" => true,
            "perfil" => [
                "id" => $usuario["id"],
                "nombre" => $usuario["nombre"] ?? "",
                "apellidos" => $usuario["apellidos"] ?? "",
                "telefono" => $usuario["telefono"] ?? "",
                "email" => $usuario["email"] ?? "",
                "rol" => $usuario["rol"] ?? "usuario"
            ]
        ]);
    }

    // ACTUALIZAR PERFIL
    if ($accion === "actualizar") {

        $nombre = trim($_POST["nombre"] ?? "");
        $apellidos = trim($_POST["apellidos"] ?? "");
        $telefono = preg_replace(
            "/\D+/",
            "",
            trim($_POST["telefono"] ?? "")
        );

        if ($nombre === "" || $apellidos === "" || $telefono === "") {
            throw new InvalidArgumentException(
                "Completa todos los campos."
            );
        }

        if (mb_strlen($nombre) > 255 || mb_strlen($apellidos) > 255) {
            throw new InvalidArgumentException(
                "El nombre o los apellidos son demasiado largos."
            );
        }

        if (strlen($telefono) !== 10) {
            throw new InvalidArgumentException(
                "Ingresa un teléfono de 10 dígitos."
            );
        }

        $consulta = $conexion->prepare(
            "UPDATE perfiles
             SET nombre = ?, apellidos = ?, telefono = ?
             WHERE id = ?"
        );

        $consulta->execute([
            $nombre,
            $apellidos,
            $telefono,
            $usuario["id"]
        ]);

        responderJson([
            "exito" => true,
            "mensaje" => "Perfil actualizado correctamente."
        ]);
    }

    throw new InvalidArgumentException("Acción no válida.");

} catch (InvalidArgumentException $e) {

    responderJson([
        "exito" => false,
        "mensaje" => $e->getMessage()
    ], 400);

} catch (Throwable $e) {

    error_log("perfil.php: " . $e->getMessage());

    responderJson([
        "exito" => false,
        "mensaje" => "No se pudo procesar la solicitud."
    ], 500);
}
