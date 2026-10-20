/* Recipe search for /recipes: filters the recipe cards as you type.
 * Matches every word of the query against each recipe's title, excerpt, cuisine, meal, time and body
 * (ingredients and method), using the JSON index the page embeds at build time. */
(function () {
  'use strict';

  const input = document.getElementById('recipe-search-input');
  const clearBtn = document.getElementById('recipe-search-clear');
  const countEl = document.getElementById('recipe-search-count');
  const noneEl = document.getElementById('recipe-search-none');
  const indexEl = document.getElementById('recipe-search-index');
  if (!input || !indexEl) return;

  const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  let index;
  try { index = JSON.parse(indexEl.textContent); } catch (e) { return; }
  const textByPath = new Map(index.map((r) => [r.url.replace(/\/$/, ''), fold(r.text)]));

  const cards = Array.from(document.querySelectorAll('.recipe-cuisine-section .grid__item')).map((item) => {
    const link = item.querySelector('.archive__item-title a[rel="permalink"], .archive__item-title a');
    let path = '';
    try { path = new URL(link.getAttribute('href'), location.href).pathname.replace(/\/$/, ''); } catch (e) { /* ignore */ }
    const fallback = fold(item.textContent);
    return { item, text: textByPath.get(path) || fallback, section: item.closest('.recipe-cuisine-section') };
  });
  const sections = Array.from(document.querySelectorAll('.recipe-cuisine-section'));
  const total = cards.length;

  function apply(query) {
    const words = fold(query).split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const c of cards) {
      const hit = words.every((w) => c.text.includes(w));
      c.item.hidden = !hit;
      if (hit) shown++;
    }
    for (const s of sections) s.hidden = !cards.some((c) => c.section === s && !c.item.hidden);
    clearBtn.hidden = words.length === 0;
    noneEl.hidden = shown > 0;
    countEl.textContent = words.length ? `${shown} of ${total} recipes` : `${total} recipes`;
  }

  let timer = null;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => apply(input.value), 80);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { input.value = ''; apply(''); }
  });
  clearBtn.addEventListener('click', () => { input.value = ''; apply(''); input.focus(); });

  // Support /recipes/?q=paneer links.
  const initial = new URLSearchParams(location.search).get('q');
  if (initial) input.value = initial;
  apply(input.value);
})();
