const { randomUUID } = require('crypto');
const { ObtenerAlmacenamiento } = require('../Configuracion/FirebaseConfiguracion');
const { LanzarError } = require('../Utilidades/ErrorServicios');

const Extensiones = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp'
};

const EsRutaImagenAplicacion = (Ruta) =>
  typeof Ruta === 'string' &&
  Ruta.length <= 200 &&
  /^(?:imagenes\/[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|gif|webp)|empresa-\d+\/comentarios\/[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|gif|webp))$/i
    .test(Ruta);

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

const DescargarImagenAlmacenamiento = async (Ruta) => {
  if (!EsRutaImagenAplicacion(Ruta)) {
    throw LanzarError('La ruta no pertenece al almacenamiento de imágenes de la aplicación.', 400);
  }
  const Archivo = ObtenerArchivoImagen(Ruta);
  const [Existe] = await Archivo.exists();
  if (!Existe) return null;
  const [[Contenido], [Metadatos]] = await Promise.all([
    Archivo.download(),
    Archivo.getMetadata()
  ]);
  return {
    Contenido,
    TipoContenido: Metadatos.contentType || null
  };
};

const GuardarImagenAlmacenamientoEnRuta = async (Ruta, Contenido, TipoContenido) => {
  if (
    !EsRutaImagenAplicacion(Ruta) ||
    !Buffer.isBuffer(Contenido) ||
    !EsImagenValida({ buffer: Contenido, mimetype: TipoContenido })
  ) {
    throw LanzarError('El archivo del respaldo no es una imagen válida para su ruta.', 400);
  }
  await ObtenerArchivoImagen(Ruta).save(Contenido, {
    resumable: false,
    validation: 'crc32c',
    metadata: {
      contentType: TipoContenido,
      cacheControl: 'private, no-store'
    }
  });
};

const ListarImagenesAplicacionAlmacenamiento = async () => {
  const Almacenamiento = ObtenerAlmacenamiento();
  const Prefijos = ['imagenes/', 'empresa-'];
  const Archivos = await Promise.all(Prefijos.map(async (Prefijo) => {
    const [ArchivosPrefijo] = await Almacenamiento.getFiles({ prefix: Prefijo });
    return ArchivosPrefijo
      .map((Archivo) => Archivo.name)
      .filter(EsRutaImagenAplicacion);
  }));
  return [...new Set(Archivos.flat())];
};

const ListarImagenesEmpresaAlmacenamiento = async (CodigoEmpresa) => {
  if (!Number.isInteger(Number(CodigoEmpresa)) || Number(CodigoEmpresa) < 1) {
    throw LanzarError('CodigoEmpresa debe ser un entero positivo.', 400);
  }
  const [Archivos] = await ObtenerAlmacenamiento().getFiles({
    prefix: `empresa-${Number(CodigoEmpresa)}/`
  });
  return Archivos
    .map((Archivo) => Archivo.name)
    .filter(EsRutaImagenAplicacion);
};

const EliminarImagenesAplicacionAlmacenamiento = async (Rutas) => {
  const Almacenamiento = ObtenerAlmacenamiento();
  let Eliminadas = 0;
  const Fallidas = [];
  let ErrorFirebase;

  for (const Ruta of [...new Set(Rutas)]) {
    if (!EsRutaImagenAplicacion(Ruta)) {
      Fallidas.push(Ruta);
      continue;
    }
    try {
      await Almacenamiento.file(Ruta).delete({ ignoreNotFound: true });
      Eliminadas += 1;
    } catch (Error) {
      Fallidas.push(Ruta);
      ErrorFirebase = ErrorFirebase || Error;
    }
  }

  if (Fallidas.length) {
    const Error = new Error(
      `No se pudieron eliminar ${Fallidas.length} archivos de imagen de Firebase.`
    );
    Error.statusCode = 500;
    Error.tipo = 'Error';
    Error.esControlado = true;
    Error.innerError = ErrorFirebase;
    throw Error;
  }
  return Eliminadas;
};

