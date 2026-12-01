const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const cargarOriginal = Module._load;
Module._load = function(solicitud, padre, principal) {
  if (padre && padre.filename.endsWith('FirebaseConfiguracion.js')) {
    if (solicitud === 'firebase-admin/app') {
      return { cert: () => ({}), getApps: () => [], initializeApp: () => ({}) };
    }
    if (solicitud === 'firebase-admin/storage') {
      return { getStorage: () => ({ bucket: () => ({}) }) };
    }
  }
  return cargarOriginal.call(this, solicitud, padre, principal);
};
const { ObtenerAlmacenamiento } = require('../src/Configuracion/FirebaseConfiguracion');
Module._load = cargarOriginal;

test('informa la configuración faltante o una clave privada inválida', () => {
  const variables = [
    'FIREBASE_PROJECT_ID', 'FIREBASE_PRIVATE_KEY',
    'FIREBASE_CLIENT_EMAIL', 'FIREBASE_BUCKET'
  ];
  const valoresAnteriores = Object.fromEntries(variables.map((nombre) => [nombre, process.env[nombre]]));
  try {
    for (const nombre of variables) process.env[nombre] = 'prueba';
    delete process.env.FIREBASE_BUCKET;
    assert.throws(ObtenerAlmacenamiento, {
      statusCode: 500,
      message: 'Variable de entorno faltante: FIREBASE_BUCKET'
    });
    process.env.FIREBASE_BUCKET = 'prueba';
    assert.throws(ObtenerAlmacenamiento, {
      statusCode: 500,
      message: 'FIREBASE_PRIVATE_KEY no contiene una clave privada válida.'
    });
  } finally {
    for (const nombre of variables) {
      if (valoresAnteriores[nombre] === undefined) delete process.env[nombre];
      else process.env[nombre] = valoresAnteriores[nombre];
    }
  }
});
