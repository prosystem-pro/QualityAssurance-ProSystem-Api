const {
  Incidencia,
  IncidenciaEvento,
  IncidenciaUsuario,
  EjecucionPrueba,
  EjecucionPruebaDetalle,
  EjecucionPruebaPaso,
  ComentarioEjecucionDetalle,
  ComentarioEjecucionImagen,
  ResultadoEjecucion,
  CasoPrueba,
  CasoPruebaPaso,
  Carpeta,
  Prioridad,
  Rol,
  UsuarioEmpresa,
  Usuario
} = require('../Modelos/Relaciones');
const { LanzarError } = require('../Utilidades/ErrorServicios');
const {
  ValidarAccesoEmpresa,
  ValidarEntero,
  ObtenerAsociacion,
  ObtenerCodigoUsuarioAutenticado,
  ObtenerImagenComentario,
  AgregarComentariosDetalle: AgregarComentariosEjecucion,
  SubirImagenComentario: SubirImagenEjecucion
} = require('./EjecucionPruebaServicio');
const { Op, fn } = require('sequelize');
const { randomBytes } = require('crypto');
const BloquearIncidencia = require('./BloquearIncidencia');
const EstadosIncidencia = require('../Utilidades/EstadosIncidencia');

const EstatusVisibles = { [Op.in]: [1, 2] };

const AtributosUsuario = ['CodigoUsuario', 'NombreUsuario', 'NombreCompleto', 'ApellidoCompleto'];

const AsociacionDetalle = () => ObtenerAsociacion(
  Incidencia, EjecucionPruebaDetalle, 'BelongsTo', 'CodigoEjecucionPruebaDetalle'
);
const AsociacionPrioridad = () => ObtenerAsociacion(
  Incidencia, Prioridad, 'BelongsTo', 'CodigoPrioridad'
);
const AsociacionAsignaciones = () => ObtenerAsociacion(
  Incidencia, IncidenciaUsuario, 'HasMany', 'CodigoIncidencia'
);
const AsociacionUsuarioAsignado = () => ObtenerAsociacion(
  IncidenciaUsuario, Usuario, 'BelongsTo', 'CodigoUsuario'
);
const AsociacionUsuarioAsignador = () => ObtenerAsociacion(
  IncidenciaUsuario, Usuario, 'BelongsTo', 'CodigoUsuarioAsignador'
);
const AsociacionEjecucion = () => ObtenerAsociacion(
  EjecucionPruebaDetalle, EjecucionPrueba, 'BelongsTo', 'CodigoEjecucionPrueba'
);
const AsociacionCaso = () => ObtenerAsociacion(
  EjecucionPruebaDetalle, CasoPrueba, 'BelongsTo', 'CodigoCasoPrueba'
);
const AsociacionCarpeta = () => ObtenerAsociacion(
  CasoPrueba, Carpeta, 'BelongsTo', 'CodigoCarpeta'
);
const AsociacionResultado = () => ObtenerAsociacion(
  EjecucionPruebaDetalle, ResultadoEjecucion, 'BelongsTo', 'CodigoResultadoEjecucion'
);
const AsociacionResultadoPaso = () => ObtenerAsociacion(
  EjecucionPruebaPaso, ResultadoEjecucion, 'BelongsTo', 'CodigoResultadoEjecucion'
);
const AsociacionUsuarioDetalle = () => ObtenerAsociacion(
  EjecucionPruebaDetalle, Usuario, 'BelongsTo', 'CodigoUsuario'
);
const AsociacionComentarios = () => ObtenerAsociacion(
  EjecucionPruebaDetalle, ComentarioEjecucionDetalle, 'HasMany', 'CodigoEjecucionPruebaDetalle'
);
const AsociacionUsuarioComentario = () => ObtenerAsociacion(
  ComentarioEjecucionDetalle, Usuario, 'BelongsTo', 'CodigoUsuario'
);
const AsociacionImagenesComentario = () => ObtenerAsociacion(
  ComentarioEjecucionDetalle, ComentarioEjecucionImagen, 'HasMany', 'CodigoComentario'
);
const AsociacionRolUsuario = () => ObtenerAsociacion(
  Usuario, Rol, 'BelongsTo', 'CodigoRol'
);

const APlan = (Instancia) =>
  Instancia && typeof Instancia.get === 'function'
    ? Instancia.get({ plain: true })
    : Instancia;

const GenerarCodigoExternoTemporal = () =>
  `TMP-${randomBytes(12).toString('hex').toUpperCase()}`;

