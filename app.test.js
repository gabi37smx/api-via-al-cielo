"use strict";
/* Pruebas de la API (node --test, sin dependencias): con una colección de
   mentira en memoria. Sobre todo, que el ranking del 3D vaya aparte del 2D. */
const test = require("node:test");
const assert = require("node:assert");
const { crearApp } = require("./app");

/** Una colección de MongoDB de mentira: find(filtro).sort().limit().toArray() e insertOne. */
function coleccionFalsa(iniciales = []) {
  const docs = [...iniciales];
  const cumple = (d, f) => Object.entries(f).every(([k, v]) => (v && typeof v === "object" && "$ne" in v ? d[k] !== v.$ne : d[k] === v));
  return {
    docs,
    find(filtro) {
      let r = docs.filter((d) => cumple(d, filtro));
      const cursor = {
        sort() { r = [...r].sort((a, b) => b.p - a.p || a.t - b.t); return cursor; },
        limit(n) { r = r.slice(0, n); return cursor; },
        async toArray() { return r.map(({ n, p, s, t }) => ({ n, p, s, t })); },
      };
      return cursor;
    },
    async insertOne(d) { docs.push(d); },
  };
}

/** Arranca la API en un puerto libre y devuelve cómo pedirle cosas; `ahora` se puede adelantar. */
async function arrancar(coleccion) {
  let reloj = Date.now();
  const servidor = crearApp({ coleccion, secreto: "un-secreto-de-prueba-largo", ahora: () => reloj });
  await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${servidor.address().port}`;
  return {
    pedir: (ruta, opciones) => fetch(base + ruta, opciones).then(async (r) => ({ estado: r.status, cuerpo: await r.json().catch(() => null) })),
    adelantar: (ms) => { reloj += ms; },
    cerrar: () => new Promise((ok) => servidor.close(ok)),
  };
}

const enviar = (api, datos) => api.pedir("/api/ranking", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(datos) });

test("el ranking del 3D va aparte del 2D (y el 2D sigue como siempre)", async () => {
  const coleccion = coleccionFalsa([
    { n: "ANA", p: 900, s: 5, t: 1 },
    { n: "BETO", p: 700, s: 4, t: 2 },
  ]);
  const api = await arrancar(coleccion);
  try {
    // Sin nada, el del 2D: las de antes (sin j).
    assert.deepStrictEqual((await api.pedir("/api/ranking")).cuerpo.map((x) => x.n), ["ANA", "BETO"]);
    // El del 3D, de momento vacío.
    assert.deepStrictEqual((await api.pedir("/api/ranking?juego=3d")).cuerpo, []);
    // Una partida del 3D: 1320 m (París, pantalla 6), jugando más de 100 s.
    const { token } = (await api.pedir("/api/inicio")).cuerpo;
    api.adelantar(200 * 1000);
    const r = await enviar(api, { n: "gabi", p: 1320, s: 6, tk: token, j: "3d" });
    assert.strictEqual(r.estado, 200, JSON.stringify(r.cuerpo));
    assert.deepStrictEqual(r.cuerpo.ranking.map((x) => x.n), ["GABI"]);
    assert.strictEqual(coleccion.docs.at(-1).j, "3d");
    // Cada uno, el suyo.
    assert.deepStrictEqual((await api.pedir("/api/ranking?juego=3d")).cuerpo.map((x) => x.n), ["GABI"]);
    assert.deepStrictEqual((await api.pedir("/api/ranking")).cuerpo.map((x) => x.n), ["ANA", "BETO"]);
  } finally {
    await api.cerrar();
  }
});

test("una partida del 2D (sin j) se guarda como siempre, en el del 2D", async () => {
  const coleccion = coleccionFalsa();
  const api = await arrancar(coleccion);
  try {
    const { token } = (await api.pedir("/api/inicio")).cuerpo;
    api.adelantar(100 * 1000);
    const r = await enviar(api, { n: "MAR", p: 500, s: 3, tk: token });
    assert.strictEqual(r.estado, 200, JSON.stringify(r.cuerpo));
    assert.strictEqual(coleccion.docs[0].j, undefined);
    assert.deepStrictEqual((await api.pedir("/api/ranking?juego=3d")).cuerpo, []);
  } finally {
    await api.cerrar();
  }
});

test("siguen las trampas tiradas: más rápido de lo posible y token repetido", async () => {
  const api = await arrancar(coleccionFalsa());
  try {
    const { token } = (await api.pedir("/api/inicio")).cuerpo;
    api.adelantar(10 * 1000);
    // 1320 m en 10 s: más de 14 m/s (con 300 m de margen).
    assert.strictEqual((await enviar(api, { n: "TRAMPA", p: 1320, s: 6, tk: token, j: "3d" })).cuerpo.error, "puntuacion_imposible");
    api.adelantar(200 * 1000);
    assert.strictEqual((await enviar(api, { n: "BIEN", p: 1320, s: 6, tk: token, j: "3d" })).estado, 200);
    api.adelantar(30 * 1000);
    assert.strictEqual((await enviar(api, { n: "OTRA", p: 1320, s: 6, tk: token, j: "3d" })).cuerpo.error, "token_usado");
  } finally {
    await api.cerrar();
  }
});
