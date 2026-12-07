(function () {
  'use strict';
  const Core = window.NeoRunnerRoofs;
  if (!Core) throw new Error('engine missing');
  const C = Core.CONFIG;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return;
  const $ = (id) => document.getElementById(id);
  let state = Core.newGame(), lastTime = 0, best = 0, lastPhase = '';
  let dimAngle = 0, dimTarget = 0;
  const DIM = Math.PI / 2, DIM_SPEED = 2.8;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  try { best = Number(localStorage.getItem('yugatneo.runner.roofs.best.v1')) || 0; } catch (_) {}
  function saveBest(score) {
    if (!Number.isFinite(score) || score < best) return;
    best = Math.floor(score);
    try { localStorage.setItem('yugatneo.runner.roofs.best.v1', String(best)); } catch (_) {}
  }
  function digits(n) { return String(Math.max(0, Math.floor(n))).padStart(5, '0'); }
  function resize() {
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(C.WIDTH * dpr);
    canvas.height = Math.round(C.HEIGHT * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const vp = document.getElementById('viewport');
    if (!vp) return;
    const aw = vp.clientWidth || C.WIDTH, ah = vp.clientHeight || C.HEIGHT;
    const aspect = C.WIDTH / C.HEIGHT;
    let w, h;
    if (document.fullscreenElement || document.documentElement.classList.contains('css-fullscreen')) {
      if (aw / ah > aspect) { w = aw; h = w / aspect; } else { h = ah; w = h * aspect; }
    } else if (aw / ah > aspect) { h = ah; w = h * aspect; } else { w = aw; h = w / aspect; }
    canvas.style.width = Math.round(w) + 'px';
    canvas.style.height = Math.round(h) + 'px';
  }
  resize();
  window.addEventListener('resize', resize, { passive: true });
  function message(t) { const el = $('status'); if (el) el.textContent = t; }
  function draw() {
    const dpr = canvas.width / C.WIDTH;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, C.WIDTH, C.HEIGHT);
    ctx.save();
    if (Math.abs(dimAngle) > 0.002) {
      ctx.translate(C.WIDTH * 0.5, C.HEIGHT * 0.5);
      ctx.rotate(-dimAngle);
      ctx.translate(-C.WIDTH * 0.5, -C.HEIGHT * 0.5);
    }
    const wall = state.plane === 'wall';
    ctx.fillStyle = wall ? 'rgba(20,40,28,0.9)' : '#0a0a0a';
    ctx.fillRect(0, C.STREET, C.WIDTH, C.HEIGHT - C.STREET);
    ctx.strokeStyle = wall ? 'rgba(120,255,160,0.35)' : 'rgba(255,255,255,0.2)';
    ctx.beginPath(); ctx.moveTo(0, C.STREET); ctx.lineTo(C.WIDTH, C.STREET); ctx.stroke();
    if (wall && !reduceMotion) {
      ctx.font = '14px monospace';
      for (let i = 0; i < 36; i++) {
        const x = (i * 37 + state.time * 40) % C.WIDTH;
        const y = (i * 53 + state.time * 90) % C.HEIGHT;
        ctx.fillStyle = 'rgba(100,255,140,' + (0.15 + (i % 5) * 0.08) + ')';
        ctx.fillText(String((i * 7) % 10), x, y);
      }
    }
    for (const r of state.roofs) {
      ctx.fillStyle = wall ? 'rgba(30,55,40,0.95)' : '#111';
      ctx.fillRect(r.x, r.top, r.w, C.STREET - r.top);
      ctx.strokeStyle = wall ? '#8dffb0' : '#fff';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(r.x, r.top); ctx.lineTo(r.x + r.w, r.top); ctx.stroke();
      ctx.fillStyle = wall ? 'rgba(80,200,120,0.15)' : 'rgba(255,255,220,0.08)';
      for (let wy = r.top + 16; wy < C.STREET - 20; wy += 22)
        for (let wx = r.x + 10; wx < r.x + r.w - 16; wx += 22) ctx.fillRect(wx, wy, 10, 12);
    }
    for (const o of state.obstacles) {
      const x = o.x, y = o.top - o.h;
      ctx.strokeStyle = wall ? '#b6ffd0' : '#fff';
      ctx.lineWidth = 2.5;
      if (o.type === 'antenna') {
        ctx.beginPath(); ctx.moveTo(x + o.w / 2, o.top); ctx.lineTo(x + o.w / 2, y); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x, y + 10); ctx.lineTo(x + o.w / 2, y); ctx.lineTo(x + o.w, y + 10); ctx.stroke();
      } else {
        ctx.strokeRect(x, y, o.w, o.h);
      }
    }
    for (const pr of state.portals) {
      ctx.save();
      ctx.strokeStyle = wall || state.boost > 0 ? '#a8ffc4' : '#fff';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 10]);
      ctx.lineDashOffset = reduceMotion ? 0 : -state.time * 40;
      ctx.beginPath(); ctx.ellipse(pr.x, pr.y, pr.rx, pr.ry, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    for (const d of state.drones) {
      ctx.strokeStyle = wall ? '#9fffb8' : '#e8e8e8';
      ctx.lineWidth = 2;
      ctx.strokeRect(d.x, d.y, d.w, d.h);
    }
    const p = state.player, jump = !Core.grounded(state), phase = Math.sin(state.time * 18);
    const stride = jump ? 4 : phase * 10;
    ctx.save();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.shadowColor = wall ? '#70ffa1' : '#fff';
    ctx.shadowBlur = wall ? 12 : 0;
    ctx.beginPath(); ctx.arc(p.x, p.y + 10, 8, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(p.x, p.y + 18); ctx.lineTo(p.x, p.y + 38); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(p.x, p.y + 24); ctx.lineTo(p.x - 14, p.y + 32); ctx.moveTo(p.x, p.y + 24); ctx.lineTo(p.x + 14, p.y + 32); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(p.x, p.y + 38); ctx.lineTo(p.x - 10, p.y + 52 + stride); ctx.moveTo(p.x, p.y + 38); ctx.lineTo(p.x + 10, p.y + 52 - stride); ctx.stroke();
    ctx.restore();
    ctx.restore();
    if (state.flash > 0) {
      ctx.fillStyle = 'rgba(140,255,180,' + (state.flash * 0.45) + ')';
      ctx.fillRect(0, 0, C.WIDTH, C.HEIGHT);
    }
  }
  function frame(t) {
    const dt = Math.min(0.033, (t - lastTime) / 1000 || 0.016);
    lastTime = t;
    if (state.phase === 'running') {
      Core.step(state, dt);
      if (state.plane === 'wall') dimTarget = DIM; else dimTarget = 0;
      const da = dimTarget - dimAngle;
      dimAngle += Math.sign(da) * Math.min(Math.abs(da), DIM_SPEED * dt);
      if (state.boost <= 0 && state.plane === 'wall') Core.exitWallPlane(state);
    }
    draw();
    const scoreEl = $('score'), bestEl = $('best'), powerEl = $('power');
    if (scoreEl) scoreEl.textContent = digits(state.score);
    if (bestEl) bestEl.textContent = digits(best);
    if (powerEl) powerEl.textContent = state.plane === 'wall' ? 'СТЕНА' : (state.boost > 0 ? 'БУСТ' : 'КРЫШИ');
    if (state.phase !== lastPhase) {
      lastPhase = state.phase;
      const title = $('prompt-title'), detail = $('prompt-detail'), prompt = $('prompt');
      if (state.phase === 'ready') {
        if (title) title.textContent = 'КРЫШИ ГОРОДА';
        if (detail) detail.textContent = 'Прыгай по крышам. Портал открывает бег по стене.';
        if (prompt) prompt.hidden = false;
        message('Готов. ↑ / пробел / касание — прыжок · F — полный экран.');
      } else if (state.phase === 'paused') {
        if (title) title.textContent = 'ПАУЗА';
        if (detail) detail.textContent = 'Нажми паузу снова или прыжок.';
        if (prompt) prompt.hidden = false;
        message('Пауза.');
      } else if (state.phase === 'over') {
        saveBest(state.score);
        if (title) title.textContent = 'ПАДЕНИЕ';
        if (detail) detail.textContent = 'Очки: ' + Math.floor(state.score) + '. R или кнопка — заново.';
        if (prompt) prompt.hidden = false;
        message('Игра окончена. Рекорд: ' + Math.floor(best));
      } else {
        if (prompt) prompt.hidden = true;
        message(state.plane === 'wall' ? 'Плоскость стены · двойной прыжок' : 'Бег по крышам');
      }
    }
    requestAnimationFrame(frame);
  }
  function doJump() { Core.jump(state); }
  function doPause() {
    if (state.phase === 'running') Core.pause(state);
    else if (state.phase === 'paused') Core.start(state);
  }
  function doRestart() { state = Core.newGame(); dimAngle = 0; dimTarget = 0; lastPhase = ''; message('Новый забег.'); }
  function toggleFs() {
    const el = document.documentElement;
    if (document.fullscreenElement) {
      document.exitFullscreen?.() || document.webkitExitFullscreen?.();
      el.classList.remove('css-fullscreen');
    } else {
      const req = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
      if (req) req.call(el).catch(() => el.classList.add('css-fullscreen'));
      else el.classList.add('css-fullscreen');
      try { screen.orientation?.lock?.('landscape'); } catch (_) {}
    }
    setTimeout(resize, 120);
  }
  $('jump')?.addEventListener('click', doJump);
  $('pause')?.addEventListener('click', doPause);
  $('restart')?.addEventListener('click', doRestart);
  $('fullscreen')?.addEventListener('click', toggleFs);
  $('fullscreenTop')?.addEventListener('click', toggleFs);
  canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); doJump(); });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.key === 'w' || e.key === 'W') { e.preventDefault(); doJump(); }
    if (e.code === 'KeyP') doPause();
    if (e.code === 'KeyR') doRestart();
    if (e.code === 'KeyF') toggleFs();
  });
  document.addEventListener('fullscreenchange', resize);
  requestAnimationFrame(frame);
})();
