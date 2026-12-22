const test = require('node:test');
const assert = require('node:assert/strict');
const Jwt = require('jsonwebtoken');
const Module = require('node:module');

const ClavePrueba = 'clave-prueba-autenticacion-cookie';
process.env.CLAVE_SECRETA_TOKEN = ClavePrueba;

let ResultadoLogin = {
  Token: 'jwt-de-prueba',
  usuario: { CodigoUsuario: 5, NombreUsuario: 'usuario' }
};

const CargarOriginal = Module._load;
Module._load = function(solicitud, padre, principal) {
  if (padre && padre.filename.endsWith('LoginControlador.js') &&
      solicitud === '../Servicios/LoginServicio') {
    return {
      async IniciarSesionServicio() {
        return ResultadoLogin;
      },
      async CambiarEmpresaServicio() {
        return ResultadoLogin;
      }
    };
  }
  return CargarOriginal.call(this, solicitud, padre, principal);
};

const {
  IniciarSesion,
  CambiarEmpresa,
  CerrarSesion
} = require('../src/Controladores/LoginControlador');
Module._load = CargarOriginal;

const VerificarToken = require('../src/FuncionIntermedia/VerificarToken');
const RutaConfiguracionCookie = require.resolve('../src/Configuracion/CookieAutenticacion');
const { NombreCookieToken } = require(RutaConfiguracionCookie);

const CrearRespuesta = () => ({
  statusCode: null,
  body: null,
  cookieSet: null,
  cookieCleared: null,
  status(statusCode) {
    this.statusCode = statusCode;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
  cookie(nombre, valor, opciones) {
    this.cookieSet = { nombre, valor, opciones };
    return this;
  },
  clearCookie(nombre, opciones) {
    this.cookieCleared = { nombre, opciones };
    return this;
  }
});

const CrearToken = (CodigoUsuario) => Jwt.sign({
  CodigoUsuario,
  CodigoRol: 7,
  NombreUsuario: 'usuario',
  NombreRol: 'Administrador',
  SuperAdmin: null
}, ClavePrueba, { expiresIn: '1h', algorithm: 'HS256' });

test('login establece cookie HttpOnly y omite el token de la respuesta', async () => {
  const res = CrearRespuesta();
  ResultadoLogin = {
    Token: 'jwt-login',
    usuario: { CodigoUsuario: 5, NombreUsuario: 'usuario' }
  };

  await IniciarSesion({ body: { NombreUsuario: 'usuario', Clave: 'clave' } }, res);

  assert.equal(res.cookieSet.nombre, NombreCookieToken);
  assert.equal(res.cookieSet.valor, 'jwt-login');
  assert.equal(res.cookieSet.opciones.httpOnly, true);
  assert.equal(res.cookieSet.opciones.secure, true);
  assert.equal(res.cookieSet.opciones.sameSite, 'none');
  assert.equal(res.cookieSet.opciones.maxAge, 3 * 60 * 60 * 1000);
  assert.equal(Object.hasOwn(res.body.data, 'Token'), false);
});

test('COOKIE_SECURE=false permite cookies de sesión en desarrollo HTTP', () => {
  const valorAnterior = process.env.COOKIE_SECURE;
  const moduloAnterior = require.cache[RutaConfiguracionCookie];

  try {
    process.env.COOKIE_SECURE = 'false';
    delete require.cache[RutaConfiguracionCookie];

    const { OpcionesCookieToken } = require(RutaConfiguracionCookie);
    assert.equal(OpcionesCookieToken.secure, false);
    assert.equal(OpcionesCookieToken.sameSite, 'lax');
  } finally {
    if (valorAnterior === undefined) {
      delete process.env.COOKIE_SECURE;
    } else {
      process.env.COOKIE_SECURE = valorAnterior;
    }
    require.cache[RutaConfiguracionCookie] = moduloAnterior;
  }
});

test('logout elimina la cookie de autenticación', () => {
  const res = CrearRespuesta();

  CerrarSesion({}, res);

  assert.equal(res.cookieCleared.nombre, NombreCookieToken);
  assert.equal(res.cookieCleared.opciones.httpOnly, true);
  assert.equal(res.cookieCleared.opciones.secure, true);
});

test('cambiar empresa reemplaza la cookie sin devolver el token', async () => {
  const res = CrearRespuesta();
  ResultadoLogin = {
    Token: 'jwt-empresa',
    usuario: { CodigoUsuario: 5, CodigoEmpresa: 9 }
  };

  await CambiarEmpresa({ body: { CodigoEmpresa: 9 }, Datos: { CodigoUsuario: 5 } }, res);

  assert.equal(res.cookieSet.valor, 'jwt-empresa');
  assert.equal(Object.hasOwn(res.body.data, 'Token'), false);
});

test('autenticación acepta el token de la cookie', () => {
  const req = {
    headers: {
      cookie: `preferencia=oscura; ${NombreCookieToken}=${CrearToken(5)}`
    },
    header() {
      return undefined;
    }
  };
  const res = CrearRespuesta();
  let Continuo = false;

  VerificarToken(req, res, () => {
    Continuo = true;
  });

  assert.equal(Continuo, true);
  assert.equal(req.Datos.CodigoUsuario, 5);
});

test('Authorization Bearer tiene prioridad sobre la cookie', () => {
  const req = {
    headers: {
      cookie: `${NombreCookieToken}=${CrearToken(8)}`
    },
    header(nombre) {
      return nombre === 'Authorization' ? `Bearer ${CrearToken(7)}` : undefined;
    }
  };
  const res = CrearRespuesta();

  VerificarToken(req, res, () => {});

  assert.equal(req.Datos.CodigoUsuario, 7);
});

test('rechaza un Bearer inválido aunque haya una cookie válida', () => {
  const req = {
    headers: {
      cookie: `${NombreCookieToken}=${CrearToken(8)}`
    },
    header(nombre) {
      return nombre === 'Authorization' ? 'Bearer token-invalido' : undefined;
    }
  };
  const res = CrearRespuesta();
  let Continuo = false;
  const ErrorOriginal = console.error;
  console.error = () => {};

  try {
    VerificarToken(req, res, () => {
      Continuo = true;
    });
  } finally {
    console.error = ErrorOriginal;
  }

  assert.equal(Continuo, false);
  assert.equal(res.statusCode, 401);
});
