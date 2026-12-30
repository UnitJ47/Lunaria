'use strict';
// Immersive mode has an independent chrome layer. The page keeps the full viewport.
(() => {
  const $ = (id) => document.getElementById(id),
    viewer = $('reader-viewer'),
    view = $('booktext');
  let timer,
    drag,
    awake = true;
  const active = () => viewer.classList.contains('in-cinema');
  function show(value) {
    awake = value;
    viewer.classList.toggle('sleep', !value);
  }
  function reveal() {
    if (!active()) return;
    show(true);
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (
        !active() ||
        document.activeElement?.matches('input,select,textarea') ||
        document.querySelector('dialog[open]')
      )
        return;
      show(false);
    }, 2400);
  }
  function sync() {
    clearTimeout(timer);
    show(true);
    if (active()) {
      viewer.setAttribute('tabindex', '-1');
      viewer.focus({ preventScroll: true });
      reveal();
    }
  }
  new MutationObserver(sync).observe(viewer, { attributeFilter: ['data-immersive'] });
  viewer.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) reveal();
  });
  viewer.addEventListener('focusin', reveal);
  viewer.addEventListener('pointerdown', (e) => {
    if (!view.contains(e.target)) reveal();
  });
  view.addEventListener('pointerdown', (e) => {
    // A panorâmica captura o ponteiro no visor. Guarde a folha de origem
    // para distinguir uma escolha de página de um deslocamento.
    if(e.button===0)drag={x:e.clientX,y:e.clientY,id:e.pointerId,leaf:e.target.closest('.leaf32:not(.here32)')};
  });
  view.addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const leaf=drag.leaf;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    drag = null;
    if (
      active() && Math.abs(dx) > 60 &&
      Math.abs(dx) > Math.abs(dy) * 2 &&
      view.scrollWidth <= view.clientWidth + 1 &&
      view.classList.contains('pdf-page')
    ) {
      $((dx < 0)!==(window.LunaSpread32?.direction()==='rtl') ? 'viewnext' : 'viewprev').click();
      return;
    }
    if (Math.hypot(dx, dy) > 9 || getSelection()?.toString()) return;
    if(leaf&&view.contains(leaf)){window.LunaView32?.jump(Number(leaf.dataset.page)-1);reveal();return}
    if(!active())return;
    if (awake) {
      clearTimeout(timer);
      show(false);
    } else reveal();
  });
  view.addEventListener('pointercancel', () => (drag = null));
  viewer.addEventListener('keydown', (e) => {
    if (!active() || document.querySelector('dialog[open]')) return;
    reveal();
    if (e.target.matches('textarea,select,input') || e.ctrlKey || e.altKey || e.metaKey) return;
    const actions = {
      PageDown: 'viewnext',
      PageUp: 'viewprev',
      '+': 'bookzoomin',
      '=': 'bookzoomin',
      '-': 'bookzoomout',
      0: 'fit-page',
    };
    if (actions[e.key]) {
      e.preventDefault();
      $(actions[e.key]).click();
    }
  });
  $('cinema-play').onclick = () => {
    $('readplay').click();
  };
  $('cinema-pause').onclick = () => {
    $('readpause').click();
  };
  $('cinema-stop').onclick = () => {
    $('readstop').click();
  };
  $('cinema-review').onclick = () => {
    $('comic-review-open').click();
  };
  const syncButtons = () => {
    for (const [dest, src] of [
      ['cinema-play', 'readplay'],
      ['cinema-pause', 'readpause'],
      ['cinema-stop', 'readstop'],
      ['cinema-review', 'comic-review-open'],
    ])
      $(dest).disabled = $(src).disabled;
    $('cinema-review').hidden = $('comic-review-open').disabled;
  };
  for (const id of ['readplay', 'readpause', 'readstop', 'comic-review-open'])
    new MutationObserver(syncButtons).observe($(id), { attributes: true, attributeFilter: ['disabled'] });
  syncButtons();
})();
