const C = CARDS,
  $ = (q, r = document) => r.querySelector(q),
  main = $('main');
let token = sessionStorage.v2teacher || '',
  list,
  code = /^#\d{6}$/.test(location.hash) ? location.hash.slice(1) : '',
  poll,
  rows = [],
  material;
const E = (v) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const button = (a, t, cls = '') => `<button type="button" data-act="${a}" class="${cls}">${t}</button>`;
const opts = (o, v) =>
  Object.entries(o)
    .map(([k, n]) => `<option value="${E(k)}" ${String(v) === k ? 'selected' : ''}>${E(n)}</option>`)
    .join('');
const sel = (id, title, o, v) => `<label>${title}<select id="${id}">${opts(o, v)}</select></label>`;
const field = (id, title, v = '', type = 'text') =>
  `<label>${title}<input type="${type}" id="${id}" value="${E(v)}"></label>`;
const tick = (id, title, v) =>
  `<label><input type="checkbox" id="${id}" ${v ? 'checked' : ''}> ${title}</label>`;
const val = (id) => $('#' + id)?.value.trim(),
  yes = (id) => $('#' + id)?.checked;
const msg = (s) => ($('#message').textContent = s);
const names = {
  draft: '준비 중',
  open: '진행 중',
  closed: '마감',
  hold: '이어 하기 대기',
  revealed: '공개됨',
};
const current = () => list.sessions.find((s) => s.code === code);
async function api(path, b = {}) {
  const r = await fetch(SPARRING_API + '/api/t/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ code, ...b }),
  });
  if (path === 'csv' && r.ok) return r.blob();
  const d = await r.json();
  if (!r.ok) {
    if (r.status === 401) login();
    throw Error(d.error);
  }
  return d;
}
function login() {
  clearInterval(poll);
  sessionStorage.removeItem('v2teacher');
  main.innerHTML = `<form id="login" class="card"><h2>수업 관리</h2>${field('password', '교사 비밀번호', '', 'password')}<button>로그인</button></form>`;
  $('#login').onsubmit = async (e) => {
    e.preventDefault();
    try {
      token = (await api('login', { password: val('password') })).token;
      sessionStorage.v2teacher = token;
      await home();
    } catch (e) {
      msg(e.message);
    }
  };
}
$('#logout').onclick = () => {
  token = '';
  code = '';
  history.replaceState(null, '', location.pathname + location.search);
  login();
};
async function home() {
  clearInterval(poll);
  msg('');
  list = await api('list');
  code = current()?.code || list.sessions[0]?.code || '';
  history.replaceState(null, '', location.pathname + location.search + (code ? '#' + code : ''));
  main.innerHTML = `<section class="row">${button('new', '＋ 차시 만들기')}${button('pause', list.pause === '1' ? 'AI 다시 시작' : 'AI 일시정지', 'secondary')}${button('manage', '기록 관리', 'ghost')}<span>오늘 AI ${list.used} / 1,500회</span></section>
 <div class="card"><h2>내 수업</h2>${list.sessions.length ? sel('session', '수업 묶음 · 차시', Object.fromEntries(list.sessions.map((s) => [s.code, [s.course, s.lesson + '차시', C.modes[s.mode], s.topic, names[s.status]].join('　/　')])), code) : '수업 묶음 이름을 정하고 첫 차시를 만드세요.'}</div><div id="detail"></div>`;
  if (code) {
    $('#session').onchange = () => {
      code = val('session');
      home().catch((e) => msg(e.message));
    };
    await detail();
  }
}
function editor(s = {}) {
  clearInterval(poll);
  const c = s.cfg || {};
  const courses = [...new Set(list.sessions.map((s) => s.course))];
  const prev = list.sessions.filter(
    (l) =>
      l.status === 'hold' &&
      !list.sessions.some((n) => n.root === l.root && n.lesson > l.lesson && n.code !== s.code),
  );
  main.innerHTML = `<div class="card"><h2>${s.code ? '차시 수정' : '차시 만들기'}</h2>
 ${sel('previous', '경기 연결', { '': '새 경기', ...Object.fromEntries(prev.map((x) => [x.code, x.course + ' · ' + x.lesson + '차시 이어서 · ' + x.topic])) }, s.root !== s.code ? prev.find((v) => v.root === s.root)?.code : '')}
 <div class="grid2">${field('course', '수업 묶음 · 학기와 반을 함께 적으세요', s.course || current()?.course)}<datalist id="groups">${courses.map((k) => `<option value="${E(k)}">`).join('')}</datalist>
 ${field('lesson', '차시 (1~8)', s.lesson || 1, 'number')}</div>
 ${sel('mode', '종목', C.modes, s.mode)}${field('topic', '오늘의 논제', s.topic || '')}
 <section id="yellow">${sel('persona', 'AI 성격', C.personas, c.persona)}
 ${tick('practice', '연습 대화문 켜기', c.practice ?? true)}
 <h3>반칙 카드 3~4장</h3><div class="checks">${Object.entries(C.fouls)
   .map(([k, [n]]) =>
     tick(
       k,
       n + (k === 'attack' ? ' (연습 전용)' : ''),
       (c.cards || ['crowd', 'stretch', 'dodge']).includes(k),
     ),
   )
   .join('')}</div></section>
 <section id="question" class="grid2">${sel('chips', '질문 줄기', { 4: '4개', 2: '2개', 0: '없음', auto: '질문 4개마다 줄이기 (4 → 2 → 0)' }, c.chips ?? 4)}
 ${field('limit', '질문 상한 (1~12)', c.limit || 12, 'number')}
 ${sel('judge', '‘서로 안 맞아요’ 판정', { ai: 'AI 즉시 판정 · 교사 수정 가능', teacher: '교사가 직접 확인' }, c.judge)}${tick('fake', '지어낸 근거 허용', c.fake)}</section>
 <section id="sparring">${sel('style', '상대 유형', { A: 'A · 승부형', B: 'B · 질문형', C: 'C · 혼합형' }, c.style || 'C')}
 ${field('rounds', '최대 라운드 (1~3)', c.rounds || 3, 'number')}${tick('zero', '0라운드 낱말 정의', c.zero ?? true)}</section>
 <p class="hint">이어 하기는 같은 수업의 논제·자료·설정을 유지합니다. 7차시에는 내 기록만 열 수 있습니다.</p>
 ${button(s.code ? 'edit' : 'create', '저장하기')} ${button('home', '취소', 'ghost')}</div>`;
  $('#course').setAttribute('list', 'groups');
  const toggle = () => {
    for (const m of ['yellow', 'question', 'sparring'])
      $('#' + m).hidden = val('mode') !== m || !!val('previous');
    $('#topic').disabled = val('mode') === 'records' || !!val('previous');
    $('#mode').disabled = $('#course').disabled = !!val('previous');
  };
  $('#previous').onchange = () => {
    const x = prev.find((x) => x.code === val('previous'));
    if (x)
      for (const k of ['mode', 'topic', 'course', 'lesson'])
        $('#' + k).value = k === 'lesson' ? x.lesson + 1 : x[k];
    toggle();
  };
  $('#mode').onchange = toggle;
  toggle();
  $('#persona').onchange = () => {
    const p = val('persona');
    if (p === 'calm' || p === 'praise')
      for (const k in C.fouls)
        $('#' + k).checked = ['crowd', 'give_in', p === 'calm' ? 'dodge' : 'flatter'].includes(k);
  };
  $('#lesson').onchange = () => {
    if (!s.code && !val('previous')) {
      $('#practice').checked = +val('lesson') === 1;
      $('#fake').checked = +val('lesson') === 4;
      $('#chips').value = +val('lesson') === 4 ? '2' : '4';
    }
  };
}
function review(p) {
  material = p;
  const d = current().mode === 'yellow';
  const active = Object.fromEntries(current().cfg.cards?.map((k) => [k, C.fouls[k][0]]) || []);
  $('#review').innerHTML =
    `<h3>승인 전 확인</h3><p>실존 기관·인물, 지어낸 통계, 반칙 직후의 정답 암시를 확인하세요. 수정한 뒤 승인해야 학생에게 보입니다.</p>` +
    (d
      ? p.lines.map((l, i) => field('line' + i, l.n + ' · ' + l.speaker, l.text)).join('') +
        p.key
          .map(
            (k, i) =>
              '<div class="box">' +
              field('n' + i, '마디 번호', k.n, 'number') +
              sel('key' + i, '반칙', active, k.card) +
              field('why' + i, '해설', k.why) +
              field('block' + i, '반칙에 받아치기 예시', k.block) +
              '</div>',
          )
          .join('')
      : `<label>주장 3~5문장<textarea rows="5" id="claim">${E(p.claim)}</textarea></label>` +
        p.flaws
          .map(
            (f, i) =>
              '<div class="box">' +
              sel('type' + i, '허점 ' + (i + 1), C.flaws, f.type) +
              field('span' + i, '문제 구절 · 원문 그대로', f.span) +
              field('why' + i, '설명', f.why) +
              '</div>',
          )
          .join('')) +
    button('approve', '수정본 승인');
}
async function detail() {
  const s = current(),
    draft = s.status === 'draft',
    open = s.status === 'open',
    gen = s.mode === 'question' || s.cfg.practice;
  $('#detail').innerHTML =
    `<div class="card"><div class="row"><span class="pill">${names[s.status]}</span><b>${E(s.course)} · ${s.lesson}차시　${C.modes[s.mode]}</b> 경기 코드 <code>${code}</code></div><h2>${E(s.topic)}</h2>
 ${s.cfg.persona ? '상대 · ' + C.personas[s.cfg.persona] : ''}
 <div class="row">${draft ? button('editor', '설정 수정', 'ghost') + (gen && s.code === s.root ? button('generate', s.material ? '다시 생성' : '자료 생성', 'secondary') + (s.material ? button('review', '승인본 수정', 'ghost') : '') : '') + field('minutes', '진행 시간 (분)', 100, 'number') + button('open', '차시 열기') : ''}
 ${open && s.mode === 'yellow' ? button('reveal', '옐로카드 전체 공개') : ''}
 ${open && ['sparring', 'question'].includes(s.mode) ? button('hold', '중간 저장 · 다음 차시에 이어서', 'secondary') : ''}
 ${open || s.status === 'revealed' ? button('close', '경기 종료 · 정리 공개', 'danger') : ''}</div><div id="review"></div></div>
 <section id="live"></section>`;
  if (!draft) {
    await dashboard();
    poll = setInterval(() => {
      if (!document.hidden && !$('details[open]', main)) dashboard().catch((e) => msg(e.message));
    }, 5000);
  }
}
function correction(r, i, kind, index) {
  const item = r.data[kind][index],
    pair = kind === 'pairs',
    key = i + '-' + index;
  return (
    '<div class="box">' +
    (pair
      ? `<div class="grid2">${item.texts.map((v) => '<p>' + E(v) + '</p>').join('')}</div>판정 · ${item.yes === null ? '대기' : item.yes ? '모순' : '모순 아님'}　${E(item.why)}<br>${button('yes:' + key, '맞음')} ${button('no:' + key, '아님', 'secondary')}`
      : `${E(r.data.turns[item.index].reply)}<p>학생 · ${C.fouls[item.card][0]}　${E(item.block)}</p>${sel('f' + key, '판정', { 맞힘: '맞힘', 오심: '오심', '이름이 다름': '이름이 다름', '판정 제외': '판정 제외' }, item.result)}${button('flag:' + key, '판정 수정')}`) +
    '</div>'
  );
}
async function dashboard() {
  const d = await api('dashboard');
  if (!$('#live') || d.session.code !== code) return;
  if (d.session.status !== current().status) return home();
  rows = d.rows;
  $('#live').innerHTML =
    `<div class="card"><h2>실시간 보기 · ${rows.length}명</h2><p>모순 확인 대기 ${rows.reduce((n, r) => n + r.data.pairs.filter((x) => x.yes === null).length, 0)}건 · 학생을 펼치면 기록과 판정을 확인할 수 있습니다.</p>` +
    rows
      .map((r, i) => {
        const g = r.data;
        return `<details><summary>${E(r.seat)}　맞힌 카드 ${[...g.notes, ...g.flags].filter((f) => f.result === '맞힘').length}　허점 ${g.found.length}　라운드 ${g.rounds.length}　${'◆'.repeat(r.level)}${'◇'.repeat(5 - r.level)}　<span class="warn">${E(r.warning || '')} ${g.pairs.some((p) => p.yes === null) ? '모순 확인 대기' : ''}</span></summary>
 ${button('release:' + i, '학번 연결 해제', 'secondary')} ${button('consent:' + i, r.consent ? '연구 동의 철회' : '연구 동의 기록', 'ghost')}
 ${g.pairs.map((_, j) => correction(r, i, 'pairs', j)).join('')}${g.flags.map((_, j) => correction(r, i, 'flags', j)).join('')}
 ${readable(g)}</details>`;
      })
      .join('') +
    '</div>';
}
async function action(name) {
  const [a, k] = name.split(':'),
    [i, j] = (k || '').split('-'),
    r = rows[i];
  switch (a) {
    case 'new':
      return editor();
    case 'editor':
      return editor(current());
    case 'edit':
    case 'create': {
      const cfg = {
        practice: yes('practice'),
        persona: val('persona'),
        cards: Object.keys(C.fouls).filter(yes),
        fake: yes('fake'),
        chips: val('chips') === 'auto' ? 'auto' : +val('chips'),
        limit: +val('limit'),
        judge: val('judge'),
        style: val('style'),
        rounds: +val('rounds'),
        zero: yes('zero'),
      };
      code = (
        await api(a, {
          course: val('course'),
          topic: val('mode') === 'records' ? '내 기록' : val('topic'),
          mode: val('mode'),
          lesson: +val('lesson'),
          previous: val('previous'),
          cfg,
        })
      ).code;
      break;
    }
    case 'review':
      return review(current().material);
    case 'generate':
      return review(await api('generate'));
    case 'approve': {
      const m = material;
      if (m.lines) {
        m.lines.forEach((l, i) => (l.text = val('line' + i)));
        m.key = m.key.map((_, i) => ({
          n: +val('n' + i),
          card: val('key' + i),
          why: val('why' + i),
          block: val('block' + i),
        }));
      } else {
        m.claim = val('claim');
        m.flaws = m.flaws.map((f, i) => ({
          id: f.id,
          type: val('type' + i),
          span: val('span' + i),
          why: val('why' + i),
        }));
      }
      await api('approve', { material: m });
      break;
    }
    case 'open':
      await api(a, { minutes: +val('minutes') });
      break;
    case 'pause':
      await api(a, { pause: list.pause !== '1' });
      break;
    case 'reveal':
    case 'hold':
    case 'close':
      if (
        !confirm(
          a === 'hold'
            ? '현재까지 저장하고 이어 하기 대기 상태로 바꿀까요?'
            : a === 'close'
              ? '경기를 마감하고 정리를 공개할까요? 이후에는 이어갈 수 없습니다.'
              : '전체 학생에게 공개하고 카드 제출을 마칠까요?',
        )
      )
        return;
      await api(a);
      break;
    case 'consent':
    case 'release':
      if (
        !confirm(
          r.seat +
            ' · ' +
            (a === 'release' ? '이 수업의 기존 기기 연결을 해제할까요?' : '연구 동의 기록을 변경할까요?'),
        )
      )
        return;
      await api(a, { seat: r.seat, consent: !r.consent });
      break;
    case 'yes':
    case 'no':
    case 'flag': {
      const why = prompt('판정 이유를 적어 주세요.', '교사 확인');
      if (why === null) return;
      await api('correct', {
        seat: r.seat,
        kind: a === 'flag' ? 'flags' : 'pairs',
        index: +j,
        value: a === 'flag' ? val('f' + k) : a === 'yes',
        version: r.version,
        why,
      });
      break;
    }
    case 'manage':
      clearInterval(poll);
      main.innerHTML = `<section class="card"><h2>기록 관리</h2>${button('csv', '연구 동의 학생 CSV')}<p>전체 수업의 동의한 학생만 포함해요.</p>
 ${list.tokens.map((t) => '<p>' + E(t.model) + ' · 누적 입력 ' + t.input + ' / 출력 ' + t.output + ' 토큰</p>').join('')}
 ${field('date', '자동 삭제일 · 한국 시각 03시', list.date, 'date')}${button('date', '날짜 저장')}
 <hr>${field('confirm', '모든 반의 기록을 삭제하려면 ‘전체 삭제’를 입력하세요.')}${button('delete', '전체 삭제', 'danger')} ${button('home', '돌아가기', 'ghost')}</section>`;
      return;
    case 'csv': {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(await api('csv'));
      link.download = 'sparring.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 2000);
      return;
    }
    case 'date':
      await api(a, { date: val('date') });
      break;
    case 'delete':
      if (!confirm('모든 수업과 활동 기록을 삭제할까요? 복구할 수 없습니다.')) return;
      await api(a, { confirm: val('confirm') });
      break;
  }
  await home();
}
main.onclick = async (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  b.disabled = true;
  msg('');
  try {
    await action(b.dataset.act);
  } catch (err) {
    msg(err.message);
  } finally {
    b.disabled = false;
  }
};
if (token) home().catch((e) => msg(e.message));
else login();

