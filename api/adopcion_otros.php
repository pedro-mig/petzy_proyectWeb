<?php
/**
 * adopcion_otros.php: catálogo público de otros animales en adopción.
 *   GET api/adopcion_otros.php  -> JSON con animales (no gatos ni perros)
 *
 * Solo lectura. La sesión es opcional (si existe, marca es_mio y mi_estado).
 */

declare(strict_types=1);

require_once __DIR__ . "/sesion.php";

try {

    $uid = usuarioActual()["id"] ?? 0;

    $consulta = $conexion->prepare(
        "SELECT a.id, a.user_id, a.nombre, a.especie, a.raza, a.edad,
                a.sexo, a.tamano, a.ubicacion, a.descripcion, a.estado,
                a.created_at,
                (a.imagen IS NOT NULL) AS tiene_imagen,
                o.nombre    AS org_nombre,
                (a.user_id = ?) AS es_mio,
                (SELECT s.estado FROM solicitudes_adopcion s
                  WHERE s.animal_id = a.id AND s.solicitante_id = ?
                    AND s.estado IN ('pendiente','aceptada')
                  LIMIT 1) AS mi_estado,
                (SELECT COUNT(*) FROM solicitudes_adopcion s2
                  WHERE s2.animal_id = a.id AND s2.estado = 'pendiente') AS pendientes
           FROM animales_adopcion a
           LEFT JOIN organizaciones o ON o.user_id = a.user_id
          WHERE a.especie NOT IN ('Gato', 'Perro')
          ORDER BY
              CASE a.estado
                  WHEN 'Disponible'  THEN 0
                  WHEN 'En proceso'  THEN 1
                  WHEN 'Adoptado'    THEN 2
                  ELSE 9
              END,
              a.created_at DESC, a.id DESC"
    );
    $consulta->execute([$uid, $uid]);
    $filas = $consulta->fetchAll();

    $animales = array_map(static function (array $f): array {
        return [
            "id"          => (int) $f["id"],
            "user_id"     => (int) $f["user_id"],
            "nombre"      => $f["nombre"],
            "especie"     => $f["especie"],
            "raza"        => $f["raza"],
            "edad"        => $f["edad"],
            "sexo"        => $f["sexo"],
            "tamano"      => $f["tamano"],
            "ubicacion"   => $f["ubicacion"],
            "descripcion" => $f["descripcion"],
            "estado"      => $f["estado"],
            "created_at"  => $f["created_at"],
            "imagen_url"  => $f["tiene_imagen"]
                ? "api/imagen.php?tabla=animales_adopcion&id=" . (int) $f["id"]
                : null,
            "org"         => $f["org_nombre"] ? ["nombre" => $f["org_nombre"]] : null,
            "es_mio"      => (int) $f["es_mio"] === 1,
            "mi_estado"   => $f["mi_estado"],          // null | pendiente | aceptada
            "pendientes"  => (int) $f["pendientes"],
        ];
    }, $filas);

    header("Content-Type: application/json; charset=utf-8");
    echo json_encode(["exito" => true, "animales" => $animales], JSON_UNESCAPED_UNICODE);

} catch (Throwable $e) {
    error_log("adopcion_otros.php: " . $e->getMessage());
    header("Content-Type: application/json; charset=utf-8");
    http_response_code(500);
    echo json_encode(["exito" => false, "mensaje" => "No se pudieron cargar los animales."]);
}