const NormalizarNombreRol = (Nombre) =>
  String(Nombre ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

const EsNombreRolDesarrollador = (Nombre) =>
  /^desarrolladora?$/.test(NormalizarNombreRol(Nombre));

const EsDesarrollador = async (DatosUsuario) => {
  if (DatosUsuario?.SuperAdmin === 1 || !DatosUsuario?.CodigoRol) return false;
  const RolActual = await Rol.findOne({
    where: { CodigoRol: DatosUsuario.CodigoRol },
    attributes: ['CodigoRol', 'NombreRol']
  });
  return EsNombreRolDesarrollador(RolActual?.NombreRol);
};

const ValidarTexto = (Valor, Nombre, Maximo, Obligatorio) => {
  if (Valor === undefined || Valor === null) {
    if (Obligatorio) throw LanzarError(`${Nombre} es obligatorio.`, 400);
    return null;
  }
  if (typeof Valor !== 'string') throw LanzarError(`${Nombre} debe ser texto.`, 400);
  const Texto = Valor.trim();
  if (Obligatorio && Texto === '') throw LanzarError(`${Nombre} es obligatorio.`, 400);
  if (Maximo && Texto.length > Maximo) {
    throw LanzarError(`${Nombre} no puede superar ${Maximo} caracteres.`, 400);
  }
  return Texto === '' ? null : Texto;
};

const ValidarEstado = (Valor) => {
  const Estado = ValidarEntero(Valor, 'Estado');
  if (!EstadosIncidencia[Estado]) {
    throw LanzarError('Estado debe ser 1 (Abierta), 2 (En análisis), 3 (Resuelta), 4 (Cerrada), 5 (Reabierta) o 6 (Devuelto).', 400);
  }
  return Estado;
};

const ValidarPrioridad = async (CodigoPrioridad, Transaccion) => {
  const Codigo = ValidarEntero(CodigoPrioridad, 'CodigoPrioridad');
  const PrioridadActual = await Prioridad.findOne({
    where: { CodigoPrioridad: Codigo, Estatus: EstatusVisibles },
    transaction: Transaccion
  });
  if (!PrioridadActual) throw LanzarError('La prioridad no existe o no está activa.', 400);
  return Codigo;
};

const NormalizarCodigosUsuario = (Datos) => {
  const Valores = Array.isArray(Datos?.CodigoUsuarios)
    ? Datos.CodigoUsuarios
    : (Datos?.CodigoUsuario !== undefined ? [Datos.CodigoUsuario] : []);
  if (Valores.length === 0) {
    throw LanzarError('Debe indicar al menos un usuario en CodigoUsuarios.', 400);
  }
  return [...new Set(Valores.map((Valor) => ValidarEntero(Valor, 'CodigoUsuarios')))];
};

const ObtenerFechaFiltro = (Valor, Nombre) => {
  const Fecha = new Date(Valor);
  if (Number.isNaN(Fecha.getTime())) {
    throw LanzarError(`${Nombre} debe ser una fecha válida.`, 400);
  }
  return Fecha;
};

const ConstruirFiltros = (Filtros = {}) => {
  const Donde = { Estatus: 1 };

  if (Filtros.Estado !== undefined && Filtros.Estado !== '') {
    const Estados = String(Filtros.Estado).split(',').map((Valor) => ValidarEstado(Valor.trim()));
    Donde.Estado = Estados.length === 1 ? Estados[0] : { [Op.in]: Estados };
  }

  if (Filtros.CodigoPrioridad !== undefined && Filtros.CodigoPrioridad !== '') {
    Donde.CodigoPrioridad = ValidarEntero(Filtros.CodigoPrioridad, 'CodigoPrioridad');
  }

  const RangoFecha = {};
  if (Filtros.FechaDesde) {
    RangoFecha[Op.gte] = ObtenerFechaFiltro(Filtros.FechaDesde, 'FechaDesde');
  }
  if (Filtros.FechaHasta) {
    const Hasta = ObtenerFechaFiltro(Filtros.FechaHasta, 'FechaHasta');
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(Filtros.FechaHasta).trim())) {
      Hasta.setUTCDate(Hasta.getUTCDate() + 1);
      RangoFecha[Op.lt] = Hasta;
    } else {
      RangoFecha[Op.lte] = Hasta;
    }
  }
  if (Reflect.ownKeys(RangoFecha).length > 0) Donde.FechaCreacion = RangoFecha;

  return Donde;
};

const CrearIncludesIncidencia = (CodigoEmpresa, IncluirContexto = false) => [
  {
    association: AsociacionDetalle(),
    required: true,
    include: [
      {
        association: AsociacionEjecucion(),
        required: true,
        where: { CodigoEmpresa },
        attributes: [
          'CodigoEjecucionPrueba', 'NombreEjecucionPrueba', 'CodigoExterno',
          'CodigoEstadoEjecucion', 'FechaEjecucion'
        ]
      },
      {
        association: AsociacionCaso(),
        required: false,
        attributes: [
          'CodigoCasoPrueba', 'CodigoExterno', 'Titulo', 'CodigoCarpeta',
          ...(IncluirContexto ? ['Precondiciones'] : [])
        ],
        include: [{
          association: AsociacionCarpeta(),
          required: false,
          attributes: ['CodigoCarpeta', 'NombreCarpeta', 'CodigoCarpetaPadre', 'CodigoExterno']
        }]
      },
      {
        association: AsociacionResultado(),
        required: false,
        attributes: ['CodigoResultadoEjecucion', 'Nombre']
      },
      {
        association: AsociacionUsuarioDetalle(),
        required: false,
        attributes: AtributosUsuario
      }
    ]
  },
  {
    association: AsociacionPrioridad(),
    required: false,
    attributes: ['CodigoPrioridad', 'NombrePrioridad']
  },
  {
    association: AsociacionAsignaciones(),
    separate: true,
    where: { Estatus: 1 },
    order: [['FechaAsignacion', 'ASC'], ['CodigoIncidenciaUsuario', 'ASC']],
    include: [
      {
        association: AsociacionUsuarioAsignado(),
        required: false,
        attributes: AtributosUsuario
      },
      {
        association: AsociacionUsuarioAsignador(),
        required: false,
        attributes: AtributosUsuario
      }
    ]
  }
];

