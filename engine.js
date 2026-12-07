/**
 * YUGATNEO · RAZOR RUNNER
 * Jump blade to blade. Portal → wall-plane dimension.
 */
(function (root) {
  'use strict';

  const CONFIG = Object.freeze({
    WIDTH: 960,
    HEIGHT: 480,
    STREET: 455,
    PLAYER_X: 150,
    PLAYER_W: 24,
    PLAYER_H: 50,
    GRAVITY: 2150,
    JUMP: -780,
    WALL_JUMP: -880,
    JUMP_CUT: 0.40,
    COYOTE: 0.12,
    JUMP_BUFFER: 0.14,
    BOOST_TIME: 9.5,
    BASE_SPEED: 295,
    MAX_SPEED: 570,
    WALL_SPEED_BONUS: 50,
    NEAR_MISS: 26,
    COMBO_WINDOW: 1.5,
    BLADE_H: 10
  });

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function newGame() {
    const blades = [
      { x: -30, w: 200, top: 340, tilt: 0 },
      { x: 220, w: 140, top: 300, tilt: -0.04 },
      { x: 420, w: 160, top: 330, tilt: 0.03 },
      { x: 640, w: 180, top: 290, tilt: -0.02 },
      { x: 880, w: 150, top: 350, tilt: 0.05 }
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
      roofs: blades,
      obstacles: [],
      portals: [],
      drones: [],
      ledges: [],
      sparks: [],
      boost: 0,
      flash: 0,
      combo: 0,
      comboTimer: 0,
      nearMissCd: 0,
      roofTimer: 1.6,
      obstacleTimer: 2.0,
      portalTimer: 7.5,
      droneTimer: 4.5,
      lastEvent: null,
      difficulty: 0
    };
  }

  function surfaceUnder(state, px) {
    const half = CONFIG.PLAYER_W * 0.42;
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
    const gapBase = 48 + state.difficulty * 14;
    const gap = gapBase + rng() * (70 + state.difficulty * 18);
    const w = 70 + rng() * (90 - state.difficulty * 12);
    const prevTop = last ? last.top : 340;
    const delta = (rng() - 0.45) * (75 + state.difficulty * 12);
    const top = clamp(prevTop + delta, 200, 390);
    const x = last ? last.x + last.w + gap : CONFIG.WIDTH + 20;
    const tilt = (rng() - 0.5) * 0.12;
    state.roofs.push({ x: x, w: Math.max(55, w), top: top, tilt: tilt });
  }

  function spawnObstacle(state, rng) {
    const last = state.roofs[state.roofs.length - 1];
    if (!last || last.w < 60) return;
    const types = ['barb', 'shard', 'spike', 'rust', 'wire'];
    const type = types[Math.floor(rng() * types.length)];
    let h = 22, w = 16;
    if (type === 'shard') { h = 28 + rng() * 12; w = 14; }
    if (type === 'spike') { h = 36 + rng() * 10; w = 12; }
    if (type === 'rust') { h = 18; w = 28; }
    if (type === 'wire') { h = 8; w = 40 + rng() * 20; }
    if (type === 'barb') { h = 20; w = 18; }
    const x = last.x + 12 + rng() * Math.max(8, last.w - w - 24);
    state.obstacles.push({
      x: x, w: w, h: h, top: last.top, type: type,
      moving: type === 'wire' && rng() < 0.5,
      movePhase: rng() * Math.PI * 2,
      baseX: x
    });
  }

  function spawnPortal(state, rng) {
    const last = state.roofs[state.roofs.length - 1] || { x: CONFIG.WIDTH, w: 120, top: 320 };
    state.portals.push({
      x: last.x + last.w * 0.5,
      y: last.top - 80 - rng() * 40,
      rx: 28,
      ry: 46
    });
  }

  function spawnDrone(state, rng) {
    state.drones.push({
      x: CONFIG.WIDTH + 40,
      y: 80 + rng() * 180,
      w: 32,
      h: 18,
      bob: rng() * Math.PI * 2,
      type: 'drone',
      scored: false
    });
  }

  function spawnLedges(state, rng) {
    state.ledges = [];
    let y = 110;
    while (y < CONFIG.HEIGHT - 40) {
      const h = 8 + rng() * 6;
      const gap = 50 + rng() * 65;
      state.ledges.push({
        x: CONFIG.PLAYER_X - 30,
        y: y,
        w: 70 + rng() * 50,
        h: h,
        scroll: (rng() - 0.5) * 35
      });
      y += gap;
    }
    state.ledges.push({ x: CONFIG.PLAYER_X - 40, y: 400, w: 140, h: 10, scroll: 0 });
  }

  function addSpark(state, x, y) {
    if (state.sparks.length > 40) return;
    state.sparks.push({
      x: x, y: y,
      vx: (Math.random() - 0.5) * 120,
      vy: -40 - Math.random() * 80,
      life: 0.25 + Math.random() * 0.35
    });
  }

  function enterWallPlane(state) {
    state.plane = 'wall';
    state.boost = CONFIG.BOOST_TIME;
    state.flash = 0.9;
    state.bonus += 280;
    state.score += 280;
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
      let nearest = null, bestD = 1e9;
      for (const r of state.roofs) {
        const d = Math.abs(r.x + r.w / 2 - state.player.x);
        if (d < bestD) { bestD = d; nearest = r; }
      }
      if (nearest) {
        state.player.y = nearest.top - CONFIG.PLAYER_H;
        state.player.vy = 0;
      }
    }
    state.flash = 0.4;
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
    state.difficulty = Math.min(1.5, state.time / 85);
    state.distance += state.speed * dt;
    state.score = Math.floor(state.distance * 0.14) + state.bonus;
    state.speed = Math.min(
      CONFIG.MAX_SPEED,
      CONFIG.BASE_SPEED + state.time * 3.9 + (state.plane === 'wall' ? CONFIG.WALL_SPEED_BONUS : 0)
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

    for (const s of state.sparks) {
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 400 * dt;
    }
    state.sparks = state.sparks.filter(s => s.life > 0);

    const wasGrounded = grounded(state);
    p.vy += CONFIG.GRAVITY * dt;
    p.y += p.vy * dt;

    if (state.plane === 'roofs') {
      const roof = surfaceUnder(state, p.x);
      if (roof) {
        const groundY = roof.top - CONFIG.PLAYER_H;
        if (p.y >= groundY && p.vy >= 0) {
          if (!wasGrounded && p.vy > 180) {
            state.combo += 1;
            state.comboTimer = CONFIG.COMBO_WINDOW;
            const comboBonus = Math.min(140, 30 * state.combo);
            state.bonus += comboBonus;
            state.score += comboBonus;
            state.flash = Math.max(state.flash, 0.2);
            addSpark(state, p.x, roof.top);
            addSpark(state, p.x - 8, roof.top);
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
        if (p.vy >= 0 && feet >= top - 2 && feet <= top + 12 &&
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
        L.y += L.scroll * dt * 0.18;
        if (L.y < 55) L.y = CONFIG.HEIGHT - 45;
        if (L.y > CONFIG.HEIGHT - 25) L.y = 75;
      }
    }

    const dx = state.speed * dt;
    for (const r of state.roofs) r.x -= dx;
    for (const o of state.obstacles) {
      o.x -= dx;
      if (o.moving) {
        o.movePhase += dt * 2.5;
        o.x = o.baseX + Math.sin(o.movePhase) * 22 - (state.distance * 0.01) % 200;
      }
    }
    for (const portal of state.portals) portal.x -= dx;
    for (const d of state.drones) {
      d.x -= dx * (1.12 + state.difficulty * 0.12);
      d.bob += dt * 3.4;
      d.y += Math.sin(d.bob) * 15 * dt;
    }

    state.roofs = state.roofs.filter(r => r.x + r.w > -60);
    state.obstacles = state.obstacles.filter(o => o.x + o.w > -30);
    state.portals = state.portals.filter(pr => pr.x + pr.rx > -25);
    state.drones = state.drones.filter(d => d.x + d.w > -25);

    state.roofTimer -= dt;
    state.obstacleTimer -= dt;
    state.portalTimer -= dt;
    state.droneTimer -= dt;

    const rightMost = state.roofs.reduce((m, r) => Math.max(m, r.x + r.w), 0);
    if (state.roofTimer <= 0 || rightMost < CONFIG.WIDTH + 60) {
      spawnRoof(state, rng);
      state.roofTimer = Math.max(0.5, 0.95 - state.difficulty * 0.22 + rng() * 0.55);
    }
    if (state.obstacleTimer <= 0) {
      spawnObstacle(state, rng);
      state.obstacleTimer = Math.max(0.85, 1.6 - state.difficulty * 0.28 + rng() * 1.0);
    }
    if (state.portalTimer <= 0) {
      spawnPortal(state, rng);
      state.portalTimer = 8 + rng() * 5;
      events.push('portal-appeared');
    }
    if (state.droneTimer <= 0) {
      spawnDrone(state, rng);
      state.droneTimer = Math.max(2.4, 4.0 - state.difficulty * 0.35 + rng() * 2.2);
    }

    const body = {
      x: p.x - CONFIG.PLAYER_W / 2,
      y: p.y,
      w: CONFIG.PLAYER_W,
      h: CONFIG.PLAYER_H
    };

    state.portals = state.portals.filter(portal => {
      const dxp = (p.x - portal.x) / (portal.rx + 12);
      const dyp = (p.y + CONFIG.PLAYER_H * 0.4 - portal.y) / (portal.ry + 5);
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
      if (overlap(body, box, 4)) {
        state.phase = 'over';
        state.lastEvent = 'hit';
        events.push('hit');
        return events;
      }
      if (state.nearMissCd <= 0 && nearMiss(body, box, CONFIG.NEAR_MISS)) {
        state.bonus += 18;
        state.score += 18;
        state.nearMissCd = 0.4;
        events.push('near');
      }
    }

    for (const d of state.drones) {
      const box = { x: d.x, y: d.y, w: d.w, h: d.h };
      if (overlap(body, box, 3)) {
        if (state.boost > 0 && p.vy > 70) {
          state.bonus += 90;
          state.score += 90;
          state.flash = 0.45;
          d.x = -100;
          events.push('stomp');
          continue;
        }
        state.phase = 'over';
        state.lastEvent = 'hit';
        events.push('hit');
        return events;
      }
      if (state.nearMissCd <= 0 && nearMiss(body, box, CONFIG.NEAR_MISS + 5)) {
        state.bonus += 22;
        state.score += 22;
        state.nearMissCd = 0.38;
        events.push('near');
      }
    }

    return events;
  }

  const api = Object.freeze({
    CONFIG, newGame, grounded, start, pause, jump, releaseJump,
    step, overlap, surfaceUnder, enterWallPlane, exitWallPlane
  });
  root.NeoRunnerRoofs = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
