export function renderDrawCountdown() {
  const el = document.getElementById('drawCountdown');
  if (!el) return;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const d = today.getDate();
  let nextDraw;
  if (d <= 1) {
    nextDraw = new Date(today.getFullYear(), today.getMonth(), 1);
  } else if (d <= 16) {
    nextDraw = new Date(today.getFullYear(), today.getMonth(), 16);
  } else {
    nextDraw = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  }
  const diffDays = Math.round((nextDraw - today) / (1000 * 60 * 60 * 24));
  const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const dateLabel = `${nextDraw.getDate()} ${months[nextDraw.getMonth()]}`;
  el.textContent = diffDays === 0
    ? `🎉 วันนี้วันหวยออก! (${dateLabel})`
    : `⏳ อีก ${diffDays} วัน ออกรางวัล (${dateLabel})`;
}
