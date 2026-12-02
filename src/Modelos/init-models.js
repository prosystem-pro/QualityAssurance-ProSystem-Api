var DataTypes = require("sequelize").DataTypes;
var _Carpeta = require("./Carpeta");
var _CasoPrueba = require("./CasoPrueba");
var _CasoPruebaPaso = require("./CasoPruebaPaso");
var _ComentarioEjecucionDetalle = require("./ComentarioEjecucionDetalle");
var _ComentarioEjecucionImagen = require("./ComentarioEjecucionImagen");
var _EjecucionPrueba = require("./EjecucionPrueba");
var _EjecucionPruebaDetalle = require("./EjecucionPruebaDetalle");
var _EjecucionPruebaPaso = require("./EjecucionPruebaPaso");
var _Empresa = require("./Empresa");
var _EstadoCaso = require("./EstadoCaso");
var _Incidencia = require("./Incidencia");
var _IncidenciaEvento = require("./IncidenciaEvento");
var _IncidenciaLectura = require("./IncidenciaLectura");
var _IncidenciaUsuario = require("./IncidenciaUsuario");
var _Pagos = require("./Pagos");
var _Permiso = require("./Permiso");
var _PermisoRolRecurso = require("./PermisoRolRecurso");
var _Prioridad = require("./Prioridad");
var _Recurso = require("./Recurso");
var _ResultadoEjecucion = require("./ResultadoEjecucion");
var _Rol = require("./Rol");
var _TipoEmpresa = require("./TipoEmpresa");
var _TipoPrueba = require("./TipoPrueba");
var _Usuario = require("./Usuario");
var _UsuarioEmpresa = require("./UsuarioEmpresa");