const NormalizarComentario = (Instancia) => {
  const Comentario = APlan(Instancia);
  const UsuarioComentario = AsociacionUsuarioComentario();
  const Imagenes = AsociacionImagenesComentario();
  const Resultado = {
    ...Comentario,
    NombreUsuario: Comentario[UsuarioComentario.as]?.NombreUsuario ?? null,
    Imagenes: (Comentario[Imagenes.as] || []).map(APlan)
  };
  delete Resultado[UsuarioComentario.as];
  delete Resultado[Imagenes.as];
  return Resultado;
};

const NormalizarIncidencia = (Instancia) => {
  const Datos = APlan(Instancia);
  const Detalle = Datos[AsociacionDetalle().as] || null;
  const PrioridadActual = Datos[AsociacionPrioridad().as] || null;
  const Asignaciones = Datos[AsociacionAsignaciones().as] || [];

  const Ejecucion = Detalle?.[AsociacionEjecucion().as] || null;
  const Caso = Detalle?.[AsociacionCaso().as] || null;
  const CarpetaCaso = Caso?.[AsociacionCarpeta().as] || null;
  const Resultado = Detalle?.[AsociacionResultado().as] || null;
  const UsuarioCua = Detalle?.[AsociacionUsuarioDetalle().as] || null;

  return {
    CodigoIncidencia: Datos.CodigoIncidencia,
    CodigoExterno: Datos.CodigoExterno,
    Titulo: Datos.Titulo,
    Descripcion: Datos.Descripcion,
    Estado: Datos.Estado,
    NombreEstado: EstadosIncidencia[Datos.Estado] ?? null,
    Estatus: Datos.Estatus,
    FechaCreacion: Datos.FechaCreacion,
    FechaUltimaModificacion: Datos.FechaUltimaModificacion,
    Prioridad: PrioridadActual
      ? {
        CodigoPrioridad: PrioridadActual.CodigoPrioridad,
        NombrePrioridad: PrioridadActual.NombrePrioridad
      }
      : null,
    CasoPrueba: Caso
      ? {
        CodigoCasoPrueba: Caso.CodigoCasoPrueba,
        CodigoExterno: Caso.CodigoExterno,
        Titulo: Caso.Titulo,
        Carpeta: CarpetaCaso
      }
      : null,
    Ejecucion: Ejecucion
      ? {
        CodigoEjecucionPrueba: Ejecucion.CodigoEjecucionPrueba,
        CodigoExterno: Ejecucion.CodigoExterno,
        NombreEjecucionPrueba: Ejecucion.NombreEjecucionPrueba,
        CodigoEstadoEjecucion: Ejecucion.CodigoEstadoEjecucion
      }
      : null,
    Detalle: Detalle
      ? {
        CodigoEjecucionPruebaDetalle: Detalle.CodigoEjecucionPruebaDetalle,
        ResultadoReal: Detalle.ResultadoReal,
        FechaEjecucion: Detalle.FechaEjecucion,
        EnlaceDefecto: Detalle.EnlaceDefecto,
        Resultado,
        UsuarioCua
      }
      : null,
    UsuariosAsignados: Asignaciones.map((Asignacion) => ({
      CodigoIncidenciaUsuario: Asignacion.CodigoIncidenciaUsuario,
      FechaAsignacion: Asignacion.FechaAsignacion,
      Usuario: Asignacion[AsociacionUsuarioAsignado().as] || null,
      Asignador: Asignacion[AsociacionUsuarioAsignador().as] || null
    }))
  };
};

const BuscarIncidencia = async (Codigo, CodigoEmpresa, Transaccion, IncluirContexto = false) => {
  const Registro = await Incidencia.findOne({
    where: { CodigoIncidencia: Codigo, Estatus: 1 },
    include: CrearIncludesIncidencia(CodigoEmpresa, IncluirContexto),
    transaction: Transaccion
  });
  if (!Registro) throw LanzarError('Incidencia no encontrada.', 404);
  return Registro;
};

const ValidarAsignadoSiDesarrollador = async (Codigo, DatosUsuario, Transaccion) => {
  if (!(await EsDesarrollador(DatosUsuario))) return;
  const CodigoUsuario = ObtenerCodigoUsuarioAutenticado(DatosUsuario);
  const Asignacion = await IncidenciaUsuario.findOne({
    where: { CodigoIncidencia: Codigo, CodigoUsuario, Estatus: 1 },
    transaction: Transaccion
  });
  if (!Asignacion) throw LanzarError('La incidencia no está asignada a su usuario.', 403);
};

