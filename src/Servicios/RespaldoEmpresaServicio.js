const Crypto = require('crypto');
const Zlib = require('zlib');
const { randomUUID } = require('crypto');
const BaseDatos = require('../BaseDatos/ConexionBaseDatos');
const { QueryTypes, Transaction } = require('sequelize');
const { LanzarError } = require('../Utilidades/ErrorServicios');
const {
  CitarIdentificador,
  ObtenerEsquemasConfigurados
} = require('./MantenimientoBaseDatosServicio');
const RespaldoBaseDatos = require('./RespaldoBaseDatosServicio');
const {
  DescargarImagenAlmacenamiento,
  GuardarImagenAlmacenamientoEnRuta,
  EsImagenValida,
  ListarImagenesEmpresaAlmacenamiento,
  EliminarImagenesAplicacionAlmacenamiento,
  PrepararRespaldoTemporalImagenes,
  RestaurarRespaldoTemporalImagenes,
  EliminarArchivosTemporalesRestauracion,
  EsRutaImagenAplicacion
} = require('./SubirImagenServicio');

const Herramientas = RespaldoBaseDatos.HerramientasInternas;
const FormatoRespaldoEmpresa = 'QualityAssurance-Empresa';
const VersionRespaldoEmpresa = 1;
const FirmaRespaldoEmpresa = Buffer.from('QACOMP01');
const TamanoVectorInicializacion = 12;
const TamanoEtiquetaAutenticacion = 16;
const TamanoLongitudManifiesto = 4;
const TamanoPagina = 200;
const TamanoLoteParametros = 500;
const ConfirmacionRestauracionEmpresa = 'RESTAURAR_RESPALDO_EMPRESA';
const ConfirmacionEliminarEmpresa = 'ELIMINAR_DATOS_EMPRESA';
const EsVerdadero = (Valor) => Valor === true || Valor === 1 || Valor === '1';
const PrefijosCodigoExterno = new Map([
  ['qa.carpeta', 'CRP'],
  ['qa.casoprueba', 'CP'],
  ['qa.ejecucionprueba', 'EJP'],
  ['qa.incidencia', 'INC']
]);

const EjecutarConsulta = (Consulta, Opciones = {}) =>
  BaseDatos.query(Consulta, { type: QueryTypes.SELECT, ...Opciones });

const ClaveTabla = (Esquema, Tabla) => `${Esquema.toLowerCase()}.${Tabla.toLowerCase()}`;
const ObtenerColumna = (Tabla, Nombre) => Tabla.ColumnasInsertables.find(
  (Columna) => Columna.Nombre.toLowerCase() === Nombre.toLowerCase()
);
const ObtenerIndiceColumna = (Tabla, Nombre) => Tabla.ColumnasInsertables.findIndex(
  (Columna) => Columna.Nombre.toLowerCase() === Nombre.toLowerCase()
);
const ObtenerClaveRegistro = (Registro, Tabla) => JSON.stringify(
  Tabla.ClavesPrimarias.map((Columna) => {
    const Indice = ObtenerIndiceColumna(Tabla, Columna.Nombre);
    if (Indice < 0) {
      LanzarError(`No se puede procesar ${Tabla.Esquema}.${Tabla.Tabla}: su clave primaria no es insertable.`, 409);
    }
    return Registro[Indice];
  })
);

const AdquirirBloqueo = async (Transaccion) => {
  const Resultado = await EjecutarConsulta(`
    DECLARE @ResultadoBloqueo INT;
    EXEC @ResultadoBloqueo = sys.sp_getapplock
      @Resource = N'QualityAssurance.MantenimientoBaseDatos',
      @LockMode = 'Exclusive',
      @LockOwner = 'Transaction',
      @LockTimeout = 0;
    SELECT @ResultadoBloqueo AS ResultadoBloqueo;
  `, { transaction: Transaccion });

  if (!Resultado.length || Number(Resultado[0].ResultadoBloqueo) < 0) {
    LanzarError('Ya hay una operación de mantenimiento de base de datos en curso.', 409);
  }
};

const EjecutarEnTransaccion = async (Funcion) => {
  const Transaccion = await BaseDatos.transaction({
    isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE
  });
  try {
    await AdquirirBloqueo(Transaccion);
    const Resultado = await Funcion(Transaccion);
    await Transaccion.commit();
    return Resultado;
  } catch (Error) {
    if (!Transaccion.finished) await Transaccion.rollback();
    throw Error;
  }
};

const ObtenerEsquemasEmpresa = () => {
  const Esquemas = ObtenerEsquemasConfigurados();
  const EsquemasNormalizados = new Set(Esquemas.map((Esquema) => Esquema.toLowerCase()));
  if (!EsquemasNormalizados.has('ad') || !EsquemasNormalizados.has('qa')) {
    LanzarError('ESQUEMAS_TABLAS debe incluir Ad y Qa para operar con respaldos por empresa.', 500, 'Configuracion');
  }
  return Esquemas;
};

const ObtenerRelaciones = async (Transaccion) => {
  const Filas = await EjecutarConsulta(`
    SELECT
      fk.name AS Restriccion,
      fk.is_disabled AS Deshabilitada,
      fk.is_not_trusted AS NoConfiable,
      esquemaHija.name AS EsquemaHija,
      tablaHija.name AS TablaHija,
      columnaHija.name AS ColumnaHija,
      esquemaPadre.name AS EsquemaPadre,
      tablaPadre.name AS TablaPadre,
      columnaPadre.name AS ColumnaPadre,
      fkc.constraint_column_id AS OrdenColumna
    FROM sys.foreign_key_columns fkc
    INNER JOIN sys.foreign_keys fk ON fk.object_id = fkc.constraint_object_id
    INNER JOIN sys.tables tablaHija ON tablaHija.object_id = fkc.parent_object_id
    INNER JOIN sys.schemas esquemaHija ON esquemaHija.schema_id = tablaHija.schema_id
    INNER JOIN sys.columns columnaHija
      ON columnaHija.object_id = fkc.parent_object_id
      AND columnaHija.column_id = fkc.parent_column_id
    INNER JOIN sys.tables tablaPadre ON tablaPadre.object_id = fkc.referenced_object_id
    INNER JOIN sys.schemas esquemaPadre ON esquemaPadre.schema_id = tablaPadre.schema_id
    INNER JOIN sys.columns columnaPadre
      ON columnaPadre.object_id = fkc.referenced_object_id
      AND columnaPadre.column_id = fkc.referenced_column_id
    ORDER BY fk.object_id, fkc.constraint_column_id;
  `, { transaction: Transaccion });

  const Relaciones = new Map();
  for (const Fila of Filas) {
    const Llave = `${Fila.EsquemaHija}.${Fila.TablaHija}.${Fila.Restriccion}`.toLowerCase();
    if (!Relaciones.has(Llave)) {
      Relaciones.set(Llave, {
        Restriccion: Fila.Restriccion,
        Deshabilitada: Fila.Deshabilitada,
        NoConfiable: Fila.NoConfiable,
        EsquemaHija: Fila.EsquemaHija,
        TablaHija: Fila.TablaHija,
        EsquemaPadre: Fila.EsquemaPadre,
        TablaPadre: Fila.TablaPadre,
        ColumnasHija: [],
        ColumnasPadre: []
      });
    }
    const Relacion = Relaciones.get(Llave);
    Relacion.ColumnasHija.push(Fila.ColumnaHija);
    Relacion.ColumnasPadre.push(Fila.ColumnaPadre);
  }
  return [...Relaciones.values()];
};

const SerializarRelaciones = (Relaciones, Esquemas) => Relaciones
  .filter((Relacion) => Esquemas.some((Esquema) =>
    Esquema.toLowerCase() === Relacion.EsquemaHija.toLowerCase()))
  .map((Relacion) => ({
    Restriccion: Relacion.Restriccion,
    EsquemaHija: Relacion.EsquemaHija,
    TablaHija: Relacion.TablaHija,
    EsquemaPadre: Relacion.EsquemaPadre,
    TablaPadre: Relacion.TablaPadre,
    ColumnasHija: Relacion.ColumnasHija,
    ColumnasPadre: Relacion.ColumnasPadre
  }))
  .sort((A, B) => `${A.EsquemaHija}.${A.TablaHija}.${A.Restriccion}`.localeCompare(
    `${B.EsquemaHija}.${B.TablaHija}.${B.Restriccion}`
  ));

const ObtenerTabla = (Tablas, Esquema, Tabla) =>
  Tablas.get(ClaveTabla(Esquema, Tabla));

