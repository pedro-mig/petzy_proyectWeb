<?php
/**
 * tienda.php: consulta pública del catálogo de productos.
 *   GET api/tienda.php?accion=listar  -> JSON con todos los productos
 *
 * Solo lectura. No requiere sesión.
 */

declare(strict_types=1);

require_once __DIR__ . "/sesion.php";

$accion = $_GET["accion"] ?? "listar";

try {

    if ($accion === "listar") {

        $filas = $conexion->query(
            "SELECT id, user_id, nombre, categoria, subcategoria, precio,
                    existencias, (imagen IS NOT NULL) AS tiene_imagen
               FROM productos
              ORDER BY created_at DESC, id DESC"
        )->fetchAll();

        $productos = array_map(static function (array $f): array {
            return [
                "id"          => (int) $f["id"],
                "user_id"     => (int) $f["user_id"],
                "nombre"      => $f["nombre"],
                "categoria"   => $f["categoria"],
                "subcategoria"=> $f["subcategoria"],
                "precio"      => (float) $f["precio"],
                "existencias" => (int) $f["existencias"],
                "imagen_url"  => $f["tiene_imagen"]
                    ? "api/imagen.php?tabla=productos&id=" . (int) $f["id"]
                    : null,
            ];
        }, $filas);

        responderJson(["exito" => true, "productos" => $productos]);
    }

    responderJson(["exito" => false, "mensaje" => "Acción no válida."], 400);

} catch (Throwable $e) {
    error_log("tienda.php: " . $e->getMessage());
    responderJson(["exito" => false, "mensaje" => "No se pudieron cargar los productos."], 500);
}