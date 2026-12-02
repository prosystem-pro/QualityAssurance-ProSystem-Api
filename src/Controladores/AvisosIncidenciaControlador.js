const Servicio = require('../Servicios/AvisosIncidenciaServicio');
const ManejarError = require('../Utilidades/ErrorControladores');
const ResponderExito = require('../Utilidades/RespuestaExitosaControlador');

const ListadoIncidenciasEjecucion = async (req, res) => {
  try {
    const Datos = await Servicio.ListadoIncidenciasEjecucion(req.params.Codigo, req.query.CodigoEmpresa, req.Datos);
    return ResponderExito(res, 'Incidencias obtenidas correctamente.', Datos);
  } catch (error) {
    return ManejarError(error, res, 'Error al obtener incidencias de la ejecución');
  }
};

const MarcarIncidenciaLeida = async (req, res) => {
  try {
    const Datos = await Servicio.MarcarIncidenciaLeida(
      req.params.Codigo, req.params.CodigoIncidencia, req.body, req.query.CodigoEmpresa, req.Datos
    );
    return ResponderExito(res, 'Lectura registrada correctamente.', Datos);
  } catch (error) {
    return ManejarError(error, res, 'Error al registrar la lectura');
  }
};

module.exports = { ListadoIncidenciasEjecucion, MarcarIncidenciaLeida };
