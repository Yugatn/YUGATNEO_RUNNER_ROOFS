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
  const DIM = Math.PI / 2, DIM_SPEED = 3.2;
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

  function drawObstacle(o, wall) {
    const x = o.x, y = o.top - o.h;
    ctx.strokeStyle = wall ? '#b6ffd0' : '#fff';
    ctx.lineWidth = 2.4;
    if (o.type === 'antenna') {
      ctx.beginPath();
      ctx.moveTo(x + o.w / 2, o.top);
      ctx.lineTo(x + o.w / 2, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y + 12);
      ctx.lineTo(x + o.w / 2, y);
      ctx.lineTo(x + o.w, y + 12);
      ctx.stroke();
    } else if (o.type === 'pipe') {
      ctx.strokeRect(x, y, o.w, o.h);
      ctx.beginPath();
      ctx.moveTo(x - 4, y + 8);
      ctx.lineTo(x + o.w + 4, y + 8);
      ctx.stroke();
    } else if (o.type === 'solar') {
      ctx.strokeRect(x, y, o.w, o.h);
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(x + (o.w * i) / 4, y);
        ctx.lineTo(x + (o.w * i) / 4, y + o.h);
        ctx.stroke();
      }
    } else {
      ctx.strokeRect(x, y, o.w, o.h);
      if (o.type === 'vent') {
        for (let i = 1; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(x + 4, y + (o.h * i) / 3);
          ctx.lineTo(x + o.w - 4, y + (o.h * i) / 3);
          ctx.stroke();
        }
      }
    }
  }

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

    ctx.fillStyle = wall ? 'rgba(18,38,28,0.92)' : '#0a0a0a';
    ctx.fillRect(0, C.STREET, C.WIDTH, C.HEIGHT - C.STREET);
    ctx.strokeStyle = wall ? 'rgba(120,255,160,0.35)' : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(0, C.STREET);
    ctx.lineTo(C.WIDTH, C.STREET);
    ctx.stroke();

    if (wall && !reduceMotion) {
      ctx.font = '13px monospace';
      for (let i = 0; i < 42; i++) {
        const x = (i * 41 + state.time * 55) % C.WIDTH;
        const y = (i * 47 + state.time * 95) % C.HEIGHT;
        ctx.fillStyle = 'rgba(90,255,140,' + (0.12 + (i % 6) * 0.06) + ')';
        ctx.fillText(String((i * 11 + Math.floor(state.time * 3)) % 10), x, y);
      }
    }

    if (!wall) {
      for (const r of state.roofs) {
        ctx.fillStyle = '#111';
        ctx.fillRect(r.x, r.top, r.w, C.STREET - r.top);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(r.x, r.top);
        ctx.lineTo(r.x + r.w, r.top);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,220,0.07)';
        for (let wy = r.top + 16; wy < C.STREET - 18; wy += 22)
          for (let wx = r.x + 10; wx < r.x + r.w - 14; wx += 22)
            ctx.fillRect(wx, wy, 9, 11);
      }
    } else {
      for (const L of state.ledges) {
        ctx.fillStyle = 'rgba(30,60,42,0.9)';
        ctx.fillRect(L.x, L.y, L.w, L.h);
        ctx.strokeStyle = '#8dffb0';
        ctx.lineWidth = 2;
        ctx.strokeRect(L.x, L.y, L.w, L.h);
      }
    }

    for (const o of state.obstacles) drawObstacle(o, wall);

    for (const pr of state.portals) {
      ctx.save();
      ctx.strokeStyle = wall || state.boost > 0 ? '#a8ffc4' : '#fff';
      ctx.lineWidth = 3;
      ctx.setLineDash([11, 9]);
      ctx.lineDashOffset = reduceMotion ? 0 : -state.time * 48;
      ctx.beginPath();
      ctx.ellipse(pr.x, pr.y, pr.rx, pr.ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    for (const d of state.drones) {
      ctx.strokeStyle = wall ? '#9fffb8' : '#e0e0e0';
      ctx.lineWidth = 2;
      ctx.strokeRect(d.x, d.y, d.w, d.h);
      ctx.beginPath();
      ctx.moveTo(d.x + 4, d.y + d.h / 2);
      ctx.lineTo(d.x - 6, d.y + d.h / 2 - 6);
      ctx.moveTo(d.x + 4, d.y + d.h / 2);
      ctx.lineTo(d.x - 6, d.y + d.h / 2 + 6);
      ctx.moveTo(d.x + d.w - 4, d.y + d.h / 2);
      ctx.lineTo(d.x + d.w + 6, d.y + d.h / 2 - 6);
      ctx.moveTo(d.x + d.w - 4, d.y + d.h / 2);
      ctx.lineTo(d.x + d.w + 6, d.y + d.h / 2 + 6);
      ctx.stroke();
    }

    const p = state.player;
    const jump = !Core.grounded(state);
    const phase = Math.sin(state.time * 18);
    const stride = jump ? 5 : phase * 11;
    ctx.save();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.shadowColor = wall ? '#70ffa1' : (state.combo > 1 ? '#aaffcc' : '#fff');
    ctx.shadowBlur = wall ? 14 : (state.combo > 2 ? 8 : 0);
    ctx.beginPath();
    ctx.arc(p.x, p.y + 10, 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + 18);
    ctx.lineTo(p.x, p.y + 38);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + 24);
    ctx.lineTo(p.x - 14, p.y + 32);
    ctx.moveTo(p.x, p.y + 24);
    ctx.lineTo(p.x + 14, p.y + 32);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + 38);
    ctx.lineTo(p.x - 10, p.y + 52 + stride);
    ctx.moveTo(p.x, p.y + 38);
    ctx.lineTo(p.x + 10, p.y + 52 - stride);
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    if (state.flash > 0) {
      ctx.fillStyle = 'rgba(140,255,180,' + (state.flash * 0.42) + ')';
      ctx.fillRect(0, 0, C.WIDTH, C.HEIGHT);
    }

    if (state.combo > 1 && state.phase === 'running') {
      ctx.fillStyle = 'rgba(160,255,190,0.85)';
      ctx.font = 'bold 18px ui-monospace,monospace';
      ctx.fillText('x' + state.combo, C.WIDTH - 70, 36);
    }
  }

  function frame(t) {
    const dt = Math.min(0.033, (t - lastTime) / 1000 || 0.016);
    lastTime = t;
    if (state.phase === 'running') {
      Core.step(state, dt);
      if (state.plane === 'wall') dimTarget = DIM;
      else dimTarget = 0;
      const da = dimTarget - dimAngle;
      dimAngle += Math.sign(da) * Math.min(Math.abs(da), DIM_SPEED * dt);
      if (state.boost <= 0 && state.plane === 'wall') Core.exitWallPlane(state);
    }
    draw();
    const scoreEl = $('score'), bestEl = $('best'), powerEl = $('power');
    if (scoreEl) scoreEl.textContent = digits(state.score);
    if (bestEl) bestEl.textContent = digits(best);
    if (powerEl) {
      if (state.plane === 'wall') powerEl.textContent = 'СТЕНА';
      else if (state.boost > 0) powerEl.textContent = 'БУСТ';
      else if (state.combo > 1) powerEl.textContent = 'x' + state.combo;
      else powerEl.textContent = 'КРЫШИ';
    }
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
        message(state.plane === 'wall' ? 'Плоскость стены · леджи · двойной прыжок' : 'Бег по крышам · удержание = выше прыжок');
      }
    }
    requestAnimationFrame(frame);
  }

  function doJump() { Core.jump(state); }
  function doRelease() { if (Core.releaseJump) Core.releaseJump(state); }
  function doPause() {
    if (state.phase === 'running') Core.pause(state);
    else if (state.phase === 'paused') Core.start(state);
  }
  function doRestart() {
    state = Core.newGame();
    dimAngle = 0;
    dimTarget = 0;
    lastPhase = '';
    message('Новый забег.');
  }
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
  canvas.addEventListener('pointerup', doRelease);
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      e.preventDefault();
      doJump();
    }
    if (e.code === 'KeyP') doPause();
    if (e.code === 'KeyR') doRestart();
    if (e.code === 'KeyF') toggleFs();
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.key === 'w' || e.key === 'W') doRelease();
  });
  document.addEventListener('fullscreenchange', resize);
  requestAnimationFrame(frame);
})();
