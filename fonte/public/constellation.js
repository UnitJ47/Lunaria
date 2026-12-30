'use strict';
(() => {
  const $ = (id) => document.getElementById(id),
    body = document.body;
  const themes = {
    translate: {
      image: 'observatory',
      tag: '01  ·  O OBSERVATÓRIO',
      title: 'Tradutor',
      sub: 'Sob a chuva de estrelas',
      crest: 9,
      rgb: '255,170,221',
    },
    reader: {
      image: 'moonbooks',
      tag: '02  ·  A BIBLIOTECA',
      title: 'Sala de leitura',
      sub: 'À luz da lua',
      crest: 4,
      rgb: '255,203,111',
    },
    save: {
      image: 'valley',
      tag: '03  ·  O SANTUÁRIO',
      title: 'Oficina de saves',
      sub: 'No vale dos cristais',
      crest: 8,
      rgb: '129,255,207',
    },
  };
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const canv = $('sky-canvas'),
    scene = $('overture'),
    panel = $('ambience'),
    back = $('landscape'),
    visited = new Set();
  let timer = 0,
    frame = 0,
    previous = '',
    started = 0,
    lastFrame = 0,
    layer = 0;
  const data = (() => {
    try {
      return JSON.parse(localStorage.getItem('mosaico11-look')) || {};
    } catch {
      return {};
    }
  })();
  const key = () => body.dataset.workspace || 'translate';
  const icons = {
    add: 0,
    'start-batch': 1,
    zip: 2,
    'dictionary-in': 0,
    'dictionary-out': 12,
    'folio-journal': 9,
    'folio-search': 3,
    'folio-display': 14,
    'folio-star': 7,
    'folio-save': 12,
    readplay: 1,
    'comic-review-open': 11,
    'comic-scan': 3,
    'comic-retry': 13,
    'save-backup': 12,
    'save-export': 12,
    'save-quick': 12,
    'save-drop-open': 0,
    demo: 8,
    mine: 3,
    'replay-sky': 1,
    'open-sky': 14,
    'save-report': 12,
    edapply: 12,
    'db-remove': 10,
    'sl-heading': 8,
  };
  function decorate(el, n) {
    if (!el) return;
    el.classList.add('picto');
    el.style.setProperty('--bx', ((n % 4) * 100) / 3 + '%');
    el.style.setProperty('--by', (Math.floor(n / 4) * 100) / 3 + '%');
  }
  for (const [id, n] of Object.entries(icons)) decorate($(id), n);
  document.querySelectorAll('.reader-open').forEach((el, n) => decorate(el, n + 4));
  for (const [n, id] of [
    [9, 'lex'],
    [10, 'sheet-options'],
    [5, 'comic-settings'],
    [6, 'visual-import'],
  ])
    decorate($(id)?.querySelector('summary'), n);
  const setup = [
    ['sky-enabled', true],
    ['sky-animated', true],
    ['sky-intro', 'once'],
    ['sky-bright', '77'],
  ];
  for (const [id, def] of setup) {
    const input = $(id),
      attr = input.type === 'checkbox' ? 'checked' : 'value';
    input[attr] = data[id] ?? def;
    input.oninput = () => {
      data[id] = input[attr];
      try {
        localStorage.setItem('mosaico11-look', JSON.stringify(data));
      } catch {}
      if (id === 'sky-intro' && input.value === 'never') stopIntro();
      apply();
    };
  }
  function animated() {
    return !motion.matches && $('sky-animated').checked;
  }
  const walls = { translate: 'aurora', reader: 'palace', save: 'grove' };
  const fonts = { translate: 'space', reader: 'lora', save: 'fraunces' };
  const faces = { space: 'Space', lora: 'Lora', fraunces: 'Fraunces', manrope: 'Manrope' };
  const wallpaper = $('wall-style'),
    lettering = $('title-font');
  function changeLook(reset = false) {
    const n = key();
    data['wall-' + n] = reset ? 'theme' : wallpaper.value;
    data['font-' + n] = reset ? 'auto' : lettering.value;
    try {
      localStorage.setItem('mosaico11-look', JSON.stringify(data));
    } catch {}
    previous = '';
    scenery();
  }
  wallpaper.onchange = lettering.onchange = () => changeLook();
  $('reset-wall').onclick = () => changeLook(true);
  function scenery() {
    const name = key();
    if (name === previous) return;
    previous = name;
    const t = themes[name];
    layer = 1 - layer;
    const target = back.children[layer];
    wallpaper.value = data['wall-' + name] || 'theme';
    lettering.value = data['font-' + name] || 'auto';
    const wall = wallpaper.value === 'theme' ? walls[name] : wallpaper.value;
    const font = faces[lettering.value] || faces[fonts[name]];
    body.style.setProperty('--headline', font);
    body.dataset.font = font;
    const chosen =
      wall === 'scene'
        ? 'url("/' + t.image + '.png")'
        : wall === 'plain'
          ? 'linear-gradient(145deg,var(--panel-ink),#080b18)'
          : 'url("/' + wall + '.svg")';
    target.style.backgroundImage = chosen;
    target.classList.toggle('wallpaper', !['scene', 'plain'].includes(wall));
    $('wall-swatch').style.backgroundImage = chosen;
    body.dataset.wall = wall;
    body.style.setProperty('--shade', String(shade(Number($('sky-bright').value))));

    target.classList.add('lit');
    back.children[1 - layer].classList.remove('lit');
    document.documentElement.style.setProperty('--scene-art', 'url("/' + t.image + '.png")');
  }
  function shade(n) {
    return body.dataset.wall === 'scene' ? 0.93 - n * 0.0062 : 0.78 - n * 0.0076;
  }
  function apply() {
    body.classList.toggle('no-movement', !animated());
    body.classList.toggle('no-landscape', !$('sky-enabled').checked);
    $('sky-bright').disabled = wallpaper.disabled = !$('sky-enabled').checked;
    const n = Number($('sky-bright').value);
    $('sky-value').textContent = n + '%';
    body.style.setProperty('--shade', String(shade(n)));
    $('motion-hint').hidden = !motion.matches;
    if (!animated()) stopIntro();
    run();
  }
  function stopIntro() {
    clearTimeout(timer);
    scene.hidden = true;
    scene.classList.remove('showing');
    if (!$('sky-enabled').checked) cancelAnimationFrame(frame);
  }
  function intro(force = false) {
    stopIntro();
    const name = key(),
      t = themes[name],
      pref = $('sky-intro').value;
    if (!force && (pref === 'never' || !animated() || (pref === 'once' && visited.has(name)))) return;
    visited.add(name);
    scene.hidden = false;
    $('scene-title').textContent = t.title;
    $('scene-tag').textContent = t.tag;
    $('scene-sub').textContent = t.sub;
    decorate($('seal'), t.crest);
    void scene.offsetWidth;
    scene.classList.add('showing');
    started = performance.now();
    timer = setTimeout(stopIntro, force ? 4300 : 2500);
    scene.style.setProperty('--duration', force ? '4.3s' : '2.5s');
    run();
  }
  function openSky(on) {
    panel.hidden = !on;
    $('open-sky').setAttribute('aria-expanded', String(on));
  }
  $('open-sky').onclick = () => openSky(panel.hidden);
  $('close-sky').onclick = () => openSky(false);
  $('replay-sky').onclick = () => {
    openSky(false);
    intro(true);
  };
  $('skip-scene').onclick = stopIntro;
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!scene.hidden) stopIntro();
      if (!panel.hidden && !panel.contains(e.target) && !$('open-sky').contains(e.target)) openSky(false);
    },
    true,
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (!scene.hidden) {
        stopIntro();
        if (e.key === 'Escape') {
          e.stopImmediatePropagation();
          return;
        }
      }
      if (e.key === 'Escape') openSky(false);
    },
    true,
  );
  document.addEventListener('dragenter', stopIntro);
  document.addEventListener('wheel', stopIntro, { passive: true });
  document.addEventListener(
    'scroll',
    () => {
      if (window.scrollY > 0) stopIntro();
    },
    { passive: true },
  );
  document.addEventListener('mosaico-tab', () => {
    scenery();
    intro();
  });
  motion.addEventListener?.('change', apply);
  // Procedural particles drawn over the landscape. Only the foreground objects move.
  const ctx = canv.getContext('2d'),
    sheets = [];
  let W = 0,
    H = 0,
    dpr = 1;
  const random = (a, b) => a + Math.random() * (b - a);
  for (let i = 0; i < 68; i++)
    sheets.push({
      x: Math.random(),
      y: Math.random(),
      a: random(0, 6.29),
      speed: random(0.4, 1.2),
      r: random(0.7, 2.7),
      i,
    });
  function size() {
    dpr = Math.min(1.35, devicePixelRatio || 1);
    W = innerWidth;
    H = innerHeight;
    canv.width = W * dpr;
    canv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function star(x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x - r, y);
    ctx.lineTo(x - r * 0.19, y - r * 0.18);
    ctx.lineTo(x, y - r * 1.5);
    ctx.lineTo(x + r * 0.19, y - r * 0.18);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x + r * 0.19, y + r * 0.18);
    ctx.lineTo(x, y + r * 1.5);
    ctx.lineTo(x - r * 0.19, y + r * 0.18);
    ctx.fill();
  }
  function butterfly(x, y, s, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.38 * Math.sin(t / 2));
    ctx.scale(s * (0.25 + 0.75 * Math.abs(Math.sin(t * 4))), s);
    ctx.fillStyle = '#ffefaa';
    ctx.shadowColor = '#ffab3c';
    ctx.shadowBlur = 9;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * 4, -3, 5.7, 2.8, side * -0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(side * 3, 2, 3.4, 2, side * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  function draw(now) {
    frame = requestAnimationFrame(draw);
    if (now - lastFrame < 1000 / (scene.hidden ? ($('runstatus')?.dataset.mode === 'work' ? 10 : 22) : 45))
      return;
    lastFrame = now;
    const mode = key(),
      age = (now - started) / 1000,
      cinematic = !scene.hidden;
    if (canv.parentNode !== (cinematic ? scene : back)) (cinematic ? scene : back).append(canv);
    ctx.clearRect(0, 0, W, H);
    if (!cinematic && back.hidden) return;
    const t = now / 1000,
      theme = themes[mode];
    ctx.fillStyle = 'rgb(' + theme.rgb + ')';
    for (const p of sheets) {
      if (!cinematic && p.i > 28) break;
      const u = t * p.speed + p.a;
      let x = p.x * W + Math.sin(u) * 13,
        y = p.y * H + Math.cos(u) * 9;
      ctx.globalAlpha = (0.65 + 0.3 * Math.cos(u * 2)) * (cinematic ? 1 : 0.7);
      if (mode === 'translate' && p.i % 3 === 0) {
        x = (p.x * W + 35 * t * p.speed + 40 * Math.sin(u * 0.8)) % (W + 20);
        y = ((p.y * H + 42 * t * p.speed) % (H + 40)) - 20;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(u);
        ctx.scale(0.35 + Math.abs(Math.sin(u)), 1);
        ctx.beginPath();
        ctx.ellipse(0, 0, 2 * p.r, p.r, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (mode === 'reader' && p.i % 7 === 0) {
        x += 38 * Math.cos(u * 0.8);
        y += 28 * Math.sin(u * 1.1);
        butterfly(x, y, p.r * 0.49, u);
      } else if (mode === 'save') {
        y = H - ((p.y * H + t * p.speed * 30) % H);
        x += 20 * Math.sin(u);
        ctx.shadowColor = '#37ffbe';
        ctx.shadowBlur = 6;
        star(x, y, p.r * 1.55);
        ctx.shadowBlur = 0;
      } else star(x, y, p.r);
    }
    if (cinematic && mode === 'translate') {
      const x = W * (1.12 - age * 0.36),
        y = H * (0.02 + age * 0.145);
      const tail = ctx.createLinearGradient(x, y, x + 180, y - 60);
      tail.addColorStop(0, '#fff');
      tail.addColorStop(1, '#9faeff00');
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = tail;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 190, y - 64);
      ctx.stroke();
      star(x, y, 6);
    }
    if (cinematic && mode === 'save') {
      for (let i = 0; i < 26; i++) {
        const a = t * 1.6 + i * 2.4,
          spread = Math.min(1, age * 0.85) * Math.min(H, W) * 0.17;
        ctx.globalAlpha = 0.55 + 0.4 * Math.cos(a);
        star(
          W * 0.72 + Math.cos(a) * spread,
          H * 0.39 + (0.32 * Math.sin(a) - 0.16 * Math.cos(a)) * spread,
          3.7,
        );
      }
    }
    ctx.globalAlpha = 1;
  }
  function run() {
    cancelAnimationFrame(frame);
    ctx.clearRect(0, 0, W, H);
    if (
      animated() &&
      !document.hidden &&
      !$('reader-viewer').classList.contains('in-cinema') &&
      (!scene.hidden || $('sky-enabled').checked)
    )
      frame = requestAnimationFrame(draw);
  }
  new MutationObserver(run).observe($('reader-viewer'), { attributeFilter: ['data-immersive'] });
  document.addEventListener('visibilitychange', run);
  window.addEventListener('resize', size);
  const page = $('booktext');
  page.classList.add('welcome');
  const checkPage = new MutationObserver(() => {
    page.classList.remove('welcome');
    checkPage.disconnect();
  });
  checkPage.observe(page, { childList: true });
  size();
  scenery();
  apply();
  intro();
})();
