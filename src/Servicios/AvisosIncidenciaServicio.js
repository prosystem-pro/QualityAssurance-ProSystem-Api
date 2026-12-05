const {
  EjecucionPrueba, EjecucionPruebaDetalle, Incidencia, IncidenciaEvento, IncidenciaLectura,
  IncidenciaUsuario, Usuario
} = require('../Modelos/Relaciones');
const { Op, fn, col } = require('sequelize');
const { LanzarError } = require('../Utilidades/ErrorServicios');
const {
  ValidarAccesoEmpresa, ValidarEntero, ObtenerCodigoUsuarioAutenticado, ObtenerAsociacion
} = require('./EjecucionPruebaServicio');
const BloquearIncidencia = require('./BloquearIncidencia');
const EstadosIncidencia = require('../Utilidades/EstadosIncidencia');

const ObtenerDetalles = async (Codigo, CodigoEmpresa, Transaccion) => {
  const Ejecucion = await EjecucionPrueba.findOne({
    where: { CodigoEjecucionPrueba: Codigo, CodigoEmpresa, Estatus: 1 },
    attributes: ['CodigoEjecucionPrueba'],
    transaction: Transaccion
  });
  if (!Ejecucion) throw LanzarError('Ejecución de prueba no encontrada.', 404);
  return EjecucionPruebaDetalle.findAll({
    where: { CodigoEjecucionPrueba: Codigo, Estatus: 1 },
    attributes: ['CodigoEjecucionPruebaDetalle'],
    transaction: Transaccion
  });
};

const ListadoIncidenciasEjecucion = async (CodigoSolicitado, CodigoEmpresaSolicitado, DatosUsuario) => {
  const CodigoEmpresa = await ValidarAccesoEmpresa(CodigoEmpresaSolicitado, DatosUsuario);
  const CodigoUsuario = ObtenerCodigoUsuarioAutenticado(DatosUsuario);
  const Codigo = ValidarEntero(CodigoSolicitado, 'Codigo');
  const Detalles = await ObtenerDetalles(Codigo, CodigoEmpresa);
  const CodigosDetalle = Detalles.map((Detalle) => Detalle.CodigoEjecucionPruebaDetalle);
  if (!CodigosDetalle.length) return [];
  const Incidencias = await Incidencia.findAll({
    where: { CodigoEjecucionPruebaDetalle: { [Op.in]: CodigosDetalle }, Estatus: 1 },
    attributes: ['CodigoIncidencia', 'CodigoEjecucionPruebaDetalle', 'CodigoExterno', 'Titulo', 'Estado'],
    order: [['CodigoIncidencia', 'ASC']]
  });
  if (!Incidencias.length) return [];
  const Codigos = Incidencias.map((Registro) => Registro.CodigoIncidencia);
  const AsociacionUsuario = ObtenerAsociacion(IncidenciaUsuario, Usuario, 'BelongsTo', 'CodigoUsuario');
  const [Eventos, Lecturas, Asignaciones] = await Promise.all([
    IncidenciaEvento.findAll({
      attributes: ['CodigoIncidencia', [fn('MAX', col('CodigoEvento')), 'UltimoEvento']],
      where: { CodigoIncidencia: { [Op.in]: Codigos } },
      group: ['CodigoIncidencia'],
      raw: true
    }),
    IncidenciaLectura.findAll({
      attributes: ['CodigoIncidencia', 'UltimoEventoLeido'],
      where: { CodigoIncidencia: { [Op.in]: Codigos }, CodigoUsuario },
      raw: true
    }),
    IncidenciaUsuario.findAll({
      attributes: ['CodigoIncidencia', 'CodigoUsuario'],
      where: { CodigoIncidencia: { [Op.in]: Codigos }, Estatus: 1 },
      include: [{
        association: AsociacionUsuario,
        attributes: ['NombreUsuario'],
        required: false
      }],
      order: [['FechaAsignacion', 'ASC'], ['CodigoIncidenciaUsuario', 'ASC']]
    })
  ]);
  const Ultimos = new Map(Eventos.map((Evento) => [Evento.CodigoIncidencia, Evento.UltimoEvento]));
  const Leidos = new Map(Lecturas.map((Lectura) => [Lectura.CodigoIncidencia, Lectura.UltimoEventoLeido]));
  const UsuariosPorIncidencia = new Map();
  for (const Asignacion of Asignaciones) {
    const UsuarioAsignado = Asignacion[AsociacionUsuario.as];
    if (!UsuarioAsignado) {
      throw LanzarError('No se encontró el usuario de una asignación de incidencia.', 500, 'Configuracion');
    }
    if (!UsuariosPorIncidencia.has(Asignacion.CodigoIncidencia)) {
      UsuariosPorIncidencia.set(Asignacion.CodigoIncidencia, []);
    }
    UsuariosPorIncidencia.get(Asignacion.CodigoIncidencia).push({
      CodigoUsuario: Asignacion.CodigoUsuario,
      NombreUsuario: UsuarioAsignado.NombreUsuario
    });
  }
  // Consultar el estado después del evento evita marcar como visto un cambio aún no mostrado.
  const IncidenciasActuales = await Incidencia.findAll({
    where: { CodigoIncidencia: { [Op.in]: Codigos }, CodigoEjecucionPruebaDetalle: { [Op.in]: CodigosDetalle }, Estatus: 1 },
    attributes: ['CodigoIncidencia', 'CodigoEjecucionPruebaDetalle', 'CodigoExterno', 'Titulo', 'Estado'],
    order: [['CodigoIncidencia', 'ASC']]
  });
  const Grupos = new Map();
  for (const Registro of IncidenciasActuales) {
    const Ultimo = Ultimos.get(Registro.CodigoIncidencia) || null;
    const Pendiente = Ultimo !== null && Ultimo > (Leidos.get(Registro.CodigoIncidencia) || 0);
    if (!Grupos.has(Registro.CodigoEjecucionPruebaDetalle)) {
      Grupos.set(Registro.CodigoEjecucionPruebaDetalle, []);
    }
    Grupos.get(Registro.CodigoEjecucionPruebaDetalle).push({
      CodigoIncidencia: Registro.CodigoIncidencia,
      CodigoExterno: Registro.CodigoExterno,
      Titulo: Registro.Titulo,
      Estado: Registro.Estado,
      NombreEstado: EstadosIncidencia[Registro.Estado] ?? null,
      TieneCambiosPendientes: Pendiente,
      UltimoEventoPendiente: Pendiente ? Ultimo : null,
      UsuariosAsignados: UsuariosPorIncidencia.get(Registro.CodigoIncidencia) || []
    });
  }
  return [...Grupos].map(([CodigoEjecucionPruebaDetalle, Incidencias]) =>
    ({ CodigoEjecucionPruebaDetalle, Incidencias }));
};

