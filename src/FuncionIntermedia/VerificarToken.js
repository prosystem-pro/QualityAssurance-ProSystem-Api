const Jwt = require("jsonwebtoken");
require("dotenv").config();
const ManejarError = require('../Utilidades/ErrorControladores');
const { LanzarError } = require('../Utilidades/ErrorServicios');
const { NombreCookieToken } = require('../Configuracion/CookieAutenticacion');

const ObtenerTokenCookie = (Cookies, Nombre) => {
  if (!Cookies) return null;

  const Prefijo = `${Nombre}=`;
  const Cookie = Cookies.split(';')
    .map((Parte) => Parte.trim())
    .find((Parte) => Parte.startsWith(Prefijo));

  return Cookie ? Cookie.slice(Prefijo.length) : null;
};

const VerificarToken = (req, res, next) => {
  if (!process.env.CLAVE_SECRETA_TOKEN) {
    return ManejarError(
      new Error('CLAVE_SECRETA_TOKEN no configurada en el entorno'),
      res,
      'Error de configuración de seguridad'
    );
  }

  const Authorization = req.header("Authorization");
  const TokenBearer = Authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  const Token = TokenBearer || ObtenerTokenCookie(
    req.headers.cookie,
    NombreCookieToken
  );

  try {
    if (!Token) {
      LanzarError('Acceso denegado, token requerido', 401);
    }

    const Decodificado = Jwt.verify(
      Token,
      process.env.CLAVE_SECRETA_TOKEN,
      { algorithms: ['HS256'] }
    );
    const ClaimsRequeridos = [
      'CodigoUsuario',
      'CodigoRol',
      'NombreUsuario',
      'NombreRol',
      'SuperAdmin'
    ];
    const ClaimsValidos =
      Decodificado &&
      typeof Decodificado === 'object' &&
      !Array.isArray(Decodificado) &&
      ClaimsRequeridos.every((Claim) =>
        Object.prototype.hasOwnProperty.call(Decodificado, Claim)
      ) &&
      Number.isSafeInteger(Number(Decodificado.CodigoUsuario)) &&
      Number(Decodificado.CodigoUsuario) >= 0 &&
      typeof Decodificado.NombreUsuario === 'string';

    if (!ClaimsValidos) {
      LanzarError('El token no contiene los datos de usuario requeridos', 401);
    }

    req.Datos = Decodificado;
  } catch (error) {
    return ManejarError(error, res, 'Token inválido o expirado', 401);
  }

  return next();
};

module.exports = VerificarToken;
