// ===== Ajuste global: no restaurar scroll al recargar =====
if ('scrollRestoration' in history) {
  history.scrollRestoration = 'manual';
}

/* =======================================================================
   MÓDULO DE FILTROS TIPO "CHIPS" (debe declararse ANTES de usarlo)
   - Tipo: multi-selección
   - Generación: única
   - Rareza: única
   - Se aplican *después* de enriquecer la lista de la página actual.
   ======================================================================= */
const Filters = (() => {
  const TYPE_ORDER = [
    'normal', 'fighting', 'flying', 'poison', 'ground', 'rock', 'bug', 'ghost', 'steel',
    'fire', 'water', 'grass', 'electric', 'psychic', 'ice', 'dragon', 'dark', 'fairy'
  ];
  const GEN_ORDER = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const RARITY_ORDER = ['Común', 'Raro', 'Muy Raro', 'Legendario', 'Mítico'];

  const selectedTypes = new Set(); // multi
  let selectedGen = null;          // single
  let selectedRarity = null;       // single

  // Refs a contenedores (los toma del DOM del host)
  let typeChipsRow, genChipsRow, rarChipsRow;
  let notifyHost = null;

  function init(onChange) {
    notifyHost = typeof onChange === 'function' ? onChange : null;

    typeChipsRow = document.getElementById("type-chips");
    genChipsRow = document.getElementById("gen-chips");
    rarChipsRow = document.getElementById("rarity-chips");

    buildTypeChips();
    buildGenChips();
    buildRarityChips();
  }

  function applyTo(list) {
    if (!Array.isArray(list)) return list || [];
    return list.filter(p => {
      const typesOk = selectedTypes.size === 0 || (
        Array.isArray(p.types) && [...selectedTypes].every(t => p.types.includes(t))
      );
      const genOk = selectedGen === null || String(p.generation) === String(selectedGen);
      const rarOk = selectedRarity === null || p.rarity === selectedRarity;
      return typesOk && genOk && rarOk;
    });
  }

  function buildTypeChips() {
    if (!typeChipsRow) return;
    typeChipsRow.innerHTML = "";
    for (const t of TYPE_ORDER) {
      const btn = chip(capitalize(t));
      btn.dataset.value = t;
      btn.addEventListener('click', () => {
        if (selectedTypes.has(t)) { selectedTypes.delete(t); btn.classList.remove('active'); }
        else { selectedTypes.add(t); btn.classList.add('active'); }
        notifyHost?.();
      });
      typeChipsRow.appendChild(btn);
    }
  }

  function buildGenChips() {
    if (!genChipsRow) return;
    genChipsRow.innerHTML = "";
    for (const g of GEN_ORDER) {
      const btn = chip(String(g));
      btn.dataset.value = g;
      btn.addEventListener('click', () => {
        const active = btn.classList.toggle('active');
        genChipsRow.querySelectorAll('.chip').forEach(b => { if (b !== btn) b.classList.remove('active'); });
        selectedGen = active ? g : null;
        notifyHost?.();
      });
      genChipsRow.appendChild(btn);
    }
  }

  function buildRarityChips() {
    if (!rarChipsRow) return;
    rarChipsRow.innerHTML = "";
    for (const r of RARITY_ORDER) {
      const btn = chip(r);
      btn.dataset.value = r;
      btn.addEventListener('click', () => {
        const active = btn.classList.toggle('active');
        rarChipsRow.querySelectorAll('.chip').forEach(b => { if (b !== btn) b.classList.remove('active'); });
        selectedRarity = active ? r : null;
        notifyHost?.();
      });
      rarChipsRow.appendChild(btn);
    }
  }

  function chip(text) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = text;
    return b;
  }
  function capitalize(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  return { init, applyTo };
})();

// ============================== Config de lista/paginación ==============================
const LIMIT = 20;
let currentPage = 1;
let total = null;
let totalPages = null;
let isLoading = false;

// ===== Buscador =====
let mode = 'browse';     // 'browse' | 'search'
let catalog = null;      // cache de todos {id,name,image}
let matches = [];        // resultados filtrados

// ====== Refs DOM ======
const pokedexEl = document.getElementById("pokedex");
const statusEl = document.getElementById("status");
const prevBtn = document.getElementById("prevPage");
const nextBtn = document.getElementById("nextPage");
const pageList = document.getElementById("pageList");
const modalEl = document.getElementById('modal');
const modalContentEl = document.getElementById('modalContent');


