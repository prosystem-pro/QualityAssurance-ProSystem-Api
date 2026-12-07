const BaseDatos = require('../BaseDatos/ConexionBaseDatos');
const { QueryTypes } = require('sequelize');
const { LanzarError } = require('../Utilidades/ErrorServicios');
const {
  ListarImagenesAplicacionAlmacenamiento,
  EliminarImagenesAplicacionAlmacenamiento
} = require('./SubirImagenServicio');

const Confirmaciones = {
  LimpiarRegistros: 'LIMPIAR_REGISTROS',
  VaciarTotal: 'VACIAR_BASE_DATOS',
  LimpiarReplica: 'LIMPIAR_REPLICA_CLIENTE'
};

const TablasReplica = [
  { Esquema: 'Ad', Tabla: 'Empresa' },
  { Esquema: 'Ad', Tabla: 'Pagos' },
  { Esquema: 'Ad', Tabla: 'UsuarioEmpresa' },
  { Esquema: 'Ad', Tabla: 'PermisoRolRecurso' },
  { Esquema: 'Ad', Tabla: 'Permiso' },
  { Esquema: 'Ad', Tabla: 'Recurso' },
  { Esquema: 'Ad', Tabla: 'Rol' },
  { Esquema: 'Ad', Tabla: 'TipoEmpresa' },
  { Esquema: 'Qa', Tabla: 'Carpeta' },
  { Esquema: 'Qa', Tabla: 'CasoPrueba' },
  { Esquema: 'Qa', Tabla: 'CasoPruebaPaso' },
  { Esquema: 'Qa', Tabla: 'EjecucionPrueba' },
  { Esquema: 'Qa', Tabla: 'EjecucionPruebaDetalle' },
  { Esquema: 'Qa', Tabla: 'EjecucionPruebaPaso' },
  { Esquema: 'Qa', Tabla: 'ComentarioEjecucionDetalle' },
  { Esquema: 'Qa', Tabla: 'ComentarioEjecucionImagen' },
  { Esquema: 'Qa', Tabla: 'Incidencia' },
  { Esquema: 'Qa', Tabla: 'IncidenciaEvento' },
  { Esquema: 'Qa', Tabla: 'IncidenciaLectura' },
  { Esquema: 'Qa', Tabla: 'IncidenciaUsuario' },
  { Esquema: 'Ad', Tabla: 'Usuario' }
];

const TablasCatalogoReplica = [
  { Esquema: 'Qa', Tabla: 'EstadoCaso' },
  { Esquema: 'Qa', Tabla: 'Prioridad' },
  { Esquema: 'Qa', Tabla: 'ResultadoEjecucion' },
  { Esquema: 'Qa', Tabla: 'TipoPrueba' }
];

const EsquemasReplica = ['Ad', 'Qa'];
const ClaveTabla = ({ Esquema, Tabla }) => `${Esquema.toLowerCase()}.${Tabla.toLowerCase()}`;
const TablasReplicaCompletamenteEliminadas = TablasReplica.filter(
  ({ Esquema, Tabla }) => !(Esquema === 'Ad' && Tabla === 'Usuario')
);
const TablasReplicaParaLimpiar = new Set(TablasReplicaCompletamenteEliminadas.map(ClaveTabla));
const TablasReplicaObjetivo = new Set(TablasReplica.map(ClaveTabla));

const CitarIdentificador = (Identificador) =>
  `[${String(Identificador).replace(/]/g, ']]')}]`;

const ObtenerEsquemasConfigurados = () => {
  const Configuracion = process.env.ESQUEMAS_TABLAS;
  if (typeof Configuracion !== 'string' || Configuracion.trim() === '') {
    LanzarError('Configure ESQUEMAS_TABLAS en el entorno antes de usar el mantenimiento.', 500, 'Configuracion');
  }

  const Esquemas = Configuracion.split(',').map((Esquema) => Esquema.trim());
  const EsquemasNormalizados = Esquemas.map((Esquema) => Esquema.toLowerCase());
  if (
    Esquemas.some((Esquema) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(Esquema)) ||
    new Set(EsquemasNormalizados).size !== Esquemas.length ||
    EsquemasNormalizados.some((Esquema) =>
      ['dbo', 'sys', 'information_schema'].includes(Esquema))
  ) {
    LanzarError('ESQUEMAS_TABLAS contiene nombres inválidos, repetidos o reservados.', 500, 'Configuracion');
  }
  return Esquemas;
};

