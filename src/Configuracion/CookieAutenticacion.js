const NombreCookieToken = 'carritoweb_access_token';
const DuracionCookieTokenMs = 3 * 60 * 60 * 1000;

const OpcionesCookieToken = {
  httpOnly: true,
  secure: process.env.COOKIE_SECURE !== 'false',
  sameSite: 'lax',
  path: '/',
  ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {})
};

module.exports = {
  NombreCookieToken,
  DuracionCookieTokenMs,
  OpcionesCookieToken
};
