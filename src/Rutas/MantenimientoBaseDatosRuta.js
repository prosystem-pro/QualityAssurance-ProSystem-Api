const Express = require('express');
const Router = Express.Router();

const VerificarToken = require('../FuncionIntermedia/VerificarToken');
const VerificarPermisos = require('../FuncionIntermedia/VerificarPermisos');
const {
  LimpiarSoloRegistrosTotal,
  VaciarTotalBaseDatos,
  LimpiarBaseDatosReplicaCliente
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

module.exports = Router;
