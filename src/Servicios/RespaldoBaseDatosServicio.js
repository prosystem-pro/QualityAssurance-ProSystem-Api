const Crypto = require('crypto');
const Zlib = require('zlib');
const BaseDatos = require('../BaseDatos/ConexionBaseDatos');
const { QueryTypes, Transaction } = require('sequelize');
const { LanzarError } = require('../Utilidades/ErrorServicios');
const {
  EsImagenValida,
  EsRutaImagenAplicacion,
  DescargarImagenAlmacenamiento,
  PrepararReemplazoImagenesAplicacion,
  AplicarReemplazoImagenesAplicacion,
  RevertirReemplazoImagenesAplicacion,
  EliminarArchivosTemporalesRestauracion
} = require('./SubirImagenServicio');
const {
  CitarIdentificador,
  ObtenerEsquemasConfigurados
} = require('./MantenimientoBaseDatosServicio');

const FormatoRespaldo = 'QualityAssurance-Datos';
const VersionRespaldo = 2;
const VersionRespaldoSoloDatos = 1;
const FirmaRespaldoSoloDatos = Buffer.from('QABKUP01');
const FirmaRespaldoConImagenes = Buffer.from('QABKUP02');
const TamanoVectorInicializacion = 12;
const TamanoEtiquetaAutenticacion = 16;
const TamanoLongitudManifiesto = 4;
const MaximoParametrosSqlServer = 2000;
const TamanoPagina = 500;
const ConfirmacionRestauracion = 'RESTAURAR_RESPALDO';
const ReferenciasImagenes = [
  {
    Esquema: 'Ad',
    Tabla: 'Empresa',
    Columna: 'ImagenUrl',
    Requerida: true
  },
  {
    Esquema: 'Qa',
    Tabla: 'ComentarioEjecucionImagen',
    Columna: 'RutaImagen',
    ColumnaEstado: 'Estatus',
    EstadoActivo: 1
  }
];

const EsVerdadero = (Valor) => Valor === true || Valor === 1 || Valor === '1';

const ObtenerLimiteBytes = () => {
  const Configuracion = process.env.RESPALDO_LIMITE_MB || '64';
  const LimiteMb = Number(Configuracion);
  if (!Number.isInteger(LimiteMb) || LimiteMb < 1 || LimiteMb > 512) {
    LanzarError('RESPALDO_LIMITE_MB debe ser un entero entre 1 y 512.', 500, 'Configuracion');
  }
  return LimiteMb * 1024 * 1024;
};

const ObtenerClave = () => {
  const Configuracion = process.env.CLAVE_CIFRADO_RESPALDOS;
  if (typeof Configuracion !== 'string' || !Configuracion.trim()) {
    LanzarError('Configure CLAVE_CIFRADO_RESPALDOS con una clave Base64 de 32 bytes.', 500, 'Configuracion');
  }
  const Texto = Configuracion.trim();
  const Clave = Buffer.from(Texto, 'base64');
  if (Clave.length !== 32 || Clave.toString('base64') !== Texto) {
    LanzarError('CLAVE_CIFRADO_RESPALDOS debe ser una clave Base64 válida de 32 bytes.', 500, 'Configuracion');
  }
  return Clave;
};

const EjecutarConsulta = (Consulta, Opciones = {}) =>
  BaseDatos.query(Consulta, { type: QueryTypes.SELECT, ...Opciones });