// buscador
const searchForm = document.getElementById("searchForm");
const searchInput = document.getElementById("search");
const clearBtn = document.getElementById("clearSearch");

// --------------------------------- Core ---------------------------------
function listUrl(page) {
  const offset = (page - 1) * LIMIT;
  return `https://pokeapi.co/api/v2/pokemon?limit=${LIMIT}&offset=${offset}`;
}

function bindEvents() {
  prevBtn?.addEventListener("click", () => gotoPage(currentPage - 1));
  nextBtn?.addEventListener("click", () => gotoPage(currentPage + 1));
  pageList?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-page]");
    if (!btn) return;
    const page = Number(btn.dataset.page);
    if (!Number.isNaN(page)) gotoPage(page);
  });

  // Buscador
  searchInput?.addEventListener('input', debounce(onSearchInput, 250));
  clearBtn?.addEventListener('click', clearSearch);
  searchForm?.addEventListener('submit', (e) => e.preventDefault());
}

async function gotoPage(page) {
  if (isLoading) return;
  if (page < 1) return;
  if (totalPages && page > totalPages) return;

  isLoading = true;
  setButtonsDisabled(true);
  showStatus("Cargando…");

  try {
    let basics = [];

    if (mode === 'browse') {
      // 1) Lista de la página
      const pageData = await safeFetchJson(listUrl(page));   // { count, results }
      if (total == null) {
        total = pageData.count;
        totalPages = Math.ceil(total / LIMIT);
      }

      // 2) Mapear a estructura base
      basics = pageData.results.map(({ name, url }) => {
        const id = extractIdFromUrl(url);
        return { id, name, image: artworkUrl(id) };
      });

      // 3) Enriquecer (tipos + species)
      const enriched = await mapWithConcurrency(basics, 3, enrichPokemon);

      // 4) Filtros de chips + render
      const afterFilters = Filters.applyTo(enriched);
      appendCards(afterFilters);
      if (afterFilters.length === 0) { showStatus("Sin resultados con esos filtros."); }
      else { hideStatus(); }

      // 5) Actualizar UI paginación
      currentPage = page;
      renderPageNumbers();
      updateNavButtons();

      // 6) ?page y scroll top
      const u = new URL(location.href);
      u.searchParams.set('page', page);
      history.replaceState(null, '', u);
      scrollToTop();
    } else {
      // ===== MODO SEARCH =====
      if (matches.length === 0) {
        pokedexEl.innerHTML = "";
        currentPage = 1;
        totalPages = 0;
        renderPageNumbers();
        updateNavButtons();
        statusEl && (statusEl.textContent = 'Sin resultados para tu búsqueda.');
        statusEl && (statusEl.style.display = 'block');
        scrollToTop();
        return;
      }

      const start = (page - 1) * LIMIT;
      const end = start + LIMIT;
      basics = matches.slice(start, end);

      const enriched = await mapWithConcurrency(basics, 3, enrichPokemon);

      const afterFilters = Filters.applyTo(enriched);
      appendCards(afterFilters);
      if (afterFilters.length === 0) { showStatus("Sin resultados con esos filtros."); }
      else { hideStatus(); }

      currentPage = page;
      renderPageNumbers();
      updateNavButtons();
      scrollToTop();
    }
  } catch (err) {
    console.error(err);
    showStatus(`Error al cargar: ${err.message || err}`);
  } finally {
    setButtonsDisabled(false);
    isLoading = false;
  }
}

// ------------------------------- Buscador --------------------------------
async function onSearchInput() {
  const q = (searchInput?.value || '').trim().toLowerCase();
  if (clearBtn) clearBtn.hidden = q.length === 0;

  if (q.length < 3) {
    if (mode !== 'browse') {
      mode = 'browse';
      total = null; totalPages = null;
      const url = new URL(location.href);
      url.searchParams.delete('page');
      history.replaceState(null, '', url);
      await gotoPage(1);
    }
    return;
  }

  mode = 'search';
  showStatus('Buscando…');

  const all = await ensureCatalog();
  matches = all.filter(p => p.name.startsWith(q)); // prefijo

  totalPages = Math.max(1, Math.ceil(matches.length / LIMIT));

  const url = new URL(location.href);
  url.searchParams.delete('page');
  history.replaceState(null, '', url);

  hideStatus();
  await gotoPage(1);
}

