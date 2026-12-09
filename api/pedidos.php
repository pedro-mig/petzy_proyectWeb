<?php
/**
 * pedidos.php: creación y consulta de pedidos.
 *   POST accion=crear  (items JSON, metodo) -> crea pedidos con el SP
 *
 * Requiere sesión iniciada.
 */

declare(strict_types=1);

require_once __DIR__ . "/sesion.php";

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
    responderJson(["exito" => false, "mensaje" => "Método no permitido."], 405);
}

$usuario = requerirLogin();
$accion  = $_POST["accion"] ?? "";

try {

    if ($accion === "crear") {

        $itemsJson = $_POST["items"]  ?? "";
        $metodo    = $_POST["metodo"] ?? "";

        if (!in_array($metodo, ["tarjeta", "recoger"], true)) {
            throw new InvalidArgumentException("Método de pago inválido.");
        }

        $items = json_decode($itemsJson, true);
        if (!is_array($items) || count($items) === 0) {
            throw new InvalidArgumentException("Tu carrito está vacío.");
        }
        foreach ($items as $it) {
            if (!isset($it["id"], $it["cantidad"])
                || !is_numeric($it["id"]) || !is_numeric($it["cantidad"])) {
                throw new InvalidArgumentException("Carrito con datos inválidos.");
            }
        }

        // El SP recalcula precios y valida existencias; solo le pasamos id+cantidad
        $itemsLimpios = array_map(static fn($it) => [
            "id"       => (int) $it["id"],
            "cantidad" => (int) $it["cantidad"],
        ], $items);

        try {
            $stmt = $conexion->prepare("CALL crear_pedidos(?, ?, ?)");
            $stmt->execute([
                $usuario["id"],
                json_encode($itemsLimpios, JSON_UNESCAPED_UNICODE),
                $metodo,
            ]);

            // El SP hace varios SELECT intermedios; buscamos el rowset con datos
            $creados = [];
            do {
                $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
                if (!empty($rows)) { $creados = $rows; break; }
            } while ($stmt->nextRowset());

            $stmt->closeCursor();
        } catch (PDOException $e) {
            // SIGNAL del SP: el mensaje de negocio está en errorInfo[2]
            $msg = $e->errorInfo[2] ?? "No se pudo crear tu pedido.";
            throw new InvalidArgumentException($msg);
        }

        if (empty($creados)) {
            throw new RuntimeException("El pedido no se creó.");
        }

        $ids = array_map(static fn($r) => (int) $r["o_pedido_id"], $creados);
        $ph  = implode(",", array_fill(0, count($ids), "?"));

        $stmt2 = $conexion->prepare(
            "SELECT p.id, p.total, p.estado, p.metodo_pago, p.expira_at,
                    o.nombre AS org_nombre, o.direccion, o.horario, o.telefono
               FROM pedidos p
               LEFT JOIN organizaciones o ON o.user_id = p.vendedor_id
              WHERE p.id IN ($ph)
              ORDER BY p.id"
        );
        $stmt2->execute($ids);
        $detalles = $stmt2->fetchAll();

        $pedidos = array_map(static function (array $d): array {
            return [
                "id"           => (int) $d["id"],
                "total"        => (float) $d["total"],
                "estado"       => $d["estado"],
                "metodo_pago"  => $d["metodo_pago"],
                "expira_at"    => $d["expira_at"],
                "org_nombre"   => $d["org_nombre"],
                "direccion"    => $d["direccion"],
                "horario"      => $d["horario"],
                "telefono"     => $d["telefono"],
            ];
        }, $detalles);

        responderJson([
            "exito"   => true,
            "mensaje" => "Pedido creado.",
            "pedidos" => $pedidos,
        ], 201);
    }

    throw new InvalidArgumentException("Acción no válida.");

} catch (InvalidArgumentException $e) {
    responderJson(["exito" => false, "mensaje" => $e->getMessage()], 400);
} catch (Throwable $e) {
    error_log("pedidos.php: " . $e->getMessage());
    responderJson(["exito" => false, "mensaje" => "No se pudo procesar la solicitud."], 500);
}