const ObtenerCodigosAsignados = async (CodigoUsuario) => {
  const Asignaciones = await IncidenciaUsuario.findAll({
    where: { CodigoUsuario, Estatus: 1 },
    attributes: ['CodigoIncidencia']
  });
  return Asignaciones.map((Asignacion) => Asignacion.CodigoIncidencia);
};

const ListarIncidencias = async (Filtros, CodigoEmpresaSolicitado, DatosUsuario, SoloAsignadas) => {
  const CodigoEmpresa = await ValidarAccesoEmpresa(CodigoEmpresaSolicitado, DatosUsuario);
  const Donde = ConstruirFiltros(Filtros);

  if (SoloAsignadas || await EsDesarrollador(DatosUsuario)) {
    const CodigoUsuario = ObtenerCodigoUsuarioAutenticado(DatosUsuario);
    const Codigos = await ObtenerCodigosAsignados(CodigoUsuario);
    if (Codigos.length === 0) return [];
    Donde.CodigoIncidencia = { [Op.in]: Codigos };
  }

  const Registros = await Incidencia.findAll({
    where: Donde,
    include: CrearIncludesIncidencia(CodigoEmpresa),
    order: [['FechaCreacion', 'DESC'], ['CodigoIncidencia', 'DESC']]
  });
  return Registros.map(NormalizarIncidencia);
};

const ListadoDesarrolladores = async (CodigoEmpresaSolicitado, DatosUsuario) => {
  const CodigoEmpresa = await ValidarAccesoEmpresa(CodigoEmpresaSolicitado, DatosUsuario);

  const Asociaciones = await UsuarioEmpresa.findAll({
    where: { CodigoEmpresa, Estatus: EstatusVisibles },
    attributes: ['CodigoUsuario']
  });
  const Codigos = Asociaciones.map((Registro) => Registro.CodigoUsuario);
  if (Codigos.length === 0) return [];

  const Usuarios = await Usuario.findAll({
    where: { CodigoUsuario: { [Op.in]: Codigos }, Estatus: 1 },
    attributes: AtributosUsuario,
    include: [{
      association: AsociacionRolUsuario(),
      required: true,
      where: { Estatus: 1 },
      attributes: ['CodigoRol', 'NombreRol']
    }],
    order: [['NombreUsuario', 'ASC']]
  });

  return Usuarios
    .filter((Registro) => EsNombreRolDesarrollador(Registro[AsociacionRolUsuario().as]?.NombreRol))
    .map((Registro) => {
      const Datos = APlan(Registro);
      return {
        CodigoUsuario: Datos.CodigoUsuario,
        NombreUsuario: Datos.NombreUsuario,
        NombreCompleto: Datos.NombreCompleto,
        ApellidoCompleto: Datos.ApellidoCompleto
      };
    });
};

const ListadoIncidencia = (Filtros, CodigoEmpresaSolicitado, DatosUsuario) =>
  ListarIncidencias(Filtros, CodigoEmpresaSolicitado, DatosUsuario, false);

const ListadoIncidenciaAsignadas = (Filtros, CodigoEmpresaSolicitado, DatosUsuario) =>
  ListarIncidencias(Filtros, CodigoEmpresaSolicitado, DatosUsuario, true);

const ObtenerEvidencias = async (Detalle) => {
  const Comentarios = await ComentarioEjecucionDetalle.findAll({
    where: {
      CodigoEjecucionPruebaDetalle: Detalle.CodigoEjecucionPruebaDetalle,
      Estatus: 1
    },
    order: [['FechaCreacion', 'ASC'], ['CodigoComentario', 'ASC']],
    include: [
      {
        association: AsociacionUsuarioComentario(),
        required: false,
        attributes: ['NombreUsuario']
      },
      {
        association: AsociacionImagenesComentario(),
        required: false,
        where: { Estatus: 1 },
        attributes: [
          'CodigoComentarioImagen', 'CodigoComentario', 'NombreOriginal',
          'TipoContenido', 'TamanoBytes', 'FechaCreacion'
        ]
      }
    ]
  });
  return {
    EnlaceDefecto: Detalle.EnlaceDefecto ?? null,
    Comentarios: Comentarios.map(NormalizarComentario)
  };
};