const EjecutarConsulta = (Consulta, Esquemas, Transaccion) =>
  BaseDatos.query(Consulta, {
    replacements: { Esquemas },
    type: QueryTypes.SELECT,
    transaction: Transaccion
  });

const AdquirirBloqueo = async (Transaccion) => {
  const Resultado = await BaseDatos.query(`
    DECLARE @ResultadoBloqueo INT;
    EXEC @ResultadoBloqueo = sys.sp_getapplock
      @Resource = N'QualityAssurance.MantenimientoBaseDatos',
      @LockMode = 'Exclusive',
      @LockOwner = 'Transaction',
      @LockTimeout = 0;
    SELECT @ResultadoBloqueo AS ResultadoBloqueo;
  `, { type: QueryTypes.SELECT, transaction: Transaccion });

  if (!Resultado.length || Resultado[0].ResultadoBloqueo < 0) {
    LanzarError('Ya hay una operación de mantenimiento de base de datos en curso.', 409);
  }
};

const ValidarEsquemasExistentes = async (Esquemas, Transaccion) => {
  const Filas = await EjecutarConsulta(`
    SELECT name AS Nombre
    FROM sys.schemas
    WHERE name IN (:Esquemas);
  `, Esquemas, Transaccion);
  const Existentes = new Set(Filas.map((Fila) => Fila.Nombre.toLowerCase()));
  const Faltantes = Esquemas.filter((Esquema) => !Existentes.has(Esquema.toLowerCase()));
  if (Faltantes.length) {
    LanzarError(`No existen los esquemas configurados: ${Faltantes.join(', ')}.`, 409, 'Configuracion');
  }
};

const ObtenerTablas = (Esquemas, Transaccion) => EjecutarConsulta(`
  SELECT s.name AS Esquema, t.name AS Tabla
  FROM sys.tables t
  INNER JOIN sys.schemas s ON s.schema_id = t.schema_id
  WHERE s.name IN (:Esquemas)
    AND t.is_ms_shipped = 0
  ORDER BY s.name, t.name;
`, Esquemas, Transaccion);

