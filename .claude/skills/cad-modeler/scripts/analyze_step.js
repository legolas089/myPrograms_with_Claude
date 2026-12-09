// STEP(또는 아무 노드) 형상 개요 — 축을 따라 단면을 훑어 같은 단면이 이어지는 구간별로 외곽·구멍을 요약한다
// 사용: 이 파일 내용을 그대로 javascript 실행 도구에 넣는다. 맨 위 IDS·AXIS 만 바꾸면 된다
// 결과는 텍스트 줄 배열. '=' 와 '&' 를 쓰지 않는다 (Chrome 확장이 'a=b&c=d' 모양 출력을 쿠키·쿼리 문자열로 보고 막는다)
const IDS = null;             // null → 장면의 STEP 노드 전부. 예: cad.find('NutFlange')
const AXIS = null;            // null → 자동 추정. 'x' | 'y' | 'z' 로 지정 가능
const STATIONS = 60;          // 축 방향 단면 수 (구간 경계는 이분법으로 0.01 mm 까지 다시 찾는다)
const R = v => Math.round(v * 100) / 100;
const D05 = v => Math.round(v * 20) / 20;   // 지름은 0.05 mm 단위로 묶는다 (Φ7 과 Φ6.99 를 같은 구멍으로)

const ids = IDS || cad.list().filter(n => n.type === 'step').map(n => n.id);
if (!ids.length) throw new Error('분석할 노드가 없음 — IDS 를 지정하거나 STEP 을 먼저 불러올 것');
const bb = cad.bbox(...ids);
const AX = ['x', 'y', 'z'], s = bb.size;

// 축 추정: 두 변이 같고(정사각·원) 나머지 하나가 다르면 그 축, 아니면 가장 얇은 축 (판 두께 방향)
let ax = AXIS ? AX.indexOf(AXIS) : [0, 1, 2].find(i => {
  const [a, b] = [0, 1, 2].filter(j => j !== i);
  return Math.abs(s[a] - s[b]) < 0.01 * Math.max(s[a], s[b]) && Math.abs(s[i] - s[a]) > 0.05 * s[a];
});
if (ax === undefined || ax < 0) ax = s.indexOf(Math.min(...s));
const [u, v] = [0, 1, 2].filter(j => j !== ax);
const lo = bb.min[ax], hi = bb.max[ax];
const span = (l, k) => Math.abs(l.bbox.max[k] - l.bbox.min[k]);   // loop bbox 의 min/max 는 3D, 축 순서가 뒤집혀 있을 수 있다
const mid = (l, k) => (l.bbox.max[k] + l.bbox.min[k]) / 2;

const sig = t => {
  const sec = cad.section({ [AX[ax]]: t }, ids);
  if (!sec.loops.length) return { key: '빈 단면', text: '빈 단면' };
  const outer = sec.loops.filter(l => !l.hole).map(l => `${R(span(l, u))}×${R(span(l, v))}${l.circle && l.circle.dev < 0.05 ? ` (Φ${R(l.circle.d)})` : ''}`);
  const groups = {};
  for (const l of sec.loops.filter(l => l.hole)) {
    const round = l.circle && l.circle.dev < 0.05;
    // 원이 아니면 같은 넓이 원의 지름(~Φ) — 나사산·육각·D컷 구멍 등
    const d = D05(round ? l.circle.d : Math.sqrt(4 * l.area / Math.PI));
    (groups[(round ? 'Φ' : '~Φ') + d] ||= []).push([R(mid(l, u)), R(mid(l, v))]);
  }
  const hs = Object.entries(groups).map(([d, cs]) =>
    cs.length === 1 && Math.hypot(cs[0][0] - bb.center[u], cs[0][1] - bb.center[v]) < 0.5 ? `${d} 중심${d.startsWith('~') ? ' (원 아님 — 나사산·다각형 의심)' : ''}`
      : `${d} ×${cs.length} @ ${cs.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(c => `(${c[0]}, ${c[1]})`).join(' ')}`);
  const key = outer.map(o => o.replace(/\.\d+/g, '')).join('|') + '#' + Object.entries(groups).map(([d, cs]) => d + 'x' + cs.length).sort().join('|');
  return { key, text: `외곽 ${outer.join(', ')}${hs.length ? ' · 구멍 ' + hs.join(' · ') : ''}` };
};

// 단면이 바뀌는 높이를 두 단면 사이에서 이분법으로 찾는다
const edge = (a, b, keyA) => { for (let i = 0; i < 14 && b - a > 0.01; i++) { const m = (a + b) / 2; if (sig(m).key === keyA) a = m; else b = m; } return (a + b) / 2; };

const rows = [];
let prevT = null;
for (let k = 0; k < STATIONS; k++) {
  const t = lo + (hi - lo) * (k + 0.5) / STATIONS;
  const g = sig(t);
  const last = rows[rows.length - 1];
  if (last && last.key === g.key) last.to = t;
  else {
    if (last) last.end = edge(prevT, t, last.key);
    rows.push({ ...g, start: last ? last.end : lo, to: t });
  }
  prevT = t;
}
rows[rows.length - 1].end = hi;
const out = [
  `노드 ${ids.join(', ')} · bbox ${s.map(R).join(' × ')} (min ${bb.min.map(R).join(', ')})`,
  `축: ${AX[ax].toUpperCase()} ${R(lo)} ~ ${R(hi)}${AXIS ? '' : ' (자동 추정)'} — 구멍 좌표는 세계 좌표 (${AX[u]}, ${AX[v]}), '중심' 은 bbox 중심 (${R(bb.center[u])}, ${R(bb.center[v])})`,
  ...rows.map(r => `${AX[ax]} ${R(r.start)} ~ ${R(r.end)} (두께 ${R(r.end - r.start)}): ${r.text}`),
];
if (rows.length > 12) out.push(`구간이 ${rows.length}개 — 필렛·모따기·테이퍼처럼 단면이 연속으로 바뀌는 곳은 짧은 구간이 여러 개 생긴다`);
out
