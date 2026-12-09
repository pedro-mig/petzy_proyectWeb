<?php
declare(strict_types=1);

require_once __DIR__ . "/sesion.php";
require_once __DIR__ . "/imagen_helper.php";

// Cualquier usuario con sesión puede publicar y administrar SUS animales.
// Los chequeos de dueño más abajo impiden tocar los de otros (salvo admin).
$usuario = requerirLogin();
$esAdmin = $usuario["rol"] === "admin";

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
    responderJson(["exito" => false, "mensaje" => "Método no permitido."], 405);
}

$accion = $_POST["accion"] ?? "";

try {

    if ($accion === "listar") {
        $sql = "SELECT id, user_id, nombre, especie, raza, edad, sexo, tamano,
                       ubicacion, descripcion, estado, created_at, imagen_mime
                  FROM animales_adopcion WHERE 1=1";
        $params = [];

        if (!$esAdmin) {
            $sql .= " AND user_id = ?";
            $params[] = $usuario["id"];
        }
        $sql .= " ORDER BY created_at DESC";

        $q = $conexion->prepare($sql);
        $q->execute($params);
        responderJson(["exito" => true, "animales" => $q->fetchAll()]);
    }

    if ($accion === "crear" || $accion === "actualizar") {
        $id    = (int) ($_POST["id"] ?? 0);
        $campos = [
            "nombre"      => trim($_POST["nombre"] ?? ""),
            "especie"     => $_POST["especie"] ?? "Perro",
            "raza"        => trim($_POST["raza"] ?? ""),
            "edad"        => trim($_POST["edad"] ?? ""),
            "sexo"        => $_POST["sexo"] ?? "Macho",
            "tamano"      => $_POST["tamano"] ?? "Mediano",
            "ubicacion"   => trim($_POST["ubicacion"] ?? ""),
            "descripcion" => trim($_POST["descripcion"] ?? ""),
        ];

        if ($campos["nombre"] === "") {
            throw new InvalidArgumentException("El nombre es obligatorio.");
        }
        if (!in_array($campos["especie"], ["Perro", "Gato", "Otro"], true)
            || !in_array($campos["sexo"], ["Macho", "Hembra"], true)
            || !in_array($campos["tamano"], ["Pequeño", "Mediano", "Grande"], true)) {
            throw new InvalidArgumentException("Especie, sexo o tamaño no válidos.");
        }

        $img = leerImagenSubida("imagen");

        if ($accion === "crear" && !$img) {
            throw new InvalidArgumentException("Debes subir una foto del animal.");
        }

        if ($accion === "crear") {
            $conexion->prepare(
                "INSERT INTO animales_adopcion
                    (user_id, nombre, especie, raza, edad, sexo, tamano,
                     ubicacion, descripcion, imagen, imagen_mime)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
            )->execute([
                $usuario["id"], $campos["nombre"], $campos["especie"],
                $campos["raza"], $campos["edad"], $campos["sexo"],
                $campos["tamano"], $campos["ubicacion"], $campos["descripcion"],
                $img["datos"] ?? null, $img["mime"] ?? null,
            ]);
            responderJson(["exito" => true, "mensaje" => "Animal publicado."], 201);
        }

        // Actualizar
        $q = $conexion->prepare("SELECT user_id FROM animales_adopcion WHERE id=?");
        $q->execute([$id]);
        $dueno = $q->fetchColumn();
        if ($dueno === false) throw new InvalidArgumentException("Animal no encontrado.");
        if (!$esAdmin && (int) $dueno !== (int) $usuario["id"]) {
            throw new InvalidArgumentException("Sin permiso.");
        }

        $setExtra = $img ? ", imagen=?, imagen_mime=?" : "";
        $sql = "UPDATE animales_adopcion
                   SET nombre=?, especie=?, raza=?, edad=?, sexo=?, tamano=?,
                       ubicacion=?, descripcion=?{$setExtra}
                 WHERE id=?";

        $params = array_values($campos);
        if ($img) {
            $params[] = $img["datos"];
            $params[] = $img["mime"];
        }
        $params[] = $id;

        $conexion->prepare($sql)->execute($params);
        responderJson(["exito" => true, "mensaje" => "Animal actualizado."]);
    }

    if ($accion === "cambiar_estado") {
        $id     = (int) ($_POST["id"] ?? 0);
        $estado = $_POST["estado"] ?? "";

        if (!in_array($estado, ["Disponible", "En proceso", "Adoptado"], true)) {
            throw new InvalidArgumentException("Estado inválido.");
        }

        $q = $conexion->prepare("SELECT user_id FROM animales_adopcion WHERE id=?");
        $q->execute([$id]);
        $dueno = $q->fetchColumn();
        if ($dueno === false) throw new InvalidArgumentException("Animal no encontrado.");
        if (!$esAdmin && (int) $dueno !== (int) $usuario["id"]) {
            throw new InvalidArgumentException("Sin permiso.");
        }

        $conexion->prepare("UPDATE animales_adopcion SET estado=? WHERE id=?")
                 ->execute([$estado, $id]);
        responderJson(["exito" => true]);
    }

    if ($accion === "eliminar") {
        $id = (int) ($_POST["id"] ?? 0);

        $q = $conexion->prepare("SELECT user_id FROM animales_adopcion WHERE id=?");
        $q->execute([$id]);
        $dueno = $q->fetchColumn();
        if ($dueno === false) throw new InvalidArgumentException("Animal no encontrado.");
        if (!$esAdmin && (int) $dueno !== (int) $usuario["id"]) {
            throw new InvalidArgumentException("Sin permiso.");
        }

        $conexion->prepare("DELETE FROM animales_adopcion WHERE id=?")->execute([$id]);
        responderJson(["exito" => true, "mensaje" => "Animal eliminado."]);
    }

    throw new InvalidArgumentException("Acción no válida.");

} catch (InvalidArgumentException $e) {
    responderJson(["exito" => false, "mensaje" => $e->getMessage()], 400);
} catch (Throwable $e) {
    error_log("adopciones.php: " . $e->getMessage());
    responderJson(["exito" => false, "mensaje" => "No se pudo procesar la solicitud."], 500);
}