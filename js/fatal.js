'use strict';
// ---------------------------------------------------------------------------
// Grillades finales (fatalités) et réserve de jeux de mots du présentateur.
// Chaque fatalité : name / sub (bannière finale), say (annonceur), bannerAt,
// dur (fin du match), start(g, w, l) puis step(g, t, w, l) à chaque image.
// g = le combat, w = le vainqueur, l = le perdant (l.fx pilote son rendu 3D).
// ---------------------------------------------------------------------------
const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

const FATALITIES = {
  // ------------------------------------------------ Maître Charbon (et repli)
  grill: {
    title: 'INCINÉRATION', name: 'BIEN CUIT !', sub: 'CARBONISÉ À CŒUR', say: 'Bien cuit !', bannerAt: 185, dur: 300,
    start() {},
    step(g, t, w, l) {
      if (t > 30 && t < 160) {
        for (let i = 0; i < 4; i++) {
          g.addP({ type: 'flame', x: l.x + rand(-60, 60), y: GROUND + rand(-5, 10), vx: rand(-30, 30), vy: rand(-520, -260), life: randi(24, 40), size: rand(18, 34), grow: -0.3 });
        }
        if (t % 4 === 0) g.addP({ type: 'smoke', x: l.x + rand(-40, 40), y: GROUND - rand(60, 160), vx: rand(-20, 20), vy: rand(-80, -40), life: 70, size: rand(14, 24), grow: 0.6 });
        l.charred = Math.min(1, (t - 30) / 90);
        g.shake = Math.max(g.shake, 3);
        if (t % 22 === 0) Sound.play('fire');
      }
      if (t === 100) g.word(l.x, l.y - l.height - 30, 'ÇA SENT LE ROUSSI !', '#ffab40', 30);
      if (t === 160) { l.state = 'air'; l.vy = -200; l.vx = 0; l.y = GROUND - 1; Sound.play('ko'); }
    },
  },

  // ------------------------------------------------------------- Mettwurst
  slice: {
    title: 'TRANCHAGE BAVAROIS', name: 'EN RONDELLES !', sub: 'UNE TRANCHE DE VIE BIEN REMPLIE', say: 'En rondelles !', bannerAt: 170, dur: 290,
    start(g, w, l) { l.state = 'fatal'; },
    step(g, t, w, l) {
      if (t >= 25 && t <= 95 && (t - 25) % 14 === 0) {
        const y = l.y - rand(30, l.height);
        g.addP({ type: 'slash', x: l.x, y, ang: rand(-0.35, 0.35), size: 230, life: 12 });
        g.sparks(l.x + rand(-20, 20), y, '#ffffff', 6);
        Sound.play('whoosh'); Sound.play('block');
        l.flash = 3;
      }
      if (t === 100) {
        l.fx.slices = { n: 5, prog: 0 };
        Sound.play('heavy'); g.shake = 12;
        g.burst(l.x, l.y - l.height * 0.5, l.def.colors.light, 24);
        g.word(l.x, l.y - l.height - 20, 'TCHAC !', '#ffffff', 46);
      }
      if (t > 100) l.fx.slices.prog = ease((t - 100) / 50);
      if (t === 145) Sound.play('land');
      if (t === 150) g.word(l.x, l.y - 160, 'SERVI SUR PLANCHE !', '#ffe082', 26);
    },
  },

  // ---------------------------------------------------------- Côte de Bœuf
  mallet: {
    title: 'ATTENDRISSEUR CÉLESTE', name: 'HACHÉ MENU !', sub: 'STEAK TARTARE, SAUCE AU REVOIR', say: 'Haché menu !', bannerAt: 185, dur: 300,
    start(g, w, l) {
      l.state = 'fatal';
      this.m = { kind: 'mallet', x: l.x, y: -300, s: 1.3, layer: 'front' };
      g.props.push(this.m);
    },
    step(g, t, w, l) {
      const SL = [60, 100, 140], SY = [0.42, 0.2, 0.09], SX = [1.4, 1.85, 2.3];
      const hi = GROUND - 440;
      let y = lerp(-300, hi, ease(t / 40));
      SL.forEach((s, k) => {
        const prev = k ? SY[k - 1] : 1;
        if (t >= s - 12 && t < s) y = lerp(hi, GROUND - l.height * prev, Math.pow((t - (s - 12)) / 12, 2));
        if (t >= s && t < s + 24) y = lerp(GROUND - l.height * SY[k] + 4, hi, ease((t - s) / 24));
        if (t === s) {
          l.fx.sy = SY[k]; l.fx.sx = SX[k]; l.fx.sz = 1 + k * 0.3;
          g.shake = 20; Sound.play('heavy'); if (k === 2) Sound.play('ko');
          g.dust(l);
          g.burst(l.x, GROUND - 10, l.def.colors.body, 14);
          g.word(l.x + (k - 1) * 90, GROUND - 150 - k * 50, ['PAF !', 'BADABOUM !', 'HACHÉ !'][k], '#fff59d', 40 + k * 6);
        }
      });
      if (t >= 164) y = lerp(hi, -500, ease((t - 164) / 26));
      this.m.y = y;
    },
  },

  // ------------------------------------------------------------- Chipolata
  apero: {
    title: 'RÉTRÉCISSEMENT AU LAVAGE', name: "À L'APÉRO !", sub: 'RÉDUIT EN SAUCISSE COCKTAIL', say: "Servi à l'apéro !", bannerAt: 165, dur: 285,
    start(g, w, l) { l.state = 'fatal'; },
    step(g, t, w, l) {
      if (t === 20) Sound.play('shrink');
      if (t >= 20 && t <= 100) {
        l.fx.s = lerp(1, 0.3, ease((t - 20) / 80));
        if (t % 3 === 0) g.sparks(l.x + rand(-50, 50), l.y - rand(10, l.height * l.fx.s), '#ffe082', 2);
      }
      if (t === 100) { Sound.play('pop'); g.word(l.x, l.y - 110, 'MINI-MOI !', '#ffe082', 30); }
      if (t === 108) { this.p = { kind: 'toothpick', x: l.x + 4, y: -320, layer: 'front', rot: 0.08 }; g.props.push(this.p); }
      if (t >= 108 && t <= 126) this.p.y = lerp(-320, GROUND - 24, Math.pow((t - 108) / 18, 2));
      if (t === 126) {
        Sound.play('heavy'); Sound.play('squish'); g.shake = 8; l.flash = 4;
        g.burst(l.x, GROUND - 25, l.def.colors.body, 12);
        g.word(l.x + 70, GROUND - 90, 'TCHIK !', '#ffffff', 34);
      }
      if (t > 126 && t < 150) this.p.rot = 0.08 + Math.sin((t - 126) * 0.9) * 0.08 * (1 - (t - 126) / 24);
    },
  },

  // ------------------------------------------------------------- Brochette
  spit: {
    title: 'RÔTISSERIE ROYALE', name: 'TOURNE-BROCHE !', sub: 'ÇA TOURNE MAL POUR TOI', say: 'Ça tourne mal !', bannerAt: 180, dur: 300,
    start(g, w, l) {
      l.state = 'fatal';
      l.fx.pivot = (l.def.legLen + l.def.bodyH) / 2;
      l.fx.spinX = 0;
      this.p = { kind: 'spit', x: l.x, y: GROUND, a: 0, h: 130, layer: 'front' };
      g.props.push(this.p);
    },
    step(g, t, w, l) {
      this.p.a = Math.min(1, t / 20);
      if (t >= 20 && t <= 60) {
        const e = ease((t - 20) / 40);
        l.fx.lay = e * Math.PI / 2;
        l.fx.lift = e * (130 - l.fx.pivot);
      }
      if (t > 60 && t < 178) {
        l.fx.spinX += 0.17;
        this.p.crank = l.fx.spinX;
        l.fx.tint = [0.62, 0.32, 0.08, Math.min(0.65, (t - 60) / 150)];
        for (let i = 0; i < 2; i++) g.addP({ type: 'flame', x: l.x + rand(-110, 110), y: GROUND + rand(-4, 6), vx: rand(-20, 20), vy: rand(-300, -160), life: randi(18, 28), size: rand(14, 24), grow: -0.3 });
        if (t % 25 === 0) Sound.play('fire');
        if (t % 40 === 0) Sound.play('sizzle');
      }
      if (t === 100) g.word(l.x, GROUND - 260, 'ÇA TOURNE !', '#ffe082', 34);
      if (t === 140) g.word(l.x + 60, GROUND - 220, 'DORÉ À SOUHAIT', '#ffcc80', 24);
    },
  },

  // --------------------------------------------------------------- Merguez
  harissa: {
    title: 'SURDOSE DE PIMENT', name: 'HARISSA-KIRI !', sub: 'TROP PIMENTÉ POUR CE MONDE', say: 'Harissa-kiri !', bannerAt: 175, dur: 295,
    start(g, w, l) { l.state = 'fatal'; },
    step(g, t, w, l) {
      if (t >= 10 && t <= 60) { g.flameBreath(w); if (t === 10 || t === 35) Sound.play('fire'); }
      if (t >= 30 && t < 150) {
        const e = ease((t - 30) / 120);
        l.fx.tint = [1, 0.08, 0.02, 0.8 * e];
        l.fx.s = 1 + 0.4 * e;
        l.fx.dx = rand(-1, 1) * 5 * e;
        if (t % 4 === 0) g.addP({ type: 'smoke', x: l.x + rand(-25, 25), y: l.y - l.height * l.fx.s, vx: rand(-40, 40), vy: rand(-160, -90), life: 40, size: rand(8, 14), grow: 0.5, light: true });
        if (t % 30 === 0) Sound.play('sizzle');
      }
      if (t === 90) g.word(l.x, l.y - l.height - 40, 'ÇA PIQUE !', '#ff7043', 34);
      if (t === 125) g.word(l.x, l.y - l.height - 70, 'ÇA VA PÉTER…', '#ffab91', 26);
      if (t === 150) {
        l.fx.hide = true;
        const cy = l.y - l.height * 0.6;
        for (let i = 0; i < 70; i++) {
          const a = rand(0, Math.PI * 2), s = rand(150, 650);
          g.addP({ type: 'flame', x: l.x, y: cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: randi(22, 40), size: rand(16, 34), grow: -0.4, drag: 0.92 });
        }
        g.burst(l.x, cy, l.def.colors.body, 40);
        g.burst(l.x, cy, '#ff5722', 30);
        g.sparks(l.x, cy, '#fff59d', 30);
        g.addP({ type: 'ring', x: l.x, y: cy, size: 30, life: 26, color: '#ffcc80' });
        g.shake = 28;
        Sound.play('ko'); Sound.play('heavy'); Sound.play('fire');
        g.word(l.x, cy - 40, 'BOUM !', '#ffeb3b', 72);
      }
    },
  },

  // ----------------------------------------------------------------- Pilon
  orbit: {
    title: 'UPPERCUT INTERGA-LACTIQUE', name: 'MISE EN ORBITE !', sub: 'UNE ÉTOILE EST CUITE', say: 'Une étoile est cuite !', bannerAt: 150, dur: 280,
    start(g, w, l) { l.state = 'fatal'; l.fx.spinY = 0; },
    step(g, t, w, l) {
      if (t === 25) {
        Sound.play('super'); g.shake = 12;
        for (let i = 0; i < 30; i++) {
          g.addP({ type: 'drop', x: l.x + rand(-30, 30), y: l.y - rand(20, 120), vx: rand(-220, 220), vy: rand(-380, -80), g: 260, drag: 0.97, life: randi(50, 90), size: rand(3, 6), color: i % 3 ? '#fffde7' : '#ffe0b2' });
        }
        g.word(l.x, l.y - l.height - 30, 'DÉCOLLAGE !', '#ffffff', 40);
      }
      if (t > 25 && t <= 110) {
        const k = t - 25;
        l.fx.lift = 0.1 * k * k;
        l.fx.spinY += 0.35;
        for (let i = 0; i < 2; i++) g.addP({ type: 'flame', x: l.x + rand(-14, 14), y: l.y - l.fx.lift + 10, vx: rand(-30, 30), vy: rand(120, 260), life: randi(14, 22), size: rand(12, 22), grow: -0.4 });
      }
      if (t === 110) l.fx.hide = true;
      if (t === 116) {
        g.addP({ type: 'twinkle', x: l.x, y: 128, vx: 0, vy: 0, size: 24, life: 170 });
        Sound.play('ding');
      }
      if (t === 128) g.word(l.x, 175, 'INTERGA-LACTIQUE !', '#bbdefb', 22);
    },
  },

  // --------------------------------------------------- Surprises (↓ + YAOURT)
  bun: {
    title: 'SANDWICH SURPRISE', name: 'CASSE-CROÛTE !', sub: 'UN HOT-DOG DE PLUS SUR LE MARCHÉ', say: 'Casse-croûte !', bannerAt: 165, dur: 290,
    start(g, w, l) {
      l.state = 'fatal';
      l.fx.pivot = (l.def.legLen + l.def.bodyH) / 2;
      this.cy = 34 + l.def.bodyW * 0.42;
      this.bot = { kind: 'bunBottom', x: l.x, y: GROUND, s: 0.01, layer: 'back' };
      this.top = { kind: 'bunTop', x: l.x, y: -260, s: 1, layer: 'front' };
      this.sq = [];
      g.props.push(this.bot, this.top);
    },
    step(g, t, w, l) {
      if (t >= 5 && t <= 25) this.bot.s = Math.max(0.01, easeOutBack((t - 5) / 20));
      if (t === 8) Sound.play('pop');
      if (t >= 10 && t <= 45) {
        const e = ease((t - 10) / 35);
        l.fx.lay = e * Math.PI / 2;
        l.fx.lift = e * (this.cy - l.fx.pivot);
      }
      const ty = GROUND - (this.cy + l.def.bodyW * 0.22);
      if (t >= 50 && t <= 72) this.top.y = lerp(-260, ty, Math.pow((t - 50) / 22, 2));
      if (t === 72) { Sound.play('squish'); Sound.play('heavy'); g.shake = 8; g.word(l.x, ty - 80, 'SCHPLAF !', '#fff3e0', 36); }
      if (t === 85) { const s = { kind: 'squiggle', x: l.x, y: ty - 44, w: 230, prog: 0, color: '#fbc02d', layer: 'front' }; this.sq.push(s); g.props.push(s); }
      if (t === 110) { const s = { kind: 'squiggle', x: l.x + 6, y: ty - 50, w: 210, prog: 0, color: '#d32f2f', phase: 1.6, layer: 'front' }; this.sq.push(s); g.props.push(s); }
      for (const s of this.sq) s.prog = Math.min(1, s.prog + 0.045);
      if (t > 85 && t < 140 && t % 12 === 0) Sound.play('squish');
      if (t === 140) g.word(l.x, ty - 110, 'MIAM !', '#ffe082', 40);
    },
  },

  mustard: {
    title: 'DOUCHE DE DIJON', name: 'MOUTARDÉ !', sub: "LA MOUTARDE T'EST MONTÉE AU NEZ", say: 'La moutarde lui est montée au nez !', bannerAt: 175, dur: 295,
    start(g, w, l) {
      l.state = 'fatal';
      this.b = { kind: 'mustard', x: l.x, y: -320, rot: 0.25, layer: 'front', squeeze: 0, s: 0.8 };
      this.dir = Math.sign(l.x - w.x) || 1;
      g.props.push(this.b);
    },
    step(g, t, w, l) {
      const b = this.b, hy = GROUND - l.height - 35;
      if (t <= 25) b.y = lerp(-320, hy, ease(t / 25));
      if (t > 28 && t < 100) {
        b.squeeze = 0.5 + 0.5 * Math.sin(t * 0.5);
        for (let i = 0; i < 3; i++) {
          g.addP({ type: 'drop', x: b.x - 6 + rand(-6, 6), y: b.y + 4, vx: rand(-90, 90), vy: rand(150, 360), g: 1400, life: randi(16, 30), size: rand(4, 8), color: i % 2 ? '#fbc02d' : '#f9a825' });
        }
        l.fx.tint = [1, 0.8, 0.08, 0.82 * ease((t - 28) / 60)];
        if (t % 12 === 0) Sound.play('squish');
      }
      if (t >= 100) b.y = lerp(hy, -400, ease((t - 100) / 25));
      if (t === 108) g.word(l.x, l.y - l.height - 20, 'AH… AH…', '#fff59d', 30);
      if (t > 108 && t < 135) l.fx.dx = rand(-1, 1) * 3;
      if (t === 135) {
        Sound.play('sneeze'); g.shake = 14;
        g.word(l.x, l.y - l.height - 40, 'ATCHOUM !', '#ffeb3b', 60);
        for (let i = 0; i < 20; i++) g.addP({ type: 'drop', x: l.x, y: l.y - l.height * 0.7, vx: -this.dir * rand(100, 400), vy: rand(-200, 100), g: 900, life: 30, size: rand(3, 6), color: '#fbc02d' });
        l.fx.pivot = (l.def.legLen + l.def.bodyH) / 2;
      }
      if (t > 135) {
        const k = t - 135;
        l.fx.dx = this.dir * 17 * k;
        l.fx.lift = 13 * k - 0.12 * k * k;
        l.fx.lay = (l.fx.lay || 0) + 0.3 * this.dir;
        if (l.x + l.fx.dx < -200 || l.x + l.fx.dx > ARENA_W + 200) l.fx.hide = true;
      }
    },
  },

  pot: {
    title: 'YAOURT DE LA DERNIÈRE CHANCE', name: 'MIS EN POT !', sub: 'À CONSOMMER AVANT : JAMAIS', say: 'Mis en pot !', bannerAt: 130, dur: 260,
    start(g, w, l) {
      l.state = 'fatal';
      this.p = { kind: 'pot', x: l.x, y: -420, sy: 1, layer: 'front' };
      g.props.push(this.p);
    },
    step(g, t, w, l) {
      const p = this.p;
      if (t >= 20 && t <= 44) p.y = lerp(-420, GROUND, Math.pow((t - 20) / 24, 2));
      if (t === 44) {
        l.fx.hide = true;
        Sound.play('squish'); Sound.play('heavy'); g.shake = 18;
        for (const s of [-1, 1]) {
          for (let i = 0; i < 22; i++) g.addP({ type: 'drop', x: l.x + s * 120, y: GROUND - 6, vx: s * rand(80, 420), vy: rand(-420, -120), g: 1400, life: randi(20, 40), size: rand(3, 7), color: i % 4 ? '#fffdf4' : '#f8bbd0' });
        }
        g.word(l.x, GROUND - 300, 'SPLOTCH !', '#ffffff', 44);
      }
      if (t > 44 && t < 80) p.sy = 1 - 0.1 * Math.sin((t - 44) * 0.6) * (1 - (t - 44) / 36);
      if (t === 80) p.sy = 1;
      if (t === 95) { g.addP({ type: 'stamp', x: l.x, y: GROUND - 160, text: 'PÉRIMÉ', life: 200, size: 52 }); Sound.play('gong'); }
    },
  },
};

