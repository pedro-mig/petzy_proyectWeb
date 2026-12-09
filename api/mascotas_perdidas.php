<?php
declare(strict_types=1);

require_once __DIR__ . "/sesion.php";
require_once __DIR__ . "/imagen_helper.php";

$usuario = requerirLogin();

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
    responderJson(["exito" => false, "mensaje" => "Método no permitido."], 405);
}

$accion  = $_POST["accion"] ?? "";
$esAdmin = $usuario["rol"] === "admin";

try {

    // -------- LISTAR --------
    if ($accion === "listar") {
        $sql = "SELECT id, user_id, nombre, tipo, raza, sexo, fecha_perdida,
                       descripcion, contacto, latitud, longitud, encontrada,
                       created_at, imagen_mime
                  FROM mascotas_perdidas WHERE 1=1";
        $params = [];

        if (!$esAdmin) {
            $sql .= " AND user_id = ?";
            $params[] = $usuario["id"];
        }
        $sql .= " ORDER BY created_at DESC";

        $q = $conexion->prepare($sql);
        $q->execute($params);
        responderJson(["exito" => true, "mascotas" => $q->fetchAll()]);
    }

    // -------- CREAR --------
    if ($accion === "crear") {
        $nombre      = trim($_POST["nombre"] ?? "");
        $raza        = trim($_POST["raza"] ?? "");
        $tipo        = $_POST["tipo"] ?? "Otro";
        $sexo        = $_POST["sexo"] ?? "Macho";
        $fecha       = $_POST["fecha_perdida"] ?? "";
        $descripcion = trim($_POST["descripcion"] ?? "");
        $contacto    = preg_replace("/\D+/", "", $_POST["contacto"] ?? "");
        $lat         = (float) ($_POST["latitud"] ?? 0);
        $lng         = (float) ($_POST["longitud"] ?? 0);

        if ($nombre === "" || $raza === "" || $descripcion === "" || $fecha === "") {
            throw new InvalidArgumentException("Completa todos los campos.");
        }
        if (strlen($contacto) !== 10) {
            throw new InvalidArgumentException("El contacto debe tener 10 dígitos.");
        }

        $img = leerImagenSubida("imagen");

        $conexion->prepare(
            "INSERT INTO mascotas_perdidas
                (user_id, nombre, raza, sexo, fecha_perdida, descripcion,
                 latitud, longitud, tipo, contacto, imagen, imagen_mime)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        )->execute([
            $usuario["id"], $nombre, $raza, $sexo, $fecha, $descripcion,
            $lat, $lng, $tipo, $contacto,
            $img["datos"] ?? null, $img["mime"] ?? null,
        ]);

        responderJson([
            "exito"   => true,
            "mensaje" => "Aviso publicado.",
            "id"      => (int) $conexion->lastInsertId(),
        ], 201);
    }

    // -------- ACTUALIZAR --------
    if ($accion === "actualizar") {
        $id          = (int) ($_POST["id"] ?? 0);
        $nombre      = trim($_POST["nombre"] ?? "");
        $raza        = trim($_POST["raza"] ?? "");
        $tipo        = $_POST["tipo"] ?? "Otro";
        $sexo        = $_POST["sexo"] ?? "Macho";
        $fecha       = $_POST["fecha_perdida"] ?? "";
        $descripcion = trim($_POST["descripcion"] ?? "");
        $contacto    = preg_replace("/\D+/", "", $_POST["contacto"] ?? "");
        $lat         = (float) ($_POST["latitud"] ?? 0);
        $lng         = (float) ($_POST["longitud"] ?? 0);

        if ($id <= 0) throw new InvalidArgumentException("Aviso inválido.");

        $q = $conexion->prepare("SELECT user_id FROM mascotas_perdidas WHERE id = ?");
        $q->execute([$id]);
        $dueno = $q->fetchColumn();
        if ($dueno === false) throw new InvalidArgumentException("Aviso no encontrado.");
        if (!$esAdmin && (int) $dueno !== (int) $usuario["id"]) {
            throw new InvalidArgumentException("No puedes editar este aviso.");
        }

        $img = leerImagenSubida("imagen");

        if ($img) {
            $conexion->prepare(
                "UPDATE mascotas_perdidas
                    SET nombre=?, raza=?, tipo=?, sexo=?, fecha_perdida=?,
                        descripcion=?, contacto=?, latitud=?, longitud=?,
                        imagen=?, imagen_mime=?
                  WHERE id=?"
            )->execute([
                $nombre, $raza, $tipo, $sexo, $fecha, $descripcion,
                $contacto, $lat, $lng, $img["datos"], $img["mime"], $id,
            ]);
        } else {
            $conexion->prepare(
                "UPDATE mascotas_perdidas
                    SET nombre=?, raza=?, tipo=?, sexo=?, fecha_perdida=?,
                        descripcion=?, contacto=?, latitud=?, longitud=?
                  WHERE id=?"
            )->execute([
                $nombre, $raza, $tipo, $sexo, $fecha, $descripcion,
                $contacto, $lat, $lng, $id,
            ]);
        }

        responderJson(["exito" => true, "mensaje" => "Aviso actualizado."]);
    }

    // -------- ALTERNAR ENCONTRADA --------
    if ($accion === "alternar_encontrada") {
        $id = (int) ($_POST["id"] ?? 0);

        $q = $conexion->prepare("SELECT user_id, encontrada FROM mascotas_perdidas WHERE id=?");
        $q->execute([$id]);
        $fila = $q->fetch();
        if (!$fila) throw new InvalidArgumentException("Aviso no encontrado.");
        if (!$esAdmin && (int) $fila["user_id"] !== (int) $usuario["id"]) {
            throw new InvalidArgumentException("Sin permiso.");
        }

        $nuevo = $fila["encontrada"] ? 0 : 1;
        $conexion->prepare("UPDATE mascotas_perdidas SET encontrada=? WHERE id=?")
                 ->execute([$nuevo, $id]);

        responderJson(["exito" => true, "encontrada" => (bool) $nuevo]);
    }

    // -------- ELIMINAR --------
    if ($accion === "eliminar") {
        $id = (int) ($_POST["id"] ?? 0);

        $q = $conexion->prepare("SELECT user_id FROM mascotas_perdidas WHERE id=?");
        $q->execute([$id]);
        $dueno = $q->fetchColumn();
        if ($dueno === false) throw new InvalidArgumentException("Aviso no encontrado.");
        if (!$esAdmin && (int) $dueno !== (int) $usuario["id"]) {
            throw new InvalidArgumentException("Sin permiso.");
        }

        $conexion->prepare("DELETE FROM mascotas_perdidas WHERE id=?")->execute([$id]);
        responderJson(["exito" => true, "mensaje" => "Aviso eliminado."]);
    }

    throw new InvalidArgumentException("Acción no válida.");

} catch (InvalidArgumentException $e) {
    responderJson(["exito" => false, "mensaje" => $e->getMessage()], 400);
} catch (Throwable $e) {
    error_log("mascotas_perdidas.php: " . $e->getMessage());
    responderJson(["exito" => false, "mensaje" => "No se pudo procesar la solicitud."], 500);
}