function clearSearch() {
  if (!searchInput) return;
  searchInput.value = '';
  if (clearBtn) clearBtn.hidden = true;

  if (mode !== 'browse') {
    mode = 'browse';
    total = null; totalPages = null;
    const url = new URL(location.href);
    url.searchParams.delete('page');
    history.replaceState(null, '', url);
    gotoPage(1);
  }
}

async function ensureCatalog() {
  if (catalog) return catalog;
  const data = await safeFetchJson('https://pokeapi.co/api/v2/pokemon?limit=20000&offset=0');
  catalog = data.results.map(({ name, url }) => {
    const id = extractIdFromUrl(url);
    return { id, name, image: artworkUrl(id) };
  });
  return catalog;
}

// ------------------------------- Red + helpers -------------------------------
async function safeFetchJson(url) {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status} ${res.statusText} en ${url} ${text ? "→ " + text.slice(0, 120) : ""}`);
  }
  return res.json();
}

async function enrichPokemon(p) {
  try {
    const poke = await safeFetchJson(`https://pokeapi.co/api/v2/pokemon/${p.id}`);
    const species = await safeFetchJson(`https://pokeapi.co/api/v2/pokemon-species/${p.id}`);

    const types = (poke.types || [])
      .sort((a, b) => a.slot - b.slot)
      .map(t => t.type.name);

    const generation = generationFromId(p.id); // 1..9
    const rarity = inferRarity(species);

    return { ...p, types, generation, rarity };
  } catch (err) {
    console.warn("Fallo al enriquecer", p.id, err);
    return { ...p, types: [], generation: generationFromId(p.id), rarity: "—" };
  } finally {
    await wait(120);
  }
}

// ------------------------------- Render --------------------------------
function appendCards(list) {
  if (!pokedexEl) { console.error('pokedexEl no existe'); return; }
  pokedexEl.classList.toggle('single', list.length === 1);
  const frag = document.createDocumentFragment();
  for (const p of list) frag.appendChild(cardTemplate(p));
  pokedexEl.innerHTML = "";
  pokedexEl.appendChild(frag);
  pokedexEl.setAttribute("aria-busy", "false");
}

function cardTemplate({ id, name, image, types = [], generation = "—", rarity = "—" }){
  const article = document.createElement("article");
  article.className = "card";
  article.innerHTML = `
    <div class="img-wrap">
      <img src="${image}" alt="Ilustración de ${capitalize(name)} (#${pad(id,3)})"
           loading="lazy" width="170" height="170" />
    </div>
    <div class="content">
      <div class="number">#${pad(id,3)}</div>
      <h2 class="name">${capitalize(name)}</h2>
      <div class="types">${types.join(", ") || "—"}</div>
      <div class="meta-block">
        <div class="meta-line"><span class="label">Generación:</span> <span class="value">${generation}</span></div>
        <div class="meta-line"><span class="label">Rareza:</span> <strong class="value">${rarity}</strong></div>
      </div>
    </div>
  `;

  // ✅ Solo animación al pasar el mouse (GIF si existe)
  const img = article.querySelector('img');
  enableAnimatedHover(img, id);

  // Abrir modal
  article.addEventListener('click', () => openModalById(id));
  return article;
}



// ---------- Modal ----------
function openModalById(id) {
  if (!modalEl || !modalContentEl) return;
  showModal(`<p>Cargando…</p>`);

  loadDetails(id)
    .then(data => {
      modalContentEl.innerHTML = renderModalHTML(data);

      // 👇 Aquí sí flota (clase) y también puede animar en hover a GIF
      const img = modalContentEl.querySelector('img');
      if (img) {
        img.classList.add('poke-float'); // flotación solo en modal
        enableAnimatedHover(img, id);    // hover a GIF (opcional)
      }
    })
    .catch(err => {
      modalContentEl.innerHTML = `<p>Error al cargar detalles: ${String(err.message || err)}</p>`;
    });

  modalEl.classList.add('open');
  document.body.classList.add('modal-open');
  document.addEventListener('keydown', onEscClose);
}

function closeModal() {
  if (!modalEl) return;
  modalEl.classList.remove('open');
  document.body.classList.remove('modal-open');
  document.removeEventListener('keydown', onEscClose);
}

function onEscClose(e) { if (e.key === 'Escape') closeModal(); }

