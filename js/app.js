/* ==========================================================
   سُلوك برو — منطق التطبيق
   ========================================================== */
'use strict';

/* ---------------- Utilities ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s ?? '').trim().replace(/\s+/g, ' ');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const icon = (id, cls = '') => `<svg class="${cls}"><use href="#${id}"/></svg>`;
const AR_ORD = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس'];
const DAY = 864e5;

const LS = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem('sp_' + k)); return v ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('sp_' + k, JSON.stringify(v)); } catch (e) { toast('تعذّر الحفظ: مساحة المتصفح ممتلئة', true); } }
};

const DEFAULT_SETTINGS = { region: '', edu: '', school: '', year: '', principal: '', vice: '', counselor: '', hijriAdj: 0, base: BASE_SCORE };
const S = {
  students: LS.get('students', []),
  viol: LS.get('viol', []),
  att: LS.get('att', []),
  pos: LS.get('pos', []),
  settings: Object.assign({}, DEFAULT_SETTINGS, LS.get('settings', {})),
  logo: LS.get('logo', '')
};
const persist = (...keys) => { keys.forEach(k => LS.set(k, S[k])); refreshCounts(); };

/* ---------------- Hijri dates ---------------- */
function hijri(ts = Date.now(), opts = { day: 'numeric', month: 'long', year: 'numeric' }) {
  const d = new Date(ts + (+S.settings.hijriAdj || 0) * DAY);
  try { return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', opts).format(d); }
  catch { return d.toLocaleDateString('ar'); }
}
const dayName = ts => new Intl.DateTimeFormat('ar', { weekday: 'long' }).format(new Date(ts));
const greg = ts => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(ts));
const startOfDay = ts => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
function relTime(ts) {
  const m = Math.round((Date.now() - ts) / 6e4);
  if (m < 1) return 'الآن';
  if (m < 60) return `قبل ${m} دقيقة`;
  const h = Math.round(m / 60);
  if (h < 24) return `قبل ${h} ساعة`;
  const d = Math.round(h / 24);
  return d === 1 ? 'أمس' : `قبل ${d} أيام`;
}

/* ---------------- Students helpers ---------------- */
const skey = s => s.id ? 'id:' + s.id : 'n:' + s.name;
const recKey = r => r.sid;
const gradeName = g => GRADES[g] || 'غير محدد';
const hue = name => { let h = 0; for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const initials = name => { const p = norm(name).split(' '); return (p[0]?.[0] || '') + (p.length > 1 ? p[p.length - 1][0] : ''); };
const avatar = (name, cls = '') => `<div class="avatar ${cls}" style="--h:${hue(name)}">${esc(initials(name))}</div>`;
const findStudent = sid => S.students.find(s => skey(s) === sid);
function studentFromRec(r) { return findStudent(r.sid) || { name: r.name, grade: r.grade, section: r.section, phone: r.phone, id: r.stuId }; }

function isCompensated(v) { return S.pos.some(p => p.mode === 'comp' && (p.compFor || []).includes(v.uid)); }
function studentStats(sid) {
  const viol = S.viol.filter(v => v.sid === sid);
  const att = S.att.filter(a => a.sid === sid);
  const pos = S.pos.filter(p => p.sid === sid);
  const deducted = viol.reduce((a, v) => a + v.deduct, 0);
  const open = viol.filter(v => !isCompensated(v));
  const outstanding = open.reduce((a, v) => a + v.deduct, 0);
  const base = +S.settings.base || BASE_SCORE;
  return {
    viol, att, pos, deducted, open, outstanding,
    score: Math.max(0, base - outstanding), base,
    posPts: pos.filter(p => p.mode === 'pos').reduce((a, p) => a + p.points, 0),
    absDays: att.filter(a => a.kind === 'غياب').reduce((a, x) => a + x.days, 0),
    lateDays: att.filter(a => a.kind === 'تأخر').reduce((a, x) => a + x.days, 0)
  };
}
const scoreColor = (score, base) => { const r = score / base; return r >= .9 ? '#14b88a' : r >= .75 ? '#f59e0b' : '#ef4444'; };
function ring(score, base, size = 64, stroke = 7) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, off = c * (1 - Math.min(1, score / base));
  return `<svg viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--line)" stroke-width="${stroke}"/>
  <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${scoreColor(score, base)}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c}" data-off="${off}"/></svg>`;
}
const animateRings = root => requestAnimationFrame(() => setTimeout(() => $$('circle[data-off]', root).forEach(c => c.style.strokeDashoffset = c.dataset.off), 60));

/* ---------------- Toast / modal / fx ---------------- */
function toast(msg, err = false) {
  const t = document.createElement('div');
  t.className = 'toast' + (err ? ' err' : '');
  t.innerHTML = icon(err ? 'i-x' : 'i-check') + `<span>${esc(msg)}</span>`;
  $('#toasts').appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, 2800);
}
function modal(html) { $('#modal-box').innerHTML = html; $('#modal').classList.add('show'); }
function closeModal() { $('#modal').classList.remove('show'); }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
function confirmBox(title, text, onYes, yesLabel = 'تأكيد الحذف') {
  modal(`<h3>${esc(title)}</h3><p>${esc(text)}</p><div class="actions" style="margin:0"><button class="btn btn-danger" id="m-yes">${icon('i-trash')}${esc(yesLabel)}</button><button class="btn btn-ghost" id="m-no">إلغاء</button></div>`);
  $('#m-yes').onclick = () => { closeModal(); onYes(); };
  $('#m-no').onclick = closeModal;
}
function confetti() {
  const colors = ['#14b88a', '#f5d48a', '#d4a853', '#3b82f6', '#ef4444', '#a855f7'];
  for (let i = 0; i < 90; i++) {
    const c = document.createElement('i');
    c.className = 'confetti';
    c.style.cssText = `left:${Math.random() * 100}vw;background:${colors[i % colors.length]};animation-duration:${2 + Math.random() * 2}s;animation-delay:${Math.random() * .4}s;border-radius:${Math.random() > .5 ? '50%' : '2px'}`;
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 4500);
  }
}
function countUp(el, to) {
  const from = +el.dataset.v || 0, t0 = performance.now(), dur = 1200;
  el.dataset.v = to;
  const step = t => { const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 4); el.textContent = Math.round(from + (to - from) * e).toLocaleString('en'); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
document.addEventListener('click', e => {
  const b = e.target.closest('.btn');
  if (!b) return;
  const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height), sp = document.createElement('span');
  sp.className = 'ripple';
  sp.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
  b.appendChild(sp); setTimeout(() => sp.remove(), 600);
});
document.addEventListener('mousemove', e => {
  const k = e.target.closest('.tilt');
  $$('.tilt').forEach(t => { if (t !== k) t.style.transform = ''; });
  if (!k) return;
  const r = k.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
  k.style.transform = `perspective(700px) rotateY(${x * 10}deg) rotateX(${-y * 10}deg) translateY(-4px)`;
});

/* ---------------- Particles ---------------- */
(function particles() {
  const cv = $('#particles'), ctx = cv.getContext('2d');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let W, H, P = [];
  const resize = () => { W = cv.width = innerWidth; H = cv.height = innerHeight; P = Array.from({ length: Math.min(60, Math.floor(W / 28)) }, () => ({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .3, vy: (Math.random() - .5) * .3, r: Math.random() * 1.8 + .6 })); };
  resize(); addEventListener('resize', resize);
  let mx = -999, my = -999;
  addEventListener('mousemove', e => { mx = e.clientX; my = e.clientY; });
  (function loop() {
    ctx.clearRect(0, 0, W, H);
    const dark = document.documentElement.dataset.theme === 'dark';
    const col = dark ? '120,230,190' : '15,123,95';
    P.forEach((p, i) => {
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0 || p.x > W) p.vx *= -1;
      if (p.y < 0 || p.y > H) p.vy *= -1;
      const dm = Math.hypot(p.x - mx, p.y - my);
      if (dm < 120) { p.x += (p.x - mx) / dm; p.y += (p.y - my) / dm; }
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fillStyle = `rgba(${col},.45)`; ctx.fill();
      for (let j = i + 1; j < P.length; j++) {
        const q = P[j], d = Math.hypot(p.x - q.x, p.y - q.y);
        if (d < 130) { ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.strokeStyle = `rgba(${col},${.13 * (1 - d / 130)})`; ctx.stroke(); }
      }
    });
    requestAnimationFrame(loop);
  })();
})();

/* ---------------- Navigation ---------------- */
const VIEW_META = {
  dashboard: ['لوحة التحكم', 'نظرة شاملة على السلوك والمواظبة'],
  violation: ['تسجيل مخالفة سلوكية', 'وفق دليل قواعد السلوك والمواظبة — الإصدار الخامس'],
  attendance: ['المواظبة', 'رصد الغياب والتأخر'],
  positive: ['السلوك المتميز والتعويض', 'تعزيز السلوك الإيجابي وتعويض الدرجات المحسومة'],
  records: ['السجلات والتقارير', 'بحث وتصفية وطباعة وتصدير'],
  students: ['الطلاب', 'ملفات الطلاب والرصيد السلوكي'],
  docs: ['النماذج والمستندات', 'نماذج جاهزة للطباعة'],
  settings: ['الإعدادات والبيانات', 'قاعدة الطلاب وبيانات المدرسة والنسخ الاحتياطي']
};
let currentView = 'dashboard';
function go(view) {
  currentView = view;
  $$('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  $$('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + view));
  $('#page-title').textContent = VIEW_META[view][0];
  $('#page-sub').textContent = VIEW_META[view][1];
  document.body.classList.remove('nav-open');
  scrollTo({ top: 0, behavior: 'smooth' });
  if (view === 'records' && !$('#f-grade').value) fillSecFilter($('#f-grade'), $('#f-sec'));
  if (view === 'students' && !$('#s-grade').value) fillSecFilter($('#s-grade'), $('#s-sec'));
  ({ dashboard: renderDashboard, records: renderRecords, students: renderStudents, docs: renderDoc })[view]?.();
}
$$('.nav-btn').forEach(b => b.addEventListener('click', () => go(b.dataset.view)));
document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) go(g.dataset.go); });
$('#menu-toggle').onclick = () => document.body.classList.toggle('nav-open');
document.addEventListener('click', e => { if (document.body.classList.contains('nav-open') && !e.target.closest('.sidebar,#menu-toggle')) document.body.classList.remove('nav-open'); });

