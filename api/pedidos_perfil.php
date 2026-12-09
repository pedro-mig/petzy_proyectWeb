<?php
/**
 * pedidos_perfil.php: compras y ventas del usuario.
 *
 * Acciones POST:
 *   compras           pedidos donde soy comprador
 *   ventas            pedidos donde soy vendedor (organizacion / admin)
 *   marcar_pagado     vendedor/admin: 'pendiente' -> 'pagado'
 *   marcar_entregado  vendedor/admin: -> 'entregado'   (procedimiento)
 *   cancelar          comprador/vendedor/admin: 'pendiente' -> 'cancelado' (procedimiento)
 *
 * Nombre que se muestra de cada parte (comprador o vendedor):
 *   - tiene organización  -> el nombre de la organización
 *   - es administrador    -> NOMBRE_VISIBLE_ADMIN
 *   - cualquier otro      -> nombre y apellidos de la persona
 */

declare(strict_types=1);

require_once __DIR__ . "/sesion.php";

const NOMBRE_VISIBLE_ADMIN = "Petzy";

$usuario = requerirLogin();

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
    responderJson(["exito" => false, "mensaje" => "Método no permitido."], 405);
}

$accion      = $_POST["accion"] ?? "";
$uid         = (int) $usuario["id"];
$esAdmin     = ($usuario["rol"] ?? "") === "admin";
$esOrgOAdmin = in_array($usuario["rol"] ?? "", ["organizacion", "admin"], true);

function idPedido(): int
{
    $v = $_POST["id"] ?? "";
    if (!is_string($v) || !ctype_digit($v) || (int) $v <= 0) {
        throw new InvalidArgumentException("Pedido inválido.");
    }
    return (int) $v;
}

/**
 * Da forma a una de las dos partes del pedido a partir de las columnas con
 * el prefijo indicado ("v" vendedor, "c" comprador).
 */
function describirParte(array $f, string $p, bool $incluirEmail, bool $incluirPersona): array
{
    $persona   = trim(($f[$p . "_nombre"] ?? "") . " " . ($f[$p . "_apellidos"] ?? ""));
    $orgNombre = (string) ($f[$p . "_org_nombre"] ?? "");

    if ($orgNombre !== "") {
        $tipo   = "organizacion";
        $nombre = $orgNombre;
    } elseif (($f[$p . "_rol"] ?? "") === "admin") {
        $tipo   = "admin";
        $nombre = NOMBRE_VISIBLE_ADMIN;
    } else {
        $tipo   = "persona";
        $nombre = $persona !== "" ? $persona : "Usuario";
    }

    $telefonoOrg = (string) ($f[$p . "_org_telefono"] ?? "");

    return [
        "tipo"              => $tipo,
        "nombre"            => $nombre,
        // Persona de contacto: solo cuando se muestra la organización.
        "persona"           => ($incluirPersona && $tipo === "organizacion" && $persona !== "") ? $persona : null,
        "tipo_organizacion" => $tipo === "organizacion" ? ($f[$p . "_org_tipo"] ?? null) : null,
        "telefono"          => $telefonoOrg !== "" ? $telefonoOrg : ($f[$p . "_telefono"] ?? null),
        "email"             => $incluirEmail ? ($f[$p . "_email"] ?? null) : null,
        "direccion"         => $tipo === "organizacion" ? ($f[$p . "_org_direccion"] ?? null) : null,
        "horario"           => $tipo === "organizacion" ? ($f[$p . "_org_horario"] ?? null) : null,
    ];
}

/** Datos propios del pedido (sin las partes). */
function datosPedido(array $f): array
{
    return [
        "id"                 => (int) $f["id"],
        "estado"             => $f["estado"],
        "metodo_pago"        => $f["metodo_pago"],
        "total"              => (float) $f["total"],
        "expira_at"          => $f["expira_at"],
        "created_at"         => $f["created_at"],
        "motivo_cancelacion" => $f["motivo_cancelacion"],
    ];
}

/** Adjunta los productos a un arreglo de pedidos ya armados. */
function adjuntarItems(PDO $conexion, array $pedidos): array
{
    if (!$pedidos) {
        return [];
    }

    $ids  = array_column($pedidos, "id");
    $ph   = implode(",", array_fill(0, count($ids), "?"));
    $stmt = $conexion->prepare(
        "SELECT pedido_id, producto_id, nombre, precio_unitario, cantidad
           FROM pedido_items
          WHERE pedido_id IN ($ph)
          ORDER BY id"
    );
    $stmt->execute($ids);

    $items = [];
    foreach ($stmt->fetchAll() as $it) {
        $items[(int) $it["pedido_id"]][] = [
            "producto_id"     => $it["producto_id"] !== null ? (int) $it["producto_id"] : null,
            "nombre"          => $it["nombre"],
            "precio_unitario" => (float) $it["precio_unitario"],
            "cantidad"        => (int) $it["cantidad"],
        ];
    }

    foreach ($pedidos as &$p) {
        $p["items"] = $items[$p["id"]] ?? [];
    }
    unset($p);

    return $pedidos;
}