function initModels(sequelize) {
  var Carpeta = _Carpeta(sequelize, DataTypes);
  var CasoPrueba = _CasoPrueba(sequelize, DataTypes);
  var CasoPruebaPaso = _CasoPruebaPaso(sequelize, DataTypes);
  var ComentarioEjecucionDetalle = _ComentarioEjecucionDetalle(sequelize, DataTypes);
  var ComentarioEjecucionImagen = _ComentarioEjecucionImagen(sequelize, DataTypes);
  var EjecucionPrueba = _EjecucionPrueba(sequelize, DataTypes);
  var EjecucionPruebaDetalle = _EjecucionPruebaDetalle(sequelize, DataTypes);
  var EjecucionPruebaPaso = _EjecucionPruebaPaso(sequelize, DataTypes);
  var Empresa = _Empresa(sequelize, DataTypes);
  var EstadoCaso = _EstadoCaso(sequelize, DataTypes);
  var Incidencia = _Incidencia(sequelize, DataTypes);
  var IncidenciaEvento = _IncidenciaEvento(sequelize, DataTypes);
  var IncidenciaLectura = _IncidenciaLectura(sequelize, DataTypes);
  var IncidenciaUsuario = _IncidenciaUsuario(sequelize, DataTypes);
  var Pagos = _Pagos(sequelize, DataTypes);
  var Permiso = _Permiso(sequelize, DataTypes);
  var PermisoRolRecurso = _PermisoRolRecurso(sequelize, DataTypes);
  var Prioridad = _Prioridad(sequelize, DataTypes);
  var Recurso = _Recurso(sequelize, DataTypes);
  var ResultadoEjecucion = _ResultadoEjecucion(sequelize, DataTypes);
  var Rol = _Rol(sequelize, DataTypes);
  var TipoEmpresa = _TipoEmpresa(sequelize, DataTypes);
  var TipoPrueba = _TipoPrueba(sequelize, DataTypes);
  var Usuario = _Usuario(sequelize, DataTypes);
  var UsuarioEmpresa = _UsuarioEmpresa(sequelize, DataTypes);

  Pagos.belongsTo(Empresa, { as: "CodigoEmpresa_Empresa", foreignKey: "CodigoEmpresa"});
  Empresa.hasMany(Pagos, { as: "Pagos", foreignKey: "CodigoEmpresa"});
  UsuarioEmpresa.belongsTo(Empresa, { as: "CodigoEmpresa_Empresa", foreignKey: "CodigoEmpresa"});
  Empresa.hasMany(UsuarioEmpresa, { as: "UsuarioEmpresas", foreignKey: "CodigoEmpresa"});
  Carpeta.belongsTo(Empresa, { as: "CodigoEmpresa_Empresa", foreignKey: "CodigoEmpresa"});
  Empresa.hasMany(Carpeta, { as: "Carpeta", foreignKey: "CodigoEmpresa"});
  CasoPrueba.belongsTo(Empresa, { as: "CodigoEmpresa_Empresa", foreignKey: "CodigoEmpresa"});
  Empresa.hasMany(CasoPrueba, { as: "CasoPruebas", foreignKey: "CodigoEmpresa"});
  EjecucionPrueba.belongsTo(Empresa, { as: "CodigoEmpresa_Empresa", foreignKey: "CodigoEmpresa"});
  Empresa.hasMany(EjecucionPrueba, { as: "EjecucionPruebas", foreignKey: "CodigoEmpresa"});
  PermisoRolRecurso.belongsTo(Permiso, { as: "CodigoPermiso_Permiso", foreignKey: "CodigoPermiso"});
  Permiso.hasMany(PermisoRolRecurso, { as: "PermisoRolRecursos", foreignKey: "CodigoPermiso"});
  PermisoRolRecurso.belongsTo(Recurso, { as: "CodigoRecurso_Recurso", foreignKey: "CodigoRecurso"});
  Recurso.hasMany(PermisoRolRecurso, { as: "PermisoRolRecursos", foreignKey: "CodigoRecurso"});
  PermisoRolRecurso.belongsTo(Rol, { as: "CodigoRol_Rol", foreignKey: "CodigoRol"});
  Rol.hasMany(PermisoRolRecurso, { as: "PermisoRolRecursos", foreignKey: "CodigoRol"});
  Usuario.belongsTo(Rol, { as: "CodigoRol_Rol", foreignKey: "CodigoRol"});
  Rol.hasMany(Usuario, { as: "Usuarios", foreignKey: "CodigoRol"});
  Empresa.belongsTo(TipoEmpresa, { as: "CodigoTipoEmpresa_TipoEmpresa", foreignKey: "CodigoTipoEmpresa"});
  TipoEmpresa.hasMany(Empresa, { as: "Empresas", foreignKey: "CodigoTipoEmpresa"});
  UsuarioEmpresa.belongsTo(Usuario, { as: "CodigoUsuario_Usuario", foreignKey: "CodigoUsuario"});
  Usuario.hasMany(UsuarioEmpresa, { as: "UsuarioEmpresas", foreignKey: "CodigoUsuario"});
  CasoPrueba.belongsTo(Usuario, { as: "CodigoUsuario_Usuario", foreignKey: "CodigoUsuario"});
  Usuario.hasMany(CasoPrueba, { as: "CasoPruebas", foreignKey: "CodigoUsuario"});
  ComentarioEjecucionDetalle.belongsTo(Usuario, { as: "CodigoUsuario_Usuario", foreignKey: "CodigoUsuario"});
  Usuario.hasMany(ComentarioEjecucionDetalle, { as: "ComentarioEjecucionDetalles", foreignKey: "CodigoUsuario"});
  ComentarioEjecucionImagen.belongsTo(Usuario, { as: "CodigoUsuario_Usuario", foreignKey: "CodigoUsuario"});
  Usuario.hasMany(ComentarioEjecucionImagen, { as: "ComentarioEjecucionImagens", foreignKey: "CodigoUsuario"});
  EjecucionPrueba.belongsTo(Usuario, { as: "CodigoUsuario_Usuario", foreignKey: "CodigoUsuario"});
  Usuario.hasMany(EjecucionPrueba, { as: "EjecucionPruebas", foreignKey: "CodigoUsuario"});
  EjecucionPruebaDetalle.belongsTo(Usuario, { as: "CodigoUsuario_Usuario", foreignKey: "CodigoUsuario"});
  Usuario.hasMany(EjecucionPruebaDetalle, { as: "EjecucionPruebaDetalles", foreignKey: "CodigoUsuario"});
  IncidenciaEvento.belongsTo(Usuario, { as: "CodigoUsuario_Usuario", foreignKey: "CodigoUsuario"});
  Usuario.hasMany(IncidenciaEvento, { as: "IncidenciaEventos", foreignKey: "CodigoUsuario"});
  IncidenciaLectura.belongsTo(Usuario, { as: "CodigoUsuario_Usuario", foreignKey: "CodigoUsuario"});
  Usuario.hasMany(IncidenciaLectura, { as: "IncidenciaLecturas", foreignKey: "CodigoUsuario"});
  IncidenciaUsuario.belongsTo(Usuario, { as: "CodigoUsuario_Usuario", foreignKey: "CodigoUsuario"});
  Usuario.hasMany(IncidenciaUsuario, { as: "IncidenciaUsuarios", foreignKey: "CodigoUsuario"});
  IncidenciaUsuario.belongsTo(Usuario, { as: "CodigoUsuarioAsignador_Usuario", foreignKey: "CodigoUsuarioAsignador"});
  Usuario.hasMany(IncidenciaUsuario, { as: "CodigoUsuarioAsignador_IncidenciaUsuarios", foreignKey: "CodigoUsuarioAsignador"});
  Carpeta.belongsTo(Carpeta, { as: "CodigoCarpetaPadre_Carpetum", foreignKey: "CodigoCarpetaPadre"});
  Carpeta.hasMany(Carpeta, { as: "Carpeta", foreignKey: "CodigoCarpetaPadre"});
  CasoPrueba.belongsTo(Carpeta, { as: "CodigoCarpeta_Carpetum", foreignKey: "CodigoCarpeta"});
  Carpeta.hasMany(CasoPrueba, { as: "CasoPruebas", foreignKey: "CodigoCarpeta"});
  CasoPruebaPaso.belongsTo(CasoPrueba, { as: "CodigoCasoPrueba_CasoPrueba", foreignKey: "CodigoCasoPrueba"});
  CasoPrueba.hasMany(CasoPruebaPaso, { as: "CasoPruebaPasos", foreignKey: "CodigoCasoPrueba"});
  EjecucionPruebaDetalle.belongsTo(CasoPrueba, { as: "CodigoCasoPrueba_CasoPrueba", foreignKey: "CodigoCasoPrueba"});
  CasoPrueba.hasMany(EjecucionPruebaDetalle, { as: "EjecucionPruebaDetalles", foreignKey: "CodigoCasoPrueba"});
  EjecucionPruebaPaso.belongsTo(CasoPruebaPaso, { as: "CodigoCasoPruebaPaso_CasoPruebaPaso", foreignKey: "CodigoCasoPruebaPaso"});
  CasoPruebaPaso.hasMany(EjecucionPruebaPaso, { as: "EjecucionPruebaPasos", foreignKey: "CodigoCasoPruebaPaso"});
  ComentarioEjecucionImagen.belongsTo(ComentarioEjecucionDetalle, { as: "CodigoComentario_ComentarioEjecucionDetalle", foreignKey: "CodigoComentario"});
  ComentarioEjecucionDetalle.hasMany(ComentarioEjecucionImagen, { as: "ComentarioEjecucionImagens", foreignKey: "CodigoComentario"});
  EjecucionPruebaDetalle.belongsTo(EjecucionPrueba, { as: "CodigoEjecucionPrueba_EjecucionPrueba", foreignKey: "CodigoEjecucionPrueba"});
  EjecucionPrueba.hasMany(EjecucionPruebaDetalle, { as: "EjecucionPruebaDetalles", foreignKey: "CodigoEjecucionPrueba"});
  ComentarioEjecucionDetalle.belongsTo(EjecucionPruebaDetalle, { as: "CodigoEjecucionPruebaDetalle_EjecucionPruebaDetalle", foreignKey: "CodigoEjecucionPruebaDetalle"});
  EjecucionPruebaDetalle.hasMany(ComentarioEjecucionDetalle, { as: "ComentarioEjecucionDetalles", foreignKey: "CodigoEjecucionPruebaDetalle"});
  EjecucionPruebaPaso.belongsTo(EjecucionPruebaDetalle, { as: "CodigoEjecucionPruebaDetalle_EjecucionPruebaDetalle", foreignKey: "CodigoEjecucionPruebaDetalle"});
  EjecucionPruebaDetalle.hasMany(EjecucionPruebaPaso, { as: "EjecucionPruebaPasos", foreignKey: "CodigoEjecucionPruebaDetalle"});
  Incidencia.belongsTo(EjecucionPruebaDetalle, { as: "CodigoEjecucionPruebaDetalle_EjecucionPruebaDetalle", foreignKey: "CodigoEjecucionPruebaDetalle"});
  EjecucionPruebaDetalle.hasMany(Incidencia, { as: "Incidencia", foreignKey: "CodigoEjecucionPruebaDetalle"});
  CasoPrueba.belongsTo(EstadoCaso, { as: "CodigoEstadoCaso_EstadoCaso", foreignKey: "CodigoEstadoCaso"});
  EstadoCaso.hasMany(CasoPrueba, { as: "CasoPruebas", foreignKey: "CodigoEstadoCaso"});
  IncidenciaEvento.belongsTo(Incidencia, { as: "CodigoIncidencia_Incidencium", foreignKey: "CodigoIncidencia"});
  Incidencia.hasMany(IncidenciaEvento, { as: "IncidenciaEventos", foreignKey: "CodigoIncidencia"});
  IncidenciaUsuario.belongsTo(Incidencia, { as: "CodigoIncidencia_Incidencium", foreignKey: "CodigoIncidencia"});
  Incidencia.hasMany(IncidenciaUsuario, { as: "IncidenciaUsuarios", foreignKey: "CodigoIncidencia"});
  IncidenciaLectura.belongsTo(IncidenciaEvento, { as: "CodigoIncidencia_IncidenciaEvento", foreignKey: "CodigoIncidencia"});
  IncidenciaEvento.hasMany(IncidenciaLectura, { as: "IncidenciaLecturas", foreignKey: "CodigoIncidencia"});
  IncidenciaLectura.belongsTo(IncidenciaEvento, { as: "UltimoEventoLeido_IncidenciaEvento", foreignKey: "UltimoEventoLeido"});
  IncidenciaEvento.hasMany(IncidenciaLectura, { as: "UltimoEventoLeido_IncidenciaLecturas", foreignKey: "UltimoEventoLeido"});
  CasoPrueba.belongsTo(Prioridad, { as: "CodigoPrioridad_Prioridad", foreignKey: "CodigoPrioridad"});
  Prioridad.hasMany(CasoPrueba, { as: "CasoPruebas", foreignKey: "CodigoPrioridad"});
  Incidencia.belongsTo(Prioridad, { as: "CodigoPrioridad_Prioridad", foreignKey: "CodigoPrioridad"});
  Prioridad.hasMany(Incidencia, { as: "Incidencia", foreignKey: "CodigoPrioridad"});
  EjecucionPruebaDetalle.belongsTo(ResultadoEjecucion, { as: "CodigoResultadoEjecucion_ResultadoEjecucion", foreignKey: "CodigoResultadoEjecucion"});
  ResultadoEjecucion.hasMany(EjecucionPruebaDetalle, { as: "EjecucionPruebaDetalles", foreignKey: "CodigoResultadoEjecucion"});
  EjecucionPruebaPaso.belongsTo(ResultadoEjecucion, { as: "CodigoResultadoEjecucion_ResultadoEjecucion", foreignKey: "CodigoResultadoEjecucion"});
  ResultadoEjecucion.hasMany(EjecucionPruebaPaso, { as: "EjecucionPruebaPasos", foreignKey: "CodigoResultadoEjecucion"});
  CasoPrueba.belongsTo(TipoPrueba, { as: "CodigoTipoPrueba_TipoPrueba", foreignKey: "CodigoTipoPrueba"});
  TipoPrueba.hasMany(CasoPrueba, { as: "CasoPruebas", foreignKey: "CodigoTipoPrueba"});

  return {
    Carpeta,
    CasoPrueba,
    CasoPruebaPaso,
    ComentarioEjecucionDetalle,
    ComentarioEjecucionImagen,
    EjecucionPrueba,
    EjecucionPruebaDetalle,
    EjecucionPruebaPaso,
    Empresa,
    EstadoCaso,
    Incidencia,
    IncidenciaEvento,
    IncidenciaLectura,
    IncidenciaUsuario,
    Pagos,
    Permiso,
    PermisoRolRecurso,
    Prioridad,
    Recurso,
    ResultadoEjecucion,
    Rol,
    TipoEmpresa,
    TipoPrueba,
    Usuario,
    UsuarioEmpresa,
  };
}
module.exports = initModels;
module.exports.initModels = initModels;
module.exports.default = initModels;
