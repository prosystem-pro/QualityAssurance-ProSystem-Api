const {
  IniciarSesionServicio,
  CambiarEmpresaServicio
} = require('../Servicios/LoginServicio');
const ResponderExito = require('../Utilidades/RespuestaExitosaControlador');
const ManejarError = require('../Utilidades/ErrorControladores');
const {
  NombreCookieToken,
  DuracionCookieTokenMs,
  OpcionesCookieToken
} = require('../Configuracion/CookieAutenticacion');

const ResponderConCookie = (res, mensaje, Resultado) => {
  const { Token, ...DatosRespuesta } = Resultado;
  if (!Token) {
    throw new Error('El servicio de autenticación no generó un token');
  }

  res.cookie(NombreCookieToken, Token, {
    ...OpcionesCookieToken,
    maxAge: DuracionCookieTokenMs
  });
  return ResponderExito(res, mensaje, DatosRespuesta);
};

const IniciarSesion = async (req, res) => {
  try {
    const Resultado = await IniciarSesionServicio(req.body.NombreUsuario, req.body.Clave);
    return ResponderConCookie(res, 'Inicio de sesión exitoso', Resultado);
  } catch (error) {
    return ManejarError(error, res, 'Error al iniciar sesión', 401);
  }
};

const CambiarEmpresa = async (req, res) => {
  try {
    const Resultado = await CambiarEmpresaServicio(
      req.body?.CodigoEmpresa,
      req.Datos
    );
    return ResponderConCookie(res, 'Empresa activa cambiada correctamente.', Resultado);
  } catch (error) {
    return ManejarError(error, res, 'Error al cambiar la empresa');
  }
};

const CerrarSesion = (req, res) => {
  res.clearCookie(NombreCookieToken, OpcionesCookieToken);
  return ResponderExito(res, 'Sesión cerrada correctamente.');
};

module.exports = {
  IniciarSesion,
  CambiarEmpresa,
  CerrarSesion
};