const ConsultarFilasPorTuplas = async (
  TablaHija,
  ColumnasHija,
  Tuplas,
  Transaccion
) => {
  if (!Tuplas.length) return [];
  const ColumnasSql = TablaHija.ColumnasInsertables
    .map(({ Nombre }) => CitarIdentificador(Nombre))
    .join(', ');
  const Filas = [];
  const TuplasPorConsulta = Math.max(1, Math.floor(1800 / ColumnasHija.length));
  for (let Inicio = 0; Inicio < Tuplas.length; Inicio += TuplasPorConsulta) {
    const Lote = Tuplas.slice(Inicio, Inicio + TuplasPorConsulta);
    const Replacements = {};
    const Condiciones = Lote.map((Tupla, IndiceTupla) => {
      const Partes = Tupla.map((Valor, IndiceColumna) => {
        const Marcador = `Valor_${IndiceTupla}_${IndiceColumna}`;
        const Columna = ObtenerColumna(TablaHija, ColumnasHija[IndiceColumna]);
        if (!Columna) {
          LanzarError(
            `La relación hacia ${TablaHija.Esquema}.${TablaHija.Tabla} usa una columna no insertable.`,
            409
          );
        }
        Replacements[Marcador] = Herramientas.DeserializarValor(Valor, Columna);
        return `${CitarIdentificador(ColumnasHija[IndiceColumna])} = :${Marcador}`;
      });
      return `(${Partes.join(' AND ')})`;
    });
    const Resultado = await EjecutarConsulta(`
      SELECT ${ColumnasSql}
      FROM ${CitarIdentificador(TablaHija.Esquema)}.${CitarIdentificador(TablaHija.Tabla)}
      WHERE ${Condiciones.join(' OR ')}
    `, { replacements: Replacements, transaction: Transaccion });
    Filas.push(...Resultado.map((Fila) => TablaHija.ColumnasInsertables.map((Columna) =>
      Herramientas.SerializarValor(Fila[Columna.Nombre], Columna))));
  }
  return Filas;
};

const AgregarRegistro = (RegistrosPorTabla, Tabla, Registro, Pendientes) => {
  const Llave = ClaveTabla(Tabla.Esquema, Tabla.Tabla);
  if (!RegistrosPorTabla.has(Llave)) RegistrosPorTabla.set(Llave, new Map());
  const Registros = RegistrosPorTabla.get(Llave);
  const Clave = ObtenerClaveRegistro(Registro, Tabla);
  if (Registros.has(Clave)) return false;
  const IndiceEmpresa = ObtenerIndiceColumna(Tabla, 'CodigoEmpresa');
  if (IndiceEmpresa >= 0 && String(Registro[IndiceEmpresa]) !== String(Pendientes.CodigoEmpresa)) {
    LanzarError(
      `Se encontró una referencia cruzada de empresa en ${Tabla.Esquema}.${Tabla.Tabla}.`,
      409
    );
  }
  Registros.set(Clave, Registro);
  return true;
};

const ObtenerDatosEmpresa = async (CodigoEmpresa, Esquemas, TablasActuales, Relaciones, Transaccion) => {
  const Tablas = new Map(TablasActuales.map((Tabla) => [
    ClaveTabla(Tabla.Esquema, Tabla.Tabla),
    Tabla
  ]));
  const TablaEmpresa = ObtenerTabla(Tablas, 'Ad', 'Empresa');
  if (!TablaEmpresa) LanzarError('No se encontró la tabla Ad.Empresa.', 409);
  const ColumnaCodigoEmpresa = ObtenerColumna(TablaEmpresa, 'CodigoEmpresa');
  if (!ColumnaCodigoEmpresa) {
    LanzarError('No se encontró la tabla Ad.Empresa con CodigoEmpresa.', 409);
  }

  const RegistrosPorTabla = new Map();
  const ReplacementsEmpresa = { CodigoEmpresa };
  const ColumnasEmpresa = TablaEmpresa.ColumnasInsertables
    .map(({ Nombre }) => CitarIdentificador(Nombre))
    .join(', ');
  const FilasEmpresa = await EjecutarConsulta(`
    SELECT ${ColumnasEmpresa}
    FROM [Ad].[Empresa]
    WHERE [CodigoEmpresa] = :CodigoEmpresa;
  `, { replacements: ReplacementsEmpresa, transaction: Transaccion });
  if (FilasEmpresa.length !== 1) {
    LanzarError(`No existe la empresa con código ${CodigoEmpresa}.`, 404);
  }
  const RegistroEmpresa = TablaEmpresa.ColumnasInsertables.map((Columna) =>
    Herramientas.SerializarValor(FilasEmpresa[0][Columna.Nombre], Columna));
  AgregarRegistro(RegistrosPorTabla, TablaEmpresa, RegistroEmpresa, { CodigoEmpresa });

  const Pendientes = new Map();
  const Encolar = (Tabla, Registro) => {
    const Llave = ClaveTabla(Tabla.Esquema, Tabla.Tabla);
    if (!Pendientes.has(Llave)) Pendientes.set(Llave, []);
    Pendientes.get(Llave).push(Registro);
  };
  Encolar(TablaEmpresa, RegistroEmpresa);

  for (const Tabla of TablasActuales) {
    if (ClaveTabla(Tabla.Esquema, Tabla.Tabla) === ClaveTabla('Ad', 'Empresa')) continue;
    const ColumnaEmpresa = ObtenerColumna(Tabla, 'CodigoEmpresa');
    if (!ColumnaEmpresa) continue;
    const NombreTabla = `${CitarIdentificador(Tabla.Esquema)}.${CitarIdentificador(Tabla.Tabla)}`;
    for (let Offset = 0; ; Offset += TamanoPagina) {
      const Columnas = Tabla.ColumnasInsertables.map(({ Nombre }) => CitarIdentificador(Nombre)).join(', ');
      const Filas = await EjecutarConsulta(`
        SELECT ${Columnas}
        FROM ${NombreTabla}
        WHERE ${CitarIdentificador(ColumnaEmpresa.Nombre)} = :CodigoEmpresa
        ORDER BY ${Tabla.ClavesPrimarias.map(({ Nombre }) => CitarIdentificador(Nombre)).join(', ')}
        OFFSET ${Offset} ROWS FETCH NEXT ${TamanoPagina} ROWS ONLY;
      `, { replacements: { CodigoEmpresa }, transaction: Transaccion });
      for (const Fila of Filas) {
        const Registro = Tabla.ColumnasInsertables.map((Columna) =>
          Herramientas.SerializarValor(Fila[Columna.Nombre], Columna));
        if (AgregarRegistro(RegistrosPorTabla, Tabla, Registro, { CodigoEmpresa })) {
          Encolar(Tabla, Registro);
        }
      }
      if (Filas.length < TamanoPagina) break;
    }
  }

  while (Pendientes.size) {
    const [LlavePadre, FilasPendientes] = Pendientes.entries().next().value;
    const Lote = FilasPendientes.splice(0, TamanoPagina);
    if (!FilasPendientes.length) Pendientes.delete(LlavePadre);
    const TablaPadre = Tablas.get(LlavePadre);
    for (const Relacion of Relaciones.filter((Candidata) =>
      ClaveTabla(Candidata.EsquemaPadre, Candidata.TablaPadre) === LlavePadre)) {
      const TablaHija = Tablas.get(ClaveTabla(Relacion.EsquemaHija, Relacion.TablaHija));
      if (!TablaHija) continue;
      const Tuplas = [...new Set(Lote.map((Registro) => {
        const Tupla = Relacion.ColumnasPadre.map((Nombre) => {
          const Indice = ObtenerIndiceColumna(TablaPadre, Nombre);
          if (Indice < 0) {
            LanzarError(`La relación ${Relacion.Restriccion} usa una columna padre no insertable.`, 409);
          }
          return Registro[Indice];
        });
        return Tupla.some((Valor) => Valor === null) ? null : JSON.stringify(Tupla);
      }).filter(Boolean))].map((Tupla) => JSON.parse(Tupla));
      const FilasHijas = await ConsultarFilasPorTuplas(
        TablaHija,
        Relacion.ColumnasHija,
        Tuplas,
        Transaccion
      );
      for (const Registro of FilasHijas) {
        if (AgregarRegistro(RegistrosPorTabla, TablaHija, Registro, { CodigoEmpresa })) {
          Encolar(TablaHija, Registro);
        }
      }
    }
  }

  await ValidarReferenciasExternas(
    CodigoEmpresa,
    Esquemas,
    Tablas,
    RegistrosPorTabla,
    Relaciones,
    Transaccion
  );
  return { Tablas, RegistrosPorTabla };
};