function showModal(html) {
  modalContentEl.innerHTML = html;
}

// backdrop y botón cerrar
modalEl?.addEventListener('click', (e) => {
  const target = e.target;
  if (target && target.dataset && target.dataset.close) closeModal();
});

// Cargar detalles desde /pokemon/:id (stats/abilities, altura/peso)
async function loadDetails(id) {
  const poke = await safeFetchJson(`https://pokeapi.co/api/v2/pokemon/${id}`);
  const name = poke.name;
  const types = (poke.types || []).sort((a, b) => a.slot - b.slot).map(t => t.type.name);
  const stats = (poke.stats || []).map(s => ({ name: s.stat.name, value: s.base_stat }));
  const abilities = (poke.abilities || []).map(a => ({ name: a.ability.name, hidden: a.is_hidden }));
  const weight = poke.weight;   // decimetros/ hectogramos (PokeAPI)
  const height = poke.height;
  return { id, name, image: artworkUrl(id), types, stats, abilities, weight, height };
}

// Render del contenido del modal
function renderModalHTML({ id, name, image, types, stats, abilities, weight, height }) {
  const pretty = (s) => s.replace(/-/g, ' ');
  const statRows = stats.map(s => `
    <tr><th>${pretty(s.name)}</th><td class="value">${s.value}</td></tr>
  `).join("");
  const abilList = abilities.map(a => `
    <li>${pretty(a.name)}${a.hidden ? ' <span class="ability-hidden">(oculta)</span>' : ''}</li>
  `).join("");

  return `
    <div class="detail-head">
      <img src="${image}" alt="${capitalize(name)}" />
      <div>
        <h2 id="modalTitle" class="detail-title">${capitalize(name)} <small>#${pad(id, 3)}</small></h2>
        <div class="detail-sub">
          <span class="badge">Altura: ${height / 10} m</span>
          <span class="badge">Peso: ${weight / 10} kg</span>
        </div>
        <div class="badges">${types.map(t => `<span class="badge">${t}</span>`).join("")}</div>
      </div>
    </div>

    <div class="detail-grid">
      <section class="stats">
        <h3>Stats base</h3>
        <table>
          <thead><tr><th>Stat</th><th>Valor</th></tr></thead>
          <tbody>${statRows}</tbody>
        </table>
      </section>

      <section class="abilities">
        <h3>Habilidades</h3>
        <ul>${abilList}</ul>
      </section>
    </div>
  `;
}


// ------------------------------- Paginación UI -------------------------------
function renderPageNumbers() {
  if (!pageList) return;
  pageList.innerHTML = "";
  const items = computePageItems(currentPage, totalPages);

  const frag = document.createDocumentFragment();
  for (const it of items) {
    const li = document.createElement("li");
    li.className = "page-item";
    if (it === "…") {
      li.innerHTML = `<span class="page-ellipsis">…</span>`;
    } else {
      const btn = document.createElement("button");
      btn.className = "page-link";
      btn.type = "button";
      btn.textContent = it;
      btn.dataset.page = it;
      if (it === currentPage) {
        btn.setAttribute("aria-current", "page");
      }
      li.appendChild(btn);
    }
    frag.appendChild(li);
  }
  pageList.appendChild(frag);
}

function updateNavButtons() {
  if (prevBtn) prevBtn.disabled = currentPage <= 1;
  if (nextBtn) nextBtn.disabled = currentPage >= (totalPages || 1);
}

function setButtonsDisabled(disabled) {
  if (prevBtn) prevBtn.disabled = disabled || currentPage <= 1;
  if (nextBtn) nextBtn.disabled = disabled || (totalPages ? currentPage >= totalPages : false);
}

function computePageItems(current, total) {
  if (!total) return [];
  if (total <= 15) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const set = new Set([
    1, 2, total - 1, total,
    current - 2, current - 1, current, current + 1, current + 2
  ].filter(n => n >= 1 && n <= total));
  const arr = Array.from(set).sort((a, b) => a - b);

  const out = [];
  for (let i = 0; i < arr.length; i++) {
    if (i > 0 && arr[i] - arr[i - 1] > 1) out.push("…");
    out.push(arr[i]);
  }
  return out;
}

