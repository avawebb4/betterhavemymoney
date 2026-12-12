// Seasonal look for Better Have My Money: colors, emoji, the moving background
// (snow, blossoms, dandelion seeds, leaves), animals in the footer, holiday
// surprises, the "paid!" celebration and the "Did you pay?" pop-up.
// The season follows the calendar unless the owner picks one on the owner page.
// Previews: add ?season=spring (or summer, fall, winter) to any link, or
// ?holiday=halloween (newyear, valentines, stpatricks, earthday, july4,
// halloween, thanksgiving, christmas).

(function () {
  const EMOJI = {
    spring: { owed: "🌱", owe: "🌸", noneOwed: "🌷", noneOwe: "🌼", alone: "🪴", setup: "🌱", login: "🌿", who: "🌼", charge: "🌿", invite: "🌼", icon: "🌱" },
    summer: { owed: "🌻", owe: "🍉", noneOwed: "🌞", noneOwe: "🏖️", alone: "🌴", setup: "🌻", login: "☀️", who: "🌻", charge: "🍓", invite: "🌴", icon: "🌻" },
    fall:   { owed: "🍎", owe: "🍂", noneOwed: "🍄", noneOwe: "🎃", alone: "🌰", setup: "🍁", login: "🍂", who: "🍁", charge: "🍂", invite: "🍁", icon: "🍁" },
    winter: { owed: "🌲", owe: "🧣", noneOwed: "⛄", noneOwe: "☕", alone: "🦌", setup: "❄️", login: "⛄", who: "❄️", charge: "🌲", invite: "❄️", icon: "❄️" },
  };
  const NAMES = Object.keys(EMOJI);
  const byDate = (d = new Date()) =>
    ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "fall", "fall", "fall", "winter"][d.getMonth()];
  const previewParam = new URLSearchParams(location.search).get("season");
  const preview = NAMES.includes(previewParam) ? previewParam : null;
  const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- holidays ----------
  const HOLIDAYS = {
    newyear:      { hello: "Happy New Year!", emoji: ["🎉", "✨", "🥳"] },
    valentines:   { hello: "Happy Valentine's Day!", emoji: ["💕", "💗", "💌"] },
    stpatricks:   { hello: "Happy St. Patrick's Day!", emoji: ["🍀", "☘️"] },
    earthday:     { hello: "Happy Earth Day!", emoji: ["🌍", "🌱", "💚"] },
    july4:        { hello: "Happy 4th of July!", emoji: ["⭐", "🎆", "✨"] },
    halloween:    { hello: "Happy Halloween!", emoji: ["🎃", "👻", "🦇"] },
    thanksgiving: { hello: "Happy Thanksgiving!", emoji: ["🦃", "🥧", "🍁"] },
    christmas:    { hello: "Merry Christmas!", emoji: ["🎁", "🎄", "⭐"] },
  };
  function holidayOn(d = new Date()) {
    const m = d.getMonth() + 1, day = d.getDate();
    if ((m === 12 && day === 31) || (m === 1 && day === 1)) return "newyear";
    if (m === 2 && day === 14) return "valentines";
    if (m === 3 && day === 17) return "stpatricks";
    if (m === 4 && day === 22) return "earthday";
    if (m === 7 && day === 4) return "july4";
    if (m === 10 && day === 31) return "halloween";
    if (m === 11 && d.getDay() === 4 && day >= 22 && day <= 28) return "thanksgiving"; // 4th Thursday
    if (m === 12 && (day === 24 || day === 25)) return "christmas";
    return null;
  }
  const holidayParam = new URLSearchParams(location.search).get("holiday");
  const holidayKey = HOLIDAYS[holidayParam] ? holidayParam : holidayOn();

  const Theme = {
    season: null,
    choice: "auto", // what the owner picked: auto, winter, spring, summer, fall
    e: null,
    byDate,
    names: NAMES,
    // Called with the owner's choice from the server.
    useChoice(choice) {
      Theme.choice = choice || "auto";
      apply(preview || (Theme.choice === "auto" ? byDate() : Theme.choice));
    },
    // Shows a season right away (used for previews on the owner page).
    show(season) { apply(season); },
    holiday: holidayKey ? { key: holidayKey, ...HOLIDAYS[holidayKey] } : null,
    // The hedgehog, dressed for today (or for a given outfit).
    mascot(size = 64, outfit) {
      const key = outfit || (Theme.holiday && HOLIDAY_OUTFIT[Theme.holiday.key]) || Theme.season;
      return mascotSvg(key, size);
    },
    outfits: () => Object.keys(OUTFITS),
    // A burst of snowflakes / petals / seeds / leaves, by default where you last tapped.
    celebrate(x, y) {
      const tap = Theme.lastTap || { x: window.innerWidth / 2, y: window.innerHeight / 2 };
      sky.burst(x ?? tap.x, y ?? tap.y);
    },
    lastTap: null,
    modal,
    // Remembers that someone just went to Venmo, so we can ask "Did you pay?" when they come back.
    wentToVenmo(info) {
      try { sessionStorage.setItem("bhmm_venmo", JSON.stringify({ ...info, at: Date.now() })); } catch {}
    },
    // The handler returns false if the page isn't ready yet; call Theme.checkBack() once it is.
    onBackFromVenmo(handler) { backHandler = handler; checkBack(); },
    // Opens the Venmo app (on phones) to pay someone, with the amount and note filled in.
    // The Venmo app lets people pay with their balance, bank or any linked card.
    // If the app doesn't open (not installed, or on a computer), it uses the Venmo website.
    openVenmo,
    checkBack: () => checkBack(),
  };
  window.Theme = Theme;

  function apply(season) {
    if (!NAMES.includes(season)) season = byDate();
    const changed = season !== Theme.season;
    Theme.season = season;
    Theme.e = EMOJI[season];
    document.documentElement.dataset.season = season;
    const bar = document.getElementById("theme-color");
    if (bar) bar.setAttribute("content", { winter: "#f3f6f8", spring: "#fbf6ec", summer: "#fdf8e8", fall: "#fbf3e6" }[season]);
    // The hedgehog's name is Quill.
    document.querySelectorAll(".brand-mascot").forEach((el) => { el.innerHTML = Theme.mascot(44); el.title = "Quill"; });
    if (changed) {
      sky.reset();
      document.dispatchEvent(new CustomEvent("seasonchange", { detail: season }));
    }
  }

  // ---------- the moving background ----------
  const sky = (function () {
    const canvas = document.createElement("canvas");
    canvas.id = "sky";
    canvas.setAttribute("aria-hidden", "true");
    // Celebrations draw on a second layer above the cards, so they're never hidden.
    const topCanvas = document.createElement("canvas");
    topCanvas.id = "confetti";
    topCanvas.setAttribute("aria-hidden", "true");
    const backCtx = canvas.getContext("2d");
    const topCtx = topCanvas.getContext("2d");
    let ctx = backCtx;
    let w = 0, h = 0, dpr = 1, items = [], last = 0, running = false;
    let sizedWidth = 0;

    const rand = (a, b) => a + Math.random() * (b - a);
    const pick = (list) => list[Math.floor(Math.random() * list.length)];

    const KINDS = {
      winter: {
        density: 8500, max: 95,
        make(p) {
          p.star = Math.random() < 0.28;
          p.size = p.star ? rand(5, 9.5) : rand(1.8, 4);
          p.vy = rand(16, 30) + p.size * 3;
          p.amp = rand(10, 28); p.freq = rand(0.4, 1.1);
          p.alpha = rand(0.45, 0.85);
          p.spin = rand(-0.6, 0.6);
        },
        draw(p) {
          ctx.globalAlpha = p.alpha;
          if (!p.star) {
            ctx.fillStyle = "#9fbfd0";
            ctx.beginPath(); ctx.arc(0, 0, p.size, 0, Math.PI * 2); ctx.fill();
            return;
          }
          ctx.strokeStyle = "#8fb3c6"; ctx.lineWidth = 1.2; ctx.lineCap = "round";
          for (let i = 0; i < 6; i++) {
            ctx.rotate(Math.PI / 3);
            ctx.beginPath();
            ctx.moveTo(0, 0); ctx.lineTo(0, -p.size);
            ctx.moveTo(0, -p.size * 0.55); ctx.lineTo(p.size * 0.28, -p.size * 0.8);
            ctx.moveTo(0, -p.size * 0.55); ctx.lineTo(-p.size * 0.28, -p.size * 0.8);
            ctx.stroke();
          }
        },
      },
      spring: {
        density: 10000, max: 50,
        make(p) {
          p.size = rand(5, 10);
          p.petal = Math.random() < 0.4;
          p.color = pick(["#f7b7c8", "#f9c9d6", "#f3a6bd", "#fbd3df"]);
          p.vy = rand(22, 42); p.amp = rand(30, 60); p.freq = rand(0.3, 0.7);
          p.spin = rand(-1.4, 1.4); p.flip = rand(1, 2.5);
          p.alpha = rand(0.75, 0.95);
        },
        draw(p, t) {
          ctx.globalAlpha = p.alpha;
          ctx.scale(Math.max(0.25, Math.abs(Math.cos(t * p.flip + p.phase))), 1);
          ctx.fillStyle = p.color;
          if (p.petal) {
            ctx.beginPath(); ctx.ellipse(0, 0, p.size * 0.45, p.size * 0.75, 0, 0, Math.PI * 2); ctx.fill();
            return;
          }
          for (let i = 0; i < 5; i++) {
            ctx.rotate((Math.PI * 2) / 5);
            ctx.beginPath(); ctx.ellipse(0, -p.size * 0.55, p.size * 0.36, p.size * 0.55, 0, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = "#f6c96b";
          ctx.beginPath(); ctx.arc(0, 0, p.size * 0.22, 0, Math.PI * 2); ctx.fill();
        },
      },
      summer: {
        density: 20000, max: 24, sideways: true,
        make(p) {
          p.size = rand(12, 20);
          p.vx = rand(22, 48); p.vy = rand(-6, 3);
          p.amp = rand(10, 26); p.freq = rand(0.3, 0.8);
          p.spin = 0; p.tilt = rand(0.2, 0.5);
          p.alpha = rand(0.6, 0.9);
        },
        draw(p, t) {
          ctx.globalAlpha = p.alpha;
          ctx.rotate(Math.sin(t * p.freq + p.phase) * p.tilt + 0.25);
          const s = p.size;
          ctx.strokeStyle = "#a89c7c"; ctx.lineWidth = 0.9; ctx.lineCap = "round";
          // stalk and seed
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, s * 1.1); ctx.stroke();
          ctx.fillStyle = "#9b7b52";
          ctx.beginPath(); ctx.ellipse(0, s * 1.2, s * 0.08, s * 0.18, 0, 0, Math.PI * 2); ctx.fill();
          // fluffy top
          ctx.strokeStyle = "rgba(150, 140, 112, 0.7)"; ctx.lineWidth = 0.7;
          ctx.fillStyle = "#ffffff";
          for (let i = 0; i < 13; i++) {
            const a = Math.PI + (i / 12) * Math.PI; // a fan opening upward
            const x = Math.cos(a) * s * 0.9, y = Math.sin(a) * s * 0.9;
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(x, y); ctx.stroke();
            ctx.beginPath(); ctx.arc(x, y, 1.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          }
        },
      },
      fall: {
        density: 12000, max: 42,
        make(p) {
          p.size = rand(8, 14);
          p.color = pick(["#d97a3a", "#c9542f", "#e3a33b", "#b5652e", "#a5463a", "#d9a13b"]);
          p.vy = rand(30, 55); p.amp = rand(40, 80); p.freq = rand(0.4, 0.9);
          p.spin = rand(-2, 2); p.flip = rand(1, 2.2);
          p.alpha = rand(0.8, 0.95);
        },
        draw(p, t) {
          ctx.globalAlpha = p.alpha;
          ctx.scale(Math.max(0.2, Math.abs(Math.cos(t * p.flip + p.phase))), 1);
          const s = p.size;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, -s);
          ctx.quadraticCurveTo(s * 0.85, -s * 0.25, 0, s * 0.85);
          ctx.quadraticCurveTo(-s * 0.85, -s * 0.25, 0, -s);
          ctx.fill();
          ctx.strokeStyle = "rgba(90, 45, 20, 0.45)"; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(0, -s * 0.75); ctx.lineTo(0, s * 1.15); ctx.stroke();
        },
      },
    };

    // Phones show and hide the address bar while scrolling, which changes the
    // window height. To keep things falling smoothly, the canvas is sized once to
    // the tallest the screen can be, and only re-made when the width changes
    // (like turning the phone sideways).
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = Math.max(window.innerHeight, document.documentElement.clientHeight, window.screen ? window.screen.height : 0);
      for (const c of [canvas, topCanvas]) {
        c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
        c.style.width = w + "px"; c.style.height = h + "px";
      }
      sizedWidth = w;
    }

    function spawn(p, anywhere) {
      const kind = KINDS[Theme.season];
      kind.make(p);
      p.emoji = Theme.holiday && Math.random() < 0.4 ? pick(Theme.holiday.emoji) : null;
      if (p.emoji) { p.size = rand(13, 21); p.alpha = rand(0.75, 0.95); }
      p.phase = rand(0, Math.PI * 2);
      p.angle = rand(0, Math.PI * 2);
      if (kind.sideways) {
        p.x = anywhere ? rand(0, w) : -30;
        p.y = rand(0, h);
      } else {
        p.x = rand(0, w);
        p.y = anywhere ? rand(0, h) : -20;
      }
      p.baseX = p.x;
      return p;
    }

    function reset() {
      if (!Theme.season) return;
      if (!canvas.isConnected) document.body.prepend(canvas);
      if (!topCanvas.isConnected) document.body.appendChild(topCanvas);
      resize();
      const kind = KINDS[Theme.season];
      let count = Math.min(kind.max, Math.round((w * h) / kind.density));
      if (Theme.holiday && count < 18) count = 18; // summer has few seeds; holidays need a few more
      items = Array.from({ length: reduceMotion ? Math.ceil(count / 3) : count }, () => spawn({}, true));
      if (reduceMotion) { frame(0); return; }
      if (!running) { running = true; last = performance.now(); requestAnimationFrame(loop); }
    }

    function frame(t) {
      const kind = KINDS[Theme.season];
      ctx = backCtx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of items) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const sway = Math.sin(t * p.freq + p.phase) * p.amp;
        if (kind.sideways) ctx.translate(p.x, p.y + sway);
        else ctx.translate(p.x + sway, p.y);
        ctx.rotate(p.angle);
        drawOne(kind, p, t);
      }
      // celebration bursts, on the top layer
      ctx.globalAlpha = 1;
      ctx = topCtx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, topCanvas.width, topCanvas.height);
      for (const p of bursts) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        const fade = Math.min(1, p.life / 0.5);
        const keep = p.alpha;
        p.alpha = keep * fade;
        drawOne(KINDS[Theme.season], p, t);
        p.alpha = keep;
      }
      ctx.globalAlpha = 1;
      ctx = backCtx;
    }

    function drawOne(kind, p, t) {
      if (p.emoji) {
        ctx.globalAlpha = p.alpha;
        ctx.font = `${p.size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(p.emoji, 0, 0);
      } else {
        kind.draw(p, t);
      }
    }

    let bursts = [];
    function burst(x, y) {
      if (reduceMotion || !Theme.season) return;
      for (let i = 0; i < 40; i++) {
        const p = {};
        KINDS[Theme.season].make(p);
        if (Theme.season === "winter") p.star = true;
        p.phase = rand(0, Math.PI * 2);
        p.angle = rand(0, Math.PI * 2);
        const r = Math.random();
        p.emoji = Theme.holiday && r < 0.45 ? pick(Theme.holiday.emoji) : r > 0.8 ? "✨" : null;
        p.size = p.emoji ? rand(14, 22) : Math.max(p.size, 7) * 1.6;
        p.alpha = 0.95;
        const a = rand(0, Math.PI * 2), speed = rand(140, 340);
        p.x = x; p.y = y; p.bx = Math.cos(a) * speed; p.by = Math.sin(a) * speed - 160;
        p.spin = rand(-6, 6); p.life = rand(1.1, 1.7);
        bursts.push(p);
      }
      if (!running) { running = true; last = performance.now(); requestAnimationFrame(loop); }
    }

    function loop(now) {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const t = now / 1000;
      const kind = KINDS[Theme.season];
      for (const p of items) {
        if (kind.sideways) {
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.x > w + 40 || p.y < -60 || p.y > h + 60) spawn(p, false);
        } else {
          p.y += p.vy * dt;
          if (p.y > h + 30) spawn(p, false);
        }
        p.angle += p.spin * dt;
      }
      for (const p of bursts) {
        p.x += p.bx * dt; p.y += p.by * dt;
        p.by += 520 * dt; p.bx *= 0.985;
        p.angle += p.spin * dt;
        p.life -= dt;
      }
      bursts = bursts.filter((p) => p.life > 0);
      frame(t);
      requestAnimationFrame(loop);
    }

    let resizeTimer;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (Theme.season && Math.abs(window.innerWidth - sizedWidth) > 1) reset();
      }, 200);
    });
    return { reset, burst };
  })();


  // ---------- the hedgehog (the face of the app) ----------
  // Draws him facing right, holding a coin, dressed for the season or holiday.
  const flower = (x, y, petal, r = 2.6) =>
    [0, 72, 144, 216, 288].map((a) => {
      const rad = (a * Math.PI) / 180;
      return `<circle cx="${(x + Math.cos(rad) * r).toFixed(1)}" cy="${(y + Math.sin(rad) * r).toFixed(1)}" r="${(r * 0.8).toFixed(1)}" fill="${petal}"/>`;
    }).join("") + `<circle cx="${x}" cy="${y}" r="${(r * 0.6).toFixed(1)}" fill="#f6c96b"/>`;
  const OUTFITS = {
    winter: {
      mid: `<path d="M47 56 Q53 72 70 76 L69 82.5 Q49 79 43 60 Z" fill="#d9576f"/><path d="M49 63 Q54 72 64 76" stroke="#f5b3c4" stroke-width="1.4" fill="none" stroke-dasharray="3 3"/><path d="M44 61 L34 70 L38 73 L47 66 Z" fill="#c4475f"/><path d="M36 69.5 l2.6 2.4 M38.8 67 l2.6 2.4" stroke="#f5b3c4" stroke-width="1.1"/>`,
      over: `<path d="M44 37 Q44 14 60 14 Q76 16 74 38 Z" fill="#5f93a6"/><path d="M43 35 Q59 29 75 36 L74 42 Q59 35 44 41 Z" fill="#e1eef3"/><path d="M50 22 v12 M56 18 v14 M62 17 v15 M68 20 v14" stroke="#4f7f91" stroke-width="1.3" opacity="0.5"/><circle cx="60" cy="13" r="5.5" fill="#fff" stroke="#d6e3ea" stroke-width="1"/>`,
    },
    spring: {
      over: flower(47, 33, "#f59ab4") + flower(55, 28, "#fbd3df") + flower(63, 29, "#c39bd9") + flower(70, 34, "#f59ab4") +
        `<path d="M44 37 Q58 25 74 37" stroke="#7aa874" stroke-width="1.6" fill="none"/>`,
    },
    summer: {
      over: `<path d="M57 54 L47 51" stroke="#2f3a40" stroke-width="1.8" stroke-linecap="round"/><rect x="59" y="51" width="13" height="9" rx="3.5" fill="#2f3a40"/><path d="M61.5 53.5 l3 -1" stroke="#fff" stroke-width="1.3" stroke-linecap="round" opacity="0.8"/>` +
        `<path d="M40 34 Q58 30 78 36 Q74 38 70 37 Q66 22 56 22 Q47 22 46 34 Q43 34.5 40 34 Z" fill="#f2d48f"/><path d="M46 33 Q58 29 70 34" stroke="#e8834f" stroke-width="2.4" fill="none"/>`,
      hideEye: true,
    },
    fall: {
      over: `<g transform="rotate(-20 60 27)"><path d="M60 17 Q69 24 60 37 Q51 24 60 17 Z" fill="#d97a3a"/><path d="M60 20 V38" stroke="#a5463a" stroke-width="1.2"/></g><g transform="rotate(25 51 31)"><path d="M51 23 Q58 29 51 39 Q44 29 51 23 Z" fill="#e3a33b"/></g>`,
    },
    christmas: {
      over: `<path d="M44 38 Q50 14 66 16 Q80 18 86 34 L80 36 Q74 26 66 26 Q72 30 76 38 Z" fill="#d9574a"/><circle cx="85" cy="35" r="4.5" fill="#fff"/><path d="M42 36 Q59 30 77 37 L76 43 Q59 36 43 42 Z" fill="#fff"/>`,
    },
    halloween: {
      over: `<path d="M36 40 Q59 30 84 40 Q60 46 36 40 Z" fill="#5b3f7a"/><path d="M48 38 L60 8 Q63 14 70 38 Z" fill="#6c4d8f"/><path d="M50 34 Q60 31 69 34 L69 37 Q60 34 50 37 Z" fill="#f2a541"/>`,
    },
    party: {
      over: `<path d="M48 36 L60 8 L71 36 Z" fill="#6fb3e0"/><path d="M52.5 26 L67 26 M55.5 18 L64 18" stroke="#f6c96b" stroke-width="3"/><circle cx="60" cy="8" r="3.5" fill="#f59ab4"/>`,
    },
    valentines: { coin: "heart", over: flower(55, 29, "#f59ab4") + flower(64, 30, "#f9c9d6") },
    stpatricks: { over: `<g fill="#4fa36b"><circle cx="57" cy="25" r="4"/><circle cx="64" cy="25" r="4"/><circle cx="60.5" cy="19" r="4"/></g><path d="M60.5 25 L59 34" stroke="#3a8454" stroke-width="1.6"/>` },
  };
  const HOLIDAY_OUTFIT = { christmas: "christmas", halloween: "halloween", newyear: "party", july4: "party", valentines: "valentines", stpatricks: "stpatricks", earthday: "spring", thanksgiving: "fall" };

  function mascotSvg(outfitKey, size = 64, extraClass = "") {
    const o = OUTFITS[outfitKey] || {};
    const coin = o.coin === "heart"
      ? `<path d="M46 88 C30 78 32 64 40 64 C44 64 46 67 46 69 C46 67 48 64 52 64 C60 64 62 78 46 88 Z" fill="#f2668b" stroke="#d9476f" stroke-width="1.6"/>`
      : `<circle cx="46" cy="76" r="12" fill="#f6c96b" stroke="#d9a13b" stroke-width="2"/><text x="46" y="81" text-anchor="middle" font-size="14" font-weight="700" fill="#a06b00" font-family="system-ui, sans-serif">$</text>`;
    const eye = o.hideEye ? "" : `<circle cx="66" cy="56" r="3" fill="#3b2a20"/><circle cx="67" cy="55" r="1" fill="#fff"/>`;
    return `<svg class="mascot ${extraClass}" viewBox="4 4 92 88" width="${size}" height="${size}" aria-hidden="true">
      <g class="mascot-body">
        <path d="M14 72 L10 62 L17 59 L13 49 L22 47 L21 37 L30 38 L33 28 L41 33 L47 22 L53 31 L60 25 L63 35 L71 33 L72 43 L80 47 L78 72 Z" fill="#8a5a3c"/>
        <path d="M22 70 L19 62 L25 59 L23 51 L30 50 L31 42 L38 43 L42 35 L48 39 L53 32 L57 39 L64 38 L66 46 L72 50 L70 70 Z" fill="#a8703f"/>
        <ellipse cx="30" cy="86" rx="7" ry="3.4" fill="#6b4329"/><ellipse cx="66" cy="86" rx="7" ry="3.4" fill="#6b4329"/>
        ${o.under || ""}
        <ellipse cx="64" cy="62" rx="18" ry="15" fill="#f1d9b5"/>
        <circle cx="80" cy="62" r="3.6" fill="#3b2a20"/>
        <g class="mascot-eye">${eye}</g>
        <ellipse cx="68" cy="66" rx="3.5" ry="2" fill="#f4a6a0" opacity="0.7"/>
        <path d="M74 68 Q77 70 80 68.5" stroke="#3b2a20" stroke-width="1.2" fill="none" stroke-linecap="round"/>
        ${o.mid || ""}
        ${coin}
        <ellipse cx="57" cy="75" rx="4" ry="3" fill="#f1d9b5"/>
        ${o.over || ""}
      </g>
    </svg>`;
  }

  // ---------- pop-up ("Did you pay?") ----------
  function modal({ emoji = "", title, text = "", yes = "Yes", no = "Not yet" }) {
    return new Promise((resolve) => {
      const wrap = document.createElement("div");
      wrap.className = "modal-wrap";
      wrap.innerHTML = `
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          ${emoji ? `<div class="modal-emoji">${emoji}</div>` : ""}
          <h2 id="modal-title"></h2>
          <p class="muted"></p>
          <div class="modal-buttons">
            <button class="secondary" data-a="no"></button>
            <button data-a="yes"></button>
          </div>
        </div>`;
      wrap.querySelector("h2").textContent = title;
      wrap.querySelector("p").textContent = text;
      wrap.querySelector("[data-a=yes]").textContent = yes;
      wrap.querySelector("[data-a=no]").textContent = no;
      const done = (answer, e) => {
        if (e) Theme.lastTap = { x: e.clientX, y: e.clientY };
        wrap.remove(); resolve(answer);
      };
      wrap.querySelector("[data-a=yes]").onclick = (e) => done(true, e);
      wrap.querySelector("[data-a=no]").onclick = (e) => done(false, e);
      wrap.addEventListener("click", (e) => { if (e.target === wrap) done(false); });
      document.body.appendChild(wrap);
      wrap.querySelector("[data-a=yes]").focus();
    });
  }

  function openVenmo(event, username, cents, note) {
    const amount = (cents / 100).toFixed(2);
    const memo = note || "Better Have My Money";
    const web = "https://venmo.com/" + encodeURIComponent(username) + "?" +
      new URLSearchParams({ txn: "pay", amount, note: memo }).toString();
    const phone = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); // iPads that say they're Macs
    if (!phone) return; // let the normal link open the website
    if (event) event.preventDefault();
    const app = "venmo://paycharge?" + new URLSearchParams({ txn: "pay", recipients: username, amount, note: memo }).toString();
    let left = false;
    const onHide = () => { if (document.visibilityState === "hidden") left = true; };
    document.addEventListener("visibilitychange", onHide);
    window.location.href = app;
    setTimeout(() => {
      document.removeEventListener("visibilitychange", onHide);
      if (!left && document.visibilityState === "visible") window.location.href = web; // app didn't open
    }, 1600);
  }

  let backHandler = null;
  function checkBack() {
    if (!backHandler || document.visibilityState !== "visible") return;
    let info = null;
    try { info = JSON.parse(sessionStorage.getItem("bhmm_venmo") || "null"); } catch {}
    if (!info) return;
    // Only ask if they left at least a couple of seconds ago, and not more than an hour ago.
    const age = Date.now() - info.at;
    if (age < 1500 || age > 3600000) return;
    if (backHandler(info) === false) return; // not ready yet; try again later
    try { sessionStorage.removeItem("bhmm_venmo"); } catch {}
  }
  document.addEventListener("visibilitychange", checkBack);
  window.addEventListener("pageshow", () => setTimeout(checkBack, 300));
  window.addEventListener("focus", () => setTimeout(checkBack, 300));
  document.addEventListener("pointerdown", (e) => { Theme.lastTap = { x: e.clientX, y: e.clientY }; }, true);

  // ---------- footer: hills, flowers and winter animals ----------
  const BUNNY = (fur = "#fff", line = "#c9d7df", inner = "#f6c6d0") => `
    <svg class="critter bunny" viewBox="0 0 60 50" aria-hidden="true">
      <g class="hop">
        <ellipse cx="14.5" cy="33" rx="4.5" ry="4.2" fill="${fur}" stroke="${line}" stroke-width="1.4"/>
        <ellipse cx="29" cy="35" rx="14" ry="11" fill="${fur}" stroke="${line}" stroke-width="1.5"/>
        <g transform="rotate(-14 39 15)"><ellipse cx="39" cy="12" rx="3.3" ry="9" fill="${fur}" stroke="${line}" stroke-width="1.4"/><ellipse cx="39" cy="12.5" rx="1.5" ry="6" fill="${inner}"/></g>
        <g transform="rotate(12 46 15)"><ellipse cx="46" cy="12" rx="3.3" ry="9" fill="${fur}" stroke="${line}" stroke-width="1.4"/><ellipse cx="46" cy="12.5" rx="1.5" ry="6" fill="${inner}"/></g>
        <circle cx="42" cy="26" r="8.5" fill="${fur}" stroke="${line}" stroke-width="1.5"/>
        <circle cx="44.5" cy="25" r="1.4" fill="#2f3a40"/>
        <circle cx="45" cy="24.5" r="0.45" fill="#fff"/>
        <ellipse cx="45.5" cy="29.3" rx="2" ry="1.3" fill="#f6c6d0" opacity="0.8"/>
        <circle cx="49.6" cy="27" r="1.1" fill="#e8a0b0"/>
        <ellipse cx="37" cy="45" rx="5.5" ry="2.4" fill="${fur}" stroke="${line}" stroke-width="1.3"/>
      </g>
    </svg>`;
  const FOX = `
    <svg class="critter fox" viewBox="0 0 64 60" aria-hidden="true">
      <g class="tail">
        <path d="M33 55 C54 59 61 41 52 31 C53 42 47 50 33 50 Z" fill="#ec9250"/>
        <path d="M52 31 C56.5 34 58.5 39 57.5 43.5 C55 39 52 35.5 48.5 34 C49.5 32.8 50.6 31.8 52 31 Z" fill="#fffaf3"/>
      </g>
      <ellipse cx="28" cy="44.5" rx="11" ry="12.5" fill="#ec9250"/>
      <ellipse cx="28" cy="47.5" rx="6" ry="8" fill="#fffaf3"/>
      <path d="M16.8 19.5 L17.5 3.5 Q22 7 26.5 12 Z" fill="#ec9250"/>
      <path d="M39.2 19.5 L38.5 3.5 Q34 7 29.5 12 Z" fill="#ec9250"/>
      <path d="M18.8 15.5 L19.3 7.5 Q21.8 9.8 23.9 12.4 Z" fill="#f7c2b2"/>
      <path d="M37.2 15.5 L36.7 7.5 Q34.2 9.8 32.1 12.4 Z" fill="#f7c2b2"/>
      <ellipse cx="28" cy="22.5" rx="12.2" ry="10.6" fill="#ec9250"/>
      <ellipse cx="28" cy="27" rx="5.6" ry="4" fill="#fffaf3"/>
      <circle cx="23.2" cy="21.2" r="2" fill="#3b2a20"/>
      <circle cx="32.8" cy="21.2" r="2" fill="#3b2a20"/>
      <circle cx="23.8" cy="20.5" r="0.7" fill="#fff"/>
      <circle cx="33.4" cy="20.5" r="0.7" fill="#fff"/>
      <ellipse cx="28" cy="25.4" rx="1.5" ry="1.05" fill="#3b2a20"/>
      <path d="M26.6 27.2 Q28 28.5 29.4 27.2" stroke="#3b2a20" stroke-width="0.8" fill="none" stroke-linecap="round"/>
      <ellipse cx="19.6" cy="25" rx="1.9" ry="1.1" fill="#f4a6a0" opacity="0.55"/>
      <ellipse cx="36.4" cy="25" rx="1.9" ry="1.1" fill="#f4a6a0" opacity="0.55"/>
      <ellipse cx="24" cy="56.3" rx="3.4" ry="1.9" fill="#a8683f"/>
      <ellipse cx="32" cy="56.3" rx="3.4" ry="1.9" fill="#a8683f"/>
    </svg>`;
  const TREE_BIRD = `
    <svg class="critter tree" viewBox="0 0 50 70" aria-hidden="true">
      <rect x="22" y="56" width="6" height="10" rx="1.5" fill="#8a6a4f"/>
      <path d="M25 4 L39 26 L11 26 Z" fill="#4e7d62"/>
      <path d="M25 16 L43 42 L7 42 Z" fill="#4e7d62"/>
      <path d="M25 30 L46 58 L4 58 Z" fill="#4e7d62"/>
      <path d="M25 4 L30 12 Q27 14 25 12 Q23 14 20 12 Z" fill="#fff"/>
      <path d="M25 16 L31.5 25.5 Q28.5 28 25 25.5 Q21.5 28 18.5 25.5 Z" fill="#fff"/>
      <path d="M25 30 L33.5 41.5 Q29 44 25 41.5 Q21 44 16.5 41.5 Z" fill="#fff"/>
      <path d="M4 58 Q10 54 16 58 Q22 54 28 58 Q34 54 40 58 Q43 56 46 58 Z" fill="#fff"/>
      <g class="bird">
        <ellipse cx="39" cy="22" rx="6" ry="5.2" fill="#8a6f5a"/>
        <ellipse cx="40.5" cy="23.5" rx="3.6" ry="3.4" fill="#e07a5f"/>
        <circle cx="42" cy="18.5" r="3.6" fill="#8a6f5a"/>
        <circle cx="43" cy="18" r="0.9" fill="#2f3a40"/>
        <path d="M45.4 18.6 L48 19.3 L45.4 20.2 Z" fill="#f2a541"/>
        <path d="M33.5 21 L29.5 19 L33 23.5 Z" fill="#6f5848"/>
      </g>
    </svg>`;
  const SNOWMAN = `
    <svg class="critter snowman" viewBox="0 0 40 52" aria-hidden="true">
      <circle cx="20" cy="38" r="12" fill="#fff" stroke="#c9d7df" stroke-width="1.4"/>
      <circle cx="20" cy="18" r="8.5" fill="#fff" stroke="#c9d7df" stroke-width="1.4"/>
      <rect x="13" y="7" width="14" height="3" rx="1" fill="#2f4f5c"/>
      <rect x="15.5" y="0.5" width="9" height="8" rx="1.5" fill="#2f4f5c"/>
      <circle cx="17" cy="16.5" r="1.1" fill="#2f3a40"/><circle cx="23" cy="16.5" r="1.1" fill="#2f3a40"/>
      <path d="M20 19 L26 20.3 L20 21.3 Z" fill="#f2a541"/>
      <path d="M12.5 26 Q20 29.5 27.5 26 L27.5 28.5 Q20 32 12.5 28.5 Z" fill="#d9576f"/>
      <path d="M24 28 L26.5 35 L22.5 34 Z" fill="#d9576f"/>
      <circle cx="20" cy="35" r="1.1" fill="#2f3a40"/><circle cx="20" cy="40" r="1.1" fill="#2f3a40"/>
    </svg>`;


  // ---------- spring ----------
  const DUCK = `
    <svg class="critter duck" viewBox="0 0 64 50" aria-hidden="true">
      <g class="waddle">
        <path d="M10 30 L3 24 L12 27 Z" fill="#fff" stroke="#d8dccf" stroke-width="1.3" stroke-linejoin="round"/>
        <ellipse cx="28" cy="34" rx="18" ry="11.5" fill="#fff" stroke="#d8dccf" stroke-width="1.4"/>
        <path d="M18 31 Q27 25 35 33 Q27 39 18 31 Z" fill="#eef1e8"/>
        <path d="M38 30 Q40 22 42 18" stroke="#fff" stroke-width="9" stroke-linecap="round"/>
        <circle cx="44" cy="15" r="8.5" fill="#fff" stroke="#d8dccf" stroke-width="1.4"/>
        <path d="M51 15.5 Q58 15 59 18 Q55 20.5 50.5 19 Z" fill="#f2a541"/>
        <circle cx="46.5" cy="13" r="1.5" fill="#2f3a40"/><circle cx="47" cy="12.5" r="0.5" fill="#fff"/>
        <ellipse cx="44" cy="18.5" rx="1.8" ry="1" fill="#f6b8c4" opacity="0.7"/>
        <path d="M24 45 l-2 3.5 h5 Z M32 45 l-2 3.5 h5 Z" fill="#f2a541"/>
      </g>
    </svg>`;
  const DUCKLING = `
    <svg class="critter duckling" viewBox="0 0 32 30" aria-hidden="true">
      <g class="waddle">
        <ellipse cx="14" cy="19" rx="9.5" ry="7.5" fill="#ffd95a"/>
        <path d="M8 18 Q13 14.5 17 19 Q12 22 8 18 Z" fill="#f6c443"/>
        <circle cx="21" cy="10" r="6.3" fill="#ffd95a"/>
        <path d="M21 4 q1 -2.5 2.5 -1.5" stroke="#f6c443" stroke-width="1.3" fill="none" stroke-linecap="round"/>
        <path d="M26.5 10.5 Q31 10.5 31 12.5 Q28.5 14 26 13 Z" fill="#f2a541"/>
        <circle cx="23" cy="9" r="1.2" fill="#2f3a40"/><circle cx="23.4" cy="8.6" r="0.4" fill="#fff"/>
        <path d="M11 26 l-1.5 2.8 h4 Z M17 26 l-1.5 2.8 h4 Z" fill="#f2a541"/>
      </g>
    </svg>`;
  const TULIPS = `
    <svg class="critter tulips" viewBox="0 0 40 46" aria-hidden="true">
      <path d="M10 44 V24 M20 44 V18 M30 44 V26" stroke="#5c8a57" stroke-width="2" stroke-linecap="round"/>
      <path d="M20 36 Q12 30 13 24 Q18 28 20 36 Z M20 38 Q28 32 28 27 Q23 30 20 38 Z" fill="#7aa874"/>
      <path d="M5 18 Q5 26 10 26 Q15 26 15 18 L12.5 21 L10 16 L7.5 21 Z" fill="#f59ab4"/>
      <path d="M15 12 Q15 20 20 20 Q25 20 25 12 L22.5 15 L20 10 L17.5 15 Z" fill="#f6c96b"/>
      <path d="M25 20 Q25 28 30 28 Q35 28 35 20 L32.5 23 L30 18 L27.5 23 Z" fill="#c39bd9"/>
    </svg>`;

  // ---------- summer ----------
  const FROG = `
    <svg class="critter frog" viewBox="0 0 64 46" aria-hidden="true">
      <ellipse cx="32" cy="34" rx="20" ry="11.5" fill="#7cc36b"/>
      <ellipse cx="32" cy="37" rx="12" ry="7" fill="#c9eab0"/>
      <circle cx="22" cy="17" r="8" fill="#7cc36b"/><circle cx="42" cy="17" r="8" fill="#7cc36b"/>
      <circle cx="22" cy="16.5" r="5" fill="#fff"/><circle cx="42" cy="16.5" r="5" fill="#fff"/>
      <circle cx="23" cy="17" r="2.6" fill="#2f3a40"/><circle cx="43" cy="17" r="2.6" fill="#2f3a40"/>
      <circle cx="23.8" cy="16" r="0.9" fill="#fff"/><circle cx="43.8" cy="16" r="0.9" fill="#fff"/>
      <ellipse cx="32" cy="25" rx="15" ry="7" fill="#7cc36b"/>
      <path d="M26 27 Q32 31.5 38 27" stroke="#3f6e35" stroke-width="1.4" fill="none" stroke-linecap="round"/>
      <ellipse cx="21" cy="27" rx="2.6" ry="1.5" fill="#f4a6a0" opacity="0.6"/>
      <ellipse cx="43" cy="27" rx="2.6" ry="1.5" fill="#f4a6a0" opacity="0.6"/>
      <ellipse cx="16" cy="43" rx="6" ry="2.6" fill="#6ab35a"/><ellipse cx="48" cy="43" rx="6" ry="2.6" fill="#6ab35a"/>
    </svg>`;
  const BEE = `
    <svg class="critter bee" viewBox="0 0 26 22" aria-hidden="true">
      <ellipse cx="10" cy="5.5" rx="5" ry="4" fill="#dff1fb" opacity="0.9" stroke="#b9dcef" stroke-width="0.8"/>
      <ellipse cx="16" cy="5" rx="4.5" ry="3.6" fill="#dff1fb" opacity="0.9" stroke="#b9dcef" stroke-width="0.8"/>
      <ellipse cx="13" cy="13" rx="9" ry="6.5" fill="#ffd84d"/>
      <path d="M9.5 7.2 Q8 13 9.5 18.8 M14.5 6.6 Q13 13 14.5 19.4" stroke="#3b3a33" stroke-width="2.2" fill="none"/>
      <circle cx="19" cy="11.5" r="1.2" fill="#3b3a33"/>
      <path d="M3.6 13 L1 13.8 L3.8 14.8 Z" fill="#3b3a33"/>
    </svg>`;
  const SUNFLOWER = `
    <svg class="critter sunflower" viewBox="0 0 40 64" aria-hidden="true">
      <path d="M20 62 V24" stroke="#4fa36b" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M20 46 Q10 40 9 33 Q17 36 20 46 Z M20 52 Q30 46 31 39 Q23 42 20 52 Z" fill="#4fa36b"/>
      <g fill="#ffcc33">${Array.from({ length: 12 }, (_, i) => `<ellipse cx="20" cy="9" rx="3.4" ry="7" transform="rotate(${i * 30} 20 18)"/>`).join("")}</g>
      <circle cx="20" cy="18" r="6.5" fill="#8a5a3c"/>
      <circle cx="18" cy="16.5" r="1" fill="#6b4329"/><circle cx="22" cy="18" r="1" fill="#6b4329"/><circle cx="19.5" cy="20.5" r="1" fill="#6b4329"/>
    </svg>`;

  // ---------- fall ----------
  const SQUIRREL = `
    <svg class="critter squirrel" viewBox="0 0 60 64" aria-hidden="true">
      <g class="tail">
        <path d="M24 58 C4 58 -2 34 8 22 C16 12 30 14 30 24 C30 32 20 32 20 26 C14 34 14 50 28 54 Z" fill="#c9773d"/>
        <path d="M10 26 C14 20 22 19 25 23" stroke="#e39a5c" stroke-width="2.4" fill="none" stroke-linecap="round" opacity="0.8"/>
      </g>
      <ellipse cx="36" cy="46" rx="10.5" ry="12.5" fill="#c9773d"/>
      <ellipse cx="38" cy="49" rx="6" ry="8.5" fill="#f6dfc0"/>
      <path d="M30 18 L31 9 L35.5 15 Z" fill="#c9773d"/><path d="M42 18 L44 9 L46.5 16 Z" fill="#c9773d"/>
      <circle cx="38" cy="25" r="10" fill="#c9773d"/>
      <ellipse cx="41" cy="29" rx="6" ry="4.5" fill="#f6dfc0"/>
      <circle cx="35" cy="23" r="1.8" fill="#3b2a20"/><circle cx="43.5" cy="23" r="1.8" fill="#3b2a20"/>
      <circle cx="35.6" cy="22.4" r="0.6" fill="#fff"/><circle cx="44.1" cy="22.4" r="0.6" fill="#fff"/>
      <ellipse cx="40" cy="27.4" rx="1.5" ry="1.05" fill="#3b2a20"/>
      <ellipse cx="32" cy="27.5" rx="2" ry="1.2" fill="#f4a6a0" opacity="0.6"/>
      <g class="acorn">
        <ellipse cx="40" cy="41" rx="4.2" ry="5" fill="#d9a865"/>
        <path d="M35.4 38.5 Q40 33 44.6 38.5 Q40 40.5 35.4 38.5 Z" fill="#8a5a3c"/>
        <path d="M40 35 v-2.5" stroke="#6b4329" stroke-width="1.2" stroke-linecap="round"/>
      </g>
      <ellipse cx="35" cy="41.5" rx="3" ry="2.2" fill="#c9773d"/><ellipse cx="45" cy="41.5" rx="3" ry="2.2" fill="#c9773d"/>
      <ellipse cx="32" cy="58" rx="4" ry="2.2" fill="#a35e2c"/><ellipse cx="41" cy="58" rx="4" ry="2.2" fill="#a35e2c"/>
    </svg>`;
  const MUSHROOMS = `
    <svg class="critter mushrooms" viewBox="0 0 44 34" aria-hidden="true">
      <path d="M12 32 V22 Q12 19 15 19 Q18 19 18 22 V32 Z" fill="#fbf1e1"/>
      <path d="M3 22 Q3 8 15 8 Q27 8 27 22 Z" fill="#d9574a"/>
      <circle cx="10" cy="15" r="2" fill="#fff"/><circle cx="18" cy="12" r="2.4" fill="#fff"/><circle cx="22" cy="18" r="1.6" fill="#fff"/>
      <path d="M32 33 V27 Q32 25 34 25 Q36 25 36 27 V33 Z" fill="#fbf1e1"/>
      <path d="M26.5 27 Q26.5 18 34 18 Q41.5 18 41.5 27 Z" fill="#e0874a"/>
      <circle cx="31" cy="23" r="1.3" fill="#fff"/><circle cx="37" cy="22" r="1.5" fill="#fff"/>
    </svg>`;

  // In the footer he wears the season's outfit, or the holiday's on a holiday.
  const hero = (season) => mascotSvg((Theme.holiday && HOLIDAY_OUTFIT[Theme.holiday.key]) || season, 70, "walk");

  function mountFooter() {
    const footer = document.getElementById("footer");
    if (!footer) return;
    footer.innerHTML = `
      <div class="critters winter" aria-hidden="true">
        <div class="spot" style="left:3%">${BUNNY()}</div>
        <div class="spot hero" style="left:24%">${hero("winter")}</div>
        <div class="spot hide-small" style="left:46%">${SNOWMAN}</div>
        <div class="spot" style="left:60%">${TREE_BIRD}</div>
        <div class="spot" style="right:3%">${FOX}</div>
      </div>
      <div class="critters spring" aria-hidden="true">
        <div class="spot" style="left:3%">${BUNNY("#e2c29f", "#c9a37a", "#f6c6d0")}</div>
        <div class="spot hero" style="left:24%">${hero("spring")}</div>
        <div class="spot hide-small" style="left:46%">${TULIPS}</div>
        <div class="spot ducks" style="right:5%">${DUCK}${DUCKLING}${DUCKLING}</div>
      </div>
      <div class="critters summer" aria-hidden="true">
        <div class="spot" style="left:5%">${SUNFLOWER}</div>
        <div class="spot hero" style="left:22%">${hero("summer")}</div>
        <div class="spot bees" style="left:12%">${BEE}</div>
        <div class="spot bees two hide-small" style="left:55%">${BEE}</div>
        <div class="spot" style="right:8%">${FROG}</div>
      </div>
      <div class="critters fall" aria-hidden="true">
        <div class="spot hero" style="left:6%">${hero("fall")}</div>
        <div class="spot hide-small" style="left:40%">${MUSHROOMS}</div>
        <div class="spot" style="right:6%">${SQUIRREL}</div>
      </div>
      <svg class="hills" viewBox="0 0 400 48" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 48V30 Q25 12 50 28 T100 26 T150 30 T200 24 T250 30 T300 22 T350 30 T400 26 V48Z" class="h1"/>
        <path d="M0 48V36 Q30 24 60 36 T120 34 T180 38 T240 32 T300 38 T360 33 T400 36 V48Z" class="h2" opacity="0.6"/>
        <g class="flowers">
          <g class="dot"><circle cx="58" cy="24" r="2.2"/><circle cx="66" cy="24" r="2.2"/><circle cx="62" cy="20" r="2.2"/><circle cx="62" cy="28" r="2.2"/>
          <circle cx="234" cy="22" r="2.2"/><circle cx="242" cy="22" r="2.2"/><circle cx="238" cy="18" r="2.2"/><circle cx="238" cy="26" r="2.2"/>
          <circle cx="348" cy="25" r="2.2"/><circle cx="356" cy="25" r="2.2"/><circle cx="352" cy="21" r="2.2"/><circle cx="352" cy="29" r="2.2"/></g>
          <g class="dotc"><circle cx="62" cy="24" r="2"/><circle cx="238" cy="22" r="2"/><circle cx="352" cy="25" r="2"/></g>
        </g>
      </svg>
      <div class="ground">&copy; ${new Date().getFullYear()} Ava Webb</div>`;
  }

  // ---------- start ----------
  function boot() {
    mountFooter();
    if (Theme.holiday) {
      const header = document.querySelector("header");
      const banner = document.createElement("div");
      banner.className = "holiday-banner";
      banner.textContent = `${Theme.holiday.emoji[0]} ${Theme.holiday.hello} ${Theme.holiday.emoji[1]}`;
      if (header) header.after(banner);
    }
    Theme.useChoice("auto");
    fetch("/api/status")
      .then((r) => r.json())
      .then((s) => { if (s && s.season) Theme.useChoice(s.season); })
      .catch(() => {});
  }
  if (document.body) boot();
  else document.addEventListener("DOMContentLoaded", boot);
})();
