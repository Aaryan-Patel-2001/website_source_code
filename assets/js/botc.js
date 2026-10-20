/* Blood on the Clocktower tracker — patelaaryan.com/botc
 *
 * Reads games.json from a separate public GitHub repo and renders a dashboard.
 * Writes go through the GitHub Contents API with a fine-grained token that is stored
 * AES-GCM encrypted in /assets/botc/secret.json and decrypted in the browser with a passcode.
 *
 * Dev mode (localhost, or ?src=local): reads /assets/botc/sample-games.json and persists
 * edits to localStorage instead of GitHub. ?src=github on localhost uses the real repo.
 */
(function () {
  'use strict';

  // ---------------------------------------------------------------- config
  const DEFAULT_REPO = { owner: 'Aaryan-Patel-2001', repo: 'botc-data', path: 'games.json', branch: 'main' };
  const SCRIPTS = { tb: 'Trouble Brewing', bmr: 'Bad Moon Rising', snv: 'Sects & Violets' };
  const TEAMS = ['townsfolk', 'outsider', 'minion', 'demon', 'traveller'];
  const TEAM_LABEL = { townsfolk: 'Townsfolk', outsider: 'Outsider', minion: 'Minion', demon: 'Demon', traveller: 'Traveller' };
  const EDITION_LABEL = { tb: 'TB', bmr: 'BMR', snv: 'S&V', other: '' };
  const RECENT_LIMIT = 15;
  const SESSION_KEY = 'botc.token';
  const DEV_KEY = 'botc.devGames';

  const base = (document.querySelector('script[src*="botc.js"]') || {}).src || '';
  const ASSET_BASE = base.replace(/\/assets\/js\/botc\.js.*$/, '') + '/assets/botc/';

  const params = new URLSearchParams(location.search);
  const isLocalhost = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  const MODE = params.get('src') === 'github' ? 'github' : (params.get('src') === 'local' || isLocalhost) ? 'local' : 'github';

  // ---------------------------------------------------------------- state
  const state = {
    games: [],
    sha: null,
    roles: [],
    token: null,
    secret: null,
    showAll: false,
  };

  // ---------------------------------------------------------------- dom helpers
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const escapeHtml = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const el = (tag, attrs, children) => {
    const node = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else if (v === false || v == null) continue;
      else node.setAttribute(k, v === true ? '' : v);
    }
    for (const c of [].concat(children || [])) if (c != null) node.append(c);
    return node;
  };
  // Ordered characters a player was in a game, starting character first. Older records only stored finalCharacter.
  const characterChain = (g) => {
    const chain = g.startingCharacter ? [g.startingCharacter] : [];
    if (Array.isArray(g.otherCharacters)) chain.push(...g.otherCharacters);
    else if (g.finalCharacter && g.startingCharacter && g.finalCharacter.name !== g.startingCharacter.name) chain.push(g.finalCharacter);
    return chain;
  };
  const pct = (num, den) => den ? Math.round((num / den) * 100) + '%' : '–';
  const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() :
    'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    }));

  function setStatus(text, kind) {
    const node = $('#botc-status');
    node.hidden = !text;
    node.textContent = text || '';
    node.className = 'botc-status' + (kind ? ' is-' + kind : '');
  }

  // ---------------------------------------------------------------- base64 / crypto
  const b64 = {
    encode(bytes) { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); },
    decode(str) { const s = atob(str.replace(/\s/g, '')); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; },
  };
  const utf8 = { enc: new TextEncoder(), dec: new TextDecoder() };

  const cryptoUtil = {
    async deriveKey(passcode, salt, iterations) {
      const baseKey = await crypto.subtle.importKey('raw', utf8.enc.encode(passcode), 'PBKDF2', false, ['deriveKey']);
      return crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
        baseKey, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    },
    async decryptToken(secret, passcode) {
      const key = await this.deriveKey(passcode, b64.decode(secret.salt), secret.iterations);
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64.decode(secret.iv) }, key, b64.decode(secret.ciphertext));
      return utf8.dec.decode(plain);
    },
  };

  // ---------------------------------------------------------------- roles
  const roles = {
    async load() {
      const res = await fetch(ASSET_BASE + 'roles.json');
      if (!res.ok) throw new Error('Could not load character roster');
      state.roles = await res.json();
    },
    forScript(scriptId) {
      if (SCRIPTS[scriptId]) return state.roles.filter((r) => r.edition === scriptId || r.team === 'traveller');
      return state.roles;
    },
  };

  // ---------------------------------------------------------------- store
  class ConflictError extends Error {}
  class AuthError extends Error {}

  const store = {
    mode: MODE,
    repo: { ...DEFAULT_REPO },

    async loadSecret() {
      if (state.secret) return state.secret;
      const res = await fetch(ASSET_BASE + 'secret.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('secret.json not found');
      state.secret = await res.json();
      for (const k of Object.keys(DEFAULT_REPO)) if (state.secret[k]) this.repo[k] = state.secret[k];
      return state.secret;
    },

    apiUrl() {
      const r = this.repo;
      return `https://api.github.com/repos/${r.owner}/${r.repo}/contents/${r.path}?ref=${encodeURIComponent(r.branch)}`;
    },
    rawUrl() {
      const r = this.repo;
      return `https://raw.githubusercontent.com/${r.owner}/${r.repo}/${r.branch}/${r.path}`;
    },
    headers(json) {
      const h = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
      if (state.token) h.Authorization = 'Bearer ' + state.token;
      if (json) h['Content-Type'] = 'application/json';
      return h;
    },

    normalize(data) {
      if (Array.isArray(data)) return data;
      return (data && Array.isArray(data.games)) ? data.games : [];
    },

    async load() {
      if (this.mode === 'local') return this.loadLocal();
      try { await this.loadSecret(); } catch (e) { /* fall back to defaults */ }
      try {
        const res = await fetch(this.apiUrl(), { headers: this.headers(), cache: 'no-store' });
        if (res.status === 401 || res.status === 403) {
          if (state.token) throw new AuthError('GitHub rejected the token');
          throw new Error('rate limited');
        }
        if (res.status === 404) return { games: [], sha: null, empty: true };
        if (!res.ok) throw new Error('GitHub API ' + res.status);
        const body = await res.json();
        const text = utf8.dec.decode(b64.decode(body.content || ''));
        return { games: this.normalize(text.trim() ? JSON.parse(text) : []), sha: body.sha };
      } catch (e) {
        if (e instanceof AuthError) throw e;
        const res = await fetch(this.rawUrl(), { cache: 'no-store' });
        if (res.status === 404) return { games: [], sha: null, empty: true };
        if (!res.ok) throw new Error('Could not fetch games (' + res.status + ')');
        return { games: this.normalize(await res.json()), sha: null };
      }
    },

    async save(games, sha, message) {
      if (this.mode === 'local') return this.saveLocal(games);
      if (!state.token) throw new AuthError('Locked');
      if (!sha) {
        const fresh = await this.load();
        sha = fresh.sha;
      }
      const content = b64.encode(utf8.enc.encode(JSON.stringify({ version: 1, games }, null, 2) + '\n'));
      const body = { message, content, branch: this.repo.branch };
      if (sha) body.sha = sha;
      const res = await fetch(this.apiUrl().split('?')[0], { method: 'PUT', headers: this.headers(true), body: JSON.stringify(body) });
      if (res.status === 401 || res.status === 403) throw new AuthError('GitHub rejected the token (expired or wrong permissions)');
      if (res.status === 409 || res.status === 422) throw new ConflictError('conflict');
      if (!res.ok) throw new Error('GitHub API ' + res.status);
      const out = await res.json();
      return { sha: out.content && out.content.sha };
    },

    async loadLocal() {
      try {
        const saved = localStorage.getItem(DEV_KEY);
        if (saved) return { games: this.normalize(JSON.parse(saved)), sha: 'local' };
      } catch (e) { /* ignore */ }
      const res = await fetch(ASSET_BASE + 'sample-games.json', { cache: 'no-store' });
      if (!res.ok) return { games: [], sha: 'local' };
      return { games: this.normalize(await res.json()), sha: 'local' };
    },
    async saveLocal(games) {
      try { localStorage.setItem(DEV_KEY, JSON.stringify({ version: 1, games })); } catch (e) { /* ignore */ }
      return { sha: 'local' };
    },
  };

  // ---------------------------------------------------------------- stats
  const stats = {
    sortDesc(games) {
      return games.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
    },
    mode(items, recencyRank) {
      // items: [{name, rank}] where lower rank = more recent. Returns {name, count} or null.
      const counts = new Map();
      for (const it of items) {
        const cur = counts.get(it.name) || { name: it.name, count: 0, rank: Infinity };
        cur.count++; cur.rank = Math.min(cur.rank, it.rank);
        counts.set(it.name, cur);
      }
      let best = null;
      for (const c of counts.values()) if (!best || c.count > best.count || (c.count === best.count && c.rank < best.rank)) best = c;
      return best;
    },
    playerWon(g) { return g.role === 'player' && g.winner === g.finalAlignment; },
    compute(games) {
      const sorted = this.sortDesc(games);
      const played = sorted.filter((g) => g.role === 'player');
      const st = sorted.filter((g) => g.role === 'storyteller');
      const wins = played.filter((g) => this.playerWon(g)).length;
      const stEvil = st.filter((g) => g.winner === 'evil').length;
      const byAlign = {};
      for (const a of ['good', 'evil']) {
        const gs = played.filter((g) => g.finalAlignment === a);
        byAlign[a] = { games: gs.length, wins: gs.filter((g) => this.playerWon(g)).length };
      }
      const mostPlayed = this.mode(played.map((g, i) => ({ name: (g.startingCharacter || {}).name || '?', rank: i })));
      const uniqNames = (list) => Array.from(new Set((list || []).map((c) => c.name).filter(Boolean)));
      const favDemon = this.mode(st.flatMap((g, i) => uniqNames(g.demons).map((name) => ({ name, rank: i }))));
      const favMinion = this.mode(st.flatMap((g, i) => uniqNames(g.minions).map((name) => ({ name, rank: i }))));
      const alive = played.filter((g) => g.aliveAtEnd).length;
      const executed = played.filter((g) => g.wasExecuted).length;
      const diedAtNight = played.filter((g) => g.diedAtNight).length;

      let streak = { type: null, n: 0 };
      for (const g of played) {
        const w = this.playerWon(g) ? 'W' : 'L';
        if (!streak.type) streak = { type: w, n: 1 };
        else if (streak.type === w) streak.n++;
        else break;
      }

      const scriptCounts = new Map();
      for (const g of sorted) {
        const name = (g.script && g.script.name) || 'Unknown';
        const c = scriptCounts.get(name) || { name, total: 0, player: 0, st: 0 };
        c.total++; if (g.role === 'player') c.player++; else c.st++;
        scriptCounts.set(name, c);
      }
      const byScript = Array.from(scriptCounts.values()).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));

      const pcCounts = new Map();
      for (const g of sorted) pcCounts.set(g.playerCount, (pcCounts.get(g.playerCount) || 0) + 1);
      const byPlayerCount = Array.from(pcCounts.entries()).sort((a, b) => a[0] - b[0]).map(([n, c]) => ({ n, count: c }));

      return {
        total: sorted.length, played: played.length, storytold: st.length, wins, losses: played.length - wins,
        stEvil, stGood: st.length - stEvil, byAlign, mostPlayed, favDemon, favMinion, alive, executed, diedAtNight, streak, byScript, byPlayerCount,
        sorted,
      };
    },
  };

  // ---------------------------------------------------------------- render
  const render = {
    all() {
      const s = stats.compute(state.games);
      this.cards(s);
      this.charts(s);
      this.table(s.sorted);
    },

    card(label, value, sub, kind) {
      return el('div', { class: 'botc-card' + (kind ? ' botc-card--' + kind : '') }, [
        el('div', { class: 'botc-card__label', text: label }),
        el('div', { class: 'botc-card__value', text: value }),
        sub ? el('div', { class: 'botc-card__sub', text: sub }) : null,
      ]);
    },

    cards(s) {
      const grid = $('#botc-cards');
      grid.replaceChildren(
        this.card('Games played', String(s.played), s.total ? `${s.total} total incl. storytelling` : ''),
        this.card('Games storytold', String(s.storytold)),
        this.card('Win rate as player', pct(s.wins, s.played), s.played ? `${s.wins}W – ${s.losses}L` : 'no games yet',
          s.played ? (s.wins / s.played >= 0.5 ? 'good' : 'evil') : ''),
        this.card('Evil win rate as ST', pct(s.stEvil, s.storytold), s.storytold ? `evil ${s.stEvil} – good ${s.stGood}` : 'no games yet', 'evil'),
        this.card('Most played character', s.mostPlayed ? s.mostPlayed.name : '–', s.mostPlayed ? `${s.mostPlayed.count}× as starting character` : ''),
        this.card('Favourite demon (ST)', s.favDemon ? s.favDemon.name : '–', s.favDemon ? `in ${s.favDemon.count} of ${s.storytold} games` : ''),
        this.card('Favourite minion (ST)', s.favMinion ? s.favMinion.name : '–', s.favMinion ? `in ${s.favMinion.count} of ${s.storytold} games` : ''),
        this.card('Survival rate', pct(s.alive, s.played), s.played ? `executed ${s.executed}× · died at night ${s.diedAtNight}×` : ''),
        this.card('Current streak', s.streak.type ? `${s.streak.n}${s.streak.type}` : '–', s.streak.type ? (s.streak.type === 'W' ? 'wins in a row' : 'losses in a row') : '',
          s.streak.type === 'W' ? 'good' : s.streak.type === 'L' ? 'evil' : ''),
      );
    },

    bar(label, value, max, display, fillClass) {
      const w = max ? Math.max(2, Math.round((value / max) * 100)) : 0;
      return el('div', { class: 'botc-bar' }, [
        el('span', { class: 'botc-bar__label', title: label, text: label }),
        el('div', { class: 'botc-bar__track' }, el('div', { class: 'botc-bar__fill' + (fillClass ? ' botc-bar__fill--' + fillClass : ''), style: `width:${w}%` })),
        el('span', { class: 'botc-bar__value', text: display }),
      ]);
    },

    chart(title, bars) {
      return el('div', { class: 'botc-chart' }, [
        el('div', { class: 'botc-chart__title', text: title }),
        ...(bars.length ? bars : [el('div', { class: 'botc-empty', text: 'No data yet' })]),
      ]);
    },

    charts(s) {
      const grid = $('#botc-charts-grid');
      const maxScript = Math.max(0, ...s.byScript.map((x) => x.total));
      const maxPc = Math.max(0, ...s.byPlayerCount.map((x) => x.count));
      grid.replaceChildren(
        this.chart('Games by script', s.byScript.map((x) => this.bar(x.name, x.total, maxScript, `${x.total} (${x.player}P / ${x.st}ST)`))),
        this.chart('Player count', s.byPlayerCount.map((x) => this.bar(`${x.n} players`, x.count, maxPc, String(x.count)))),
        this.chart('Results as Storyteller', s.storytold ? [
          this.bar('Good won', s.stGood, s.storytold, pct(s.stGood, s.storytold), 'good'),
          this.bar('Evil won', s.stEvil, s.storytold, pct(s.stEvil, s.storytold), 'evil'),
        ] : []),
        this.chart('My results by alignment', s.played ? ['good', 'evil'].map((a) => {
          const r = s.byAlign[a];
          return this.bar(`As ${a}`, r.wins, r.games || 1, r.games ? `${r.wins}/${r.games} (${pct(r.wins, r.games)})` : '–', a);
        }) : []),
      );
    },

    table(sorted) {
      const body = $('#botc-table-body');
      const unlocked = !!state.token;
      $('.botc-col-actions').hidden = !unlocked;
      const rows = state.showAll ? sorted : sorted.slice(0, RECENT_LIMIT);
      body.replaceChildren(...rows.map((g) => this.row(g, unlocked)));
      if (!rows.length) body.append(el('tr', null, el('td', { colspan: 8, class: 'botc-empty', text: 'No games recorded yet.' })));
      const more = $('#botc-show-all');
      more.hidden = sorted.length <= RECENT_LIMIT;
      more.textContent = state.showAll ? 'Show recent only' : `Show all ${sorted.length} games`;
    },

    row(g, unlocked) {
      const isPlayer = g.role === 'player';
      const you = isPlayer
        ? characterChain(g).map((c) => c.name).join(' → ') || '?'
        : (g.demons || []).map((d) => d.name).join(' → ') || '?';
      const winnerBadge = el('span', { class: 'botc-badge botc-badge--' + g.winner, text: g.winner === 'good' ? 'Good' : 'Evil' });
      let result;
      if (isPlayer) {
        const won = stats.playerWon(g);
        result = el('span', { class: 'botc-badge ' + (won ? 'botc-badge--good' : 'botc-badge--evil'), text: (won ? 'Won' : 'Lost') + ' as ' + g.finalAlignment });
      } else {
        result = el('span', { class: 'botc-badge botc-badge--muted', text: 'ST' });
      }
      const tr = el('tr', { title: g.notes || '' }, [
        el('td', { text: g.date || '' }),
        el('td', { text: isPlayer ? 'Player' : 'Storyteller' }),
        el('td', { text: (g.script && g.script.name) || '' }),
        el('td', { text: String(g.playerCount || '') + (g.travellerCount ? ` +${g.travellerCount}T` : '') }),
        el('td', { class: 'botc-td-wrap', text: you }),
        el('td', null, winnerBadge),
        el('td', null, result),
      ]);
      if (unlocked) {
        tr.append(el('td', { class: 'botc-row-actions' }, [
          el('button', { type: 'button', class: 'botc-btn botc-btn--ghost', text: 'Edit', onclick: () => form.edit(g.id) }),
          el('button', { type: 'button', class: 'botc-btn botc-btn--danger', text: 'Delete', onclick: () => form.remove(g.id) }),
        ]));
      }
      return tr;
    },
  };

  // ---------------------------------------------------------------- picker (searchable combobox)
  function createPicker(container, opts) {
    // opts: { multi, teams (array|null), customTeam (string|null), getScript (fn -> scriptId), onChange }
    const values = [];
    const chips = el('div', { class: 'botc-chips' });
    const input = el('input', { type: 'text', role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'false',
      placeholder: opts.multi ? 'Type to search, Enter to add…' : 'Type to search…', autocomplete: 'off' });
    const list = el('ul', { class: 'botc-dd', role: 'listbox', hidden: true });
    container.replaceChildren(chips, input, list);
    let items = [];
    let active = -1;

    const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    const initials = (name) => name.split(/[\s-]+/).map((w) => w[0] || '').join('').toLowerCase();

    function candidates(q) {
      const pool = roles.forScript(opts.getScript()).filter((r) => !opts.teams || opts.teams.includes(r.team));
      const qs = slug(q);
      let matched;
      if (!qs) matched = pool.map((r) => ({ r, score: 2 }));
      else {
        matched = pool.map((r) => {
          const n = slug(r.name);
          const score = n.startsWith(qs) ? 0 : n.includes(qs) ? 1 : initials(r.name).startsWith(qs) ? 2 : -1;
          return { r, score };
        }).filter((x) => x.score >= 0);
      }
      matched.sort((a, b) => TEAMS.indexOf(a.r.team) - TEAMS.indexOf(b.r.team) || a.score - b.score || a.r.name.localeCompare(b.r.name));
      return matched.map((x) => x.r);
    }

    // Select on pointerdown so it wins the race with the input's blur (mouse, touch and pen);
    // click is a fallback for browsers that deliver no pointer events for taps.
    function onPick(li, fn) {
      let picked = false;
      li.addEventListener('pointerdown', (e) => { e.preventDefault(); picked = true; fn(); setTimeout(() => { picked = false; }, 500); });
      li.addEventListener('mousedown', (e) => e.preventDefault());
      li.addEventListener('click', (e) => { e.preventDefault(); if (!picked) fn(); });
    }

    function open() {
      const q = input.value.trim();
      const found = candidates(q);
      items = [];
      list.replaceChildren();
      let lastTeam = null;
      for (const r of found) {
        if (r.team !== lastTeam) {
          list.append(el('li', { class: 'botc-dd__group', text: TEAM_LABEL[r.team] }));
          lastTeam = r.team;
        }
        const li = el('li', { role: 'option' }, [
          el('span', { text: r.name }),
          el('span', { class: 'botc-dd__ed', text: EDITION_LABEL[r.edition] || '' }),
        ]);
        onPick(li, () => choose({ id: r.id, name: r.name, team: r.team }));
        items.push({ li, value: { id: r.id, name: r.name, team: r.team } });
        list.append(li);
      }
      if (q) {
        const li = el('li', { role: 'option', class: 'botc-dd__custom', text: `Use "${q}" as a custom character` });
        const value = { id: null, name: q, team: opts.customTeam || (opts.teams && opts.teams[0]) || 'townsfolk' };
        onPick(li, () => choose(value));
        items.push({ li, value });
        list.append(li);
      }
      if (!items.length) list.append(el('li', { class: 'botc-dd__group', text: 'No matches' }));
      setActive(q && items.length ? 0 : -1);
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
    }
    function close() { list.hidden = true; input.setAttribute('aria-expanded', 'false'); active = -1; }
    function setActive(i) {
      active = i;
      items.forEach((it, j) => it.li.classList.toggle('is-active', j === i));
      if (i >= 0 && items[i]) items[i].li.scrollIntoView({ block: 'nearest' });
    }
    function choose(value) {
      if (!opts.multi) values.length = 0;
      if (opts.multi && values.some((v) => v.name === value.name)) { input.value = ''; close(); return; }
      values.push({ ...value });
      input.value = '';
      close();
      renderChips();
      if (opts.multi) input.focus();
      if (opts.onChange) opts.onChange(get());
    }
    function removeAt(i) {
      values.splice(i, 1);
      renderChips();
      input.focus();
      if (opts.onChange) opts.onChange(get());
    }
    function renderChips() {
      chips.replaceChildren(...values.map((v, i) => {
        const chip = el('span', { class: 'botc-chip' }, el('span', { text: v.name }));
        if (v.id == null && !opts.customTeam) {
          const sel = el('select', { 'aria-label': 'Team' }, TEAMS.map((t) => el('option', { value: t, text: TEAM_LABEL[t], selected: t === v.team })));
          sel.addEventListener('change', () => { v.team = sel.value; if (opts.onChange) opts.onChange(get()); });
          chip.append(sel);
        } else {
          chip.append(el('span', { class: 'botc-chip__team', text: v.id == null ? TEAM_LABEL[v.team] + ' (custom)' : TEAM_LABEL[v.team] }));
        }
        chip.append(el('button', { type: 'button', 'aria-label': 'Remove ' + v.name, text: '×', onclick: () => removeAt(i) }));
        return chip;
      }));
      input.hidden = !opts.multi && values.length > 0;
    }
    function get() { return values.map((v) => ({ ...v })); }
    function set(list) { values.length = 0; for (const v of list || []) values.push({ ...v }); renderChips(); }

    input.addEventListener('input', open);
    input.addEventListener('focus', open);
    input.addEventListener('blur', () => setTimeout(close, 120));
    input.addEventListener('keydown', (e) => {
      if (list.hidden && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { open(); e.preventDefault(); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); setActive(Math.min(items.length - 1, active + 1)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(Math.max(0, active - 1)); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        if (active >= 0 && items[active]) choose(items[active].value);
        else if (items.length === 1) choose(items[0].value);
      } else if (e.key === 'Escape') { close(); }
      else if (e.key === 'Backspace' && !input.value && opts.multi && values.length) { removeAt(values.length - 1); }
    });

    return { get, set, clear: () => set([]), input, refresh: () => { if (!list.hidden) open(); } };
  }

  // ---------------------------------------------------------------- auth
  const auth = {
    async unlock(passcode) {
      if (store.mode === 'local') {
        state.token = 'dev';
        try { sessionStorage.setItem(SESSION_KEY, 'dev'); } catch (e) { /* ignore */ }
        return;
      }
      const secret = await store.loadSecret();
      let token;
      try { token = await cryptoUtil.decryptToken(secret, passcode); }
      catch (e) { throw new Error('Wrong passcode'); }
      state.token = token;
      try { sessionStorage.setItem(SESSION_KEY, token); } catch (e) { /* ignore */ }
      // Confirm the token works and refresh the sha with an authenticated read.
      const fresh = await store.load();
      state.games = fresh.games; state.sha = fresh.sha;
    },
    lock() {
      state.token = null;
      try { sessionStorage.removeItem(SESSION_KEY); } catch (e) { /* ignore */ }
    },
    restore() {
      try { const t = sessionStorage.getItem(SESSION_KEY); if (t) state.token = t; } catch (e) { /* ignore */ }
    },
    showUnlocked(yes) {
      $('#botc-locked').hidden = yes;
      $('#botc-unlocked').hidden = !yes;
      if (yes) {
        let msg = store.mode === 'local' ? 'DEV MODE: edits are saved to this browser only.' : 'Unlocked. Saves commit to GitHub.';
        if (state.secret && state.secret.expiresAt) {
          const days = Math.round((new Date(state.secret.expiresAt) - Date.now()) / 86400000);
          if (days < 30) msg += ` Token expires in ${days} day${days === 1 ? '' : 's'}: re-run tools/botc-encrypt.mjs.`;
        }
        $('#botc-unlocked-msg').textContent = msg;
      }
      render.table(stats.sortDesc(state.games));
    },
  };

  // ---------------------------------------------------------------- form
  const form = {
    node: null,
    pickers: {},
    busy: false,

    init() {
      this.node = $('#botc-game-form');
      const getScript = () => this.node.elements.scriptId.value;
      const mk = (name, o) => { this.pickers[name] = createPicker($(`[data-picker="${name}"]`), { getScript, ...o }); };
      mk('startingCharacter', { multi: false, teams: null, customTeam: null, onChange: (v) => { if (!this.pickers.otherCharacters.get().length) this.autoAlignment(v); } });
      mk('otherCharacters', { multi: true, teams: null, customTeam: null, onChange: (v) => this.autoAlignment(v.length ? [v[v.length - 1]] : this.pickers.startingCharacter.get()) });
      mk('demons', { multi: true, teams: ['demon'], customTeam: 'demon' });
      mk('minions', { multi: true, teams: ['minion'], customTeam: 'minion' });
      mk('townsfolk', { multi: true, teams: ['townsfolk'], customTeam: 'townsfolk' });
      mk('outsiders', { multi: true, teams: ['outsider'], customTeam: 'outsider' });

      this.node.elements.date.value = todayISO();
      for (const r of this.node.elements.role) r.addEventListener('change', () => this.syncRole());
      this.node.elements.scriptId.addEventListener('change', () => this.syncScript());
      for (const name of ['aliveAtEnd', 'wasExecuted', 'diedAtNight']) {
        this.node.elements[name].addEventListener('change', (e) => this.syncEndState(name, e.target.checked));
      }
      this.node.addEventListener('submit', (e) => { e.preventDefault(); this.submit(); });
      $('#botc-cancel-btn').addEventListener('click', () => this.reset());
      this.syncRole(); this.syncScript();
    },

    syncRole() {
      const role = this.node.elements.role.value;
      const fsP = $('#botc-fs-player'), fsS = $('#botc-fs-st');
      fsP.hidden = role !== 'player'; fsP.disabled = role !== 'player';
      fsS.hidden = role !== 'storyteller'; fsS.disabled = role !== 'storyteller';
    },
    syncScript() {
      $('#botc-script-name-field').hidden = this.node.elements.scriptId.value !== 'custom';
      for (const p of Object.values(this.pickers)) p.refresh();
    },
    // "Alive at end" cannot coexist with either way of dying; the two death options are exclusive too.
    syncEndState(changed, checked) {
      if (!checked) return;
      const f = this.node.elements;
      if (changed === 'aliveAtEnd') { f.wasExecuted.checked = false; f.diedAtNight.checked = false; }
      else { f.aliveAtEnd.checked = false; if (changed === 'wasExecuted') f.diedAtNight.checked = false; else f.wasExecuted.checked = false; }
    },
    // Pre-select the alignment from the chosen character's team (travellers can be either, so leave as is).
    autoAlignment(v) {
      const c = v[0];
      if (!c) return;
      const align = (c.team === 'minion' || c.team === 'demon') ? 'evil' : (c.team === 'traveller' ? null : 'good');
      if (align) this.node.elements.finalAlignment.value = align;
    },

    setMsg(text, kind) {
      const m = $('#botc-form-msg');
      m.textContent = text || '';
      m.className = 'botc-msg' + (kind ? ' is-' + kind : '');
    },

    read() {
      const f = this.node.elements;
      const errors = [];
      const role = f.role.value;
      const scriptId = f.scriptId.value;
      const scriptName = scriptId === 'custom' ? f.scriptName.value.trim() : SCRIPTS[scriptId];
      if (!f.date.value) errors.push('date');
      if (scriptId === 'custom' && !scriptName) errors.push('custom script name');
      const playerCount = Number(f.playerCount.value);
      if (!Number.isInteger(playerCount) || playerCount < 5 || playerCount > 20) errors.push('player count (5–20)');
      if (!f.winner.value) errors.push('winner');

      const g = {
        id: f.editingId.value || uuid(),
        date: f.date.value,
        role,
        script: { id: scriptId, name: scriptName },
        playerCount,
        travellerCount: Number(f.travellerCount.value) || 0,
        winner: f.winner.value,
        notes: f.notes.value.trim(),
        createdAt: new Date().toISOString(),
      };
      if (role === 'player') {
        const start = this.pickers.startingCharacter.get()[0];
        const others = this.pickers.otherCharacters.get();
        const fin = others.length ? others[others.length - 1] : start;
        if (!start) errors.push('starting character');
        if (!f.finalAlignment.value) errors.push('final alignment');
        Object.assign(g, { startingCharacter: start, otherCharacters: others, finalCharacter: fin, finalAlignment: f.finalAlignment.value,
          aliveAtEnd: f.aliveAtEnd.checked, wasExecuted: f.wasExecuted.checked, diedAtNight: f.diedAtNight.checked });
      } else {
        const demons = this.pickers.demons.get();
        if (!demons.length) errors.push('at least one demon');
        Object.assign(g, { demons, minions: this.pickers.minions.get(), townsfolk: this.pickers.townsfolk.get(), outsiders: this.pickers.outsiders.get() });
      }
      return { game: g, errors };
    },

    fill(g) {
      const f = this.node.elements;
      f.editingId.value = g.id;
      f.date.value = g.date || todayISO();
      f.role.value = g.role;
      f.scriptId.value = SCRIPTS[g.script && g.script.id] ? g.script.id : 'custom';
      f.scriptName.value = f.scriptId.value === 'custom' ? (g.script && g.script.name) || '' : '';
      f.playerCount.value = g.playerCount || '';
      f.travellerCount.value = g.travellerCount || 0;
      f.winner.value = g.winner || '';
      f.notes.value = g.notes || '';
      this.syncRole(); this.syncScript();
      if (g.role === 'player') {
        this.pickers.startingCharacter.set(g.startingCharacter ? [g.startingCharacter] : []);
        this.pickers.otherCharacters.set(characterChain(g).slice(1));
        f.finalAlignment.value = g.finalAlignment || '';
        f.aliveAtEnd.checked = !!g.aliveAtEnd;
        f.wasExecuted.checked = !!g.wasExecuted;
        f.diedAtNight.checked = !!g.diedAtNight;
      } else {
        this.pickers.demons.set(g.demons || []);
        this.pickers.minions.set(g.minions || []);
        // Older records had notableCharacters instead of townsfolk/outsiders; split them by team.
        const legacy = g.notableCharacters || [];
        this.pickers.townsfolk.set(g.townsfolk || legacy.filter((c) => c.team === 'townsfolk'));
        this.pickers.outsiders.set(g.outsiders || legacy.filter((c) => c.team === 'outsider'));
      }
    },

    reset() {
      this.node.reset();
      this.node.elements.editingId.value = '';
      this.node.elements.date.value = todayISO();
      for (const p of Object.values(this.pickers)) p.clear();
      $('#botc-admin-title').textContent = 'Add a game';
      $('#botc-cancel-btn').hidden = true;
      $('#botc-save-btn').textContent = 'Save game';
      this.syncRole(); this.syncScript();
      this.setMsg('');
    },

    edit(id) {
      const g = state.games.find((x) => x.id === id);
      if (!g) return;
      this.fill(g);
      $('#botc-admin-title').textContent = 'Edit game';
      $('#botc-cancel-btn').hidden = false;
      $('#botc-save-btn').textContent = 'Save changes';
      this.setMsg('');
      $('#botc-admin').scrollIntoView({ behavior: 'smooth', block: 'start' });
    },

    async remove(id) {
      const g = state.games.find((x) => x.id === id);
      if (!g) return;
      if (!confirm(`Delete the ${g.role} game on ${g.date} (${g.script && g.script.name})?`)) return;
      await this.commit({ type: 'delete', id }, `Delete game ${g.date} (${g.role}, ${g.script && g.script.id})`);
    },

    async submit() {
      if (this.busy) return;
      const { game, errors } = this.read();
      if (errors.length) { this.setMsg('Missing: ' + errors.join(', '), 'error'); return; }
      const existing = state.games.find((x) => x.id === game.id);
      if (existing && existing.createdAt) game.createdAt = existing.createdAt;
      const verb = existing ? 'Update' : 'Add';
      const ok = await this.commit({ type: 'upsert', game }, `${verb} game ${game.date} (${game.role}, ${game.script.id})`);
      if (ok) { this.reset(); this.setMsg(existing ? 'Changes saved.' : 'Game saved.', 'ok'); }
    },

    apply(games, m) {
      if (m.type === 'delete') return games.filter((g) => g.id !== m.id);
      const idx = games.findIndex((g) => g.id === m.game.id);
      const next = games.slice();
      if (idx >= 0) next[idx] = m.game; else next.push(m.game);
      return next;
    },

    async commit(mutation, message) {
      this.busy = true;
      $('#botc-save-btn').disabled = true;
      this.setMsg('Saving…');
      try {
        let next = this.apply(state.games, mutation);
        let res;
        try {
          res = await store.save(next, state.sha, message);
        } catch (e) {
          if (!(e instanceof ConflictError)) throw e;
          const fresh = await store.load();
          next = this.apply(fresh.games, mutation);
          res = await store.save(next, fresh.sha, message);
        }
        state.games = next;
        state.sha = res.sha || state.sha;
        render.all();
        this.setMsg('Saved.', 'ok');
        return true;
      } catch (e) {
        if (e instanceof AuthError) {
          auth.lock(); auth.showUnlocked(false);
          $('#botc-unlock-msg').textContent = e.message + '. Unlock again.';
        }
        this.setMsg('Could not save: ' + e.message, 'error');
        return false;
      } finally {
        this.busy = false;
        $('#botc-save-btn').disabled = false;
      }
    },
  };

  // ---------------------------------------------------------------- main
  async function main() {
    if (!window.crypto || !crypto.subtle) setStatus('This browser does not support WebCrypto; the form will not work.', 'error');
    auth.restore();
    form.init();

    $('#botc-unlock-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('#botc-unlock-btn'), msg = $('#botc-unlock-msg');
      btn.disabled = true; msg.textContent = 'Checking…'; msg.className = 'botc-msg';
      try {
        await auth.unlock($('#botc-passcode').value);
        $('#botc-passcode').value = '';
        msg.textContent = '';
        auth.showUnlocked(true);
        render.all();
      } catch (err) {
        auth.lock();
        msg.textContent = err.message; msg.className = 'botc-msg is-error';
      } finally { btn.disabled = false; }
    });
    $('#botc-lock-btn').addEventListener('click', () => { auth.lock(); form.reset(); auth.showUnlocked(false); });
    $('#botc-show-all').addEventListener('click', () => { state.showAll = !state.showAll; render.table(stats.sortDesc(state.games)); });

    try {
      const [, data] = await Promise.all([roles.load(), store.load()]);
      state.games = data.games; state.sha = data.sha;
      if (store.mode === 'local') setStatus('DEV MODE: showing sample/local data. Add ?src=github to use the real repo.', 'dev');
      else if (data.empty) setStatus('No games recorded yet.');
      else setStatus('');
    } catch (e) {
      if (e instanceof AuthError) { auth.lock(); }
      setStatus('Could not load games: ' + e.message, 'error');
    }
    render.all();
    if (state.token) auth.showUnlocked(true);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', main);
  else main();
})();
