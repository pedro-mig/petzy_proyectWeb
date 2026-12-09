<?php

$host = "mysql-petzy.alwaysdata.net";
$basedatos = "petzy_db";
$usuario = "petzy";
$contrasena = "@Petzy2003";

try {

    $conexion = new PDO(
        "mysql:host=$host;dbname=$basedatos;charset=utf8mb4",
        $usuario,
        $contrasena,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false
        ]
    );

} catch (PDOException $e) {

    error_log($e->getMessage());

    http_response_code(500);

    die(json_encode([
        "exito" => false,
        "mensaje" => "No se pudo conectar con la base de datos."
    ]));

}