const CrearRutaTemporalRestauracion = (Token, Etapa, Ruta) => {
  if (
    typeof Token !== 'string' ||
    !/^restauracion-[0-9a-f-]{36}$/i.test(Token) ||
    !['anterior', 'respaldo'].includes(Etapa) ||
    !EsRutaImagenAplicacion(Ruta)
  ) {
    throw LanzarError('La ruta temporal de restauración no es válida.', 400);
  }
  return `${Token}/${Etapa}/${Ruta}`;
};

const EliminarArchivosTemporalesRestauracion = async (Token) => {
  const Bucket = ObtenerAlmacenamiento();
  if (typeof Token !== 'string' || !/^restauracion-[0-9a-f-]{36}$/i.test(Token)) {
    throw LanzarError('El identificador temporal de restauración no es válido.', 400);
  }
  const [Archivos] = await Bucket.getFiles({ prefix: `${Token}/` });
  let ErrorFirebase;
  for (const Archivo of Archivos) {
    try {
      await Archivo.delete({ ignoreNotFound: true });
    } catch (Error) {
      ErrorFirebase = ErrorFirebase || Error;
    }
  }
  if (ErrorFirebase) {
    const Error = new Error('No se pudieron eliminar todos los archivos temporales de restauración.');
    Error.statusCode = 500;
    Error.tipo = 'Error';
    Error.esControlado = true;
    Error.innerError = ErrorFirebase;
    throw Error;
  }
};

const PrepararRespaldoTemporalImagenes = async (Rutas) => {
  const Token = `restauracion-${randomUUID()}`;
  const Bucket = ObtenerAlmacenamiento();
  const RutasRespaldadas = [];
  try {
    for (const Ruta of [...new Set(Rutas)]) {
      if (!EsRutaImagenAplicacion(Ruta)) {
        throw LanzarError('La ruta de imagen no pertenece al almacenamiento de la aplicación.', 400);
      }
      const Archivo = Bucket.file(Ruta);
      const [Existe] = await Archivo.exists();
      if (!Existe) continue;
      await Archivo.copy(
        Bucket.file(CrearRutaTemporalRestauracion(Token, 'anterior', Ruta))
      );
      RutasRespaldadas.push(Ruta);
    }
    return { Token, RutasRespaldadas };
  } catch (Error) {
    try {
      await EliminarArchivosTemporalesRestauracion(Token);
    } catch (ErrorLimpieza) {
      Error.message += ' También falló la limpieza de la copia temporal de imágenes.';
      Error.innerError = ErrorLimpieza;
    }
    throw Error;
  }
};

const RestaurarRespaldoTemporalImagenes = async (Estado) => {
  const Bucket = ObtenerAlmacenamiento();
  let ErrorFirebase;
  for (const Ruta of Estado.RutasRespaldadas) {
    try {
      await Bucket.file(CrearRutaTemporalRestauracion(Estado.Token, 'anterior', Ruta))
        .copy(Bucket.file(Ruta));
    } catch (Error) {
      ErrorFirebase = ErrorFirebase || Error;
    }
  }
  if (ErrorFirebase) {
    const Error = new Error('No se pudieron recuperar todas las imágenes de Firebase de la empresa.');
    Error.statusCode = 500;
    Error.tipo = 'Error';
    Error.esControlado = true;
    Error.innerError = ErrorFirebase;
    throw Error;
  }
};

