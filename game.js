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
  const DIM = Math.PI / 2, DIM_SPEED = 3.4;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  try { best = Number(localStorage.getItem('yugatneo.runner.razor.best.v1')) || 0; } catch (_) {}

  function saveBest(score) {
    if (!Number.isFinite(score) || score < best) return;
    best = Math.floor(score);
    try { localStorage.setItem('yugatneo.runner.razor.best.v1', String(best)); } catch (_) {}
  }
  function digits(n) { return String(Math.max(0, Math.floor(n))).padStart(5, '0'); }

  let resizeTimer = 0;
  function resize() {
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const bw = Math.round(C.WIDTH * dpr);
    const bh = Math.round(C.HEIGHT * dpr);
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const vp = document.getElementById('viewport');
    if (!vp) return;
    const aw = Math.max(1, vp.clientWidth || window.innerWidth || C.WIDTH);
    const ah = Math.max(1, vp.clientHeight || window.innerHeight || C.HEIGHT);
    const aspect = C.WIDTH / C.HEIGHT;
    let w, h;
    if (aw / ah > aspect) {
      h = ah;
      w = h * aspect;
    } else {
      w = aw;
      h = w / aspect;
    }
    w = Math.max(1, Math.floor(w));
    h = Math.max(1, Math.floor(h));
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    canvas.style.maxWidth = '100%';
    canvas.style.maxHeight = '100%';
  }
  function scheduleResize() {
    if (resizeTimer) cancelAnimationFrame(resizeTimer);
    resizeTimer = requestAnimationFrame(() => {
      resizeTimer = 0;
      resize();
      setTimeout(resize, 80);
      setTimeout(resize, 250);
    });
  }
  resize();
  window.addEventListener('resize', scheduleResize, { passive: true });
  window.addEventListener('orientationchange', scheduleResize, { passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', scheduleResize, { passive: true });
  }
  function message(t) { const el = $('status'); if (el) el.textContent = t; }

  function drawBlade(b, wall) {
    const h = C.BLADE_H || 10;
    const y = b.top;
    ctx.save();
    const midX = b.x + b.w / 2;
    const tilt = b.tilt || 0;
    ctx.translate(midX, y);
    ctx.rotate(tilt);
    ctx.translate(-midX, -y);
    if (wall) ctx.fillStyle = 'rgba(40,80,55,0.85)';
    else ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(b.x, y - 2, b.w, h + 2);
    ctx.strokeStyle = wall ? '#9dffc0' : '#e8e8e8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(b.x, y);
    ctx.lineTo(b.x + b.w, y);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(b.x, y);
    ctx.lineTo(b.x - 6, y + h * 0.6);
    ctx.moveTo(b.x + b.w, y);
    ctx.lineTo(b.x + b.w + 6, y + h * 0.6);
    ctx.stroke();
    ctx.strokeStyle = wall ? 'rgba(180,255,210,0.5)' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(b.x + 4, y - 1);
    ctx.lineTo(b.x + b.w - 4, y - 1);
    ctx.stroke();
    ctx.restore();
  }

  function drawHazard(o, wall) {
    const x = o.x, y = o.top - o.h;
    ctx.strokeStyle = wall ? '#b6ffd0' : '#ccc';
    ctx.lineWidth = 2;
    if (o.type === 'spike' || o.type === 'shard') {
      ctx.beginPath();
      ctx.moveTo(x + o.w / 2, y);
      ctx.lineTo(x, o.top);
      ctx.lineTo(x + o.w, o.top);
      ctx.closePath();
      ctx.stroke();
    } else if (o.type === 'wire') {
      ctx.beginPath();
      ctx.moveTo(x, y + o.h / 2);
      for (let i = 1; i <= 6; i++) {
        const wx = x + (o.w * i) / 6;
        const wy = y + o.h / 2 + ((i % 2) ? 5 : -5);
        ctx.lineTo(wx, wy);
      }
      ctx.stroke();
    } else if (o.type === 'barb') {
      ctx.strokeRect(x, y, o.w, o.h);
      ctx.beginPath();
      ctx.moveTo(x + o.w / 2, y);
      ctx.lineTo(x + o.w / 2, y - 8);
      ctx.stroke();
    } else {
      ctx.strokeRect(x, y, o.w, o.h);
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

    ctx.fillStyle = wall ? 'rgba(12,28,20,0.95)' : '#050505';
    ctx.fillRect(0, C.STREET, C.WIDTH, C.HEIGHT - C.STREET);
    ctx.strokeStyle = wall ? 'rgba(80,200,140,0.2)' : 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.moveTo(0, C.STREET);
    ctx.lineTo(C.WIDTH, C.STREET);
    ctx.stroke();

    if (wall && !reduceMotion) {
      ctx.font = '12px monospace';
      for (let i = 0; i < 40; i++) {
        const x = (i * 43 + state.time * 60) % C.WIDTH;
        const y = (i * 51 + state.time * 100) % C.HEIGHT;
        ctx.fillStyle = 'rgba(80,255,140,' + (0.1 + (i % 5) * 0.05) + ')';
        ctx.fillText(String((i * 13 + Math.floor(state.time * 4)) % 10), x, y);
      }
    }

    if (!wall) {
      for (const b of state.roofs) drawBlade(b, false);
    } else {
      for (const L of state.ledges) {
        ctx.fillStyle = 'rgba(25,55,38,0.9)';
        ctx.fillRect(L.x, L.y, L.w, L.h);
        ctx.strokeStyle = '#8dffb0';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(L.x, L.y);
        ctx.lineTo(L.x + L.w, L.y);
        ctx.stroke();
      }
    }

    for (const o of state.obstacles) drawHazard(o, wall);

    for (const pr of state.portals) {
      ctx.save();
      ctx.strokeStyle = wall || state.boost > 0 ? '#a8ffc4' : '#ddd';
      ctx.lineWidth = 2.8;
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = reduceMotion ? 0 : -state.time * 50;
      ctx.beginPath();
      ctx.ellipse(pr.x, pr.y, pr.rx, pr.ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    for (const d of state.drones) {
      ctx.strokeStyle = wall ? '#9fffb8' : '#bbb';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(d.x, d.y, d.w, d.h);
      ctx.beginPath();
      ctx.moveTo(d.x + 3, d.y + d.h / 2);
      ctx.lineTo(d.x - 5, d.y + d.h / 2 - 5);
      ctx.moveTo(d.x + d.w - 3, d.y + d.h / 2);
      ctx.lineTo(d.x + d.w + 5, d.y + d.h / 2 - 5);
      ctx.stroke();
    }

    for (const s of state.sparks || []) {
      ctx.fillStyle = 'rgba(220,240,255,' + Math.min(1, s.life * 3) + ')';
      ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
    }

    const p = state.player;
    const jump = !Core.grounded(state);
    const phase = Math.sin(state.time * 20);
    const stride = jump ? 4 : phase * 10;
    ctx.save();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.shadowColor = wall ? '#70ffa1' : (state.combo > 1 ? '#cceeff' : '#fff');
    ctx.shadowBlur = wall ? 12 : (state.combo > 2 ? 7 : 0);
    ctx.beginPath();
    ctx.arc(p.x, p.y + 9, 7.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + 16);
    ctx.lineTo(p.x, p.y + 36);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + 22);
    ctx.lineTo(p.x - 12, p.y + 30);
    ctx.moveTo(p.x, p.y + 22);
    ctx.lineTo(p.x + 14, p.y + 30);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + 36);
    ctx.lineTo(p.x - 9, p.y + 50 + stride);
    ctx.moveTo(p.x, p.y + 36);
    ctx.lineTo(p.x + 9, p.y + 50 - stride);
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    if (state.flash > 0) {
      ctx.fillStyle = 'rgba(200,230,255,' + (state.flash * 0.35) + ')';
      ctx.fillRect(0, 0, C.WIDTH, C.HEIGHT);
    }

    if (state.combo > 1 && state.phase === 'running') {
      ctx.fillStyle = 'rgba(200,230,255,0.9)';
      ctx.font = 'bold 17px ui-monospace,monospace';
      ctx.fillText('x' + state.combo, C.WIDTH - 68, 34);
    }
  }

  function frame(t) {
    const dt = Math.min(0.033, (t - lastTime) / 1000 || 0.016);
    lastTime = t;
    if (state.phase === 'running') {
      Core.step(state, dt);
      dimTarget = state.plane === 'wall' ? DIM : 0;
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
      else powerEl.textContent = 'ЛЕЗВИЕ';
    }
    if (state.phase !== lastPhase) {
      lastPhase = state.phase;
      const title = $('prompt-title'), detail = $('prompt-detail'), prompt = $('prompt');
      if (state.phase === 'ready') {
        if (title) title.textContent = 'ЛЕЗВИЕ БРИТВЫ';
        if (detail) detail.textContent = 'Прыгай с лезвия на лезвие. Одно касание — и ты падаешь.';
        if (prompt) prompt.hidden = false;
        message('Готов. ↑ / пробел / касание — прыжок · F — полный экран.');
      } else if (state.phase === 'paused') {
        if (title) title.textContent = 'ПАУЗА';
        if (detail) detail.textContent = 'Нажми паузу снова или прыжок.';
        if (prompt) prompt.hidden = false;
        message('Пауза.');
      } else if (state.phase === 'over') {
        saveBest(state.score);
        if (title) title.textContent = 'СОСКОЛЬЗНУЛ';
        if (detail) detail.textContent = 'Очки: ' + Math.floor(state.score) + '. R или кнопка — снова на лезвие.';
        if (prompt) prompt.hidden = false;
        message('Игра окончена. Рекорд: ' + Math.floor(best));
      } else {
        if (prompt) prompt.hidden = true;
        message(state.plane === 'wall' ? 'Другое измерение · лезвия стены' : 'Бег по лезвию · удерживай = выше');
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
    dimAngle = 0; dimTarget = 0; lastPhase = '';
    message('Снова на лезвие.');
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
    scheduleResize();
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
      e.preventDefault(); doJump();
    }
    if (e.code === 'KeyP') doPause();
    if (e.code === 'KeyR') doRestart();
    if (e.code === 'KeyF') toggleFs();
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.key === 'w' || e.key === 'W') doRelease();
  });
  document.addEventListener('fullscreenchange', scheduleResize);
  document.addEventListener('webkitfullscreenchange', scheduleResize);
  requestAnimationFrame(frame);
})();
