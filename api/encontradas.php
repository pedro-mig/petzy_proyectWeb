<?php
/**
 * encontradas.php: mascotas encontradas (reencuentros).
 *   GET api/encontradas.php                       -> JSON con las mascotas encontradas
 *   GET api/encontradas.php?accion=imagen&id=N    -> foto del aviso N
 *
 * Solo lectura y público. No requiere sesión.
 */

declare(strict_types=1);

require_once __DIR__ . "/conexion.php";

$accion = $_GET["accion"] ?? "listar";

try {

    // ==========================================
    // LISTAR MASCOTAS ENCONTRADAS
    // ==========================================
    if ($accion === "listar") {

        $filas = $conexion->query(
            "SELECT id, nombre, raza, sexo, fecha_perdida, descripcion,
                    latitud, longitud, tipo, contacto,
                    (imagen IS NOT NULL) AS tiene_imagen
               FROM mascotas_perdidas
              WHERE encontrada = 1
              ORDER BY created_at DESC, id DESC"
        )->fetchAll();

        $mascotas = array_map(static function (array $f): array {
            return [
                "id"            => (int) $f["id"],
                "nombre"        => $f["nombre"],
                "raza"          => $f["raza"],
                "sexo"          => $f["sexo"],
                "tipo"          => $f["tipo"],
                "fecha_perdida" => $f["fecha_perdida"],
                "descripcion"   => $f["descripcion"],
                "latitud"       => $f["latitud"] !== null ? (float) $f["latitud"] : null,
                "longitud"      => $f["longitud"] !== null ? (float) $f["longitud"] : null,
                "contacto"      => $f["contacto"],
                "imagen_url"    => $f["tiene_imagen"]
                    ? "api/encontradas.php?accion=imagen&id=" . (int) $f["id"]
                    : null,
            ];
        }, $filas);

        header("Content-Type: application/json; charset=utf-8");
        echo json_encode(["exito" => true, "mascotas" => $mascotas], JSON_UNESCAPED_UNICODE);
        exit;
    }

    // ==========================================
    // IMAGEN DE UNA MASCOTA ENCONTRADA
    // ==========================================
    if ($accion === "imagen") {

        $id = filter_var($_GET["id"] ?? null, FILTER_VALIDATE_INT);

        $consulta = $conexion->prepare(
            "SELECT imagen, imagen_mime FROM mascotas_perdidas WHERE id = ? LIMIT 1"
        );
        $consulta->execute([$id ?: 0]);
        $fila = $consulta->fetch();

        $permitidos = ["image/jpeg", "image/png", "image/webp", "image/gif"];

        if (!$fila || $fila["imagen"] === null || !in_array($fila["imagen_mime"], $permitidos, true)) {
            http_response_code(404);
            exit;
        }

        $binario = is_resource($fila["imagen"]) ? stream_get_contents($fila["imagen"]) : $fila["imagen"];

        header("Content-Type: " . $fila["imagen_mime"]);
        header("X-Content-Type-Options: nosniff");
        header("Cache-Control: public, max-age=3600");
        header("Content-Length: " . strlen($binario));
        echo $binario;
        exit;
    }

    header("Content-Type: application/json; charset=utf-8");
    http_response_code(400);
    echo json_encode(["exito" => false, "mensaje" => "Acción no válida."]);

} catch (Throwable $e) {

    error_log("encontradas.php: " . $e->getMessage());

    header("Content-Type: application/json; charset=utf-8");
    http_response_code(500);
    echo json_encode(["exito" => false, "mensaje" => "No se pudieron cargar las mascotas."]);
}