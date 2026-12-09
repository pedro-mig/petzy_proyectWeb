<?php
declare(strict_types=1);

require_once __DIR__ . "/sesion.php";
require_once __DIR__ . "/imagen_helper.php";

$usuario = requerirRol("organizacion", "admin");
$esAdmin = $usuario["rol"] === "admin";

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
    responderJson(["exito" => false, "mensaje" => "Método no permitido."], 405);
}

$accion = $_POST["accion"] ?? "";

try {

    if ($accion === "listar") {
        $sql = "SELECT id, user_id, nombre, categoria, subcategoria, precio,
                       existencias, created_at, imagen_mime
                  FROM productos WHERE 1=1";
        $params = [];

        if (!$esAdmin) {
            $sql .= " AND user_id = ?";
            $params[] = $usuario["id"];
        }
        $sql .= " ORDER BY created_at DESC";

        $q = $conexion->prepare($sql);
        $q->execute($params);
        responderJson(["exito" => true, "productos" => $q->fetchAll()]);
    }

    if ($accion === "crear") {
        $nombre       = trim($_POST["nombre"] ?? "");
        $categoria    = trim($_POST["categoria"] ?? "");
        $subcategoria = trim($_POST["subcategoria"] ?? "");
        $precio       = (float) ($_POST["precio"] ?? 0);
        $existencias  = max(0, (int) ($_POST["existencias"] ?? 0));

        if ($nombre === "" || $categoria === "" || $precio <= 0) {
            throw new InvalidArgumentException("Completa los campos obligatorios.");
        }

        $img = leerImagenSubida("imagen");

        $conexion->prepare(
            "INSERT INTO productos
                (user_id, nombre, categoria, subcategoria, precio, existencias,
                 imagen, imagen_mime)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        )->execute([
            $usuario["id"], $nombre, $categoria, $subcategoria,
            $precio, $existencias,
            $img["datos"] ?? null, $img["mime"] ?? null,
        ]);

        responderJson(["exito" => true, "mensaje" => "Producto publicado."], 201);
    }

    if ($accion === "actualizar") {
        $id           = (int) ($_POST["id"] ?? 0);
        $nombre       = trim($_POST["nombre"] ?? "");
        $categoria    = trim($_POST["categoria"] ?? "");
        $subcategoria = trim($_POST["subcategoria"] ?? "");
        $precio       = (float) ($_POST["precio"] ?? 0);

        $q = $conexion->prepare("SELECT user_id FROM productos WHERE id=?");
        $q->execute([$id]);
        $dueno = $q->fetchColumn();
        if ($dueno === false) throw new InvalidArgumentException("Producto no encontrado.");
        if (!$esAdmin && (int) $dueno !== (int) $usuario["id"]) {
            throw new InvalidArgumentException("Sin permiso.");
        }

        $img      = leerImagenSubida("imagen");
        $setExtra = $img ? ", imagen=?, imagen_mime=?" : "";
        $sql = "UPDATE productos
                   SET nombre=?, categoria=?, subcategoria=?, precio=?{$setExtra}
                 WHERE id=?";

        $params = [$nombre, $categoria, $subcategoria, $precio];
        if ($img) {
            $params[] = $img["datos"];
            $params[] = $img["mime"];
        }
        $params[] = $id;

        $conexion->prepare($sql)->execute($params);
        responderJson(["exito" => true, "mensaje" => "Producto actualizado."]);
    }

    if ($accion === "reponer") {
        $id       = (int) ($_POST["id"] ?? 0);
        $cantidad = (int) ($_POST["cantidad"] ?? 0);

        if ($cantidad === 0) {
            throw new InvalidArgumentException("Cantidad inválida.");
        }

        $conexion->prepare("CALL agregar_existencias(?, ?, ?, @nuevas)")
                 ->execute([$usuario["id"], $id, $cantidad]);

        $nuevas = (int) $conexion->query("SELECT @nuevas")->fetchColumn();
        responderJson(["exito" => true, "existencias" => $nuevas]);
    }

    if ($accion === "eliminar") {
        $id = (int) ($_POST["id"] ?? 0);

        $q = $conexion->prepare("SELECT user_id FROM productos WHERE id=?");
        $q->execute([$id]);
        $dueno = $q->fetchColumn();
        if ($dueno === false) throw new InvalidArgumentException("Producto no encontrado.");
        if (!$esAdmin && (int) $dueno !== (int) $usuario["id"]) {
            throw new InvalidArgumentException("Sin permiso.");
        }

        $conexion->prepare("DELETE FROM productos WHERE id=?")->execute([$id]);
        responderJson(["exito" => true, "mensaje" => "Producto eliminado."]);
    }

    throw new InvalidArgumentException("Acción no válida.");

} catch (PDOException $e) {
    // Los SIGNAL del procedimiento llegan aquí con el texto en errorInfo[2]
    $msg = $e->errorInfo[2] ?? "No se pudo procesar la solicitud.";
    responderJson(["exito" => false, "mensaje" => $msg], 400);
} catch (InvalidArgumentException $e) {
    responderJson(["exito" => false, "mensaje" => $e->getMessage()], 400);
} catch (Throwable $e) {
    error_log("productos.php: " . $e->getMessage());
    responderJson(["exito" => false, "mensaje" => "No se pudo procesar la solicitud."], 500);
}