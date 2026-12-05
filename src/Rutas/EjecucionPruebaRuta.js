const Express = require('express');
const Router = Express.Router();

const ModeloEjecucionPrueba = 'ejecucionprueba';
const ModeloResultadoEjecucion = 'resultadoejecucion';
const Tabla = 'EjecucionPrueba';

const VerificarToken = require('../FuncionIntermedia/VerificarToken');
const VerificarPermisos = require('../FuncionIntermedia/VerificarPermisos');
const { Subir } = require('../FuncionIntermedia/SubirImagen');
const { ListadoIncidenciasEjecucion, MarcarIncidenciaLeida } = require('../Controladores/AvisosIncidenciaControlador');
const { ObtenerEstadisticasEjecucion } = require('../Controladores/EstadisticasControlador');
const {
  SubirImagenComentario,
  ObtenerImagenComentario,
  EliminarImagenComentario,
  AgregarComentariosDetalle,
  EditarComentarioDetalle,
  EliminarComentarioDetalle,
  ListadoResultadoEjecucion,
  CrearEjecucionPruebaDetalleMultiple,
  ObtenerResultadoEjecucionPorCodigo,
  CrearResultadoEjecucion,
  EditarResultadoEjecucion,
  EliminarResultadoEjecucion,
  ListadoEjecucionPrueba,
  ObtenerEjecucionPruebaPorCodigo,
  CrearEjecucionPrueba,
  EditarEjecucionPrueba,
  EliminarEjecucionPrueba,
  CrearEjecucionPruebaDetalle,
  EditarEjecucionPruebaDetalle,
  EliminarEjecucionPruebaDetalle
} = require('../Controladores/EjecucionPruebaControlador');

// Rutas de ResultadoEjecucion
Router.get(`/${ModeloResultadoEjecucion}/listado`, VerificarToken, VerificarPermisos('ListadoResultadoEjecucion', Tabla), ListadoResultadoEjecucion);
Router.get(`/${ModeloResultadoEjecucion}/:Codigo`, VerificarToken, VerificarPermisos('VerResultadoEjecucion', Tabla), ObtenerResultadoEjecucionPorCodigo);
Router.post(`/${ModeloResultadoEjecucion}/crear`, VerificarToken, VerificarPermisos('CrearResultadoEjecucion', Tabla), CrearResultadoEjecucion);
Router.put(`/${ModeloResultadoEjecucion}/editar/:Codigo`, VerificarToken, VerificarPermisos('EditarResultadoEjecucion', Tabla), EditarResultadoEjecucion);
Router.delete(`/${ModeloResultadoEjecucion}/eliminar/:Codigo`, VerificarToken, VerificarPermisos('EliminarResultadoEjecucion', Tabla), EliminarResultadoEjecucion);

// Rutas de EjecucionPrueba
Router.get(`/${ModeloEjecucionPrueba}/:Codigo/estadisticas`, VerificarToken, VerificarPermisos('VerEjecucionPrueba', Tabla), ObtenerEstadisticasEjecucion);
Router.get(`/${ModeloEjecucionPrueba}/:Codigo/incidencias`, VerificarToken, VerificarPermisos('VerEjecucionPrueba', Tabla), ListadoIncidenciasEjecucion);
Router.put(`/${ModeloEjecucionPrueba}/:Codigo/incidencias/:CodigoIncidencia/leido`, VerificarToken, VerificarPermisos('VerEjecucionPrueba', Tabla), MarcarIncidenciaLeida);
Router.get(`/${ModeloEjecucionPrueba}/listado`, VerificarToken, VerificarPermisos('ListadoEjecucionPrueba', Tabla), ListadoEjecucionPrueba);
Router.get(`/${ModeloEjecucionPrueba}/:Codigo`, VerificarToken, VerificarPermisos('VerEjecucionPrueba', Tabla), ObtenerEjecucionPruebaPorCodigo);
Router.post(`/${ModeloEjecucionPrueba}/crear`, VerificarToken, VerificarPermisos('CrearEjecucionPrueba', Tabla), CrearEjecucionPrueba);
Router.put(`/${ModeloEjecucionPrueba}/editar/:Codigo`, VerificarToken, VerificarPermisos('EditarEjecucionPrueba', Tabla), EditarEjecucionPrueba);
Router.delete(`/${ModeloEjecucionPrueba}/eliminar/:Codigo`, VerificarToken, VerificarPermisos('EliminarEjecucionPrueba', Tabla), EliminarEjecucionPrueba);

// Rutas de EjecucionPruebaDetalle
Router.post(`/${ModeloEjecucionPrueba}/:Codigo/detalles/crear`, VerificarToken, VerificarPermisos('CrearDetalleEjecucionPrueba', Tabla), CrearEjecucionPruebaDetalle);
Router.post(`/${ModeloEjecucionPrueba}/:Codigo/detalles/crear-multiple`, VerificarToken, VerificarPermisos('CrearDetalleEjecucionPrueba', Tabla), CrearEjecucionPruebaDetalleMultiple);
Router.put(`/${ModeloEjecucionPrueba}/:Codigo/detalles/:CodigoDetalle`, VerificarToken, VerificarPermisos('EditarDetalleEjecucionPrueba', Tabla), EditarEjecucionPruebaDetalle);
Router.delete(`/${ModeloEjecucionPrueba}/:Codigo/detalles/:CodigoDetalle`, VerificarToken, VerificarPermisos('EliminarDetalleEjecucionPrueba', Tabla), EliminarEjecucionPruebaDetalle);
Router.post(`/${ModeloEjecucionPrueba}/:Codigo/detalles/:CodigoDetalle/comentarios`, VerificarToken, VerificarPermisos('EditarDetalleEjecucionPrueba', Tabla), AgregarComentariosDetalle);
Router.put(`/${ModeloEjecucionPrueba}/:Codigo/detalles/:CodigoDetalle/comentarios/:CodigoComentario`, VerificarToken, VerificarPermisos('EditarDetalleEjecucionPrueba', Tabla), EditarComentarioDetalle);
Router.delete(`/${ModeloEjecucionPrueba}/:Codigo/detalles/:CodigoDetalle/comentarios/:CodigoComentario`, VerificarToken, VerificarPermisos('EditarDetalleEjecucionPrueba', Tabla), EliminarComentarioDetalle);
Router.post(`/${ModeloEjecucionPrueba}/:Codigo/detalles/:CodigoDetalle/comentarios/:CodigoComentario/imagenes`, VerificarToken, VerificarPermisos('EditarDetalleEjecucionPrueba', Tabla), Subir.single('Imagen'), SubirImagenComentario);
Router.get(`/${ModeloEjecucionPrueba}/:Codigo/detalles/:CodigoDetalle/comentarios/:CodigoComentario/imagenes/:CodigoImagen`, VerificarToken, VerificarPermisos('VerEjecucionPrueba', Tabla), ObtenerImagenComentario);
Router.delete(`/${ModeloEjecucionPrueba}/:Codigo/detalles/:CodigoDetalle/comentarios/:CodigoComentario/imagenes/:CodigoImagen`, VerificarToken, VerificarPermisos('EditarDetalleEjecucionPrueba', Tabla), EliminarImagenComentario);



module.exports = Router;
