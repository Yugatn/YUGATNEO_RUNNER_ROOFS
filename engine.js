/**
 * YUGATNEO · MATRIX RUNNER: ROOFS
 * Rooftop runner + portal wall-plane mode. MIT-style original logic.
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
    GRAVITY: 1900,
    JUMP: -720,
    WALL_JUMP: -820,
    BOOST_TIME: 9,
    BASE_SPEED: 310,
    MAX_SPEED: 560,
    WALL_SPEED_BONUS: 40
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
        extraJumps: 0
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
      boost: 0,
      flash: 0,
      roofTimer: 2.2,
      obstacleTimer: 1.6,
      portalTimer: 6.5,
      droneTimer: 4.0,
      lastEvent: null
    };
  }

  function surfaceUnder(state, px) {
    const half = CONFIG.PLAYER_W * 0.35;
    let best = null;
    for (const r of state.roofs) {
      if (px + half >= r.x && px - half <= r.x + r.w) {
        if (!best || r.top < best.top) best = r;
      }
    }
    return best;
  }

  function wallFloor() {
    return 400;
  }

  function grounded(state) {
    if (state.plane === 'wall') {
      return state.player.y >= wallFloor() - CONFIG.PLAYER_H - 0.05;
    }
    const roof = surfaceUnder(state, state.player.x);
    if (!roof) return false;
    return state.player.y >= roof.top - CONFIG.PLAYER_H - 0.05;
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

  function jump(state) {
    if (state.phase === 'ready') start(state);
    if (state.phase !== 'running') return false;
    const onGround = grounded(state);
    if (onGround) {
      state.player.vy = state.plane === 'wall' || state.boost > 0 ? CONFIG.WALL_JUMP : CONFIG.JUMP;
      state.player.extraJumps = 0;
      return true;
    }
    if ((state.boost > 0 || state.plane === 'wall') && state.player.extraJumps < 1) {
      state.player.vy = CONFIG.WALL_JUMP * 0.82;
      state.player.extraJumps += 1;
      return true;
    }
    return false;
  }

  function overlap(a, b, margin) {
    const m = margin || 0;
    return a.x + a.w - m > b.x + m &&
      a.x + m < b.x + b.w - m &&
      a.y + a.h - m > b.y + m &&
      a.y + m < b.y + b.h - m;
  }

  function spawnRoof(state, rng) {
    const last = state.roofs[state.roofs.length - 1];
    const gap = 40 + rng() * 70;
    const w = 180 + rng() * 260;
    const prevTop = last ? last.top : 340;
    const delta = (rng() - 0.45) * 70;
    const top = clamp(prevTop + delta, 230, 380);
    const x = last ? last.x + last.w + gap : CONFIG.WIDTH + 20;
    state.roofs.push({ x: x, w: w, top: top });
  }

  function spawnObstacle(state, rng) {
    const last = state.roofs[state.roofs.length - 1];
    if (!last) return;
    const types = ['vent', 'antenna', 'chimney', 'crate', 'solar'];
    const type = types[Math.floor(rng() * types.length)];
    let h = 28, w = 34;
    if (type === 'chimney') { h = 52; w = 28; }
    if (type === 'antenna') { h = 64; w = 18; }
    if (type === 'solar') { h = 22; w = 56; }
    if (type === 'crate') { h = 36; w = 40; }
    const x = last.x + 40 + rng() * Math.max(20, last.w - w - 60);
    state.obstacles.push({
      x: x,
      w: w,
      h: h,
      top: last.top,
      type: type
    });
  }

  function spawnPortal(state, rng) {
    const last = state.roofs[state.roofs.length - 1] || { x: CONFIG.WIDTH, w: 200, top: 320 };
    state.portals.push({
      x: last.x + last.w * 0.55,
      y: last.top - 90 - rng() * 40,
      rx: 30,
      ry: 48
    });
  }

  function spawnDrone(state, rng) {
    state.drones.push({
      x: CONFIG.WIDTH + 40,
      y: 120 + rng() * 160,
      w: 36,
      h: 22,
      bob: rng() * Math.PI * 2,
      type: 'drone'
    });
  }

  function enterWallPlane(state) {
    state.plane = 'wall';
    state.boost = CONFIG.BOOST_TIME;
    state.flash = 0.7;
    state.bonus += 200;
    state.score += 200;
    state.player.extraJumps = 0;
    state.player.y = Math.min(state.player.y, wallFloor() - CONFIG.PLAYER_H);
  }

  function exitWallPlane(state) {
    state.plane = 'roofs';
    const roof = surfaceUnder(state, state.player.x);
    if (roof) {
      state.player.y = roof.top - CONFIG.PLAYER_H;
      state.player.vy = 0;
    }
  }

  function step(state, dt, random) {
    if (state.phase !== 'running') return [];
    const rng = typeof random === 'function' ? random : Math.random;
    const events = [];
    const p = state.player;
    state.time += dt;
    state.distance += state.speed * dt;
    state.score = Math.floor(state.distance * 0.12) + state.bonus;
    state.speed = Math.min(
      CONFIG.MAX_SPEED,
      CONFIG.BASE_SPEED + state.time * 4.2 + (state.plane === 'wall' ? CONFIG.WALL_SPEED_BONUS : 0)
    );
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt);
    if (state.boost > 0) {
      state.boost = Math.max(0, state.boost - dt);
      if (state.boost <= 0 && state.plane === 'wall') {
        exitWallPlane(state);
        events.push('boost-ended');
      }
    }
    p.vy += CONFIG.GRAVITY * dt;
    p.y += p.vy * dt;
    if (state.plane === 'roofs') {
      const roof = surfaceUnder(state, p.x);
      if (roof) {
        const groundY = roof.top - CONFIG.PLAYER_H;
        if (p.y >= groundY && p.vy >= 0) {
          p.y = groundY;
          p.vy = 0;
          p.extraJumps = 0;
        }
      } else if (p.y + CONFIG.PLAYER_H >= CONFIG.STREET) {
        state.phase = 'over';
        state.lastEvent = 'fall';
        events.push('hit');
        return events;
      }
    } else {
      const groundY = wallFloor() - CONFIG.PLAYER_H;
      if (p.y >= groundY && p.vy >= 0) {
        p.y = groundY;
        p.vy = 0;
        p.extraJumps = 0;
      }
      if (p.y > CONFIG.HEIGHT + 40) {
        state.phase = 'over';
        state.lastEvent = 'fall';
        events.push('hit');
        return events;
      }
    }
    const dx = state.speed * dt;
    for (const r of state.roofs) r.x -= dx;
    for (const o of state.obstacles) o.x -= dx;
    for (const portal of state.portals) portal.x -= dx;
    for (const d of state.drones) {
      d.x -= dx * 1.15;
      d.bob += dt * 3;
      d.y += Math.sin(d.bob) * 12 * dt;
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
    if (state.roofTimer <= 0 || rightMost < CONFIG.WIDTH + 100) {
      spawnRoof(state, rng);
      state.roofTimer = 0.9 + rng() * 1.1;
    }
    if (state.obstacleTimer <= 0) {
      spawnObstacle(state, rng);
      state.obstacleTimer = 1.2 + rng() * 1.4;
    }
    if (state.portalTimer <= 0) {
      spawnPortal(state, rng);
      state.portalTimer = 8 + rng() * 5;
      events.push('portal-appeared');
    }
    if (state.droneTimer <= 0) {
      spawnDrone(state, rng);
      state.droneTimer = 3.5 + rng() * 3;
    }
    const body = {
      x: p.x - CONFIG.PLAYER_W / 2,
      y: p.y,
      w: CONFIG.PLAYER_W,
      h: CONFIG.PLAYER_H
    };
    state.portals = state.portals.filter(portal => {
      const dxp = (p.x - portal.x) / (portal.rx + 12);
      const dyp = (p.y + CONFIG.PLAYER_H * 0.45 - portal.y) / (portal.ry + 4);
      if (!grounded(state) && dxp * dxp + dyp * dyp < 1) {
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
    }
    for (const d of state.drones) {
      const box = { x: d.x, y: d.y, w: d.w, h: d.h };
      if (overlap(body, box, 3)) {
        state.phase = 'over';
        state.lastEvent = 'hit';
        events.push('hit');
        return events;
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
    step,
    overlap,
    surfaceUnder,
    enterWallPlane,
    exitWallPlane
  });
  root.NeoRunnerRoofs = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
