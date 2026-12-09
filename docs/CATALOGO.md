# Catálogo de ejemplo: videojuegos reales

Datos de ejemplo de NEXUS GAMES: 18 SKUs. Un SKU es un videojuego en una plataforma concreta.

- **Precios:** son valores **demostrativos en pesos mexicanos (MXN)**. No representan precios oficiales ni de ninguna tienda.
- **Stock:** es ficticio. Algunos productos tienen el stock en el mínimo o por debajo para que el dashboard muestre alertas.
- **Plataformas:** cada juego se asignó solo a plataformas con **versión nativa**, verificadas el 2026-12-09. Por ejemplo, *Red Dead Redemption 2* no tiene versión nativa de PS5 ni de Xbox Series (se juega por retrocompatibilidad), así que figura solo en PC. Minecraft figura en PS5 porque su versión nativa está confirmada en minecraft.net (22 de octubre de 2024).
- **Descripciones:** la tabla `PRODUCTOS` no tiene columna de descripción y no se modificó su estructura. Por eso las descripciones están solo en este documento.
- **Scripts:** `database/03_seed_data.sql` carga este catálogo en instalaciones nuevas. `database/05_catalogo_real.sql` actualiza una base que todavía tiene la carga ficticia anterior; se ejecuta con `npm run cloud:catalog`.

| ID | SKU | Videojuego | Categoría | Plataforma | Precio demo (MXN) | Stock / mín. | Descripción |
|---|---|---|---|---|---|---|---|
| 1 | `NS2-ZELDA-TOTK` | The Legend of Zelda: Tears of the Kingdom - Nintendo Switch 2 Edition | Accion | Nintendo Switch 2 | 1,599 | 24 / 8 | Aventura de mundo abierto en Hyrule y sus islas del cielo; edición mejorada para Switch 2 |
| 2 | `PS5-ELDEN-RING` | Elden Ring | RPG | PlayStation 5 | 1,199 | 15 / 6 | RPG de acción de mundo abierto en las Tierras Intermedias |
| 3 | `PC-MINECRAFT` | Minecraft | Accion | PC | 599 | 60 / 10 | Construcción, exploración y supervivencia en mundos de bloques |
| 4 | `PS5-CYBERPUNK-2077` | Cyberpunk 2077 | RPG | PlayStation 5 | 1,099 | 9 / 5 | RPG de mundo abierto en la megalópolis futurista de Night City |
| 5 | `PC-RDR2` | Red Dead Redemption 2 | Accion | PC | 1,099 | 4 / 6 | Aventura en el ocaso del viejo oeste con Arthur Morgan |
| 6 | `PS5-GOW-RAGNAROK` | God of War Ragnarök | Accion | PlayStation 5 | 1,399 | 18 / 6 | Acción basada en la mitología nórdica con Kratos y Atreus |
| 7 | `PC-HOLLOW-KNIGHT` | Hollow Knight | Plataformas | PC | 269 | 35 / 8 | Plataformas y exploración en el reino subterráneo de Hallownest |
| 8 | `PS5-RE4` | Resident Evil 4 | Shooter | PlayStation 5 | 899 | 0 / 5 | *Survival horror* con disparos en tercera persona (remake de 2023) |
| 9 | `PC-BALDURS-GATE-3` | Baldur's Gate 3 | RPG | PC | 1,199 | 12 / 5 | RPG por turnos basado en Dungeons & Dragons |
| 10 | `XBX-FORZA-H5` | Forza Horizon 5 | Carreras | Xbox Series X\|S | 1,199 | 7 / 5 | Carreras de mundo abierto ambientadas en México |
| 11+ | `PC-ELDEN-RING` | Elden Ring | RPG | PC | 899 | 20 / 5 | Versión para PC del RPG de acción de FromSoftware |
| 11+ | `NS2-CYBERPUNK-2077` | Cyberpunk 2077: Ultimate Edition | RPG | Nintendo Switch 2 | 1,399 | 6 / 6 | Juego base y la expansión Phantom Liberty; título de lanzamiento de Switch 2 |
| 11+ | `PS5-MINECRAFT` | Minecraft | Accion | PlayStation 5 | 499 | 40 / 10 | Bedrock Edition nativa de PS5, con juego cruzado |
| 11+ | `PS5-EA-FC-25` | EA Sports FC 25 | Deportes | PlayStation 5 | 999 | 30 / 8 | Fútbol con licencias oficiales de clubes y ligas |
| 11+ | `PC-CIVILIZATION-VII` | Sid Meier's Civilization VII | Estrategia | PC | 1,399 | 10 / 4 | Estrategia por turnos: guiar una civilización a lo largo de la historia |
| 11+ | `NS2-MARIO-KART-WORLD` | Mario Kart World | Carreras | Nintendo Switch 2 | 1,799 | 3 / 10 | Carreras de karts en un mundo abierto; exclusivo de Switch 2 |
| 11+ | `NS2-DK-BANANZA` | Donkey Kong Bananza | Plataformas | Nintendo Switch 2 | 1,399 | 14 / 6 | Plataformas 3D con terreno destructible; exclusivo de Switch 2 |
| 11+ | `XBX-HALO-INFINITE` | Halo Infinite | Shooter | Xbox Series X\|S | 799 | 22 / 5 | *Shooter* de ciencia ficción en primera persona con el Jefe Maestro |

Los IDs 1–10 conservan los de la carga anterior. Los SKUs nuevos reciben su ID de la secuencia `SEQ_PRODUCTOS`.

Minecraft está en la categoría "Accion" porque la base la describe como "acción y aventura" y no existe una categoría *sandbox*.