const ValidarSinReferenciasExternas = async (Esquemas, Transaccion) => {
  const Referencias = await EjecutarConsulta(`
    SELECT
      fk.name AS Restriccion,
      esquemaPadre.name AS EsquemaPadre,
      tablaPadre.name AS TablaPadre,
      esquemaReferenciado.name AS EsquemaReferenciado,
      tablaReferenciada.name AS TablaReferenciada
    FROM sys.foreign_keys fk
    INNER JOIN sys.tables tablaPadre ON tablaPadre.object_id = fk.parent_object_id
    INNER JOIN sys.schemas esquemaPadre ON esquemaPadre.schema_id = tablaPadre.schema_id
    INNER JOIN sys.tables tablaReferenciada ON tablaReferenciada.object_id = fk.referenced_object_id
    INNER JOIN sys.schemas esquemaReferenciado ON esquemaReferenciado.schema_id = tablaReferenciada.schema_id
    WHERE esquemaReferenciado.name IN (:Esquemas)
      AND esquemaPadre.name NOT IN (:Esquemas);
  `, Esquemas, Transaccion);

  if (Referencias.length) {
    const Referencia = Referencias[0];
    LanzarError(
      `No se puede vaciar la operación: ${Referencia.EsquemaPadre}.${Referencia.TablaPadre} ` +
      `tiene una clave foránea hacia ${Referencia.EsquemaReferenciado}.${Referencia.TablaReferenciada}, ` +
      'fuera de ESQUEMAS_TABLAS.',
      409
    );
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
`, Esquemas, Transaccion);

const ObtenerIdentidades = (Esquemas, Transaccion) => EjecutarConsulta(`
  SELECT s.name AS Esquema, t.name AS Tabla
  FROM sys.identity_columns ic
  INNER JOIN sys.tables t ON t.object_id = ic.object_id
  INNER JOIN sys.schemas s ON s.schema_id = t.schema_id
  WHERE s.name IN (:Esquemas)
  GROUP BY s.name, t.name;
`, Esquemas, Transaccion);

const ObtenerReferenciasReplica = (Transaccion) => BaseDatos.query(`
  SELECT
    fk.name AS Restriccion,
    esquemaPadre.name AS EsquemaPadre,
    tablaPadre.name AS TablaPadre,
    columnaPadre.name AS ColumnaPadre,
    columnaPadre.is_nullable AS AdmiteNulo,
    esquemaReferenciado.name AS EsquemaReferenciado,
    tablaReferenciada.name AS TablaReferenciada
  FROM sys.foreign_keys fk
  INNER JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id = fk.object_id
  INNER JOIN sys.tables tablaPadre ON tablaPadre.object_id = fk.parent_object_id
  INNER JOIN sys.schemas esquemaPadre ON esquemaPadre.schema_id = tablaPadre.schema_id
  INNER JOIN sys.columns columnaPadre
    ON columnaPadre.object_id = tablaPadre.object_id
    AND columnaPadre.column_id = fkc.parent_column_id
  INNER JOIN sys.tables tablaReferenciada ON tablaReferenciada.object_id = fk.referenced_object_id
  INNER JOIN sys.schemas esquemaReferenciado ON esquemaReferenciado.schema_id = tablaReferenciada.schema_id
  WHERE esquemaPadre.name IN (:Esquemas)
     OR esquemaReferenciado.name IN (:Esquemas);
`, {
  replacements: { Esquemas: EsquemasReplica },
  type: QueryTypes.SELECT,
  transaction: Transaccion
});

const ValidarTablasReplica = (TablasExistentes) => {
  const Existentes = new Set(TablasExistentes.map(ClaveTabla));
  const Faltantes = [...TablasReplica, ...TablasCatalogoReplica]
    .filter((Tabla) => !Existentes.has(ClaveTabla(Tabla)));
  if (Faltantes.length) {
    LanzarError(
      `No se puede limpiar la réplica; faltan tablas requeridas: ${
        Faltantes.map(({ Esquema, Tabla }) => `${Esquema}.${Tabla}`).join(', ')
      }.`,
      409,
      'Configuracion'
    );
  }
};

const ValidarYDesvincularSuperAdmins = async (Referencias, Transaccion) => {
  const SuperAdmins = await BaseDatos.query(`
    SELECT CodigoUsuario
    FROM [Ad].[Usuario]
    WHERE SuperAdmin = 1;
  `, { type: QueryTypes.SELECT, transaction: Transaccion });

  if (!SuperAdmins.length) {
    LanzarError('No se encontró ningún SuperAdmin para conservar.', 409);
  }

  const ReferenciasExternas = Referencias.filter((Referencia) => {
    const TablaReferenciada = ClaveTabla({
      Esquema: Referencia.EsquemaReferenciado,
      Tabla: Referencia.TablaReferenciada
    });
    const TablaPadre = ClaveTabla({
      Esquema: Referencia.EsquemaPadre,
      Tabla: Referencia.TablaPadre
    });
    return TablasReplicaObjetivo.has(TablaReferenciada) &&
      !TablasReplicaCompletamenteEliminadas.some((Tabla) => ClaveTabla(Tabla) === TablaPadre) &&
      TablaPadre !== 'ad.usuario';
  });

  if (ReferenciasExternas.length) {
    const Referencia = ReferenciasExternas[0];
    LanzarError(
      `No se puede limpiar la réplica: ${Referencia.EsquemaPadre}.${Referencia.TablaPadre} ` +
      `referencia ${Referencia.EsquemaReferenciado}.${Referencia.TablaReferenciada}, ` +
      'pero esa tabla no está incluida en la limpieza.',
      409
    );
  }

  const ReferenciasSuperAdmin = Referencias.filter((Referencia) =>
    Referencia.EsquemaPadre.toLowerCase() === 'ad' &&
    Referencia.TablaPadre.toLowerCase() === 'usuario' &&
    TablasReplicaObjetivo.has(ClaveTabla({
      Esquema: Referencia.EsquemaReferenciado,
      Tabla: Referencia.TablaReferenciada
    }))
  );
  const ColumnasSuperAdmin = new Map();
  for (const Referencia of ReferenciasSuperAdmin) {
    if (!Referencia.AdmiteNulo) {
      const ReferenciaActiva = await BaseDatos.query(`
        SELECT TOP (1) CodigoUsuario
        FROM [Ad].[Usuario]
        WHERE SuperAdmin = 1
          AND ${CitarIdentificador(Referencia.ColumnaPadre)} IS NOT NULL;
      `, { type: QueryTypes.SELECT, transaction: Transaccion });
      if (ReferenciaActiva.length) {
        LanzarError(
          `No se puede conservar el SuperAdmin: la referencia ${Referencia.Restriccion} ` +
          'no permite valores nulos.',
          409
        );
      }
      continue;
    }
    ColumnasSuperAdmin.set(Referencia.ColumnaPadre, true);
  }

  for (const Columna of ColumnasSuperAdmin.keys()) {
    const ColumnaCitada = CitarIdentificador(Columna);
    await BaseDatos.query(
      `UPDATE [Ad].[Usuario] SET ${ColumnaCitada} = NULL ` +
      `WHERE SuperAdmin = 1 AND ${ColumnaCitada} IS NOT NULL;`,
      { transaction: Transaccion }
    );
  }

  return SuperAdmins;
};

const EjecutarEnTransaccion = async (Accion) => {
  const Transaccion = await BaseDatos.transaction();
  try {
    await AdquirirBloqueo(Transaccion);
    const Resultado = await Accion(Transaccion);
    await Transaccion.commit();
    return Resultado;
  } catch (Error) {
    if (!Transaccion.finished) await Transaccion.rollback();
    throw Error;
  }
};

const FinalizarLimpiezaImagenes = async (RutasPrevias, Resultado) => {
  try {
    const RutasActuales = await ListarImagenesAplicacionAlmacenamiento();
    const ImagenesEliminadas = await EliminarImagenesAplicacionAlmacenamiento([
      ...RutasPrevias,
      ...RutasActuales
    ]);
    return { ...Resultado, ImagenesFirebaseEliminadas: ImagenesEliminadas };
  } catch (ErrorFirebase) {
    const ErrorParcial = new Error(
      'Los registros de la base de datos se limpiaron, pero no se pudieron eliminar todas las imágenes de Firebase.'
    );
    ErrorParcial.statusCode = 500;
    ErrorParcial.tipo = 'Error';
    ErrorParcial.esControlado = true;
    ErrorParcial.innerError = ErrorFirebase;
    throw ErrorParcial;
  }
};

const LimpiarSoloRegistrosTotal = async (Confirmacion) => {
  if (Confirmacion !== Confirmaciones.LimpiarRegistros) {
    LanzarError(`Debe confirmar la operación enviando "${Confirmaciones.LimpiarRegistros}".`, 400);
  }
  const Esquemas = ObtenerEsquemasConfigurados();
  const RutasImagenesPrevias = await ListarImagenesAplicacionAlmacenamiento();

  const Resultado = await EjecutarEnTransaccion(async (Transaccion) => {
    await ValidarEsquemasExistentes(Esquemas, Transaccion);
    await ValidarSinReferenciasExternas(Esquemas, Transaccion);
    const Tablas = await ObtenerTablas(Esquemas, Transaccion);
    const Restricciones = await ObtenerRestricciones(Esquemas, Transaccion);
    const Identidades = await ObtenerIdentidades(Esquemas, Transaccion);

    for (const Restriccion of Restricciones) {
      if (Restriccion.Deshabilitada) continue;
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

    for (const Identidad of Identidades) {
      const NombreTabla = `[${Identidad.Esquema.replace(/]/g, ']]')}].[${Identidad.Tabla.replace(/]/g, ']]')}]`;
      const NombreEscapado = NombreTabla.replace(/'/g, "''");
      await BaseDatos.query(
        `DBCC CHECKIDENT (N'${NombreEscapado}', RESEED, 0) WITH NO_INFOMSGS;`,
        { transaction: Transaccion }
      );
    }

    for (const Restriccion of Restricciones) {
      if (Restriccion.Deshabilitada) continue;
      const TablaCitada =
        `${CitarIdentificador(Restriccion.Esquema)}.${CitarIdentificador(Restriccion.Tabla)}`;
      const RestriccionCitada = CitarIdentificador(Restriccion.Restriccion);
      const ValidarDatos = !Restriccion.NoConfiable;
      await BaseDatos.query(
        `ALTER TABLE ${TablaCitada} ${ValidarDatos ? 'WITH CHECK ' : ''}` +
        `CHECK CONSTRAINT ${RestriccionCitada};`,
        { transaction: Transaccion }
      );
    }

    return {
      Esquemas,
      TablasVaciadas: Tablas.length,
      IdentidadesReiniciadas: Identidades.length
    };
  });
  return FinalizarLimpiezaImagenes(RutasImagenesPrevias, Resultado);
};

const VaciarTotalBaseDatos = async (Confirmacion) => {
  if (Confirmacion !== Confirmaciones.VaciarTotal) {
    LanzarError(`Debe confirmar la operación enviando "${Confirmaciones.VaciarTotal}".`, 400);
  }
  const Esquemas = ObtenerEsquemasConfigurados();
  const RutasImagenesPrevias = await ListarImagenesAplicacionAlmacenamiento();

  const Resultado = await EjecutarEnTransaccion(async (Transaccion) => {
    await ValidarEsquemasExistentes(Esquemas, Transaccion);
    await ValidarSinReferenciasExternas(Esquemas, Transaccion);
    const Tablas = await ObtenerTablas(Esquemas, Transaccion);
    const Restricciones = await EjecutarConsulta(`
      SELECT s.name AS Esquema, t.name AS Tabla, fk.name AS Restriccion
      FROM sys.foreign_keys fk
      INNER JOIN sys.tables t ON t.object_id = fk.parent_object_id
      INNER JOIN sys.schemas s ON s.schema_id = t.schema_id
      WHERE s.name IN (:Esquemas);
    `, Esquemas, Transaccion);

    for (const Restriccion of Restricciones) {
      await BaseDatos.query(
        `ALTER TABLE ${CitarIdentificador(Restriccion.Esquema)}.${CitarIdentificador(Restriccion.Tabla)} ` +
        `DROP CONSTRAINT ${CitarIdentificador(Restriccion.Restriccion)};`,
        { transaction: Transaccion }
      );
    }

    for (const Tabla of Tablas) {
      await BaseDatos.query(
        `DROP TABLE ${CitarIdentificador(Tabla.Esquema)}.${CitarIdentificador(Tabla.Tabla)};`,
        { transaction: Transaccion }
      );
    }

    for (const Esquema of Esquemas) {
      await BaseDatos.query(`DROP SCHEMA ${CitarIdentificador(Esquema)};`, {
        transaction: Transaccion
      });
    }

    return { EsquemasEliminados: Esquemas, TablasEliminadas: Tablas.length };
  });
  return FinalizarLimpiezaImagenes(RutasImagenesPrevias, Resultado);
};

const LimpiarBaseDatosReplicaCliente = async (Confirmacion) => {
  if (Confirmacion !== Confirmaciones.LimpiarReplica) {
    LanzarError(`Debe confirmar la operación enviando "${Confirmaciones.LimpiarReplica}".`, 400);
  }
  const RutasImagenesPrevias = await ListarImagenesAplicacionAlmacenamiento();

  const Resultado = await EjecutarEnTransaccion(async (Transaccion) => {
    await ValidarEsquemasExistentes(EsquemasReplica, Transaccion);
    const TablasExistentes = await ObtenerTablas(EsquemasReplica, Transaccion);
    ValidarTablasReplica(TablasExistentes);
    const Referencias = await ObtenerReferenciasReplica(Transaccion);
    const SuperAdmins = await ValidarYDesvincularSuperAdmins(Referencias, Transaccion);
    const Restricciones = (await ObtenerRestricciones(EsquemasReplica, Transaccion))
      .filter((Restriccion) => TablasReplicaParaLimpiar.has(ClaveTabla(Restriccion)));
    const Identidades = (await ObtenerIdentidades(EsquemasReplica, Transaccion))
      .filter((Identidad) => TablasReplicaObjetivo.has(ClaveTabla(Identidad)));

    for (const Restriccion of Restricciones) {
      if (Restriccion.Deshabilitada) continue;
      await BaseDatos.query(
        `ALTER TABLE ${CitarIdentificador(Restriccion.Esquema)}.${CitarIdentificador(Restriccion.Tabla)} ` +
        `NOCHECK CONSTRAINT ${CitarIdentificador(Restriccion.Restriccion)};`,
        { transaction: Transaccion }
      );
    }

    await BaseDatos.query(
      'DELETE FROM [Ad].[Usuario] WHERE SuperAdmin IS NULL OR SuperAdmin <> 1;',
      { transaction: Transaccion }
    );

    for (const Tabla of TablasReplicaCompletamenteEliminadas) {
      await BaseDatos.query(
        `DELETE FROM ${CitarIdentificador(Tabla.Esquema)}.${CitarIdentificador(Tabla.Tabla)};`,
        { transaction: Transaccion }
      );
    }

    for (const Restriccion of Restricciones) {
      if (Restriccion.Deshabilitada) continue;
      const TablaCitada =
        `${CitarIdentificador(Restriccion.Esquema)}.${CitarIdentificador(Restriccion.Tabla)}`;
      const ValidarDatos = !Restriccion.NoConfiable;
      await BaseDatos.query(
        `ALTER TABLE ${TablaCitada} ${ValidarDatos ? 'WITH CHECK ' : ''}` +
        `CHECK CONSTRAINT ${CitarIdentificador(Restriccion.Restriccion)};`,
        { transaction: Transaccion }
      );
    }

    for (const Identidad of Identidades) {
      const TablaCitada =
        `${CitarIdentificador(Identidad.Esquema)}.${CitarIdentificador(Identidad.Tabla)}`;
      const EsUsuario = ClaveTabla(Identidad) === 'ad.usuario';
      const Reseed = EsUsuario
        ? Math.max(...SuperAdmins.map((Usuario) => Number(Usuario.CodigoUsuario)))
        : 0;
      const NombreEscapado = TablaCitada.replace(/'/g, "''");
      await BaseDatos.query(
        `DBCC CHECKIDENT (N'${NombreEscapado}', RESEED, ${Reseed}) WITH NO_INFOMSGS;`,
        { transaction: Transaccion }
      );
    }

    return {
      Esquemas: EsquemasReplica,
      TablasVaciadas: TablasReplicaCompletamenteEliminadas.length + 1,
      TablasConservadas: TablasCatalogoReplica,
      UsuariosSuperAdminConservados: SuperAdmins.length
    };
  });
  return FinalizarLimpiezaImagenes(RutasImagenesPrevias, Resultado);
};

module.exports = {
  LimpiarSoloRegistrosTotal,
  VaciarTotalBaseDatos,
  LimpiarBaseDatosReplicaCliente,
  CitarIdentificador,
  ObtenerEsquemasConfigurados
};
