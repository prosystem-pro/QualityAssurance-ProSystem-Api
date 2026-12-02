const { ObtenerPermisosPorRolYRecurso } = require('../Servicios/PermisoPorRolRecursoServicio');
const ManejarError = require('../Utilidades/ErrorControladores');
const { LanzarError } = require('../Utilidades/ErrorServicios');

// Autoriza si el rol tiene al menos uno de los permisos indicados.
const VerificarAlgunPermiso = (Permisos, Recurso) => {
  return async (req, res, next) => {
    try {
      const { CodigoRol, SuperAdmin } = req.Datos;

      if (SuperAdmin === 1) return next();
      if (!CodigoRol) LanzarError('No autorizado, rol no proporcionado', 403);

      for (const Permiso of Permisos) {
        try {
          const Asignados = await ObtenerPermisosPorRolYRecurso(CodigoRol, Recurso, Permiso);
          if (Asignados.includes(Permiso)) return next();
        } catch (error) {
          if (!error.esControlado) throw error;
        }
      }
      LanzarError('No tienes permiso para realizar esta acción', 403);
    } catch (error) {
      return ManejarError(error, res, 'Error verificando permisos');
    }
  };
};

module.exports = VerificarAlgunPermiso;
