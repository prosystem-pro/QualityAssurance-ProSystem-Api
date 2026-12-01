const { SubirImagenAlmacenamiento } = require('../Servicios/SubirImagenServicio');
const ManejarError = require('../Utilidades/ErrorControladores');
const ResponderExito = require('../Utilidades/RespuestaExitosaControlador');

const SubirImagen = async (req, res) => {
  try {
    const RutaImagen = await SubirImagenAlmacenamiento(req.file);
    return ResponderExito(res, 'Imagen guardada correctamente.', { RutaImagen }, 201);
  } catch (error) {
    return ManejarError(error, res, 'Error al subir la imagen');
  }
};

module.exports = { SubirImagen };
