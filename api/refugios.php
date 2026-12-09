<?php
/**
 * refugios.php: listado público de refugios.
 *   GET api/refugios.php  -> JSON con refugios activos
 *
 * Solo lectura. Se listan las organizaciones con tipo = 'refugio'.
 * El campo `animales` se guarda como JSON array en la BD
 * (["perros","gatos","otros"]) y aquí se devuelve ya decodificado.
 */

declare(strict_types=1);

require_once __DIR__ . "/sesion.php";

try {

    $consulta = $conexion->prepare(
        "SELECT o.id, o.user_id, o.tipo, o.nombre, o.direccion, o.telefono,
                o.horario, o.servicios, o.animales,
                (o.imagen IS NOT NULL) AS tiene_imagen,
                p.nombre AS contacto_nombre, p.apellidos AS contacto_apellidos
           FROM organizaciones o
           JOIN perfiles p ON p.id = o.user_id
          WHERE o.tipo = 'refugio'
          ORDER BY o.nombre ASC"
    );
    $consulta->execute();
    $filas = $consulta->fetchAll();

    $refugios = array_map(static function (array $f): array {
        $animales = [];

        if (!empty($f["animales"])) {
            $decoded = json_decode((string) $f["animales"], true);
            if (is_array($decoded)) {
                $animales = array_values(array_filter(
                    $decoded,
                    static fn($v) => is_string($v) && $v !== ""
                ));
            }
        }

        $contacto = trim(
            ($f["contacto_nombre"] ?? "") . " " . ($f["contacto_apellidos"] ?? "")
        );

        return [
            "id"         => (int) $f["id"],
            "nombre"     => $f["nombre"],
            "direccion"  => $f["direccion"],
            "telefono"   => $f["telefono"],
            "horario"    => $f["horario"],
            "servicios"  => $f["servicios"],
            "animales"   => $animales,
            "contacto"   => $contacto !== "" ? $contacto : null,
            "imagen_url" => $f["tiene_imagen"]
                ? "api/imagen.php?tabla=organizaciones&id=" . (int) $f["id"]
                : null,
        ];
    }, $filas);

    header("Content-Type: application/json; charset=utf-8");
    echo json_encode(["exito" => true, "refugios" => $refugios], JSON_UNESCAPED_UNICODE);

} catch (Throwable $e) {
    error_log("refugios.php: " . $e->getMessage());
    header("Content-Type: application/json; charset=utf-8");
    http_response_code(500);
    echo json_encode(["exito" => false, "mensaje" => "No se pudieron cargar los refugios."]);
}