<?php
declare(strict_types=1);

const IMAGEN_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const IMAGEN_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

/** Devuelve ['datos'=>binario,'mime'=>string] o null si no se subió nada. */
function leerImagenSubida(string $campo): ?array
{
    if (!isset($_FILES[$campo])) {
        return null;
    }

    $f = $_FILES[$campo];

    if ($f['error'] === UPLOAD_ERR_NO_FILE) {
        return null;
    }
    if ($f['error'] !== UPLOAD_ERR_OK) {
        throw new InvalidArgumentException("No se pudo subir la imagen.");
    }
    if ($f['size'] > IMAGEN_MAX_BYTES) {
        throw new InvalidArgumentException("La imagen supera 5 MB.");
    }

    $mime = mime_content_type($f['tmp_name']) ?: '';

    if (!in_array($mime, IMAGEN_MIMES, true)) {
        throw new InvalidArgumentException("Formato de imagen no permitido.");
    }

    return [
        'datos' => file_get_contents($f['tmp_name']),
        'mime'  => $mime,
    ];
}