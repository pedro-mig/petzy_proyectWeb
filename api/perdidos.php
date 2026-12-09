<?php
/**
 * perdidos.php: mascotas perdidas.
 *   GET  ?accion=listar        -> JSON con los avisos activos
 *   GET  ?accion=imagen&id=N   -> la foto del aviso N
 *   POST accion=crear          -> crea un aviso (requiere sesión, multipart)
 *
 * Listar e imagen son públicos. Crear requiere login.
 */

declare(strict_types=1);

require_once __DIR__ . "/sesion.php";
require_once __DIR__ . "/imagen_helper.php";

$metodo = $_SERVER["REQUEST_METHOD"];
$accion = $_GET["accion"] ?? $_POST["accion"] ?? "listar";

try {

    // ==========================================
    // LISTAR AVISOS (los no encontrados)
    // ==========================================
    if ($accion === "listar") {

        $filas = $conexion->query(
            "SELECT id, nombre, raza, sexo, fecha_perdida, descripcion,
                    latitud, longitud, tipo, contacto,
                    (imagen IS NOT NULL) AS tiene_imagen
               FROM mascotas_perdidas
              WHERE encontrada = 0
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
                    ? "api/perdidos.php?accion=imagen&id=" . (int) $f["id"]
                    : null,
            ];
        }, $filas);

        responderJson(["exito" => true, "mascotas" => $mascotas]);
    }

    // ==========================================
    // IMAGEN DE UN AVISO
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

    // ==========================================
    // CREAR AVISO (requiere sesión)
    // ==========================================
    if ($accion === "crear") {

        if ($metodo !== "POST") {
            responderJson(["exito" => false, "mensaje" => "Método no permitido."], 405);
        }

        $usuario = requerirLogin();

        $nombre      = trim($_POST["nombre"] ?? "");
        $tipo        = $_POST["tipo"] ?? "";
        $raza        = trim($_POST["raza"] ?? "");
        $sexo        = $_POST["sexo"] ?? "";
        $fecha       = $_POST["fecha_perdida"] ?? "";
        $contacto    = preg_replace("/\D+/", "", $_POST["contacto"] ?? "");
        $descripcion = trim($_POST["descripcion"] ?? "");
        $lat         = (float) ($_POST["latitud"] ?? 0);
        $lng         = (float) ($_POST["longitud"] ?? 0);

        if ($nombre === "" || $raza === "" || $descripcion === "" || $fecha === "") {
            throw new InvalidArgumentException("Completa todos los campos.");
        }
        if (!in_array($tipo, ["Perro", "Gato", "Otro"], true)) {
            throw new InvalidArgumentException("Selecciona un tipo válido.");
        }
        if (!in_array($sexo, ["Macho", "Hembra"], true)) {
            throw new InvalidArgumentException("Selecciona el sexo.");
        }
        if (strlen($contacto) !== 10) {
            throw new InvalidArgumentException("El contacto debe tener 10 dígitos.");
        }
        if ($lat === 0.0 && $lng === 0.0) {
            throw new InvalidArgumentException("Selecciona la ubicación en el mapa.");
        }

        $img = leerImagenSubida("imagen");
        if (!$img) {
            throw new InvalidArgumentException("Sube una foto de tu mascota.");
        }

        $conexion->prepare(
            "INSERT INTO mascotas_perdidas
                (user_id, nombre, raza, sexo, fecha_perdida, descripcion,
                 latitud, longitud, tipo, contacto, imagen, imagen_mime)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        )->execute([
            $usuario["id"], $nombre, $raza, $sexo, $fecha, $descripcion,
            $lat, $lng, $tipo, $contacto,
            $img["datos"], $img["mime"],
        ]);

        responderJson([
            "exito"   => true,
            "mensaje" => "Aviso publicado.",
            "id"      => (int) $conexion->lastInsertId(),
        ], 201);
    }

    responderJson(["exito" => false, "mensaje" => "Acción no válida."], 400);

} catch (PDOException $e) {
    error_log("perdidos.php (PDO): " . $e->getMessage());
    responderJson(["exito" => false, "mensaje" => "No se pudo guardar el aviso."], 500);
} catch (InvalidArgumentException $e) {
    responderJson(["exito" => false, "mensaje" => $e->getMessage()], 400);
} catch (Throwable $e) {
    error_log("perdidos.php: " . $e->getMessage());
    responderJson(["exito" => false, "mensaje" => "No se pudo procesar la solicitud."], 500);
}