/* theme */
function setTheme(t) { document.documentElement.dataset.theme = t; LS.set('theme', t); $('#theme-btn use').setAttribute('href', t === 'dark' ? '#i-sun' : '#i-moon'); }
setTheme(LS.get('theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
$('#theme-btn').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');

/* clock */
function tick() {
  const n = Date.now();
  $('#side-hijri').textContent = hijri(n);
  $('#side-greg').textContent = dayName(n) + ' — ' + greg(n) + 'م';
  $('#side-clock').textContent = new Date().toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
setInterval(tick, 1000);

/* ---------------- Student picker component ---------------- */
const pickers = {};
function sectionsOf(g) { return [...new Set(S.students.filter(s => s.grade === +g && s.section).map(s => s.section))].sort((a, b) => String(a).localeCompare(String(b), 'ar', { numeric: true })); }
function searchStudents(q, limit = 12) {
  q = norm(q);
  if (!q) return [];
  return S.students.filter(s => s.name.includes(q) || String(s.id).includes(q)).slice(0, limit);
}
function ddItems(list) {
  if (!list.length) return '<div class="dd-empty">لا توجد نتائج مطابقة</div>';
  return list.map((s, i) => `<div class="dd-item" data-k="${esc(skey(s))}" data-i="${i}">${avatar(s.name)}<div><div class="nm">${esc(s.name)}</div><div class="mt">${gradeName(s.grade)} — فصل ${esc(s.section || '—')}${s.id ? ' — ' + esc(s.id) : ''}</div></div></div>`).join('');
}
function mountPicker(el) {
  const sc = el.dataset.scope;
  el.innerHTML = `<div class="grid g4">
    <div class="field"><label>الصف الدراسي</label><select class="pk-grade"><option value="">— اختر الصف —</option>${Object.entries(GRADES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
    <div class="field"><label>الفصل</label><select class="pk-sec" disabled><option value="">— اختر الصف أولاً —</option></select></div>
    <div class="field"><label>اسم الطالب</label><select class="pk-stu" disabled><option value="">— اختر الصف والفصل —</option></select></div>
    <div class="field picker"><label>أو ابحث بالاسم</label><input class="pk-q" placeholder="اكتب جزءاً من الاسم..." autocomplete="off"><div class="dropdown pk-dd"></div></div>
  </div><div class="stu-card"></div>`;
  const g = $('.pk-grade', el), sec = $('.pk-sec', el), stu = $('.pk-stu', el), q = $('.pk-q', el), dd = $('.pk-dd', el), card = $('.stu-card', el);
  const P = pickers[sc] = { student: null, onChange: () => { } };
  P.set = s => {
    P.student = s || null;
    if (s) {
      g.value = s.grade || '';
      fillSec(); sec.value = s.section || '';
      fillStu(); stu.value = skey(s);
      const st = studentStats(skey(s));
      card.innerHTML = `${avatar(s.name, '')}<div class="info"><div class="nm">${esc(s.name)}</div><div class="mt">${gradeName(s.grade)} — فصل ${esc(s.section || '—')} ${s.phone ? '— ' + esc(s.phone) : ''}</div>
        <div class="chips" style="margin-top:6px"><span class="chip" style="color:var(--red);background:rgba(229,72,77,.1)">${st.viol.length} مخالفة</span><span class="chip" style="color:#b8873a;background:rgba(212,168,83,.15)">حسم ${st.outstanding}</span><span class="chip" style="color:var(--blue);background:rgba(59,130,246,.1)">${st.absDays} غياب / ${st.lateDays} تأخر</span><span class="chip">${st.posPts} تميز</span></div></div>
        <div class="score-ring">${ring(st.score, st.base)}<div class="v">${st.score}</div></div>
        <button class="mini" title="ملف الطالب" data-profile="${esc(skey(s))}">${icon('i-eye')}</button>`;
      card.classList.remove('show'); void card.offsetWidth; card.classList.add('show');
      animateRings(card);
    } else card.classList.remove('show');
    P.onChange(P.student);
  };
  function fillSec() {
    const ss = sectionsOf(g.value);
    sec.disabled = !g.value;
    sec.innerHTML = g.value ? `<option value="">— اختر الفصل —</option>` + ss.map(x => `<option>${esc(x)}</option>`).join('') + (ss.length ? '' : '<option value="__all">كل الطلاب</option>') : '<option value="">— اختر الصف أولاً —</option>';
  }
  function fillStu() {
    const list = S.students.filter(s => s.grade === +g.value && (sec.value === '__all' || s.section === sec.value)).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    stu.disabled = !sec.value;
    stu.innerHTML = sec.value ? `<option value="">— اختر الطالب (${list.length}) —</option>` + list.map(s => `<option value="${esc(skey(s))}">${esc(s.name)}</option>`).join('') : '<option value="">— اختر الصف والفصل —</option>';
  }
  g.onchange = () => { fillSec(); fillStu(); P.set(null); };
  sec.onchange = () => { fillStu(); P.set(null); };
  stu.onchange = () => P.set(findStudent(stu.value));
  let act = -1, res = [];
  q.oninput = () => {
    res = searchStudents(q.value); act = -1;
    if (!S.students.length && q.value) { dd.innerHTML = '<div class="dd-empty">ارفع قاعدة بيانات الطلاب أولاً من الإعدادات</div>'; dd.classList.add('show'); return; }
    dd.innerHTML = ddItems(res); dd.classList.toggle('show', !!q.value);
  };
  q.onkeydown = e => {
    if (!dd.classList.contains('show')) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); act = (act + (e.key === 'ArrowDown' ? 1 : -1) + res.length) % res.length; $$('.dd-item', dd).forEach((x, i) => x.classList.toggle('act', i === act)); }
    if (e.key === 'Enter' && res[act >= 0 ? act : 0]) { e.preventDefault(); P.set(res[act >= 0 ? act : 0]); q.value = ''; dd.classList.remove('show'); }
    if (e.key === 'Escape') dd.classList.remove('show');
  };
  dd.onclick = e => { const it = e.target.closest('.dd-item'); if (it) { P.set(findStudent(it.dataset.k)); q.value = ''; dd.classList.remove('show'); } };
  document.addEventListener('click', e => { if (!el.contains(e.target)) dd.classList.remove('show'); });
  P.reset = () => { g.value = ''; fillSec(); fillStu(); q.value = ''; P.set(null); };
  P.refresh = () => { if (P.student) P.set(findStudent(skey(P.student)) || P.student); };
}
$$('.stu-picker').forEach(mountPicker);
document.addEventListener('click', e => { const p = e.target.closest('[data-profile]'); if (p) openProfile(p.dataset.profile); });

/* segmented controls */
function seg(el, onChange) {
  const pill = $('.pill', el), btns = $$('button', el);
  const place = () => { const on = $('button.on', el); if (!on) return; pill.style.width = on.offsetWidth + 'px'; pill.style.left = on.offsetLeft + 'px'; };
  btns.forEach(b => b.onclick = () => { btns.forEach(x => x.classList.toggle('on', x === b)); place(); onChange?.(b.dataset.v); });
  new ResizeObserver(place).observe(el);
  return { get: () => $('button.on', el).dataset.v, set: v => btns.find(b => b.dataset.v === v)?.click() };
}

/* ---------------- Violation ---------------- */
let vDeg = 1;
$('#v-degrees').innerHTML = Object.entries(DEGREES).map(([k, d]) => `<div class="deg ${k == 1 ? 'on' : ''}" data-d="${k}" style="--c:${DEGREE_COLORS[k]}"><div class="num">${k}</div><b>${d.name}</b><small>حسم ${d.deduct} ${d.deduct > 2 && d.deduct < 11 ? 'درجات' : 'درجة'}</small></div>`).join('');
$$('#v-degrees .deg').forEach(el => el.onclick = () => { vDeg = +el.dataset.d; $$('#v-degrees .deg').forEach(x => x.classList.toggle('on', x === el)); fillVTypes(); updateVProc(); });
function fillVTypes() { $('#v-type').innerHTML = DEGREES[vDeg].items.map(t => `<option>${esc(t)}</option>`).join(''); $('#v-procs').innerHTML = DEGREES[vDeg].proc.map(p => `<li style="margin-bottom:8px">${esc(p)}</li>`).join(''); }
function procIndex(sid, deg) { return S.viol.filter(v => v.sid === sid && v.degree === deg).length; }
function procLabel(deg, n) {
  const max = DEGREES[deg].proc.filter(p => p.startsWith('الإجراء')).length;
  if (!max) return 'الإجراءات النظامية';
  return 'الإجراء ' + AR_ORD[Math.min(n, max - 1)];
}
function updateVProc() {
  $('#v-deduct').textContent = DEGREES[vDeg].deduct;
  const s = pickers.v.student, n = s ? procIndex(skey(s), vDeg) : 0;
  $('#v-proc').textContent = procLabel(vDeg, n);
  $('#v-proc-sub').textContent = s ? (n ? `التكرار رقم ${n + 1} لمخالفات ${DEGREES[vDeg].name}` : `أول مخالفة من ${DEGREES[vDeg].name}`) : 'اختر الطالب لتحديد الإجراء';
}
pickers.v.onChange = updateVProc;
fillVTypes();
function snapshot(s) { return { sid: skey(s), stuId: s.id || '', name: s.name, grade: s.grade, section: s.section, phone: s.phone || '' }; }
$('#v-save').onclick = () => {
  const s = pickers.v.student;
  if (!s) return toast('اختر الطالب أولاً', true);
  const n = procIndex(skey(s), vDeg);
  const rec = { uid: uid(), ...snapshot(s), degree: vDeg, type: $('#v-type').value, desc: norm($('#v-desc').value), teacher: norm($('#v-teacher').value), deduct: DEGREES[vDeg].deduct, procNo: n, proc: procLabel(vDeg, n), ts: Date.now() };
  rec.date = hijri(rec.ts);
  S.viol.push(rec); persist('viol');
  toast('تم حفظ المخالفة بنجاح');
  pickers.v.refresh(); updateVProc();
  openDoc('viol', rec);
};
$('#v-wa').onclick = () => {
  const s = pickers.v.student;
  if (!s) return toast('اختر الطالب أولاً', true);
  wa(s.phone, `السلام عليكم ورحمة الله وبركاته\nولي أمر الطالب/ ${s.name}\nنفيدكم بأنه تم رصد مخالفة سلوكية على ابنكم (${DEGREES[vDeg].name}): ${$('#v-type').value}\nبتاريخ ${hijri()}، وتم حسم ${DEGREES[vDeg].deduct} درجة من درجات السلوك مع إتاحة فرص التعويض.\nنأمل التعاون مع المدرسة.\n${S.settings.school || ''}`);
};
$('#v-reset').onclick = () => { pickers.v.reset(); $('#v-desc').value = ''; $('#v-teacher').value = ''; $$('#v-degrees .deg')[0].click(); };

/* ---------------- Attendance ---------------- */
const aType = seg($('#a-type'), updAtt), aExc = seg($('#a-exc'), updAtt);
$('#a-days').oninput = updAtt;
function updAtt() {
  const d = Math.max(1, +$('#a-days').value || 1);
  $('#a-sum-n').textContent = d;
  $('#a-sum-l').textContent = `${d > 2 && d < 11 ? 'أيام' : 'يوم'} ${aType.get()} ${aExc.get()}`;
  const s = pickers.a.student;
  if (s) { const st = studentStats(skey(s)); $('#a-total').textContent = `الإجمالي: ${st.absDays} غياب — ${st.lateDays} تأخر`; }
  else $('#a-total').textContent = 'الإجمالي: —';
}
pickers.a.onChange = updAtt;
$('#a-save').onclick = () => {
  const s = pickers.a.student;
  if (!s) return toast('اختر الطالب أولاً', true);
  const rec = { uid: uid(), ...snapshot(s), kind: aType.get(), exc: aExc.get(), days: Math.max(1, +$('#a-days').value || 1), notes: norm($('#a-notes').value), ts: Date.now() };
  rec.date = hijri(rec.ts);
  S.att.push(rec); persist('att');
  toast(`تم حفظ ${rec.kind} الطالب`);
  pickers.a.refresh(); updAtt();
  openDoc('att', rec);
};
$('#a-wa').onclick = () => {
  const s = pickers.a.student;
  if (!s) return toast('اختر الطالب أولاً', true);
  const d = +$('#a-days').value || 1;
  wa(s.phone, `السلام عليكم ورحمة الله وبركاته\nولي أمر الطالب/ ${s.name}\nنحيطكم علماً بـ${aType.get() === 'غياب' ? 'غياب' : 'تأخر'} ابنكم (${aExc.get()}) لمدة ${d} ${d > 2 && d < 11 ? 'أيام' : 'يوم'} بتاريخ ${hijri()}.\nنأمل متابعة انتظامه حرصاً على مستواه الدراسي.\n${S.settings.school || ''}`);
};
$('#a-reset').onclick = () => { pickers.a.reset(); $('#a-days').value = 1; $('#a-notes').value = ''; aType.set('غياب'); aExc.set('بدون عذر'); };

/* ---------------- Positive / compensation ---------------- */
const pMode = seg($('#p-mode'), m => { $('#p-comp-wrap').style.display = m === 'comp' ? 'block' : 'none'; renderCompList(); });
$('#p-items').innerHTML = POSITIVE_GROUPS.flatMap(g => g.items).map((it, i) => `<div class="pos-item" data-i="${i}" data-p="${it.p}"><b class="p">+${it.p}</b><span>${esc(it.t)}</span></div>`).join('');
$$('#p-items .pos-item').forEach(el => el.onclick = () => {
  $$('#p-items .pos-item').forEach(x => x.classList.toggle('on', x === el));
  $('#p-text').value = $('span', el).textContent; $('#p-points').value = el.dataset.p;
});
function renderCompList() {
  const s = pickers.p.student, box = $('#p-viols');
  if (!s) { box.innerHTML = '<div class="dd-empty">اختر الطالب لعرض مخالفاته</div>'; return; }
  const open = studentStats(skey(s)).open;
  box.innerHTML = open.length ? open.map(v => `<label class="chk"><input type="checkbox" value="${v.uid}"><span class="tx">${esc(v.type)}<small>${DEGREES[v.degree].name} — ${esc(v.date)}</small></span><span class="pt" dir="ltr">-${v.deduct}</span></label>`).join('')
    : '<div class="dd-empty">لا توجد مخالفات بانتظار التعويض لهذا الطالب ✨</div>';
  $$('.chk input', box).forEach(c => c.onchange = () => c.closest('.chk').classList.toggle('on', c.checked));
}
pickers.p.onChange = s => { renderCompList(); if (s && studentStats(skey(s)).open.length && pMode.get() === 'pos') toast(`للطالب ${studentStats(skey(s)).open.length} مخالفة يمكن تعويضها`); };
$('#p-save').onclick = () => {
  const s = pickers.p.student;
  if (!s) return toast('اختر الطالب أولاً', true);
  const text = norm($('#p-text').value);
  if (!text) return toast('حدد السلوك المتميز', true);
  const mode = pMode.get();
  const compFor = mode === 'comp' ? $$('#p-viols input:checked').map(c => c.value) : [];
  if (mode === 'comp' && !compFor.length) return toast('اختر المخالفة المراد تعويضها', true);
  const rec = { uid: uid(), ...snapshot(s), mode, text, points: Math.max(1, +$('#p-points').value || 1), teacher: norm($('#p-teacher').value), compFor, ts: Date.now() };
  rec.date = hijri(rec.ts);
  S.pos.push(rec); persist('pos');
  confetti();
  toast(mode === 'comp' ? 'تم تسجيل التعويض واستعادة الدرجات' : 'تم تسجيل السلوك المتميز 🌟');
  pickers.p.refresh(); renderCompList();
  if (mode === 'pos') openDoc('pos', rec);
};
$('#p-wa').onclick = () => {
  const s = pickers.p.student;
  if (!s) return toast('اختر الطالب أولاً', true);
  wa(s.phone, `السلام عليكم ورحمة الله وبركاته\nولي أمر الطالب/ ${s.name}\nيسعدنا إبلاغكم بتميز ابنكم في: ${$('#p-text').value || 'السلوك الإيجابي'}، وقد مُنح ${$('#p-points').value} درجات سلوك متميز.\nشاكرين لكم حسن التربية والمتابعة.\n${S.settings.school || ''}`);
};
$('#p-reset').onclick = () => { pickers.p.reset(); $('#p-text').value = ''; $('#p-points').value = 2; $$('#p-items .pos-item').forEach(x => x.classList.remove('on')); pMode.set('pos'); };
renderCompList();

/* WhatsApp */
function waPhone(p) {
  p = String(p || '').replace(/\D/g, '');
  if (p.startsWith('00')) p = p.slice(2);
  if (p.startsWith('05') && p.length === 10) return '966' + p.slice(1);
  if (p.startsWith('5') && p.length === 9) return '966' + p;
  return p;
}
function wa(phone, text) {
  const p = waPhone(phone);
  if (!p) toast('لا يوجد رقم جوال مسجل — اختر جهة الاتصال يدوياً', true);
  window.open(`https://wa.me/${p}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}

/* ---------------- Charts ---------------- */
function lineChart(series, labels) {
  const W = 640, H = 220, P = 30, max = Math.max(4, ...series.flatMap(s => s.data));
  const x = i => P + i * (W - P * 2) / (labels.length - 1), y = v => H - P - v / max * (H - P * 2);
  let out = `<svg class="chart" viewBox="0 0 ${W} ${H}"><defs>${series.map((s, k) => `<linearGradient id="lg${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.c}" stop-opacity=".35"/><stop offset="1" stop-color="${s.c}" stop-opacity="0"/></linearGradient>`).join('')}</defs>`;
  for (let i = 0; i <= 4; i++) { const yy = P + i * (H - P * 2) / 4; out += `<line x1="${P}" x2="${W - P}" y1="${yy}" y2="${yy}" stroke="var(--line)"/><text x="${W - 4}" y="${yy + 4}" font-size="10" fill="var(--muted)" text-anchor="end">${Math.round(max - i * max / 4)}</text>`; }
  labels.forEach((l, i) => { if (i % 2 === 0) out += `<text x="${x(i)}" y="${H - 8}" font-size="10" fill="var(--muted)" text-anchor="middle">${l}</text>`; });
  series.forEach((s, k) => {
    const pts = s.data.map((v, i) => [x(i), y(v)]);
    const d = pts.map((p, i) => {
      if (!i) return `M${p[0]},${p[1]}`;
      const q = pts[i - 1], cx = (q[0] + p[0]) / 2;
      return `C${cx},${q[1]} ${cx},${p[1]} ${p[0]},${p[1]}`;
    }).join(' ');
    out += `<path d="${d} L${x(labels.length - 1)},${H - P} L${P},${H - P} Z" fill="url(#lg${k})" style="opacity:0;transition:opacity 1.2s .5s" class="area"/>`;
    out += `<path d="${d}" fill="none" stroke="${s.c}" stroke-width="3" stroke-linecap="round" class="line" pathLength="1" style="stroke-dasharray:1;stroke-dashoffset:1;transition:stroke-dashoffset 1.6s var(--ease)"/>`;
    pts.forEach((p, i) => { if (s.data[i]) out += `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="var(--surface-solid)" stroke="${s.c}" stroke-width="2.5"><title>${s.name}: ${s.data[i]}</title></circle>`; });
  });
  out += '</svg><div class="legend" style="flex-direction:row;gap:18px;margin-top:6px">' + series.map(s => `<div style="--c:${s.c}"><i></i>${s.name}</div>`).join('') + '</div>';
  return out;
}
function drawLines(root) { requestAnimationFrame(() => setTimeout(() => { $$('.line', root).forEach(l => l.style.strokeDashoffset = 0); $$('.area', root).forEach(a => a.style.opacity = 1); }, 80)); }
function donut(parts) {
  const total = parts.reduce((a, p) => a + p.v, 0), r = 70, c = 2 * Math.PI * r;
  if (!total) return `<div class="empty">${icon('i-check')}<div>لا توجد مخالفات مسجلة</div></div>`;
  let acc = 0, segs = '';
  parts.forEach(p => { if (!p.v) return; const len = p.v / total * c; segs += `<circle class="donut-seg" cx="90" cy="90" r="${r}" fill="none" stroke="${p.c}" stroke-width="22" stroke-dasharray="0 ${c}" data-dash="${len - 2} ${c}" stroke-dashoffset="${-acc}" transform="rotate(-90 90 90)"><title>${p.l}: ${p.v}</title></circle>`; acc += len; });
  return `<div class="donut-wrap"><svg viewBox="0 0 180 180"><circle cx="90" cy="90" r="${r}" fill="none" stroke="var(--line)" stroke-width="22"/>${segs}<text x="90" y="88" text-anchor="middle" font-size="30" font-weight="800" fill="var(--text)">${total}</text><text x="90" y="110" text-anchor="middle" font-size="11" fill="var(--muted)">مخالفة</text></svg>
  <div class="legend">${parts.map(p => `<div style="--c:${p.c}"><i></i>${p.l}<b>${p.v}</b></div>`).join('')}</div></div>`;
}
function drawDonut(root) { requestAnimationFrame(() => setTimeout(() => $$('.donut-seg', root).forEach(s => s.setAttribute('stroke-dasharray', s.dataset.dash)), 80)); }
function bars(items) {
  const W = 300, H = 200, P = 24, max = Math.max(1, ...items.map(i => i.v)), bw = (W - P * 2) / items.length;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}">${items.map((it, i) => {
    const h = it.v / max * (H - P * 2 - 10), x = P + i * bw + bw * .2, y = H - P - h;
    return `<rect class="bar" x="${x}" y="${y}" width="${bw * .6}" height="${h}" rx="8" fill="${it.c}" style="transform-box:fill-box;transition-delay:${i * 120}ms"><title>${it.l}: ${it.v}</title></rect>
      <text x="${x + bw * .3}" y="${y - 6}" text-anchor="middle" font-size="13" font-weight="800" fill="var(--text)">${it.v}</text>
      <text x="${x + bw * .3}" y="${H - 6}" text-anchor="middle" font-size="11" fill="var(--muted)">${it.l}</text>`;
  }).join('')}</svg>`;
}
function spark(el, data, color) {
  const W = 90, H = 34, max = Math.max(1, ...data);
  const d = data.map((v, i) => `${i ? 'L' : 'M'}${(i * W / (data.length - 1)).toFixed(1)},${(H - 3 - v / max * (H - 6)).toFixed(1)}`).join(' ');
  el.setAttribute('viewBox', `0 0 ${W} ${H}`);
  el.innerHTML = `<path d="${d}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" pathLength="1" class="line" style="stroke-dasharray:1;stroke-dashoffset:1;transition:stroke-dashoffset 1.5s var(--ease)"/>`;
}

/* ---------------- Dashboard ---------------- */
function dailyCounts(list, days, valFn = () => 1) {
  const t0 = startOfDay(Date.now()) - (days - 1) * DAY, arr = Array(days).fill(0);
  list.forEach(r => { const i = Math.floor((startOfDay(r.ts) - t0) / DAY); if (i >= 0 && i < days) arr[i] += valFn(r); });
  return arr;
}
function renderDashboard() {
  const s = S.settings;
  $('#hero-greet').innerHTML = s.school ? `أهلاً بكم في <span class="shine">${esc(s.school)}</span>` : 'مرحباً بك في <span class="shine">سُلوك برو</span>';
  const today = startOfDay(Date.now());
  const nToday = [...S.viol, ...S.att, ...S.pos].filter(r => r.ts >= today).length;
  countUp($('#hero-today'), nToday);
  countUp($('[data-count="k-students"]'), S.students.length);
  countUp($('[data-count="k-viol"]'), S.viol.length);
  countUp($('[data-count="k-att"]'), S.att.reduce((a, r) => a + r.days, 0));
  countUp($('[data-count="k-pos"]'), S.pos.reduce((a, r) => a + r.points, 0));
  spark($('#sp-1'), dailyCounts(S.students.map(() => ({ ts: Date.now() })), 10), '#3b82f6');
  spark($('#sp-2'), dailyCounts(S.viol, 10), '#ef4444');
  spark($('#sp-3'), dailyCounts(S.att, 10, r => r.days), '#f59e0b');
  spark($('#sp-4'), dailyCounts(S.pos, 10, r => r.points), '#14b88a');

  const labels = Array.from({ length: 14 }, (_, i) => hijri(Date.now() - (13 - i) * DAY, { day: 'numeric', month: 'numeric' }));
  $('#chart-trend').innerHTML = lineChart([
    { name: 'المخالفات', c: '#ef4444', data: dailyCounts(S.viol, 14) },
    { name: 'المواظبة', c: '#3b82f6', data: dailyCounts(S.att, 14) },
    { name: 'السلوك المتميز', c: '#14b88a', data: dailyCounts(S.pos, 14) }
  ], labels);
  $('#chart-donut').innerHTML = donut(Object.keys(DEGREES).map(k => ({ l: DEGREES[k].name, c: DEGREE_COLORS[k], v: S.viol.filter(v => v.degree === +k).length })));
  $('#chart-grades').innerHTML = bars(Object.entries(GRADES).map(([k, v], i) => ({ l: v.replace(' متوسط', ''), c: ['#14b88a', '#3b82f6', '#a855f7'][i], v: S.viol.filter(x => x.grade === +k).length })));

  const by = {};
  S.viol.forEach(v => { if (!isCompensated(v)) { by[v.sid] = by[v.sid] || { name: v.name, sid: v.sid, v: 0 }; by[v.sid].v += v.deduct; } });
  const top = Object.values(by).sort((a, b) => b.v - a.v).slice(0, 6), mx = Math.max(1, ...top.map(t => t.v));
  $('#chart-top').innerHTML = top.length ? top.map(t => `<div class="row"><span class="nm" data-profile="${esc(t.sid)}">${esc(t.name.split(' ').slice(0, 2).join(' '))}</span><div class="track"><div class="fill" data-w="${t.v / mx * 100}"></div></div><b>${t.v}</b></div>`).join('') : `<div class="empty">${icon('i-star')}<div>لا يوجد حسم — سلوك مثالي!</div></div>`;

  const feed = [
    ...S.viol.map(r => ({ r, c: DEGREE_COLORS[r.degree], ic: 'i-alert', t: r.type })),
    ...S.att.map(r => ({ r, c: '#3b82f6', ic: 'i-clock', t: `${r.kind} ${r.exc} — ${r.days} يوم` })),
    ...S.pos.map(r => ({ r, c: '#d4a853', ic: r.mode === 'comp' ? 'i-recycle' : 'i-star', t: (r.mode === 'comp' ? 'تعويض: ' : '') + r.text }))
  ].sort((a, b) => b.r.ts - a.r.ts).slice(0, 12);
  $('#feed').innerHTML = feed.length ? feed.map(f => `<div class="feed-item"><div class="dot" style="--c:${f.c}">${icon(f.ic)}</div><div style="min-width:0"><b data-profile="${esc(f.r.sid)}" style="cursor:pointer">${esc(f.r.name)}</b><p>${esc(f.t)}</p></div><time>${relTime(f.r.ts)}</time></div>`).join('') : `<div class="empty">${icon('i-clock')}<div>لا توجد نشاطات بعد<br><small>جرّب تحميل البيانات التجريبية من الإعدادات</small></div></div>`;

  const root = $('#view-dashboard');
  drawLines(root); drawDonut(root);
  requestAnimationFrame(() => setTimeout(() => { $$('.bar', root).forEach(b => b.closest('svg').classList.add('drawn')); $$('.fill', root).forEach(f => f.style.width = f.dataset.w + '%'); }, 100));
}

/* ---------------- Records ---------------- */
let rSub = 'r-viol';
$('#f-grade').innerHTML += Object.entries(GRADES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
$('#s-grade').innerHTML += Object.entries(GRADES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
function fillSecFilter(gSel, sSel) {
  const ss = gSel.value ? sectionsOf(gSel.value) : [...new Set(S.students.map(s => s.section).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'ar', { numeric: true }));
  sSel.innerHTML = '<option value="">كل الفصول</option>' + ss.map(x => `<option>${esc(x)}</option>`).join('');
}
const EXTRA = {
  'r-viol': '<option value="">كل الدرجات</option>' + Object.entries(DEGREES).map(([k, d]) => `<option value="${k}">${d.name}</option>`).join('') + '<option value="open">بانتظار التعويض</option><option value="comp">مُعوَّضة</option>',
  'r-att': '<option value="">كل الأنواع</option><option>غياب</option><option>تأخر</option><option value="بعذر">بعذر</option><option value="بدون عذر">بدون عذر</option>',
  'r-pos': '<option value="">الكل</option><option value="pos">سلوك متميز</option><option value="comp">تعويض</option>',
  'r-class': '<option value="">—</option>'
};
$$('.subtab').forEach(b => b.onclick = () => {
  rSub = b.dataset.sub;
  $$('.subtab').forEach(x => x.classList.toggle('on', x === b));
  $$('.subpane').forEach(p => p.classList.toggle('on', p.id === rSub));
  $('#f-extra').innerHTML = EXTRA[rSub]; $('#f-extra').disabled = rSub === 'r-class';
  $('#r-clear').style.display = rSub === 'r-class' ? 'none' : '';
  renderRecords();
});
$('#f-extra').innerHTML = EXTRA['r-viol'];
['#f-q', '#f-grade', '#f-sec', '#f-extra', '#f-range'].forEach(id => $(id).addEventListener(id === '#f-q' ? 'input' : 'change', () => { if (id === '#f-grade') fillSecFilter($('#f-grade'), $('#f-sec')); renderRecords(); }));
function baseFilter(list) {
  const q = norm($('#f-q').value), g = $('#f-grade').value, sc = $('#f-sec').value, rg = $('#f-range').value;
  const since = rg === '' ? 0 : startOfDay(Date.now()) - +rg * DAY;
  return list.filter(r => (!q || r.name.includes(q)) && (!g || r.grade === +g) && (!sc || r.section === sc) && r.ts >= since).sort((a, b) => b.ts - a.ts);
}
const whoCell = r => `<div class="who">${avatar(r.name)}<b data-profile="${esc(r.sid)}">${esc(r.name)}</b></div>`;
const gsCell = r => `${gradeName(r.grade)} / ${esc(r.section || '—')}`;
const emptyRow = (n, t = 'لا توجد سجلات مطابقة') => `<tr><td colspan="${n}"><div class="empty">${icon('i-list')}<div>${t}</div></div></td></tr>`;
let lastRows = [];
function renderRecords() {
  if (currentView !== 'records') return;
  const ex = $('#f-extra').value;
  if (rSub === 'r-viol') {
    const rows = lastRows = baseFilter(S.viol).filter(v => !ex || (ex === 'open' ? !isCompensated(v) : ex === 'comp' ? isCompensated(v) : v.degree === +ex));
    $('#t-viol').innerHTML = rows.length ? rows.map((v, i) => `<tr class="row-in" style="animation-delay:${Math.min(i, 20) * 25}ms"><td>${i + 1}</td><td>${whoCell(v)}</td><td>${gsCell(v)}</td><td><span class="badge" style="--c:${DEGREE_COLORS[v.degree]}">${DEGREES[v.degree].name}</span></td><td style="max-width:280px">${esc(v.type)}</td><td><b dir="ltr" style="color:var(--red)">-${v.deduct}</b></td><td>${esc(v.proc || '')}</td><td>${esc(v.date)}</td><td>${isCompensated(v) ? '<span class="badge" style="--c:#14b88a">مُعوَّضة</span>' : '<span class="badge" style="--c:#f59e0b">بانتظار</span>'}</td><td><div class="row-act"><button class="mini" data-doc-v="${v.uid}" title="النماذج">${icon('i-doc')}</button><button class="mini" data-wa-v="${v.uid}" title="واتساب">${icon('i-wa')}</button><button class="mini del" data-del="viol:${v.uid}" title="حذف">${icon('i-trash')}</button></div></td></tr>`).join('') : emptyRow(10);
  } else if (rSub === 'r-att') {
    const rows = lastRows = baseFilter(S.att).filter(a => !ex || a.kind === ex || a.exc === ex);
    $('#t-att').innerHTML = rows.length ? rows.map((a, i) => `<tr class="row-in" style="animation-delay:${Math.min(i, 20) * 25}ms"><td>${i + 1}</td><td>${whoCell(a)}</td><td>${gsCell(a)}</td><td><span class="badge" style="--c:${a.kind === 'غياب' ? '#3b82f6' : '#f59e0b'}">${a.kind}</span></td><td><span class="badge" style="--c:${a.exc === 'بعذر' ? '#14b88a' : '#ef4444'}">${a.exc}</span></td><td><b>${a.days}</b></td><td>${esc(a.date)}</td><td style="max-width:220px">${esc(a.notes || '—')}</td><td><div class="row-act"><button class="mini" data-doc-a="${a.uid}" title="النماذج">${icon('i-doc')}</button><button class="mini del" data-del="att:${a.uid}" title="حذف">${icon('i-trash')}</button></div></td></tr>`).join('') : emptyRow(9);
  } else if (rSub === 'r-pos') {
    const rows = lastRows = baseFilter(S.pos).filter(p => !ex || p.mode === ex);
    $('#t-pos').innerHTML = rows.length ? rows.map((p, i) => `<tr class="row-in" style="animation-delay:${Math.min(i, 20) * 25}ms"><td>${i + 1}</td><td>${whoCell(p)}</td><td>${gsCell(p)}</td><td><span class="badge" style="--c:${p.mode === 'comp' ? '#3b82f6' : '#14b88a'}">${p.mode === 'comp' ? 'تعويض' : 'سلوك متميز'}</span></td><td style="max-width:300px">${esc(p.text)}${p.compFor?.length ? `<div class="hint">عن ${p.compFor.length} مخالفة</div>` : ''}</td><td><b dir="ltr" style="color:var(--brand)">+${p.points}</b></td><td>${esc(p.date)}</td><td><div class="row-act">${p.mode === 'pos' ? `<button class="mini" data-doc-p="${p.uid}" title="شهادة">${icon('i-doc')}</button>` : ''}<button class="mini del" data-del="pos:${p.uid}" title="حذف">${icon('i-trash')}</button></div></td></tr>`).join('') : emptyRow(8);
  } else {
    const g = $('#f-grade').value, sc = $('#f-sec').value, groups = {};
    S.students.filter(s => (!g || s.grade === +g) && (!sc || s.section === sc)).forEach(s => {
      const k = s.grade + '|' + s.section;
      const G = groups[k] = groups[k] || { grade: s.grade, section: s.section, n: 0, v: 0, d: 0, p: 0, c: 0, ab: 0, lt: 0, sc: 0 };
      const st = studentStats(skey(s));
      G.n++; G.v += st.viol.length; G.d += st.outstanding; G.p += st.posPts; G.c += st.pos.filter(x => x.mode === 'comp').length; G.ab += st.absDays; G.lt += st.lateDays; G.sc += st.score;
    });
    const rows = lastRows = Object.values(groups).sort((a, b) => a.grade - b.grade || String(a.section).localeCompare(String(b.section), 'ar', { numeric: true }));
    $('#t-class').innerHTML = rows.length ? rows.map((G, i) => { const avg = Math.round(G.sc / G.n); return `<tr class="row-in" style="animation-delay:${i * 30}ms"><td><b>${gradeName(G.grade)} / ${esc(G.section || '—')}</b></td><td>${G.n}</td><td>${G.v}</td><td style="color:var(--red)">${G.d}</td><td style="color:var(--brand)">${G.p}</td><td>${G.c}</td><td>${G.ab}</td><td>${G.lt}</td><td><span class="badge" style="--c:${scoreColor(avg, +S.settings.base || BASE_SCORE)}">${avg}</span></td></tr>`; }).join('') : emptyRow(9, 'ارفع قاعدة بيانات الطلاب لعرض تقرير الفصول');
  }
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-del],[data-doc-v],[data-doc-a],[data-doc-p],[data-wa-v]');
  if (!t) return;
  if (t.dataset.del) {
    const [k, id] = t.dataset.del.split(':');
    confirmBox('حذف السجل', 'هل تريد حذف هذا السجل نهائياً؟ لا يمكن التراجع عن ذلك.', () => {
      S[k] = S[k].filter(r => r.uid !== id);
      if (k === 'viol') S.pos.forEach(p => { if (p.compFor) p.compFor = p.compFor.filter(x => x !== id); });
      persist(k, 'pos'); toast('تم حذف السجل'); renderRecords(); if (currentView === 'students') renderStudents();
    });
  }
  if (t.dataset.docV) openDoc('viol', S.viol.find(r => r.uid === t.dataset.docV));
  if (t.dataset.docA) openDoc('att', S.att.find(r => r.uid === t.dataset.docA));
  if (t.dataset.docP) openDoc('pos', S.pos.find(r => r.uid === t.dataset.docP));
  if (t.dataset.waV) { const v = S.viol.find(r => r.uid === t.dataset.waV); wa(v.phone, `السلام عليكم ورحمة الله وبركاته\nولي أمر الطالب/ ${v.name}\nنفيدكم برصد مخالفة سلوكية (${DEGREES[v.degree].name}): ${v.type} بتاريخ ${v.date}، وتم حسم ${v.deduct} درجة مع إتاحة فرص التعويض.\n${S.settings.school || ''}`); }
});
$('#r-clear').onclick = () => {
  const k = { 'r-viol': 'viol', 'r-att': 'att', 'r-pos': 'pos' }[rSub];
  confirmBox('حذف جميع سجلات القسم', `سيتم حذف ${S[k].length} سجلاً من هذا القسم نهائياً. هل أنت متأكد؟`, () => { S[k] = []; persist(k); renderRecords(); toast('تم الحذف'); });
};
$('#r-print').onclick = () => printView('records', `${$('.subtab.on').textContent} — ${S.settings.school || ''} — ${hijri()}`);
$('#r-xlsx').onclick = () => {
  if (!window.XLSX) return toast('مكتبة Excel لم تُحمَّل بعد — تحقق من الاتصال', true);
  const map = {
    'r-viol': r => ({ 'الطالب': r.name, 'رقم الطالب': r.stuId, 'الصف': gradeName(r.grade), 'الفصل': r.section, 'الدرجة': DEGREES[r.degree].name, 'المخالفة': r.type, 'الحسم': r.deduct, 'الإجراء': r.proc, 'التاريخ': r.date, 'التعويض': isCompensated(r) ? 'مُعوَّضة' : 'بانتظار', 'الوصف': r.desc, 'المعلم': r.teacher }),
    'r-att': r => ({ 'الطالب': r.name, 'رقم الطالب': r.stuId, 'الصف': gradeName(r.grade), 'الفصل': r.section, 'النوع': r.kind, 'الحالة': r.exc, 'الأيام': r.days, 'التاريخ': r.date, 'ملاحظات': r.notes }),
    'r-pos': r => ({ 'الطالب': r.name, 'الصف': gradeName(r.grade), 'الفصل': r.section, 'النوع': r.mode === 'comp' ? 'تعويض' : 'سلوك متميز', 'السلوك': r.text, 'الدرجات': r.points, 'التاريخ': r.date }),
    'r-class': G => ({ 'الصف': gradeName(G.grade), 'الفصل': G.section, 'الطلاب': G.n, 'المخالفات': G.v, 'الحسم': G.d, 'السلوك المتميز': G.p, 'التعويضات': G.c, 'أيام الغياب': G.ab, 'أيام التأخر': G.lt, 'متوسط الرصيد': Math.round(G.sc / G.n) })
  };
  const ws = XLSX.utils.json_to_sheet(lastRows.map(map[rSub]));
  const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(wb, ws, 'السجلات');
  XLSX.writeFile(wb, `سلوك-${$('.subtab.on').textContent}-${new Date().toISOString().slice(0, 10)}.xlsx`);
  toast('تم تصدير الملف');
};
function printView(view, title) {
  const v = $('#view-' + view);
  let h = $('.print-only', v);
  if (!h) { h = document.createElement('div'); h.className = 'print-only'; v.prepend(h); }
  h.innerHTML = docHead() + `<div class="dp-title">${esc(title)}</div>`;
  v.classList.add('printing'); window.print(); v.classList.remove('printing');
}

/* ---------------- Students & profile ---------------- */
['#s-q', '#s-grade', '#s-sec', '#s-sort'].forEach(id => $(id).addEventListener(id === '#s-q' ? 'input' : 'change', () => { if (id === '#s-grade') fillSecFilter($('#s-grade'), $('#s-sec')); renderStudents(); }));
function renderStudents() {
  const q = norm($('#s-q').value), g = $('#s-grade').value, sc = $('#s-sec').value, sort = $('#s-sort').value;
  let list = S.students.filter(s => (!q || s.name.includes(q) || String(s.id).includes(q)) && (!g || s.grade === +g) && (!sc || s.section === sc)).map(s => ({ s, st: studentStats(skey(s)) }));
  list.sort(sort === 'score' ? (a, b) => a.st.score - b.st.score : sort === 'pos' ? (a, b) => b.st.posPts - a.st.posPts : (a, b) => a.s.name.localeCompare(b.s.name, 'ar'));
  const shown = list.slice(0, 300);
  $('#t-stu').innerHTML = shown.length ? shown.map(({ s, st }, i) => `<tr class="row-in" style="animation-delay:${Math.min(i, 20) * 20}ms;cursor:pointer" data-profile="${esc(skey(s))}"><td>${whoCell({ name: s.name, sid: skey(s) })}</td><td>${esc(s.id || '—')}</td><td>${gradeName(s.grade)} / ${esc(s.section || '—')}</td><td dir="ltr" style="text-align:right">${esc(s.phone || '—')}</td><td>${st.viol.length}</td><td>${st.absDays}</td><td>${st.posPts}</td><td><span class="badge" style="--c:${scoreColor(st.score, st.base)}">${st.score}</span></td></tr>`).join('')
    + (list.length > 300 ? `<tr><td colspan="8" class="hint" style="text-align:center">يُعرض أول 300 من ${list.length} — استخدم البحث للتصفية</td></tr>` : '')
    : emptyRow(8, S.students.length ? 'لا يوجد طلاب مطابقون' : 'لم تُرفع قاعدة بيانات الطلاب بعد — ارفعها من الإعدادات');
}
function openProfile(sid) {
  const s = findStudent(sid) || (() => { const r = [...S.viol, ...S.att, ...S.pos].find(x => x.sid === sid); return r && studentFromRec(r); })();
  if (!s) return;
  go('students');
  const st = studentStats(sid);
  const tl = [
    ...st.viol.map(r => ({ ts: r.ts, c: DEGREE_COLORS[r.degree], b: `<span class="badge" style="--c:${DEGREE_COLORS[r.degree]}">${DEGREES[r.degree].name}</span> <b dir="ltr" style="color:var(--red)">-${r.deduct}</b>${isCompensated(r) ? ' <span class="badge" style="--c:#14b88a">مُعوَّضة</span>' : ''}`, t: r.type, d: r.date })),
    ...st.att.map(r => ({ ts: r.ts, c: '#3b82f6', b: `<span class="badge" style="--c:#3b82f6">${r.kind} ${r.exc}</span> <b>${r.days} يوم</b>`, t: r.notes || '', d: r.date })),
    ...st.pos.map(r => ({ ts: r.ts, c: '#d4a853', b: `<span class="badge" style="--c:${r.mode === 'comp' ? '#3b82f6' : '#14b88a'}">${r.mode === 'comp' ? 'تعويض' : 'سلوك متميز'}</span> <b dir="ltr" style="color:var(--brand)">+${r.points}</b>`, t: r.text, d: r.date }))
  ].sort((a, b) => b.ts - a.ts);
  $('#profile').innerHTML = `<div class="card" style="animation:viewIn .6s var(--ease)">
    <div class="profile-head">${avatar(s.name, 'lg')}<div><h3>${esc(s.name)}</h3><div class="mt">${gradeName(s.grade)} — فصل ${esc(s.section || '—')} ${s.id ? '— رقم الطالب ' + esc(s.id) : ''}</div><div class="mt" dir="ltr" style="text-align:right">${esc(s.phone || '')}</div>
      <div class="chips"><span class="chip" style="color:var(--red);background:rgba(229,72,77,.1)">${st.viol.length} مخالفة</span><span class="chip" style="color:#b8873a;background:rgba(212,168,83,.15)">حسم قائم ${st.outstanding}</span><span class="chip" style="color:var(--blue);background:rgba(59,130,246,.1)">${st.absDays} غياب — ${st.lateDays} تأخر</span><span class="chip">${st.posPts} درجة تميز</span></div></div>
      <div class="score-big">${ring(st.score, st.base, 130, 11)}<div class="v"><b>${st.score}</b><small>من ${st.base}</small></div></div></div>
    <div class="actions"><button class="btn btn-p btn-sm" id="pf-v">${icon('i-alert')}مخالفة</button><button class="btn btn-ghost btn-sm" id="pf-a">${icon('i-cal')}مواظبة</button><button class="btn btn-gold btn-sm" id="pf-p">${icon('i-star')}سلوك متميز</button><button class="btn btn-wa btn-sm" id="pf-wa">${icon('i-wa')}تواصل</button><button class="btn btn-ghost btn-sm" id="pf-close">${icon('i-x')}إغلاق</button></div>
    <h4 style="margin:22px 0 12px">السجل الزمني (${tl.length})</h4>
    <div class="timeline">${tl.length ? tl.map((x, i) => `<div class="tl" style="--c:${x.c};animation-delay:${Math.min(i, 15) * 50}ms"><div class="top">${x.b}<time>${esc(x.d)}</time></div>${x.t ? `<p>${esc(x.t)}</p>` : ''}</div>`).join('') : '<div class="empty">سجل نظيف — لا توجد أي ملاحظات 🌟</div>'}</div></div>`;
  animateRings($('#profile'));
  const pick = (sc, v) => { go(v); pickers[sc].set(s); };
  $('#pf-v').onclick = () => pick('v', 'violation');
  $('#pf-a').onclick = () => pick('a', 'attendance');
  $('#pf-p').onclick = () => pick('p', 'positive');
  $('#pf-wa').onclick = () => wa(s.phone, `السلام عليكم ورحمة الله وبركاته\nولي أمر الطالب/ ${s.name}\n`);
  $('#pf-close').onclick = () => { $('#profile').innerHTML = ''; };
  renderStudents();
}

/* global search */
(() => {
  const q = $('#gsearch'), dd = $('#gsearch-dd');
  q.oninput = () => { const r = searchStudents(q.value, 8); dd.innerHTML = S.students.length ? ddItems(r) : '<div class="dd-empty">لا توجد قاعدة طلاب</div>'; dd.classList.toggle('show', !!q.value); };
  dd.onclick = e => { const it = e.target.closest('.dd-item'); if (it) { openProfile(it.dataset.k); q.value = ''; dd.classList.remove('show'); } };
  document.addEventListener('click', e => { if (!e.target.closest('.gsearch')) dd.classList.remove('show'); });
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); q.focus(); } });
})();