const ObtenerIncidenciaPorCodigo = async (Codigo, CodigoEmpresaSolicitado, DatosUsuario) => {
  const CodigoEmpresa = await ValidarAccesoEmpresa(CodigoEmpresaSolicitado, DatosUsuario);
  const CodigoIncidencia = ValidarEntero(Codigo, 'Codigo');
  await ValidarAsignadoSiDesarrollador(CodigoIncidencia, DatosUsuario);
  const Registro = await BuscarIncidencia(CodigoIncidencia, CodigoEmpresa, undefined, true);
  const Datos = APlan(Registro);
  const Caso = Datos[AsociacionDetalle().as]?.[AsociacionCaso().as];
  const Resultado = NormalizarIncidencia(Registro);
  const [Evidencias, PasosOriginales, PasosEjecutados] = await Promise.all([
    ObtenerEvidencias(Resultado.Detalle),
    Caso ? CasoPruebaPaso.findAll({
      where: { CodigoCasoPrueba: Caso.CodigoCasoPrueba },
      attributes: ['CodigoCasoPruebaPaso', 'Orden', 'Accion', 'ResultadoEsperado'],
      order: [['Orden', 'ASC'], ['CodigoCasoPruebaPaso', 'ASC']]
    }) : Promise.resolve([]),
    EjecucionPruebaPaso.findAll({
      where: { CodigoEjecucionPruebaDetalle: Resultado.Detalle.CodigoEjecucionPruebaDetalle, Estatus: 1 },
      attributes: [
        'CodigoEjecucionPruebaPaso', 'CodigoCasoPruebaPaso', 'Orden',
        'CodigoResultadoEjecucion', 'AccionRealizada', 'ResultadoObtenido', 'Comentario'
      ],
      include: [{
        association: AsociacionResultadoPaso(),
        attributes: ['CodigoResultadoEjecucion', 'Nombre'],
        required: false
      }],
      order: [['Orden', 'ASC'], ['CodigoEjecucionPruebaPaso', 'ASC']]
    })
  ]);
  if (Resultado.CasoPrueba) {
    Resultado.CasoPrueba.Precondiciones = Caso.Precondiciones ?? null;
    Resultado.CasoPrueba.PasosOriginales = PasosOriginales.map(APlan);
  }
  Resultado.Detalle.PasosEjecucion = PasosEjecutados.map((Instancia) => {
    const Paso = APlan(Instancia);
    const ResultadoPaso = Paso[AsociacionResultadoPaso().as] || null;
    delete Paso[AsociacionResultadoPaso().as];
    return { ...Paso, Resultado: ResultadoPaso };
  });
  Resultado.Evidencias = Evidencias;
  return Resultado;
};

const ObtenerImagenIncidencia = async (Codigo, CodigoComentario, CodigoImagen, CodigoEmpresaSolicitado, DatosUsuario) => {
  const CodigoEmpresa = await ValidarAccesoEmpresa(CodigoEmpresaSolicitado, DatosUsuario);
  const CodigoIncidencia = ValidarEntero(Codigo, 'Codigo');
  await ValidarAsignadoSiDesarrollador(CodigoIncidencia, DatosUsuario);
  const Registro = await BuscarIncidencia(CodigoIncidencia, CodigoEmpresa);
  const Detalle = Registro[AsociacionDetalle().as];
  if (!Detalle) throw LanzarError('Detalle de ejecución no encontrado.', 404);
  return ObtenerImagenComentario(
    Detalle.CodigoEjecucionPrueba, Registro.CodigoEjecucionPruebaDetalle,
    CodigoComentario, CodigoImagen, CodigoEmpresa, DatosUsuario
  );
};

const ObtenerHistorialCaso = async (Codigo, CodigoEmpresaSolicitado, DatosUsuario) => {
  const CodigoEmpresa = await ValidarAccesoEmpresa(CodigoEmpresaSolicitado, DatosUsuario);
  const CodigoIncidencia = ValidarEntero(Codigo, 'Codigo');
  await ValidarAsignadoSiDesarrollador(CodigoIncidencia, DatosUsuario);
  const Actual = NormalizarIncidencia(await BuscarIncidencia(CodigoIncidencia, CodigoEmpresa));
  const CodigoCasoPrueba = Actual.CasoPrueba?.CodigoCasoPrueba;
  if (!CodigoCasoPrueba) {
    return { CodigoIncidencia, CasoPrueba: null, Ejecuciones: [] };
  }

  const Detalles = await EjecucionPruebaDetalle.findAll({
    where: { CodigoCasoPrueba, Estatus: 1 },
    include: [
      {
        association: AsociacionEjecucion(),
        required: true,
        where: { CodigoEmpresa },
        attributes: [
          'CodigoEjecucionPrueba', 'NombreEjecucionPrueba', 'CodigoExterno', 'CodigoEstadoEjecucion'
        ]
      },
      {
        association: AsociacionResultado(),
        required: false,
        attributes: ['CodigoResultadoEjecucion', 'Nombre']
      },
      {
        association: AsociacionUsuarioDetalle(),
        required: false,
        attributes: AtributosUsuario
      }
    ],
    order: [['FechaEjecucion', 'DESC'], ['CodigoEjecucionPruebaDetalle', 'DESC']]
  });

  const CodigosDetalle = Detalles.map((Detalle) => Detalle.CodigoEjecucionPruebaDetalle);
  const Incidencias = CodigosDetalle.length === 0
    ? []
    : await Incidencia.findAll({
      where: { CodigoEjecucionPruebaDetalle: { [Op.in]: CodigosDetalle }, Estatus: 1 },
      include: [{
        association: AsociacionPrioridad(),
        required: false,
        attributes: ['CodigoPrioridad', 'NombrePrioridad']
      }],
      order: [['FechaCreacion', 'DESC']]
    });

  const Ejecuciones = Detalles.map((Instancia) => {
    const Detalle = APlan(Instancia);
    const Ejecucion = Detalle[AsociacionEjecucion().as] || null;
    return {
      CodigoEjecucionPruebaDetalle: Detalle.CodigoEjecucionPruebaDetalle,
      FechaEjecucion: Detalle.FechaEjecucion,
      ResultadoReal: Detalle.ResultadoReal,
      EnlaceDefecto: Detalle.EnlaceDefecto,
      Ejecucion,
      Resultado: Detalle[AsociacionResultado().as] || null,
      UsuarioCua: Detalle[AsociacionUsuarioDetalle().as] || null,
      Incidencias: Incidencias
        .map(APlan)
        .filter((Registro) =>
          Registro.CodigoEjecucionPruebaDetalle === Detalle.CodigoEjecucionPruebaDetalle)
        .map((Registro) => ({
          CodigoIncidencia: Registro.CodigoIncidencia,
          CodigoExterno: Registro.CodigoExterno,
          Titulo: Registro.Titulo,
          Estado: Registro.Estado,
          NombreEstado: EstadosIncidencia[Registro.Estado] ?? null,
          Prioridad: Registro[AsociacionPrioridad().as] || null,
          FechaCreacion: Registro.FechaCreacion
        }))
    };
  });

  return { CodigoIncidencia, CasoPrueba: Actual.CasoPrueba, Ejecuciones };
};

