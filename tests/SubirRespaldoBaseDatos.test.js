const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const Express = require('express');

const CargarOriginal = Module._load;
Module._load = function (Solicitud, Padre, Principal) {
  if (Solicitud === '../Servicios/RespaldoBaseDatosServicio') {
    return { ObtenerLimiteBytes: () => 1024 * 1024 };
  }
  return CargarOriginal.call(this, Solicitud, Padre, Principal);
};
const SubirRespaldo = require('../src/FuncionIntermedia/SubirRespaldoBaseDatos');
Module._load = CargarOriginal;

test('recibe paquetes de empresa .qacompany y rechaza extensiones ajenas', async () => {
  const App = Express();
  App.post('/respaldo', SubirRespaldo, (req, res) =>
    res.status(200).json({ Nombre: req.file.originalname }));
  const Servidor = await new Promise((resolve) => {
    const Instancia = App.listen(0, '127.0.0.1', () => resolve(Instancia));
  });
  const Url = `http://127.0.0.1:${Servidor.address().port}/respaldo`;
  const EnviarArchivo = async (Nombre) => {
    const Formulario = new FormData();
    Formulario.append('Archivo', new Blob(['paquete']), Nombre);
    return fetch(Url, { method: 'POST', body: Formulario });
  };
  try {
    const Correcto = await EnviarArchivo('empresa.qacompany');
    assert.equal(Correcto.status, 200);
    assert.deepEqual(await Correcto.json(), { Nombre: 'empresa.qacompany' });
    const Incorrecto = await EnviarArchivo('empresa.zip');
    assert.equal(Incorrecto.status, 400);
  } finally {
    await new Promise((resolve, reject) =>
      Servidor.close((Error) => Error ? reject(Error) : resolve()));
  }
});