// ------------------------------- Utilidades -------------------------------
function extractIdFromUrl(url) {
  const parts = url.split("/").filter(Boolean);
  return Number(parts[parts.length - 1]);
}
function artworkUrl(id) {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;
}
function pad(n, size) { return String(n).padStart(size, "0"); }
function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
const wait = (ms) => new Promise(r => setTimeout(r, ms));

function generationFromId(id) {
  if (id >= 1 && id <= 151) return "1";
  if (id >= 152 && id <= 251) return "2";
  if (id >= 252 && id <= 386) return "3";
  if (id >= 387 && id <= 493) return "4";
  if (id >= 494 && id <= 649) return "5";
  if (id >= 650 && id <= 721) return "6";
  if (id >= 722 && id <= 809) return "7";
  if (id >= 810 && id <= 905) return "8";
  if (id >= 906) return "9";
  return "—";
}

function inferRarity(species) {
  if (species.is_mythical) return "Mítico";
  if (species.is_legendary) return "Legendario";
  if (species.is_baby) return "Bebé";
  const cr = typeof species.capture_rate === "number" ? species.capture_rate : 255;
  if (cr <= 45) return "Muy Raro";
  if (cr <= 90) return "Raro";
  return "Común";
}

async function mapWithConcurrency(items, concurrency, mapper) {
  const results = new Array(items.length);
  let i = 0;
  const worker = async () => {
    while (i < items.length) {
      const idx = i++;
      results[idx] = await mapper(items[idx], idx);
    }
  };
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, worker);
  await Promise.all(workers);
  return results;
}

// ------------------------------- Estado / UI -------------------------------
function showStatus(msg) {
  if (!statusEl) { console.warn('statusEl no existe'); return; }
  statusEl.textContent = msg ?? '';
  statusEl.style.display = "block";
}
function hideStatus() {
  if (!statusEl) return;
  statusEl.style.display = "none";
}

// ---------- Scroll al inicio ----------
function scrollToTop() {
  const active = document.activeElement;
  if (active && (active === prevBtn || active === nextBtn || (pageList && pageList.contains(active)))) {
    active.blur?.();
  }
  const scroller = getScrollParent(pokedexEl)
    || document.querySelector('main')
    || document.scrollingElement
    || document.documentElement;

  const forceJump = () => {
    const root = (scroller === document.scrollingElement || scroller === document.documentElement || scroller === document.body)
      ? (document.scrollingElement || document.documentElement)
      : scroller;
    const prev = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    root.scrollTop = 0;
    window.scrollTo(0, 0);
    root.style.scrollBehavior = prev || '';
  };
  requestAnimationFrame(() => {
    forceJump();
    setTimeout(forceJump, 120);
  });
}

function getScrollParent(el) {
  let node = el?.parentElement;
  while (node) {
    const { overflowY } = getComputedStyle(node);
    const isScrollable = (overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight;
    if (isScrollable) return node;
    node = node.parentElement;
  }
  return null;
}

function debounce(fn, delay = 250) {
  let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), delay); };
}

// ============================ ¡Ahora sí! Arranque ============================
async function init() {
  bindEvents();

  // Quitar ?page si viene en la URL (siempre arrancamos en 1)
  const u = new URL(location.href);
  if (u.searchParams.has('page')) {
    u.searchParams.delete('page');
    history.replaceState(null, '', u);
  }

  // Inicializa chips (ya existe Filters porque está arriba del archivo)
  Filters.init(() => { gotoPage(1); });

  await gotoPage(1);
}

// Llamamos init al final del archivo, cuando TODO ya está definido:
init();


// URL del sprite animado (solo existe para varias generaciones clásicas)
function animatedSpriteUrl(id) {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/animated/${id}.gif`;
}

/** Intenta animar la <img> con el GIF oficial (si existe).
    - En hover cambia al GIF; al salir vuelve al artwork.
    - Si el GIF no existe (404), no hace nada. */
function enableAnimatedHover(imgEl, id) {
  if (!imgEl) return;
  const stillSrc = imgEl.src;
  const animSrc = animatedSpriteUrl(id);

  const tester = new Image();
  tester.onload = () => {
    // Sólo si el GIF carga, activamos el swap on-hover
    imgEl.addEventListener('mouseenter', () => { imgEl.src = animSrc; });
    imgEl.addEventListener('mouseleave', () => { imgEl.src = stillSrc; });
  };
  tester.onerror = () => { /* no hay GIF para este id → no se hace nada */ };
  tester.src = animSrc;
}
