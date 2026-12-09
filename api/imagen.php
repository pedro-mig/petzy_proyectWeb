<?php
declare(strict_types=1);

require_once __DIR__ . "/sesion.php";

$tabla = $_GET["tabla"] ?? "";
$id    = (int) ($_GET["id"] ?? 0);

$permitidas = [
    'mascotas_perdidas',
    'animales_adopcion',
    'organizaciones',
    'productos',
    'solicitudes_organizacion',
];

if (!in_array($tabla, $permitidas, true) || $id <= 0) {
    http_response_code(404);
    exit;
}

$consulta = $conexion->prepare(
    "SELECT imagen, imagen_mime FROM {$tabla} WHERE id = ? LIMIT 1"
);
$consulta->execute([$id]);
$fila = $consulta->fetch();

if (!$fila || $fila["imagen"] === null) {
    http_response_code(404);
    exit;
}

header("Content-Type: " . ($fila["imagen_mime"] ?: "application/octet-stream"));
header("Content-Length: " . strlen($fila["imagen"]));
header("Cache-Control: no-cache, must-revalidate");
echo $fila["imagen"];