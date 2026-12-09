<?php
declare(strict_types=1);

require_once __DIR__ . "/sesion.php";
require_once __DIR__ . "/imagen_helper.php";

$usuario = requerirLogin();
$esAdmin = $usuario["rol"] === "admin";

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
    responderJson(["exito" => false, "mensaje" => "Método no permitido."], 405);
}

$accion = $_POST["accion"] ?? "";

try {

    if ($accion === "listar") {
        $sql = "SELECT id, user_id, email, tipo, nombre, direccion, telefono,
                       horario, servicios, mensaje, estado, created_at,
                       especialidades, animales, imagen_mime
                  FROM solicitudes_organizacion WHERE 1=1";
        $params = [];

        if (!$esAdmin) {
            $sql .= " AND user_id = ?";
            $params[] = $usuario["id"];
        }
        $sql .= " ORDER BY created_at DESC";

        $q = $conexion->prepare($sql);
        $q->execute($params);
        $rows = $q->fetchAll();

        foreach ($rows as &$r) {
            $r["especialidades"] = json_decode($r["especialidades"] ?: "[]", true);
            $r["animales"]       = json_decode($r["animales"] ?: "[]", true);
        }
        unset($r);

        responderJson(["exito" => true, "solicitudes" => $rows]);
    }

    if ($accion === "enviar") {
        $nombre         = trim($_POST["nombre"] ?? "");
        $direccion      = trim($_POST["direccion"] ?? "");
        $telefono       = preg_replace("/\D+/", "", $_POST["telefono"] ?? "");
        $tipo           = $_POST["tipo"] ?? "refugio";
        $horario        = trim($_POST["horario"] ?? "");
        $servicios      = trim($_POST["servicios"] ?? "");
        $mensaje        = trim($_POST["mensaje"] ?? "");
        $especialidades = $_POST["especialidades"] ?? "[]";
        $animales       = $_POST["animales"] ?? "[]";

        if ($nombre === "" || $direccion === "" || strlen($telefono) !== 10) {
            throw new InvalidArgumentException("Completa los campos obligatorios.");
        }

        if (!in_array($tipo, ["refugio", "veterinaria"], true)) {
            throw new InvalidArgumentException("Tipo inválido.");
        }

        $img = leerImagenSubida("imagen");
        if (!$img) {
            throw new InvalidArgumentException("Sube una foto del lugar.");
        }

        try {
            $conexion->prepare(
                "INSERT INTO solicitudes_organizacion
                    (user_id, email, tipo, nombre, direccion, telefono, horario,
                     servicios, mensaje, especialidades, animales,
                     imagen, imagen_mime)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
            )->execute([
                $usuario["id"], $usuario["email"], $tipo, $nombre, $direccion,
                $telefono, $horario, $servicios, $mensaje,
                $especialidades, $animales,
                $img["datos"], $img["mime"],
            ]);
        } catch (PDOException $e) {
            if ((int) ($e->errorInfo[1] ?? 0) === 1062) {
                throw new InvalidArgumentException("Ya tienes una solicitud pendiente.");
            }
            throw $e;
        }

        responderJson(["exito" => true, "mensaje" => "Solicitud enviada."], 201);
    }

    if ($accion === "aprobar" || $accion === "rechazar") {
        if (!$esAdmin) {
            throw new InvalidArgumentException("Solo el admin puede resolver.");
        }

        $id = (int) ($_POST["id"] ?? 0);
        if ($id <= 0) {
            throw new InvalidArgumentException("Solicitud inválida.");
        }

        $proc = $accion === "aprobar" ? "aprobar_solicitud" : "rechazar_solicitud";
        $conexion->prepare("CALL {$proc}(?, ?)")->execute([$usuario["id"], $id]);

        responderJson([
            "exito"   => true,
            "mensaje" => "Solicitud " . ($accion === "aprobar" ? "aprobada." : "rechazada."),
        ]);
    }

    throw new InvalidArgumentException("Acción no válida.");

} catch (PDOException $e) {
    $msg = $e->errorInfo[2] ?? "No se pudo procesar.";
    responderJson(["exito" => false, "mensaje" => $msg], 400);
} catch (InvalidArgumentException $e) {
    responderJson(["exito" => false, "mensaje" => $e->getMessage()], 400);
} catch (Throwable $e) {
    error_log("solicitudes.php: " . $e->getMessage());
    responderJson(["exito" => false, "mensaje" => "No se pudo procesar la solicitud."], 500);
}