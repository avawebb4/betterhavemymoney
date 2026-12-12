// Fills in the preview card (the picture and title phones show for a link)
// on a pay page, so a texted link looks like "Pay Ava $20 🌲".

const SEASON_EMOJI = { winter: "❄️", spring: "🌱", summer: "🌻", fall: "🍁" }; // same as the reminder text
const byMonth = (d = new Date()) =>
  ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "fall", "fall", "fall", "winter"][d.getMonth()];

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const shortMoney = (cents) => "$" + (cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2));

export function renderPayPage(html, info, origin) {
  const season = info && info.season && info.season !== "auto" ? info.season : byMonth();
  const emoji = SEASON_EMOJI[season] || "🌱";
  let title = "Better Have My Money";
  let description = "This pay link doesn't work anymore.";
  if (info) {
    const unpaid = info.charges.filter((c) => c.status === "open");
    const total = unpaid.reduce((t, c) => t + c.amountCents, 0);
    const notes = [...new Set(unpaid.map((c) => c.note).filter(Boolean))];
    if (total > 0) {
      title = `Pay ${info.creditor.name} ${shortMoney(total)} ${emoji}`;
      description = (notes.length ? `For ${notes.join(" + ")}. ` : "") + "Tap to pay on Venmo.";
    } else {
      title = `All paid up with ${info.creditor.name} ${emoji}`;
      description = "Nothing to pay right now.";
    }
  }
  const image = `${origin}/og-${season}.png`;
  const tags = `
  <title>${esc(title)}</title>
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:image" content="${esc(image)}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Better Have My Money">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="description" content="${esc(description)}">`;
  return html.replace(/\s*<title>[^<]*<\/title>/, "").replace("<!--PREVIEW-->", tags);
}
