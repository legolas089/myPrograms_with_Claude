// <부품 이름> — 파라미터 빌드 스크립트
// 실행: await cad.run('models/<project>.build.js')
// 치수 변경: cad.params({ <이름>: <값> }) — 모델·형상 검사·치수 검증표가 함께 갱신된다
// 좌표: <원점·축·조립 기준을 한 줄로. 예: 설치면 = z 0, 축 = Z, 볼트 구멍 (±pitch/2, ±pitch/2)>
//
// 이 파일은 .claude/skills/cad-modeler 의 템플릿이다. models/<project>.build.js 로 복사해 고쳐 쓴다.

// 기능 하나마다 형상 검사 — 오류·경고가 있으면 그 자리에서 멈춘다
const step = (label, ids) => {
  const c = cad.check(...[].concat(ids));
  if (!c.ok) throw new Error(`[${label}] 형상 검사 실패:\n` + c.issues.map(i => `  ${i.id} ${i.name}: [${i.level}] ${i.message}`).join('\n'));
  console.log(`✓ ${label}`);
  return ids;
};

cad.newScene();

// ── 1. 파라미터 · 규칙 ── 도면·요청의 치수는 전부 이름 있는 파라미터로, note 에 출처를 적는다
cad.params({
  plate_w:  { value: 56, unit: 'mm', note: '외곽 56×56' },
  corner_R: { value: 5,  unit: 'mm', note: '외곽 모서리 R5' },
  plate_t:  { value: 8,  unit: 'mm', note: '두께' },
  hole_d:   { value: 3.4, unit: 'mm', note: 'M3 통과 구멍' },
  pitch:    { value: 45, unit: 'mm', note: '구멍 간격 45×45' },
  seg:      { value: 64, unit: '',   note: '원 분할 수 (메쉬용 — 수치 문제 시 자동 조정)', role: 'mesh' },
});
cad.rule('hole_wall', 'plate_w / 2 - pitch / 2 >= hole_d / 2 + 1.5', '구멍과 외곽 사이 벽 1.5 mm 이상');
cad.rule('corner_ok', 'corner_R >= 0.5 && corner_R < plate_w / 2 - pitch / 2', '모서리 R 은 0.5 mm 이상, 구멍 중심보다 바깥');

// ── 2. 스케치 ── 필렛·접선은 손으로 계산하지 않고 geo.profile 로
cad.sketch('outline', `
  const h = plate_w / 2, R = corner_R;
  return geo.profile([-h, -h], { fillet: R })
    .line([h, -h]).fillet(R).line([h, h]).fillet(R).line([-h, h]).fillet(R)
    .close().points({ tol: 0.02 });
`);

// ── 3. 형상 ── 빼는 형상은 판 위아래로 1 mm 씩 더 길게 (같은 평면끼리 맞닿는 Boolean 금지)
let part = step('판', cad.add('extrude', { points: '=sketch.outline()', height: '=plate_t', twist: 0, slices: 1 }, { name: 'Plate' }));
const hole = cad.add('cylinder', { radius: '=hole_d / 2', height: '=plate_t + 2', segments: '=seg' },
  { pos: ['=pitch / 2', '=pitch / 2', '=plate_t / 2'], name: 'Hole' });
const holes = cad.pattern(hole, { count: 4, angle: 360 }, { name: 'Holes ×4' });   // Z축 둘레 90° 간격
part = step('구멍 4개', cad.boolean('subtract', part, holes, 'Part'));

// ── 4. 도면 치수 검증표 ── 측정 위치는 부품 bbox 기준 (사람이 화면에서 부품을 옮겨도 같은 곳을 잰다)
const P = "cad.find('Part')";
const z0 = `cad.bbox(...${P}).min[2]`;
const smallHoles = `cad.section({ z: ${z0} + plate_t / 2 }, ${P}).loops.filter(l => l.hole && l.circle && l.circle.d < 10)`;
cad.spec('두께', { expect: '=plate_t', measure: `cad.bbox(...${P}).size[2]`, tol: 0.01 });
cad.spec('외곽', { expect: '=plate_w', measure: `cad.bbox(...${P}).size[0]`, tol: 0.01 });
cad.spec('구멍 Φ', { expect: '=hole_d', measure: `Math.max(...${smallHoles}.map(l => l.circle.d))`, tol: 0.05 });
cad.spec('구멍 간격', { expect: '=pitch', tol: 0.05,
  measure: `(() => { const xs = ${smallHoles}.map(l => (l.bbox.min[0] + l.bbox.max[0]) / 2); return Math.max(...xs) - Math.min(...xs); })()` });

// ── 5. (선택) 기존 STEP 을 참조로 붙이기 ── 회전 후 pos 에 수식을 걸면 파라미터를 따라 움직인다
// const ref = await cad.importStep('models/<기존>.stp');
// cad.rotate(ref, [-90, 0, 0]);                                           // 축 방향은 analyze_step.js 결과로 정한다
// for (const id of ref) cad.update(id, { pos: [0, 0, '=plate_t'] });     // 노드 원점 기준 — bbox 로 확인할 것

step('전체', [part]);
cad.view('iso');
return { part, specs: cad.specs().table };