/* ---------------- Documents ---------------- */
const DOCS = {
  viol: { record: 'محضر ضبط واقعة', monitor: 'رصد مشكلة سلوكية', pledge: 'تعهد خطي', notice: 'إشعار ولي الأمر', invitation: 'دعوة ولي الأمر', referral: 'إحالة للموجه الطلابي' },
  att: { notice: 'إشعار ولي الأمر', pledge: 'تعهد بالانضباط', invitation: 'دعوة ولي الأمر', referral: 'إحالة للموجه الطلابي' },
  pos: { cert: 'شهادة شكر وتقدير', notice: 'إشعار ولي الأمر بالتميز' }
};
let curDoc = null;
function openDoc(kind, rec) { if (!rec) return; curDoc = { kind, rec, type: Object.keys(DOCS[kind])[0] }; go('docs'); }
function docHead() {
  const s = S.settings;
  return `<div class="dp-head"><div class="r">المملكة العربية السعودية<br>وزارة التعليم<br>${esc(s.edu || 'إدارة التعليم')}<br>${esc(s.school || 'المدرسة')}</div>
  <div class="logo">${S.logo ? `<img src="${S.logo}" alt="">` : '<svg viewBox="0 0 64 64" width="70"><circle cx="32" cy="32" r="29" fill="none" stroke="#0f7b5f" stroke-width="3"/><path d="M20 33l8 8 17-18" fill="none" stroke="#d4a853" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>'}</div>
  <div class="l">التاريخ: ${esc(hijri())}<br>العام الدراسي: ${esc(s.year || '—')}<br>${esc(s.region || '')}</div></div>`;
}
const sig = names => `<div class="dp-sig" style="grid-template-columns:repeat(${names.length},1fr)">${names.map(([t, n]) => `<div><b>${t}</b>${esc(n || '')}<br>التوقيع: ............</div>`).join('')}</div>`;
const foot = () => `<div class="dp-foot">صدر من نظام سُلوك برو — ${esc(S.settings.school || '')} — ${esc(hijri())}</div>`;
function stuTable(r, extra = []) {
  return `<table class="dp-table"><tr><td class="k">اسم الطالب</td><td>${esc(r.name)}</td><td class="k">رقم الطالب</td><td>${esc(r.stuId || '—')}</td></tr>
  <tr><td class="k">الصف</td><td>${gradeName(r.grade)}</td><td class="k">الفصل</td><td>${esc(r.section || '—')}</td></tr>${extra.map(row => `<tr>${row.map((c, i) => i % 2 === 0 ? `<td class="k">${c}</td>` : `<td${row.length === 2 ? ' colspan="3"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</table>`;
}
function buildDoc(kind, type, r) {
  const s = S.settings;
  const T = DOCS[kind][type];
  let body = '';
  if (kind === 'viol') {
    const D = DEGREES[r.degree];
    const vt = stuTable(r, [['درجة المخالفة', D.name, 'الحسم', r.deduct + ' درجة'], ['المخالفة', esc(r.type)], ['التاريخ', esc(r.date) + ' — ' + dayName(r.ts), 'الإجراء', esc(r.proc || '')]]);
    if (type === 'record') body = vt + `<div class="dp-box"><h4>وصف الواقعة</h4>${esc(r.desc) || '<div class="dp-line"></div><div class="dp-line"></div>'}</div><div class="dp-box"><h4>الإجراء المتخذ وفق الدليل</h4>${r.degree === 5 ? '<ol style="margin:0;padding-inline-start:20px;font-size:12.5px;line-height:1.8">' + D.proc.map(p => `<li>${esc(p)}</li>`).join('') + '</ol>' : esc(D.proc[Math.min(r.procNo || 0, D.proc.length - 1)])}</div>` + sig([['المعلم / المبلّغ', r.teacher], ['وكيل شؤون الطلاب', s.vice], ['مدير المدرسة', s.principal]]);
    if (type === 'monitor') body = vt + `<div class="dp-box"><h4>وصف المشكلة السلوكية</h4>${esc(r.desc) || '<div class="dp-line"></div><div class="dp-line"></div><div class="dp-line"></div>'}</div><div class="dp-box"><h4>إفادة الطالب</h4><div class="dp-line"></div><div class="dp-line"></div></div>` + sig([['المعلم', r.teacher], ['الطالب', r.name], ['الموجه الطلابي', s.counselor]]);
    if (type === 'pledge') body = stuTable(r) + `<p style="text-align:justify">أقر أنا الطالب/ <b>${esc(r.name)}</b> بالصف ${gradeName(r.grade)} فصل (${esc(r.section || '—')}) بأنني قمت بالمخالفة السلوكية التالية: <b>${esc(r.type)}</b> (${D.name})، وأتعهد بعدم تكرارها مستقبلاً والالتزام بقواعد السلوك والمواظبة، وفي حال تكرار ذلك فلإدارة المدرسة الحق في اتخاذ الإجراءات النظامية وفق الدليل.</p>` + sig([['الطالب', r.name], ['ولي الأمر', ''], ['وكيل شؤون الطلاب', s.vice]]);
    if (type === 'notice') body = `<p>المكرم ولي أمر الطالب/ <b>${esc(r.name)}</b> &nbsp;&nbsp;&nbsp; المحترم</p><p>السلام عليكم ورحمة الله وبركاته، وبعد:</p><p style="text-align:justify">نفيدكم بأن ابنكم المذكور أعلاه بالصف ${gradeName(r.grade)} فصل (${esc(r.section || '—')}) قد ارتكب مخالفة سلوكية من <b>${D.name}</b> وهي: <b>${esc(r.type)}</b> وذلك بتاريخ ${esc(r.date)}، وقد تم حسم <b>${r.deduct}</b> درجة من درجات السلوك الإيجابي مع تمكينه من فرص التعويض. نأمل منكم متابعة ابنكم والتعاون مع المدرسة لما فيه مصلحته.</p><p style="text-align:center">وتقبلوا وافر التحية والتقدير</p>` + sig([['وكيل شؤون الطلاب', s.vice], ['مدير المدرسة', s.principal]]) + `<div class="dp-box" style="margin-top:24px"><h4>إفادة ولي الأمر بالعلم</h4>اطلعت على ما ورد أعلاه. الاسم: ..................... التوقيع: ............ التاريخ: ......../......../........١٤هـ</div>`;
    if (type === 'invitation') body = `<p>المكرم ولي أمر الطالب/ <b>${esc(r.name)}</b> &nbsp;&nbsp;&nbsp; المحترم</p><p>السلام عليكم ورحمة الله وبركاته، وبعد:</p><p style="text-align:justify">نظراً لأهمية التعاون بين البيت والمدرسة، نأمل منكم التكرم بالحضور إلى المدرسة يوم ............ الموافق ......../......../........١٤هـ الساعة ............ وذلك لمناقشة وضع ابنكم السلوكي بخصوص: <b>${esc(r.type)}</b> (${D.name}).</p><p style="text-align:center">شاكرين لكم تعاونكم</p>` + sig([['وكيل شؤون الطلاب', s.vice], ['مدير المدرسة', s.principal]]);
    if (type === 'referral') body = vt + `<p>المكرم الموجه الطلابي/ <b>${esc(s.counselor || '')}</b> &nbsp;&nbsp; المحترم</p><p style="text-align:justify">نحيل إليكم الطالب المذكور أعلاه لدراسة حالته السلوكية واتخاذ ما يلزم من إجراءات تربوية وفق دليل قواعد السلوك والمواظبة، وإفادتنا بما يتم.</p><div class="dp-box"><h4>إفادة الموجه الطلابي</h4><div class="dp-line"></div><div class="dp-line"></div><div class="dp-line"></div></div>` + sig([['وكيل شؤون الطلاب', s.vice], ['الموجه الطلابي', s.counselor]]);
  } else if (kind === 'att') {
    const at = stuTable(r, [['نوع التسجيل', r.kind, 'الحالة', r.exc], ['عدد الأيام', r.days, 'التاريخ', esc(r.date)], ['ملاحظات', esc(r.notes || '—')]]);
    if (type === 'notice') body = `<p>المكرم ولي أمر الطالب/ <b>${esc(r.name)}</b> &nbsp;&nbsp;&nbsp; المحترم</p><p>السلام عليكم ورحمة الله وبركاته، وبعد:</p>` + at + `<p style="text-align:justify">نحيطكم علماً بـ${r.kind} ابنكم المذكور (${r.exc}) لمدة ${r.days} ${r.days > 2 && r.days < 11 ? 'أيام' : 'يوم'}، ونأمل منكم متابعة انتظامه في الحضور حرصاً على مستواه الدراسي، علماً بأن تكرار ذلك يترتب عليه إجراءات نظامية وفق قواعد المواظبة.</p>` + sig([['وكيل شؤون الطلاب', s.vice], ['مدير المدرسة', s.principal]]);
    if (type === 'pledge') body = at + `<p style="text-align:justify">أتعهد أنا الطالب/ <b>${esc(r.name)}</b> بالالتزام بالحضور المبكر وعدم ${r.kind === 'غياب' ? 'الغياب' : 'التأخر'} إلا بعذر مقبول، وفي حال تكرار ذلك فلإدارة المدرسة الحق في تطبيق الإجراءات النظامية.</p>` + sig([['الطالب', r.name], ['ولي الأمر', ''], ['وكيل شؤون الطلاب', s.vice]]);
    if (type === 'invitation') body = `<p>المكرم ولي أمر الطالب/ <b>${esc(r.name)}</b> &nbsp;&nbsp;&nbsp; المحترم</p><p style="text-align:justify">نأمل منكم الحضور إلى المدرسة يوم ............ الموافق ......../......../........١٤هـ لمناقشة ${r.kind === 'غياب' ? 'غياب' : 'تأخر'} ابنكم المتكرر ووضع خطة مشتركة لمعالجته.</p>` + at + sig([['وكيل شؤون الطلاب', s.vice], ['مدير المدرسة', s.principal]]);
    if (type === 'referral') body = at + `<p style="text-align:justify">نحيل إليكم الطالب المذكور لدراسة أسباب ${r.kind} واتخاذ الإجراءات التربوية المناسبة وإفادتنا.</p><div class="dp-box"><h4>إفادة الموجه الطلابي</h4><div class="dp-line"></div><div class="dp-line"></div></div>` + sig([['وكيل شؤون الطلاب', s.vice], ['الموجه الطلابي', s.counselor]]);
  } else {
    if (type === 'cert') return `<div class="doc-paper" id="paper" style="border:10px double #d4a853;outline:2px solid #0f7b5f;outline-offset:-22px;padding:46px">${docHead()}<div style="text-align:center;margin:26px 0 8px"><div style="font-family:Tajawal;font-size:44px;font-weight:800;color:#0a5b46;line-height:1.2">شهادة شكر وتقدير</div><div style="width:120px;height:3px;background:linear-gradient(90deg,#d4a853,#0f7b5f);margin:12px auto"></div></div>
      <p style="text-align:center;font-size:17px;line-height:2.4">تتقدم إدارة ${esc(s.school || 'المدرسة')} بالشكر والتقدير للطالب<br><b style="font-size:28px;color:#0a5b46">${esc(r.name)}</b><br>بالصف ${gradeName(r.grade)} فصل (${esc(r.section || '—')})<br>وذلك لتميزه في: <b>${esc(r.text)}</b><br>متمنين له دوام التوفيق والنجاح</p>` + sig([['الموجه الطلابي', s.counselor], ['مدير المدرسة', s.principal]]) + foot() + '</div>';
    body = `<p>المكرم ولي أمر الطالب/ <b>${esc(r.name)}</b> &nbsp;&nbsp;&nbsp; المحترم</p><p style="text-align:justify">يسرنا إبلاغكم بتميز ابنكم في: <b>${esc(r.text)}</b>، وقد مُنح <b>${r.points}</b> درجات سلوك متميز بتاريخ ${esc(r.date)}. شاكرين لكم حسن التربية والمتابعة.</p>` + sig([['الموجه الطلابي', s.counselor], ['مدير المدرسة', s.principal]]);
  }
  return `<div class="doc-paper" id="paper">${docHead()}<div class="dp-title">${T}</div><div class="dp-sub">وفق دليل قواعد السلوك والمواظبة — الإصدار الخامس 1447هـ</div>${body}${foot()}</div>`;
}
function renderDoc() {
  if (!curDoc) { $('#doc-bar').innerHTML = ''; $('#doc-paper').innerHTML = `<div class="card"><div class="empty">${icon('i-doc')}<div>لم يتم اختيار سجل بعد<br><small>احفظ مخالفة أو اضغط زر النماذج بجانب أي سجل</small></div></div></div>`; $('#doc-for').textContent = 'اختر سجلاً من السجلات أو احفظ مخالفة جديدة لإصدار نماذجها'; return; }
  const { kind, rec, type } = curDoc;
  $('#doc-for').textContent = `${rec.name} — ${kind === 'viol' ? rec.type : kind === 'att' ? rec.kind + ' ' + rec.exc : rec.text}`;
  $('#doc-bar').innerHTML = Object.entries(DOCS[kind]).map(([k, t]) => `<button class="subtab ${k === type ? 'on' : ''}" data-dt="${k}">${t}</button>`).join('') + `<button class="subtab" data-dt="__all">طباعة الكل</button>`;
  $('#doc-paper').innerHTML = buildDoc(kind, type, rec);
  $$('#doc-bar [data-dt]').forEach(b => b.onclick = () => {
    if (b.dataset.dt === '__all') {
      $('#doc-paper').innerHTML = Object.keys(DOCS[kind]).map(k => buildDoc(kind, k, rec)).join('<div style="page-break-after:always;height:24px"></div>');
      const v = $('#view-docs'); v.classList.add('printing'); window.print(); v.classList.remove('printing'); renderDoc(); return;
    }
    curDoc.type = b.dataset.dt; renderDoc();
  });
}
$('#doc-print').onclick = () => { if (!curDoc) return toast('لا يوجد مستند', true); const v = $('#view-docs'); v.classList.add('printing'); window.print(); v.classList.remove('printing'); };
$('#doc-img').onclick = async () => {
  if (!curDoc) return toast('لا يوجد مستند', true);
  if (!window.html2canvas) return toast('مكتبة الصور لم تُحمَّل بعد', true);
  const c = await html2canvas($('#paper'), { scale: 2, backgroundColor: '#fff' });
  const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = `${DOCS[curDoc.kind][curDoc.type]}-${curDoc.rec.name}.png`; a.click();
  toast('تم حفظ الصورة');
};

/* ---------------- Settings ---------------- */
function loadSettingsForm() { $$('[data-s]').forEach(i => i.value = S.settings[i.dataset.s] ?? ''); updHijriPreview(); }
function updHijriPreview() { $('#hijri-preview').textContent = 'التاريخ بعد التعديل: ' + hijri(); }
$('[data-s="hijriAdj"]').oninput = e => { S.settings.hijriAdj = +e.target.value || 0; updHijriPreview(); };
$('#btn-save-settings').onclick = () => {
  $$('[data-s]').forEach(i => S.settings[i.dataset.s] = i.type === 'number' ? +i.value : norm(i.value));
  persist('settings'); applyBranding(); tick(); ['v', 'a', 'p'].forEach(k => $(`#${k}-date`).value = hijri());
  toast('تم حفظ بيانات المدرسة');
};
function applyBranding() {
  $('#school-chip').textContent = S.settings.school || 'اسم المدرسة';
  $('#brand-mark').innerHTML = S.logo ? `<img src="${S.logo}" alt="">` : '<svg viewBox="0 0 24 24" fill="none" stroke="#063d2f" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
}
function refreshCounts() {
  $('#nav-rec-count').textContent = S.viol.length + S.att.length + S.pos.length;
  $('#nav-stu-count').textContent = S.students.length;
  const c = { 1: 0, 2: 0, 3: 0, 0: 0 }; S.students.forEach(s => c[s.grade || 0]++);
  $('#db-chips').innerHTML = `<span class="chip">الإجمالي: ${S.students.length}</span>` + Object.entries(GRADES).map(([k, v]) => `<span class="chip">${v}: ${c[k]}</span>`).join('') + (c[0] ? `<span class="chip" style="color:var(--amber)">غير محدد: ${c[0]}</span>` : '');
}
function dropZone(zone, input, onFile) {
  zone.onclick = () => input.click();
  zone.ondragover = e => { e.preventDefault(); zone.classList.add('drag'); };
  zone.ondragleave = () => zone.classList.remove('drag');
  zone.ondrop = e => { e.preventDefault(); zone.classList.remove('drag'); const f = e.dataTransfer.files[0]; if (f) onFile(f); };
  input.onchange = () => { if (input.files[0]) onFile(input.files[0]); input.value = ''; };
}
function gradeFrom(raw) {
  const s = norm(raw), d = s.replace(/\D/g, '');
  if (/الأول|اول|أول/.test(s)) return 1;
  if (/الثاني|ثاني/.test(s)) return 2;
  if (/الثالث|ثالث/.test(s)) return 3;
  if (d.startsWith('07')) return 1; if (d.startsWith('08')) return 2; if (d.startsWith('09')) return 3;
  if (['1', '2', '3'].includes(d)) return +d;
  if (['7', '8', '9'].includes(d)) return +d - 6;
  return 0;
}
async function importExcel(file) {
  if (!window.XLSX) return toast('مكتبة Excel لم تُحمَّل بعد — تحقق من الاتصال', true);
  try {
    const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' });
    let best = null;
    for (const n of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '', raw: false });
      const hi = rows.slice(0, 25).findIndex(r => r.some(c => /اسم\s*الطالب|^الاسم$/.test(norm(c))));
      if (hi >= 0 && (!best || rows.length > best.rows.length)) best = { rows, hi };
    }
    if (!best) return toast('لم يتم العثور على عمود "اسم الطالب" في الملف', true);
    const hd = best.rows[best.hi].map(norm);
    const col = (...p) => hd.findIndex(h => p.some(r => r.test(h)));
    const cN = col(/اسم\s*الطالب/, /^الاسم$/), cI = col(/رقم\s*الطالب/, /السجل\s*المدني|الهوية/), cG = col(/رقم\s*الصف/, /^الصف/), cS = col(/الفصل/, /الشعبة/), cP = col(/الجوال/, /الهاتف/, /جوال/);
    const list = [];
    const seen = new Set();
    for (const r of best.rows.slice(best.hi + 1)) {
      const name = norm(r[cN]);
      if (!name || /اسم\s*الطالب/.test(name)) continue;
      const st = { id: cI >= 0 ? norm(r[cI]) : '', name, grade: cG >= 0 ? gradeFrom(r[cG]) : 0, section: cS >= 0 ? norm(r[cS]).replace(/^0+(?=\d)/, '') : '', phone: cP >= 0 ? localPhone(r[cP]) : '' };
      if (seen.has(skey(st))) continue; seen.add(skey(st)); list.push(st);
    }
    if (!list.length) return toast('لم يتم استخراج أي طالب من الملف', true);
    list.sort((a, b) => (a.grade || 9) - (b.grade || 9) || (+a.section || 0) - (+b.section || 0) || a.section.localeCompare(b.section, 'ar') || a.name.localeCompare(b.name, 'ar'));
    const info = schoolInfo(wb);
    const fill = info.school && !S.settings.school;
    if (fill) { S.settings.school = info.school; persist('settings'); applyBranding(); loadSettingsForm(); }
    S.students = list; persist('students');
    importSummary(list, info, fill);
    confetti();
  } catch (e) { toast('تعذّر قراءة الملف: ' + e.message, true); }
}
/* رقم الجوال بصيغة محلية 05xxxxxxxx (يُحوَّل تلقائياً إلى 966 عند الإرسال بالواتساب) */
function localPhone(raw) {
  let p = String(raw ?? '').replace(/\D/g, '');
  if (p.startsWith('00')) p = p.slice(2);
  if (p.startsWith('966') && p.length === 12) return '0' + p.slice(3);
  if (p.startsWith('5') && p.length === 9) return '0' + p;
  return p;
}
/* بيانات المدرسة من ملفات نور (ورقة School Info: اسم المدرسة / مرحلة المدرسة) */
function schoolInfo(wb) {
  const out = { school: '', stage: '' };
  for (const n of wb.SheetNames) {
    for (const r of XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '', raw: false }).slice(0, 15)) {
      const cells = r.map(norm);
      cells.forEach((c, i) => {
        const v = cells.slice(i + 1).find(Boolean) || '';
        if (/^اسم\s*المدرسة$/.test(c) && !out.school) out.school = v;
        if (/^مرحلة\s*المدرسة$/.test(c) && !out.stage) out.stage = ({ 1: 'الابتدائية', 2: 'المتوسطة', 3: 'الثانوية' })[parseInt(v)] || v;
      });
    }
  }
  return out;
}
function importSummary(list, info, filledSchool) {
  const by = {};
  list.forEach(s => { const g = by[s.grade || 0] ||= {}; g[s.section || '—'] = (g[s.section || '—'] || 0) + 1; });
  const rows = Object.keys(by).sort((a, b) => (+a || 9) - (+b || 9)).map(g => {
    const secs = Object.entries(by[g]).sort((a, b) => (+a[0] || 0) - (+b[0] || 0));
    const total = secs.reduce((t, [, n]) => t + n, 0);
    return `<tr><td><b>${esc(GRADES[g] || 'غير محدد')}</b></td><td>${secs.length}</td><td>${total}</td><td style="font-size:.8rem;color:var(--muted)">${secs.map(([s, n]) => `<span class="chip" style="margin:2px">فصل ${esc(s)} — ${n}</span>`).join('')}</td></tr>`;
  }).join('');
  const withPhone = list.filter(s => s.phone).length;
  modal(`<h3>تم استيراد ${list.length} طالب بنجاح</h3>
    ${info.school ? `<p>المدرسة: <b>${esc(info.school)}</b>${info.stage ? ` — المرحلة ${esc(info.stage)}` : ''}${filledSchool ? ' <span class="chip">حُفظ في الإعدادات</span>' : ''}</p>` : ''}
    <div class="table-wrap" style="margin:10px 0"><table style="min-width:0"><thead><tr><th>الصف</th><th>الفصول</th><th>الطلاب</th><th>توزيع الفصول</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p style="font-size:.85rem;color:var(--muted)">أرقام الجوال: ${withPhone} من ${list.length}</p>
    <div class="actions" style="margin:0"><button class="btn btn-p" id="m-ok">تم</button></div>`);
  $('#m-ok').onclick = closeModal;
}
dropZone($('#drop-xl'), $('#file-xl'), importExcel);
dropZone($('#drop-logo'), $('#file-logo'), f => {
  if (!f.type.startsWith('image/')) return toast('الملف ليس صورة', true);
  const rd = new FileReader();
  rd.onload = () => {
    const img = new Image();
    img.onload = () => { const k = Math.min(1, 320 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); S.logo = c.toDataURL('image/png'); persist('logo'); applyBranding(); toast('تم حفظ الشعار'); };
    img.src = rd.result;
  };
  rd.readAsDataURL(f);
});
$('#btn-clear-logo').onclick = () => { S.logo = ''; persist('logo'); applyBranding(); toast('تم حذف الشعار'); };
$('#btn-clear-db').onclick = () => confirmBox('حذف قاعدة الطلاب', `سيتم حذف ${S.students.length} طالب من القاعدة (السجلات تبقى محفوظة).`, () => { S.students = []; persist('students'); toast('تم حذف القاعدة'); });
$('#btn-template').onclick = () => {
  if (!window.XLSX) return toast('مكتبة Excel لم تُحمَّل بعد', true);
  const ws = XLSX.utils.aoa_to_sheet([['اسم الطالب', 'رقم الطالب', 'رقم الصف', 'الفصل', 'الجوال'], ['محمد أحمد العتيبي', '1100000001', '0725', '1', '0500000000']]);
  const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] }; XLSX.utils.book_append_sheet(wb, ws, 'الطلاب'); XLSX.writeFile(wb, 'نموذج-قاعدة-الطلاب.xlsx');
};
$('#btn-backup').onclick = () => {
  const blob = new Blob([JSON.stringify({ app: 'sulook-pro', v: 1, at: new Date().toISOString(), ...S }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `sulook-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  toast('تم تنزيل النسخة الاحتياطية');
};
$('#btn-restore').onclick = () => $('#file-restore').click();
$('#file-restore').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (d.app !== 'sulook-pro') throw new Error('ملف غير متوافق');
    confirmBox('استعادة النسخة', 'سيتم استبدال جميع البيانات الحالية ببيانات النسخة الاحتياطية.', () => {
      ['students', 'viol', 'att', 'pos', 'logo'].forEach(k => S[k] = d[k] ?? S[k]);
      S.settings = Object.assign({}, DEFAULT_SETTINGS, d.settings);
      persist('students', 'viol', 'att', 'pos', 'settings', 'logo'); loadSettingsForm(); applyBranding(); toast('تمت الاستعادة بنجاح');
    }, 'استعادة');
  } catch (err) { toast('تعذّرت الاستعادة: ' + err.message, true); }
};
$('#btn-wipe').onclick = () => confirmBox('مسح جميع البيانات', 'سيتم مسح الطلاب وجميع السجلات والإعدادات من هذا المتصفح نهائياً. ننصح بأخذ نسخة احتياطية أولاً.', () => {
  Object.keys(localStorage).filter(k => k.startsWith('sp_') && k !== 'sp_theme').forEach(k => localStorage.removeItem(k));
  location.reload();
}, 'مسح الكل');

/* ---------------- Demo data ---------------- */
$('#btn-demo').onclick = () => {
  const go_ = () => {
    const first = ['محمد', 'عبدالله', 'فهد', 'خالد', 'سعود', 'عبدالرحمن', 'فيصل', 'تركي', 'نواف', 'سلطان', 'ماجد', 'يوسف', 'إبراهيم', 'عمر', 'علي', 'حمد', 'بندر', 'راكان', 'زياد', 'مشاري', 'ريان', 'أنس', 'مالك', 'هشام'];
    const mid = ['أحمد', 'سعد', 'ناصر', 'صالح', 'عبدالعزيز', 'محمد', 'سليمان', 'حسن', 'منصور', 'عادل'];
    const fam = ['العتيبي', 'القحطاني', 'الغامدي', 'الزهراني', 'الشهري', 'الحربي', 'المطيري', 'الدوسري', 'الشمري', 'السلمي', 'الثقفي', 'الجهني', 'البقمي', 'المالكي', 'الأحمدي'];
    const rnd = a => a[Math.floor(Math.random() * a.length)];
    const st = [];
    for (let g = 1; g <= 3; g++) for (let sec = 1; sec <= 3; sec++) for (let i = 0; i < 12; i++) st.push({ id: String(1100000000 + st.length * 37 + 11), name: `${rnd(first)} ${rnd(mid)} ${rnd(fam)}`, grade: g, section: String(sec), phone: '05' + String(Math.floor(1e7 + Math.random() * 9e7)) });
    S.students = st; S.viol = []; S.att = []; S.pos = [];
    const weights = [1, 1, 1, 1, 1, 1, 2, 2, 3, 3, 4, 5];
    for (let i = 0; i < 70; i++) {
      const s = rnd(st), deg = rnd(weights), ts = Date.now() - Math.floor(Math.random() * 16) * DAY - Math.floor(Math.random() * 6) * 36e5;
      const n = S.viol.filter(v => v.sid === skey(s) && v.degree === deg).length;
      S.viol.push({ uid: uid(), ...snapshot(s), degree: deg, type: rnd(DEGREES[deg].items), desc: '', teacher: '', deduct: DEGREES[deg].deduct, procNo: n, proc: procLabel(deg, n), ts, date: hijri(ts) });
    }
    for (let i = 0; i < 90; i++) { const s = rnd(st), ts = Date.now() - Math.floor(Math.random() * 14) * DAY; S.att.push({ uid: uid(), ...snapshot(s), kind: Math.random() > .4 ? 'غياب' : 'تأخر', exc: Math.random() > .6 ? 'بعذر' : 'بدون عذر', days: 1 + Math.floor(Math.random() * 2), notes: '', ts, date: hijri(ts) }); }
    const items = POSITIVE_GROUPS.flatMap(g => g.items);
    for (let i = 0; i < 40; i++) { const s = rnd(st), it = rnd(items), ts = Date.now() - Math.floor(Math.random() * 14) * DAY; S.pos.push({ uid: uid(), ...snapshot(s), mode: 'pos', text: it.t, points: it.p, teacher: '', compFor: [], ts, date: hijri(ts) }); }
    S.viol.slice(0, 8).forEach(v => { const ts = v.ts + DAY; S.pos.push({ uid: uid(), sid: v.sid, stuId: v.stuId, name: v.name, grade: v.grade, section: v.section, phone: v.phone, mode: 'comp', text: 'المشاركة في الإذاعة', points: v.deduct, teacher: '', compFor: [v.uid], ts, date: hijri(ts) }); });
    persist('students', 'viol', 'att', 'pos');
    toast('تم تحميل بيانات تجريبية (108 طالب)'); confetti(); go('dashboard');
  };
  if (S.students.length || S.viol.length) confirmBox('تحميل بيانات تجريبية', 'سيتم استبدال الطلاب والسجلات الحالية ببيانات تجريبية للعرض.', go_, 'تحميل'); else go_();
};

/* ---------------- Init ---------------- */
['v', 'a', 'p'].forEach(k => $(`#${k}-date`).value = hijri());
loadSettingsForm(); applyBranding(); refreshCounts(); tick(); updAtt(); updateVProc();
let booted = false;
const boot = () => { if (booted) return; booted = true; $('#loader').classList.add('done'); renderDashboard(); };
addEventListener('load', () => setTimeout(boot, 1300));
setTimeout(boot, 4000);
addEventListener('storage', e => { if (e.key?.startsWith('sp_')) location.reload(); });
