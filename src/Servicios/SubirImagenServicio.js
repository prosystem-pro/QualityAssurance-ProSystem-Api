const { randomUUID } = require('crypto');
const { ObtenerAlmacenamiento } = require('../Configuracion/FirebaseConfiguracion');
const { LanzarError } = require('../Utilidades/ErrorServicios');

const Extensiones = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp'
};

const EsImagenValida = (archivo) => {
  const datos = archivo.buffer;
  switch (archivo.mimetype) {
    case 'image/jpeg':
      return datos.length >= 3 && datos[0] === 0xff && datos[1] === 0xd8 && datos[2] === 0xff;
    case 'image/png':
      return datos.length >= 8 && datos.subarray(0, 8).equals(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
      );
    case 'image/gif':
      return datos.length >= 6 && ['GIF87a', 'GIF89a'].includes(datos.toString('ascii', 0, 6));
    case 'image/webp':
      return datos.length >= 12 && datos.toString('ascii', 0, 4) === 'RIFF' &&
        datos.toString('ascii', 8, 12) === 'WEBP';
    default:
      return false;
  }
};

const ValidarRuta = (Ruta) => {
  if (typeof Ruta !== 'string' || Ruta.length > 200 ||
      !/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\.[a-zA-Z0-9]+$/.test(Ruta)) {
    throw LanzarError('La ruta de la imagen no es válida.', 400);
  }
  return Ruta;
};

const SubirImagenAlmacenamiento = async (Archivo, Carpeta = 'imagenes') => {
  if (!Archivo || !Buffer.isBuffer(Archivo.buffer) || !EsImagenValida(Archivo)) {
    throw LanzarError('Debe enviar una imagen válida en el campo Imagen.', 400);
  }
  if (Archivo.buffer.length > 5 * 1024 * 1024) {
    throw LanzarError('La imagen supera el límite de 5 MB.', 400);
  }
  if (typeof Carpeta !== 'string' || Carpeta.length > 150 ||
      !/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(Carpeta)) {
    throw LanzarError('La carpeta de almacenamiento no es válida.', 400);
  }

  const Ruta = `${Carpeta}/${randomUUID()}.${Extensiones[Archivo.mimetype]}`;
  await ObtenerAlmacenamiento().file(Ruta).save(Archivo.buffer, {
    resumable: false,
    validation: 'crc32c',
    metadata: {
      contentType: Archivo.mimetype,
      cacheControl: 'private, no-store'
    }
  });
  return Ruta;
};

const ObtenerArchivoImagen = (Ruta) => {
  const RutaValidada = ValidarRuta(Ruta);
  return ObtenerAlmacenamiento().file(RutaValidada);
};

const EliminarImagenAlmacenamiento = async (Ruta) => {
  await ObtenerArchivoImagen(Ruta).delete();
};

module.exports = {
  SubirImagenAlmacenamiento,
  ObtenerArchivoImagen,
  EliminarImagenAlmacenamiento
};