const ValidarReferenciasExternas = async (
  CodigoEmpresa,
  Esquemas,
  Tablas,
  RegistrosPorTabla,
  Relaciones,
  Transaccion
) => {
  for (const Relacion of Relaciones) {
    if (Esquemas.some((Esquema) =>
      Esquema.toLowerCase() === Relacion.EsquemaHija.toLowerCase())) continue;
    const TablaPadre = Tablas.get(ClaveTabla(Relacion.EsquemaPadre, Relacion.TablaPadre));
    const Registros = RegistrosPorTabla.get(ClaveTabla(Relacion.EsquemaPadre, Relacion.TablaPadre));
    if (!TablaPadre || !Registros?.size) continue;
    const Tuplas = [...new Set([...Registros.values()].map((Registro) => {
      const Tupla = Relacion.ColumnasPadre.map((Nombre) => {
        const Indice = ObtenerIndiceColumna(TablaPadre, Nombre);
        return Indice < 0 ? null : Registro[Indice];
      });
      return Tupla.some((Valor) => Valor === null) ? null : JSON.stringify(Tupla);
    }).filter(Boolean))].map((Tupla) => JSON.parse(Tupla));
    if (!Tuplas.length) continue;

    const TuplasPorConsulta = Math.max(1, Math.floor(1800 / Relacion.ColumnasHija.length));
    for (let Inicio = 0; Inicio < Tuplas.length; Inicio += TuplasPorConsulta) {
      const Replacements = {};
      const Condiciones = Tuplas.slice(Inicio, Inicio + TuplasPorConsulta).map((Tupla, IndiceTupla) =>
        `(${Relacion.ColumnasHija.map((Columna, IndiceColumna) => {
          const Marcador = `Valor_${IndiceTupla}_${IndiceColumna}`;
          Replacements[Marcador] = Tupla[IndiceColumna];
          return `${CitarIdentificador(Columna)} = :${Marcador}`;
        }).join(' AND ')})`);
      const Resultado = await EjecutarConsulta(`
        SELECT TOP (1) 1 AS Existe
        FROM ${CitarIdentificador(Relacion.EsquemaHija)}.${CitarIdentificador(Relacion.TablaHija)}
        WHERE ${Condiciones.join(' OR ')};
      `, { replacements: Replacements, transaction: Transaccion });
      if (Resultado.length) {
        LanzarError(
          `No se puede operar: ${Relacion.EsquemaHija}.${Relacion.TablaHija} contiene datos que dependen de la empresa y está fuera de ESQUEMAS_TABLAS.`,
          409
        );
      }
    }
  }
};

const ObtenerUsuariosRequeridos = async (Tablas, RegistrosPorTabla, Relaciones, Transaccion) => {
  const Codigos = new Set();
  for (const Relacion of Relaciones.filter((Candidata) =>
    ClaveTabla(Candidata.EsquemaPadre, Candidata.TablaPadre) === ClaveTabla('Ad', 'Usuario'))) {
    const TablaHija = ObtenerTabla(Tablas, Relacion.EsquemaHija, Relacion.TablaHija);
    const Registros = RegistrosPorTabla.get(ClaveTabla(Relacion.EsquemaHija, Relacion.TablaHija));
    if (!TablaHija || !Registros) continue;
    const IndiceUsuario = ObtenerIndiceColumna(TablaHija, Relacion.ColumnasHija[0]);
    if (IndiceUsuario < 0) {
      LanzarError(`No se puede resolver el usuario requerido por ${Relacion.Restriccion}.`, 409);
    }
    for (const Registro of Registros.values()) {
      if (Registro[IndiceUsuario] !== null) Codigos.add(String(Registro[IndiceUsuario]));
    }
  }

  const Usuarios = [];
  const ListaCodigos = [...Codigos];
  for (let Inicio = 0; Inicio < ListaCodigos.length; Inicio += TamanoLoteParametros) {
    const Lote = ListaCodigos.slice(Inicio, Inicio + TamanoLoteParametros);
    const Filas = await EjecutarConsulta(`
      SELECT u.CodigoUsuario, u.NombreUsuario, u.NombreCompleto, u.ApellidoCompleto,
             r.NombreRol
      FROM [Ad].[Usuario] u
      LEFT JOIN [Ad].[Rol] r ON r.CodigoRol = u.CodigoRol
      WHERE u.CodigoUsuario IN (:Codigos);
    `, { replacements: { Codigos: Lote }, transaction: Transaccion });
    Usuarios.push(...Filas.map((Usuario) => ({
      CodigoUsuario: String(Usuario.CodigoUsuario),
      NombreUsuario: Usuario.NombreUsuario,
      NombreCompleto: Usuario.NombreCompleto,
      ApellidoCompleto: Usuario.ApellidoCompleto,
      Rol: Usuario.NombreRol
    })));
  }
  if (Usuarios.length !== Codigos.size) {
    LanzarError('No se pudo completar el manifiesto de usuarios de la empresa.', 409);
  }
  return Usuarios.sort((A, B) => A.NombreUsuario.localeCompare(B.NombreUsuario));
};

const ObtenerReferenciasImagenesEmpresa = (TablasPaquete) => {
  const Referencias = [];
  for (const { Esquema, Tabla, Columna, ColumnaEstado } of [
    { Esquema: 'Ad', Tabla: 'Empresa', Columna: 'ImagenUrl' },
    { Esquema: 'Qa', Tabla: 'ComentarioEjecucionImagen', Columna: 'RutaImagen', ColumnaEstado: 'Estatus' }
  ]) {
    const TablaPaquete = TablasPaquete.find((Candidata) =>
      ClaveTabla(Candidata.Esquema, Candidata.Tabla) === ClaveTabla(Esquema, Tabla));
    if (!TablaPaquete) continue;
    const Columnas = TablaPaquete.Columnas.filter((Candidata) => Candidata.Insertable);
    const IndiceRuta = Columnas.findIndex((Candidata) =>
      Candidata.Nombre.toLowerCase() === Columna.toLowerCase());
    const IndiceEstado = ColumnaEstado
      ? Columnas.findIndex((Candidata) =>
        Candidata.Nombre.toLowerCase() === ColumnaEstado.toLowerCase())
      : -1;
    if (IndiceRuta < 0) continue;
    for (const Registro of TablaPaquete.Registros) {
      const Ruta = Registro[IndiceRuta];
      if (Ruta === null || Ruta === undefined || Ruta === '') continue;
      if (typeof Ruta !== 'string') {
        LanzarError(`La ruta de imagen en ${Tabla} no es texto.`, 409);
      }
      if (!EsRutaImagenAplicacion(Ruta)) continue;
      Referencias.push({
        Ruta,
        Requerida: IndiceEstado < 0 || Number(Registro[IndiceEstado]) === 1,
        Esquema: TablaPaquete.Esquema,
        Tabla: TablaPaquete.Tabla
      });
    }
  }
  return Referencias;
};

const HashRegistros = (Registros) => {
  const Hash = Crypto.createHash('sha256');
  for (const Registro of Registros) Hash.update(`${JSON.stringify(Registro)}\n`, 'utf8');
  return Hash.digest('hex');
};

const CrearManifiestoEmpresa = async (CodigoEmpresa, Transaccion) => {
  const CodigoEmpresaNormalizado = Number(CodigoEmpresa);
  if (!Number.isSafeInteger(CodigoEmpresaNormalizado) || CodigoEmpresaNormalizado < 1) {
    LanzarError('CodigoEmpresa debe ser un entero positivo.', 400);
  }
  const Esquemas = ObtenerEsquemasEmpresa();
  const TablasActuales = await Herramientas.ObtenerTablasYColumnas(Esquemas, Transaccion);
  const Relaciones = await ObtenerRelaciones(Transaccion);
  const { Tablas, RegistrosPorTabla } = await ObtenerDatosEmpresa(
    CodigoEmpresaNormalizado,
    Esquemas,
    TablasActuales,
    Relaciones,
    Transaccion
  );
  const RestriccionNoDisponible = Relaciones.find((Relacion) =>
    RegistrosPorTabla.get(ClaveTabla(Relacion.EsquemaHija, Relacion.TablaHija))?.size &&
    (EsVerdadero(Relacion.Deshabilitada) || EsVerdadero(Relacion.NoConfiable)));
  if (RestriccionNoDisponible) {
    LanzarError(
      `No se puede respaldar mientras la restricción ${RestriccionNoDisponible.Restriccion} esté deshabilitada o no confiable.`,
      409
    );
  }
  const PaqueteTablas = TablasActuales.map((Tabla) => {
    const Registros = [...(RegistrosPorTabla.get(ClaveTabla(Tabla.Esquema, Tabla.Tabla))?.values() || [])];
    return {
      Esquema: Tabla.Esquema,
      Tabla: Tabla.Tabla,
      Columnas: Tabla.Columnas,
      TotalRegistros: Registros.length,
      Sha256: HashRegistros(Registros),
      Registros
    };
  });
  const Empresa = PaqueteTablas.find((Tabla) =>
    ClaveTabla(Tabla.Esquema, Tabla.Tabla) === ClaveTabla('Ad', 'Empresa'));
  const ColumnasEmpresa = Empresa.Columnas.filter((Columna) => Columna.Insertable);
  const IndiceNombre = ColumnasEmpresa.findIndex((Columna) =>
    Columna.Nombre.toLowerCase() === 'nombreempresa');
  if (IndiceNombre < 0) LanzarError('La tabla Ad.Empresa no contiene NombreEmpresa.', 409);
  const Usuarios = await ObtenerUsuariosRequeridos(
    Tablas,
    RegistrosPorTabla,
    Relaciones,
    Transaccion
  );
  const Manifiesto = {
    Formato: FormatoRespaldoEmpresa,
    Version: VersionRespaldoEmpresa,
    FechaCreacion: new Date().toISOString(),
    Esquemas,
    CodigoEmpresaOriginal: String(CodigoEmpresaNormalizado),
    NombreEmpresa: Empresa.Registros[0][IndiceNombre],
    Relaciones: SerializarRelaciones(Relaciones, Esquemas),
    Usuarios,
    Tablas: PaqueteTablas,
    ArchivosFirebase: [],
    ArchivosFirebaseOmitidos: []
  };

  const ArchivosFirebase = [];
  const Omitidas = new Set();
  const ReferenciasPorRuta = new Map();
  for (const Referencia of ObtenerReferenciasImagenesEmpresa(PaqueteTablas)) {
    const Existente = ReferenciasPorRuta.get(Referencia.Ruta);
    ReferenciasPorRuta.set(Referencia.Ruta, {
      ...Referencia,
      Requerida: Referencia.Requerida || Existente?.Requerida === true
    });
  }
  for (const Referencia of ReferenciasPorRuta.values()) {
    const Imagen = await DescargarImagenAlmacenamiento(Referencia.Ruta);
    if (!Imagen) {
      if (Referencia.Requerida) {
        LanzarError(`No existe la imagen requerida "${Referencia.Ruta}" en Firebase.`, 409);
      }
      Omitidas.add(Referencia.Ruta);
      continue;
    }
    if (!EsImagenValida({ buffer: Imagen.Contenido, mimetype: Imagen.TipoContenido })) {
      LanzarError(`La imagen "${Referencia.Ruta}" tiene un formato no compatible.`, 409);
    }
    ArchivosFirebase.push({
      Ruta: Referencia.Ruta,
      TipoContenido: Imagen.TipoContenido,
      Contenido: Imagen.Contenido,
      Longitud: Imagen.Contenido.length,
      Sha256: Crypto.createHash('sha256').update(Imagen.Contenido).digest('hex')
    });
  }
  Manifiesto.ArchivosFirebase = ArchivosFirebase.map(({ Ruta, TipoContenido, Longitud, Sha256 }) =>
    ({ Ruta, TipoContenido, Longitud, Sha256 }));
  Manifiesto.ArchivosFirebaseOmitidos = [...Omitidas];
  return { Manifiesto, ArchivosFirebase, NombreEmpresa: Manifiesto.NombreEmpresa };
};