const ValidarDesarrolladores = async (CodigosUsuario, CodigoEmpresa, Transaccion) => {
  const Usuarios = await Usuario.findAll({
    where: { CodigoUsuario: { [Op.in]: CodigosUsuario }, Estatus: 1 },
    attributes: ['CodigoUsuario', 'NombreUsuario'],
    include: [{
      association: AsociacionRolUsuario(),
      required: false,
      attributes: ['CodigoRol', 'NombreRol', 'Estatus']
    }],
    transaction: Transaccion
  });
  const Encontrados = new Set(Usuarios.map((Registro) => Registro.CodigoUsuario));
  const NoDisponibles = CodigosUsuario.filter((Codigo) => !Encontrados.has(Codigo));
  if (NoDisponibles.length > 0) {
    throw LanzarError(
      `Los usuarios ${NoDisponibles.join(', ')} no existen o no están activos.`, 400
    );
  }

  const NoDesarrolladores = Usuarios.filter((Registro) => {
    const RolUsuario = Registro[AsociacionRolUsuario().as];
    return !RolUsuario || RolUsuario.Estatus !== 1 || !EsNombreRolDesarrollador(RolUsuario.NombreRol);
  });
  if (NoDesarrolladores.length > 0) {
    throw LanzarError(
      `Solo se pueden asignar usuarios con rol de desarrollador. No cumplen: ${
        NoDesarrolladores.map((Registro) => Registro.NombreUsuario).join(', ')}.`,
      400
    );
  }

  const Asociaciones = await UsuarioEmpresa.findAll({
    where: {
      CodigoUsuario: { [Op.in]: CodigosUsuario },
      CodigoEmpresa,
      Estatus: EstatusVisibles
    },
    attributes: ['CodigoUsuario'],
    transaction: Transaccion
  });
  const EnEmpresa = new Set(Asociaciones.map((Registro) => Registro.CodigoUsuario));
  const FueraDeEmpresa = CodigosUsuario.filter((Codigo) => !EnEmpresa.has(Codigo));
  if (FueraDeEmpresa.length > 0) {
    throw LanzarError(
      `Los usuarios ${FueraDeEmpresa.join(', ')} no pertenecen a la empresa seleccionada.`, 400
    );
  }
};

const AsignarUsuarios = async (CodigoIncidencia, CodigosUsuario, CodigoAsignador, CodigoEmpresa, Transaccion) => {
  await ValidarDesarrolladores(CodigosUsuario, CodigoEmpresa, Transaccion);

  const Existentes = await IncidenciaUsuario.findAll({
    where: { CodigoIncidencia, CodigoUsuario: { [Op.in]: CodigosUsuario } },
    transaction: Transaccion
  });
  const Duplicados = Existentes.filter((Registro) => Registro.Estatus === 1);
  if (Duplicados.length > 0) {
    throw LanzarError(
      `Los usuarios ${Duplicados.map((Registro) => Registro.CodigoUsuario).join(', ')} ya están asignados a la incidencia.`,
      409
    );
  }

  const PorUsuario = new Map(Existentes.map((Registro) => [Registro.CodigoUsuario, Registro]));
  const Nuevos = [];
  for (const CodigoUsuario of CodigosUsuario) {
    const Previo = PorUsuario.get(CodigoUsuario);
    if (Previo) {
      await Previo.update({
        Estatus: 1,
        CodigoUsuarioAsignador: CodigoAsignador,
        FechaAsignacion: fn('getdate')
      }, { transaction: Transaccion });
    } else {
      Nuevos.push({ CodigoIncidencia, CodigoUsuario, CodigoUsuarioAsignador: CodigoAsignador });
    }
  }
  if (Nuevos.length > 0) {
    await IncidenciaUsuario.bulkCreate(Nuevos, { transaction: Transaccion });
  }
};

const ActualizarModificacion = (Registro, Datos, Transaccion) =>
  Registro.update(
    { ...Datos, FechaUltimaModificacion: fn('getdate') },
    { transaction: Transaccion }
  );

