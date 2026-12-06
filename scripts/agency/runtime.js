// Browser-side motion runtime for the marketing videos. A spec (window.SPEC) lists scenes; window.render(t) draws any moment, so
// every frame is deterministic. Templates below turn a scene's props into animated DOM.
(() => {
  const S = window.SPEC, W = S.w, H = S.h, portrait = H > W, P = S.pal;
  const stage = document.getElementById('stage');
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const E = { out: (x) => 1 - Math.pow(1 - x, 3), expo: (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x)), inOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2), back: (x) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }, lin: (x) => x };
  const seg = (t, a, b, e = E.out) => e(clamp((t - a) / (b - a)));
  const A = (n) => S.assets[n];
  const phone = (name, w, style = '', glow = '') => `<div class="phone" style="--w:${w}px;--glow:${glow};width:${w}px;${style}"><div class="scr"><img src="${A(name)}"></div><i class="isl"></i></div>`;
  const win = (name, w, style = '', glow = '') => `<div class="win" style="--w:${w}px;--glow:${glow};width:${w}px;${style}"><div class="bar"><i></i><i></i><i></i></div><img src="${A(name)}"></div>`;
  const words = (text, cls = '') => { let em = false; return text.split(' ').map((w) => { if (w.startsWith('*')) { em = true; w = w.slice(1); } let end = false; if (w.endsWith('*')) { end = true; w = w.slice(0, -1); } const out = em ? `<span class="w serif acc ${cls}">${w}</span>` : `<span class="w ${cls}">${w}</span>`; if (end) em = false; return out; }).join(' '); };
  const revealWords = (root, t0, step = 0.08, dur = 0.7) => { const ws = [...root.querySelectorAll('.w')]; return (lt) => ws.forEach((w, i) => { const p = seg(lt, t0 + i * step, t0 + i * step + dur, E.expo); w.style.opacity = p; w.style.transform = `translateY(${(1 - p) * 46}px)`; w.style.filter = p < 1 ? `blur(${(1 - p) * 10}px)` : 'none'; }); };
  const fs = (n) => Math.round(n * (portrait ? 1 : 1)) + 'px';

  // ---- background: soft moving light
  const bg = document.createElement('div'); bg.className = 'bgm'; stage.appendChild(bg);
  const blobs = [0, 1, 2].map((i) => { const b = document.createElement('i'); b.className = 'blob'; b.style.background = [P.accent, P.accent2, P.accent][i]; bg.appendChild(b); return b; });
  const bgUpdate = (t) => blobs.forEach((b, i) => { const s = [0.62, 0.5, 0.42][i] * Math.max(W, H); b.style.width = b.style.height = s + 'px'; b.style.left = (W * [0.78, 0.1, 0.5][i] + Math.sin(t * 0.5 + i * 2) * W * 0.08 - s / 2) + 'px'; b.style.top = (H * [0.08, 0.92, 0.5][i] + Math.cos(t * 0.42 + i * 1.7) * H * 0.06 - s / 2) + 'px'; b.style.opacity = [0.5, 0.36, 0.14][i] * (S.dark ? 1 : 0.7); });

  const T = {
    // ------------------------------------------------ big kinetic text (optionally with a sub line and chips)
    hook(el, p) {
      el.innerHTML = `<div class="center"><h1 class="h big" style="font-size:${fs(p.size || (portrait ? 128 : 124))}">${words(p.text)}</h1>${p.sub ? `<p class="sub">${p.sub}</p>` : ''}${p.chips ? `<div class="chips">${p.chips.map((c) => `<span class="chip">${c}</span>`).join('')}</div>` : ''}</div>`;
      const r = revealWords(el, 0.1); const sub = el.querySelector('.sub'); const chips = [...el.querySelectorAll('.chips .chip')];
      return (lt) => { r(lt); if (sub) { const q = seg(lt, 0.7, 1.3); sub.style.opacity = q; sub.style.transform = `translateY(${(1 - q) * 24}px)`; } chips.forEach((c, i) => { const q = seg(lt, 0.9 + i * 0.12, 1.5 + i * 0.12, E.back); c.style.opacity = q; c.style.transform = `scale(${0.7 + 0.3 * q})`; }); };
    },
    // ------------------------------------------------ app names that get crossed out and collapse into one
    collapse(el, p) {
      el.innerHTML = `<div class="center"><div class="cloud">${p.names.map((n) => `<span class="chip app">${n}</span>`).join('')}</div><h1 class="h big one" style="font-size:${fs(portrait ? 150 : 150)}">${words(p.then)}</h1></div>`;
      const cs = [...el.querySelectorAll('.app')]; const one = el.querySelector('.one'); const r = revealWords(one, 0);
      return (lt, dur) => {
        cs.forEach((c, i) => { const inP = seg(lt, i * 0.16, i * 0.16 + 0.5, E.back); const strike = seg(lt, 1.6 + i * 0.12, 1.9 + i * 0.12); const col = seg(lt, 3.1, 3.7, E.inOut); c.style.opacity = inP * (1 - col); c.style.transform = `translateY(${(1 - inP) * 40 + col * -120}px) scale(${(0.8 + 0.2 * inP) * (1 - col * 0.35)}) rotate(${(i % 2 ? 1 : -1) * (1 - strike) * 3}deg)`; c.style.textDecoration = strike > 0.5 ? 'line-through' : 'none'; c.style.textDecorationThickness = '5px'; c.style.textDecorationColor = P.accent; });
        const q = lt - 3.4; one.style.opacity = q > 0 ? 1 : 0; r(q);
      };
    },
    // ------------------------------------------------ one phone, rising, with a caption
    phone(el, p) {
      const w = p.w || (portrait ? 560 : 420), x = p.x ?? (portrait ? (W - w) / 2 : W * 0.62), y = p.y ?? (portrait ? H - w * 2.164 + 150 : (H - w * 2.164) / 2 + 40);
      const side = !portrait;
      el.innerHTML = `<div class="cap ${side ? 'left' : 'top'}"><div class="kick mono">${p.kicker || ''}</div><h2 class="h" style="font-size:${fs(p.size || (portrait ? 104 : 96))}">${words(p.title)}</h2>${p.sub ? `<p class="sub">${p.sub}</p>` : ''}${p.bullets ? `<ul class="bul">${p.bullets.map((b) => `<li>${b}</li>`).join('')}</ul>` : ''}</div><div class="ph" style="position:absolute;left:${x}px;top:${y}px">${phone(p.src, w, `transform:rotate(${p.rot || 0}deg)`, p.glow || P.accent + '66')}</div>${(p.floats || []).map((f) => `<div class="fl" style="position:absolute;left:${f.x}px;top:${f.y}px">${f.html}</div>`).join('')}`;
      const r = revealWords(el.querySelector('h2'), 0.15); const ph = el.querySelector('.ph'); const sub = el.querySelector('.sub'); const bul = [...el.querySelectorAll('.bul li')]; const fl = [...el.querySelectorAll('.fl')]; const kick = el.querySelector('.kick');
      return (lt) => { r(lt); const q = seg(lt, 0.2, 1.1, E.expo); ph.style.transform = `translateY(${(1 - q) * (portrait ? 700 : 500)}px) scale(${0.94 + 0.06 * q})`; ph.style.opacity = clamp(q * 2); const bob = Math.sin(lt * 1.6) * 8; ph.firstChild.style.translate = `0 ${bob}px`; if (sub) { const s = seg(lt, 0.6, 1.2); sub.style.opacity = s; sub.style.transform = `translateY(${(1 - s) * 20}px)`; } kick.style.opacity = seg(lt, 0, 0.5); bul.forEach((b, i) => { const s = seg(lt, 0.9 + i * 0.25, 1.4 + i * 0.25); b.style.opacity = s; b.style.transform = `translateX(${(1 - s) * -30}px)`; }); fl.forEach((f, i) => { const s = seg(lt, 1.0 + i * 0.3, 1.6 + i * 0.3, E.back); f.style.opacity = s; f.style.transform = `translateY(${(1 - s) * 60}px) scale(${0.85 + 0.15 * s})`; }); };
    },
    // ------------------------------------------------ three phones fanning out
    phones(el, p) {
      const w = p.w || (portrait ? 400 : 330); const cx = W / 2; const y0 = portrait ? H - w * 2.164 + 260 : H - w * 2.164 * 0.78;
      el.innerHTML = `<div class="cap top"><div class="kick mono">${p.kicker || ''}</div><h2 class="h" style="font-size:${fs(p.size || (portrait ? 104 : 88))}">${words(p.title)}</h2></div>${p.srcs.map((s, i) => `<div class="ph3" style="position:absolute;left:${cx - w / 2 + (i - 1) * w * 0.86}px;top:${y0 + (i === 1 ? -60 : 0)}px;z-index:${i === 1 ? 2 : 1}">${phone(s, w, `transform:rotate(${(i - 1) * 5}deg)`, P.accent + '55')}</div>`).join('')}`;
      const r = revealWords(el.querySelector('h2'), 0.1); const ps = [...el.querySelectorAll('.ph3')];
      return (lt) => { r(lt); ps.forEach((e, i) => { const q = seg(lt, 0.3 + i * 0.18, 1.2 + i * 0.18, E.expo); e.style.transform = `translateY(${(1 - q) * 800}px)`; e.style.opacity = clamp(q * 2); e.firstChild.style.translate = `0 ${Math.sin(lt * 1.5 + i) * 8}px`; }); };
    },
    // ------------------------------------------------ desktop window with a slow push-in
    desktop(el, p) {
      const w = p.w || (portrait ? W * 0.92 : W * 0.54); const x = p.x ?? (portrait ? (W - w) / 2 : W - w - 40); const y = p.y ?? (portrait ? H * 0.5 : (H - w * 0.625) / 2);
      el.innerHTML = `<div class="cap ${portrait ? 'top' : 'left'}" style="${portrait ? '' : 'width:38%'}"><div class="kick mono">${p.kicker || ''}</div><h2 class="h" style="font-size:${fs(p.size || (portrait ? 100 : 84))}">${words(p.title)}</h2>${p.sub ? `<p class="sub">${p.sub}</p>` : ''}</div><div class="wn" style="position:absolute;left:${x}px;top:${y}px">${win(p.src, w, 'transform:perspective(2400px) rotateY(-8deg) rotateX(3deg)', P.accent + '77')}</div>`;
      const r = revealWords(el.querySelector('h2'), 0.1); const wn = el.querySelector('.wn'); const sub = el.querySelector('.sub');
      return (lt, dur) => { r(lt); const q = seg(lt, 0.1, 1.2, E.expo); const push = 1 + 0.06 * (lt / dur); wn.style.transform = `translateX(${(1 - q) * 300}px) scale(${push})`; wn.style.opacity = clamp(q * 2); if (sub) { const s = seg(lt, 0.6, 1.2); sub.style.opacity = s; } };
    },
    // ------------------------------------------------ widgets stacking in
    widgets(el, p) {
      const cw = portrait ? 880 : 520, ch = portrait ? 520 : 300;
      el.innerHTML = `<div class="cap top"><div class="kick mono">${p.kicker || ''}</div><h2 class="h" style="font-size:${fs(p.size || (portrait ? 100 : 88))}">${words(p.title)}</h2></div><div class="stk" style="position:absolute;${portrait ? `left:${(W - cw) / 2}px;top:${H * 0.3}px;width:${cw}px` : `left:${(W - (cw * p.cards.length + 36 * (p.cards.length - 1))) / 2}px;top:${H * 0.4}px;display:flex;gap:36px;align-items:flex-start`}">${p.cards.map((c) => `<div class="wc" style="${portrait ? 'margin-bottom:36px' : `width:${cw}px`}">${c}</div>`).join('')}</div>`;
      const r = revealWords(el.querySelector('h2'), 0.1); const cs = [...el.querySelectorAll('.wc')];
      return (lt) => { r(lt); cs.forEach((c, i) => { const q = seg(lt, 0.4 + i * 0.35, 1.2 + i * 0.35, E.back); c.style.opacity = clamp(q * 1.6); c.style.transform = `translateX(${(1 - q) * (i % 2 ? 300 : -300)}px) rotate(${(1 - q) * (i % 2 ? 6 : -6)}deg)`; }); };
    },
    // ------------------------------------------------ notification cards dropping in
    notifs(el, p) {
      const wd = portrait ? 880 : 640;
      el.innerHTML = `<div class="cap top"><div class="kick mono">${p.kicker || ''}</div><h2 class="h" style="font-size:${fs(p.size || (portrait ? 100 : 88))}">${words(p.title)}</h2></div><div class="stk" style="position:absolute;left:${portrait ? (W - wd) / 2 : W * 0.5}px;top:${portrait ? H * 0.34 : H * 0.2}px;width:${wd}px">${p.cards.map((c) => `<div class="nc" style="margin-bottom:${portrait ? 28 : 20}px">${c}</div>`).join('')}</div>`;
      const r = revealWords(el.querySelector('h2'), 0.1); const cs = [...el.querySelectorAll('.nc')];
      return (lt) => { r(lt); cs.forEach((c, i) => { const q = seg(lt, 0.6 + i * 0.7, 1.3 + i * 0.7, E.back); c.style.opacity = clamp(q * 1.5); c.style.transform = `translateY(${(1 - q) * -120}px) scale(${0.92 + 0.08 * q})`; }); };
    },
    // ------------------------------------------------ a carousel of phones (themes), one centre stage at a time
    carousel(el, p) {
      const w = p.w || (portrait ? 520 : 380); const n = p.items.length;
      el.innerHTML = `<div class="cap top"><div class="kick mono">${p.kicker || ''}</div><h2 class="h" style="font-size:${fs(p.size || (portrait ? 110 : 90))}">${words(p.title)}</h2></div><div class="car">${p.items.map(([name, src]) => `<div class="ci" style="position:absolute;left:0;top:0">${phone(src, w, '', P.accent + '55')}<div class="lab mono">${name}</div></div>`).join('')}</div>`;
      const r = revealWords(el.querySelector('h2'), 0.1); const cs = [...el.querySelectorAll('.ci')]; const car = el.querySelector('.car');
      car.style.cssText = `position:absolute;left:${W / 2}px;top:${portrait ? H - w * 2.164 + 80 : H * 0.16}px;`;
      const per = p.per || 0.9;
      return (lt) => { r(lt); const pos = lt / per; cs.forEach((c, i) => { let d = i - pos; d = ((d + n / 2) % n + n) % n - n / 2; const a = Math.abs(d); c.style.transform = `translateX(${-w / 2 + d * w * 0.72}px) scale(${1 - clamp(a, 0, 2) * 0.16}) rotate(${d * 3}deg)`; c.style.opacity = clamp(1.35 - a * 0.6); c.style.zIndex = String(10 - Math.round(a * 3)); c.querySelector('.lab').style.opacity = clamp(1 - a * 2); c.querySelector('.lab').style.cssText += `;position:absolute;left:0;right:0;text-align:center;top:${w * 2.164 + 24}px;font-size:${portrait ? 30 : 22}px;color:${P.ink}`; }); };
    },
    // ------------------------------------------------ a grid of tiles popping in (the twelve tools)
    tiles(el, p) {
      const cols = portrait ? 3 : 4; const gap = 22; const tw = Math.floor((W * (portrait ? 0.9 : 0.86) - gap * (cols - 1)) / cols); const th = portrait ? 200 : 170;
      el.innerHTML = `<div class="cap top"><div class="kick mono">${p.kicker || ''}</div><h2 class="h" style="font-size:${fs(p.size || (portrait ? 104 : 84))}">${words(p.title)}</h2></div><div class="grid" style="position:absolute;left:${(W - (tw * cols + gap * (cols - 1))) / 2}px;top:${portrait ? H * 0.3 : H * 0.34}px;display:grid;grid-template-columns:repeat(${cols},${tw}px);gap:${gap}px">${p.items.map(([n, d, c], i) => `<div class="tile" style="height:${th}px;border-left:7px solid ${c}"><div class="mono" style="font-size:${portrait ? 18 : 14}px;color:${c}">${String(i + 1).padStart(2, '0')}</div><div class="h" style="font-size:${portrait ? 44 : 34}px;margin-top:${portrait ? 18 : 12}px">${n}</div><div class="tsub">${d}</div></div>`).join('')}</div>`;
      const r = revealWords(el.querySelector('h2'), 0.1); const ts = [...el.querySelectorAll('.tile')];
      return (lt) => { r(lt); ts.forEach((c, i) => { const q = seg(lt, 0.5 + i * 0.12, 1.0 + i * 0.12, E.back); c.style.opacity = clamp(q * 1.6); c.style.transform = `scale(${0.7 + 0.3 * q}) translateY(${(1 - q) * 40}px)`; }); };
    },
    // ------------------------------------------------ a timeline: one moment of the day at a time
    day(el, p) {
      const w = portrait ? 520 : 380; const n = p.moments.length;
      el.innerHTML = `<div class="cap top"><div class="kick mono">${p.kicker || ''}</div><h2 class="h" style="font-size:${fs(p.size || (portrait ? 100 : 84))}">${words(p.title)}</h2></div><div class="clock mono" style="position:absolute;left:0;right:0;top:${portrait ? H * 0.2 : H * 0.34}px;text-align:center;font-size:${portrait ? 78 : 64}px;color:${P.accent}"></div><div class="mom"></div>`;
      const r = revealWords(el.querySelector('h2'), 0.1); const clockEl = el.querySelector('.clock'); const mom = el.querySelector('.mom');
      mom.innerHTML = p.moments.map(([time, label, src]) => `<div class="mm" style="position:absolute;width:${w}px;left:${W / 2 - w / 2}px;top:${portrait ? H - w * 2.164 + 60 : H * 0.42}px">${phone(src, w, '', P.accent + '55')}<div class="lbl h" style="position:absolute;left:0;right:0;top:-${portrait ? 120 : 70}px;text-align:center;font-size:${portrait ? 54 : 40}px">${label}</div></div>`).join('');
      const ms = [...el.querySelectorAll('.mm')]; const per = p.per || 2.2;
      return (lt) => { r(lt); const idx = Math.min(n - 1, Math.floor(lt / per)); const q = (lt - idx * per) / per; clockEl.textContent = p.moments[idx][0]; ms.forEach((m, i) => { const on = i === idx; const inP = on ? seg(q, 0, 0.18, E.expo) : 0; const outP = on ? seg(q, 0.88, 1, E.lin) : 0; m.style.opacity = on ? inP * (1 - outP) : 0; m.style.transform = `translateY(${on ? (1 - inP) * 160 : 0}px) scale(${0.96 + 0.04 * inP})`; }); };
    },
    // ------------------------------------------------ the closing card
    cta(el, p) {
      el.innerHTML = `<div class="center"><img class="logo" src="${S.logo}" style="width:${portrait ? 190 : 150}px;height:${portrait ? 190 : 150}px;border-radius:${portrait ? 44 : 34}px"><h1 class="h big" style="font-size:${fs(portrait ? 150 : 130)};margin-top:28px">${words(p.title || 'Life OS')}</h1><p class="sub" style="font-size:${portrait ? 44 : 34}px">${p.sub || 'Your entire life. One system.'}</p><div class="chips">${(p.chips || ['Private', 'Works offline', 'One-time purchase']).map((c) => `<span class="chip">${c}</span>`).join('')}</div>${p.note ? `<p class="note">${p.note}</p>` : ''}</div>`;
      const logo = el.querySelector('.logo'); const r = revealWords(el.querySelector('h1'), 0.3); const sub = el.querySelector('.sub'); const chips = [...el.querySelectorAll('.chip')]; const note = el.querySelector('.note');
      return (lt) => { const q = seg(lt, 0, 0.8, E.back); logo.style.opacity = clamp(q * 2); logo.style.transform = `scale(${0.5 + 0.5 * q}) rotate(${(1 - q) * -12}deg)`; r(lt); const s = seg(lt, 0.9, 1.5); sub.style.opacity = s; sub.style.transform = `translateY(${(1 - s) * 20}px)`; chips.forEach((c, i) => { const z = seg(lt, 1.2 + i * 0.15, 1.8 + i * 0.15, E.back); c.style.opacity = z; c.style.transform = `scale(${0.7 + 0.3 * z})`; }); if (note) note.style.opacity = seg(lt, 2, 2.6); };
    },
  };

  const scenes = S.scenes.map(([a, b, type, props]) => { const el = document.createElement('div'); el.className = 'scene'; stage.appendChild(el); return { a, b, el, upd: T[type](el, props) }; });
  window.render = (t) => {
    bgUpdate(t);
    for (const s of scenes) {
      const on = t >= s.a && t < s.b; s.el.style.display = on ? 'block' : 'none';
      if (!on) continue;
      const lt = t - s.a, dur = s.b - s.a;
      s.el.style.opacity = Math.min(seg(lt, 0, 0.3, E.lin), 1 - seg(lt, dur - 0.3, dur, E.lin));
      s.upd(lt, dur);
    }
  };
})();
