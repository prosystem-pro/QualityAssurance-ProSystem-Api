const Multer = require('multer');
const ManejarError = require('../Utilidades/ErrorControladores');
const { ObtenerLimiteBytes } = require('../Servicios/RespaldoBaseDatosServicio');

const ProcesarArchivo = (req, res, next) => {
  let Procesador;
  try {
    Procesador = Multer({
      storage: Multer.memoryStorage(),
      limits: { fileSize: ObtenerLimiteBytes() + 128, files: 1 },
      fileFilter: (Solicitud, Archivo, callback) => {
        const Nombre = Archivo.originalname.toLowerCase();
        if (!Nombre.endsWith('.qabackup') && !Nombre.endsWith('.qacompany')) {
          const ErrorArchivo = new Error('El archivo debe tener la extensión .qabackup o .qacompany.');
          ErrorArchivo.statusCode = 400;
          ErrorArchivo.esControlado = true;
          return callback(ErrorArchivo);
        }
        return callback(null, true);
      }
    }).single('Archivo');
  } catch (Error) {
    return ManejarError(Error, res, 'Error al configurar la recepción del respaldo');
  }

  Procesador(req, res, (Error) => {
    if (!Error) return next();
    if (Error instanceof Multer.MulterError) {
      Error.statusCode = Error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      Error.esControlado = true;
      Error.message = Error.code === 'LIMIT_FILE_SIZE'
        ? 'El respaldo supera el límite configurado.'
        : 'No se pudo procesar el archivo de respaldo.';
    }
    return ManejarError(Error, res, 'Error al recibir el respaldo');
  });
};

module.exports = ProcesarArchivo;
