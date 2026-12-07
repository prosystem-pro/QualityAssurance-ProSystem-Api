const Express = require('express');
const Router = Express.Router();

const VerificarToken = require('../FuncionIntermedia/VerificarToken');
const VerificarPermisos = require('../FuncionIntermedia/VerificarPermisos');
const SubirRespaldoBaseDatos = require('../FuncionIntermedia/SubirRespaldoBaseDatos');
const {
  LimpiarSoloRegistrosTotal,
  VaciarTotalBaseDatos,
  LimpiarBaseDatosReplicaCliente,
  CrearRespaldo,
  RestaurarRespaldo,
  CrearRespaldoEmpresa,
  RestaurarRespaldoEmpresa,
  EliminarDatosEmpresa
} = require('../Controladores/MantenimientoBaseDatosControlador');

const Tabla = 'MantenimientoBaseDatos';

Router.post(
  '/mantenimiento/basedatos/limpiar-registros',
  VerificarToken,
  VerificarPermisos('LimpiarSoloRegistrosTotal', Tabla),
  LimpiarSoloRegistrosTotal
);
Router.post(
  '/mantenimiento/basedatos/vaciar-total',
  VerificarToken,
  VerificarPermisos('VaciarTotalBaseDatos', Tabla),
  VaciarTotalBaseDatos
);
Router.post(
  '/mantenimiento/basedatos/limpiar-replica-cliente',
  VerificarToken,
  VerificarPermisos('LimpiarBaseDatosReplicaCliente', Tabla),
  LimpiarBaseDatosReplicaCliente
);
Router.get(
  '/mantenimiento/basedatos/respaldo',
  VerificarToken,
  VerificarPermisos('CrearRespaldoBaseDatos', Tabla),
  CrearRespaldo
);
Router.post(
  '/mantenimiento/basedatos/restaurar-respaldo',
  VerificarToken,
  VerificarPermisos('RestaurarRespaldoBaseDatos', Tabla),
  SubirRespaldoBaseDatos,
  RestaurarRespaldo
);
Router.get(
  '/mantenimiento/basedatos/empresas/:CodigoEmpresa/respaldo',
  VerificarToken,
  VerificarPermisos('CrearRespaldoBaseDatos', Tabla),
  CrearRespaldoEmpresa
);
Router.post(
  '/mantenimiento/basedatos/empresas/restaurar-respaldo',
  VerificarToken,
  VerificarPermisos('RestaurarRespaldoBaseDatos', Tabla),
  SubirRespaldoBaseDatos,
  RestaurarRespaldoEmpresa
);
Router.delete(
  '/mantenimiento/basedatos/empresas/:CodigoEmpresa',
  VerificarToken,
  VerificarPermisos('LimpiarSoloRegistrosTotal', Tabla),
  EliminarDatosEmpresa
);

module.exports = Router;
