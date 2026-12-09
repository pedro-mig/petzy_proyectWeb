<?php
/**
 * solicitudes_adopcion.php: solicitudes de adopción y su seguimiento.
 * Todas las acciones van por POST con el campo "accion". Requiere sesión.
 *
 *   crear              animal_id, mensaje, [tipo_vivienda], [otras_mascotas]
 *   mis_solicitudes    (lo que YO pedí)
 *   recibidas          (quién quiere mis animales)
 *   aceptar            id   (dueño elige a una persona)
 *   rechazar           id, [motivo]   (dueño)
 *   cancelar           id, [motivo]   (solicitante)
 *   completar          id   (dueño confirma que la adopción se concretó)
 *   historial          id   (solicitante, dueño o admin)
 *
 * Las reglas (quién puede qué, un solo aceptado, estado del animal) viven en
 * los procedimientos almacenados. Aquí solo se valida la entrada y se da forma
 * a la respuesta. El id del usuario SIEMPRE sale de la sesión.
 */

declare(strict_types=1);

require_once __DIR__ . "/sesion.php";

const VIVIENDAS = ["casa", "departamento", "otro"];

$usuario = requerirLogin();
$uid     = $usuario["id"];

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
    responderJson(["exito" => false, "mensaje" => "Método no permitido."], 405);
}

/** Lee un id entero positivo de $_POST. */
function idPost(string $campo): int
{
    $v = $_POST[$campo] ?? "";
    if (!is_string($v) || !ctype_digit($v) || (int) $v <= 0) {
        throw new InvalidArgumentException("Solicitud no válida.");
    }
    return (int) $v;
}

function motivoPost(): ?string
{
    $m = trim((string) ($_POST["motivo"] ?? ""));
    if (mb_strlen($m) > 500) {
        throw new InvalidArgumentException("El motivo es demasiado largo (máximo 500 caracteres).");
    }
    return $m === "" ? null : $m;
}

function urlImagen(int $animalId, $tieneImagen): ?string
{
    return (int) $tieneImagen === 1
        ? "api/imagen.php?tabla=animales_adopcion&id=" . $animalId
        : null;
}

$accion = $_POST["accion"] ?? "";