const CrearIncidencia = async (Datos, CodigoEmpresaSolicitado, DatosUsuario) => {
  const CodigoEmpresa = await ValidarAccesoEmpresa(CodigoEmpresaSolicitado, DatosUsuario);
  const CodigoUsuario = ObtenerCodigoUsuarioAutenticado(DatosUsuario);
  if (!Datos || typeof Datos !== 'object' || Array.isArray(Datos)) {
    throw LanzarError('Datos inválidos para crear la incidencia.', 400);
  }

  const Titulo = ValidarTexto(Datos.Titulo, 'Titulo', 256, true);
  const Descripcion = ValidarTexto(Datos.Descripcion, 'Descripcion', null, false);
  const CodigoDetalle = ValidarEntero(Datos.CodigoEjecucionPruebaDetalle, 'CodigoEjecucionPruebaDetalle');
  const CodigosUsuario = Datos.CodigoUsuarios === undefined || Datos.CodigoUsuarios === null
    ? []
    : NormalizarCodigosUsuario(Datos);

  const Creada = await Incidencia.sequelize.transaction(async (Transaccion) => {
    const Detalle = await EjecucionPruebaDetalle.findOne({
      where: { CodigoEjecucionPruebaDetalle: CodigoDetalle, Estatus: 1 },
      include: [{
        association: AsociacionEjecucion(),
        required: true,
        where: { CodigoEmpresa, Estatus: 1 },
        attributes: ['CodigoEjecucionPrueba']
      }],
      transaction: Transaccion
    });
    if (!Detalle) {
      throw LanzarError('La ejecución indicada no existe en la empresa seleccionada.', 404);
    }
    const CodigoPrioridad = await ValidarPrioridad(Datos.CodigoPrioridad, Transaccion);

    const Nueva = await Incidencia.create({
      CodigoEjecucionPruebaDetalle: CodigoDetalle,
      CodigoPrioridad,
      Titulo,
      Descripcion,
      CodigoExterno: GenerarCodigoExternoTemporal()
    }, { transaction: Transaccion });
    await Nueva.update({
      CodigoExterno: `INC-${Nueva.CodigoIncidencia}`
    }, { transaction: Transaccion });

    if (CodigosUsuario.length > 0) {
      await AsignarUsuarios(
        Nueva.CodigoIncidencia, CodigosUsuario, CodigoUsuario, CodigoEmpresa, Transaccion
      );
    }
    return Nueva;
  });

  return ObtenerIncidenciaPorCodigo(Creada.CodigoIncidencia, CodigoEmpresa, DatosUsuario);
};

const EditarIncidencia = async (Codigo, Datos, CodigoEmpresaSolicitado, DatosUsuario) => {
  const CodigoEmpresa = await ValidarAccesoEmpresa(CodigoEmpresaSolicitado, DatosUsuario);
  const CodigoIncidencia = ValidarEntero(Codigo, 'Codigo');
  if (!Datos || typeof Datos !== 'object' || Array.isArray(Datos)) {
    throw LanzarError('Datos inválidos para editar la incidencia.', 400);
  }

  const Registro = await BuscarIncidencia(CodigoIncidencia, CodigoEmpresa);
  const Cambios = {};
  if (Datos.Titulo !== undefined) Cambios.Titulo = ValidarTexto(Datos.Titulo, 'Titulo', 256, true);
  if (Datos.Descripcion !== undefined) {
    Cambios.Descripcion = ValidarTexto(Datos.Descripcion, 'Descripcion', null, false);
  }
  if (Datos.CodigoPrioridad !== undefined) {
    Cambios.CodigoPrioridad = await ValidarPrioridad(Datos.CodigoPrioridad);
  }
  if (Reflect.ownKeys(Cambios).length === 0) {
    throw LanzarError('No se enviaron campos para actualizar.', 400);
  }

  await ActualizarModificacion(Registro, Cambios);
  return ObtenerIncidenciaPorCodigo(CodigoIncidencia, CodigoEmpresa, DatosUsuario);
};

const CambiarEstadoIncidencia = async (Codigo, Datos, CodigoEmpresaSolicitado, DatosUsuario) => {
  const CodigoEmpresa = await ValidarAccesoEmpresa(CodigoEmpresaSolicitado, DatosUsuario);
  const CodigoIncidencia = ValidarEntero(Codigo, 'Codigo');
  const Estado = ValidarEstado(Datos?.Estado);
  const CodigoUsuario = ObtenerCodigoUsuarioAutenticado(DatosUsuario);

  await ValidarAsignadoSiDesarrollador(CodigoIncidencia, DatosUsuario);
  await BuscarIncidencia(CodigoIncidencia, CodigoEmpresa);
  await Incidencia.sequelize.transaction(async (Transaccion) => {
    await BloquearIncidencia(CodigoIncidencia, Transaccion);
    await ValidarAsignadoSiDesarrollador(CodigoIncidencia, DatosUsuario, Transaccion);
    const Registro = await BuscarIncidencia(CodigoIncidencia, CodigoEmpresa, Transaccion);
    if (Registro.Estado !== Estado) {
      await IncidenciaEvento.create({
        CodigoIncidencia,
        EstadoAnterior: Registro.Estado,
        EstadoNuevo: Estado,
        CodigoUsuario
      }, { transaction: Transaccion });
      await ActualizarModificacion(Registro, { Estado }, Transaccion);
    }
  });
  return ObtenerIncidenciaPorCodigo(CodigoIncidencia, CodigoEmpresa, DatosUsuario);
};