const MarcarIncidenciaLeida = async (CodigoSolicitado, IncidenciaSolicitada, Datos, CodigoEmpresaSolicitado, DatosUsuario) => {
  const CodigoEmpresa = await ValidarAccesoEmpresa(CodigoEmpresaSolicitado, DatosUsuario);
  const CodigoUsuario = ObtenerCodigoUsuarioAutenticado(DatosUsuario);
  const Codigo = ValidarEntero(CodigoSolicitado, 'Codigo');
  const CodigoIncidencia = ValidarEntero(IncidenciaSolicitada, 'CodigoIncidencia');
  if (typeof Datos?.HastaEvento !== 'number' &&
      !(typeof Datos?.HastaEvento === 'string' && /^\d+$/.test(Datos.HastaEvento))) {
    throw LanzarError('HastaEvento debe ser un identificador de evento válido.', 400);
  }
  const HastaEvento = ValidarEntero(Datos?.HastaEvento, 'HastaEvento');
  if (HastaEvento > 2147483647) {
    throw LanzarError('HastaEvento debe ser un identificador de evento válido.', 400);
  }
  return Incidencia.sequelize.transaction(async (Transaccion) => {
    const Detalles = await ObtenerDetalles(Codigo, CodigoEmpresa, Transaccion);
    const CodigosDetalle = Detalles.map((Detalle) => Detalle.CodigoEjecucionPruebaDetalle);
    const Registro = CodigosDetalle.length && await Incidencia.findOne({
      where: { CodigoIncidencia, CodigoEjecucionPruebaDetalle: { [Op.in]: CodigosDetalle }, Estatus: 1 },
      attributes: ['CodigoIncidencia'],
      transaction: Transaccion
    });
    if (!Registro) throw LanzarError('Incidencia no encontrada en la ejecución.', 404);
    await BloquearIncidencia(CodigoIncidencia, Transaccion);
    const Evento = await IncidenciaEvento.findOne({
      where: { CodigoEvento: HastaEvento, CodigoIncidencia },
      attributes: ['CodigoEvento'],
      transaction: Transaccion
    });
    if (!Evento) throw LanzarError('El evento no pertenece a la incidencia.', 400);
    const Lectura = await IncidenciaLectura.findOne({
      where: { CodigoIncidencia, CodigoUsuario },
      transaction: Transaccion
    });
    let UltimoEventoLeido = HastaEvento;
    if (Lectura) {
      UltimoEventoLeido = Math.max(Lectura.UltimoEventoLeido || 0, HastaEvento);
      if (UltimoEventoLeido !== Lectura.UltimoEventoLeido) {
        await Lectura.update({ UltimoEventoLeido, FechaLectura: fn('getdate') }, { transaction: Transaccion });
      }
    } else {
      await IncidenciaLectura.create({ CodigoIncidencia, CodigoUsuario, UltimoEventoLeido }, { transaction: Transaccion });
    }
    return { CodigoIncidencia, UltimoEventoLeido };
  });
};

module.exports = { ListadoIncidenciasEjecucion, MarcarIncidenciaLeida };
