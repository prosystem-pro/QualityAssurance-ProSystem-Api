const ManejarError = require('./ErrorControladores');

const ResponderImagen = async (res, Imagen) => {
  res.set({
    'Content-Type': Imagen.TipoContenido,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  return new Promise((resolve) => {
    const Flujo = Imagen.Archivo.createReadStream();
    Flujo.on('error', (error) => {
      if (res.headersSent) {
        res.destroy(error);
      } else {
        res.removeHeader('Content-Type');
        ManejarError(error, res, 'Error al obtener la imagen del comentario');
      }
      resolve();
    });
    Flujo.on('end', resolve);
    Flujo.pipe(res);
  });
};

module.exports = ResponderImagen;
