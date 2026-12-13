// CLASS PROJECT (BMIS 235): when the app is opened from a class page
// (e.g. /app?back=/), show a small "← Back" button that returns there.
// Delete this file with the rest of public/project after presenting.
(function () {
  let back = new URLSearchParams(location.search).get("back");
  try {
    if (back) sessionStorage.setItem("bhmm_back", back);
    else back = sessionStorage.getItem("bhmm_back");
  } catch {}
  // Only go back to pages on this site.
  if (!back || !back.startsWith("/") || back.startsWith("//")) return;

  const a = document.createElement("a");
  a.href = back;
  a.textContent = back.includes("presentation") ? "← Back to presentation" : "← Back to project";
  a.style.cssText = [
    "position:fixed", "left:max(0.9rem, env(safe-area-inset-left))", "bottom:max(0.9rem, env(safe-area-inset-bottom))",
    "z-index:45", "padding:0.5rem 0.95rem", "border-radius:999px", "font:700 0.88rem/1.2 Nunito, ui-rounded, system-ui, sans-serif",
    "background:var(--card, #fff)", "color:var(--moss, #3f5a3c)", "border:1.5px solid var(--line, #ece4d3)",
    "text-decoration:none", "box-shadow:0 6px 16px -10px rgba(0,0,0,0.35)",
  ].join(";");
  document.body.appendChild(a);
  // Leave room at the bottom so the button never covers anything.
  const main = document.querySelector("main");
  if (main) main.style.paddingBottom = "5rem";
})();