function readable(g) {
  const p = (label, text) => '<p><strong>' + E(label) + '</strong>　' + E(text) + '</p>';
  const h = { first: '첫 차시', start: '경기 전', end: '경기 후', last: '마지막 차시' };
  return (
    (g.goal ? p('내가 고른 목표', C.goals[g.goal - 1]) : '') +
    Object.entries(g.temps)
      .map(([k, v]) => p(h[k] + ' 믿음', v))
      .join('') +
    g.notes.map((n) => p(n.n + '번 · ' + n.result, n.why + ' / ' + n.block)).join('') +
    g.turns
      .map(
        (t, i) =>
          '<div class="box">' +
          p('학생', t.text) +
          p('AI', t.reply) +
          p('활동', t.used?.map((k) => C.fouls[k][0]).join(' · ') || t.conceded?.join(' · ') || '—') +
          '</div>',
      )
      .join('') +
    (g.defs || []).map((v, i) => p(g.words[i], v + ' → ' + (g.changed?.[i] || v))).join('') +
    g.rounds
      .map(
        (r, j) =>
          '<div class="box">' +
          p(j + 1 + '라운드', r.stance) +
          r.reasons.map((v) => p('근거', v)).join('') +
          r.counters
            .map(
              (v, i) =>
                p(C.types[v.type], v.text) +
                p(
                  '학생',
                  r.marks?.[i]?.choice === 'stuck' ? '아직 모르겠어요' : r.marks?.[i]?.reason || '응답 전',
                ) +
                p('AI', r.replies?.[i] || '—'),
            )
            .join('') +
          '</div>',
      )
      .join('') +
    (g.note ? p('소감', g.note) : '')
  );
}