const ObtenerClaveCifrado = () => Herramientas.ObtenerClave();

const CifrarContenido = (Contenido, Clave) => {
  const Comprimido = Zlib.gzipSync(Contenido, { level: 9 });
  const Vector = Crypto.randomBytes(TamanoVectorInicializacion);
  const Cifrador = Crypto.createCipheriv('aes-256-gcm', Clave, Vector);
  const Cifrado = Buffer.concat([Cifrador.update(Comprimido), Cifrador.final()]);
  return Buffer.concat([FirmaRespaldoEmpresa, Vector, Cifrador.getAuthTag(), Cifrado]);
};

const DescomprimirManifiesto = (Archivo, Clave, LimiteBytes) => {
  if (!Buffer.isBuffer(Archivo) || Archivo.length > LimiteBytes + 64) {
    LanzarError('El respaldo de empresa supera el límite configurado.', 413);
  }
  const LongitudMinima = FirmaRespaldoEmpresa.length +
    TamanoVectorInicializacion + TamanoEtiquetaAutenticacion + TamanoLongitudManifiesto;
  if (Archivo.length < LongitudMinima || !Archivo.subarray(0, FirmaRespaldoEmpresa.length).equals(FirmaRespaldoEmpresa)) {
    LanzarError('El archivo no es un respaldo de empresa válido.', 400);
  }
  const InicioVector = FirmaRespaldoEmpresa.length;
  const Vector = Archivo.subarray(InicioVector, InicioVector + TamanoVectorInicializacion);
  const InicioEtiqueta = InicioVector + TamanoVectorInicializacion;
  const Etiqueta = Archivo.subarray(InicioEtiqueta, InicioEtiqueta + TamanoEtiquetaAutenticacion);
  const DatosCifrados = Archivo.subarray(InicioEtiqueta + TamanoEtiquetaAutenticacion);

  let Datos;
  try {
    const Descifrador = Crypto.createDecipheriv('aes-256-gcm', Clave, Vector);
    Descifrador.setAuthTag(Etiqueta);
    const Comprimido = Buffer.concat([Descifrador.update(DatosCifrados), Descifrador.final()]);
    Datos = Zlib.gunzipSync(Comprimido, { maxOutputLength: LimiteBytes });
  } catch (Error) {
    LanzarError('No se pudo verificar o descomprimir el respaldo de empresa.', 400);
  }
  if (Datos.length < TamanoLongitudManifiesto) {
    LanzarError('El respaldo de empresa no contiene un manifiesto válido.', 400);
  }
  const LongitudManifiesto = Datos.readUInt32BE(0);
  if (LongitudManifiesto < 2 || LongitudManifiesto > Datos.length - TamanoLongitudManifiesto) {
    LanzarError('La longitud del manifiesto del respaldo de empresa no es válida.', 400);
  }
  let Manifiesto;
  try {
    Manifiesto = JSON.parse(Datos.subarray(
      TamanoLongitudManifiesto,
      TamanoLongitudManifiesto + LongitudManifiesto
    ).toString('utf8'));
  } catch (Error) {
    LanzarError('El manifiesto del respaldo de empresa no es JSON válido.', 400);
  }

  if (
    !Manifiesto ||
    Manifiesto.Formato !== FormatoRespaldoEmpresa ||
    Manifiesto.Version !== VersionRespaldoEmpresa ||
    !Array.isArray(Manifiesto.ArchivosFirebase)
  ) {
    LanzarError('El formato o la versión del respaldo de empresa no son compatibles.', 409);
  }
  let Posicion = TamanoLongitudManifiesto + LongitudManifiesto;
  const ArchivosFirebase = new Map();
  for (const ArchivoFirebase of Manifiesto.ArchivosFirebase) {
    const Fin = Posicion + ArchivoFirebase.Longitud;
    if (
      typeof ArchivoFirebase.Ruta !== 'string' ||
      !EsRutaImagenAplicacion(ArchivoFirebase.Ruta) ||
      !Number.isInteger(ArchivoFirebase.Longitud) ||
      ArchivoFirebase.Longitud < 1 ||
      typeof ArchivoFirebase.TipoContenido !== 'string' ||
      Fin > Datos.length
    ) {
      LanzarError('El manifiesto contiene una imagen de empresa inválida.', 400);
    }
    const Contenido = Datos.subarray(Posicion, Fin);
    const Hash = Crypto.createHash('sha256').update(Contenido).digest('hex');
    if (
      Hash !== ArchivoFirebase.Sha256 ||
      ArchivosFirebase.has(ArchivoFirebase.Ruta) ||
      !EsImagenValida({ buffer: Contenido, mimetype: ArchivoFirebase.TipoContenido })
    ) {
      LanzarError(`La imagen "${ArchivoFirebase.Ruta}" no pasó la verificación de integridad.`, 400);
    }
    ArchivosFirebase.set(ArchivoFirebase.Ruta, {
      Ruta: ArchivoFirebase.Ruta,
      TipoContenido: ArchivoFirebase.TipoContenido,
      Contenido: Buffer.from(Contenido)
    });
    Posicion = Fin;
  }
  if (Posicion !== Datos.length) {
    LanzarError('El contenido del respaldo de empresa tiene datos adicionales no válidos.', 400);
  }
  return { Manifiesto, ArchivosFirebase };
};

const CrearRespaldoEmpresa = async (CodigoEmpresa) => {
  const LimiteBytes = RespaldoBaseDatos.ObtenerLimiteBytes();
  const Clave = ObtenerClaveCifrado();
  const { Manifiesto, ArchivosFirebase, NombreEmpresa } = await EjecutarEnTransaccion(
    (Transaccion) => CrearManifiestoEmpresa(CodigoEmpresa, Transaccion)
  );
  const BytesManifiesto = Buffer.from(JSON.stringify(Manifiesto), 'utf8');
  const Partes = [Buffer.alloc(TamanoLongitudManifiesto), BytesManifiesto];
  Partes[0].writeUInt32BE(BytesManifiesto.length, 0);
  for (const Archivo of ArchivosFirebase) Partes.push(Archivo.Contenido);
  const Contenido = Buffer.concat(Partes);
  if (Contenido.length > LimiteBytes) {
    LanzarError('El respaldo de empresa supera RESPALDO_LIMITE_MB.', 413);
  }
  const Archivo = CifrarContenido(Contenido, Clave);
  if (Archivo.length > LimiteBytes + 64) {
    LanzarError('El respaldo cifrado de empresa supera RESPALDO_LIMITE_MB.', 413);
  }
  const NombreSeguro = String(NombreEmpresa || 'empresa')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'empresa';
  return {
    Archivo,
    NombreArchivo: `empresa-${CodigoEmpresa}-${NombreSeguro}.qacompany`,
    CodigoEmpresa: Number(CodigoEmpresa),
    NombreEmpresa
  };
};