const FATAL_SIGNATURE = { mett: 'slice', boeuf: 'mallet', chipo: 'apero', brochette: 'spit', merguez: 'harissa', pilon: 'orbit', charbon: 'grill' };
const FATAL_SURPRISE = ['bun', 'mustard', 'pot'];

// ------------------------------- Jeux de mots ------------------------------
const PUNS = {
  round: ['À VOS GRILLS !', 'QUE LE MEILLEUR GRILL GAGNE', 'ÇA VA SAIGNER… À POINT', 'PAS DE QUARTIER, QUE DES QUARTS DE POULET',
    'CHIPO-TEZ PAS, BATTEZ-VOUS', 'LA SAUCISSE OU LA VIE', 'METTEZ-VOUS EN BRAISE', 'QUI S\'Y FROTTE S\'Y GRILLE'],
  final: ['LE DERNIER À ÊTRE CUIT', 'TOUT OU RIEN, SAUCE COMPRISE', 'C\'EST LE MOMENT DE VÉRITÉ… ET DE MOUTARDE'],
  ko: ['C\'EST CUIT !', 'T\'ES GRILLÉ !', 'FIN DE LA SAUCISSE-STANCE', 'TU ES DANS LE PÂTÉ', 'RETOURNE À LA BOUCHERIE',
    'ÇA SENT LE SAPIN… ET LE CHARBON', 'MIS À L\'OMBRE DU BARBECUE', 'K.O. COMME UN PORC-ÉPIC'],
  timeout: ['ON PASSE À TABLE !', 'LE CHRONO EST CUIT', 'FIN DU SERVICE'],
  hit: ['PAF !', 'TCHAK !', 'SPLOTCH !', 'BADABOUM !', 'SCHLAK !', 'BAM-BOUDIN !', 'CHORIZO !', 'PAN-CETTA !', 'BOUM-MERGUEZ !', 'CROUSTI !', 'GRILLÉ !', 'SAUCISSÉ !', 'OUILLE-LA-LA !', 'JAMBONNÉ !'],
  combo: ['', '', 'SAIGNANT', 'À POINT', 'BIEN CUIT', 'CRAMÉ !', 'CHARBONNADE !', 'APOCALYPSE GRILLÉE !'],
  tips: [
    'CONSEIL DU CHEF : une saucisse qui garde, c\'est une saucisse qui dure.',
    'LE SAVIEZ-VOUS ? La Mettwurst se mange crue. Ses adversaires, eux, finissent cuits.',
    'CONSEIL DU CHEF : le pot de yaourt, c\'est 0 % de matière grasse et 100 % de mauvaise foi.',
    'LE SAVIEZ-VOUS ? La Côte de Bœuf fait 1 200 points de vie, os compris.',
    'CONSEIL DU CHEF : à la fin du match, ↓ + YAOURT déclenche une fatalité surprise.',
    'LE SAVIEZ-VOUS ? Aucun Pilon n\'a jamais traversé la route. Il l\'a survolée.',
    'CONSEIL DU CHEF : ne jamais retourner une Merguez avant qu\'elle ne vous retourne.',
    'LE SAVIEZ-VOUS ? La Brochette est le seul combattant qui vient avec sa garniture.',
    'CONSEIL DU CHEF : quand ça chauffe, c\'est le moment de griller la politesse.',
    'LE SAVIEZ-VOUS ? Maître Charbon n\'a jamais eu froid. Ni d\'amis.',
  ],
  title: [
    'Attention : peut contenir des traces de jeux de mots.',
    'Le seul jeu où l\'on se fait griller la politesse.',
    'Saucisse ou périr !',
    'Testé sur des saucisses, approuvé par des moutardes.',
    'Ne mangez pas votre écran.',
    'Aucun légume n\'a été blessé. Enfin, à part l\'oignon.',
    'Réalisé avec amour, et beaucoup de charbon.',
    'Le seul combat où le perdant finit en sandwich.',
  ],
};
