const { ObtenerPermisosPorRolYRecurso } = require('../Servicios/PermisoPorRolRecursoServicio');
const ManejarError = require('../Utilidades/ErrorControladores');
const { LanzarError } = require('../Utilidades/ErrorServicios');

// Autoriza si el rol tiene al menos uno de los permisos indicados.
const VerificarAlgunPermiso = (Permisos, Recurso) => {
  const Combinaciones = Recurso === undefined
    ? Permisos
    : (Array.isArray(Recurso) ? Recurso : [Recurso]).flatMap((NombreRecurso) =>
      Permisos.map((Permiso) => ({ Permiso, Recurso: NombreRecurso }))
    );

  return async (req, res, next) => {
    try {
      const { CodigoRol, SuperAdmin } = req.Datos;

      if (SuperAdmin === 1) return next();
      if (!CodigoRol) LanzarError('No autorizado, rol no proporcionado', 403);

      for (const { Permiso, Recurso: NombreRecurso } of Combinaciones) {
        try {
          const Asignados = await ObtenerPermisosPorRolYRecurso(
            CodigoRol,
            NombreRecurso,
            Permiso
          );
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
