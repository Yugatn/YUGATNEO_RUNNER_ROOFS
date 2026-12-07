/**
 * YUGATNEO · MATRIX RUNNER: ROOFS v2
 * Improved mechanics: coyote, jump buffer, variable jump, combos, wall ledges, near-miss.
 */
(function (root) {
  'use strict';

  const CONFIG = Object.freeze({
    WIDTH: 960,
    HEIGHT: 480,
    STREET: 455,
    PLAYER_X: 150,
    PLAYER_W: 26,
    PLAYER_H: 52,
    GRAVITY: 2100,
    JUMP: -760,
    WALL_JUMP: -860,
    JUMP_CUT: 0.42,
    COYOTE: 0.11,
    JUMP_BUFFER: 0.13,
    BOOST_TIME: 9.5,
    BASE_SPEED: 300,
    MAX_SPEED: 580,
    WALL_SPEED_BONUS: 55,
    NEAR_MISS: 28,
    COMBO_WINDOW: 1.4
  });

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function newGame() {
    const roofs = [
      { x: -40, w: 420, top: 340 },
      { x: 420, w: 280, top: 300 },
      { x: 760, w: 360, top: 355 }
    ];
    return {
      phase: 'ready',
      plane: 'roofs',
      player: {
        x: CONFIG.PLAYER_X,
        y: 340 - CONFIG.PLAYER_H,
        vy: 0,
        extraJumps: 0,
        coyote: 0,
        jumpBuf: 0,
        holdingJump: false,
        canCut: false
      },
      time: 0,
      score: 0,
      bonus: 0,
      distance: 0,
      speed: CONFIG.BASE_SPEED,
      roofs: roofs,
      obstacles: [],
      portals: [],
      drones: [],
      ledges: [],
      boost: 0,
      flash: 0,
      combo: 0,
      comboTimer: 0,
      nearMissCd: 0,
      roofTimer: 2.0,
      obstacleTimer: 1.8,
      portalTimer: 7.0,
      droneTimer: 4.2,
      lastEvent: null,
      difficulty: 0
    };
  }

  function surfaceUnder(state, px) {
    const half = CONFIG.PLAYER_W * 0.38;
    let best = null;
    for (const r of state.roofs) {
      if (px + half >= r.x && px - half <= r.x + r.w) {
        if (!best || r.top < best.top) best = r;
      }
    }
    return best;
  }

  function wallLedgeUnder(state, py) {
    const half = CONFIG.PLAYER_H * 0.35;
    let best = null;
    for (const L of state.ledges) {
      if (py + half >= L.y && py - half <= L.y + L.h) {
        if (!best || L.x > best.x) best = L;
      }
    }
    return best;
  }

  function grounded(state) {
    if (state.plane === 'wall') {
      const L = wallLedgeUnder(state, state.player.y + CONFIG.PLAYER_H);
      if (!L) return false;
      return state.player.y + CONFIG.PLAYER_H >= L.y - 0.5 && state.player.vy >= -20;
    }
    const roof = surfaceUnder(state, state.player.x);
    if (!roof) return false;
    return state.player.y >= roof.top - CONFIG.PLAYER_H - 0.5;
  }

  function start(state) {
    if (state.phase === 'ready' || state.phase === 'paused') state.phase = 'running';
    return state.phase === 'running';
  }

  function pause(state) {
    if (state.phase === 'running') {
      state.phase = 'paused';
      return true;
    }
    return false;
  }

  function applyJump(state, strength) {
    state.player.vy = strength;
    state.player.extraJumps = grounded(state) ? 0 : state.player.extraJumps;
    state.player.coyote = 0;
    state.player.jumpBuf = 0;
    state.player.canCut = true;
    state.player.holdingJump = true;
  }

  function jump(state) {
    if (state.phase === 'ready') start(state);
    if (state.phase !== 'running') return false;
    state.player.jumpBuf = CONFIG.JUMP_BUFFER;
    state.player.holdingJump = true;

    const onGround = grounded(state) || state.player.coyote > 0;
    if (onGround) {
      const power = state.plane === 'wall' || state.boost > 0 ? CONFIG.WALL_JUMP : CONFIG.JUMP;
      applyJump(state, power);
      if (state.plane === 'roofs') state.comboTimer = CONFIG.COMBO_WINDOW;
      return true;
    }
    if ((state.boost > 0 || state.plane === 'wall') && state.player.extraJumps < 1) {
      applyJump(state, CONFIG.WALL_JUMP * 0.88);
      state.player.extraJumps += 1;
      return true;
    }
    return false;
  }

  function releaseJump(state) {
    state.player.holdingJump = false;
    if (state.player.canCut && state.player.vy < 0) {
      state.player.vy *= CONFIG.JUMP_CUT;
      state.player.canCut = false;
    }
  }

  function overlap(a, b, margin) {
    const m = margin || 0;
    return a.x + a.w - m > b.x + m &&
      a.x + m < b.x + b.w - m &&
      a.y + a.h - m > b.y + m &&
      a.y + m < b.y + b.h - m;
  }

  function nearMiss(a, b, dist) {
    const cx = a.x + a.w / 2, cy = a.y + a.h / 2;
    const bx = b.x + b.w / 2, by = b.y + b.h / 2;
    const dx = Math.abs(cx - bx) - (a.w + b.w) / 2;
    const dy = Math.abs(cy - by) - (a.h + b.h) / 2;
    return dx < dist && dy < dist && (dx > -4 || dy > -4);
  }

  function spawnRoof(state, rng) {
    const last = state.roofs[state.roofs.length - 1];
    const gapBase = 36 + state.difficulty * 8;
    const gap = gapBase + rng() * (55 + state.difficulty * 12);
    const w = 160 + rng() * (240 - state.difficulty * 15);
    const prevTop = last ? last.top : 340;
    const delta = (rng() - 0.42) * (60 + state.difficulty * 10);
    const top = clamp(prevTop + delta, 210, 385);
    const x = last ? last.x + last.w + gap : CONFIG.WIDTH + 20;
    state.roofs.push({ x: x, w: Math.max(120, w), top: top });
  }

  function spawnObstacle(state, rng) {
    const last = state.roofs[state.roofs.length - 1];
    if (!last || last.w < 100) return;
    const types = ['vent', 'antenna', 'chimney', 'crate', 'solar', 'pipe'];
    const type = types[Math.floor(rng() * types.length)];
    let h = 28, w = 34;
    if (type === 'chimney') { h = 50 + rng() * 18; w = 26; }
    if (type === 'antenna') { h = 58 + rng() * 20; w = 16; }
    if (type === 'solar') { h = 20; w = 50 + rng() * 20; }
    if (type === 'crate') { h = 34; w = 38; }
    if (type === 'pipe') { h = 40; w = 22; }
    if (type === 'vent') { h = 24; w = 42; }
    const x = last.x + 50 + rng() * Math.max(20, last.w - w - 80);
    const moving = rng() < 0.22 && type !== 'antenna';
    state.obstacles.push({
      x: x,
      w: w,
      h: h,
      top: last.top,
      type: type,
      moving: moving,
      movePhase: rng() * Math.PI * 2,
      baseX: x
    });
  }

  function spawnPortal(state, rng) {
    const last = state.roofs[state.roofs.length - 1] || { x: CONFIG.WIDTH, w: 200, top: 320 };
    state.portals.push({
      x: last.x + last.w * (0.4 + rng() * 0.3),
      y: last.top - 85 - rng() * 45,
      rx: 32,
      ry: 50
    });
  }

  function spawnDrone(state, rng) {
    state.drones.push({
      x: CONFIG.WIDTH + 40,
      y: 90 + rng() * 200,
      w: 34,
      h: 20,
      bob: rng() * Math.PI * 2,
      type: 'drone',
      scored: false
    });
  }

  function spawnLedges(state, rng) {
    state.ledges = [];
    let y = 120;
    while (y < CONFIG.HEIGHT - 40) {
      const h = 18 + rng() * 8;
      const gap = 55 + rng() * 70;
      state.ledges.push({
        x: CONFIG.PLAYER_X - 40,
        y: y,
        w: 120 + rng() * 80,
        h: h,
        scroll: (rng() - 0.5) * 40
      });
      y += gap;
    }
    state.ledges.push({ x: CONFIG.PLAYER_X - 50, y: 400, w: 200, h: 22, scroll: 0 });
  }

  function enterWallPlane(state) {
    state.plane = 'wall';
    state.boost = CONFIG.BOOST_TIME;
    state.flash = 0.85;
    state.bonus += 250;
    state.score += 250;
    state.player.extraJumps = 0;
    state.player.coyote = 0;
    spawnLedges(state, Math.random);
    const mid = state.ledges[Math.floor(state.ledges.length / 2)] || { y: 360 };
    state.player.y = mid.y - CONFIG.PLAYER_H;
    state.player.vy = 0;
  }

  function exitWallPlane(state) {
    state.plane = 'roofs';
    state.ledges = [];
    const roof = surfaceUnder(state, state.player.x);
    if (roof) {
      state.player.y = roof.top - CONFIG.PLAYER_H;
      state.player.vy = 0;
    } else {
      let nearest = null;
      let bestD = 1e9;
      for (const r of state.roofs) {
        const d = Math.abs(r.x + r.w / 2 - state.player.x);
        if (d < bestD) { bestD = d; nearest = r; }
      }
      if (nearest) {
        state.player.y = nearest.top - CONFIG.PLAYER_H;
        state.player.vy = 0;
      }
    }
    state.flash = 0.35;
  }

  function tryBufferedJump(state) {
    if (state.player.jumpBuf <= 0) return;
    const onGround = grounded(state) || state.player.coyote > 0;
    if (onGround) {
      const power = state.plane === 'wall' || state.boost > 0 ? CONFIG.WALL_JUMP : CONFIG.JUMP;
      applyJump(state, power);
    }
  }

  function step(state, dt, random) {
    if (state.phase !== 'running') return [];
    const rng = typeof random === 'function' ? random : Math.random;
    const events = [];
    const p = state.player;

    state.time += dt;
    state.difficulty = Math.min(1.4, state.time / 90);
    state.distance += state.speed * dt;
    state.score = Math.floor(state.distance * 0.13) + state.bonus;
    state.speed = Math.min(
      CONFIG.MAX_SPEED,
      CONFIG.BASE_SPEED + state.time * 3.8 + (state.plane === 'wall' ? CONFIG.WALL_SPEED_BONUS : 0)
    );

    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt);
    if (state.nearMissCd > 0) state.nearMissCd = Math.max(0, state.nearMissCd - dt);
    if (state.comboTimer > 0) {
      state.comboTimer = Math.max(0, state.comboTimer - dt);
      if (state.comboTimer <= 0) state.combo = 0;
    }

    if (state.boost > 0) {
      state.boost = Math.max(0, state.boost - dt);
      if (state.boost <= 0 && state.plane === 'wall') {
        exitWallPlane(state);
        events.push('boost-ended');
      }
    }

    if (p.coyote > 0) p.coyote = Math.max(0, p.coyote - dt);
    if (p.jumpBuf > 0) p.jumpBuf = Math.max(0, p.jumpBuf - dt);

    const wasGrounded = grounded(state);
    p.vy += CONFIG.GRAVITY * dt;
    p.y += p.vy * dt;

    if (state.plane === 'roofs') {
      const roof = surfaceUnder(state, p.x);
      if (roof) {
        const groundY = roof.top - CONFIG.PLAYER_H;
        if (p.y >= groundY && p.vy >= 0) {
          if (!wasGrounded && p.vy > 200) {
            state.combo += 1;
            state.comboTimer = CONFIG.COMBO_WINDOW;
            const comboBonus = Math.min(120, 25 * state.combo);
            state.bonus += comboBonus;
            state.score += comboBonus;
            state.flash = Math.max(state.flash, 0.18);
            events.push('land');
          }
          p.y = groundY;
          p.vy = 0;
          p.extraJumps = 0;
          p.coyote = CONFIG.COYOTE;
          p.canCut = false;
          tryBufferedJump(state);
        }
      } else {
        if (wasGrounded) p.coyote = CONFIG.COYOTE;
        if (p.y + CONFIG.PLAYER_H >= CONFIG.STREET) {
          state.phase = 'over';
          state.lastEvent = 'fall';
          events.push('hit');
          return events;
        }
      }
    } else {
      let landed = false;
      for (const L of state.ledges) {
        const top = L.y;
        const feet = p.y + CONFIG.PLAYER_H;
        if (p.vy >= 0 && feet >= top - 2 && feet <= top + 14 &&
            p.x + CONFIG.PLAYER_W / 2 > L.x && p.x - CONFIG.PLAYER_W / 2 < L.x + L.w) {
          p.y = top - CONFIG.PLAYER_H;
          p.vy = 0;
          p.extraJumps = 0;
          p.coyote = CONFIG.COYOTE;
          p.canCut = false;
          landed = true;
          tryBufferedJump(state);
          break;
        }
      }
      if (!landed && wasGrounded) p.coyote = CONFIG.COYOTE;
      if (p.y > CONFIG.HEIGHT + 50) {
        state.phase = 'over';
        state.lastEvent = 'fall';
        events.push('hit');
        return events;
      }
      for (const L of state.ledges) {
        L.y += L.scroll * dt * 0.15;
        if (L.y < 60) L.y = CONFIG.HEIGHT - 50;
        if (L.y > CONFIG.HEIGHT - 30) L.y = 80;
      }
    }

    const dx = state.speed * dt;
    for (const r of state.roofs) r.x -= dx;
    for (const o of state.obstacles) {
      o.x -= dx;
      if (o.moving) {
        o.movePhase += dt * 2.2;
        o.x = o.baseX - (state.distance % 10000) * 0.01 - dx + Math.sin(o.movePhase) * 28;
      }
    }
    for (const portal of state.portals) portal.x -= dx;
    for (const d of state.drones) {
      d.x -= dx * (1.1 + state.difficulty * 0.15);
      d.bob += dt * 3.2;
      d.y += Math.sin(d.bob) * 14 * dt;
    }

    state.roofs = state.roofs.filter(r => r.x + r.w > -80);
    state.obstacles = state.obstacles.filter(o => o.x + o.w > -40);
    state.portals = state.portals.filter(pr => pr.x + pr.rx > -30);
    state.drones = state.drones.filter(d => d.x + d.w > -30);

    state.roofTimer -= dt;
    state.obstacleTimer -= dt;
    state.portalTimer -= dt;
    state.droneTimer -= dt;

    const rightMost = state.roofs.reduce((m, r) => Math.max(m, r.x + r.w), 0);
    if (state.roofTimer <= 0 || rightMost < CONFIG.WIDTH + 80) {
      spawnRoof(state, rng);
      state.roofTimer = Math.max(0.55, 1.05 - state.difficulty * 0.25 + rng() * 0.7);
    }
    if (state.obstacleTimer <= 0) {
      spawnObstacle(state, rng);
      state.obstacleTimer = Math.max(0.7, 1.35 - state.difficulty * 0.3 + rng() * 1.1);
    }
    if (state.portalTimer <= 0) {
      spawnPortal(state, rng);
      state.portalTimer = 7.5 + rng() * 4.5;
      events.push('portal-appeared');
    }
    if (state.droneTimer <= 0) {
      spawnDrone(state, rng);
      state.droneTimer = Math.max(2.2, 3.8 - state.difficulty * 0.4 + rng() * 2.5);
    }

    const body = {
      x: p.x - CONFIG.PLAYER_W / 2,
      y: p.y,
      w: CONFIG.PLAYER_W,
      h: CONFIG.PLAYER_H
    };

    state.portals = state.portals.filter(portal => {
      const dxp = (p.x - portal.x) / (portal.rx + 14);
      const dyp = (p.y + CONFIG.PLAYER_H * 0.4 - portal.y) / (portal.ry + 6);
      if (!grounded(state) && dxp * dxp + dyp * dyp < 1.05) {
        enterWallPlane(state);
        state.lastEvent = 'portal';
        events.push('portal');
        return false;
      }
      return true;
    });

    for (const o of state.obstacles) {
      const box = { x: o.x, y: o.top - o.h, w: o.w, h: o.h };
      if (overlap(body, box, 5)) {
        state.phase = 'over';
        state.lastEvent = 'hit';
        events.push('hit');
        return events;
      }
      if (state.nearMissCd <= 0 && nearMiss(body, box, CONFIG.NEAR_MISS)) {
        state.bonus += 15;
        state.score += 15;
        state.nearMissCd = 0.45;
        events.push('near');
      }
    }

    for (const d of state.drones) {
      const box = { x: d.x, y: d.y, w: d.w, h: d.h };
      if (overlap(body, box, 4)) {
        if (state.boost > 0 && p.vy > 80) {
          state.bonus += 80;
          state.score += 80;
          state.flash = 0.4;
          d.x = -100;
          events.push('stomp');
          continue;
        }
        state.phase = 'over';
        state.lastEvent = 'hit';
        events.push('hit');
        return events;
      }
      if (state.nearMissCd <= 0 && nearMiss(body, box, CONFIG.NEAR_MISS + 6)) {
        state.bonus += 20;
        state.score += 20;
        state.nearMissCd = 0.4;
        events.push('near');
      }
    }

    return events;
  }

  const api = Object.freeze({
    CONFIG,
    newGame,
    grounded,
    start,
    pause,
    jump,
    releaseJump,
    step,
    overlap,
    surfaceUnder,
    enterWallPlane,
    exitWallPlane
  });
  root.NeoRunnerRoofs = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
