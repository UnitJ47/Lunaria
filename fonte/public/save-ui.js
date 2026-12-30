(function () {
  'use strict';
  const C = SaveCore,
    $ = (id) => document.getElementById(id),
    own = (o, k) => Object.prototype.hasOwnProperty.call(o, k),
    fmt = (n) => (typeof n === 'number' ? n.toLocaleString('pt-BR') : '—');
  const sections = {
    overview: ['Visão geral', 'Acompanhe os dados principais e escolha o que deseja editar.'],
    money: ['Dinheiro', 'Controle o saldo de ouro armazenado no save.'],
    actors: ['Personagens', 'Escolha um personagem para editar sua identidade e seus atributos disponíveis.'],
    items: ['Itens', 'Consulte IDs, nomes e quantidades do inventário.'],
    weapons: ['Armas do jogo', 'Gerencie as quantidades de armas virtuais no inventário.'],
    armor: ['Equipamentos', 'Gerencie armaduras e equipamentos do inventário.'],
    skills: ['Habilidades', 'Consulte e altere os IDs das habilidades aprendidas.'],
    diff: ['Comparação', 'Compare o save A com B ou o original com sua edição atual.'],
    variables: ['Variáveis', 'Pesquise e edite valores armazenados pelo jogo.'],
    switches: ['Interruptores', 'Ative ou desative estados booleanos existentes.'],
    advanced: [
      'Dados avançados',
      'Inspecione campos simples por caminho. Preserve os tipos e metadados do jogo.',
    ],
  };
  const cats = {
      money: 'Dinheiro',
      actors: 'Atores',
      items: 'Itens',
      weapons: 'Armas (jogo)',
      armor: 'Equipamentos',
      skills: 'Habilidades',
      variables: 'Variáveis',
      switches: 'Interruptores',
    },
    inv = { items: '_items', weapons: '_weapons', armor: '_armors' },
    dbNames = {
      Items: 'Itens',
      Weapons: 'Armas (jogo)',
      Armors: 'Equipamentos',
      Skills: 'Habilidades',
      Actors: 'Atores',
    };
  let a,
    b,
    original,
    raw,
    db = {},
    section = 'overview',
    actorId = null,
    page = 0,
    busy = false;
  let pageSize = 60;
  const search32=new WeakMap(),alpha32=new Intl.Collator('pt-BR',{numeric:true});
  function searchRow32(x,normal){
   let cached=search32.get(x);
   if(!cached||cached.label!==x.label||cached.value!==x.value||cached.before!==x.before){
    cached={label:x.label,value:x.value,before:x.before,terms:normal([x.path,x.label,x.id,show(x.value),show(x.before)].join(' '))};
    search32.set(x,cached);
   }
   return cached.terms;
  }
  function el(tag, text, cls) {
    const e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  }
  function status(s) {
    $('save-status').textContent = s;
    const label = $('last-action');
    if (label) label.textContent = s;
  }
  function show(x) {
    if (x === undefined) return '—';
    const s = JSON.stringify(x);
    return s.length > 220 ? s.slice(0, 220) + '…' : s;
  }
  function dl(data, name, type = 'application/octet-stream') {
    const url = URL.createObjectURL(new Blob([data], { type })),
      link = el('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function arrayPath(data, p) {
    const v = C.get(data, p);
    return Array.isArray(v) ? p : Array.isArray(v?.['@a']) ? p.concat('@a') : null;
  }
  function actors() {
    if (!a) return [];
    const p = arrayPath(a.data, ['actors', '_data']);
    if (!p) return [];
    return C.get(a.data, p).flatMap((v, i) =>
      i > 0 && v && typeof v === 'object' && !Array.isArray(v) && !own(v, '@r')
        ? [
            {
              id: i, key:'actor-'+i,
              p: p.concat(String(i)),
              data: v,
              name: (typeof v._name === 'string' && v._name) || db.Atores?.[i] || 'Ator #' + i,
            },
          ]
        : [],
    );
  }
  let filter22=0;
  function profile(){
   if(!a)return 'none';
   if(a.encode)return 'ren';
   if(a.codec==='mv')return 'mv';
   if(a.codec==='mz-utf8'||/\.rmmzsave$/i.test(a.name))return 'mz';
   if(a.data.party?._actors||a.data.party?._items||a.data.party?._gold!=null||a.data.actors?._data||a.data.variables?._data)return 'rpg';
   return a.codec==='gzip'||a.codec==='zlib'?'zip':'json'
  }
  const flat=()=>['ren','json','zip'].includes(profile());
  const tabs22=[['✦ Tudo',/.*/],['◈ Dinheiro',/coin|gold|money|cash|saldo|dinheiro|yen|currency/i],['♡ Relações',/love|affection|friend|trust|amour|amor|amizade|bond/i],['♟ Atributos',/hp|level|skill|health|mana|experience|energy|stamina|power/i],['▣ Inventário',/inventory|items?|bag|quantity|inventario/i],['⚑ História',/chapter|day|route|scene|event|quest|flag|progress|unlock/i]];
  function layout22(){
    const mode=profile(),studio=$('save-studio');studio.dataset.engine=mode;
    if(!a)return;
    $('badge22').textContent=({ren:'✒ Ren’Py · roteiro',mv:'♜ RPG Maker MV',mz:'✧ RPG Maker MZ',rpg:'⚜ RPG Maker',json:'{ } Dados estruturados',zip:'▤ Dados compactados'})[mode];
    $('note22').textContent=mode==='ren'?(a.signed?'Save assinado. A edição invalida a assinatura e o jogo pode recusar a cópia.':'Variáveis de store · aplique os valores e exporte uma cópia.'):flat()?'Encontre valores pelo caminho ou compare duas versões.':'Edite o grupo, personalize os retratos e revise o inventário.';
    const box=$('filters22');box.hidden=section!=='advanced'||!flat();box.replaceChildren();
    if(!box.hidden){
      tabs22.forEach(([text,re],i)=>{
        const btn=el('button',text,'quiet');btn.setAttribute('aria-pressed',String(filter22===i));
        btn.onclick=()=>{filter22=i;page=0;refresh()};box.append(btn)
      });
    }
  }
  function select(s) {
    if(flat()&&s!=='diff')s='advanced';
    if (!sections[s] || !discard()) return;
    if (busy && !a) return;
    clearSelection();
    section = s;
    if ($('last-action')) $('last-action').textContent = '';
    if (a && window.innerWidth < 761 && !busy)
      requestAnimationFrame(() => $('timebar').scrollIntoView({ block: 'start' }));
    page = 0;
    $('modified').checked = false;
    $('catalog').value = '';
    $('save-add-id').value = '';
    $('save-add-count').value = 1;
    $('save-search').value = '';
    $('save-category').value = '';
    refresh();
  }
  function num(s, min = 0) {
    if (String(s).trim() === '') throw Error('Informe um número.');
    const n = Number(s);
    if (!Number.isSafeInteger(n) || n < min) throw Error('Use um número inteiro válido, mínimo ' + min + '.');
    return n;
  }
  function checkID(cat, id) {
    if (db[cat] && !own(db[cat], id)) throw Error('ID não encontrado no banco importado.');
    if (!db[cat] && !confirm('ID sem banco de dados: confirme que existe neste jogo.'))
      throw Error('Alteração cancelada.');
  }
  // Every user action is a set of scalar edits. Undefined represents a missing inventory entry.
  let peopleKey33='', bound33=null;
  function native33(h){
    const sheet=sheets.get(h?.data?._faceName),n=h?.data?._faceIndex;
    return sheet&&sheet.w===2*sheet.h&&Number.isInteger(n)&&n>=0&&n<8?{url:sheet.url,n}:null
  }
  function visit33(h){
    if(!h||busy||!discard())return;
    if(h.id!=null){actorId=h.id;select('actors')}
    else {
      filter22=0;peopleKey33=h.key;select('advanced');
      $('choose33').value=h.key
    }
    $('sl-section-title').scrollIntoView({block:'center'})
  }
  function setupRoster33(ac){
    if(bound33===index)return;
    bound33=index;
    index.people33=ac.length?ac:Gallery33.detect(a.data,profile()==='ren');
    const people=index.people33;
    Gallery33.bind({file:a,people,native:native33,go:visit33,demo:$('demo').onclick});
    const choose=$('choose33');choose.replaceChildren(new Option('Todos os personagens',''));
    if(ac.length)return;
    for(const h of people)choose.add(new Option(h.name,h.key));
    if(!people.some(h=>h.key===peopleKey33))peopleKey33='';
    choose.value=peopleKey33;
    const box=$('flatList33');box.replaceChildren();
    for(const h of people.slice(0,24)){
      const b=el('button',undefined,'choice33');b.type='button';b.title=h.name+' · '+h.refs.size+' campos';
      b.append(avatar(h),el('span',h.name));b.onclick=()=>visit33(h);b.dataset.person33=h.key;box.append(b)
    }
  }
  function clearPerson33(){
    if(!discard())return;
    peopleKey33='';$('choose33').value='';filter22=0;select('advanced')
  }
  $('allPeople33').onclick=clearPerson33;
  $('choose33').onchange=e=>{
    const h=index.people33.find(x=>x.key===e.target.value);if(h)visit33(h);else clearPerson33();
    $('choose33').value=peopleKey33
  };
  $('editPortrait33').onclick=()=>Gallery33.open(peopleKey33);
  function facePicker(h){return Gallery33.controls(h)}
  Gallery33.configure(()=>$('demo').onclick());
  function pending() {
    return !!$('sl-actor-detail').querySelector('form[data-unsaved]') && section === 'actors';
  }
  function discard() {
    if (drafts.size) {
      if (!confirm('Descartar os valores digitados ainda não aplicados?')) return false;
      drafts.clear();
      refresh();
    }
    if (!pending()) return true;
    if (!confirm('Há alterações no personagem que ainda não foram aplicadas. Descartar esses campos?'))
      return false;
    renderActors(getIndex().ac);
    return true;
  }
  let back = [],
    forward = [],
    revision = 0,
    lastExport = 0,
    serial = 0,
    comparing = false,
    index = null,
    icons = {},
    sheets = new Map();
  const symbols = {
    overview: 9,
    money: 0,
    actors: 1,
    items: 2,
    weapons: 3,
    armor: 4,
    skills: 5,
    variables: 6,
    switches: 7,
    diff: 8,
    advanced: 10,
  };
  function sprite(key) {
    const i = el('i', undefined, 'gem');
    i.dataset.icon = symbols[key] ?? 11;
    i.dataset.key16=key;
    i.setAttribute('aria-hidden', 'true');
    return i;
  }
  function applyEdits(list, direction) {
    const applied = [];
    function put(p, v) {
      if (v === undefined) {
        if (p.length !== 3 || p[0] !== 'party' || !Object.values(inv).includes(p[1]) || !/^\d+$/.test(p[2]))
          throw Error('Remoção inválida.');
        delete a.data.party[p[1]][p[2]];
      } else C.set(a.data, p, v, true);
    }
    try {
      for (const entry of list) {
        put(entry.p, entry[direction]);
        applied.push(entry);
      }
    } catch (err) {
      for (const entry of applied.reverse()) put(entry.p, entry[direction === 'next' ? 'old' : 'next']);
      throw err;
    }
    index = null;
  }
  function commit(fields) {
    const edits = fields
      .map(({ p, v }) => ({ p, old: C.get(a.data, p), next: v }))
      .filter((x) => !Object.is(x.old, x.next));
    if (!edits.length) return;
    applyEdits(edits, 'next');
    back.push({ edits, prev: revision, id: ++serial });
    revision = serial;
    if (back.length > 100) back.shift();
    forward = [];
  }
  function travel(redo) {
    if (!a || busy || !(redo ? forward : back).length || $('bulk-dialog').open || !discard()) return;
    const from = redo ? forward : back,
      to = redo ? back : forward,
      step = from.at(-1);
    if (!step) return;
    applyEdits(step.edits, redo ? 'next' : 'old');
    revision = redo ? step.id : step.prev;
    from.pop();
    to.push(step);
    refresh();
    status((redo ? 'Refeito' : 'Desfeito') + ' · ' + step.edits.length + ' campo(s)');
  }
  function getIndex() {
    if (!index) index = { changes: C.diff(original, a.data), r: C.rows(a.data, db), ac: actors() };
    return index;
  }
  function compareRows() {
    const data = getIndex();
    return comparing && b ? (data.pair ??= C.diff(a.data, b.data)) : data.changes;
  }
  function refreshHistory() {
    $('undo').disabled = busy || !back.length;
    $('redo').disabled = busy || !forward.length;
    $('mine').disabled = $('save-quick').disabled = busy || !a;
    $('pair-view').disabled = !b;
    $('mine-view').setAttribute('aria-pressed', String(!comparing));
    $('pair-view').setAttribute('aria-pressed', String(comparing));
    $('save-studio').classList.toggle('loaded', !!a);
    for (const id of ['save-a', 'save-b', 'save-db', 'graphics', 'demo', 'db-remove'])
      $(id).disabled = busy || (id === 'save-b' && !a);
  }
  $('undo').onclick = () => travel(false);
  $('redo').onclick = () => travel(true);
  $('mine').onclick = $('mine-view').onclick = () => {
    comparing = false;
    select('diff');
  };
  $('pair-view').onclick = () => {
    if (b) {
      comparing = true;
      select('diff');
    }
  };
  $('save-quick').onclick = () => $('save-export').click();
  $('modified').onchange = $('inv-sort').onchange = () => {
    page = 0;
    refresh();
  };
  $('catalog').onchange = () => {
    if ($('catalog').value) {
      $('save-add-id').value = $('catalog').value;
      $('save-add-count').focus();
    }
  };
  document.addEventListener('keydown', (e) => {
    if (
      $('save-studio').hidden ||
      !(e.ctrlKey || e.metaKey) ||
      e.altKey ||
      /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)
    )
      return;
    const key = e.key.toLowerCase();
    if (!['y', 'z'].includes(key)) return;
    e.preventDefault();
    travel(key === 'y' || e.shiftKey);
  });
  window.addEventListener('beforeunload', (e) => {
    if (pending() || drafts.size || (a && revision !== lastExport && getIndex().changes.length)) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  function picture(sheet, x, y, cols, rows, cls) {
    const s = el('i', undefined, cls);
    s.style.backgroundImage = 'url("' + sheet.url + '")';
    s.style.backgroundSize = cols * 100 + '% ' + rows * 100 + '%';
    s.style.backgroundPosition =
      (x * 100) / Math.max(1, cols - 1) + '% ' + (y * 100) / Math.max(1, rows - 1) + '%';
    s.setAttribute('aria-hidden', 'true');
    return s;
  }
  function avatar(actor){return Gallery33.portrait(actor)}
  function rowImage(row) {
    const n = icons[row.cat]?.[row.id],
      sheet = sheets.get('IconSet');
    if (sheet && Number.isInteger(n) && n > 0 && sheet.w % 16 === 0) {
      const rows = (16 * sheet.h) / sheet.w;
      if (Number.isInteger(rows) && n < rows * 16)
        return picture(sheet, n % 16, Math.floor(n / 16), 16, rows, 'item-image');
    }
    return sprite(section);
  }
  function showParty(ac) {
    const box = $('party-cards');
    box.replaceChildren();
    if (!ac.length) return;
    const party = arrayPath(a.data, ['party', '_actors']);
    const ids = party ? C.get(a.data, party) : [];
    const byID=new Map(ac.map(h=>[h.id,h]));
    const group = ids.length ? ids.map((id) => byID.get(id)).filter(Boolean) : ac;
    if (!group.length) return;
    const strip = el('div', undefined, 'party-strip');
    for (const actor of group.slice(0, 24)) {
      const card = el('button', undefined, 'party-card'),
        info = el('span');
      info.append(
        el('b', actor.name),
        el(
          'small',
          'Nv. ' +
            (actor.data._level ?? '—') +
            '   ·   HP ' +
            fmt(actor.data._hp) +
            '   ·   MP ' +
            fmt(actor.data._mp),
        ),
      );
      card.append(avatar(actor), info);
      card.onclick = () => {
        actorId = actor.id;
        select('actors');
      };
      strip.append(card);
    }
    box.append(el('h3', ids.length ? 'Equipe atual' : 'Personagens'), strip);
  }
  function dropResources() {
    for (const s of sheets.values()) URL.revokeObjectURL(s.url);
    sheets.clear();
    icons = {};
    db = {};
    index = null;
    $('graphics-count').textContent = '';
    $('save-db-name').textContent = 'Importar nomes dos IDs';
  }
  $('db-remove').onclick = () => {
    if (busy || !discard()) return;
    dropResources();
    refresh();
    status('Recursos removidos da sessão.');
  };
  $('graphics').onchange = async (e) => {
    if (busy || !discard()) return;
    const files = Array.from(e.target.files);
    e.target.value = '';
    if (!files.length) return;
    busy = true;
    refresh();
    let bad = 0;
    try {
      for (const f of files) {
        if (f.size > 24 * 1024 * 1024 || !/[.]png$/i.test(f.name)) {
          bad++;
          continue;
        }
        const url = URL.createObjectURL(f),
          image = new Image(),
          key = f.name.slice(0, -4);
        try {
          image.src = url;
          await image.decode();
          const w = image.naturalWidth,
            h = image.naturalHeight;
          if (!w || !h || (key === 'IconSet' ? w % 16 || h % (w / 16) : w !== h * 2 || w % 4)) throw Error();
          if (sheets.has(key)) URL.revokeObjectURL(sheets.get(key).url);
          sheets.set(key, { url, w, h });
        } catch {
          URL.revokeObjectURL(url);
          bad++;
        }
      }
      $('graphics-count').textContent = sheets.size + ' imagem(ns) na sessão · ' + bad + ' ignorada(s)';
    } finally {
      busy = false;
      refresh();
    }
  };
  $('demo').onclick = async () => {
    const data = {
      party: {
        _gold: 2450,
        _items: { 1: 3, 2: 8, 3: 1 },
        _weapons: { 1: 1 },
        _armors: { 1: 1 },
        _actors: [1, 2, 3],
      },
      actors: {
        _data: [
          null,
          ...['Lumi', 'Nilo', 'Íris'].map((name, i) => ({
            _name: name,
            _nickname: ['Cartógrafa', 'Bardo', 'Curandeira'][i],
            _profile: 'Explorando a ilha das estrelas.',
            _classId: i + 1,
            _level: 12 - i,
            _hp: 164 - i * 15,
            _mp: 53 + i * 9,
            _tp: 0,
            _paramPlus: [0, 1, 2, 0, 0, 0, 1, 0],
            _exp: { [i + 1]: 240 + i * 100 },
            _skills: [i + 1],
          })),
        ],
      },
      switches: { _data: [null, true, false, true] },
      variables: { _data: [null, 3, 7, 'Porto Lunar', 32, 'Vale Verde', true, false] },
    };
    if (await load(new File([JSON.stringify(data)], 'Exemplo_Lunaria.json'))) {
      dropResources();

      db = {
        Itens: { 1: 'Poção de cura', 2: 'Cristal da lua', 3: 'Mapa da ilha' },
        'Armas (jogo)': { 1: 'Cajado de luz' },
        Equipamentos: { 1: 'Manto da brisa' },
        Habilidades: { 1: 'Orientação', 2: 'Canção', 3: 'Cura' },
        Variáveis: {
          1: 'Dias',
          2: 'Cristais encontrados',
          3: 'Destino',
          4: 'Sementes colhidas',
          5: 'Região',
          6: 'Festival ativo',
          7: 'Ponte liberada',
        },
        Interruptores: { 1: 'Portão aberto', 2: 'Farol aceso', 3: 'Mapa recebido' },
      };
      $('save-db-name').textContent = 'Banco de exemplo';
      refresh();
      status('Exemplo fictício para explorar a oficina. Não use este arquivo em um jogo.');return true;
    }
  };
  function setupList(changes) {
    const inventory = !!inv[section],
      diff = section === 'diff';
    $('diff-tools').hidden = !diff;
    $('inv-tools').hidden = !inventory;
    $('only-edits').hidden = diff;
    const source = db[cats[section]];
    $('catalog-wrap').hidden = !inventory || !source;
    if (inventory && source) {
      const pick = $('catalog');
      if (index.catalog !== section || pick.dataset.section !== section) {
        pick.replaceChildren(new Option('Escolha um item pelo nome', ''));
        for (const [id, label] of Object.entries(source))
          if (label && Number(id) > 0) pick.add(new Option('#' + id + ' · ' + label, id));
        index.catalog = section;
        pick.dataset.section = section;
      }
    }
    return (index.changed ??= new Set(changes.map((d) => d.path)));
  }
  function restoreField(row) {
    if (!a || busy || comparing) return;
    commit([{ p: row.parts, v: row.before }]);
    refresh();
    status('Campo restaurado.');
  }

  function change(p, v) {
    commit([{ p, v }]);
  }
  function setGold(value) {
    if (!a || busy) return;
    try {
      if (typeof a.data.party?._gold !== 'number') throw Error('Saldo não reconhecido.');
      change(['party', '_gold'], num(value));
      refresh();
      status('Saldo alterado. Exporte uma cópia para salvar.');
    } catch (e) {
      status(e.message);
    }
  }
  function setInventory(key, id, n, check = true) {
    const target = a.data.party?.[key];
    if (target && own(target, String(id)) && typeof target[String(id)] !== 'number')
      throw Error('Quantidade não numérica. Registro preservado.');
    if (!target || typeof target !== 'object' || Array.isArray(target))
      throw Error('Categoria inexistente no save.');
    const cat = cats[Object.keys(inv).find((k) => inv[k] === key)];
    if (check && n > 0 && !own(target, String(id))) checkID(cat, id);
    change(['party', key, String(id)], n === 0 ? undefined : n);
  }
  function metric(label, value, sub, target, cls = '') {
    const e = el(target ? 'button' : 'div', undefined, 'sl-metric ' + cls);
    e.append(el('span', label), el('strong', String(value)), el('small', sub));
    if (target) {
      e.prepend(sprite(target));
      e.type = 'button';
      e.onclick = () => select(target);
    }
    return e;
  }
  function overview(r, ac) {
    showParty(ac);
    const count = (k) => r.filter((x) => x.cat === cats[k]).length;
    const g = $('sl-overview-grid');
    g.replaceChildren(
      metric('Dinheiro', fmt(a.data.party?._gold), 'Editar saldo →', 'money', 'gold'),
      metric('Personagens', ac.length, 'Editar atributos →', 'actors'),
      metric('Itens', count('items'), 'Tipos no inventário →', 'items'),
      metric('Armas do jogo', count('weapons'), 'Tipos no inventário →', 'weapons'),
      metric('Equipamentos', count('armor'), 'Tipos no inventário →', 'armor'),
      metric('Habilidades', count('skills'), 'Habilidades aprendidas →', 'skills'),
      metric('Variáveis', count('variables'), 'Campos reconhecidos →', 'variables'),
      metric('Interruptores', count('switches'), 'Estados reconhecidos →', 'switches'),
      metric('Campos reconhecidos', r.length, 'Explorar dados →', 'advanced'),
    );
  }
  function money() {
    const gold = a.data.party?._gold,
      valid = typeof gold === 'number' && Number.isSafeInteger(gold) && gold >= 0;
    $('save-gold').textContent = fmt(gold);
    $('sl-gold-original').textContent = 'Saldo original: ' + fmt(original.party?._gold);
    $('sl-gold-input').value = valid ? gold : '';
    for (const e of $('sl-money').querySelectorAll('input,button')) e.disabled = busy || !valid;
  }
  function field(group, label, p, min) {
    const old = C.get(a.data, p);
    if (typeof old !== 'string' && typeof old !== 'number') return;
    group.push({ label, p, min, old });
  }
  let actorLimit33=72;
  function filterActors33(){
    if(!a||section!=='actors')return;
    actorLimit33=72;renderActors(getIndex().ac,true)
  }
  $('findActor33').oninput=filterActors33;
  $('orderActor33').onchange=$('onlyTeam33').onchange=filterActors33;
  $('clearActor33').onclick=()=>{$('findActor33').value='';$('orderActor33').value='id';$('onlyTeam33').checked=false;filterActors33()};
  $('compareActor33').onclick=()=>window.LunaStudio33?.compare(getIndex().ac,actorId);
  function renderActors(ac,listOnly=false) {
    const list = $('sl-actor-list'),
      detail = $('sl-actor-detail');
    list.replaceChildren();
    if(!listOnly)detail.replaceChildren();
    if (!ac.length) {
      detail.append(el('p', 'Nenhum personagem reconhecido neste save.', 'sl-note'));
      return;
    }
    if (!ac.some((x) => x.id === actorId)) actorId = ac[0].id;
    const term=LunaPortraits33.norm($('findActor33').value.trim()),sort=$('orderActor33').value;
    const ap=arrayPath(a.data,['party','_actors']),partyIDs=new Set(ap?C.get(a.data,ap):[]);
    const list33=ac.filter(h=>(!$('onlyTeam33').checked||partyIDs.has(h.id))&&(!term||LunaPortraits33.norm([h.name,h.data._nickname,'#'+h.id,'classe '+h.data._classId,Gallery33.record(h.key)?.tag].join(' ')).includes(term)));
    if(sort!=='id')list33.sort((x,y)=>sort==='az'?alpha32.compare(x.name,y.name):sort==='low'?(x.data._hp??Infinity)-(y.data._hp??Infinity):(y.data[sort]??-1)-(x.data[sort]??-1));
    $('actorCount33').textContent=list33.length+' / '+ac.length;
    if(!list33.length)list.append(el('p','Nenhum resultado. Limpe a busca para voltar.'));
    $('onlyTeam33').disabled=!partyIDs.size;
    $('compareActor33').disabled=ac.length<2;
    let cursor=0;
    function moreActors(){
    const next=cursor===0?actorLimit33:cursor+72;
    for (const actor of list33.slice(cursor,next)) {
      const btn = el('button', undefined, 'sl-actor-button' + (actor.id === actorId ? ' selected' : ''));
      btn.type = 'button';
      btn.setAttribute('aria-pressed', String(actor.id === actorId));
      const info = el('span');
      info.append(
        el('strong', actor.name),
        el('small', 'ID ' + actor.id + ' · Nível ' + (actor.data._level ?? '—')),
      );
      const tag=el('small',Gallery33.record(actor.key)?.tag||'','alias33');tag.dataset.tag33=actor.key;
      info.append(tag);btn.append(avatar(actor), info);
      btn.onclick = () => {
        if (!discard()) return;
        actorId = actor.id;
        renderActors(ac);
      };
      list.append(btn);
    }
    cursor=actorLimit33=next;
    if(cursor<list33.length){
      const more=el('button','Mostrar mais · '+(list33.length-cursor)+' restantes','lb31');
      more.type='button';more.onclick=()=>{more.remove();moreActors()};list.append(more);
    }}
    moreActors();
    if(listOnly)return;
    const actor = ac.find((x) => x.id === actorId),
      hero = el('div', undefined, 'sl-actor-hero'),
      info = el('div');
    info.append(
      el('h3', actor.name),
      el('p', 'Personagem #' + actor.id + ' · Classe #' + (actor.data._classId ?? '—')),
    );
    const faceButton=el('button',undefined,'actorFace33');
    faceButton.type='button';faceButton.append(avatar(actor));faceButton.setAttribute('aria-label','Escolher retrato de '+actor.name);
    faceButton.onclick=()=>Gallery33.open(actor.key);
    hero.append(faceButton, info);
    const alias=el('small',Gallery33.record(actor.key)?.tag||'','alias33');alias.dataset.tag33=actor.key;info.append(alias);
    const badges = el('div', undefined, 'stat-strip');
    for (const [key, title] of [
      ['_level', 'Nível'],
      ['_hp', 'HP'],
      ['_mp', 'MP'],
      ['_tp', 'TP'],
    ]) {
      if (typeof actor.data[key] === 'number') badges.append(el('span', title + ' ' + fmt(actor.data[key])));
    }
    info.append(badges);
    detail.append(hero, facePicker(actor));
    if(actor.data._nickname)info.append(el('small',actor.data._nickname,'alias33'));
    const identity = [],
      stats = [],
      exp = [],
      params = [];
    for (const [k, l] of [
      ['_name', 'Nome'],
      ['_nickname', 'Apelido'],
      ['_profile', 'Descrição'],
    ])
      field(identity, l, actor.p.concat(k));
    for (const [k, l, m] of [
      ['_level', 'Nível', 1],
      ['_hp', 'HP atual', 0],
      ['_mp', 'MP atual', 0],
      ['_tp', 'TP atual', 0],
    ])
      field(stats, l, actor.p.concat(k), m);
    for (const k of Object.keys(actor.data._exp || {}))
      if (/^\d+$/.test(k)) field(exp, 'EXP · classe ' + k, actor.p.concat('_exp', k), 0);
    const pp = arrayPath(a.data, actor.p.concat('_paramPlus'));
    if (pp)
      for (const [i, l] of [
        'HP máximo',
        'MP máximo',
        'Ataque',
        'Defesa',
        'Ataque mágico',
        'Defesa mágica',
        'Agilidade',
        'Sorte',
      ].entries())
        field(params, l, pp.concat(String(i)), -Number.MAX_SAFE_INTEGER);
    const form = el('form'),
      inputs = [],
      groups = [];
    for (const [name, fields, description] of [
      ['Identidade', identity, ''],
      ['Atributos atuais', stats, ''],
      ['Experiência', exp, ''],
      [
        'Bônus permanentes de atributos',
        params,
        'Valores adicionais armazenados no save, não os atributos totais calculados pelo jogo.',
      ],
    ]) {
      if (!fields.length) continue;
      const box = el('div', undefined, 'sl-field-group');
      box.append(el('h3', name));
      if (description) box.append(el('p', description, 'sl-list-caption'));
      const grid = el('div', undefined, 'sl-field-grid');
      for (const f of fields) {
        const l = el('label', f.label),
          input = el(
            f.label === 'Descrição' || (typeof f.old === 'string' && /[\r\n]/.test(f.old))
              ? 'textarea'
              : 'input',
          );
        if (input.tagName === 'INPUT') input.type = typeof f.old === 'number' ? 'number' : 'text';
        input.value = f.old;
        const before = C.get(original, f.p);
        if (before !== f.old) {
          l.classList.add('touched');
          l.append(el('small', 'Anterior · ' + show(before)));
        }
        input.setAttribute('aria-label', f.label);
        if (input.type === 'number') {
          input.step = '1';
          input.min = String(f.min ?? 0);
          input.max = String(Number.MAX_SAFE_INTEGER);
          input.required = true;
        }
        l.append(input);
        grid.append(l);
        inputs.push({ f, input });
      }
      box.append(grid);
      form.append(box);
      groups.push({ box, name });
    }
    if (!inputs.length) {
      detail.append(el('p', 'Nenhum atributo editável reconhecido.', 'sl-note'));
      return;
    }
    const actions = el('div', undefined, 'sl-actor-save'),
      btn = el('button', 'Aplicar personagem', 'primary');
    btn.type = 'submit';
    btn.disabled = busy;
    actions.append(el('span', 'As mudanças só são gravadas ao exportar.'), btn);
    const chooser = el('div', undefined, 'tools group-picker');
    function showSection(selection) {
      for (const { box } of groups) box.hidden = !!selection && box !== selection;
      for (const choice of chooser.children)
        choice.setAttribute('aria-pressed', String(choice.targetBox === selection));
    }
    for (const { name, box } of [{ name: 'Tudo', box: null }, ...groups]) {
      const choice = el(
        'button',
        name.replace('Bônus permanentes de atributos', 'Bônus').replace('Atributos atuais', 'Atributos'),
        'quiet',
      );
      choice.type = 'button';
      choice.targetBox = box;
      choice.onclick = () => showSection(box);
      chooser.append(choice);
    }
    form.prepend(chooser);
    showSection(null);
    form.addEventListener('invalid', () => showSection(null), true);
    form.append(actions);
    window.LunaStudio33?.fields(form,inputs,actor,original);
    form.oninput = () => {
      form.dataset.unsaved = 'true';
      actions.firstChild.textContent = 'Aplique antes de mudar de seção ou baixar.';
      actions.classList.add('dirty');
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      if (busy) return;
      try {
        const updates = inputs.map(({ f, input }) => ({
          p: f.p,
          v: typeof f.old === 'number' ? num(input.value, f.min ?? 0) : input.value,
        }));
        commit(
          updates.filter(
            ({ v }, i) => typeof v !== 'string' || v !== String(inputs[i].f.old).replace(/\r\n?/g, '\n'),
          ),
        );
        refresh();
        status(
          'Personagem atualizado. Teste a cópia no jogo; atributos calculados podem ser recalculados pelo motor.',
        );
      } catch (err) {
        status(err.message);
      }
    };
    detail.append(form);
  }
  const selected = new Set(),
    drafts = new Map();
  const kinds = { number: 'Números', string: 'Textos', boolean: 'Sim ou não' };
  const kindOf = (r) => typeof r.value;
  const supported = () => (section==='advanced'&&profile()==='ren') || !!inv[section] || section === 'variables' || section === 'switches';
  let typeFilter = '',
    eligible = [],
    filtered = [],
    visible = [],
    batchSelection = [],
    planned = [],
    previewPage = 0;
  function clearSelection() {
    selected.clear();
    eligible = [];
    filtered = [];
    visible = [];
    typeFilter = '';
    for (const id of ['var-from', 'var-to']) $(id).value = '';
    $('var-named').checked = $('include-catalog').checked = false;
    $('var-order').value = 'type';
  }
  function organize(rows) {
    const inventory = !!inv[section],
      special = section === 'variables' || section === 'switches'||(section==='advanced'&&profile()==='ren');
    $('bulk-tools').hidden = !supported();
    $('types-panel').hidden = !special;
    const labels = db[cats[section]];
    $('pool-options').hidden = !inventory || !labels;
    if (!supported()) return rows;
    if (inventory && labels && $('include-catalog').checked) {
      const items = a.data.party?.[inv[section]];
      if (items && typeof items === 'object' && !Array.isArray(items)) {
        for (const [id, label] of Object.entries(labels)) {
          if (!label || own(items, id) || !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) continue;
          const p = ['party', inv[section], id];
          rows.push({ cat: cats[section], p, id, label, path: C.ptr(p), value: 0, catalog: true });
        }
      }
      rows.sort((x, y) => Number(x.id) - Number(y.id));
    }
    eligible = rows.filter((r) =>
      inventory
        ? Number.isSafeInteger(r.value) && r.value >= 0 && /^[1-9]\d*$/.test(r.id)
        : own(kinds, kindOf(r)),
    );
    const paths = new Set(eligible.map((r) => r.path));
    for (const path of selected) if (!paths.has(path)) selected.delete(path);
    if (special) {
      const tabs = $('type-tabs');
      tabs.replaceChildren();
      const counts = { number: 0, string: 0, boolean: 0 };
      for (const r of eligible) counts[kindOf(r)]++;
      for (const [type, name] of Object.entries({ '': 'Todas', ...kinds })) {
        const button = el('button', name, 'quiet');
        button.type = 'button';
        button.dataset.kind = type;
        button.append(el('b', fmt(type ? counts[type] : eligible.length)));
        button.setAttribute('aria-pressed', String(typeFilter === type));
        button.onclick = () => {
          typeFilter = type;
          page = 0;
          refresh();
        };
        tabs.append(button);
      }
      const from = Number($('var-from').value) || 1,
        to = Number($('var-to').value) || Infinity;
      rows = rows.filter(
        (r) =>
          (!typeFilter || typeFilter === kindOf(r)) &&
          (profile()==='ren'||(r.id >= from &&
          r.id <= to &&
          (!$('var-named').checked || labels?.[r.id]))),
      );
      const order = $('var-order').value;
      const rank = { number: 0, string: 1, boolean: 2 };
      if (order === 'type') rows.sort((a, b) => rank[kindOf(a)] - rank[kindOf(b)] || a.id - b.id);
      if (order === 'name') rows.sort((a, b) => a.label.localeCompare(b.label, 'pt-BR', { numeric: true }));
    }
    return rows;
  }
  function draftStatus() {
    $('bulk-drafts').hidden = !drafts.size;
    $('review-drafts').textContent = 'Revisar valores digitados (' + fmt(drafts.size) + ')';
    $('bulk-edit').disabled = busy || !selected.size || !!drafts.size;
    if (drafts.size)
      $('bulk-info').textContent = 'Revise os campos digitados antes de aplicar uma operação aos selecionados.';
  }
  $('clear-drafts').onclick = () => {
    if (confirm('Descartar os valores digitados?')) {
      drafts.clear();
      refresh();
    }
  };
  $('review-drafts').onclick = () => {
    if (!drafts.size || busy) return;
    batchSelection = [...drafts.values()];
    $('bulk-op').replaceChildren(new Option('Valores individuais', 'draft'));
    $('bulk-title').textContent = 'Revisar valores digitados';
    $('bulk-subtitle').textContent = sections[section][0] + ' · ' + fmt(drafts.size) + ' campo(s)';
    preview();
    dialog.showModal();
    $('bulk-cancel').focus();
  };
  function summarize() {
    if (!supported()) return;
    const marked = filtered.reduce((n, r) => n + Number(selected.has(r.path)), 0);
    const outside = selected.size - marked;
    const complete = visible.length && visible.every((r) => selected.has(r.path));
    $('mark-page').textContent = complete ? 'Desmarcar página' : 'Marcar página';
    $('mark-page').disabled = busy || !visible.length;
    $('mark-all').disabled = busy || !filtered.length || marked === filtered.length;
    $('mark-clear').disabled = busy || !selected.size;
    $('bulk-info').textContent = selected.size
      ? fmt(selected.size) + ' selecionado(s)' + (outside ? ' · ' + fmt(outside) + ' fora do filtro atual' : '')
      : 'Marque linhas para mudar vários valores de uma só vez.';
    draftStatus();
    $('bulk-edit').textContent = 'Alterar em lote' + (selected.size ? ' (' + fmt(selected.size) + ')' : '');
    for (const c of $('save-rows').querySelectorAll('.pick-row')) {
      c.checked = selected.has(c.dataset.path);
      c.closest('tr').classList.toggle('chosen', c.checked);
    }
  }
  $('mark-page').onclick = () => {
    const clear = visible.every((r) => selected.has(r.path));
    for (const r of visible) clear ? selected.delete(r.path) : selected.add(r.path);
    summarize();
  };
  $('mark-all').onclick = () => {
    for (const r of filtered) selected.add(r.path);
    summarize();
  };
  $('mark-clear').onclick = () => {
    selected.clear();
    summarize();
  };
  for (const id of ['include-catalog', 'var-from', 'var-to', 'var-order', 'var-named'])
    $(id).oninput = () => {
      page = 0;
      refresh();
    };
  const dialog = $('bulk-dialog');
  const operations = {
    number: [
      ['set', 'Definir valor'],
      ['add', 'Somar'],
      ['subtract', 'Subtrair'],
    ],
    boolean: [
      ['on', 'Ligar'],
      ['off', 'Desligar'],
      ['invert', 'Inverter'],
    ],
    string: [
      ['replace', 'Localizar e substituir'],
      ['text', 'Definir texto'],
    ],
  };
  const describe = (v) =>
    v === undefined ? 'Ausente' : typeof v === 'boolean' ? (v ? 'Ligado' : 'Desligado') : show(v);
  const previewSize = 30;
  function paintPreview() {
    const total = Math.max(1, Math.ceil(planned.length / previewSize));
    const list = $('bulk-preview');
    list.replaceChildren();
    $('bulk-paging').hidden = total < 2;
    $('preview-number').textContent = previewPage + 1 + ' / ' + total;
    $('preview-prev').disabled = previewPage === 0;
    $('preview-next').disabled = previewPage + 1 >= total;
    if (!planned.length) return;
    const header = el('div', undefined, 'preview-labels');
    header.append(el('span', 'Registro'), el('span', 'Antes'), el('span', 'Depois'));
    list.append(header);
    for (const change of planned.slice(previewPage * previewSize, (previewPage + 1) * previewSize)) {
      const row = el('div', undefined, 'preview-row');
      row.append(
        el('span', '#' + change.id + ' · ' + change.label),
        el('span', describe(change.before)),
        el('strong', change.v === undefined ? 'Remover' : describe(change.v)),
      );
      list.append(row);
    }
    list.scrollTop = 0;
  }
  function preview() {
    previewPage = 0;
    planned = [];
    $('bulk-alert').textContent = '';
    const op = $('bulk-op').value;
    const usesValue = ['set', 'add', 'subtract', 'text', 'replace'].includes(op);
    $('write-box').hidden = !usesValue;
    $('find-box').hidden = op !== 'replace';
    $('write-label').textContent = op === 'replace' ? 'Substituir por' : op === 'text' ? 'Novo texto' : 'Valor';
    $('bulk-value').inputMode = ['set', 'add', 'subtract'].includes(op) ? 'decimal' : 'text';
    $('bulk-detail').textContent =
      op === 'restore'
        ? 'Cada campo volta ao valor do arquivo original.'
        : inv[section]
          ? 'Quantidade zero remove a entrada. Quantidades negativas impedem a aplicação do lote.'
          : 'Confira os campos antes de aplicar. Os tipos de dados serão mantidos.';
    if (usesValue && !$('bulk-value').value && op !== 'replace')
      $('bulk-alert').textContent = 'Informe o valor para ver a prévia.';
    else
      try {
        planned = C.planBatch(
          a.data,
          original,
          batchSelection,
          op,
          $('bulk-value').value,
          $('bulk-find').value,
        );
        if (!planned.length) $('bulk-alert').textContent = 'Nenhuma mudança para aplicar.';
      } catch (e) {
        $('bulk-alert').textContent = e.message;
      }
    const removed = planned.filter((r) => r.v === undefined).length;
    $('bulk-apply').disabled = busy || !planned.length;
    $('bulk-apply').textContent =
      'Aplicar ' + fmt(planned.length) + (planned.length === 1 ? ' alteração' : ' alterações');
    $('bulk-summary').textContent = removed
      ? fmt(removed) + ' remoção(ões) no lote.'
      : 'Desfaça o lote inteiro com Ctrl+Z.';
    paintPreview();
  }
  $('preview-prev').onclick = () => {
    previewPage--;
    paintPreview();
  };
  $('preview-next').onclick = () => {
    previewPage++;
    paintPreview();
  };
  $('bulk-edit').onclick = () => {
    if (busy || !a) return;
    batchSelection = eligible.filter((r) => selected.has(r.path));
    if (!batchSelection.length) return;
    const types = new Set(batchSelection.map(kindOf)),
      op = $('bulk-op');
    op.replaceChildren();
    if (types.size === 1)
      for (const [key, label] of operations[kindOf(batchSelection[0])]) op.add(new Option(label, key));
    op.add(new Option('Restaurar originais', 'restore'));
    $('bulk-subtitle').textContent =
      sections[section][0] + ' · ' + fmt(batchSelection.length) + ' selecionado(s)';
    $('bulk-title').textContent = types.size === 1 ? 'Alterar em lote' : 'Tipos diferentes na seleção';
    $('bulk-value').value = $('bulk-find').value = '';
    preview();
    if (types.size > 1)
      $('bulk-detail').textContent =
        'Para definir um novo valor, selecione só um tipo. É possível restaurar todos os tipos juntos.';
    dialog.showModal();
    (types.size === 1 ? op : $('bulk-cancel')).focus();
  };
  $('bulk-cancel').onclick = () => dialog.close();
  $('bulk-op').onchange = () => {
    $('bulk-value').value = '';
    preview();
  };
  $('bulk-value').oninput = $('bulk-find').oninput = preview;
  $('bulk-form').onsubmit = (e) => {
    e.preventDefault();
    if (busy || !planned.length || !dialog.open) return;
    try {
      const count = planned.length;
      if (planned.some((x) => !Object.is(C.get(a.data, x.p), x.before)))
        throw Error('Os valores mudaram. Reabra a seleção.');
      commit(planned);
      drafts.clear();
      selected.clear();
      dialog.close();
      refresh();
      status(fmt(count) + ' alterações aplicadas. Desfazer reverte o lote inteiro.');
    } catch (err) {
      $('bulk-alert').textContent = err.message;
    }
  };
  dialog.addEventListener('close', () => {
    planned = [];
    batchSelection = [];
    $('bulk-preview').replaceChildren();
  });

  function inlineEditor(row) {
    const cell = el('td'),
      v = row.value;
    if (v === null || v === undefined || typeof v === 'object' || busy) return cell;
    const form = el('form', undefined, 'sl-table-edit'),
      input = el(
        typeof v === 'boolean' ? 'select' : typeof v === 'string' && /[\n\r]/.test(v) ? 'textarea' : 'input',
      );
    if (typeof v === 'boolean') {
      for (const [s, l] of [
        ['true', 'Ligado'],
        ['false', 'Desligado'],
      ]) {
        const o = el('option', l);
        o.value = s;
        input.append(o);
      }
    } else if (input.tagName === 'INPUT') {
      input.type = typeof v === 'number' ? 'number' : 'text';
      if (input.type === 'number') input.step = 'any';
    }
    input.value = String(v);
    input.setAttribute('aria-label', 'Valor de ' + row.label + ' ' + row.id);
    const btn = el('button', 'Aplicar', 'quiet');
    btn.type = 'submit';
    if (typeof v === 'number' && supported()) {
      for (const sign of [-1, 1]) {
        const step = el('button', sign < 0 ? '−' : '+', 'quiet n-step');
        step.type = 'button';
        step.title = (sign < 0 ? 'Diminuir' : 'Aumentar') + ' um';
        step.setAttribute('aria-label', step.title + ' · ' + row.label);
        step.onclick = () => {
          const value = input.valueAsNumber + sign;
          if (
            Number.isFinite(value) &&
            Math.abs(value) <= Number.MAX_SAFE_INTEGER &&
            (!inv[section] || value >= 0)
          ) {
            input.value = String(value);
            input.dispatchEvent(new Event('input'));
          }
        };
        if (sign < 0) form.append(step, input);
        else form.append(step);
      }
    } else form.append(input);
    if (supported()) {
      btn.textContent = 'Alterar';
      if (drafts.has(row.path)) {
        input.value = drafts.get(row.path).draft;
        form.classList.add('editing');
      }
      input.oninput = () => {
        const same = String(v).replace(/\r\n?/g, '\n') === input.value;
        form.classList.toggle('editing', !same);
        if (same) drafts.delete(row.path);
        else drafts.set(row.path, { ...row, draft: input.value });
        if (drafts.size) draftStatus();
        else summarize();
      };
    }
    form.append(btn);
    form.onsubmit = (e) => {
      e.preventDefault();
      if (busy) return;
      try {
        let n;
        if (typeof v === 'number') {
          if (
            !input.value.trim() ||
            !Number.isFinite((n = Number(input.value))) ||
            (Number.isInteger(n) && !Number.isSafeInteger(n))
          )
            throw Error('Número inválido.');
        } else n = typeof v === 'boolean' ? input.value === 'true' : input.value;
        if (typeof v === 'string' && n === v.replace(/\r\n?/g, '\n')) return;
        if (inv[section]) {
          setInventory(inv[section], num(row.id, 1), num(n), false);
        } else {
          if (section === 'skills') {
            n = num(n, 1);
            if (n !== v) checkID(cats.skills, n);
          }
          change(row.p, n);
        }
        drafts.delete(row.path);
        refresh();
        status('Valor alterado. Exporte uma cópia para salvar.');
      } catch (err) {
        status(err.message);
      }
    };
    cell.append(form);
    return cell;
  }
  function renderList(r, changes) {
    const modified = setupList(changes),
      diff = section === 'diff',
      advanced = section === 'advanced',
      isInv = !!inv[section];
    $('sl-add-box').hidden = !isInv;
    $('sl-diff-summary').hidden = !diff;
    $('sl-diff-filter').hidden = !diff;
    $('save-report').hidden = !diff;
    $('save-add').disabled = busy || !a.data.party?.[inv[section]];
    let rows;
    if (diff) {
      rows = compareRows();
      const counts = {};
      for (const d of rows) counts[d.kind] = (counts[d.kind] || 0) + 1;
      $('sl-diff-summary').replaceChildren(
        ...['Adicionado', 'Removido', 'Alterado'].map((k, i) =>
          metric(['Adicionados', 'Removidos', 'Alterados'][i], counts[k] || 0, '', null),
        ),
      );
      rows = rows.map((d) => ({ ...d, cat: d.kind, label: d.path, id: '', value: d.after }));
    } else if (advanced) {
      rows = index.advanced || [];
      if (!index.advanced)
        C.walk(a.data, (v, p) => {
          if (p.some((k) => ['@', '@c', '@r', '__proto__', 'constructor', 'prototype'].includes(k))) return;
          rows.push({ cat: 'Campo', p, path: C.ptr(p), id: p.at(-1), label: p.at(-1), value: v });
        });
      index.advanced = rows;
      const owner=peopleKey33&&index.people33?.find(h=>h.key===peopleKey33);
      if(owner)rows=rows.filter(row=>owner.refs.has(a.encode?row.p[0]:JSON.stringify(row.p)));
      if(flat()&&filter22)rows=rows.filter(row=>tabs22[filter22][1].test(row.path));
    } else rows = r.filter((x) => x.cat === cats[section]);
    rows = organize(rows);
    const normal = (t) =>
      String(t)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const q = normal($('save-search').value.trim()),
      filter = $('save-category').value;
    if (!diff && $('modified').checked) rows = rows.filter((x) => modified.has(x.path));
    if (isInv) {
      const sort = $('inv-sort').value;
      if (sort !== 'id')
        rows.sort((x, y) =>
          sort === 'az'
            ? alpha32.compare(x.label,y.label)
            : sort === 'desc'
              ? y.value - x.value
              : x.value - y.value,
        );
    }
    rows = rows.filter(
      (x) =>
        (!diff || !filter || x.cat === filter) &&
        (!q ||
          (/^#\d+$/.test(q)
            ? String(x.id) === q.slice(1)
            : searchRow32(x,normal).includes(q))),
    );
    $('save-diffs').textContent =
      (diff ? (comparing ? 'Edição → Segundo save' : 'Original → Editado') + ' · ' : '') +
      fmt(rows.length) +
      ' registros encontrados';
    const total = Math.max(1, Math.ceil(rows.length / pageSize));
    page = Math.max(0, Math.min(page, total - 1));
    const head = el('tr');
    const members = new Set(eligible);
    if (supported()) {
      filtered = rows.filter((r) => members.has(r));
      visible = rows.slice(page * pageSize, (page + 1) * pageSize).filter((r) => members.has(r));
      head.append(el('th', '✓', 'pick-head'));
    }
    $('save-rows').closest('table').classList.toggle('grouped', supported());
    $('save-rows')
      .closest('table')
      .classList.toggle('by-type', section === 'variables' || section === 'switches');

    for (const h of diff
      ? ['Alteração', 'Caminho', 'Antes', 'Depois', ...(comparing ? [] : ['Ação'])]
      : advanced
        ? ['Campo', 'Caminho', 'Valor atual', 'Editar']
        : ['ID', 'Nome / descrição', 'Valor atual', 'Editar'])
      head.append(el('th', h));
    $('sl-table-head').replaceChildren(head);
    const tbody = $('save-rows');
    tbody.replaceChildren();
    let priorKind;
    for (const row of rows.slice(page * pageSize, (page + 1) * pageSize)) {
      if (
        (section === 'variables' || section === 'switches') &&
        $('var-order').value === 'type' &&
        priorKind !== kindOf(row)
      ) {
        priorKind = kindOf(row);
        const group = el('tr', undefined, 'type-title'),
          name = el('td', kinds[priorKind]);
        name.colSpan = 5;
        group.dataset.type = priorKind;
        group.append(name);
        tbody.append(group);
      }
      const tr = el('tr');
      if (supported()) {
        const holder = el('td', undefined, 'pick-cell');
        if (members.has(row)) {
          const box = el('input', undefined, 'pick-row');
          box.type = 'checkbox';
          box.dataset.path = row.path;
          box.setAttribute('aria-label', 'Selecionar ' + row.label + ' #' + row.id);
          box.onchange = () => {
            box.checked ? selected.add(row.path) : selected.delete(row.path);
            summarize();
          };
          box.disabled = busy;
          holder.append(box);
        }
        tr.append(holder);
      }
      const vals = diff
        ? [row.kind, row.path, show(row.before), show(row.after)]
        : advanced
          ? [profile()==='ren'?({number:'◆ Número',boolean:'◉ Estado',string:'✎ Texto'})[typeof row.value]:row.label,profile()==='ren'?row.label.slice(6):row.path,show(row.value)]
          : [String(row.id ?? ''), row.label, show(row.value)];
      vals.forEach((s, i) => {
        const td = el('td', s, diff && i === 0 ? 'sl-kind ' + row.kind : '');
        td.title = s;
        if (supported() && i === 2) {
          const chip = el('span', row.catalog ? 'No catálogo' : describe(row.value), 'value-chip');
          chip.dataset.type = kindOf(row);
          td.replaceChildren(chip);
          if (modified.has(row.path))
            td.append(el('small', 'Antes · ' + describe(C.get(original, row.p)), 'value-before'));
        }
        if (supported() && i === 1 && !isInv) {
          td.title = row.path;
          td.append(
            el(
              'small',
              kindOf(row) === 'number' ? 'Número' : kindOf(row) === 'string' ? 'Texto' : 'Sim ou não',
              'field-caption',
            ),
          );
        }
        if (i === 1 && (isInv || section === 'skills')) td.prepend(rowImage(row));
        tr.append(td);
      });
      if (!diff) {
        if (modified.has(row.path)) tr.classList.add('touched');
        tr.append(inlineEditor(row));
      } else if (!comparing) {
        const td = el('td'),
          btn = el('button', 'Restaurar', 'quiet');
        btn.disabled = busy;
        btn.onclick = () => restoreField(row);
        td.append(btn);
        tr.append(td);
      }
      tbody.append(tr);
    }
    if (!rows.length) {
      const tr = el('tr'),
        td = el('td', 'Nenhum registro encontrado.', 'sl-table-empty');
      td.colSpan = head.children.length;
      tr.append(td);
      tbody.append(tr);
    }
    if (supported()) summarize();
    $('save-page').textContent = `Página ${page + 1} de ${total}`;
    $('save-prev').disabled = page === 0;
    $('save-next').disabled = page + 1 >= total;
  }
  function refresh() {
    layout22();refreshHistory();
    const [title,desc]=section==='advanced'&&flat()?[profile()==='ren'?'Variáveis da história':'Explorar campos','Pesquise pelo nome ou valor. Os filtros são sugestões pelo nome do campo.']:sections[section];
    $('sl-section-kicker').textContent = 'SAVE LAB / ' + title.toUpperCase();
    $('sl-section-title').textContent = title;
    $('sl-section-desc').textContent = desc;
    for (const btn of $('save-nav').querySelectorAll('button')) {
      const sel = btn.dataset.view === section;
      btn.classList.toggle('selected', sel);
      if (sel) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    }
    for (const id of ['save-export', 'save-backup', 'save-reset', 'save-report']) $(id).disabled = !a || busy;
    $('sl-content').hidden = !a;
    $('sl-empty').hidden = !!a;
    if (!a) return;
    const { changes, r, ac } = getIndex();
    setupRoster33(ac);
    $('people33').hidden=section!=='advanced'||!index.people33.length||!!ac.length;
    for(const btn of $('flatList33').children)btn.setAttribute('aria-pressed',String(peopleKey33===btn.dataset.person33));
    globalThis.LunaPanel32?.saved({changes:changes.length,actors:index.people33.length,format:a.codec});
    $('save-metrics').textContent = `${a.name} · ${a.codec.toUpperCase()} · ${flat()?(profile()==="ren"?Object.keys(a.data).length:index.advanced?.length??"—"):r.length} campos reconhecidos`;
    $('sl-dirty').textContent = changes.length===1 ? "1 alteração local" : changes.length ? `${changes.length} alterações locais` : 'Sem alterações';
    if(!index.counts32){index.counts32=new Map();for(const row of r)index.counts32.set(row.cat,(index.counts32.get(row.cat)||0)+1)}
    for (const e of $('save-nav').querySelectorAll('[data-count]'))
      e.textContent =
        e.dataset.count === 'actors' ? ac.length : (index.counts32.get(cats[e.dataset.count])||0);
    for (const s of ['overview', 'money', 'actors', 'list'])
      $('sl-' + s).hidden = s !== (['overview', 'money', 'actors'].includes(section) ? section : 'list');
    if (section === 'overview') overview(r, ac);
    else if (section === 'money') money();
    else if (section === 'actors') renderActors(ac);
    else renderList(r, changes);
  }
  async function load(file, second = false) {
    if (!file || busy || !discard()) return;
    if (file.size > 64 * 1024 * 1024) {
      status('Arquivo excede 64 MB');
      return;
    }
    if (
      !second &&
      a &&
      getIndex().changes.length &&
      !confirm('Abrir outro save e descartar as alterações locais?')
    )
      return;
    busy = true;
    refresh();
    status('Lendo save localmente…');
    try {
      const bytes = new Uint8Array(await file.arrayBuffer()),
        d = await C.decode(bytes, file.name);
      d.name = file.name;
      if (second) {
        if (!a) throw Error('Abra primeiro o save principal.');
        b = d;
        comparing = true;
        if (index) delete index.pair;
        $('save-b-name').textContent = b.name;
        $('save-b-meta').textContent = b.codec.toUpperCase() + ' · comparação A → B';
        select('diff');
      } else {
        if (a) dropResources();
        filter22=0;actorLimit33=72;peopleKey33='';$('findActor33').value='';$('orderActor33').value='id';$('onlyTeam33').checked=false;
        back = [];
        forward = [];
        revision = serial = lastExport = 0;
        index = null;
        comparing = false;
        a = d;
        raw = bytes;
        original = structuredClone(d.data);
        b = null;
        actorId = null;
        $('save-a-name').textContent = a.name;
        $('save-a-meta').textContent = a.codec.toUpperCase() + ' · ' + fmt(bytes.length) + ' bytes';
        $('save-b-name').textContent = 'Adicionar segundo save';
        $('save-b-meta').textContent = 'Opcional · mesmo jogo';
        select('overview');
      }
      status(
        second
          ? 'Comparação A → B. Compare saves do mesmo jogo e versão.'
          : 'Save aberto localmente. Nenhum dado enviado.',
      );
      return true;
    } catch (e) {
      status(e.message);
    } finally {
      busy = false;
      refresh();
    }
  }
  $('save-a').onchange = (e) => {
    load(e.target.files[0]);
    e.target.value = '';
  };
  $('save-b').onchange = (e) => {
    load(e.target.files[0], true);
    e.target.value = '';
  };
  for (const btn of $('save-nav').querySelectorAll('button')) btn.onclick = () => select(btn.dataset.view);
  for (const id of ['save-search', 'save-category'])
    $(id).oninput = () => {
      page = 0;
      refresh();
    };
  window.LunaSave32={
    size(n){if(![30,60,120].includes(n))return;pageSize=n;page=0;if(a)refresh()},
    go(n){if(!a||busy)return;page=Math.max(0,n);refresh()},
    stats:()=>({page,size:pageSize,loaded:!!a})
  };
  $('save-prev').onclick = () => {
    page--;
    refresh();
  };
  $('save-next').onclick = () => {
    page++;
    refresh();
  };
  $('sl-money-form').onsubmit = (e) => {
    e.preventDefault();
    setGold($('sl-gold-input').value);
  };
  for (const btn of $('sl-money').querySelectorAll('[data-gold]'))
    btn.onclick = () =>
      setGold(
        btn.dataset.gold === 'original' ? original.party?._gold : a.data.party._gold + Number(btn.dataset.gold),
      );
  $('sl-add-form').onsubmit = (e) => {
    e.preventDefault();
    if (!a || busy || !inv[section]) return;
    try {
      const id = num($('save-add-id').value, 1);
      const path = C.ptr(['party', inv[section], String(id)]);
      if (drafts.has(path)) throw Error('Aplique ou descarte o valor já digitado para este item.');
      setInventory(inv[section], id, num($('save-add-count').value));
      refresh();
      status('Quantidade definida.');
    } catch (err) {
      status(err.message);
    }
  };
  $('save-reset').onclick = () => {
    if (!a || busy || !discard()) return;
    if (confirm('Descartar todas as alterações locais?')) {
      commit(getIndex().changes.map((d) => ({ p: d.parts, v: d.before })));
      refresh();
      status('Edição restaurada.');
    }
  };
  $('save-backup').onclick = () => {
    if (a && !busy) dl(raw, a.name + '.backup');
  };
  $('save-export').onclick = async () => {
    if (!a || busy) return;
    if (drafts.size) {
      status('Aplique ou descarte os valores digitados antes de exportar.');
      $('review-drafts').click();
      return;
    }
    if (pending()) {
      const btn = $('sl-actor-detail').querySelector('button[type=submit]');
      btn.scrollIntoView({ block: 'center' });
      btn.focus();
      status('Aplique as mudanças do personagem antes de baixar.');
      return;
    }
    busy = true;
    refresh();
    try {
      if(a.signed&&getIndex().changes.length&&!confirm('Esta cópia perderá a validade da assinatura Ren’Py e poderá ser recusada pelo jogo. Exportar mesmo assim?'))return;
      const bytes = a.encode?await a.encode(a.data):await C.encode(a.data, a.codec),
        check = await C.decode(bytes, a.name);
      if (C.diff(a.data, check.data).length) throw Error('Validação de reconstrução falhou.');
      dl(bytes, a.name);
      lastExport = revision;
      status('Save exportado e relido com sucesso. Original intacto; teste a cópia no jogo.');
    } catch (e) {
      status(e.message);
    } finally {
      busy = false;
      refresh();
    }
  };
  $('save-report').onclick = () => {
    if (a && !busy) dl(JSON.stringify(compareRows(), null, 2), 'comparacao-saves.json', 'application/json');
  };
  $('save-db').onchange = async (e) => {
    if (busy || !discard()) return;
    busy = true;
    refresh();
    try {
      const next = {},
        nextIcons = {};
      for (const f of e.target.files) {
        const key = f.name.replace(/\.json$/i, ''),
          d = JSON.parse(await f.text());
        if (dbNames[key] && Array.isArray(d))
          nextIcons[dbNames[key]] = Object.fromEntries(
            d
              .filter((x) => x && Number.isSafeInteger(x.id) && Number.isInteger(x.iconIndex))
              .map((x) => [x.id, x.iconIndex]),
          );
        if (dbNames[key] && Array.isArray(d))
          next[dbNames[key]] = Object.fromEntries(
            d
              .filter((x) => x && Number.isSafeInteger(x.id) && typeof x.name === 'string')
              .map((x) => [x.id, x.name]),
          );
        else if (key === 'System')
          for (const [k, cat] of [
            ['variables', 'Variáveis'],
            ['switches', 'Interruptores'],
          ])
            if (Array.isArray(d[k]))
              next[cat] = Object.fromEntries(
                d[k].map((v, i) => [i, v]).filter((x) => typeof x[1] === 'string'),
              );
      }
      if (!Object.keys(next).length) throw Error('Nenhum arquivo de banco reconhecido.');
      db = { ...db, ...next };
      icons = { ...icons, ...nextIcons };
      index = null;
      $('save-db-name').textContent = Object.keys(db).length + ' categorias importadas';
      refresh();
      status('Banco carregado: ' + Object.keys(db).join(', ') + '. Use arquivos do mesmo jogo.');
    } catch (err) {
      status('Banco inválido: ' + err.message);
    } finally {
      e.target.value = '';
      busy = false;
      refresh();
    }
  };
  const saveDrop = $('save-drop'),
    saveExt = (f) => /\.(?:rpgsave|rmmzsave|sav|save|json|es3|dat|gz|zlib|nson|data)$/iu.test(f.name);
  if (saveDrop) {
    $('save-drop-open').onclick = () => $('save-a').click();
    saveDrop.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      saveDrop.classList.add('over');
    });
    saveDrop.addEventListener('dragleave', (e) => {
      if (!e.relatedTarget || !saveDrop.contains(e.relatedTarget)) saveDrop.classList.remove('over');
    });
    saveDrop.addEventListener('drop', async (e) => {
      e.preventDefault();
      saveDrop.classList.remove('over');
      const files = Array.from(e.dataTransfer?.files || []).filter(saveExt);
      if (!files.length) {
        status('Solte arquivos RPGSAVE, RMMZSAVE, SAV ou SAVE.');
        return;
      }
      if (files.length > 2) {
        status('Solte no máximo dois saves por vez: principal e comparação.');
        return;
      }
      try {
        if (files.length === 2) {
          if (await load(files[0], false)) await load(files[1], true);
        } else await load(files[0], !!a);
      } catch (err) {
        status('Não foi possível importar o save: ' + err.message);
      }
    });
  }
  for (const button of $('save-nav').querySelectorAll('button'))
    button.querySelector('.sl-icon')?.replaceWith(sprite(button.dataset.view));
  const tabs = ['tab-translate', 'tab-reader', 'tab-save'];
  for (const id of tabs)
    $(id).addEventListener('click', () => {
      const s = id === 'tab-save';
      $('save-studio').hidden = !s;
      if (s) {
        $('translation-studio').hidden = true;
        $('reader').hidden = true;
        for (const t of tabs) $(t).classList.toggle('selected', t === id);
      } else $('tab-save').classList.remove('selected');
    });
  refresh();
})();