try {

    // ==========================================
    // CREAR SOLICITUD
    // ==========================================
    if ($accion === "crear") {

        $animal  = idPost("animal_id");
        $mensaje = trim((string) ($_POST["mensaje"] ?? ""));
        $vivienda = trim((string) ($_POST["tipo_vivienda"] ?? ""));
        $otras   = $_POST["otras_mascotas"] ?? "";

        if (mb_strlen($mensaje) < 10) {
            throw new InvalidArgumentException("Cuéntanos un poco más (mínimo 10 caracteres).");
        }
        if (mb_strlen($mensaje) > 1000) {
            throw new InvalidArgumentException("El mensaje es demasiado largo (máximo 1000 caracteres).");
        }
        if ($vivienda !== "" && !in_array($vivienda, VIVIENDAS, true)) {
            throw new InvalidArgumentException("Tipo de vivienda no válido.");
        }
        $otras = $otras === "1" ? 1 : ($otras === "0" ? 0 : null);

        $conexion->prepare("CALL solicitar_adopcion(?, ?, ?, ?, ?, @nueva_id)")
                 ->execute([$uid, $animal, $mensaje, $vivienda, $otras]);

        $id = (int) $conexion->query("SELECT @nueva_id")->fetchColumn();

        responderJson([
            "exito"   => true,
            "mensaje" => "Solicitud enviada. Te avisaremos aquí cuando respondan.",
            "id"      => $id,
        ], 201);
    }

    // ==========================================
    // MIS SOLICITUDES (lo que yo pedí)
    // ==========================================
    if ($accion === "mis_solicitudes") {

        $c = $conexion->prepare(
            "SELECT * FROM v_solicitudes_enviadas
              WHERE solicitante_id = ?
              ORDER BY CASE estado
                           WHEN 'aceptada'   THEN 0
                           WHEN 'pendiente'  THEN 1
                           WHEN 'completada' THEN 2
                           ELSE 3 END,
                       created_at DESC, id DESC"
        );
        $c->execute([$uid]);

        $lista = array_map(static function (array $f): array {
            $visible = (int) $f["contacto_visible"] === 1;
            return [
                "id"            => (int) $f["id"],
                "estado"        => $f["estado"],
                "mensaje"       => $f["mensaje"],
                "motivo"        => $f["motivo"],
                "created_at"    => $f["created_at"],
                "respondida_at" => $f["respondida_at"],
                "cerrada_at"    => $f["cerrada_at"],
                "animal" => [
                    "id"         => (int) $f["animal_id"],
                    "nombre"     => $f["animal_nombre"],
                    "especie"    => $f["especie"],
                    "raza"       => $f["raza"],
                    "sexo"       => $f["sexo"],
                    "edad"       => $f["edad"],
                    "estado"     => $f["animal_estado"],
                    "imagen_url" => urlImagen((int) $f["animal_id"], $f["tiene_imagen"]),
                ],
                // Solo viene lleno cuando la solicitud fue aceptada (lo decide la vista).
                "contacto" => $visible ? [
                    "organizacion" => $f["contacto_organizacion"],
                    "nombre"       => $f["contacto_nombre"],
                    "apellidos"    => $f["contacto_apellidos"],
                    "telefono"     => $f["contacto_telefono"],
                    "email"        => $f["contacto_email"],
                    "direccion"    => $f["contacto_direccion"],
                    "horario"      => $f["contacto_horario"],
                ] : null,
            ];
        }, $c->fetchAll());

        responderJson(["exito" => true, "solicitudes" => $lista]);
    }

    // ==========================================
    // SOLICITUDES RECIBIDAS (de mis animales)
    // ==========================================
    if ($accion === "recibidas") {

        // Cualquier usuario con sesión: solo ve las de SUS animales (dueno_id = sesión).

        $c = $conexion->prepare(
            "SELECT * FROM v_solicitudes_recibidas
              WHERE dueno_id = ?
              ORDER BY animal_id DESC,
                       CASE estado
                           WHEN 'aceptada'   THEN 0
                           WHEN 'pendiente'  THEN 1
                           WHEN 'completada' THEN 2
                           ELSE 3 END,
                       created_at ASC, id ASC"
        );
        $c->execute([$uid]);

        $lista = array_map(static function (array $f): array {
            $visible = (int) $f["contacto_visible"] === 1;
            return [
                "id"             => (int) $f["id"],
                "estado"         => $f["estado"],
                "mensaje"        => $f["mensaje"],
                "tipo_vivienda"  => $f["tipo_vivienda"],
                "otras_mascotas" => $f["otras_mascotas"] === null ? null : (int) $f["otras_mascotas"] === 1,
                "motivo"         => $f["motivo"],
                "created_at"     => $f["created_at"],
                "respondida_at"  => $f["respondida_at"],
                "cerrada_at"     => $f["cerrada_at"],
                "animal" => [
                    "id"         => (int) $f["animal_id"],
                    "nombre"     => $f["animal_nombre"],
                    "estado"     => $f["animal_estado"],
                    "imagen_url" => urlImagen((int) $f["animal_id"], $f["tiene_imagen"]),
                ],
                "solicitante" => [
                    "nombre"    => $f["solicitante_nombre"],
                    "apellidos" => $f["solicitante_apellidos"],
                    // Teléfono y correo solo después de aceptar (lo decide la vista).
                    "telefono"  => $visible ? $f["solicitante_telefono"] : null,
                    "email"     => $visible ? $f["solicitante_email"] : null,
                ],
            ];
        }, $c->fetchAll());

        responderJson(["exito" => true, "solicitudes" => $lista]);
    }

    // ==========================================
    // ACCIONES SOBRE UNA SOLICITUD
    // ==========================================
    if ($accion === "aceptar") {
        $conexion->prepare("CALL aceptar_solicitud_adopcion(?, ?)")->execute([$uid, idPost("id")]);
        responderJson(["exito" => true, "mensaje" => "Elegiste a esta persona. Ya puede ver tus datos de contacto."]);
    }

    if ($accion === "rechazar") {
        $conexion->prepare("CALL rechazar_solicitud_adopcion(?, ?, ?)")
                 ->execute([$uid, idPost("id"), motivoPost()]);
        responderJson(["exito" => true, "mensaje" => "Solicitud rechazada."]);
    }

    if ($accion === "cancelar") {
        $conexion->prepare("CALL cancelar_solicitud_adopcion(?, ?, ?)")
                 ->execute([$uid, idPost("id"), motivoPost()]);
        responderJson(["exito" => true, "mensaje" => "Solicitud cancelada."]);
    }

    if ($accion === "completar") {
        $conexion->prepare("CALL completar_adopcion(?, ?)")->execute([$uid, idPost("id")]);
        responderJson(["exito" => true, "mensaje" => "¡Adopción completada! Gracias por darle un hogar."]);
    }

    // ==========================================
    // HISTORIAL (seguimiento)
    // ==========================================
    if ($accion === "historial") {

        $id = idPost("id");

        $c = $conexion->prepare(
            "SELECT s.solicitante_id, a.user_id AS dueno_id
               FROM solicitudes_adopcion s
               JOIN animales_adopcion a ON a.id = s.animal_id
              WHERE s.id = ?"
        );
        $c->execute([$id]);
        $f = $c->fetch();

        if (!$f) {
            throw new InvalidArgumentException("Solicitud no encontrada.");
        }

        if ($uid !== (int) $f["solicitante_id"]
            && $uid !== (int) $f["dueno_id"]
            && $usuario["rol"] !== "admin") {
            responderJson(["exito" => false, "mensaje" => "No tienes permiso para hacer esto."], 403);
        }

        $c = $conexion->prepare(
            "SELECT h.estado_anterior, h.estado_nuevo, h.nota, h.created_at,
                    h.actor_id, p.nombre AS actor_nombre
               FROM solicitudes_adopcion_historial h
               LEFT JOIN perfiles p ON p.id = h.actor_id
              WHERE h.solicitud_id = ?
              ORDER BY h.created_at ASC, h.id ASC"
        );
        $c->execute([$id]);

        $eventos = array_map(static fn(array $h): array => [
            "estado_anterior" => $h["estado_anterior"],
            "estado_nuevo"    => $h["estado_nuevo"],
            "nota"            => $h["nota"],
            "created_at"      => $h["created_at"],
            "actor_id"        => $h["actor_id"] === null ? null : (int) $h["actor_id"],
            "actor_nombre"    => $h["actor_nombre"],
        ], $c->fetchAll());

        responderJson(["exito" => true, "historial" => $eventos]);
    }

    throw new InvalidArgumentException("Acción no válida.");

} catch (InvalidArgumentException $e) {

    responderJson(["exito" => false, "mensaje" => $e->getMessage()], 400);

} catch (PDOException $e) {

    // 45000 = regla de negocio de un procedimiento (SIGNAL): el mensaje es seguro.
    if ((string) $e->getCode() === "45000") {
        responderJson(["exito" => false, "mensaje" => (string) ($e->errorInfo[2] ?? "No se pudo completar la acción.")], 409);
    }

    // 1062 = llave duplicada (dos clics a la vez sobre la misma solicitud).
    if ((int) ($e->errorInfo[1] ?? 0) === 1062) {
        responderJson(["exito" => false, "mensaje" => "Ya existe una solicitud activa para este animal."], 409);
    }

    error_log("solicitudes_adopcion.php: " . $e->getMessage());
    responderJson(["exito" => false, "mensaje" => "No se pudo procesar la solicitud."], 500);

} catch (Throwable $e) {

    error_log("solicitudes_adopcion.php: " . $e->getMessage());
    responderJson(["exito" => false, "mensaje" => "No se pudo procesar la solicitud."], 500);
}