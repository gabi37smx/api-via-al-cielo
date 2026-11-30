# api-via-al-cielo

API del ranking de **Vía al Cielo** (el juego 2D de la web y Vía al Cielo 3D), en Render con MongoDB Atlas.

| Ruta | Qué hace |
|---|---|
| `GET /api/ranking` | el top 10 del juego **2D**: `[{ n, p, s, t }]` (iniciales, metros, pantalla, cuándo) |
| `GET /api/ranking?juego=3d` | el top 10 del juego **3D** (va aparte) |
| `GET /api/inicio` | un token de partida (el juego lo pide al empezar a jugar) |
| `POST /api/ranking` | guarda `{ n, p, s, tk }` (y `j: "3d"` si es del 3D) si pasa las validaciones: iniciales de 3 a 6, metros coherentes con la pantalla, token firmado y sin repetir, no más rápido de 14 m/s y como mucho un envío cada 20 s por IP |

Variables de entorno: `MONGODB_URI`, `SECRETO_TOKEN` y `ORIGENES_PERMITIDOS` (las webs que pueden usarla; ver `server.js`).

```
npm start   # arranca la API
npm test    # las pruebas (node --test, sin dependencias)
```