const ObtenerTablasYColumnas = async (Esquemas, Transaccion) => {
  const Columnas = await EjecutarConsulta(`
    SELECT
      s.name AS Esquema,
      t.name AS Tabla,
      c.name AS Nombre,
      ty.name AS Tipo,
      c.max_length AS Longitud,
      c.precision AS Precision,
      c.scale AS Escala,
      c.is_nullable AS AdmiteNulo,
      c.is_identity AS EsIdentity,
      c.is_computed AS EsCalculada,
      c.generated_always_type AS Generada,
      pk.key_ordinal AS OrdenClavePrimaria,
      ic.seed_value AS SemillaIdentidad,
      ic.increment_value AS IncrementoIdentidad
    FROM sys.tables t
    INNER JOIN sys.schemas s ON s.schema_id = t.schema_id
    INNER JOIN sys.columns c ON c.object_id = t.object_id
    INNER JOIN sys.types ty ON ty.user_type_id = c.user_type_id
    LEFT JOIN sys.identity_columns ic
      ON ic.object_id = c.object_id AND ic.column_id = c.column_id
    LEFT JOIN (
      SELECT ix.object_id, ixcol.column_id, ixcol.key_ordinal
      FROM sys.indexes ix
      INNER JOIN sys.index_columns ixcol
        ON ixcol.object_id = ix.object_id AND ixcol.index_id = ix.index_id
      WHERE ix.is_primary_key = 1
    ) pk ON pk.object_id = c.object_id AND pk.column_id = c.column_id
    WHERE s.name IN (:Esquemas) AND t.is_ms_shipped = 0
    ORDER BY s.name, t.name, c.column_id;
  `, { replacements: { Esquemas }, transaction: Transaccion });

  const Tablas = new Map();
  for (const Columna of Columnas) {
    const Llave = `${Columna.Esquema}.${Columna.Tabla}`;
    if (!Tablas.has(Llave)) Tablas.set(Llave, {
      Esquema: Columna.Esquema,
      Tabla: Columna.Tabla,
      Columnas: [],
      ClavesPrimarias: [],
      ColumnasInsertables: []
    });

    const EsCalculada = EsVerdadero(Columna.EsCalculada);
    const Generada = Number(Columna.Generada) > 0;
    const EsVersionFila = ['timestamp', 'rowversion'].includes(Columna.Tipo.toLowerCase());
    const EsInsertable = !EsCalculada && !Generada && !EsVersionFila;
    const ColumnaNormalizada = {
      Nombre: Columna.Nombre,
      Tipo: Columna.Tipo,
      Longitud: Number(Columna.Longitud),
      Precision: Number(Columna.Precision),
      Escala: Number(Columna.Escala),
      AdmiteNulo: EsVerdadero(Columna.AdmiteNulo),
      EsIdentity: EsVerdadero(Columna.EsIdentity),
      EsCalculada,
      Generada: Number(Columna.Generada),
      OrdenClavePrimaria: Columna.OrdenClavePrimaria === null
        ? null
        : Number(Columna.OrdenClavePrimaria),
      SemillaIdentidad: Columna.SemillaIdentidad === null
        ? null
        : String(Columna.SemillaIdentidad),
      IncrementoIdentidad: Columna.IncrementoIdentidad === null
        ? null
        : String(Columna.IncrementoIdentidad),
      Insertable: EsInsertable
    };
    const Tabla = Tablas.get(Llave);
    Tabla.Columnas.push(ColumnaNormalizada);
    if (ColumnaNormalizada.OrdenClavePrimaria !== null) {
      Tabla.ClavesPrimarias.push(ColumnaNormalizada);
    }
    if (EsInsertable) Tabla.ColumnasInsertables.push(ColumnaNormalizada);
  }

  const Resultado = [...Tablas.values()];
  for (const Tabla of Resultado) {
    Tabla.ClavesPrimarias.sort((A, B) => A.OrdenClavePrimaria - B.OrdenClavePrimaria);
    if (!Tabla.ClavesPrimarias.length) {
      LanzarError(
        `No se puede respaldar ${Tabla.Esquema}.${Tabla.Tabla}: la tabla no tiene clave primaria.`,
        409
      );
    }
  }
  return Resultado;
};

const SerializarValor = (Valor, Columna) => {
  if (Valor === null || Valor === undefined) return null;
  if (typeof Valor === 'bigint') return Valor.toString();
  if (['binary', 'varbinary', 'image'].includes(Columna.Tipo.toLowerCase())) {
    if (!Buffer.isBuffer(Valor)) {
      LanzarError(`No se pudo serializar la columna binaria ${Columna.Nombre}.`, 500);
    }
    return Valor.toString('base64');
  }
  return Valor;
};

const DeserializarValor = (Valor, Columna) => {
  if (Valor === null) {
    if (!Columna.AdmiteNulo) {
      LanzarError(`El respaldo contiene un valor nulo inválido en ${Columna.Nombre}.`, 400);
    }
    return null;
  }
  if (['binary', 'varbinary', 'image'].includes(Columna.Tipo.toLowerCase())) {
    if (
      typeof Valor !== 'string' ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(Valor)
    ) {
      LanzarError(`El respaldo contiene datos binarios inválidos en ${Columna.Nombre}.`, 400);
    }
    return Buffer.from(Valor, 'base64');
  }
  if (typeof Valor === 'object') {
    LanzarError(`El respaldo contiene un valor no válido en ${Columna.Nombre}.`, 400);
  }
  return Valor;
};

const ObtenerRegistrosTabla = async (Tabla, Transaccion) => {
  const Columnas = Tabla.ColumnasInsertables
    .map(({ Nombre }) => CitarIdentificador(Nombre))
    .join(', ');
  const Orden = Tabla.ClavesPrimarias
    .map(({ Nombre }) => CitarIdentificador(Nombre))
    .join(', ');
  const Registros = [];
  const Hash = Crypto.createHash('sha256');

  for (let Offset = 0; ; Offset += TamanoPagina) {
    const Filas = await EjecutarConsulta(`
      SELECT ${Columnas}
      FROM ${CitarIdentificador(Tabla.Esquema)}.${CitarIdentificador(Tabla.Tabla)}
      ORDER BY ${Orden}
      OFFSET ${Offset} ROWS FETCH NEXT ${TamanoPagina} ROWS ONLY;
    `, { transaction: Transaccion });
    for (const Fila of Filas) {
      const Registro = Tabla.ColumnasInsertables.map((Columna) =>
        SerializarValor(Fila[Columna.Nombre], Columna));
      Hash.update(`${JSON.stringify(Registro)}\n`, 'utf8');
      Registros.push(Registro);
    }
    if (Filas.length < TamanoPagina) break;
  }
  return { Registros, Sha256: Hash.digest('hex') };
};