try {

    // ==========================================
    // MIS COMPRAS
    // ==========================================
    if ($accion === "compras") {

        $stmt = $conexion->prepare(
            "SELECT p.id, p.estado, p.metodo_pago, p.total, p.expira_at,
                    p.created_at, p.motivo_cancelacion,
                    v.nombre AS v_nombre, v.apellidos AS v_apellidos,
                    v.telefono AS v_telefono, v.rol AS v_rol,
                    o.nombre AS v_org_nombre, o.tipo AS v_org_tipo,
                    o.telefono AS v_org_telefono, o.direccion AS v_org_direccion,
                    o.horario AS v_org_horario
               FROM pedidos p
               JOIN perfiles v ON v.id = p.vendedor_id
               LEFT JOIN organizaciones o ON o.user_id = p.vendedor_id
              WHERE p.comprador_id = ?
              ORDER BY p.created_at DESC, p.id DESC"
        );
        $stmt->execute([$uid]);

        $pedidos = array_map(static fn(array $f): array => datosPedido($f) + [
            "vendedor" => describirParte($f, "v", false, false),
        ], $stmt->fetchAll());

        responderJson(["exito" => true, "pedidos" => adjuntarItems($conexion, $pedidos)]);
    }

    // ==========================================
    // MIS VENTAS
    // ==========================================
    if ($accion === "ventas") {

        if (!$esOrgOAdmin) {
            responderJson(["exito" => false, "mensaje" => "No tienes permiso para hacer esto."], 403);
        }

        $stmt = $conexion->prepare(
            "SELECT p.id, p.estado, p.metodo_pago, p.total, p.expira_at,
                    p.created_at, p.motivo_cancelacion,
                    c.nombre AS c_nombre, c.apellidos AS c_apellidos,
                    c.telefono AS c_telefono, c.email AS c_email, c.rol AS c_rol,
                    o.nombre AS c_org_nombre, o.tipo AS c_org_tipo,
                    o.telefono AS c_org_telefono, o.direccion AS c_org_direccion,
                    o.horario AS c_org_horario
               FROM pedidos p
               JOIN perfiles c ON c.id = p.comprador_id
               LEFT JOIN organizaciones o ON o.user_id = p.comprador_id
              WHERE p.vendedor_id = ?
              ORDER BY p.created_at DESC, p.id DESC"
        );
        $stmt->execute([$uid]);

        $pedidos = array_map(static fn(array $f): array => datosPedido($f) + [
            "comprador" => describirParte($f, "c", true, true),
        ], $stmt->fetchAll());

        responderJson(["exito" => true, "pedidos" => adjuntarItems($conexion, $pedidos)]);
    }

    // ==========================================
    // MARCAR PAGADO
    // ==========================================
    if ($accion === "marcar_pagado") {

        $id = idPedido();

        // Un pedido vencido no se puede pagar aunque el evento aún no lo haya cancelado.
        $sql = "UPDATE pedidos
                   SET estado = 'pagado', expira_at = NULL
                 WHERE id = ? AND estado = 'pendiente'
                   AND (expira_at IS NULL OR expira_at >= NOW())";
        $parametros = [$id];

        if (!$esAdmin) {
            $sql .= " AND vendedor_id = ?";
            $parametros[] = $uid;
        }

        $stmt = $conexion->prepare($sql);
        $stmt->execute($parametros);

        if ($stmt->rowCount() === 0) {
            throw new InvalidArgumentException("El pedido no existe, no es tuyo, venció o ya no está pendiente.");
        }

        responderJson(["exito" => true, "mensaje" => "Pedido marcado como pagado."]);
    }

    // ==========================================
    // MARCAR ENTREGADO / CANCELAR (procedimientos)
    // ==========================================
    if ($accion === "marcar_entregado") {
        $conexion->prepare("CALL marcar_entregado(?, ?)")->execute([$uid, idPedido()]);
        responderJson(["exito" => true, "mensaje" => "Pedido marcado como entregado."]);
    }

    if ($accion === "cancelar") {
        $conexion->prepare("CALL cancelar_pedido(?, ?)")->execute([$uid, idPedido()]);
        responderJson(["exito" => true, "mensaje" => "Pedido cancelado."]);
    }

    throw new InvalidArgumentException("Acción no válida.");

} catch (InvalidArgumentException $e) {

    responderJson(["exito" => false, "mensaje" => $e->getMessage()], 400);

} catch (PDOException $e) {

    // 45000 = regla de negocio de un procedimiento: el mensaje es seguro.
    if ((string) $e->getCode() === "45000") {
        responderJson([
            "exito"   => false,
            "mensaje" => (string) ($e->errorInfo[2] ?? "No se pudo procesar la solicitud."),
        ], 409);
    }

    error_log("pedidos_perfil.php (PDO): " . $e->getMessage());
    responderJson(["exito" => false, "mensaje" => "No se pudo procesar la solicitud."], 500);

} catch (Throwable $e) {

    error_log("pedidos_perfil.php: " . $e->getMessage());
    responderJson(["exito" => false, "mensaje" => "No se pudo procesar la solicitud."], 500);
}