const ValidarManifiesto = async (Manifiesto, ArchivosFirebase, Transaccion) => {
  if (
    !Array.isArray(Manifiesto.Esquemas) ||
    !Array.isArray(Manifiesto.Tablas) ||
    !Array.isArray(Manifiesto.Relaciones) ||
    !Array.isArray(Manifiesto.Usuarios) ||
    !Array.isArray(Manifiesto.ArchivosFirebaseOmitidos)
  ) {
    LanzarError('El manifiesto del respaldo de empresa está incompleto.', 400);
  }
  const Esquemas = ObtenerEsquemasEmpresa();
  if (JSON.stringify([...Manifiesto.Esquemas].sort()) !== JSON.stringify([...Esquemas].sort())) {
    LanzarError('El respaldo corresponde a esquemas diferentes de ESQUEMAS_TABLAS.', 409);
  }
  const TablasActuales = await Herramientas.ObtenerTablasYColumnas(Esquemas, Transaccion);
  if (Manifiesto.Tablas.length !== TablasActuales.length) {
    LanzarError('Las tablas del respaldo de empresa no coinciden con la estructura actual.', 409);
  }
  const PaquetePorTabla = new Map();
  for (const Tabla of Manifiesto.Tablas) {
    const Llave = ClaveTabla(Tabla.Esquema, Tabla.Tabla);
    if (PaquetePorTabla.has(Llave)) LanzarError('El respaldo contiene tablas duplicadas.', 400);
    PaquetePorTabla.set(Llave, Tabla);
  }
  for (const Actual of TablasActuales) {
    const Respaldo = PaquetePorTabla.get(ClaveTabla(Actual.Esquema, Actual.Tabla));
    if (!Respaldo || JSON.stringify(Respaldo.Columnas) !== JSON.stringify(Actual.Columnas)) {
      LanzarError(`La estructura de ${Actual.Esquema}.${Actual.Tabla} no coincide con el respaldo.`, 409);
    }
    if (
      !Array.isArray(Respaldo.Registros) ||
      !Number.isInteger(Respaldo.TotalRegistros) ||
      Respaldo.TotalRegistros < 0 ||
      Respaldo.TotalRegistros !== Respaldo.Registros.length
    ) {
      LanzarError(`Los registros de ${Actual.Esquema}.${Actual.Tabla} no tienen formato válido.`, 400);
    }
    for (const Registro of Respaldo.Registros) {
      if (!Array.isArray(Registro) || Registro.length !== Actual.ColumnasInsertables.length) {
        LanzarError(`Un registro de ${Actual.Esquema}.${Actual.Tabla} no coincide con sus columnas.`, 400);
      }
      Actual.ColumnasInsertables.forEach((Columna, Indice) =>
        Herramientas.DeserializarValor(Registro[Indice], Columna));
    }
    if (HashRegistros(Respaldo.Registros) !== Respaldo.Sha256) {
      LanzarError(`La verificación de integridad falló para ${Actual.Esquema}.${Actual.Tabla}.`, 400);
    }
  }
  const Relaciones = await ObtenerRelaciones(Transaccion);
  const RelacionesActuales = SerializarRelaciones(Relaciones, Esquemas);
  if (JSON.stringify(Manifiesto.Relaciones) !== JSON.stringify(RelacionesActuales)) {
    LanzarError('Las relaciones entre tablas cambiaron desde que se creó el respaldo.', 409);
  }
  const RutasManifestadas = new Set(Manifiesto.ArchivosFirebase.map((Imagen) => Imagen.Ruta));
  const RutasOmitidas = new Set(Manifiesto.ArchivosFirebaseOmitidos);
  if (
    [...RutasManifestadas].some((Ruta) => RutasOmitidas.has(Ruta)) ||
    RutasOmitidas.size !== Manifiesto.ArchivosFirebaseOmitidos.length ||
    [...RutasOmitidas].some((Ruta) => !EsRutaImagenAplicacion(Ruta))
  ) {
    LanzarError('El manifiesto contiene una imagen repetida entre archivos y omitidas.', 400);
  }
  for (const Referencia of ObtenerReferenciasImagenesEmpresa(Manifiesto.Tablas)) {
    if (!RutasManifestadas.has(Referencia.Ruta) && !RutasOmitidas.has(Referencia.Ruta)) {
      LanzarError(`El respaldo no contiene la imagen referenciada "${Referencia.Ruta}".`, 400);
    }
  }
  if (
    Manifiesto.Usuarios.some((Usuario) =>
      !Usuario ||
      typeof Usuario.CodigoUsuario !== 'string' ||
      typeof Usuario.NombreUsuario !== 'string' ||
      (Usuario.Rol !== null && typeof Usuario.Rol !== 'string')) ||
    new Set(Manifiesto.Usuarios.map((Usuario) => Usuario.NombreUsuario)).size !==
      Manifiesto.Usuarios.length
  ) {
    LanzarError('El manifiesto de usuarios de empresa no es válido.', 400);
  }
  const TablaEmpresa = PaquetePorTabla.get(ClaveTabla('Ad', 'Empresa'));
  const ColumnaCodigoEmpresa = TablaEmpresa?.Columnas?.find((Columna) =>
    Columna.Insertable && Columna.Nombre.toLowerCase() === 'codigoempresa');
  if (
    !TablaEmpresa ||
    TablaEmpresa.TotalRegistros !== 1 ||
    !ColumnaCodigoEmpresa ||
    String(TablaEmpresa.Registros[0][TablaEmpresa.Columnas
      .filter((Columna) => Columna.Insertable)
      .findIndex((Columna) => Columna.Nombre.toLowerCase() === 'codigoempresa')]) !==
      String(Manifiesto.CodigoEmpresaOriginal)
  ) {
    LanzarError('El respaldo no contiene una empresa raíz válida.', 400);
  }
  if (ArchivosFirebase.size !== Manifiesto.ArchivosFirebase.length) {
    LanzarError('El contenido de imágenes no coincide con el manifiesto.', 400);
  }
  return { Esquemas, TablasActuales, Relaciones };
};

const ValidarEmpresaNoExiste = async (Manifiesto, Transaccion) => {
  const Empresa = Manifiesto.Tablas.find((Tabla) =>
    ClaveTabla(Tabla.Esquema, Tabla.Tabla) === ClaveTabla('Ad', 'Empresa'));
  const Columnas = Empresa.Columnas.filter((Columna) => Columna.Insertable);
  const ObtenerValor = (Nombre) => {
    const Indice = Columnas.findIndex((Columna) =>
      Columna.Nombre.toLowerCase() === Nombre.toLowerCase());
    return Indice < 0 ? null : Empresa.Registros[0][Indice];
  };
  const NIT = ObtenerValor('NIT');
  const Resultado = await EjecutarConsulta(`
    SELECT TOP (1) CodigoEmpresa
    FROM [Ad].[Empresa]
    WHERE NombreEmpresa = :NombreEmpresa
      OR (:NIT IS NOT NULL AND NIT = :NIT);
  `, {
    replacements: { NombreEmpresa: Manifiesto.NombreEmpresa, NIT },
    transaction: Transaccion
  });
  if (Resultado.length) {
    LanzarError(
      'Ya existe una empresa con el mismo nombre o NIT. Elimine primero sus datos antes de importar el respaldo.',
      409
    );
  }
};

const ObtenerMapaUsuarios = async (UsuariosManifiesto, NombreEmpresa, Transaccion) => {
  const Mapa = new Map();
  const UsuariosFaltantes = [];
  const Nombres = UsuariosManifiesto.map((Usuario) => Usuario.NombreUsuario);
  if (
    Nombres.some((Nombre) => typeof Nombre !== 'string' || !Nombre.trim()) ||
    UsuariosManifiesto.some((Usuario) =>
      typeof Usuario.CodigoUsuario !== 'string' ||
      (Usuario.Rol !== null && typeof Usuario.Rol !== 'string')) ||
    new Set(Nombres).size !== Nombres.length ||
    new Set(UsuariosManifiesto.map((Usuario) => String(Usuario.CodigoUsuario))).size !==
      UsuariosManifiesto.length
  ) {
    LanzarError('El manifiesto contiene un usuario sin nombre válido.', 400);
  }
  const Encontrados = [];
  for (let Inicio = 0; Inicio < Nombres.length; Inicio += TamanoLoteParametros) {
    const Lote = Nombres.slice(Inicio, Inicio + TamanoLoteParametros);
    Encontrados.push(...await EjecutarConsulta(`
      SELECT u.CodigoUsuario, u.NombreUsuario, r.NombreRol AS Rol
      FROM [Ad].[Usuario] u
      LEFT JOIN [Ad].[Rol] r ON r.CodigoRol = u.CodigoRol
      WHERE u.NombreUsuario IN (:Nombres);
    `, { replacements: { Nombres: Lote }, transaction: Transaccion }));
  }
  for (const Usuario of UsuariosManifiesto) {
    const Actual = Encontrados.find((Candidato) =>
      Candidato.NombreUsuario === Usuario.NombreUsuario) ||
      Encontrados.find((Candidato) =>
        Candidato.NombreUsuario.toLocaleLowerCase() === Usuario.NombreUsuario.toLocaleLowerCase());
    if (!Actual) {
      UsuariosFaltantes.push({
        NombreUsuario: Usuario.NombreUsuario,
        Rol: Usuario.Rol,
        Motivo: 'No existe'
      });
      continue;
    }
    const RolActual = Actual.Rol || null;
    const RolRequerido = Usuario.Rol || null;
    if (
      RolActual === null ? RolRequerido !== null
        : RolRequerido === null ||
          RolActual.toLocaleLowerCase() !== RolRequerido.toLocaleLowerCase()
    ) {
      UsuariosFaltantes.push({
        NombreUsuario: Usuario.NombreUsuario,
        Rol: Usuario.Rol,
        RolActual,
        Motivo: 'Rol diferente'
      });
      continue;
    }
    Mapa.set(String(Usuario.CodigoUsuario), String(Actual.CodigoUsuario));
  }
  if (UsuariosFaltantes.length) {
    const ErrorPreflight = new Error('Antes de restaurar, cree o corrija los usuarios requeridos y vuelva a importar el archivo.');
    ErrorPreflight.statusCode = 409;
    ErrorPreflight.tipo = 'Alerta';
    ErrorPreflight.esControlado = true;
    ErrorPreflight.datos = {
      RequiereUsuarios: true,
      UsuariosRequeridos: UsuariosFaltantes,
      NombreEmpresa: NombreEmpresa || null
    };
    throw ErrorPreflight;
  }
  return Mapa;
};

