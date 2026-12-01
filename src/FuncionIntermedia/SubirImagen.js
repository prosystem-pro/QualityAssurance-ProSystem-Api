const Multer = require('multer');
const ManejarError = require('../Utilidades/ErrorControladores');

const TiposPermitidos = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp'
]);

const Procesador = Multer({
  storage: Multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, archivo, callback) => {
    if (!TiposPermitidos.has(archivo.mimetype)) {
      const error = new Error('Solo se permiten imágenes JPEG, PNG, GIF o WebP.');
      error.statusCode = 400;
      error.esControlado = true;
      return callback(error);
    }
    return callback(null, true);
  }
});

const Single = (campo) => (req, res, next) => {
  Procesador.single(campo)(req, res, (error) => {
    if (!error) return next();
    if (error instanceof Multer.MulterError) {
      error.statusCode = 400;
      error.esControlado = true;
      error.message = error.code === 'LIMIT_FILE_SIZE'
        ? 'La imagen supera el límite de 5 MB.'
        : 'No se pudo procesar el archivo enviado.';
    }
    return ManejarError(error, res, 'Error al recibir la imagen');
  });
};

const Subir = { single: Single };

module.exports = { Subir };