const PrepararReemplazoImagenesAplicacion = async (ArchivosRespaldo) => {
  const Token = `restauracion-${randomUUID()}`;
  const Bucket = ObtenerAlmacenamiento();
  const RutasAnteriores = await ListarImagenesAplicacionAlmacenamiento();
  const RutasNuevas = [...ArchivosRespaldo.keys()];
  const Estado = { Token, RutasAnteriores, RutasNuevas, Aplicado: false };

  try {
    for (const Ruta of RutasAnteriores) {
      await Bucket.file(Ruta).copy(
        Bucket.file(CrearRutaTemporalRestauracion(Token, 'anterior', Ruta))
      );
    }
    for (const Imagen of ArchivosRespaldo.values()) {
      if (
        !Buffer.isBuffer(Imagen.Contenido) ||
        !EsImagenValida({ buffer: Imagen.Contenido, mimetype: Imagen.TipoContenido })
      ) {
        throw LanzarError(`La imagen "${Imagen.Ruta}" no es válida para restauración.`, 400);
      }
      await Bucket.file(CrearRutaTemporalRestauracion(Token, 'respaldo', Imagen.Ruta))
        .save(Imagen.Contenido, {
          resumable: false,
          validation: 'crc32c',
          metadata: {
            contentType: Imagen.TipoContenido,
            cacheControl: 'private, no-store'
          }
        });
    }
    return Estado;
  } catch (Error) {
    try {
      await EliminarArchivosTemporalesRestauracion(Token);
    } catch (ErrorLimpieza) {
      Error.message += ' También falló la limpieza de los archivos temporales.';
      Error.innerError = ErrorLimpieza;
    }
    throw Error;
  }
};

const AplicarReemplazoImagenesAplicacion = async (Estado) => {
  const Bucket = ObtenerAlmacenamiento();
  const RutasActuales = await ListarImagenesAplicacionAlmacenamiento();
  const Respaldadas = new Set(Estado.RutasAnteriores);
  for (const Ruta of RutasActuales) {
    if (Respaldadas.has(Ruta)) continue;
    await Bucket.file(Ruta).copy(
      Bucket.file(CrearRutaTemporalRestauracion(Estado.Token, 'anterior', Ruta))
    );
    Estado.RutasAnteriores.push(Ruta);
    Respaldadas.add(Ruta);
  }

  Estado.Aplicado = true;
  await EliminarImagenesAplicacionAlmacenamiento([
    ...Estado.RutasAnteriores,
    ...RutasActuales
  ]);
  for (const Ruta of Estado.RutasNuevas) {
    await Bucket.file(CrearRutaTemporalRestauracion(Estado.Token, 'respaldo', Ruta))
      .copy(Bucket.file(Ruta));
  }
};

const RevertirReemplazoImagenesAplicacion = async (Estado) => {
  const Bucket = ObtenerAlmacenamiento();
  let ErrorFirebase;
  try {
    const RutasActuales = await ListarImagenesAplicacionAlmacenamiento();
    await EliminarImagenesAplicacionAlmacenamiento([
      ...Estado.RutasAnteriores,
      ...Estado.RutasNuevas,
      ...RutasActuales
    ]);
  } catch (Error) {
    ErrorFirebase = Error;
  }

  for (const Ruta of Estado.RutasAnteriores) {
    try {
      await Bucket.file(CrearRutaTemporalRestauracion(Estado.Token, 'anterior', Ruta))
        .copy(Bucket.file(Ruta));
    } catch (Error) {
      ErrorFirebase = ErrorFirebase || Error;
    }
  }
  if (ErrorFirebase) {
    const Error = new Error('No se pudo restaurar por completo el contenido previo de Firebase.');
    Error.statusCode = 500;
    Error.tipo = 'Error';
    Error.esControlado = true;
    Error.innerError = ErrorFirebase;
    throw Error;
  }
  Estado.Aplicado = false;
};

module.exports = {
  SubirImagenAlmacenamiento,
  ObtenerArchivoImagen,
  EliminarImagenAlmacenamiento,
  EsImagenValida,
  EsRutaImagenAplicacion,
  DescargarImagenAlmacenamiento,
  GuardarImagenAlmacenamientoEnRuta,
  ListarImagenesAplicacionAlmacenamiento,
  ListarImagenesEmpresaAlmacenamiento,
  EliminarImagenesAplicacionAlmacenamiento,
  PrepararRespaldoTemporalImagenes,
  RestaurarRespaldoTemporalImagenes,
  PrepararReemplazoImagenesAplicacion,
  AplicarReemplazoImagenesAplicacion,
  RevertirReemplazoImagenesAplicacion,
  EliminarArchivosTemporalesRestauracion
};
