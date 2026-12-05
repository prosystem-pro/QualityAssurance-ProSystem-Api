const Servicio = require('../Servicios/EstadisticasServicio');
const ManejarError = require('../Utilidades/ErrorControladores');
const ResponderExito = require('../Utilidades/RespuestaExitosaControlador');

const ObtenerEstadisticasEjecucion = async (req, res) => {
  try {
    const Estadisticas = await Servicio.ObtenerEstadisticasEjecucion(
      req.params.Codigo, req.query.CodigoEmpresa, req.Datos
    );
    return ResponderExito(res, 'Estadísticas de ejecución obtenidas correctamente.', Estadisticas);
  } catch (error) {
    return ManejarError(error, res, 'Error al obtener estadísticas de la ejecución');
  }
};

const ObtenerEstadisticasDashboard = async (req, res) => {
  try {
    const Estadisticas = await Servicio.ObtenerEstadisticasDashboard(
      req.query.CodigoEmpresa, req.Datos
    );
    return ResponderExito(res, 'Estadísticas del Dashboard obtenidas correctamente.', Estadisticas);
  } catch (error) {
    return ManejarError(error, res, 'Error al obtener estadísticas del Dashboard');
  }
};

module.exports = { ObtenerEstadisticasEjecucion, ObtenerEstadisticasDashboard };