const AsignarIncidencia = async (Codigo, Datos, CodigoEmpresaSolicitado, DatosUsuario) => {
  const CodigoEmpresa = await ValidarAccesoEmpresa(CodigoEmpresaSolicitado, DatosUsuario);
  const CodigoAsignador = ObtenerCodigoUsuarioAutenticado(DatosUsuario);
  const CodigoIncidencia = ValidarEntero(Codigo, 'Codigo');
  const CodigosUsuario = NormalizarCodigosUsuario(Datos);

  await Incidencia.sequelize.transaction(async (Transaccion) => {
    const Registro = await BuscarIncidencia(CodigoIncidencia, CodigoEmpresa, Transaccion);
    await AsignarUsuarios(
      CodigoIncidencia, CodigosUsuario, CodigoAsignador, CodigoEmpresa, Transaccion
    );
    await ActualizarModificacion(Registro, {}, Transaccion);
  });
  return ObtenerIncidenciaPorCodigo(CodigoIncidencia, CodigoEmpresa, DatosUsuario);
};

const RetirarAsignacion = async (Codigo, CodigoUsuarioSolicitado, CodigoEmpresaSolicitado, DatosUsuario) => {
  const CodigoEmpresa = await ValidarAccesoEmpresa(CodigoEmpresaSolicitado, DatosUsuario);
  const CodigoIncidencia = ValidarEntero(Codigo, 'Codigo');
  const CodigoUsuario = ValidarEntero(CodigoUsuarioSolicitado, 'CodigoUsuario');

  await Incidencia.sequelize.transaction(async (Transaccion) => {
    const Registro = await BuscarIncidencia(CodigoIncidencia, CodigoEmpresa, Transaccion);
    const Asignacion = await IncidenciaUsuario.findOne({
      where: { CodigoIncidencia, CodigoUsuario, Estatus: 1 },
      transaction: Transaccion
    });
    if (!Asignacion) throw LanzarError('El usuario no está asignado a la incidencia.', 404);
    await Asignacion.update({ Estatus: 0 }, { transaction: Transaccion });
    await ActualizarModificacion(Registro, {}, Transaccion);
  });
  return ObtenerIncidenciaPorCodigo(CodigoIncidencia, CodigoEmpresa, DatosUsuario);
};

const ObtenerContextoComentarioIncidencia = async (Codigo, CodigoEmpresaSolicitado, DatosUsuario) => {
  const CodigoEmpresa = await ValidarAccesoEmpresa(CodigoEmpresaSolicitado, DatosUsuario);
  const CodigoIncidencia = ValidarEntero(Codigo, 'Codigo');
  await ValidarAsignadoSiDesarrollador(CodigoIncidencia, DatosUsuario);
  const Registro = await BuscarIncidencia(CodigoIncidencia, CodigoEmpresa, undefined, true);
  const Datos = APlan(Registro);
  const Detalle = Datos[AsociacionDetalle().as];
  const Ejecucion = Detalle?.[AsociacionEjecucion().as];
  if (!Detalle || !Ejecucion) throw LanzarError('La incidencia no tiene una ejecución asociada.', 404);
  return {
    CodigoEmpresa,
    CodigoEjecucionPrueba: Ejecucion.CodigoEjecucionPrueba,
    CodigoDetalle: Detalle.CodigoEjecucionPruebaDetalle
  };
};

const AgregarComentarioIncidencia = async (
  Codigo, Datos, CodigoEmpresaSolicitado, DatosUsuario
) => {
  const Contexto = await ObtenerContextoComentarioIncidencia(
    Codigo, CodigoEmpresaSolicitado, DatosUsuario
  );
  return AgregarComentariosEjecucion(
    Contexto.CodigoEjecucionPrueba,
    Contexto.CodigoDetalle,
    Datos,
    Contexto.CodigoEmpresa,
    DatosUsuario
  );
};

const SubirImagenComentarioIncidencia = async (
  Codigo, CodigoComentario, Archivo, CodigoEmpresaSolicitado, DatosUsuario
) => {
  const Contexto = await ObtenerContextoComentarioIncidencia(
    Codigo, CodigoEmpresaSolicitado, DatosUsuario
  );
  return SubirImagenEjecucion(
    Contexto.CodigoEjecucionPrueba,
    Contexto.CodigoDetalle,
    CodigoComentario,
    Archivo,
    Contexto.CodigoEmpresa,
    DatosUsuario
  );
};

module.exports = {
  ListadoDesarrolladores,
  ListadoIncidencia,
  ListadoIncidenciaAsignadas,
  ObtenerIncidenciaPorCodigo,
  ObtenerImagenIncidencia,
  AgregarComentarioIncidencia,
  SubirImagenComentarioIncidencia,
  ObtenerHistorialCaso,
  CrearIncidencia,
  EditarIncidencia,
  CambiarEstadoIncidencia,
  AsignarIncidencia,
  RetirarAsignacion
};