const CrearMapasIdentidad = async (TablasActuales, Manifiesto, Transaccion) => {
  const PaquetePorTabla = new Map(Manifiesto.Tablas.map((Tabla) => [
    ClaveTabla(Tabla.Esquema, Tabla.Tabla),
    Tabla
  ]));
  const Mapas = new Map();
  for (const Tabla of [...TablasActuales].sort((A, B) =>
    ClaveTabla(A.Esquema, A.Tabla).localeCompare(ClaveTabla(B.Esquema, B.Tabla)))) {
    const Identidad = Tabla.Columnas.find((Columna) => Columna.EsIdentity);
    if (!Identidad) continue;
    const Paquete = PaquetePorTabla.get(ClaveTabla(Tabla.Esquema, Tabla.Tabla));
    if (!Paquete?.Registros.length) continue;
    const Incremento = BigInt(Identidad.IncrementoIdentidad);
    if (Incremento <= 0n) {
      LanzarError(`No se admite un incremento de identidad no positivo en ${Tabla.Esquema}.${Tabla.Tabla}.`, 409);
    }
    const NombreTabla = `${CitarIdentificador(Tabla.Esquema)}.${CitarIdentificador(Tabla.Tabla)}`;
    const NombreIdentidad =
      `${CitarIdentificador(Tabla.Esquema)}.${CitarIdentificador(Tabla.Tabla)}`.replace(/'/g, "''");
    const Resultado = await EjecutarConsulta(`
      SELECT MAX(${CitarIdentificador(Identidad.Nombre)}) AS Maximo,
             IDENT_CURRENT(N'${NombreIdentidad}') AS ValorActual
      FROM ${NombreTabla} WITH (TABLOCKX, HOLDLOCK);
    `, { transaction: Transaccion });
    const ValoresActuales = [Resultado[0]?.Maximo, Resultado[0]?.ValorActual]
      .filter((Valor) => Valor !== null && Valor !== undefined)
      .map((Valor) => BigInt(Valor));
    let Siguiente = ValoresActuales.length
      ? ValoresActuales.reduce((Maximo, Valor) => Valor > Maximo ? Valor : Maximo)
      : BigInt(Identidad.SemillaIdentidad) - Incremento;
    const Indice = Tabla.ColumnasInsertables.findIndex((Columna) =>
      Columna.Nombre === Identidad.Nombre);
    const MapaTabla = new Map();
    for (const Registro of Paquete.Registros) {
      const Original = Registro[Indice];
      if (Original === null || Original === undefined) {
        LanzarError(`El respaldo contiene una identidad nula en ${Tabla.Esquema}.${Tabla.Tabla}.`, 400);
      }
      Siguiente += Incremento;
      MapaTabla.set(String(Original), Siguiente.toString());
    }
    Mapas.set(`${ClaveTabla(Tabla.Esquema, Tabla.Tabla)}.${Identidad.Nombre.toLowerCase()}`, MapaTabla);
  }
  return Mapas;
};

const CrearMapaRutasImagenes = async (Manifiesto, CodigoEmpresaNuevo) => {
  const MapaRutas = new Map();
  const ImagenesSubidas = [];
  const Rutas = [
    ...Manifiesto.ArchivosFirebase.map((Imagen) => Imagen.Ruta),
    ...Manifiesto.ArchivosFirebaseOmitidos
  ];
  for (const Ruta of Rutas) {
    const Extension = Ruta.slice(Ruta.lastIndexOf('.') + 1).toLowerCase();
    const Carpeta = /^empresa-\d+\/comentarios\//i.test(Ruta)
      ? `empresa-${CodigoEmpresaNuevo}/comentarios`
      : 'imagenes';
    let NuevaRuta;
    do {
      NuevaRuta = `${Carpeta}/${randomUUID()}.${Extension}`;
    } while (await DescargarImagenAlmacenamiento(NuevaRuta));
    MapaRutas.set(Ruta, NuevaRuta);
  }
  return { MapaRutas, ImagenesSubidas };
};

const TransformarRegistros = (Manifiesto, TablasActuales, Relaciones, MapaIdentidades, MapaUsuarios, MapaRutas) => {
  const TablasActualesPorClave = new Map(TablasActuales.map((Tabla) => [
    ClaveTabla(Tabla.Esquema, Tabla.Tabla),
    Tabla
  ]));
  const RelacionesPorHija = new Map();
  for (const Relacion of Relaciones) {
    const Llave = ClaveTabla(Relacion.EsquemaHija, Relacion.TablaHija);
    if (!RelacionesPorHija.has(Llave)) RelacionesPorHija.set(Llave, []);
    RelacionesPorHija.get(Llave).push(Relacion);
  }
  return Manifiesto.Tablas.map((PaqueteTabla) => {
    const Llave = ClaveTabla(PaqueteTabla.Esquema, PaqueteTabla.Tabla);
    const Tabla = TablasActualesPorClave.get(Llave);
    const Registros = PaqueteTabla.Registros.map((RegistroOriginal) => {
      const Registro = [...RegistroOriginal];
      for (const Relacion of RelacionesPorHija.get(Llave) || []) {
        Relacion.ColumnasHija.forEach((NombreColumnaHija, IndiceRelacion) => {
          const IndiceHija = ObtenerIndiceColumna(Tabla, NombreColumnaHija);
          const Valor = Registro[IndiceHija];
          if (Valor === null) return;
          const ClavePadre = ClaveTabla(Relacion.EsquemaPadre, Relacion.TablaPadre);
          const MapaIdentidad = MapaIdentidades.get(
            `${ClavePadre}.${Relacion.ColumnasPadre[IndiceRelacion].toLowerCase()}`
          );
          if (MapaIdentidad) {
            const Nuevo = MapaIdentidad.get(String(Valor));
            if (Nuevo === undefined) {
              LanzarError(`No se pudo reasignar una clave de ${Relacion.EsquemaPadre}.${Relacion.TablaPadre}.`, 409);
            }
            Registro[IndiceHija] = Nuevo;
          } else if (ClavePadre === ClaveTabla('Ad', 'Usuario')) {
            const Nuevo = MapaUsuarios.get(String(Valor));
            if (Nuevo === undefined) {
              LanzarError('El respaldo referencia un usuario que no aparece en su manifiesto.', 409);
            }
            Registro[IndiceHija] = Nuevo;
          }
        });
      }
      const Identidad = Tabla.Columnas.find((Columna) => Columna.EsIdentity);
      if (Identidad) {
        const Indice = ObtenerIndiceColumna(Tabla, Identidad.Nombre);
        if (Indice >= 0) {
          const Mapa = MapaIdentidades.get(`${Llave}.${Identidad.Nombre.toLowerCase()}`);
          const Nuevo = Mapa?.get(String(Registro[Indice]));
          if (Nuevo === undefined) {
            LanzarError(`No se pudo reasignar una identidad de ${Tabla.Esquema}.${Tabla.Tabla}.`, 409);
          }
          Registro[Indice] = Nuevo;
          const PrefijoCodigoExterno = PrefijosCodigoExterno.get(Llave);
          if (PrefijoCodigoExterno) {
            const IndiceCodigoExterno = ObtenerIndiceColumna(Tabla, 'CodigoExterno');
            if (IndiceCodigoExterno < 0) {
              LanzarError(
                `No se encontró CodigoExterno en ${Tabla.Esquema}.${Tabla.Tabla} para sincronizarlo.`,
                409
              );
            }
            Registro[IndiceCodigoExterno] = `${PrefijoCodigoExterno}-${Nuevo}`;
          }
        }
      }
      for (const NombreColumna of ['ImagenUrl', 'RutaImagen']) {
        const Indice = ObtenerIndiceColumna(Tabla, NombreColumna);
        if (Indice >= 0 && MapaRutas.has(Registro[Indice])) {
          Registro[Indice] = MapaRutas.get(Registro[Indice]);
        }
      }
      return Registro;
    });
    return { ...PaqueteTabla, Registros };
  });
};

const PreservarEmpresaPrincipalActual = async (TablasTransformadas, Transaccion) => {
  const TablaMembresia = TablasTransformadas.find((Tabla) =>
    ClaveTabla(Tabla.Esquema, Tabla.Tabla) === ClaveTabla('Ad', 'UsuarioEmpresa'));
  if (!TablaMembresia?.Registros.length) return;
  const Columnas = TablaMembresia.Columnas.filter((Columna) => Columna.Insertable);
  const IndiceUsuario = Columnas.findIndex((Columna) =>
    Columna.Nombre.toLowerCase() === 'codigousuario');
  const IndiceEmpresaPrincipal = Columnas.findIndex((Columna) =>
    Columna.Nombre.toLowerCase() === 'esempresaprincipal');
  const IndiceEstatus = Columnas.findIndex((Columna) =>
    Columna.Nombre.toLowerCase() === 'estatus');
  if (IndiceUsuario < 0 || IndiceEmpresaPrincipal < 0) return;
  const CodigosUsuario = [...new Set(TablaMembresia.Registros
    .filter((Registro) =>
      Number(Registro[IndiceEmpresaPrincipal]) === 1 &&
      (IndiceEstatus < 0 || Number(Registro[IndiceEstatus]) === 1))
    .map((Registro) => String(Registro[IndiceUsuario])))];
  if (!CodigosUsuario.length) return;

  const EmpresasPrincipalesExistentes = new Set();
  for (let Inicio = 0; Inicio < CodigosUsuario.length; Inicio += TamanoLoteParametros) {
    const Lote = CodigosUsuario.slice(Inicio, Inicio + TamanoLoteParametros);
    const Filas = await EjecutarConsulta(`
      SELECT CodigoUsuario
      FROM [Ad].[UsuarioEmpresa]
      WHERE CodigoUsuario IN (:Codigos)
        AND EsEmpresaPrincipal = 1
        AND Estatus = 1;
    `, { replacements: { Codigos: Lote }, transaction: Transaccion });
    for (const Fila of Filas) EmpresasPrincipalesExistentes.add(String(Fila.CodigoUsuario));
  }
  for (const Registro of TablaMembresia.Registros) {
    if (EmpresasPrincipalesExistentes.has(String(Registro[IndiceUsuario]))) {
      Registro[IndiceEmpresaPrincipal] = 0;
    }
  }
};

const ObtenerRestriccionesTablas = (Relaciones, PaqueteTablas) => {
  const TablasConDatos = new Set(PaqueteTablas
    .filter((Tabla) => Tabla.Registros.length)
    .map((Tabla) => ClaveTabla(Tabla.Esquema, Tabla.Tabla)));
  return Relaciones.filter((Relacion) =>
    TablasConDatos.has(ClaveTabla(Relacion.EsquemaHija, Relacion.TablaHija)));
};

const CambiarEstadoRestricciones = async (Restricciones, Transaccion, Habilitar) => {
  for (const Restriccion of Restricciones) {
    const TablaCitada =
      `${CitarIdentificador(Restriccion.EsquemaHija)}.${CitarIdentificador(Restriccion.TablaHija)}`;
    const RestriccionCitada = CitarIdentificador(Restriccion.Restriccion);
    await BaseDatos.query(
      Habilitar
        ? `ALTER TABLE ${TablaCitada} WITH CHECK CHECK CONSTRAINT ${RestriccionCitada};`
        : `ALTER TABLE ${TablaCitada} NOCHECK CONSTRAINT ${RestriccionCitada};`,
      { transaction: Transaccion }
    );
  }
};

const SubirImagenesRestauradas = async (ArchivosFirebase, MapaRutas, ImagenesSubidas) => {
  for (const Imagen of ArchivosFirebase.values()) {
    const Ruta = MapaRutas.get(Imagen.Ruta);
    await GuardarImagenAlmacenamientoEnRuta(Ruta, Imagen.Contenido, Imagen.TipoContenido);
    ImagenesSubidas.push(Ruta);
  }
};

const RestaurarRespaldoEmpresa = async (Archivo, Confirmacion) => {
  if (Confirmacion !== ConfirmacionRestauracionEmpresa) {
    LanzarError(`Debe confirmar la operación enviando "${ConfirmacionRestauracionEmpresa}".`, 400);
  }
  const { Manifiesto, ArchivosFirebase } = DescomprimirManifiesto(
    Archivo,
    ObtenerClaveCifrado(),
    RespaldoBaseDatos.ObtenerLimiteBytes()
  );
  let ImagenesSubidas = [];
  try {
    return await EjecutarEnTransaccion(async (Transaccion) => {
      const { Esquemas, TablasActuales, Relaciones } =
        await ValidarManifiesto(Manifiesto, ArchivosFirebase, Transaccion);
      await ValidarEmpresaNoExiste(Manifiesto, Transaccion);
      const MapaUsuarios = await ObtenerMapaUsuarios(
        Manifiesto.Usuarios,
        Manifiesto.NombreEmpresa,
        Transaccion
      );
      const MapaIdentidades = await CrearMapasIdentidad(TablasActuales, Manifiesto, Transaccion);
      const MapaEmpresa = MapaIdentidades.get('ad.empresa.codigoempresa');
      const CodigoEmpresaOriginal = String(Manifiesto.CodigoEmpresaOriginal);
      const CodigoEmpresaNuevo = MapaEmpresa?.get(CodigoEmpresaOriginal);
      if (!CodigoEmpresaNuevo) {
        LanzarError('No se pudo asignar un nuevo código a la empresa.', 409);
      }
      const { MapaRutas } = await CrearMapaRutasImagenes(Manifiesto, CodigoEmpresaNuevo);
      const TablasTransformadas = TransformarRegistros(
        Manifiesto,
        TablasActuales,
        Relaciones,
        MapaIdentidades,
        MapaUsuarios,
        MapaRutas
      );
      await PreservarEmpresaPrincipalActual(TablasTransformadas, Transaccion);
      const Restricciones = ObtenerRestriccionesTablas(Relaciones, TablasTransformadas);
      const RestriccionNoDisponible = Restricciones.find((Restriccion) =>
        EsVerdadero(Restriccion.Deshabilitada) || EsVerdadero(Restriccion.NoConfiable));
      if (RestriccionNoDisponible) {
        LanzarError(
          `No se puede restaurar mientras la restricción ${RestriccionNoDisponible.Restriccion} esté deshabilitada o no confiable.`,
          409
        );
      }

      await CambiarEstadoRestricciones(Restricciones, Transaccion, false);
      await SubirImagenesRestauradas(ArchivosFirebase, MapaRutas, ImagenesSubidas);
      const PaquetePorTabla = new Map(TablasTransformadas.map((Tabla) => [
        ClaveTabla(Tabla.Esquema, Tabla.Tabla),
        Tabla
      ]));
      const Ordenadas = [...TablasActuales].sort((A, B) => {
        const ClaveA = ClaveTabla(A.Esquema, A.Tabla);
        const ClaveB = ClaveTabla(B.Esquema, B.Tabla);
        if (ClaveA === ClaveTabla('Ad', 'Empresa')) return -1;
        if (ClaveB === ClaveTabla('Ad', 'Empresa')) return 1;
        return ClaveA.localeCompare(ClaveB);
      });
      for (const Tabla of Ordenadas) {
        const Paquete = PaquetePorTabla.get(ClaveTabla(Tabla.Esquema, Tabla.Tabla));
        if (Paquete?.Registros.length) {
          await Herramientas.InsertarRegistros(Tabla, Paquete, Transaccion);
        }
      }
      await CambiarEstadoRestricciones(Restricciones, Transaccion, true);
      return {
        CodigoEmpresaOriginal: Number(CodigoEmpresaOriginal),
        CodigoEmpresa: Number(CodigoEmpresaNuevo),
        NombreEmpresa: Manifiesto.NombreEmpresa,
        TablasRestauradas: TablasTransformadas.filter((Tabla) => Tabla.TotalRegistros > 0).length,
        RegistrosRestaurados: TablasTransformadas.reduce((Total, Tabla) => Total + Tabla.TotalRegistros, 0),
        UsuariosReasignados: MapaUsuarios.size,
        ImagenesRestauradas: ArchivosFirebase.size
      };
    });
  } catch (Error) {
    if (ImagenesSubidas.length) {
      try {
        await EliminarImagenesAplicacionAlmacenamiento(ImagenesSubidas);
      } catch (ErrorLimpieza) {
        Error.message += ' También falló la limpieza de imágenes que se habían subido durante la operación.';
        Error.innerError = ErrorLimpieza;
      }
    }
    throw Error;
  }
};

const ObtenerRutasCompartidas = async (CodigoEmpresa, Manifiesto, Transaccion, RutasAdicionales = []) => {
  const Referencias = ObtenerReferenciasImagenesEmpresa(Manifiesto.Tablas);
  const Rutas = [...new Set([
    ...Referencias.map((Referencia) => Referencia.Ruta),
    ...RutasAdicionales
  ])];
  if (!Rutas.length) return new Set();
  const Compartidas = new Set();
  for (let Inicio = 0; Inicio < Rutas.length; Inicio += TamanoLoteParametros) {
    const Lote = Rutas.slice(Inicio, Inicio + TamanoLoteParametros);
    const Logo = await EjecutarConsulta(`
      SELECT ImagenUrl AS Ruta
      FROM [Ad].[Empresa]
      WHERE CodigoEmpresa <> :CodigoEmpresa AND ImagenUrl IN (:Rutas);
    `, { replacements: { CodigoEmpresa, Rutas: Lote }, transaction: Transaccion });
    for (const Fila of Logo) Compartidas.add(Fila.Ruta);
  }

  const TablaImagen = Manifiesto.Tablas.find((Tabla) =>
    ClaveTabla(Tabla.Esquema, Tabla.Tabla) === ClaveTabla('Qa', 'ComentarioEjecucionImagen'));
  if (TablaImagen) {
    const ClavePrimaria = TablaImagen.Columnas.find((Columna) =>
      Columna.Insertable && Columna.OrdenClavePrimaria === 1);
    if (ClavePrimaria) {
      const RegistrosIncluidos = new Set(TablaImagen.Registros.map((Registro) =>
        String(Registro[TablaImagen.Columnas.filter((Columna) => Columna.Insertable)
          .findIndex((Columna) => Columna.Nombre === ClavePrimaria.Nombre)])));
      for (let Inicio = 0; Inicio < Rutas.length; Inicio += TamanoLoteParametros) {
        const Lote = Rutas.slice(Inicio, Inicio + TamanoLoteParametros);
        const OtrasImagenes = await EjecutarConsulta(`
          SELECT [${ClavePrimaria.Nombre.replace(/]/g, ']]')}] AS Codigo, [RutaImagen] AS Ruta
          FROM [Qa].[ComentarioEjecucionImagen]
          WHERE [RutaImagen] IN (:Rutas);
        `, { replacements: { Rutas: Lote }, transaction: Transaccion });
        for (const Fila of OtrasImagenes) {
          if (!RegistrosIncluidos.has(String(Fila.Codigo))) Compartidas.add(Fila.Ruta);
        }
      }
    }
  }
  return Compartidas;
};

const EliminarDatosEmpresa = async (CodigoEmpresa, Confirmacion) => {
  if (Confirmacion !== ConfirmacionEliminarEmpresa) {
    LanzarError(`Debe confirmar la operación enviando "${ConfirmacionEliminarEmpresa}".`, 400);
  }
  if (!Number.isSafeInteger(Number(CodigoEmpresa)) || Number(CodigoEmpresa) < 1) {
    LanzarError('CodigoEmpresa debe ser un entero positivo.', 400);
  }
  let EstadoTemporal;
  let Resultado;
  try {
    Resultado = await EjecutarEnTransaccion(async (Transaccion) => {
      const Esquemas = ObtenerEsquemasEmpresa();
      const TablasActuales = await Herramientas.ObtenerTablasYColumnas(Esquemas, Transaccion);
      const Relaciones = await ObtenerRelaciones(Transaccion);
      const { RegistrosPorTabla } = await ObtenerDatosEmpresa(
        Number(CodigoEmpresa),
        Esquemas,
        TablasActuales,
        Relaciones,
        Transaccion
      );
      const PaqueteTablas = TablasActuales.map((Tabla) => ({
        Esquema: Tabla.Esquema,
        Tabla: Tabla.Tabla,
        Columnas: Tabla.Columnas,
        Registros: [...(RegistrosPorTabla.get(ClaveTabla(Tabla.Esquema, Tabla.Tabla))?.values() || [])]
      }));
      const Manifiesto = { Tablas: PaqueteTablas };
      const Referencias = ObtenerReferenciasImagenesEmpresa(PaqueteTablas);
      const RutasPrefijoEmpresa = await ListarImagenesEmpresaAlmacenamiento(Number(CodigoEmpresa));
      const Compartidas = await ObtenerRutasCompartidas(
        Number(CodigoEmpresa),
        Manifiesto,
        Transaccion,
        RutasPrefijoEmpresa
      );
      const RutasImagenes = [...new Set([
        ...Referencias.map((Referencia) => Referencia.Ruta),
        ...RutasPrefijoEmpresa
      ]
        .filter((Ruta) => !Compartidas.has(Ruta)))];
      const Restricciones = Relaciones.filter((Relacion) =>
        RegistrosPorTabla.get(ClaveTabla(Relacion.EsquemaHija, Relacion.TablaHija))?.size);
      const RestriccionNoDisponible = Restricciones.find((Restriccion) =>
        EsVerdadero(Restriccion.Deshabilitada) || EsVerdadero(Restriccion.NoConfiable));
      if (RestriccionNoDisponible) {
        LanzarError(
          `No se puede eliminar mientras la restricción ${RestriccionNoDisponible.Restriccion} esté deshabilitada o no confiable.`,
          409
        );
      }

      EstadoTemporal = await PrepararRespaldoTemporalImagenes(RutasImagenes);
      const ImagenesEliminadas = await EliminarImagenesAplicacionAlmacenamiento(RutasImagenes);
      await CambiarEstadoRestricciones(Restricciones, Transaccion, false);
      for (const Tabla of [...TablasActuales].sort((A, B) =>
        ClaveTabla(A.Esquema, A.Tabla).localeCompare(ClaveTabla(B.Esquema, B.Tabla)))) {
        if (!RegistrosPorTabla.get(ClaveTabla(Tabla.Esquema, Tabla.Tabla))?.size) continue;
        const NombreTabla = `${CitarIdentificador(Tabla.Esquema)}.${CitarIdentificador(Tabla.Tabla)}`;
        const ColumnaEmpresa = ObtenerColumna(Tabla, 'CodigoEmpresa');
        if (ClaveTabla(Tabla.Esquema, Tabla.Tabla) === ClaveTabla('Ad', 'Empresa')) {
          await BaseDatos.query(
            `DELETE FROM ${NombreTabla} WHERE [CodigoEmpresa] = :CodigoEmpresa;`,
            { replacements: { CodigoEmpresa: Number(CodigoEmpresa) }, transaction: Transaccion }
          );
        } else if (ColumnaEmpresa) {
          await BaseDatos.query(
            `DELETE FROM ${NombreTabla} WHERE ${CitarIdentificador(ColumnaEmpresa.Nombre)} = :CodigoEmpresa;`,
            { replacements: { CodigoEmpresa: Number(CodigoEmpresa) }, transaction: Transaccion }
          );
        } else {
          const Registros = [...RegistrosPorTabla.get(ClaveTabla(Tabla.Esquema, Tabla.Tabla)).values()];
          const IndicesPk = Tabla.ClavesPrimarias.map((Columna) =>
            ObtenerIndiceColumna(Tabla, Columna.Nombre));
          const FilasPorConsulta = Math.max(1, Math.floor(1800 / IndicesPk.length));
          for (let Inicio = 0; Inicio < Registros.length; Inicio += FilasPorConsulta) {
            const Lote = Registros.slice(Inicio, Inicio + FilasPorConsulta);
            const LoteReplacements = {};
            const LoteCondiciones = Lote.map((Registro, IndiceFila) => {
              const Partes = IndicesPk.map((IndiceColumna, IndicePk) => {
                const Marcador = `Valor_${IndiceFila}_${IndicePk}`;
                LoteReplacements[Marcador] = Herramientas.DeserializarValor(
                  Registro[IndiceColumna],
                  Tabla.ColumnasInsertables[IndiceColumna]
                );
                return `${CitarIdentificador(Tabla.ClavesPrimarias[IndicePk].Nombre)} = :${Marcador}`;
              });
              return `(${Partes.join(' AND ')})`;
            });
            await BaseDatos.query(
              `DELETE FROM ${NombreTabla} WHERE ${LoteCondiciones.join(' OR ')};`,
              { replacements: LoteReplacements, transaction: Transaccion }
            );
          }
        }
      }
      await CambiarEstadoRestricciones(Restricciones, Transaccion, true);
      return {
        CodigoEmpresa: Number(CodigoEmpresa),
        TablasEliminadas: RegistrosPorTabla.size,
        RegistrosEliminados: [...RegistrosPorTabla.values()]
          .reduce((Total, Registros) => Total + Registros.size, 0),
        ImagenesFirebaseEliminadas: ImagenesEliminadas,
        UsuariosConservados: true
      };
    });
  } catch (Error) {
    if (EstadoTemporal?.RutasRespaldadas?.length) {
      try {
        await RestaurarRespaldoTemporalImagenes(EstadoTemporal);
      } catch (ErrorRestauracion) {
        Error.message += ' También falló la recuperación de imágenes tras cancelar la eliminación.';
        Error.innerError = ErrorRestauracion;
      }
    }
    if (EstadoTemporal?.Token) {
      try {
        await EliminarArchivosTemporalesRestauracion(EstadoTemporal.Token);
      } catch (ErrorLimpieza) {
        Error.message += ' También falló la limpieza de archivos temporales en Firebase.';
        Error.innerError = ErrorLimpieza;
      }
    }
    throw Error;
  }
  if (EstadoTemporal?.Token) {
    try {
      await EliminarArchivosTemporalesRestauracion(EstadoTemporal.Token);
    } catch (ErrorLimpieza) {
      const ErrorParcial = new Error(
        'Los datos y las imágenes de la empresa se eliminaron, pero quedaron copias temporales en Firebase.'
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
  CrearRespaldoEmpresa,
  RestaurarRespaldoEmpresa,
  EliminarDatosEmpresa,
  ConfirmacionRestauracionEmpresa,
  ConfirmacionEliminarEmpresa,
  HerramientasInternas: {
    TransformarRegistros
  }
};
