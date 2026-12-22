const NombreCookieToken = 'quality_assurance_access_token';
const DuracionCookieTokenMs = 3 * 60 * 60 * 1000;
const CookieSegura = process.env.COOKIE_SECURE !== 'false';

const OpcionesCookieToken = {
  httpOnly: true,
  secure: CookieSegura,
  sameSite: CookieSegura ? 'none' : 'lax',
  path: '/',
  ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {})
};

module.exports = {
  NombreCookieToken,
  DuracionCookieTokenMs,
  OpcionesCookieToken
};
