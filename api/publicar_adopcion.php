<?php
/**
 * publicar_adopcion.php: Guarda una nueva mascota en la tabla animales_adopcion.
 * Recibe los datos por POST, incluyendo el archivo de imagen.
 */

declare(strict_types=1);

require_once __DIR__ . "/sesion.php";

// Solo usuarios logueados pueden publicar
$usuario = requerirLogin();

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
    responderJson(["exito" => false, "mensaje" => "Método no permitido."], 405);
}

try {
    // 1. Recibir y validar datos
    $nombre      = trim($_POST['nombre'] ?? '');
    $especie     = trim($_POST['especie'] ?? '');
    $raza        = trim($_POST['raza'] ?? '');
    $edad        = trim($_POST['edad'] ?? '');
    $sexo        = trim($_POST['sexo'] ?? '');
    $tamano      = trim($_POST['tamano'] ?? '');
    $ubicacion   = trim($_POST['ubicacion'] ?? '');
    $descripcion = trim($_POST['descripcion'] ?? '');

    if (empty($nombre) || empty($especie) || empty($sexo) || empty($tamano)) {
        throw new InvalidArgumentException("Completa los campos obligatorios (Nombre, Especie, Sexo y Tamaño).");
    }

    if (!in_array($especie, ['Perro', 'Gato', 'Otro'], true)
        || !in_array($sexo, ['Macho', 'Hembra'], true)
        || !in_array($tamano, ['Pequeño', 'Mediano', 'Grande'], true)) {
        throw new InvalidArgumentException("Especie, sexo o tamaño no válidos.");
    }

    // 2. Validar y procesar la imagen
    if (!isset($_FILES['imagen']) || $_FILES['imagen']['error'] !== UPLOAD_ERR_OK) {
        throw new InvalidArgumentException("Debes subir una foto válida.");
    }

    $archivo = $_FILES['imagen'];
    
    // Límite de 5 MB
    if ($archivo['size'] > 5 * 1024 * 1024) {
        throw new InvalidArgumentException("La imagen no debe superar los 5 MB.");
    }

    // Validar tipo MIME real
    $finfo = finfo_open(FILEINFO_MIME_TYPE);
    $mime = finfo_file($finfo, $archivo['tmp_name']);
    finfo_close($finfo);

    $tiposPermitidos = ['image/jpeg', 'image/png', 'image/webp'];
    if (!in_array($mime, $tiposPermitidos, true)) {
        throw new InvalidArgumentException("Formato de imagen no válido. Usa JPG, PNG o WEBP.");
    }

    // Leer el contenido binario de la imagen para el LONGBLOB
    $imagenBinaria = file_get_contents($archivo['tmp_name']);
    if ($imagenBinaria === false) {
        throw new RuntimeException("No se pudo leer la imagen.");
    }

    // 3. Insertar en la base de datos
    $sql = "INSERT INTO animales_adopcion 
            (user_id, nombre, especie, raza, edad, sexo, tamano, ubicacion, descripcion, estado, imagen, imagen_mime) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Disponible', ?, ?)";
            
    $stmt = $conexion->prepare($sql);
    
    $stmt->bindParam(1, $usuario['id'], PDO::PARAM_INT);
    $stmt->bindParam(2, $nombre, PDO::PARAM_STR);
    $stmt->bindParam(3, $especie, PDO::PARAM_STR);
    $stmt->bindParam(4, $raza, PDO::PARAM_STR);
    $stmt->bindParam(5, $edad, PDO::PARAM_STR);
    $stmt->bindParam(6, $sexo, PDO::PARAM_STR);
    $stmt->bindParam(7, $tamano, PDO::PARAM_STR);
    $stmt->bindParam(8, $ubicacion, PDO::PARAM_STR);
    $stmt->bindParam(9, $descripcion, PDO::PARAM_STR);
    // Para BLOB se usa PARAM_LOB
    $stmt->bindParam(10, $imagenBinaria, PDO::PARAM_LOB);
    $stmt->bindParam(11, $mime, PDO::PARAM_STR);

    $stmt->execute();

    // 4. Responder con éxito
    responderJson([
        "exito"   => true,
        "mensaje" => "Adopción publicada correctamente.",
        "id"      => $conexion->lastInsertId()
    ]);

} catch (InvalidArgumentException $e) {
    // Errores de validación
    responderJson(["exito" => false, "mensaje" => $e->getMessage()], 400);

} catch (Throwable $e) {
    // Errores del sistema
    error_log("publicar_adopcion.php: " . $e->getMessage());
    responderJson(["exito" => false, "mensaje" => "Ocurrió un error interno al guardar. Intenta de nuevo."], 500);
}