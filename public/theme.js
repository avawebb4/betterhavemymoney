// Seasonal look for Better Have My Money: colors, emoji, the moving background
// (snow, blossoms, dandelion seeds, leaves) and the winter animals in the footer.
// The season follows the calendar unless the owner picks one on the owner page.
// Add ?season=spring (or summer, fall, winter) to any link to preview a season.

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
  };
  window.Theme = Theme;

  function apply(season) {
    if (!NAMES.includes(season)) season = byDate();
    const changed = season !== Theme.season;
    Theme.season = season;
    Theme.e = EMOJI[season];
    document.documentElement.dataset.season = season;
    const icon = document.getElementById("favicon");
    if (icon) icon.href = `data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>${Theme.e.icon}</text></svg>`;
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
    const ctx = canvas.getContext("2d");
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
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      canvas.style.width = w + "px"; canvas.style.height = h + "px";
      sizedWidth = w;
    }

    function spawn(p, anywhere) {
      const kind = KINDS[Theme.season];
      kind.make(p);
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
      resize();
      const kind = KINDS[Theme.season];
      const count = Math.min(kind.max, Math.round((w * h) / kind.density));
      items = Array.from({ length: reduceMotion ? Math.ceil(count / 3) : count }, () => spawn({}, true));
      if (reduceMotion) { frame(0); return; }
      if (!running) { running = true; last = performance.now(); requestAnimationFrame(loop); }
    }

    function frame(t) {
      const kind = KINDS[Theme.season];
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of items) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const sway = Math.sin(t * p.freq + p.phase) * p.amp;
        if (kind.sideways) ctx.translate(p.x, p.y + sway);
        else ctx.translate(p.x + sway, p.y);
        ctx.rotate(p.angle);
        kind.draw(p, t);
      }
      ctx.globalAlpha = 1;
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
    return { reset };
  })();

  // ---------- footer: hills, flowers and winter animals ----------
  const BUNNY = `
    <svg class="critter bunny" viewBox="0 0 60 50" aria-hidden="true">
      <g class="hop">
        <ellipse cx="14.5" cy="33" rx="4.5" ry="4.2" fill="#fff" stroke="#c9d7df" stroke-width="1.4"/>
        <ellipse cx="29" cy="35" rx="14" ry="11" fill="#fff" stroke="#c9d7df" stroke-width="1.5"/>
        <g transform="rotate(-14 39 15)"><ellipse cx="39" cy="12" rx="3.3" ry="9" fill="#fff" stroke="#c9d7df" stroke-width="1.4"/><ellipse cx="39" cy="12.5" rx="1.5" ry="6" fill="#f6c6d0"/></g>
        <g transform="rotate(12 46 15)"><ellipse cx="46" cy="12" rx="3.3" ry="9" fill="#fff" stroke="#c9d7df" stroke-width="1.4"/><ellipse cx="46" cy="12.5" rx="1.5" ry="6" fill="#f6c6d0"/></g>
        <circle cx="42" cy="26" r="8.5" fill="#fff" stroke="#c9d7df" stroke-width="1.5"/>
        <circle cx="44.5" cy="25" r="1.4" fill="#2f3a40"/>
        <circle cx="45" cy="24.5" r="0.45" fill="#fff"/>
        <ellipse cx="45.5" cy="29.3" rx="2" ry="1.3" fill="#f6c6d0" opacity="0.8"/>
        <circle cx="49.6" cy="27" r="1.1" fill="#e8a0b0"/>
        <ellipse cx="37" cy="45" rx="5.5" ry="2.4" fill="#fff" stroke="#c9d7df" stroke-width="1.3"/>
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

  function mountFooter() {
    const footer = document.getElementById("footer");
    if (!footer) return;
    footer.innerHTML = `
      <div class="critters" aria-hidden="true">
        <div class="spot" style="left:6%">${BUNNY}</div>
        <div class="spot hide-small" style="left:38%">${SNOWMAN}</div>
        <div class="spot" style="left:58%">${TREE_BIRD}</div>
        <div class="spot" style="right:5%">${FOX}</div>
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
    Theme.useChoice("auto");
    fetch("/api/status")
      .then((r) => r.json())
      .then((s) => { if (s && s.season) Theme.useChoice(s.season); })
      .catch(() => {});
  }
  if (document.body) boot();
  else document.addEventListener("DOMContentLoaded", boot);
})();
