  // ── 스케치 도우미: cad.sketch 본문 맨 위에 붙여 쓴다 (스케치 안에서는 D·sqrt 가 없으니 Math 를 쓴다) ──
  // tangent(c1, r1, c2, r2, pick): 두 원의 공통 외접선 두 개 중 pick(법선) 이 큰 쪽의 접점 [원1 위, 원2 위]
  //   예: 왼쪽 바깥 선 → pick = n => -n[0], 오른쪽 아래 선 → pick = n => n[0] - n[1]
  const tangent = (c1, r1, c2, r2, pick) => {
    const d = geo.sub(c2, c1), L = geo.len(d), u = geo.mul(d, 1 / L), ca = (r1 - r2) / L, sa = Math.sqrt(1 - ca * ca);
    const ns = [1, -1].map(k => [u[0] * ca - k * u[1] * sa, u[1] * ca + k * u[0] * sa]);
    const n = pick(ns[0]) > pick(ns[1]) ? ns[0] : ns[1];
    return [geo.add(c1, geo.mul(n, r1)), geo.add(c2, geo.mul(n, r2))];
  };
  // meet(c1, r1, c2, r2, pick): 두 원의 교점 두 개 중 pick(점) 이 큰 쪽. 예: 아래쪽 교점 → pick = q => -q[1]
  const meet = (c1, r1, c2, r2, pick) => {
    const d = geo.sub(c2, c1), L = geo.len(d), u = geo.mul(d, 1 / L), a = (r1 * r1 - r2 * r2 + L * L) / (2 * L), h = Math.sqrt(r1 * r1 - a * a);
    const P = geo.add(c1, geo.mul(u, a)), n = [-u[1], u[0]];
    const ps = [geo.add(P, geo.mul(n, h)), geo.sub(P, geo.mul(n, h))];
    return pick(ps[0]) > pick(ps[1]) ? ps[0] : ps[1];
  };
  // lineY(c, r, y, pick): 원과 수평선 y 의 교점 중 pick(x) 가 큰 쪽의 [x, y]
  const lineY = (c, r, y, pick) => {
    const w = Math.sqrt(r * r - (y - c[1]) ** 2), xs = [c[0] - w, c[0] + w];
    return [pick(xs[0]) > pick(xs[1]) ? xs[0] : xs[1], y];
  };