const ObtenerReferenciasImagenes = (Tablas) => {
  const Referencias = new Map();
  for (const Definicion of ReferenciasImagenes) {
    const Tabla = Tablas.find((Candidata) =>
      Candidata &&
      typeof Candidata.Esquema === 'string' &&
      typeof Candidata.Tabla === 'string' &&
      Candidata.Esquema.toLowerCase() === Definicion.Esquema.toLowerCase() &&
      Candidata.Tabla.toLowerCase() === Definicion.Tabla.toLowerCase());
    if (!Tabla) continue;
    if (!Array.isArray(Tabla.Columnas) || !Array.isArray(Tabla.Registros)) {
      LanzarError(`La tabla ${Definicion.Esquema}.${Definicion.Tabla} no tiene una estructura válida.`, 400);
    }

    const Columnas = Tabla.Columnas.filter((Columna) => Columna && Columna.Insertable);
    const IndiceRuta = Columnas.findIndex((Columna) =>
      typeof Columna.Nombre === 'string' &&
      Columna.Nombre.toLowerCase() === Definicion.Columna.toLowerCase());
    const IndiceEstado = Definicion.ColumnaEstado
      ? Columnas.findIndex((Columna) =>
        typeof Columna.Nombre === 'string' &&
        Columna.Nombre.toLowerCase() === Definicion.ColumnaEstado.toLowerCase())
      : -1;
    if (IndiceRuta < 0) continue;

    for (const Registro of Tabla.Registros) {
      if (!Array.isArray(Registro)) {
        LanzarError(`Un registro de ${Definicion.Tabla} no tiene un formato válido.`, 400);
      }
      const Ruta = Registro[IndiceRuta];
      if (Ruta === null || Ruta === undefined || Ruta === '') continue;
      if (typeof Ruta !== 'string') {
        LanzarError(`La ruta de imagen en ${Definicion.Tabla} no es texto.`, 409);
      }
      if (/^https?:\/\//i.test(Ruta)) continue;
      if (!EsRutaImagenAplicacion(Ruta)) {
        LanzarError(`La ruta "${Ruta}" no pertenece a una ubicación Firebase respaldable.`, 409);
      }

      const Requerida = Definicion.Requerida ||
        (IndiceEstado < 0 || Number(Registro[IndiceEstado]) === Definicion.EstadoActivo);
      const Existente = Referencias.get(Ruta);
      Referencias.set(Ruta, {
        Ruta,
        Requerida: Requerida || Boolean(Existente?.Requerida)
      });
    }
  }
  return [...Referencias.values()];
};

const ObtenerArchivosFirebase = async (Referencias, PaqueteBase, LimiteBytes) => {
  const Archivos = [];
  const ArchivosOmitidos = [];
  const Contenidos = [];
  for (const Referencia of Referencias) {
    const Imagen = await DescargarImagenAlmacenamiento(Referencia.Ruta);
    if (!Imagen) {
      if (Referencia.Requerida) {
        LanzarError(
          `No se encontró en Firebase la imagen activa "${Referencia.Ruta}"; no se creó un respaldo incompleto.`,
          409
        );
      }
      ArchivosOmitidos.push(Referencia.Ruta);
      continue;
    }
    if (!Buffer.isBuffer(Imagen.Contenido)) {
      LanzarError(`Firebase devolvió un archivo inválido para "${Referencia.Ruta}".`, 500);
    }
    const Extension = Referencia.Ruta.split('.').pop().toLowerCase();
    const TiposContenido = {
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      gif: 'image/gif',
      webp: 'image/webp'
    };
    const TipoContenido = Imagen.TipoContenido || TiposContenido[Extension];
    if (
      !Object.values(TiposContenido).includes(TipoContenido) ||
      !EsImagenValida({ buffer: Imagen.Contenido, mimetype: TipoContenido })
    ) {
      LanzarError(`Firebase no reportó un tipo de imagen compatible para "${Referencia.Ruta}".`, 409);
    }

    const Archivo = {
      Ruta: Referencia.Ruta,
      TipoContenido,
      TamanoBytes: Imagen.Contenido.length,
      Sha256: Crypto.createHash('sha256').update(Imagen.Contenido).digest('hex')
    };
    const Candidatos = [...Archivos, Archivo];
    const Metadatos = Buffer.byteLength(JSON.stringify({
      ...PaqueteBase,
      ArchivosFirebase: Candidatos,
      ArchivosFirebaseOmitidos: ArchivosOmitidos
    }), 'utf8');
    const TotalContenido = TamanoLongitudManifiesto + Metadatos +
      Contenidos.reduce((Total, Contenido) => Total + Contenido.length, 0) +
      Imagen.Contenido.length;
    if (TotalContenido > LimiteBytes) {
      LanzarError('El respaldo con imágenes supera RESPALDO_LIMITE_MB.', 413);
    }

    Archivos.push(Archivo);
    Contenidos.push(Imagen.Contenido);
  }

  const Paquete = {
    ...PaqueteBase,
    ArchivosFirebase: Archivos,
    ArchivosFirebaseOmitidos: ArchivosOmitidos
  };
  const Manifiesto = Buffer.from(JSON.stringify(Paquete), 'utf8');
  const LongitudManifiesto = Buffer.alloc(TamanoLongitudManifiesto);
  LongitudManifiesto.writeUInt32BE(Manifiesto.length, 0);
  const Contenido = Buffer.concat([LongitudManifiesto, Manifiesto, ...Contenidos]);
  if (Contenido.length > LimiteBytes) {
    LanzarError('El respaldo con imágenes supera RESPALDO_LIMITE_MB.', 413);
  }
  return { Paquete, Contenido };
};

const CifrarContenido = (Contenido, Clave, FirmaRespaldo) => {
  const VectorInicializacion = Crypto.randomBytes(TamanoVectorInicializacion);
  const Cifrador = Crypto.createCipheriv('aes-256-gcm', Clave, VectorInicializacion);
  const Comprimido = Zlib.gzipSync(Contenido);
  const Cifrado = Buffer.concat([Cifrador.update(Comprimido), Cifrador.final()]);
  return Buffer.concat([
    FirmaRespaldo,
    VectorInicializacion,
    Cifrador.getAuthTag(),
    Cifrado
  ]);
};

const DescifrarContenido = (Archivo, Clave, LimiteBytes) => {
  const Firma = Buffer.isBuffer(Archivo) ? Archivo.subarray(0, 8) : Buffer.alloc(0);
  const Version = Firma.equals(FirmaRespaldoSoloDatos)
    ? VersionRespaldoSoloDatos
    : Firma.equals(FirmaRespaldoConImagenes)
      ? VersionRespaldo
      : null;
  if (
    !Buffer.isBuffer(Archivo) ||
    Archivo.length <= 8 + TamanoVectorInicializacion + TamanoEtiquetaAutenticacion ||
    Version === null
  ) {
    LanzarError('El archivo no es un respaldo válido de Quality Assurance.', 400);
  }

  try {
    const InicioVector = 8;
    const InicioEtiqueta = InicioVector + TamanoVectorInicializacion;
    const InicioCifrado = InicioEtiqueta + TamanoEtiquetaAutenticacion;
    const Descifrador = Crypto.createDecipheriv(
      'aes-256-gcm',
      Clave,
      Archivo.subarray(InicioVector, InicioEtiqueta)
    );
    Descifrador.setAuthTag(Archivo.subarray(InicioEtiqueta, InicioCifrado));
    const Comprimido = Buffer.concat([
      Descifrador.update(Archivo.subarray(InicioCifrado)),
      Descifrador.final()
    ]);
    return {
      Version,
      Contenido: Zlib.gunzipSync(Comprimido, { maxOutputLength: LimiteBytes })
    };
  } catch (Error) {
    if (Error.code === 'ERR_BUFFER_TOO_LARGE') {
      LanzarError('El contenido descomprimido supera RESPALDO_LIMITE_MB.', 413);
    }
    LanzarError('No se pudo validar o descifrar el respaldo.', 400);
  }
};

const ValidarPaquete = (Archivo, Esquemas, LimiteBytes) => {
  if (!Buffer.isBuffer(Archivo) || Archivo.length > LimiteBytes + 128) {
    LanzarError('El archivo supera el límite configurado para respaldos.', 413);
  }
  const { Version, Contenido } = DescifrarContenido(Archivo, ObtenerClave(), LimiteBytes);
  let Paquete;
  let ArchivosFirebase = new Map();
  let ArchivosOmitidos = [];
  if (Version === VersionRespaldoSoloDatos) {
    try {
      Paquete = JSON.parse(Contenido.toString('utf8'));
    } catch (Error) {
      LanzarError('El contenido del respaldo no es JSON válido.', 400);
    }
  } else {
    if (Contenido.length < TamanoLongitudManifiesto) {
      LanzarError('El respaldo no contiene un manifiesto de imágenes válido.', 400);
    }
    const LongitudManifiesto = Contenido.readUInt32BE(0);
    const InicioManifiesto = TamanoLongitudManifiesto;
    const FinManifiesto = InicioManifiesto + LongitudManifiesto;
    if (LongitudManifiesto === 0 || FinManifiesto > Contenido.length) {
      LanzarError('El manifiesto del respaldo está incompleto.', 400);
    }
    try {
      Paquete = JSON.parse(Contenido.toString('utf8', InicioManifiesto, FinManifiesto));
    } catch (Error) {
      LanzarError('El manifiesto del respaldo no es JSON válido.', 400);
    }

    if (
      !Paquete ||
      typeof Paquete !== 'object' ||
      !Array.isArray(Paquete.ArchivosFirebase) ||
      !Array.isArray(Paquete.ArchivosFirebaseOmitidos)
    ) {
      LanzarError('El manifiesto de imágenes no tiene una estructura válida.', 400);
    }
    let OffsetArchivo = FinManifiesto;
    for (const ArchivoFirebase of Paquete.ArchivosFirebase) {
      if (
        !ArchivoFirebase ||
        typeof ArchivoFirebase.Ruta !== 'string' ||
        !EsRutaImagenAplicacion(ArchivoFirebase.Ruta) ||
        !['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(ArchivoFirebase.TipoContenido) ||
        !Number.isInteger(ArchivoFirebase.TamanoBytes) ||
        ArchivoFirebase.TamanoBytes <= 0 ||
        !/^[a-f0-9]{64}$/i.test(ArchivoFirebase.Sha256) ||
        ArchivosFirebase.has(ArchivoFirebase.Ruta) ||
        OffsetArchivo + ArchivoFirebase.TamanoBytes > Contenido.length
      ) {
        LanzarError('El manifiesto contiene una imagen inválida o incompleta.', 400);
      }
      const DatosImagen = Contenido.subarray(OffsetArchivo, OffsetArchivo + ArchivoFirebase.TamanoBytes);
      const Hash = Crypto.createHash('sha256').update(DatosImagen).digest('hex');
      if (Hash !== ArchivoFirebase.Sha256.toLowerCase()) {
        LanzarError(`La imagen "${ArchivoFirebase.Ruta}" no coincide con su hash SHA-256.`, 400);
      }
      ArchivosFirebase.set(ArchivoFirebase.Ruta, {
        ...ArchivoFirebase,
        Contenido: DatosImagen
      });
      OffsetArchivo += ArchivoFirebase.TamanoBytes;
    }
    if (OffsetArchivo !== Contenido.length) {
      LanzarError('El respaldo contiene datos binarios adicionales no declarados.', 400);
    }
    ArchivosOmitidos = Paquete.ArchivosFirebaseOmitidos;
  }

  if (
    !Paquete ||
    Paquete.Formato !== FormatoRespaldo ||
    Paquete.Version !== Version ||
    !Array.isArray(Paquete.Esquemas) ||
    !Array.isArray(Paquete.Tablas)
  ) {
    LanzarError('El formato o la versión del respaldo no son compatibles.', 400);
  }
  if (Version === VersionRespaldo) {
    const Referencias = ObtenerReferenciasImagenes(Paquete.Tablas);
    const RutasReferidas = new Map(Referencias.map((Referencia) => [Referencia.Ruta, Referencia]));
    const RutasIncluidas = new Set(ArchivosFirebase.keys());
    const RutasOmitidas = new Set(ArchivosOmitidos);
    if (
      RutasOmitidas.size !== ArchivosOmitidos.length ||
      [...RutasOmitidas].some((Ruta) => !RutasReferidas.has(Ruta) || RutasReferidas.get(Ruta).Requerida) ||
      [...RutasReferidas.values()].some((Referencia) =>
        !RutasIncluidas.has(Referencia.Ruta) && !RutasOmitidas.has(Referencia.Ruta)) ||
      [...RutasIncluidas].some((Ruta) => !RutasReferidas.has(Ruta))
    ) {
      LanzarError('Las imágenes del respaldo no coinciden con las rutas guardadas en SQL.', 400);
    }
  }
  const EsquemasPaquete = [...Paquete.Esquemas].sort();
  const EsquemasActuales = [...Esquemas].sort();
  if (JSON.stringify(EsquemasPaquete) !== JSON.stringify(EsquemasActuales)) {
    LanzarError('El respaldo corresponde a esquemas diferentes de ESQUEMAS_TABLAS.', 409);
  }
  return { Paquete, ArchivosFirebase, ArchivosOmitidos, Version };
};

const ValidarContenidoTablas = (Paquete, TablasActuales) => {
  if (Paquete.Tablas.length !== TablasActuales.length) {
    LanzarError('Las tablas del respaldo no coinciden con la estructura actual.', 409);
  }

  const TablasPaquete = new Map();
  for (const Tabla of Paquete.Tablas) {
    const Llave = `${Tabla.Esquema}.${Tabla.Tabla}`;
    if (TablasPaquete.has(Llave)) {
      LanzarError('El respaldo contiene tablas duplicadas.', 400);
    }
    TablasPaquete.set(Llave, Tabla);
  }

  for (const Actual of TablasActuales) {
    const Llave = `${Actual.Esquema}.${Actual.Tabla}`;
    const Respaldo = TablasPaquete.get(Llave);
    if (!Respaldo || JSON.stringify(Respaldo.Columnas) !== JSON.stringify(Actual.Columnas)) {
      LanzarError(`La estructura de ${Llave} no coincide con la del respaldo.`, 409);
    }
    if (!Array.isArray(Respaldo.Registros) || !Number.isInteger(Respaldo.TotalRegistros)) {
      LanzarError(`Los registros de ${Llave} no tienen un formato válido.`, 400);
    }
    if (Respaldo.Registros.length !== Respaldo.TotalRegistros) {
      LanzarError(`El conteo de registros de ${Llave} no coincide con el manifiesto.`, 400);
    }

    const Hash = Crypto.createHash('sha256');
    for (const Registro of Respaldo.Registros) {
      if (!Array.isArray(Registro) || Registro.length !== Actual.ColumnasInsertables.length) {
        LanzarError(`Un registro de ${Llave} no coincide con sus columnas.`, 400);
      }
      Actual.ColumnasInsertables.forEach((Columna, Indice) => {
        DeserializarValor(Registro[Indice], Columna);
      });
      Hash.update(`${JSON.stringify(Registro)}\n`, 'utf8');
    }
    if (Hash.digest('hex') !== Respaldo.Sha256) {
      LanzarError(`La verificación de integridad falló para ${Llave}.`, 400);
    }
  }
};

const ObtenerRestricciones = (Esquemas, Transaccion) => EjecutarConsulta(`
  SELECT s.name AS Esquema, t.name AS Tabla, fk.name AS Restriccion,
         fk.is_disabled AS Deshabilitada, fk.is_not_trusted AS NoConfiable
  FROM sys.foreign_keys fk
  INNER JOIN sys.tables t ON t.object_id = fk.parent_object_id
  INNER JOIN sys.schemas s ON s.schema_id = t.schema_id
  WHERE s.name IN (:Esquemas)
  UNION ALL
  SELECT s.name AS Esquema, t.name AS Tabla, cc.name AS Restriccion,
         cc.is_disabled AS Deshabilitada, cc.is_not_trusted AS NoConfiable
  FROM sys.check_constraints cc
  INNER JOIN sys.tables t ON t.object_id = cc.parent_object_id
  INNER JOIN sys.schemas s ON s.schema_id = t.schema_id
  WHERE s.name IN (:Esquemas);
`, { replacements: { Esquemas }, transaction: Transaccion });

const ValidarReferenciasExternas = async (Esquemas, Transaccion) => {
  const Referencias = await EjecutarConsulta(`
    SELECT TOP (1) esquemaPadre.name AS EsquemaPadre, tablaPadre.name AS TablaPadre,
           esquemaReferenciado.name AS EsquemaReferenciado,
           tablaReferenciada.name AS TablaReferenciada
    FROM sys.foreign_keys fk
    INNER JOIN sys.tables tablaPadre ON tablaPadre.object_id = fk.parent_object_id
    INNER JOIN sys.schemas esquemaPadre ON esquemaPadre.schema_id = tablaPadre.schema_id
    INNER JOIN sys.tables tablaReferenciada ON tablaReferenciada.object_id = fk.referenced_object_id
    INNER JOIN sys.schemas esquemaReferenciado ON esquemaReferenciado.schema_id = tablaReferenciada.schema_id
    WHERE esquemaReferenciado.name IN (:Esquemas)
      AND esquemaPadre.name NOT IN (:Esquemas);
  `, { replacements: { Esquemas }, transaction: Transaccion });

  if (Referencias.length) {
    const Referencia = Referencias[0];
    LanzarError(
      `No se puede restaurar: ${Referencia.EsquemaPadre}.${Referencia.TablaPadre} ` +
      `tiene una clave foránea hacia ${Referencia.EsquemaReferenciado}.${Referencia.TablaReferenciada}, ` +
      'fuera de ESQUEMAS_TABLAS.',
      409
    );
  }
};

const ValidarEstadoRestricciones = (Restricciones) => {
  const NoDisponibles = Restricciones.find((Restriccion) =>
    EsVerdadero(Restriccion.Deshabilitada) || EsVerdadero(Restriccion.NoConfiable));
  if (NoDisponibles) {
    LanzarError(
      `No se puede restaurar mientras la restricción ${NoDisponibles.Restriccion} ` +
      'esté deshabilitada o no confiable.',
      409
    );
  }
};

const DeserializarRegistro = (Registro, Columnas) => Object.fromEntries(
  Columnas.map((Columna, Indice) => [
    Columna.Nombre,
    DeserializarValor(Registro[Indice], Columna)
  ])
);

const InsertarRegistros = async (Tabla, PaqueteTabla, Transaccion) => {
  const Columnas = Tabla.ColumnasInsertables;
  const NombreTabla =
    `${CitarIdentificador(Tabla.Esquema)}.${CitarIdentificador(Tabla.Tabla)}`;
  const ColumnasSql = Columnas.map(({ Nombre }) => CitarIdentificador(Nombre)).join(', ');
  const TieneIdentity = Columnas.some((Columna) => Columna.EsIdentity);

  if (!Columnas.length) {
    for (const Registro of PaqueteTabla.Registros) {
      await BaseDatos.query(`INSERT INTO ${NombreTabla} DEFAULT VALUES;`, {
        transaction: Transaccion
      });
    }
    return;
  }

  const MaximoFilasPorConsulta = Math.max(
    1,
    Math.min(100, Math.floor(MaximoParametrosSqlServer / Columnas.length))
  );
  for (let Inicio = 0; Inicio < PaqueteTabla.Registros.length; Inicio += MaximoFilasPorConsulta) {
    const Lote = PaqueteTabla.Registros.slice(Inicio, Inicio + MaximoFilasPorConsulta);
    const Replacements = {};
    const ValoresSql = Lote.map((Registro, IndiceFila) => {
      const Valores = DeserializarRegistro(Registro, Columnas);
      const Marcadores = Columnas.map((Columna, IndiceColumna) => {
        const Marcador = `Valor_${IndiceFila}_${IndiceColumna}`;
        Replacements[Marcador] = Valores[Columna.Nombre];
        return `:${Marcador}`;
      });
      return `(${Marcadores.join(', ')})`;
    });
    const Insercion = `INSERT INTO ${NombreTabla} (${ColumnasSql}) VALUES ${ValoresSql.join(', ')};`;
    const Consulta = TieneIdentity
      ? `SET IDENTITY_INSERT ${NombreTabla} ON;
        BEGIN TRY
          ${Insercion}
        END TRY
        BEGIN CATCH
          SET IDENTITY_INSERT ${NombreTabla} OFF;
          THROW;
        END CATCH;
        SET IDENTITY_INSERT ${NombreTabla} OFF;`
      : Insercion;
    await BaseDatos.query(Consulta, {
      replacements: Replacements,
      transaction: Transaccion
    });
  }
};

const ReiniciarIdentidad = async (Tabla, PaqueteTabla, Transaccion) => {
  const Identidad = Tabla.Columnas.find((Columna) => Columna.EsIdentity);
  if (!Identidad) return;

  const NombreTabla =
    `${CitarIdentificador(Tabla.Esquema)}.${CitarIdentificador(Tabla.Tabla)}`;
  const Resultado = await EjecutarConsulta(
    `SELECT MAX(${CitarIdentificador(Identidad.Nombre)}) AS Maximo FROM ${NombreTabla};`,
    { transaction: Transaccion }
  );
  let Reseed;
  if (PaqueteTabla.TotalRegistros > 0) {
    Reseed = String(Resultado[0]?.Maximo);
    if (!/^-?\d+$/.test(Reseed)) {
      LanzarError(`No se pudo determinar el valor de identidad para ${NombreTabla}.`, 500);
    }
  } else {
    Reseed = String(BigInt(Identidad.SemillaIdentidad) - BigInt(Identidad.IncrementoIdentidad));
  }
  const NombreEscapado = NombreTabla.replace(/'/g, "''");
  await BaseDatos.query(
    `DBCC CHECKIDENT (N'${NombreEscapado}', RESEED, ${Reseed}) WITH NO_INFOMSGS;`,
    { transaction: Transaccion }
  );
};

const CrearRespaldo = async () => {
  const Esquemas = ObtenerEsquemasConfigurados();
  const LimiteBytes = ObtenerLimiteBytes();
  const Clave = ObtenerClave();
  const Transaccion = await BaseDatos.transaction({
    isolationLevel: Transaction.ISOLATION_LEVELS.REPEATABLE_READ
  });

  try {
    const Bloqueo = await BaseDatos.query(`
      DECLARE @ResultadoBloqueo INT;
      EXEC @ResultadoBloqueo = sys.sp_getapplock
        @Resource = N'QualityAssurance.MantenimientoBaseDatos',
        @LockMode = 'Exclusive',
        @LockOwner = 'Transaction',
        @LockTimeout = 0;
      SELECT @ResultadoBloqueo AS ResultadoBloqueo;
    `, { type: QueryTypes.SELECT, transaction: Transaccion });
    if (!Bloqueo.length || Bloqueo[0].ResultadoBloqueo < 0) {
      LanzarError('Ya hay una operación de mantenimiento de base de datos en curso.', 409);
    }

    const EsquemasExistentes = await EjecutarConsulta(`
      SELECT name AS Nombre FROM sys.schemas WHERE name IN (:Esquemas);
    `, { replacements: { Esquemas }, transaction: Transaccion });
    const Existentes = new Set(EsquemasExistentes.map(({ Nombre }) => Nombre.toLowerCase()));
    if (Esquemas.some((Esquema) => !Existentes.has(Esquema.toLowerCase()))) {
      LanzarError('Uno o más esquemas configurados no existen en la base de datos.', 409);
    }

    const Tablas = await ObtenerTablasYColumnas(Esquemas, Transaccion);
    if (!Tablas.length) LanzarError('No hay tablas para respaldar en los esquemas configurados.', 404);
    const ContenidoTablas = [];
    for (const Tabla of Tablas) {
      const { Registros, Sha256 } = await ObtenerRegistrosTabla(Tabla, Transaccion);
      ContenidoTablas.push({
        Esquema: Tabla.Esquema,
        Tabla: Tabla.Tabla,
        Columnas: Tabla.Columnas,
        TotalRegistros: Registros.length,
        Sha256,
        Registros
      });
    }

    const PaqueteBase = {
      Formato: FormatoRespaldo,
      Version: VersionRespaldo,
      FechaCreacion: new Date().toISOString(),
      Esquemas,
      Tablas: ContenidoTablas
    };
    const Referencias = ObtenerReferenciasImagenes(ContenidoTablas);
    const { Contenido } = await ObtenerArchivosFirebase(Referencias, PaqueteBase, LimiteBytes);
    const Archivo = CifrarContenido(Contenido, Clave, FirmaRespaldoConImagenes);
    if (Archivo.length > LimiteBytes + 128) {
      LanzarError('El respaldo cifrado supera RESPALDO_LIMITE_MB.', 413);
    }
    await Transaccion.commit();
    return {
      Archivo,
      NombreArchivo: `QualityAssurance-respaldo-${new Date().toISOString().replace(/[:.]/g, '-')}.qabackup`,
      TablasRespaldadas: ContenidoTablas.length,
      RegistrosRespaldados: ContenidoTablas.reduce((Total, Tabla) => Total + Tabla.TotalRegistros, 0)
    };
  } catch (Error) {
    if (!Transaccion.finished) await Transaccion.rollback();
    throw Error;
  }
};

const RestaurarRespaldo = async (Archivo, Confirmacion) => {
  if (Confirmacion !== ConfirmacionRestauracion) {
    LanzarError(`Debe confirmar la operación enviando "${ConfirmacionRestauracion}".`, 400);
  }
  const Esquemas = ObtenerEsquemasConfigurados();
  const LimiteBytes = ObtenerLimiteBytes();
  const { Paquete, ArchivosFirebase, Version } = ValidarPaquete(Archivo, Esquemas, LimiteBytes);
  const Transaccion = await BaseDatos.transaction();
  let EstadoReemplazoImagenes;
  let Resultado;

  try {
    const Bloqueo = await BaseDatos.query(`
      DECLARE @ResultadoBloqueo INT;
      EXEC @ResultadoBloqueo = sys.sp_getapplock
        @Resource = N'QualityAssurance.MantenimientoBaseDatos',
        @LockMode = 'Exclusive',
        @LockOwner = 'Transaction',
        @LockTimeout = 0;
      SELECT @ResultadoBloqueo AS ResultadoBloqueo;
    `, { type: QueryTypes.SELECT, transaction: Transaccion });
    if (!Bloqueo.length || Bloqueo[0].ResultadoBloqueo < 0) {
      LanzarError('Ya hay una operación de mantenimiento de base de datos en curso.', 409);
    }

    const EsquemasExistentes = await EjecutarConsulta(`
      SELECT name AS Nombre FROM sys.schemas WHERE name IN (:Esquemas);
    `, { replacements: { Esquemas }, transaction: Transaccion });
    const Existentes = new Set(EsquemasExistentes.map(({ Nombre }) => Nombre.toLowerCase()));
    if (Esquemas.some((Esquema) => !Existentes.has(Esquema.toLowerCase()))) {
      LanzarError('No existen todos los esquemas configurados; el respaldo solo restaura datos.', 409);
    }

    const Tablas = await ObtenerTablasYColumnas(Esquemas, Transaccion);
    ValidarContenidoTablas(Paquete, Tablas);
    await ValidarReferenciasExternas(Esquemas, Transaccion);
    const Restricciones = await ObtenerRestricciones(Esquemas, Transaccion);
    ValidarEstadoRestricciones(Restricciones);

    if (Version === VersionRespaldo) {
      EstadoReemplazoImagenes = await PrepararReemplazoImagenesAplicacion(ArchivosFirebase);
      await AplicarReemplazoImagenesAplicacion(EstadoReemplazoImagenes);
    }

    for (const Restriccion of Restricciones) {
      await BaseDatos.query(
        `ALTER TABLE ${CitarIdentificador(Restriccion.Esquema)}.${CitarIdentificador(Restriccion.Tabla)} ` +
        `NOCHECK CONSTRAINT ${CitarIdentificador(Restriccion.Restriccion)};`,
        { transaction: Transaccion }
      );
    }
    for (const Tabla of Tablas) {
      await BaseDatos.query(
        `DELETE FROM ${CitarIdentificador(Tabla.Esquema)}.${CitarIdentificador(Tabla.Tabla)};`,
        { transaction: Transaccion }
      );
    }

    const TablasRespaldo = new Map(Paquete.Tablas.map((Tabla) => [
      `${Tabla.Esquema}.${Tabla.Tabla}`,
      Tabla
    ]));
    for (const Tabla of Tablas) {
      const DatosTabla = TablasRespaldo.get(`${Tabla.Esquema}.${Tabla.Tabla}`);
      await InsertarRegistros(Tabla, DatosTabla, Transaccion);
      await ReiniciarIdentidad(Tabla, DatosTabla, Transaccion);
    }

    for (const Restriccion of Restricciones) {
      await BaseDatos.query(
        `ALTER TABLE ${CitarIdentificador(Restriccion.Esquema)}.${CitarIdentificador(Restriccion.Tabla)} ` +
        `WITH CHECK CHECK CONSTRAINT ${CitarIdentificador(Restriccion.Restriccion)};`,
        { transaction: Transaccion }
      );
    }

    await Transaccion.commit();
    Resultado = {
      Esquemas,
      TablasRestauradas: Tablas.length,
      RegistrosRestaurados: Paquete.Tablas.reduce((Total, Tabla) => Total + Tabla.TotalRegistros, 0),
      VersionRespaldo: Version,
      ImagenesIncluidasEnRespaldo: Version === VersionRespaldo,
      ImagenesRestauradas: ArchivosFirebase.size,
      ImagenesOmitidas: Version === VersionRespaldo ? Paquete.ArchivosFirebaseOmitidos.length : 0
    };
  } catch (Error) {
    if (!Transaccion.finished) await Transaccion.rollback();
    if (EstadoReemplazoImagenes?.Aplicado) {
      try {
        await RevertirReemplazoImagenesAplicacion(EstadoReemplazoImagenes);
      } catch (ErrorReversion) {
        Error.message += ' También falló la recuperación de las imágenes previas en Firebase.';
        Error.innerError = ErrorReversion;
      }
    }
    if (EstadoReemplazoImagenes) {
      try {
        await EliminarArchivosTemporalesRestauracion(EstadoReemplazoImagenes.Token);
      } catch (ErrorLimpieza) {
        Error.message += ' También falló la limpieza del respaldo temporal de Firebase.';
        Error.innerError = ErrorLimpieza;
      }
    }
    throw Error;
  }

  if (EstadoReemplazoImagenes) {
    try {
      await EliminarArchivosTemporalesRestauracion(EstadoReemplazoImagenes.Token);
    } catch (ErrorLimpieza) {
      const ErrorParcial = new Error(
        'SQL y Firebase se restauraron, pero quedaron archivos temporales en Firebase que requieren limpieza.'
      );
      ErrorParcial.statusCode = 500;
      ErrorParcial.tipo = 'Error';
      ErrorParcial.esControlado = true;
      ErrorParcial.innerError = ErrorLimpieza;
      throw ErrorParcial;
    }
  }
  return Resultado;
};

module.exports = {
  CrearRespaldo,
  RestaurarRespaldo,
  ObtenerLimiteBytes,
  ConfirmacionRestauracion,
  HerramientasInternas: {
    ObtenerClave,
    ObtenerTablasYColumnas,
    SerializarValor,
    DeserializarValor,
    ObtenerRegistrosTabla,
    InsertarRegistros
  }
};
