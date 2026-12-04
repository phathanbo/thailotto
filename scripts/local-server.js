const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const INDEX_PATH = path.join(__dirname, '..', 'index.html');

function parseThaiDateToISO(dateStr) {
  const months = {
    'มกราคม': '01', 'กุมภาพันธ์': '02', 'มีนาคม': '03', 'เมษายน': '04',
    'พฤษภาคม': '05', 'มิถุนายน': '06', 'กรกฎาคม': '07', 'สิงหาคม': '08',
    'กันยายน': '09', 'ตุลาคม': '10', 'พฤศจิกายน': '11', 'ธันวาคม': '12'
  };
  const parts = dateStr.trim().split(/\s+/);
  const day = parts[0].padStart(2, '0');
  const month = months[parts[1]] || '01';
  let yearCE = parseInt(parts[2], 10);
  if (yearCE > 2400) yearCE -= 543;
  return `${yearCE}-${month}-${day}`;
}

function formatISOToThaiDate(isoStr) {
  const thaiMonths = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
  ];
  const [year, month, day] = isoStr.split('-').map(Number);
  if (!year || !month || !day) return isoStr;
  return `${day} ${thaiMonths[month - 1]} ${year + 543}`;
}

async function fetchLatestFromGLO() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch('https://www.glo.or.th/api/lottery/getLatestLottery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal
    });
    const json = await response.json();
    if (!json || !json.response || !json.response.data) {
      throw new Error('โครงสร้างข้อมูลจาก API กองสลากไม่ถูกต้อง');
    }

    const resData = json.response;
    const prizes = resData.data;
    const drawDateISO = resData.date || (typeof resData.displayDate === 'string' ? parseThaiDateToISO(resData.displayDate) : new Date().toISOString().slice(0, 10));
    const displayDate = typeof resData.displayDate === 'string'
      ? resData.displayDate
      : (resData.displayDate?.th || formatISOToThaiDate(drawDateISO));
    return {
      drawDateISO,
      displayDate,
      firstPrize: prizes.first?.number?.map(n => n.value) || [],
      nearFirst: prizes.near1?.number?.map(n => n.value) || [],
      frontThree: prizes.last3f?.number?.map(n => n.value) || [],
      backThree: prizes.last3b?.number?.map(n => n.value) || [],
      backTwo: prizes.last2?.number?.map(n => n.value) || [],
      secondPrize: prizes.second?.number?.map(n => n.value) || [],
      thirdPrize: prizes.third?.number?.map(n => n.value) || [],
      fourthPrize: prizes.fourth?.number?.map(n => n.value) || [],
      fifthPrize: prizes.fifth?.number?.map(n => n.value) || []
    };
  } finally {
    clearTimeout(timeout);
  }
}

const server = http.createServer(async (req, res) => {
  if (req.url === '/api/latest-lottery') {
    try {
      const record = await fetchLatestFromGLO();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(record));
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: err.message || 'ไม่สามารถดึงข้อมูลจาก GLO API ได้' }));
    }
    return;
  }

  if (req.url === '/' || req.url === '/index.html') {
    fs.readFile(INDEX_PATH, (err, data) => {
      if (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('ไม่พบไฟล์ index.html');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(data);
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not Found');
});

server.listen(PORT, () => {
  console.log(`Local proxy server running at http://localhost:${PORT}`);
});
