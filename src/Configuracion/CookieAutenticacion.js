const NombreCookieToken = 'quality_assurance_access_token';
const DuracionCookieTokenMs = 3 * 60 * 60 * 1000;
const ValorCookieSegura = process.env.COOKIE_SECURE?.trim().toLowerCase();
const SameSiteCookie = process.env.COOKIE_SAME_SITE?.trim().toLowerCase();

if (ValorCookieSegura !== 'true' && ValorCookieSegura !== 'false') {
  throw new Error('COOKIE_SECURE debe configurarse como "true" o "false".');
}

if (!['strict', 'lax', 'none'].includes(SameSiteCookie)) {
  throw new Error('COOKIE_SAME_SITE debe ser "strict", "lax" o "none".');
}

const CookieSegura = ValorCookieSegura === 'true';

if (SameSiteCookie === 'none' && !CookieSegura) {
  throw new Error('COOKIE_SAME_SITE=none requiere COOKIE_SECURE=true.');
}

const DominioCookie = process.env.COOKIE_DOMAIN?.trim();
const OpcionesCookieToken = {
  httpOnly: true,
  secure: CookieSegura,
  sameSite: SameSiteCookie,
  path: '/',
  ...(DominioCookie ? { domain: DominioCookie } : {})
};

module.exports = {
  NombreCookieToken,
  DuracionCookieTokenMs,
  OpcionesCookieToken
};
