export function showStatus(msg, isError = false) {
  alert(msg);
}

export function formatThaiDrawDate(isoDate) {
  if (!isoDate) return '-';
  const months = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
  ];
  const [y, m, d] = isoDate.split('-').map(Number);
  return `งวดวันที่ ${d} ${months[m - 1]} ${y + 543}`;
}
