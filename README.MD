# Pokédex (HTML + CSS + JavaScript Vanilla)

Pequeña aplicación web que consume **PokeAPI** para mostrar una Pokédex con:
- **Paginación** (Anterior | números | Siguiente)
- **Buscador** por nombre (prefijo) con debounce
- **Filtros tipo “chips”**:
  - **Tipo** (multi–selección)
  - **Generación** (1–9, selección única)
  - **Rareza** (Común, Raro, Muy Raro, Legendario, Mítico; única)
- **Modal de detalles** (stats base, habilidades, peso/altura) al hacer clic en una tarjeta
- **Animaciones**:
  - Tarjetas: **solo** cambian a **GIF animado oficial** cuando pasas el mouse (si existe)
  - Modal: la imagen “**flota**” suavemente (CSS) y también puede mostrar el GIF en hover

> Proyecto 100% **Vanilla**: sin frameworks ni bundlers.

---

## Demo rápida (local)

1. Clona o descarga este repo.
2. Abre `index.html` con doble clic **o** levanta un servidor estático:
   - VS Code: extensión **Live Server**`
3. ¡Listo! Se cargan los Pokémon desde la PokeAPI.


---


## Endpoints usados

- **Listado**:  
  `GET https://pokeapi.co/api/v2/pokemon?limit=20&offset={offset}`

- **Detalle Pokémon** (para tipos y stats/abilities en el modal):  
  `GET https://pokeapi.co/api/v2/pokemon/{id}`

- **Species** (para rareza: legendary/mythical/baby + `capture_rate`):  
  `GET https://pokeapi.co/api/v2/pokemon-species/{id}`

- **Artworks** (estático):  
  `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/{id}.png`

- **GIF animado** (si existe):  
  `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/animated/{id}.gif`

---