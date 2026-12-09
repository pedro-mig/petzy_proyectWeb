<?php
declare(strict_types=1);

require_once __DIR__ . "/sesion.php";
require_once __DIR__ . "/imagen_helper.php";

$usuario = requerirRol("organizacion", "admin");

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
    responderJson(["exito" => false, "mensaje" => "Método no permitido."], 405);
}

$accion = $_POST["accion"] ?? "";

try {

    if ($accion === "obtener") {
        $q = $conexion->prepare(
            "SELECT id, tipo, nombre, direccion, telefono, horario, servicios,
                    especialidades, animales, imagen_mime
               FROM organizaciones WHERE user_id = ? LIMIT 1"
        );
        $q->execute([$usuario["id"]]);
        $fila = $q->fetch();

        if ($fila) {
            $fila["especialidades"] = json_decode($fila["especialidades"] ?: "[]", true);
            $fila["animales"]       = json_decode($fila["animales"] ?: "[]", true);
        }
        responderJson(["exito" => true, "organizacion" => $fila ?: null]);
    }

    if ($accion === "actualizar") {
        $nombre         = trim($_POST["nombre"] ?? "");
        $direccion      = trim($_POST["direccion"] ?? "");
        $telefono       = preg_replace("/\D+/", "", $_POST["telefono"] ?? "");
        $horario        = trim($_POST["horario"] ?? "");
        $servicios      = trim($_POST["servicios"] ?? "");
        $especialidades = $_POST["especialidades"] ?? "[]";
        $animales       = $_POST["animales"] ?? "[]";

        if ($nombre === "" || $direccion === "" || strlen($telefono) !== 10) {
            throw new InvalidArgumentException("Completa los campos obligatorios.");
        }

        if (!is_array(json_decode($especialidades, true))) $especialidades = "[]";
        if (!is_array(json_decode($animales, true)))       $animales = "[]";

        $img      = leerImagenSubida("imagen");
        $setExtra = $img ? ", imagen=?, imagen_mime=?" : "";
        $sql = "UPDATE organizaciones
                   SET nombre=?, direccion=?, telefono=?, horario=?, servicios=?,
                       especialidades=?, animales=?{$setExtra}
                 WHERE user_id=?";

        $params = [
            $nombre, $direccion, $telefono, $horario, $servicios,
            $especialidades, $animales,
        ];
        if ($img) {
            $params[] = $img["datos"];
            $params[] = $img["mime"];
        }
        $params[] = $usuario["id"];

        $conexion->prepare($sql)->execute($params);
        responderJson(["exito" => true, "mensaje" => "Datos actualizados."]);
    }

    throw new InvalidArgumentException("Acción no válida.");

} catch (InvalidArgumentException $e) {
    responderJson(["exito" => false, "mensaje" => $e->getMessage()], 400);
} catch (Throwable $e) {
    error_log("organizaciones.php: " . $e->getMessage());
    responderJson(["exito" => false, "mensaje" => "No se pudo procesar la solicitud."], 500);
}