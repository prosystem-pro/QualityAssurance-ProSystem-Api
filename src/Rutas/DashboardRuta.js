const Express = require('express');
const Router = Express.Router();

const { ObtenerEmpresas } = require('../Controladores/DashboardControlador');
const { ObtenerEstadisticasDashboard } = require('../Controladores/EstadisticasControlador');
const VerificarToken = require('../FuncionIntermedia/VerificarToken');
const VerificarPermisos = require('../FuncionIntermedia/VerificarPermisos');

const Tabla = 'Dashboard';

Router.get('/dashboard/empresas',VerificarToken,VerificarPermisos('ListadoDashboard', Tabla),ObtenerEmpresas);
Router.get('/dashboard/estadisticas',VerificarToken,VerificarPermisos('ListadoDashboard', Tabla),ObtenerEstadisticasDashboard);

module.exports = Router;
