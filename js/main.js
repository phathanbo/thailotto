import { showStatus, formatThaiDrawDate } from './core/utils.js';
import { getNaksatByYear, getZodiacByDate, ZODIAC_SYMBOLS } from './astro/zodiac-data.js';
import { renderDrawCountdown } from './features/countdown.js';
import { getThaksaInfo, getThaiLunarInfo, getKalayokStatus } from './astro/astro-helpers.js';
  import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
  import { getFirestore, collection, getDocs, query, orderBy, limit } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

  const firebaseConfig = {
    apiKey: "AIzaSyBCF4TmnWchUj_lSS9zUlLdVrfN3i94qb4",
    authDomain: "lotto-eb153.firebaseapp.com",
    projectId: "lotto-eb153",
    storageBucket: "lotto-eb153.firebasestorage.app",
    messagingSenderId: "882827116262",
    appId: "1:882827116262:web:fd0ffe392e4c0a876f8527",
    measurementId: "G-ZXGZY3RP0E"
  };

  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app);
  let allRecords = [];

  let chart2DInstance = null;
  let chart3DInstance = null;

  async function loadFromLocalProxy() {
    if (window.location.port === '5500' || window.location.port === '5501') {
      throw new Error('ข้าม Local Proxy บน Live Server');
    }
    const res = await fetch('/api/latest-lottery');
    if (!res.ok) throw new Error('ไม่สามารถดึงข้อมูลจาก Local Proxy ได้');
    const record = await res.json();
    return [record];
  }

  window.loadLotteryData = async function(maxRecords = 24) {
    const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    const btn10Y = document.getElementById('load10YearsBtn');
    let timerInterval = null;
    if (btn10Y && maxRecords > 24) {
      const startTime = Date.now();
      btn10Y.disabled = true;
      btn10Y.textContent = '⏳ กำลังโหลดย้อนหลัง 10 ปี... (0.0 วินาที)';
      timerInterval = setInterval(() => {
        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
        btn10Y.textContent = `⏳ กำลังโหลดย้อนหลัง 10 ปี... (${elapsed} วินาที)`;
      }, 100);
    }
    try {
      const q = query(collection(db, "lottery_results"), orderBy("drawDateISO", "desc"), limit(maxRecords));
      const snapshot = await getDocs(q);
      allRecords = snapshot.docs.map(doc => doc.data());

      if (allRecords.length === 0 && isLocal) {
        allRecords = await loadFromLocalProxy();
      }

      if (allRecords.length === 0) {
        document.getElementById('latestGrid').innerHTML = '<div class="loader">ยังไม่มีข้อมูลในระบบ กรุณารัน GitHub Actions หรือ Backfill สถิติย้อนหลัง</div>';
        document.getElementById('historyBody').innerHTML = '';
        return;
      }

      renderLatest(allRecords[0]);
      renderTable(allRecords);
      populateDrawSelect(allRecords);
      renderAnalytics(allRecords);
      updateStatistics();
      initChecker();
      generateNextDrawGuidance();

    } catch (err) {
      if (isLocal) {
        try {
          allRecords = await loadFromLocalProxy();
          renderLatest(allRecords[0]);
          renderTable(allRecords);
          populateDrawSelect(allRecords);
          renderAnalytics(allRecords);
      updateStatistics();
      initChecker();
      generateNextDrawGuidance();
          return;
        } catch (proxyErr) {
          console.error("Local proxy error:", proxyErr);
        }
      }
      console.error("Error loading data:", err);
      document.getElementById('latestGrid').innerHTML = `<div class="loader" style="color:red;">เกิดข้อผิดพลาดในการเชื่อมต่อฐานข้อมูล: ${err.message}</div>`;
    } finally {
      if (timerInterval) clearInterval(timerInterval);
      if (btn10Y && maxRecords > 24) {
        btn10Y.textContent = allRecords.length > 0 ? `✅ โหลดแล้ว (${allRecords.length} งวด)` : 'โหลดข้อมูลย้อนหลัง 10 ปี (240 งวด)';
        btn10Y.disabled = allRecords.length > 0;
      }
    }
  }

  function renderLatest(latest) {
    document.getElementById('latestDate').textContent = latest.displayDate;
    document.getElementById('latestGrid').innerHTML = `
      <div class="prize-box highlight">
        <div class="prize-title">รางวัลที่ 1</div>
        <div class="prize-number">${latest.firstPrize[0] || '-'}</div>
      </div>
      <div class="prize-box">
        <div class="prize-title">เลขหน้า 3 ตัว</div>
        <div class="sub-numbers">${(latest.frontThree || []).join(' &nbsp;|&nbsp; ')}</div>
      </div>
      <div class="prize-box">
        <div class="prize-title">เลขท้าย 3 ตัว</div>
        <div class="sub-numbers">${(latest.backThree || []).join(' &nbsp;|&nbsp; ')}</div>
      </div>
      <div class="prize-box highlight">
        <div class="prize-title">เลขท้าย 2 ตัว</div>
        <div class="prize-number">${latest.backTwo[0] || '-'}</div>
      </div>
    `;
  }

  function computeStatPrediction(subset) {
    if (!subset || subset.length === 0) return { digits: [], pairs: [], threes: [] };
    const digitFreq = Array(10).fill(0);
    const lastSeenGap = Array(10).fill(subset.length);

    subset.forEach((r, idx) => {
      const nums = [...(r.backTwo || []), ...(r.frontThree || []), ...(r.backThree || [])];
      const seenInDraw = new Set();
      nums.forEach(n => {
        if (!n) return;
        for (const ch of n) {
          const d = parseInt(ch, 10);
          if (!isNaN(d)) {
            digitFreq[d]++;
            seenInDraw.add(d);
          }
        }
      });
      seenInDraw.forEach(d => {
        if (lastSeenGap[d] === subset.length) lastSeenGap[d] = idx;
      });
    });

    const sortedByFreq = digitFreq.map((c, d) => ({ d, c })).sort((a, b) => b.c - a.c);
    const topHot = sortedByFreq.slice(0, 3).map(x => x.d);
    const sortedByGap = lastSeenGap.map((g, d) => ({ d, g })).sort((a, b) => b.g - a.g);
    const coldDigits = sortedByGap.slice(0, 2).map(x => x.d);

    const twoPairs = [
      `${topHot[0]}${topHot[1]}`,
      `${topHot[0]}${topHot[2]}`,
      `${topHot[1]}${topHot[2]}`,
      `${topHot[0]}${coldDigits[0]}`,
      `${topHot[1]}${coldDigits[1]}`
    ];

    return {
      digits: Array.from(new Set([...topHot, ...coldDigits])).map(String),
      pairs: twoPairs
    };
  }

  function computeAstroPrediction(dateVal) {
    const [y, m, d] = dateVal.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const dayOfWeek = dt.getDay();
    const astroTable = [
      { name: 'อาทิตย์', power: '6', main: [1, 6, 8] },
      { name: 'จันทร์', power: '15', main: [2, 5, 4] },
      { name: 'อังคาร', power: '8', main: [3, 8, 6] },
      { name: 'พุธ', power: '17', main: [4, 7, 2] },
      { name: 'พฤหัสบดี', power: '19', main: [5, 1, 9] },
      { name: 'ศุกร์', power: '21', main: [6, 3, 1] },
      { name: 'เสาร์', power: '10', main: [7, 8, 0] }
    ];
    const info = astroTable[dayOfWeek];
    const lunar = getThaiLunarInfo(dt);
    const thaksa = getThaksaInfo(dayOfWeek);

    const sriNum = thaksa.map['ศรี'].num;
    const dechNum = thaksa.map['เดช'].num;
    const montriNum = thaksa.map['มนตรี'].num;
    const kaliNum = thaksa.map['กาลกิณี'].num;

    const rawPairs = [
      `${sriNum}${lunar.phaseDigit}`,
      `${sriNum}${dechNum}`,
      `${sriNum}${montriNum}`,
      `${dechNum}${lunar.phaseDigit}`,
      `${info.main[0]}${sriNum}`,
      `${lunar.lunarDay % 10}${sriNum}`
    ];
    const twoPairs = Array.from(new Set(rawPairs))
      .filter(p => !p.includes(String(kaliNum)))
      .slice(0, 5);

    const astroDigits = Array.from(new Set([
      sriNum, dechNum, montriNum, lunar.phaseDigit, ...info.main
    ]))
      .filter(n => n !== kaliNum)
      .map(String);

    return {
      dayName: info.name,
      power: info.power,
      sriNum: String(sriNum),
      dechNum: String(dechNum),
      kaliNum: String(kaliNum),
      digits: astroDigits,
      pairs: twoPairs
    };
  }

  function _oldRenderComparisonTab1() {
    const summaryEl = document.getElementById('compareSummary');
    const bodyEl = document.getElementById('compareBody');
    if (!summaryEl || !bodyEl) return;

    if (!allRecords || allRecords.length < 2) {
      summaryEl.innerHTML = '<div class="empty-msg">ต้องมีข้อมูลอย่างน้อย 2 งวดเพื่อเปรียบเทียบย้อนหลัง</div>';
      bodyEl.innerHTML = '<tr><td colspan="6" class="empty-msg">ไม่มีข้อมูลเพียงพอ</td></tr>';
      return;
    }

    const limitVal = document.getElementById('compareLimit')?.value || '20';
    const maxRows = limitVal === 'all' ? allRecords.length - 1 : Math.min(parseInt(limitVal, 10), allRecords.length - 1);
    const targetRecords = allRecords.slice(0, maxRows);

    let statHitCount = 0;
    let astroHitCount = 0;
    let clashHitCount = 0;
    let dechSriHitCount = 0;
    let pairHitCount = 0;

    const rowsHtml = targetRecords.map(rec => {
      const priorRecords = allRecords.filter(r => r.drawDateISO < rec.drawDateISO);
      if (priorRecords.length === 0) return '';

      const stat = computeStatPrediction(priorRecords);
      const astro = computeCompareAstroPrediction(rec.drawDateISO);
      const clashDigits = stat.digits.filter(d => astro.digits.includes(d));
      const clashPairs = stat.pairs.filter(p => astro.pairs.includes(p));

      const first1 = rec.firstPrize?.[0] || '';
      const top3 = first1.slice(-3);
      const top2 = first1.slice(-2);
      const bot2 = rec.backTwo?.[0] || '';
      const winDigits = new Set((top3 + bot2).split(''));
      const winTwo = new Set([top2, bot2]);

      const statDigitHits = stat.digits.filter(d => winDigits.has(d));
      const statPairHits = stat.pairs.filter(p => winTwo.has(p) || winTwo.has(p.split('').reverse().join('')));

      const astroDigitHits = astro.digits.filter(d => winDigits.has(d));
      const astroPairHits = astro.pairs.filter(p => winTwo.has(p) || winTwo.has(p.split('').reverse().join('')));

      const clashDigitHits = clashDigits.filter(d => winDigits.has(d));
      const clashPairHits = clashPairs.filter(p => winTwo.has(p) || winTwo.has(p.split('').reverse().join('')));

      const dechHit = winDigits.has(astro.dechNum);
      const sriHit = winDigits.has(astro.sriNum);

      if (statDigitHits.length > 0 || statPairHits.length > 0) statHitCount++;
      if (astroDigitHits.length > 0 || astroPairHits.length > 0) astroHitCount++;
      if (clashDigitHits.length > 0 || clashPairHits.length > 0) clashHitCount++;
      if (dechHit || sriHit) dechSriHitCount++;
      if (statPairHits.length > 0 || astroPairHits.length > 0 || clashPairHits.length > 0) pairHitCount++;

      const totalScore = (statPairHits.length + astroPairHits.length + clashPairHits.length) * 3 +
        statDigitHits.length + astroDigitHits.length + clashDigitHits.length;

      let verdict = '<span class="backtest-miss">ไม่เข้า</span>';
      if (statPairHits.length > 0 || astroPairHits.length > 0 || clashPairHits.length > 0) {
        verdict = '<span class="backtest-hit">เข้าชุด 2 ตัว!</span>';
      } else if (totalScore >= 3) {
        verdict = '<span class="backtest-hit">แม่นยำสูง</span>';
      } else if (totalScore >= 1) {
        verdict = '<span style="background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:6px;font-weight:600;">เข้าบางส่วน</span>';
      }

      const formatHits = (hits, pairs) => {
        const dText = hits.length ? hits.map(d => `<span class="backtest-hit">${d}</span>`).join('') : '<span class="backtest-miss">-</span>';
        const pText = pairs.length ? `<div style="margin-top:3px;">2ตัว: ${pairs.map(p => `<span class="backtest-hit">${p}</span>`).join('')}</div>` : '';
        return `<div>${dText}${pText}</div>`;
      };

      return `
        <tr>
          <td>
            <div style="font-weight:600;">${rec.displayDate}</div>
            <div style="font-size:0.78rem; color:var(--muted);">วัน${astro.dayName} (กำลัง ${astro.power})</div>
          </td>
          <td>
            <div>บน: <b>${top3 || '-'}</b> (2ตัว: <b>${top2 || '-'}</b>)</div>
            <div>ล่าง: <b style="color:#b91c1c;">${bot2 || '-'}</b></div>
          </td>
          <td>
            <div>เดช: <span class="${dechHit ? 'backtest-hit' : 'backtest-miss'}">${astro.dechNum}</span></div>
            <div style="margin-top:3px;">ศรี: <span class="${sriHit ? 'backtest-hit' : 'backtest-miss'}">${astro.sriNum}</span></div>
          </td>
          <td>${formatHits(statDigitHits, statPairHits)}</td>
          <td>${formatHits(astroDigitHits, astroPairHits)}</td>
          <td>${clashDigits.length ? formatHits(clashDigitHits, clashPairHits) : '<span style="color:var(--muted);font-size:0.8rem;">ไม่มีเลขชน</span>'}</td>
          <td>${verdict}</td>
        </tr>
      `;
    }).join('');

    const tested = targetRecords.length;
    const pct = (n) => tested > 0 ? ((n / tested) * 100).toFixed(1) : '0.0';

    summaryEl.innerHTML = `
      <div style="background:#f8fafc; padding:12px; border-radius:10px; border:1px solid var(--border);">
        <div style="font-size:0.8rem; color:var(--muted);">จำนวนงวดที่ทดสอบ</div>
        <div style="font-size:1.4rem; font-weight:700; color:var(--text);">${tested} งวด</div>
      </div>
      <div style="background:#fffbeb; padding:12px; border-radius:10px; border:1px solid #fde68a;">
        <div style="font-size:0.8rem; color:#92400e;">เดช / ศรี ประจำวันเข้า</div>
        <div style="font-size:1.4rem; font-weight:700; color:#b45309;">${pct(dechSriHitCount)}% <span style="font-size:0.85rem;font-weight:500;">(${dechSriHitCount}/${tested})</span></div>
      </div>
      <div style="background:#eff6ff; padding:12px; border-radius:10px; border:1px solid #bfdbfe;">
        <div style="font-size:0.8rem; color:#1e40af;">สูตรสถิติเข้า</div>
        <div style="font-size:1.4rem; font-weight:700; color:#1d4ed8;">${pct(statHitCount)}% <span style="font-size:0.85rem;font-weight:500;">(${statHitCount}/${tested})</span></div>
      </div>
      <div style="background:#fef3c7; padding:12px; border-radius:10px; border:1px solid #fcd34d;">
        <div style="font-size:0.8rem; color:#92400e;">สูตรเลขศาสตร์เข้า</div>
        <div style="font-size:1.4rem; font-weight:700; color:#b45309;">${pct(astroHitCount)}% <span style="font-size:0.85rem;font-weight:500;">(${astroHitCount}/${tested})</span></div>
      </div>
      <div style="background:#f0fdf4; padding:12px; border-radius:10px; border:1px solid #bbf7d0;">
        <div style="font-size:0.8rem; color:#166534;">จุดตัดเลขชนเด่นเข้า</div>
        <div style="font-size:1.4rem; font-weight:700; color:#15803d;">${pct(clashHitCount)}% <span style="font-size:0.85rem;font-weight:500;">(${clashHitCount}/${tested})</span></div>
      </div>
    `;

    bodyEl.innerHTML = rowsHtml || '<tr><td colspan="7" class="empty-msg">ไม่พบข้อมูลเปรียบเทียบ</td></tr>';
  }

  function populateDrawSelect(records) {
    const sel = document.getElementById('checkDrawSelect');
    sel.innerHTML = records.map((r, i) => `
      <option value="${r.drawDateISO}">${i === 0 ? 'งวดล่าสุด: ' : ''}${r.displayDate}</option>
    `).join('');
  }

  // ระบบตรวจผลสลาก (Checker UI)
  window.checkLotteryTicket = function() {
    const ticket = document.getElementById('checkNumberInput').value.trim();
    const selectedDate = document.getElementById('checkDrawSelect').value;
    const resultBox = document.getElementById('checkResult');

    if (!ticket || ticket.length !== 6) {
      alert('กรุณากรอกหมายเลขสลากให้ครบ 6 หลัก');
      return;
    }

    const draw = allRecords.find(r => r.drawDateISO === selectedDate) || allRecords[0];
    if (!draw) {
      alert('ไม่พบข้อมูลงวดที่เลือก');
      return;
    }

    const wonPrizes = [];
    const front3 = ticket.substring(0, 3);
    const back3 = ticket.substring(3);
    const back2 = ticket.substring(4);

    if (draw.firstPrize?.includes(ticket)) wonPrizes.push('รางวัลที่ 1 (6,000,000 บาท)');
    if (draw.nearFirst?.includes(ticket)) wonPrizes.push('รางวัลข้างเคียงรางวัลที่ 1 (100,000 บาท)');
    if (draw.secondPrize?.includes(ticket)) wonPrizes.push('รางวัลที่ 2 (200,000 บาท)');
    if (draw.thirdPrize?.includes(ticket)) wonPrizes.push('รางวัลที่ 3 (80,000 บาท)');
    if (draw.fourthPrize?.includes(ticket)) wonPrizes.push('รางวัลที่ 4 (40,000 บาท)');
    if (draw.fifthPrize?.includes(ticket)) wonPrizes.push('รางวัลที่ 5 (20,000 บาท)');

    if (draw.frontThree?.includes(front3)) wonPrizes.push(`รางวัลเลขหน้า 3 ตัว [${front3}] (4,000 บาท)`);
    if (draw.backThree?.includes(back3)) wonPrizes.push(`รางวัลเลขท้าย 3 ตัว [${back3}] (4,000 บาท)`);
    if (draw.backTwo?.includes(back2)) wonPrizes.push(`รางวัลเลขท้าย 2 ตัว [${back2}] (2,000 บาท)`);

    resultBox.style.display = 'block';
    if (wonPrizes.length > 0) {
      resultBox.className = 'check-result win';
      resultBox.innerHTML = `
        <h3 style="margin: 0 0 8px 0; color: var(--success); font-size: 1.3rem;">🎉 ยินดีด้วย! หมายเลข ${ticket} ถูกรางวัล</h3>
        <p style="margin: 0 0 8px 0; font-size: 0.95rem;">งวดประจำวันที่: <strong>${draw.displayDate}</strong></p>
        <ul style="margin: 0; padding-left: 20px;">
          ${wonPrizes.map(p => `<li><strong>${p}</strong></li>`).join('')}
        </ul>
      `;
    } else {
      resultBox.className = 'check-result lose';
      resultBox.innerHTML = `
        <h3 style="margin: 0 0 4px 0; color: var(--danger); font-size: 1.2rem;">เสียใจด้วย หมายเลข ${ticket} ไม่ถูกรางวัล</h3>
        <p style="margin: 0; font-size: 0.95rem;">งวดประจำวันที่: ${draw.displayDate}</p>
      `;
    }
  }
  window.renderComparisonTab = renderComparisonTab;;

  // วิเคราะห์สถิติ (Statistics Dashboard)
  function renderAnalytics(records) {
    if (typeof renderComparisonTab === 'function') renderComparisonTab();
    const count2D = {};
    const count3D = {};

    records.forEach(r => {
      // นับเลขท้าย 2 ตัว
      (r.backTwo || []).forEach(num => {
        if (num) count2D[num] = (count2D[num] || 0) + 1;
      });
      // นับเลขท้าย 3 ตัว
      (r.backThree || []).forEach(num => {
        if (num) count3D[num] = (count3D[num] || 0) + 1;
      });
    });

    const top2D = Object.entries(count2D).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const top3D = Object.entries(count3D).sort((a, b) => b[1] - a[1]).slice(0, 10);

    // คำนวณเลขท้าย 2 ตัว 00-99 ที่ออกน้อยสุด และไม่ออกเลยนานสุด
    const allTwoStats = [];
    for (let i = 0; i < 100; i++) {
      const num = String(i).padStart(2, '0');
      const count = count2D[num] || 0;
      const lastIdx = records.findIndex(r => (r.backTwo || []).includes(num));
      const gap = lastIdx === -1 ? records.length : lastIdx;
      const lastDate = lastIdx === -1 ? 'ยังไม่เคยออก' : records[lastIdx].displayDate;
      allTwoStats.push({ num, count, gap, lastDate });
    }

    const leastTwo = [...allTwoStats].sort((a, b) => a.count - b.count || b.gap - a.gap).slice(0, 10);
    const longestGapTwo = [...allTwoStats].sort((a, b) => b.gap - a.gap || a.count - b.count).slice(0, 10);

    document.getElementById('coldTwoContainer').innerHTML = leastTwo.map(item => `
      <li class="rank-item">
        <div>
          <span class="rank-num">${item.num}</span>
          <span class="rank-meta" style="margin-left: 8px;">${item.lastDate}</span>
        </div>
        <span class="rank-badge">${item.count} ครั้ง</span>
      </li>
    `).join('');

    document.getElementById('longestGapTwoContainer').innerHTML = longestGapTwo.map(item => `
      <li class="rank-item">
        <div>
          <span class="rank-num">${item.num}</span>
          <span class="rank-meta" style="margin-left: 8px;">${item.lastDate}</span>
        </div>
        <span class="rank-badge">${item.gap === records.length ? `ไม่ออกเลย ${records.length} งวด` : `ห่าง ${item.gap} งวด`}</span>
      </li>
    `).join('');

    const ctx2D = document.getElementById('chart2Digits').getContext('2d');
    const ctx3D = document.getElementById('chart3Digits').getContext('2d');

    if (chart2DInstance) chart2DInstance.destroy();
    if (chart3DInstance) chart3DInstance.destroy();

    chart2DInstance = new Chart(ctx2D, {
      type: 'bar',
      data: {
        labels: top2D.map(item => item[0]),
        datasets: [{
          label: 'จำนวนครั้งที่ออก',
          data: top2D.map(item => item[1]),
          backgroundColor: '#3b82f6',
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
      }
    });

    chart3DInstance = new Chart(ctx3D, {
      type: 'bar',
      data: {
        labels: top3D.map(item => item[0]),
        datasets: [{
          label: 'จำนวนครั้งที่ออก',
          data: top3D.map(item => item[1]),
          backgroundColor: '#f59e0b',
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
      }
    });
  }

  function renderTable(records) {
    const tbody = document.getElementById('historyBody');
    tbody.innerHTML = records.map(r => `
      <tr>
        <td><strong>${r.displayDate}</strong></td>
        <td style="color: var(--primary); font-weight: 700; font-size: 1.1rem;">${r.firstPrize[0] || '-'}</td>
        <td>${(r.frontThree || []).join(', ') || '-'}</td>
        <td>${(r.backThree || []).join(', ') || '-'}</td>
        <td style="font-weight: 700;">${r.backTwo[0] || '-'}</td>
        <td>
          <button onclick="openPrizeModal('${r.drawDateISO}')" style="padding: 6px 12px; border-radius: 6px; border: 1px solid var(--border); background: #f8fafc; cursor: pointer; font-size: 0.85rem; font-weight: 600;">
            ดูรางวัลทั้งหมด
          </button>
        </td>
      </tr>
    `).join('');
  }

  window.openPrizeModal = function(drawDateISO) {
    const draw = allRecords.find(r => r.drawDateISO === drawDateISO);
    if (!draw) return;

    document.getElementById('modalTitle').textContent = `ผลรางวัลทั้งหมด งวดวันที่ ${draw.displayDate}`;

    const [y, m, d] = draw.drawDateISO.split('-').map(Number);
    const dow = new Date(y, m - 1, d).getDay();
    const dayNames = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
    const thaksa = getThaksaInfo(dow);
    const numToRole = {};
    thaksa.list.forEach(item => { numToRole[String(item.num)] = item.role; });
    const describeDigits = (numStr) => String(numStr).split('').map(ch => `${ch}=${numToRole[ch] || 'นอกทักษา'}`).join(', ');

    const thaksaBar = `
      <div style="background:#fefce8; border:1px solid #fde68a; padding:10px 12px; border-radius:10px; margin-bottom:10px; font-size:0.85rem;">
        <div style="font-weight:700; color:#92400e; margin-bottom:4px;">ทักษาประจำวัน${dayNames[dow]}:</div>
        <div style="display:flex; flex-wrap:wrap; gap:6px;">
          ${thaksa.list.map(item => `<span style="background:white; border:1px solid #fcd34d; padding:2px 8px; border-radius:6px;"><b>${item.role}</b>: ${item.num}</span>`).join('')}
        </div>
      </div>
    `;

    const sections = [
      { label: 'รางวัลที่ 1', values: draw.firstPrize, showDetail: true },
      { label: 'รางวัลข้างเคียงรางวัลที่ 1', values: draw.nearFirst, showDetail: false },
      { label: 'เลขหน้า 3 ตัว', values: draw.frontThree, showDetail: true },
      { label: 'เลขท้าย 3 ตัว', values: draw.backThree, showDetail: true },
      { label: 'เลขท้าย 2 ตัว', values: draw.backTwo, showDetail: true },
      { label: 'รางวัลที่ 2', values: draw.secondPrize, showDetail: false },
      { label: 'รางวัลที่ 3', values: draw.thirdPrize, showDetail: false },
      { label: 'รางวัลที่ 4', values: draw.fourthPrize, showDetail: false },
      { label: 'รางวัลที่ 5', values: draw.fifthPrize, showDetail: false }
    ];

    document.getElementById('modalContent').innerHTML = thaksaBar + sections.map(s => `
      <div style="background: #f8fafc; padding: 12px; border-radius: 10px; border: 1px solid var(--border);">
        <div style="font-weight: 700; color: var(--primary); margin-bottom: 6px;">${s.label} (${(s.values || []).length} รางวัล)</div>
        <div style="display: flex; flex-wrap: wrap; gap: 8px; font-family: monospace; font-size: 1rem;">
          ${(s.values && s.values.length > 0) ? s.values.map(v => `
            <span title="${describeDigits(v)}" style="background: white; padding: 4px 8px; border-radius: 6px; border: 1px solid var(--border); display:inline-flex; flex-direction:column; align-items:center;">
              <span>${v}</span>
              ${s.showDetail ? `<span style="font-family:sans-serif; font-size:0.7rem; color:var(--muted); margin-top:2px;">${describeDigits(v)}</span>` : ''}
            </span>
          `).join('') : '-'}
        </div>
      </div>
    `).join('');

    document.getElementById('prizeModal').style.display = 'flex';
  };

  window.closePrizeModal = function() {
    document.getElementById('prizeModal').style.display = 'none';
  };

  window.filterTable = function() {
    const term = document.getElementById('searchInput').value.trim().toLowerCase();
    const filtered = allRecords.filter(r => {
      const allText = [
        r.displayDate,
        r.firstPrize?.[0],
        ...(r.frontThree || []),
        ...(r.backThree || []),
        r.backTwo?.[0]
      ].join(' ').toLowerCase();
      return allText.includes(term);
    });
    renderTable(filtered);
  };

  window.exportCSV = function() {
    if (allRecords.length === 0) return alert('ไม่มีข้อมูลสำหรับส่งออก');
    const headers = ['วันที่ออกรางวัล,รหัสวันที่,รางวัลที่ 1,เลขหน้า 3 ตัว (1),เลขหน้า 3 ตัว (2),เลขท้าย 3 ตัว (1),เลขท้าย 3 ตัว (2),เลขท้าย 2 ตัว'];
    const rows = allRecords.map(r => [
      `"${r.displayDate}"`,
      r.drawDateISO,
      `"${r.firstPrize?.[0] || ''}"`,
      `"${r.frontThree?.[0] || ''}"`,
      `"${r.frontThree?.[1] || ''}"`,
      `"${r.backThree?.[0] || ''}"`,
      `"${r.backThree?.[1] || ''}"`,
      `"${r.backTwo?.[0] || ''}"`
    ].join(','));

    const csvContent = "\uFEFF" + [headers, ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `thai-lotto-history-${new Date().toISOString().slice(0,10)}.csv`;
    link.click();
  };

  // คำนวณและแสดงผลสถิติความถี่
  let loaded240 = false;
  window.updateStatistics = function() {
    const rangeVal = document.getElementById('statRange').value;
    if ((rangeVal === '240' || rangeVal === 'all') && allRecords.length <= 24 && !loaded240) {
      loaded240 = true;
      loadLotteryData(240);
      return;
    }
    const subset = rangeVal === 'all' ? allRecords : allRecords.slice(0, parseInt(rangeVal, 10));

    if (subset.length === 0) {
      document.getElementById('hotDigitsContainer').innerHTML = '<div class="empty-msg">ไม่มีข้อมูล</div>';
      document.getElementById('topTwoContainer').innerHTML = '<li class="empty-msg">ไม่มีข้อมูล</li>';
      document.getElementById('topThreeContainer').innerHTML = '<li class="empty-msg">ไม่มีข้อมูล</li>';
      return;
    }

    const digitCounts = Array(10).fill(0);
    const twoMap = {};
    const threeMap = {};

    subset.forEach(r => {
      const twoNums = r.backTwo || [];
      const frontThreeNums = r.frontThree || [];
      const backThreeNums = r.backThree || [];

      twoNums.forEach(num => {
        if (!num) return;
        if (!twoMap[num]) twoMap[num] = { count: 0, lastDate: r.displayDate };
        twoMap[num].count++;
        for (const ch of num) {
          if (digitCounts[ch] !== undefined) digitCounts[ch]++;
        }
      });

      frontThreeNums.forEach(num => {
        if (!num) return;
        if (!threeMap[num]) threeMap[num] = { count: 0, lastDate: r.displayDate, types: new Set() };
        threeMap[num].count++;
        threeMap[num].types.add('หน้า');
        for (const ch of num) {
          if (digitCounts[ch] !== undefined) digitCounts[ch]++;
        }
      });

      backThreeNums.forEach(num => {
        if (!num) return;
        if (!threeMap[num]) threeMap[num] = { count: 0, lastDate: r.displayDate, types: new Set() };
        threeMap[num].count++;
        threeMap[num].types.add('ท้าย');
        for (const ch of num) {
          if (digitCounts[ch] !== undefined) digitCounts[ch]++;
        }
      });
    });

    const digitArray = digitCounts.map((count, digit) => ({ digit, count }))
      .sort((a, b) => b.count - a.count);
    const maxDigitCount = Math.max(...digitCounts, 1);

    document.getElementById('hotDigitsContainer').innerHTML = digitArray.map((item, idx) => {
      const pct = Math.round((item.count / maxDigitCount) * 100);
      const isTop = idx < 3 && item.count > 0;
      return `
        <div class="digit-row">
          <div class="digit-label ${isTop ? 'top' : ''}">${item.digit}</div>
          <div class="bar-wrap">
            <div class="bar-fill ${isTop ? 'top' : ''}" style="width: ${pct}%"></div>
          </div>
          <div class="digit-count">${item.count} ครั้ง</div>
        </div>
      `;
    }).join('');

    const sortedTwo = Object.entries(twoMap)
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 10);

    document.getElementById('topTwoContainer').innerHTML = sortedTwo.map(([num, info]) => `
      <li class="rank-item">
        <div>
          <span class="rank-num">${num}</span>
          <span class="rank-meta" style="margin-left: 8px;">ล่าสุด: ${info.lastDate}</span>
        </div>
        <span class="rank-badge">${info.count} ครั้ง</span>
      </li>
    `).join('');

    const sortedThree = Object.entries(threeMap)
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 10);

    document.getElementById('topThreeContainer').innerHTML = sortedThree.map(([num, info]) => `
      <li class="rank-item">
        <div>
          <span class="rank-num">${num}</span>
          <span class="rank-meta" style="margin-left: 8px;">(${Array.from(info.types).join('/')}) • ${info.lastDate}</span>
        </div>
        <span class="rank-badge">${info.count} ครั้ง</span>
      </li>
    `).join('');

    // สถิติตามวันในสัปดาห์ (0=อาทิตย์ ... 6=เสาร์) และวันที่ออก (ต้นเดือน vs กลางเดือน)
    const dowNames = ['วันอาทิตย์', 'วันจันทร์', 'วันอังคาร', 'วันพุธ', 'วันพฤหัสบดี', 'วันศุกร์', 'วันเสาร์'];
    const dowMap = Array.from({ length: 7 }, () => ({}));
    const periodMap = { start: {}, mid: {} };

    subset.forEach(r => {
      if (!r.drawDateISO) return;
      const [yy, mm, dd] = r.drawDateISO.split('-').map(Number);
      if (!yy || !mm || !dd) return;
      const dt = new Date(yy, mm - 1, dd);
      const dow = dt.getDay();
      const periodKey = dd <= 5 || dd >= 28 ? 'start' : 'mid';

      (r.backTwo || []).forEach(num => {
        if (!num) return;
        dowMap[dow][num] = (dowMap[dow][num] || 0) + 1;
        periodMap[periodKey][num] = (periodMap[periodKey][num] || 0) + 1;
      });
    });

    const dowThreeMap = Array.from({ length: 7 }, () => ({}));
    (allRecords || []).forEach(r => {
      if (!r.drawDateISO) return;
      const [ry, rm, rd] = r.drawDateISO.split('-').map(Number);
      const dow = new Date(ry, rm - 1, rd).getDay();
      const threeNums = [
        (r.firstPrize?.[0] || '').slice(-3),
        ...(r.frontThree || []),
        ...(r.backThree || [])
      ].filter(n => n && n.length === 3);
      threeNums.forEach(n => {
        dowThreeMap[dow][n] = (dowThreeMap[dow][n] || 0) + 1;
      });
    });

    const dowEl = document.getElementById('dayOfWeekStatsContainer');
    if (dowEl) {
      dowEl.innerHTML = dowMap.map((counts, dow) => {
        const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3);
        const topText = top.length > 0
          ? top.map(([n, c]) => `<span class="rank-num" style="font-size:0.95rem;">${n}</span> <span class="rank-meta">(${c})</span>`).join(' ')
          : '<span class="rank-meta">ไม่มีข้อมูล</span>';

        const top3 = Object.entries(dowThreeMap[dow]).sort((a, b) => b[1] - a[1]).slice(0, 3);
        const top3Text = top3.length > 0
          ? top3.map(([n, c]) => `<span class="rank-num" style="font-size:0.95rem; background:#eff6ff; color:#1d4ed8;">${n}</span> <span class="rank-meta">(${c})</span>`).join(' ')
          : '<span class="rank-meta">ไม่มีข้อมูล</span>';

        return `
          <li class="rank-item" style="flex-direction:column; align-items:flex-start; gap:6px;">
            <strong>${dowNames[dow]}</strong>
            <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
              <span style="font-size:0.78rem; color:var(--muted); min-width:42px;">2 ตัว:</span> ${topText}
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
              <span style="font-size:0.78rem; color:var(--muted); min-width:42px;">3 ตัว:</span> ${top3Text}
            </div>
          </li>
        `;
      }).join('');
    }

    const drawDayEl = document.getElementById('drawDayStatsContainer');
    if (drawDayEl) {
      const periods = [
        { label: 'งวดต้นเดือน (วันที่ 1)', counts: periodMap.start },
        { label: 'งวดกลางเดือน (วันที่ 16)', counts: periodMap.mid }
      ];
      drawDayEl.innerHTML = periods.map(p => {
        const top = Object.entries(p.counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
        const topText = top.length > 0
          ? top.map(([n, c]) => `<span class="rank-num" style="font-size:0.95rem;">${n}</span> <span class="rank-meta">(${c})</span>`).join(' ')
          : '<span class="rank-meta">ไม่มีข้อมูล</span>';
        return `
          <li class="rank-item" style="flex-direction: column; align-items: flex-start; gap: 8px;">
            <strong>${p.label}</strong>
            <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">${topText}</div>
          </li>
        `;
      }).join('');
    }
  };

  // ตั้งค่าเริ่มต้นวันที่ออกรางวัลงวดถัดไป (วันที่ 1 หรือ 16 ถัดไปอัตโนมัติ)
  function initNextDrawDate() {
    const input = document.getElementById('nextDrawDate');
    if (input.value) return;
    const now = new Date();
    let year = now.getFullYear();
    let month = now.getMonth();
    let day = now.getDate();

    let targetDay = 16;
    if (day < 1) {
      targetDay = 1;
    } else if (day < 16) {
      targetDay = 16;
    } else {
      targetDay = 1;
      month += 1;
      if (month > 11) { month = 0; year += 1; }
    }
    const mm = String(month + 1).padStart(2, '0');
    const dd = String(targetDay).padStart(2, '0');
    input.value = `${year}-${mm}-${dd}`;
  }

  // คำนวณแนวทางทั้ง 2 ศาสตร์
  window.generateNextDrawGuidance = function() {
    initNextDrawDate();
    renderStatGuidance();
    renderAstroGuidance();
    renderZodiacGuidance();
    renderDayZodiacCombo();
    renderTopFocusBox();
    renderVideoScript();
    renderBacktestComparison([], [], []);
    if (typeof renderInlinePosterPreview === 'function') renderInlinePosterPreview();
  };

  function renderDayZodiacCombo() {
    const box = document.getElementById('dayZodiacComboContent');
    const dateVal = document.getElementById('nextDrawDate')?.value;
    if (!box || !dateVal) return;

    const [y, m, d] = dateVal.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const dow = dt.getDay();
    const dayNames = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
    const thaksa = getThaksaInfo(dow);

    const sri = String(thaksa.map['ศรี'].num);
    const dech = String(thaksa.map['เดช'].num);
    const montri = String(thaksa.map['มนตรี'].num);
    const kali = String(thaksa.map['กาลกิณี'].num);

    const z = getZodiacByDate(m, d);
    const naksat = getNaksatByYear(y);

    const dayMain = [sri, dech, montri];
    const allCounts = {};
    [...new Set(dayMain), ...new Set(z.nums), ...new Set(naksat.nums)].forEach(n => {
      allCounts[n] = (allCounts[n] || 0) + 1;
    });
    const clashDigits = Object.entries(allCounts).filter(([, c]) => c >= 2).map(([n]) => n);

    const rawPairs = [];
    dayMain.forEach(dn => {
      z.nums.forEach(zn => {
        if (dn !== zn) rawPairs.push(`${dn}${zn}`);
      });
      naksat.nums.forEach(nn => {
        if (dn !== nn) rawPairs.push(`${dn}${nn}`);
      });
    });
    const comboPairs = Array.from(new Set(rawPairs)).slice(0, 6);
    const comboThrees = Array.from(new Set([
      `${sri}${z.nums[0]}${naksat.nums[0]}`,
      `${montri}${z.nums[1]}${naksat.nums[1]}`
    ]));

    window.latestDayZodiacData = {
      digits: Array.from(new Set([...dayMain, ...z.nums, ...naksat.nums])),
      pairs: comboPairs,
      threes: comboThrees,
      dayName: dayNames[dow],
      sri, dech, montri,
      zodiacName: z.name,
      naksatName: naksat.name,
      clashDigits
    };
    box.innerHTML = `
      <div style="font-size:0.86rem; color:#5b21b6; margin-bottom:10px; line-height:1.5;">
        <b>วัน${dayNames[dow]}</b> (ศรี:${sri}, เดช:${dech}, มนตรี:${montri}) ×
        <b>ราศี${z.name}</b> (ธาตุ${z.element}: ${z.nums.join(', ')}) ×
        <b>ปี${naksat.name}</b> (${naksat.nums.join(', ')})
      </div>
      <div style="font-size:0.88rem; font-weight:600; color:#4c1d95;">เลขชนเด่น (ตรงกัน 2–3 ศาสตร์):</div>
      <div class="num-chips">
        ${clashDigits.length ? clashDigits.map(n => `<span class="chip clash-digit">ชนเด่น ${n} (${allCounts[n]} ศาสตร์)</span>`).join('') : '<span style="font-size:0.85rem; color:var(--muted);">ไม่มีเลขชนตรงกัน (ใช้เลขจับคู่ด้านล่างแทน)</span>'}
      </div>
      <div style="font-size:0.88rem; font-weight:600; color:#4c1d95;">ชุด 2 ตัว &amp; 3 ตัว (วัน × ราศี × ปีนักษัตร):</div>
      <div class="num-chips">
        ${comboPairs.map(p => `<span class="chip clash-pair">${p}</span>`).join('')}
        ${comboThrees.map(t => `<span class="chip astro-main">${t}</span>`).join('')}
      </div>
      <div class="guide-note" style="margin-top:8px;">
        <strong>ที่มาของตัวเลข:</strong> นำเลขมงคลประจำ<b>วัน${dayNames[dow]}</b> (ศรี ${sri}, เดช ${dech}, มนตรี ${montri}) มาเทียบหาจุดตัดกับเลขธาตุประจำ<b>ราศี${z.name}</b> (${z.nums.join(', ')}) และเลขประจำ<b>ปี${naksat.name}</b> (${naksat.nums.join(', ')}) โดยเลขที่ปรากฏซ้ำตั้งแต่ 2 ศาสตร์ขึ้นไปจะถูกยกเป็น<b>เลขชนเด่น</b> และนำมาจับคู่ไขว้เป็นชุด 2 ตัว / 3 ตัวครับ
      </div>
    `;
  }

  function renderTopFocusBox() {
    const box = document.getElementById('topFocusContent');
    if (!box) return;
    const astro = latestAstroData || { digits: [], pairs: [], threes: [] };
    const dz = window.latestDayZodiacData || { digits: [], pairs: [], threes: [], sri: '', dech: '' };

    const scores = {};
    const addScore = (d, pts) => {
      if (!d && d !== 0) return;
      const k = String(d);
      scores[k] = (scores[k] || 0) + pts;
    };

    if (dz.sri) addScore(dz.sri, 3);
    if (dz.dech) addScore(dz.dech, 2);
    if (dz.montri) addScore(dz.montri, 2);
    (astro.digits || []).forEach(d => addScore(d, 1));
    (dz.digits || []).forEach(d => addScore(d, 1));
    (dz.clashDigits || []).forEach(d => addScore(d, 2));

    const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
    const topDigits = ranked.slice(0, 2).map(([d]) => d);
    const focusPairs = Array.from(new Set([
      ...(dz.pairs || []).filter(p => topDigits.some(d => p.includes(d))),
      ...(astro.pairs || []).filter(p => topDigits.some(d => p.includes(d)))
    ])).slice(0, 3);
    const focusThrees = Array.from(new Set([...(dz.threes || []), ...(astro.threes || [])])).slice(0, 2);
    window.latestTopFocusData = { digits: topDigits, pairs: focusPairs, threes: focusThrees };

    box.innerHTML = `
      <div style="display:flex; flex-wrap:wrap; gap:16px; align-items:center;">
        <div>
          <span style="font-weight:700;">เลขวิ่ง / รูดเน้นสุด:</span>
          ${topDigits.map(d => `<span class="chip clash-digit" style="font-size:1.05rem; padding:4px 12px; margin-left:4px;">${d}</span>`).join('')}
        </div>
        <div>
          <span style="font-weight:700;">2 ตัวเน้น:</span>
          ${focusPairs.length ? focusPairs.map(p => `<span class="chip clash-pair" style="margin-left:4px;">${p}</span>`).join('') : '-'}
        </div>
        <div>
          <span style="font-weight:700;">3 ตัวเน้น:</span>
          ${focusThrees.length ? focusThrees.map(t => `<span class="chip astro-main" style="margin-left:4px;">${t}</span>`).join('') : '-'}
        </div>
      </div>
    `;
  }

  function renderVideoScript() {
    const box = document.getElementById('videoScriptBox');
    const dateVal = document.getElementById('nextDrawDate')?.value;
    if (!box || !dateVal) return;

    const dz = window.latestDayZodiacData || {};
    const astro = latestAstroData || { digits: [], pairs: [], threes: [] };
    const thaiDate = formatThaiDrawDate(dateVal);
    const [y, m, d] = dateVal.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const lunar = getThaiLunarInfo(dt);
    const kalayok = getKalayokStatus(dt);

    const clashText = (dz.clashDigits && dz.clashDigits.length)
      ? `เลขชนเด่นที่ตรงกันหลายศาสตร์ ได้แก่ ${dz.clashDigits.join(', ')}`
      : `เลขเด่นน่าจับตา ได้แก่ ${(astro.digits || []).slice(0, 4).join(', ')}`;

    const allDigitsText = Array.from(new Set([...(astro.digits || []), ...(dz.digits || [])])).slice(0, 6).join(', ');
    const pairsText = Array.from(new Set([...(astro.pairs || []).slice(0, 4), ...(dz.pairs || []).slice(0, 4)])).join(', ');
    const threesText = Array.from(new Set([...(astro.threes || []), ...(dz.threes || [])])).join(', ');

    box.value =
`สวัสดีครับทุกคน ยินดีต้อนรับเข้าสู่การวิเคราะห์แนวทางสลากกินแบ่งรัฐบาล ประจำงวดวันที่ ${thaiDate} นะครับ
สำหรับงวดนี้ วันออกรางวัลตรงกับวัน${dz.dayName || '-'} ตรงกับ${lunar.phaseName} ${lunar.thaiMonthLabel} และตามหลักกาลโยคถือเป็น${kalayok.status}ครับ

เรามาดูในส่วนของหลักทักษาประจำวันกันก่อนเลยครับ
ในวัน${dz.dayName || '-'}นี้ ตำแหน่งมงคลหลักที่ให้โชคลาภโดยตรงคือ "ศรี" ซึ่งได้แก่เลข ${dz.sri || '-'}
ส่วนตำแหน่ง "เดช" ที่เสริมความโดดเด่นคือเลข ${dz.dech || '-'} และตำแหน่ง "มนตรี" ตัวช่วยเสริมคือเลข ${dz.montri || '-'} ครับ

ต่อมา เมื่อเรานำพลังของวันหวยออก มาผสานเข้ากับดวงดาวประจำราศี${dz.zodiacName || '-'} และปีนักษัตร${dz.naksatName || '-'} ของงวดนี้
จะพบจุดตัดที่น่าสนใจ โดยมี${clashText}
ส่วนภาพรวมเลขเด่นที่น่าจับตามองทั้งหมดในงวดนี้ ได้แก่ ${allDigitsText || '-'} ครับ

สำหรับแนวทางจับคู่ตัวเลขในงวดวันที่ ${thaiDate}:
- ชุด 2 ตัวแนะนำ (เน้นบน-ล่าง): ${pairsText || '-'}
- ชุด 3 ตัวแนะนำ (ตรง-โต๊ด): ${threesText || '-'}

ตัวเลขทั้งหมดนี้เป็นการวิเคราะห์ตามหลักโหราศาสตร์ไทย ทักษา จักรราศี และปีนักษัตร เพื่อใช้เป็นแนวทางประกอบการตัดสินใจเท่านั้นนะครับ
ใครชอบเลขไหน หรือตรงกับเลขในใจก็สามารถนำไปพิจารณาต่อได้เลย ฝากกดไลก์ กดติดตามไว้ด้วยนะครับ ขอให้ทุกคนโชคดี เฮง ๆ รวย ๆ ในงวดนี้ครับ!`;
  }

  window.copyVideoScript = function() {
    const box = document.getElementById('videoScriptBox');
    const btn = document.getElementById('copyScriptBtn');
    if (!box) return;
    navigator.clipboard.writeText(box.value).then(() => {
      if (btn) {
        const orig = btn.textContent;
        btn.textContent = '✅ คัดลอกแล้ว!';
        setTimeout(() => { btn.textContent = orig; }, 1800);
      }
    });
  };

  let latestStatData = { digits: [], pairs: [], threes: [] };
  let latestAstroData = { digits: [], pairs: [], threes: [], kaliNum: null };

  function renderStatGuidance() {
    const box = document.getElementById('statGuideContent');
    if (!box) return;
    const targetDate = document.getElementById('nextDrawDate')?.value || '';

    if (!allRecords || allRecords.length === 0) {
      latestStatData = { digits: [], pairs: [], threes: [] };
      box.innerHTML = '<div class="empty-msg">ต้องมีข้อมูลอย่างน้อย 1 งวดในฐานข้อมูลเพื่อคำนวณสถิติ</div>';
      renderClashGuidance();
      return;
    }

    // กรองเฉพาะงวดที่ออก "ก่อนหน้า" วันที่เลือก (เพื่อไม่โกงผลตอนกดดูงวดย้อนหลัง)
    const historicalRecords = allRecords.filter(r => r.drawDateISO < targetDate);
    const sourceRecords = historicalRecords.length > 0 ? historicalRecords : allRecords;

    const rangeVal = document.getElementById('statRange')?.value || 'all';
    const subset = rangeVal === 'all' ? sourceRecords : sourceRecords.slice(0, parseInt(rangeVal, 10));

    const digitFreq = Array(10).fill(0);
    const lastSeenGap = Array(10).fill(subset.length);

    subset.forEach((r, idx) => {
      const nums = [...(r.backTwo || []), ...(r.frontThree || []), ...(r.backThree || [])];
      const seenInDraw = new Set();
      nums.forEach(n => {
        if (!n) return;
        for (const ch of n) {
          const d = parseInt(ch, 10);
          if (!isNaN(d)) {
            digitFreq[d]++;
            seenInDraw.add(d);
          }
        }
      });
      seenInDraw.forEach(d => {
        if (lastSeenGap[d] === subset.length) lastSeenGap[d] = idx;
      });
    });

    const sortedByFreq = digitFreq.map((c, d) => ({ d, c })).sort((a, b) => b.c - a.c);
    const topHot = sortedByFreq.slice(0, 3).map(x => x.d);

    const sortedByGap = lastSeenGap.map((g, d) => ({ d, g })).sort((a, b) => b.g - a.g);
    const coldDigits = sortedByGap.slice(0, 2).map(x => x.d);

    const twoPairs = [
      `${topHot[0]}${topHot[1]}`,
      `${topHot[0]}${topHot[2]}`,
      `${topHot[1]}${topHot[2]}`,
      `${topHot[0]}${coldDigits[0]}`,
      `${topHot[1]}${coldDigits[1]}`
    ];

    const threeSets = Array.from(new Set([
      `${topHot[0]}${topHot[1]}${topHot[2]}`,
      `${coldDigits[0]}${topHot[0]}${topHot[1]}`
    ]));

    latestStatData = {
      digits: Array.from(new Set([...topHot, ...coldDigits])).map(String),
      pairs: twoPairs,
      threes: threeSets
    };

    box.innerHTML = `
      <div style="font-size:0.9rem; font-weight:600; color:#1e3a8a;">เลขเด่นสถิติ (ออกถี่สูงสุด):</div>
      <div class="num-chips">
        ${topHot.map(d => `<span class="chip stat-main">เด่น ${d}</span>`).join('')}
        ${coldDigits.map(d => `<span class="chip stat-sub">กันหลับ ${d}</span>`).join('')}
      </div>

      <div style="font-size:0.9rem; font-weight:600; color:#1e3a8a;">ชุด 2 ตัว &amp; 3 ตัว แนะนำ:</div>
      <div class="num-chips">
        ${twoPairs.map(p => `<span class="chip stat-sub">${p}</span>`).join('')}
        ${threeSets.map(t => `<span class="chip stat-main">${t}</span>`).join('')}
      </div>

      <div class="guide-note">
        <strong>หลักการคำนวณ:</strong> วิเคราะห์จากฐานข้อมูล ${subset.length} งวด พบว่าเลข <b>${topHot.join(', ')}</b> มีความถี่ปรากฏสูงสุด ส่วนเลข <b>${coldDigits.join(', ')}</b> เว้นระยะห่างนานที่สุด จึงนำมาจับคู่ไขว้ตามหลักความน่าจะเป็น
      </div>
    `;

    renderClashGuidance();
  }

  // ฟังก์ชันคำนวณปฏิทินจันทรคติไทย (ประมาณการจากฐานข้อมูลปักขคณนา)


  // ฟังก์ชันคำนวณกาลโยคประจำปี (วันธงชัย, วันอธิบดี, วันอุบาทว์, วันโลกาวินาศ)


  // ฟังก์ชันคำนวณภูมิทักษาประจำวันเกิด/วันออกรางวัล


  // หมวดที่ 2: แนวทางตามหลักเลขศาสตร์ไทย (กำลังวัน + จันทรคติ + กาลโยค + มหาทักษา)
  function renderAstroGuidance() {
    const box = document.getElementById('astroGuideContent');
    const dateVal = document.getElementById('nextDrawDate').value;
    if (!dateVal) return;

    const [y, m, d] = dateVal.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const dayOfWeek = dt.getDay();

    const astroTable = [
      { name: 'วันอาทิตย์', star: 'พระอาทิตย์ (๑)', power: '6', main: [1, 6, 8] },
      { name: 'วันจันทร์', star: 'พระจันทร์ (๒)', power: '15', main: [2, 5, 4] },
      { name: 'วันอังคาร', star: 'พระอังคาร (๓)', power: '8', main: [3, 8, 6] },
      { name: 'วันพุธ', star: 'พระพุธ (๔)', power: '17', main: [4, 7, 2] },
      { name: 'วันพฤหัสบดี', star: 'พระพฤหัสบดี (๕)', power: '19', main: [5, 1, 9] },
      { name: 'วันศุกร์', star: 'พระศุกร์ (๖)', power: '21', main: [6, 3, 1] },
      { name: 'วันเสาร์', star: 'พระเสาร์ (๗)', power: '10', main: [7, 8, 0] }
    ];

    const info = astroTable[dayOfWeek];
    const lunar = getThaiLunarInfo(dt);
    const kalayok = getKalayokStatus(dt);
    const thaksa = getThaksaInfo(dayOfWeek);

    const sriNum = thaksa.map['ศรี'].num;
    const dechNum = thaksa.map['เดช'].num;
    const montriNum = thaksa.map['มนตรี'].num;
    const kaliNum = thaksa.map['กาลกิณี'].num;

    const rawPairs = [
      `${sriNum}${lunar.phaseDigit}`,
      `${sriNum}${dechNum}`,
      `${sriNum}${montriNum}`,
      `${dechNum}${lunar.phaseDigit}`,
      `${info.main[0]}${sriNum}`,
      `${lunar.lunarDay % 10}${sriNum}`
    ];
    const twoPairs = Array.from(new Set(rawPairs))
      .slice(0, 5);

    const threeSets = Array.from(new Set([
      `${sriNum}${dechNum}${lunar.phaseDigit}`,
      `${montriNum}${sriNum}${info.main[0]}`
    ]));

    const astroDigits = Array.from(new Set([
      sriNum, dechNum, montriNum, lunar.phaseDigit, ...info.main
    ]))
      .map(String);

    latestAstroData = {
      digits: astroDigits,
      pairs: twoPairs,
      threes: threeSets,
      kaliNum: String(kaliNum)
    };

    const thaksaGridHTML = thaksa.list.map(item => {
      let cls = '';
      if (item.role === 'ศรี') cls = 'sri';
      else if (item.role === 'เดช') cls = 'dech';
      else if (item.role === 'กาลกิณี') cls = 'kali';
      return `
        <div class="thaksa-cell ${cls}">
          ${item.role}
          <span class="thaksa-num">${item.num}</span>
        </div>
      `;
    }).join('');

    const sameDayRecords = (allRecords || []).filter(r => {
      if (!r.drawDateISO || r.drawDateISO >= dateVal) return false;
      const [ry, rm, rd] = r.drawDateISO.split('-').map(Number);
      return new Date(ry, rm - 1, rd).getDay() === dayOfWeek;
    });
    const statPool = sameDayRecords.length > 0 ? sameDayRecords : (allRecords || []).filter(r => r.drawDateISO < dateVal);
    const thaksaStatsHTML = (() => {
      if (statPool.length === 0) return '';
      const roleCounts = thaksa.list.map(item => {
        const numStr = String(item.num);
        let hitDraws = 0;
        statPool.forEach(r => {
          const top3 = (r.firstPrize?.[0] || '').slice(-3);
          const bot2 = r.backTwo?.[0] || '';
          const f3 = (r.frontThree || []).join('');
          const b3 = (r.backThree || []).join('');
          const winDigits = new Set((top3 + bot2 + f3 + b3).split(''));
          if (winDigits.has(numStr)) hitDraws++;
        });
        return { role: item.role, num: item.num, hitDraws, pct: ((hitDraws / statPool.length) * 100).toFixed(0) };
      }).sort((a, b) => b.hitDraws - a.hitDraws);

      const labelScope = sameDayRecords.length > 0 ? `เฉพาะ${info.name} (${statPool.length} งวด)` : `ทุกวันรวม (${statPool.length} งวด)`;
      const topRole = roleCounts[0];
      return `
        <div style="background:#fffbeb; border:1px solid #fde68a; border-radius:10px; padding:10px 12px; margin:10px 0; font-size:0.84rem;">
          <div style="font-weight:700; color:#92400e; margin-bottom:6px;">
            📈 สถิติทักษาที่ออกบ่อย (${labelScope}) — เด่นสุด: <span style="color:#15803d;">${topRole.role} (${topRole.num}) ${topRole.pct}%</span>
          </div>
          <div style="display:flex; flex-wrap:wrap; gap:6px;">
            ${roleCounts.map((rc, idx) => `
              <span style="background:${idx === 0 ? '#dcfce7' : 'white'}; border:1px solid ${idx === 0 ? '#86efac' : '#fde68a'}; color:${idx === 0 ? '#166534' : '#78350f'}; padding:3px 8px; border-radius:8px; font-weight:${idx === 0 ? '700' : '500'};">
                ${rc.role} (${rc.num}): <b>${rc.pct}%</b> <span style="font-size:0.75rem; opacity:0.8;">(${rc.hitDraws}/${statPool.length})</span>
              </span>
            `).join('')}
          </div>
        </div>
      `;
    })();

    const dailyTips = [
      { color: 'สีแดง, สีชมพู, สีเขียว', avoidColor: 'สีฟ้า, สีน้ำเงิน', dir: 'ทิศตะวันออกเฉียงเหนือ', luckyTime: '06:00–08:30 น. / 13:00–14:30 น.' },
      { color: 'สีเหลือง, สีขาว, สีม่วง', avoidColor: 'สีแดง', dir: 'ทิศตะวันออก', luckyTime: '08:30–10:00 น. / 14:30–16:00 น.' },
      { color: 'สีชมพู, สีดำ, สีเทา', avoidColor: 'สีเหลือง, สีขาว', dir: 'ทิศตะวันออกเฉียงใต้', luckyTime: '09:00–11:30 น. / 15:00–16:30 น.' },
      { color: 'สีเขียว, สีส้ม, สีทอง', avoidColor: 'สีชมพู', dir: 'ทิศใต้', luckyTime: '07:30–09:30 น. / 13:30–15:30 น.' },
      { color: 'สีส้ม, สีทอง, สีฟ้า', avoidColor: 'สีดำ, สีม่วง', dir: 'ทิศตะวันตก', luckyTime: '06:30–09:00 น. / 14:00–15:30 น.' },
      { color: 'สีฟ้า, สีน้ำเงิน, สีชมพู', avoidColor: 'สีเทา, สีเขียวเข้ม', dir: 'ทิศเหนือ', luckyTime: '08:00–10:30 น. / 13:00–15:00 น.' },
      { color: 'สีดำ, สีม่วง, สีแดง', avoidColor: 'สีเขียว', dir: 'ทิศตะวันตกเฉียงใต้', luckyTime: '09:30–11:00 น. / 14:00–16:00 น.' }
    ];
    const tip = dailyTips[dayOfWeek];

    box.innerHTML = `
      <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin-bottom:10px;">
        <span style="font-size:0.9rem; font-weight:700; color:#92400e;">${info.name} (กำลัง ${info.power})</span>
        <span style="background:#fef3c7; color:#78350f; padding:2px 8px; border-radius:12px; font-size:0.8rem; font-weight:600;">
          ${lunar.phaseName} ${lunar.thaiMonthLabel}
        </span>
        <span style="background:${kalayok.badgeColor}; color:${kalayok.textColor}; padding:2px 8px; border-radius:12px; font-size:0.8rem; font-weight:700;">
          ${kalayok.status}
        </span>
      </div>

      <div style="font-size:0.85rem; font-weight:600; color:#92400e;">ตารางภูมิทักษาประจำวัน (เน้นศรี-เดช-มนตรี):</div>
      <div class="thaksa-grid">${thaksaGridHTML}</div>
      ${thaksaStatsHTML}
      <div class="guide-note" style="margin-top:8px;">
        <strong>คำอธิบายการคำนวณ:</strong> ใช้<b>${info.name}</b> (กำลังวัน ${info.power}) ร่วมกับ<b>${lunar.phaseName} ${lunar.thaiMonthLabel}</b> (เลขดิถี ${lunar.lunarDay}) และสถานะ<b>${kalayok.status}</b> มาจับคู่กับตำแหน่งทักษา <b>ศรี (${sriNum})</b>, <b>เดช (${dechNum})</b>, <b>มนตรี (${montriNum})</b> โดยไม่ตัดเลขกาลกิณีออก เพื่อรักษาความครอบคลุมของตัวเลขครับ
      </div>
      <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:10px 12px; margin-top:8px; font-size:0.84rem; line-height:1.55;">
        <div style="font-weight:700; color:#0f172a; margin-bottom:4px;">🗣️ เกร็ดโหราศาสตร์ &amp; หัวข้อชวนคุยประจำ${info.name}:</div>
        <div>• <b>สีเสื้อมงคล:</b> ${tip.color} <span style="color:#64748b;">(เลี่ยง: ${tip.avoidColor})</span></div>
        <div>• <b>ทิศมงคล / ฤกษ์เวลาเสี่ยงโชค:</b> ${tip.dir} | ${tip.luckyTime}</div>
        <div>• <b>ความหมายทักษาเด่น:</b> <b>ศรี (${sriNum})</b> = โชคลาภเงินทอง | <b>เดช (${dechNum})</b> = ความโดดเด่น | <b>มนตรี (${montriNum})</b> = ผู้ใหญ่หนุนนำ</div>
      </div>

      <div style="font-size:0.88rem; font-weight:600; color:#92400e;">เลขเด่นทักษา &amp; จันทรคติ:</div>
      <div class="num-chips">
        <span class="chip astro-main">ศรี ${sriNum}</span>
        <span class="chip astro-main">เดช ${dechNum}</span>
        <span class="chip astro-sub">มนตรี ${montriNum}</span>
        <span class="chip astro-sub">ดิถี ${lunar.phaseDigit}</span>
        <span class="chip" style="background:#fee2e2; color:#991b1b; border:1px solid #fca5a5;">เลี่ยง ${kaliNum}</span>
      </div>

      <div style="font-size:0.88rem; font-weight:600; color:#92400e;">ชุด 2 ตัว &amp; 3 ตัว มงคล (คัดเลขกาลกิณีออกแล้ว):</div>
      <div class="num-chips">
        ${twoPairs.map(p => `<span class="chip astro-sub">${p}</span>`).join('')}
        ${threeSets.map(t => `<span class="chip astro-main">${t}</span>`).join('')}
      </div>

      <div class="guide-note">
        <strong>สรุปหลักทักษา &amp; กาลโยค (จ.ศ. ${kalayok.culaSakarat}):</strong> วัน${info.name.replace('วัน','')}มี <b>${thaksa.map['ศรี'].name}</b> เป็นศรีนำโชค และมี <b>${thaksa.map['กาลกิณี'].name}</b> เป็นกาลกิณี • ปีนี้วันธงชัยคือ<b>วัน${kalayok.tongchaiName}</b> อธิบดีคือ<b>วัน${kalayok.athibodiName}</b>
      </div>
    `;

    renderClashGuidance();
  }

  const ZODIAC_DATA = {
    aries:       { name: 'ราศีเมษ', ruler: 'พระอังคาร (๓)', element: 'ธาตุไฟ',   nums: [3, 8, 1], favDays: [2, 0], warnDays: [6] },
    taurus:      { name: 'ราศีพฤษภ', ruler: 'พระศุกร์ (๖)', element: 'ธาตุดิน',  nums: [6, 3, 2], favDays: [5, 1], warnDays: [2] },
    gemini:      { name: 'ราศีมิถุน', ruler: 'พระพุธ (๔)', element: 'ธาตุลม',   nums: [4, 7, 2], favDays: [3, 4], warnDays: [0] },
    cancer:      { name: 'ราศีกรกฎ', ruler: 'พระจันทร์ (๒)', element: 'ธาตุน้ำ',  nums: [2, 5, 4], favDays: [1, 5], warnDays: [2] },
    leo:         { name: 'ราศีสิงห์', ruler: 'พระอาทิตย์ (๑)', element: 'ธาตุไฟ',  nums: [1, 6, 8], favDays: [0, 4], warnDays: [6] },
    virgo:       { name: 'ราศีกันย์', ruler: 'พระพุธ (๔)', element: 'ธาตุดิน',  nums: [4, 6, 7], favDays: [3, 5], warnDays: [0] },
    libra:       { name: 'ราศีตุลย์', ruler: 'พระศุกร์ (๖)', element: 'ธาตุลม',   nums: [6, 4, 1], favDays: [5, 3], warnDays: [2] },
    scorpio:     { name: 'ราศีพิจิก', ruler: 'พระอังคาร (๓)', element: 'ธาตุน้ำ', nums: [3, 7, 0], favDays: [2, 1], warnDays: [5] },
    sagittarius: { name: 'ราศีธนู', ruler: 'พระพฤหัสบดี (๕)', element: 'ธาตุไฟ', nums: [5, 1, 9], favDays: [4, 0], warnDays: [3] },
    capricorn:   { name: 'ราศีมังกร', ruler: 'พระเสาร์ (๗)', element: 'ธาตุดิน',  nums: [7, 8, 0], favDays: [6, 4], warnDays: [1] },
    aquarius:    { name: 'ราศีกุมภ์', ruler: 'พระราหู (๘)', element: 'ธาตุลม',   nums: [8, 7, 3], favDays: [6, 2], warnDays: [0] },
    pisces:      { name: 'ราศีมีน', ruler: 'พระพฤหัสบดี (๕)', element: 'ธาตุน้ำ', nums: [5, 2, 7], favDays: [4, 1], warnDays: [3] }
  };

  let latestZodiacData = { digits: [], pairs: [], threes: [] };

  window.renderZodiacGuidance = function() {
    const box = document.getElementById('zodiacGuideContent');
    const zodiacKey = document.getElementById('userZodiac')?.value || 'aries';
    const dateVal = document.getElementById('nextDrawDate')?.value;
    if (!box || !dateVal) return;

    const [y, m, d] = dateVal.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const drawDow = dt.getDay();

    const dayNames = ['วันอาทิตย์', 'วันจันทร์', 'วันอังคาร', 'วันพุธ', 'วันพฤหัสบดี', 'วันศุกร์', 'วันเสาร์'];
    const drawDayDigitMap = [1, 2, 3, 4, 5, 6, 7];
    const drawDayNum = drawDayDigitMap[drawDow];

    const zInfo = ZODIAC_DATA[zodiacKey];
    const drawDayName = dayNames[drawDow];
    const favoredZodiacs = Object.values(ZODIAC_DATA)
      .filter(z => z.favDays.includes(drawDow))
      .map(z => z.name);

    let moodText = 'เกณฑ์ปานกลาง — เน้นเดินสายกลางและจับคู่เลขดาวประจำราศีกับเลขวันออก';
    let moodBadge = 'เกณฑ์สมดุล';
    let moodBg = '#ede9fe';
    let moodColor = '#5b21b6';

    if (zInfo.favDays.includes(drawDow)) {
      moodText = `เกณฑ์ดีเด่น — ${drawDayName}ที่ออกรางวัลเกื้อหนุนดาวประจำ${zInfo.name} (${zInfo.ruler}) มีเกณฑ์รับโชคจากเลขราศีและเลขวันออก`;
      moodBadge = 'เกณฑ์หนุนโชค';
      moodBg = '#dcfce7';
      moodColor = '#166534';
    } else if (zInfo.warnDays.includes(drawDow)) {
      moodText = `เกณฑ์ระวัง — ${drawDayName}ที่ออกรางวัลอาจมีจังหวะคลาดเคลื่อน ให้เน้นเลขรองของราศีและเลขกันกลับ`;
      moodBadge = 'เกณฑ์ระวังกลับเลข';
      moodBg = '#fee2e2';
      moodColor = '#991b1b';
    }

    const zodiacDigits = Array.from(new Set([...zInfo.nums, drawDayNum])).map(String);
    const zodiacPairs = Array.from(new Set([
      `${zInfo.nums[0]}${drawDayNum}`,
      `${zInfo.nums[1]}${drawDayNum}`,
      `${zInfo.nums[0]}${zInfo.nums[1]}`,
      `${drawDayNum}${zInfo.nums[2]}`
    ]));

    const zodiacThrees = Array.from(new Set([
      `${zInfo.nums[0]}${zInfo.nums[1]}${drawDayNum}`,
      `${drawDayNum}${zInfo.nums[0]}${zInfo.nums[2]}`
    ]));

    latestZodiacData = {
      digits: zodiacDigits,
      pairs: zodiacPairs,
      threes: zodiacThrees
    };

    box.innerHTML = `
      <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-bottom:10px;">
        <span style="font-weight:700; color:#4c1d95;">${zInfo.name}</span>
        <span style="font-size:0.85rem; color:#6b7280;">ดาวประจำราศี: <b>${zInfo.ruler}</b> (${zInfo.element})</span>
        <span style="font-size:0.85rem; color:#6b7280;">• ออกตรง<b>${drawDayName}</b> (เลขวัน ${drawDayNum})</span>
        <span style="background:${moodBg}; color:${moodColor}; padding:2px 10px; border-radius:12px; font-size:0.8rem; font-weight:700;">
          ${moodBadge}
        </span>
      </div>

      <div style="font-size:0.88rem; font-weight:600; color:#5b21b6;">เลขเด่นประจำราศี × วันออกรางวัล (2 ตัว &amp; 3 ตัว):</div>
      <div class="num-chips">
        ${zInfo.nums.map(n => `<span class="chip zodiac-main">ราศี ${n}</span>`).join('')}
        <span class="chip zodiac-sub">วันออก ${drawDayNum}</span>
        ${zodiacPairs.map(p => `<span class="chip zodiac-sub">${p}</span>`).join('')}
        ${zodiacThrees.map(t => `<span class="chip zodiac-main">${t}</span>`).join('')}
      </div>

      <div class="guide-note">
        <strong>คำพยากรณ์ประจำงวด:</strong> ${moodText}
        <div style="margin-top: 6px; color: #5b21b6;">
          <strong>🌟 ราศีเด่นประจำ${drawDayName}:</strong> ${favoredZodiacs.join(', ')}
        </div>
        <div style="margin-top: 8px;">
          <strong style="color:#4c1d95;">🔮 เลขประจำราศีทั้ง 12 ราศี (ไฮไลต์ราศีเด่นประจำ${drawDayName}):</strong>
          <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(175px, 1fr)); gap:6px; margin-top:6px;">
            ${Object.values(ZODIAC_DATA).map(item => {
              const isFav = favoredZodiacs.includes(item.name);
              return `
                <div style="background:${isFav ? '#f5f3ff' : 'white'}; border:1px solid ${isFav ? '#c4b5fd' : '#e2e8f0'}; padding:5px 8px; border-radius:8px; font-size:0.8rem;">
                  <div style="font-weight:700; color:${isFav ? '#6d28d9' : '#334155'};">${isFav ? '⭐ ' : ''}${item.name}</div>
                  <div style="color:#64748b;">เลข: <b style="color:#0f172a;">${item.nums.join(', ')}</b></div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
        <div style="margin-top: 6px; color: #475569;">
          <strong>ที่มาของตัวเลข:</strong> ใช้เลขประจำดาวเกษตรเจ้าเรือนของ<b>${zInfo.name}</b> (${zInfo.ruler}: ${zInfo.nums.join(', ')}) มาจับคู่กับเลขประจำ<b>${drawDayName}</b> (เลข ${drawDayNum}) เพื่อสร้างชุด 2 ตัวและ 3 ตัวเฉพาะบุคคลสำหรับงวดนี้ครับ
        </div>
      </div>
    `;

    if (typeof renderClashGuidance === 'function') {
      renderClashGuidance();
    }
  };

  // ฟังก์ชันเปรียบเทียบหา "เลขชนเด่น" ที่ตรงกันทั้งฝั่งสถิติและฝั่งเลขศาสตร์
  function renderClashGuidance() {
    const container = document.getElementById('clashContent');
    if (!container) return;
    if (!container) return;

    if (!latestStatData.digits.length || !latestAstroData.digits.length) {
      container.innerHTML = '<div class="empty-msg" style="padding:8px;">รอข้อมูลสถิติและวันออกรางวัลเพื่อคำนวณเลขชนเด่น</div>';
      renderBacktestComparison([], [], []);
      return;
    }

    const clashedDigits = latestStatData.digits.filter(
      d => latestAstroData.digits.includes(d) && d !== latestAstroData.kaliNum
    );

    const tripleClashedDigits = clashedDigits.filter(d => latestZodiacData.digits.includes(d));

    const clashedTwo = [];
    latestStatData.pairs.forEach(sPair => {
      const rev = sPair.split('').reverse().join('');
      if (latestAstroData.pairs.includes(sPair)) {
        clashedTwo.push({ label: sPair, type: 'ตรงกันเป๊ะ', nums: [sPair] });
      } else if (latestAstroData.pairs.includes(rev)) {
        clashedTwo.push({ label: `${sPair}/${rev}`, type: 'เลขกลับชน', nums: [sPair, rev] });
      } else if (latestZodiacData.pairs.includes(sPair) && !sPair.includes(latestAstroData.kaliNum || '')) {
        clashedTwo.push({ label: sPair, type: 'ชนราศี', nums: [sPair] });
      }
    });

    const clashedThree = latestStatData.threes.filter(t => latestAstroData.threes.includes(t));

    const autoClashPairs = [];
    for (let i = 0; i < clashedDigits.length; i++) {
      for (let j = i + 1; j < clashedDigits.length; j++) {
        autoClashPairs.push(`${clashedDigits[i]}${clashedDigits[j]}`);
      }
    }

    container.innerHTML = `
      <div style="display:flex; flex-wrap:wrap; gap:16px; align-items:center;">
        <div>
          <div style="font-size:0.85rem; font-weight:700; color:#78350f; margin-bottom:6px;">เลขวิ่ง/หลักเดียวชน:</div>
          <div class="num-chips" style="margin:0;">
            ${
              clashedDigits.length
                ? clashedDigits.map(d => {
                    const isTriple = tripleClashedDigits.includes(d);
                    return `<span class="chip clash-digit">ชน ${d}${isTriple ? ' ★3ทาง' : ''}</span>`;
                  }).join('')
                : '<span style="font-size:0.88rem; color:#64748b;">ไม่มีเลขหลักเดียวชนกันในงวดนี้</span>'
            }
          </div>
        </div>

        <div>
          <div style="font-size:0.85rem; font-weight:700; color:#166534; margin-bottom:6px;">ชุด 2 ตัว &amp; 3 ตัวชน:</div>
          <div class="num-chips" style="margin:0;">
            ${
              clashedTwo.length
                ? clashedTwo.map(item => `<span class="chip clash-pair">${item.label} (${item.type})</span>`).join('')
                : ''
            }
            ${
              autoClashPairs.length
                ? autoClashPairs.map(p => `<span class="chip clash-pair">จับคู่ชน ${p}</span>`).join('')
                : ''
            }
            ${
              clashedThree.length
                ? clashedThree.map(t => `<span class="chip clash-digit">3 ตัวชน ${t}</span>`).join('')
                : ''
            }
            ${
              (!clashedTwo.length && !autoClashPairs.length && !clashedThree.length)
                ? '<span style="font-size:0.88rem; color:#64748b;">ลองเปลี่ยนราศีเกิด ช่วงงวดสถิติ หรือวันที่ออกรางวัลเพื่อดูจุดตัดใหม่</span>'
                : ''
            }
          </div>
        </div>
      </div>
    `;

    const allClashTwoNums = Array.from(new Set([
      ...clashedTwo.flatMap(x => x.nums),
      ...autoClashPairs
    ]));
    renderBacktestComparison(clashedDigits, allClashTwoNums, clashedThree);
  }

  // ฟังก์ชันเทียบผลรางวัลจริงเมื่อกดดูงวดย้อนหลัง
  function renderBacktestComparison(clashedDigits, clashTwoNums, clashedThree) {
    const box = document.getElementById('backtestBox');
    const content = document.getElementById('backtestContent');
    const dateBadge = document.getElementById('backtestDateBadge');
    const targetDate = document.getElementById('nextDrawDate')?.value;

    if (!box || !targetDate) return;

    const actualRecord = allRecords.find(r => r.drawDateISO === targetDate);
    if (!actualRecord) {
      box.style.display = 'none';
      return;
    }

    box.style.display = 'block';
    dateBadge.textContent = `งวดวันที่ ${actualRecord.displayDate}`;

    const first1 = actualRecord.firstPrize?.[0] || '';
    const top3 = first1.slice(-3);
    const top2 = first1.slice(-2);
    const bot2 = actualRecord.backTwo?.[0] || '';
    const f3List = actualRecord.frontThree || [];
    const b3List = actualRecord.backThree || [];

    const allWinningDigits = new Set((top3 + bot2 + f3List.join('') + b3List.join('')).split(''));
    const allWinningTwo = new Set([top2, bot2]);
    const allWinningThree = new Set([top3, ...f3List, ...b3List].filter(Boolean));

    const astroDigitHits = latestAstroData.digits.filter(d => allWinningDigits.has(d));
    const astroPairHits = latestAstroData.pairs.filter(p => allWinningTwo.has(p) || allWinningTwo.has(p.split('').reverse().join('')));
    const astroDigitSet = new Set(latestAstroData.digits);
    const sort3 = s => s.split('').sort().join('');
    const winThreeList = Array.from(allWinningThree);
    const astroThreeTodHits = (latestAstroData.threes || []).filter(t => winThreeList.some(w => sort3(w) === sort3(t)));
    const astroThreeFromDigits = winThreeList.filter(w => w.split('').every(ch => astroDigitSet.has(ch)));

    const dzData = window.latestDayZodiacData || { digits: [], pairs: [], threes: [] };
    const dzDigitHits = dzData.digits.filter(d => allWinningDigits.has(d));
    const dzPairHits = dzData.pairs.filter(p => allWinningTwo.has(p) || allWinningTwo.has(p.split('').reverse().join('')));
    const dzDigitSet = new Set(dzData.digits);
    const dzThreeTodHits = (dzData.threes || []).filter(t => winThreeList.some(w => sort3(w) === sort3(t)));
    const dzThreeFromDigits = winThreeList.filter(w => w.split('').every(ch => dzDigitSet.has(ch)));

    const joinHits = arr => arr.map(v => `<span class="backtest-hit" style="margin-right:4px;">${v}</span>`).join('');
    const fmtThree = (todHits, fromDigits) => {
      const parts = [];
      if (todHits.length) parts.push(`ตรง/โต๊ด: ${joinHits(todHits)}`);
      if (fromDigits.length) parts.push(`เข้าครบ 3 หลัก: ${joinHits(fromDigits)}`);
      return parts.length ? parts.join(' | ') : '<span class="backtest-miss">ไม่เข้า</span>';
    };

    content.innerHTML = `
      <div style="background:white; padding:10px 14px; border-radius:10px; border:1px solid #bbf7d0; margin-bottom:12px; font-size:0.92rem;">
        <strong>ผลรางวัลที่ออกจริง:</strong>
        รางวัลที่ 1: <b style="color:var(--primary);">${first1}</b> (3 ตัวบน: <b>${top3}</b>, 2 ตัวบน: <b>${top2}</b>) |
        เลขหน้า 3 ตัว: <b>${f3List.join(', ')}</b> |
        เลขท้าย 3 ตัว: <b>${b3List.join(', ')}</b> |
        เลขท้าย 2 ตัว: <b style="color:#b91c1c;">${bot2}</b>
      </div>

      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap:10px; font-size:0.88rem;">
        <div style="background:white; padding:10px; border-radius:8px; border:1px solid #e2e8f0;">
          <div style="font-weight:700; color:#92400e; margin-bottom:4px;">ผลงานสูตรเลขศาสตร์:</div>
          <div>เลขเด่นเข้า: ${astroDigitHits.length ? joinHits(astroDigitHits) : '<span class="backtest-miss">ไม่เข้า</span>'}</div>
          <div style="margin-top:4px;">ชุด 2 ตัวเข้า (บน/ล่าง): ${astroPairHits.length ? joinHits(astroPairHits) : '<span class="backtest-miss">ไม่เข้า</span>'}</div>
          <div style="margin-top:4px;">ชุด 3 ตัว (บน/หน้า/ท้าย): ${fmtThree(astroThreeTodHits, astroThreeFromDigits)}</div>
        </div>

        <div style="background:white; padding:10px; border-radius:8px; border:1px solid #ddd6fe;">
          <div style="font-weight:700; color:#6d28d9; margin-bottom:4px;">ผลงานเลขวัน + ราศี:</div>
          <div>เลขเด่นเข้า: ${dzDigitHits.length ? joinHits(dzDigitHits) : '<span class="backtest-miss">ไม่เข้า</span>'}</div>
          <div style="margin-top:4px;">ชุด 2 ตัวเข้า (บน/ล่าง): ${dzPairHits.length ? joinHits(dzPairHits) : '<span class="backtest-miss">ไม่เข้า</span>'}</div>
          <div style="margin-top:4px;">ชุด 3 ตัว (บน/หน้า/ท้าย): ${fmtThree(dzThreeTodHits, dzThreeFromDigits)}</div>
        </div>
      </div>
    `;
  }

  function _oldRenderComparisonTab2() {
    const summaryEl = document.getElementById('compareSummary');
    const bodyEl = document.getElementById('compareBody');
    if (!summaryEl || !bodyEl) return;

    if (!allRecords || allRecords.length < 2) {
      summaryEl.innerHTML = '<div class="empty-msg">ต้องมีข้อมูลอย่างน้อย 2 งวดเพื่อเปรียบเทียบย้อนหลัง</div>';
      bodyEl.innerHTML = '<tr><td colspan="6" class="empty-msg">ไม่มีข้อมูลเพียงพอ</td></tr>';
      return;
    }

    const limitVal = document.getElementById('compareLimit')?.value || '20';
    const maxRows = limitVal === 'all' ? allRecords.length - 1 : Math.min(parseInt(limitVal, 10), allRecords.length - 1);
    const targetRecords = allRecords.slice(0, maxRows);

    let statHitCount = 0;
    let astroHitCount = 0;
    let clashHitCount = 0;
    let dechSriHitCount = 0;
    let pairHitCount = 0;

    const rowsHtml = targetRecords.map(rec => {
      const priorRecords = allRecords.filter(r => r.drawDateISO < rec.drawDateISO);
      if (priorRecords.length === 0) return '';

      const stat = computeStatPrediction(priorRecords);
      const astro = computeCompareAstroPrediction(rec.drawDateISO);
      const clashDigits = stat.digits.filter(d => astro.digits.includes(d));
      const clashPairs = stat.pairs.filter(p => astro.pairs.includes(p));

      const first1 = rec.firstPrize?.[0] || '';
      const top3 = first1.slice(-3);
      const top2 = first1.slice(-2);
      const bot2 = rec.backTwo?.[0] || '';
      const winDigits = new Set((top3 + bot2).split(''));
      const winTwo = new Set([top2, bot2]);

      const statDigitHits = stat.digits.filter(d => winDigits.has(d));
      const statPairHits = stat.pairs.filter(p => winTwo.has(p) || winTwo.has(p.split('').reverse().join('')));

      const astroDigitHits = astro.digits.filter(d => winDigits.has(d));
      const astroPairHits = astro.pairs.filter(p => winTwo.has(p) || winTwo.has(p.split('').reverse().join('')));

      const clashDigitHits = clashDigits.filter(d => winDigits.has(d));
      const clashPairHits = clashPairs.filter(p => winTwo.has(p) || winTwo.has(p.split('').reverse().join('')));

      const dechHit = winDigits.has(astro.dechNum);
      const sriHit = winDigits.has(astro.sriNum);

      if (statDigitHits.length > 0 || statPairHits.length > 0) statHitCount++;
      if (astroDigitHits.length > 0 || astroPairHits.length > 0) astroHitCount++;
      if (clashDigitHits.length > 0 || clashPairHits.length > 0) clashHitCount++;
      if (dechHit || sriHit) dechSriHitCount++;
      if (statPairHits.length > 0 || astroPairHits.length > 0 || clashPairHits.length > 0) pairHitCount++;

      const totalScore = (statPairHits.length + astroPairHits.length + clashPairHits.length) * 3 +
        statDigitHits.length + astroDigitHits.length + clashDigitHits.length;

      let verdict = '<span class="backtest-miss">ไม่เข้า</span>';
      if (statPairHits.length > 0 || astroPairHits.length > 0 || clashPairHits.length > 0) {
        verdict = '<span class="backtest-hit">เข้าชุด 2 ตัว!</span>';
      } else if (totalScore >= 3) {
        verdict = '<span class="backtest-hit">แม่นยำสูง</span>';
      } else if (totalScore >= 1) {
        verdict = '<span style="background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:6px;font-weight:600;">เข้าบางส่วน</span>';
      }

      const formatHits = (hits, pairs) => {
        const dText = hits.length ? hits.map(d => `<span class="backtest-hit">${d}</span>`).join('') : '<span class="backtest-miss">-</span>';
        const pText = pairs.length ? `<div style="margin-top:3px;">2ตัว: ${pairs.map(p => `<span class="backtest-hit">${p}</span>`).join('')}</div>` : '';
        return `<div>${dText}${pText}</div>`;
      };

      return `
        <tr>
          <td>
            <div style="font-weight:600;">${rec.displayDate}</div>
            <div style="font-size:0.78rem; color:var(--muted);">วัน${astro.dayName} (กำลัง ${astro.power})</div>
          </td>
          <td>
            <div>บน: <b>${top3 || '-'}</b> (2ตัว: <b>${top2 || '-'}</b>)</div>
            <div>ล่าง: <b style="color:#b91c1c;">${bot2 || '-'}</b></div>
          </td>
          <td>
            <div>เดช: <span class="${dechHit ? 'backtest-hit' : 'backtest-miss'}">${astro.dechNum}</span></div>
            <div style="margin-top:3px;">ศรี: <span class="${sriHit ? 'backtest-hit' : 'backtest-miss'}">${astro.sriNum}</span></div>
          </td>
          <td>${formatHits(statDigitHits, statPairHits)}</td>
          <td>${formatHits(astroDigitHits, astroPairHits)}</td>
          <td>${clashDigits.length ? formatHits(clashDigitHits, clashPairHits) : '<span style="color:var(--muted);font-size:0.8rem;">ไม่มีเลขชน</span>'}</td>
          <td>${verdict}</td>
        </tr>
      `;
    }).join('');

    const tested = targetRecords.length;
    const pct = (n) => tested > 0 ? ((n / tested) * 100).toFixed(1) : '0.0';

    summaryEl.innerHTML = `
      <div style="background:#f8fafc; padding:12px; border-radius:10px; border:1px solid var(--border);">
        <div style="font-size:0.8rem; color:var(--muted);">จำนวนงวดที่ทดสอบ</div>
        <div style="font-size:1.4rem; font-weight:700; color:var(--text);">${tested} งวด</div>
      </div>
      <div style="background:#fffbeb; padding:12px; border-radius:10px; border:1px solid #fde68a;">
        <div style="font-size:0.8rem; color:#92400e;">เดช / ศรี ประจำวันเข้า</div>
        <div style="font-size:1.4rem; font-weight:700; color:#b45309;">${pct(dechSriHitCount)}% <span style="font-size:0.85rem;font-weight:500;">(${dechSriHitCount}/${tested})</span></div>
      </div>
      <div style="background:#eff6ff; padding:12px; border-radius:10px; border:1px solid #bfdbfe;">
        <div style="font-size:0.8rem; color:#1e40af;">สูตรสถิติเข้า</div>
        <div style="font-size:1.4rem; font-weight:700; color:#1d4ed8;">${pct(statHitCount)}% <span style="font-size:0.85rem;font-weight:500;">(${statHitCount}/${tested})</span></div>
      </div>
      <div style="background:#fef3c7; padding:12px; border-radius:10px; border:1px solid #fcd34d;">
        <div style="font-size:0.8rem; color:#92400e;">สูตรเลขศาสตร์เข้า</div>
        <div style="font-size:1.4rem; font-weight:700; color:#b45309;">${pct(astroHitCount)}% <span style="font-size:0.85rem;font-weight:500;">(${astroHitCount}/${tested})</span></div>
      </div>
      <div style="background:#f0fdf4; padding:12px; border-radius:10px; border:1px solid #bbf7d0;">
        <div style="font-size:0.8rem; color:#166534;">จุดตัดเลขชนเด่นเข้า</div>
        <div style="font-size:1.4rem; font-weight:700; color:#15803d;">${pct(clashHitCount)}% <span style="font-size:0.85rem;font-weight:500;">(${clashHitCount}/${tested})</span></div>
      </div>
    `;

    bodyEl.innerHTML = rowsHtml || '<tr><td colspan="7" class="empty-msg">ไม่พบข้อมูลเปรียบเทียบ</td></tr>';
  }

  // คำนวณคำทำนายจากเลขศาสตร์ + ทักษาประจำวัน (เดช / ศรี / กาลกิณี) สำหรับแท็บเปรียบเทียบ
  function computeCompareAstroPrediction(dateVal) {
    if (!dateVal) return { digits: [], pairs: [], threes: [], kaliNum: '', sriNum: '', dechNum: '', dayName: '' };
    const [y, m, d] = dateVal.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const dayOfWeek = dt.getDay();

    const astroTable = [
      { name: 'อาทิตย์', main: [1, 6, 8] },
      { name: 'จันทร์', main: [2, 5, 4] },
      { name: 'อังคาร', main: [3, 8, 6] },
      { name: 'พุธ', main: [4, 7, 2] },
      { name: 'พฤหัสบดี', main: [5, 1, 9] },
      { name: 'ศุกร์', main: [6, 3, 1] },
      { name: 'เสาร์', main: [7, 8, 0] }
    ];

    const info = astroTable[dayOfWeek];
    const lunar = getThaiLunarInfo(dt);
    const thaksa = getThaksaInfo(dayOfWeek);

    const sriNum = thaksa.map['ศรี'].num;
    const dechNum = thaksa.map['เดช'].num;
    const montriNum = thaksa.map['มนตรี'].num;
    const kaliNum = thaksa.map['กาลกิณี'].num;

    const rawPairs = [
      `${sriNum}${lunar.phaseDigit}`,
      `${sriNum}${dechNum}`,
      `${sriNum}${montriNum}`,
      `${dechNum}${lunar.phaseDigit}`,
      `${info.main[0]}${sriNum}`,
      `${lunar.lunarDay % 10}${sriNum}`
    ];
    const twoPairs = Array.from(new Set(rawPairs))
      .slice(0, 5);

    const threeSets = Array.from(new Set([
      `${sriNum}${dechNum}${lunar.phaseDigit}`,
      `${montriNum}${sriNum}${info.main[0]}`
    ]));

    const astroDigits = Array.from(new Set([
      sriNum, dechNum, montriNum, lunar.phaseDigit, ...info.main
    ]))
      .map(String);

    return {
      digits: astroDigits,
      pairs: twoPairs,
      threes: threeSets,
      kaliNum: String(kaliNum),
      sriNum: String(sriNum),
      dechNum: String(dechNum),
      dayName: info.name
    };
  }

  // เรนเดอร์แท็บเปรียบเทียบความแม่นยำรายงวด
  function renderComparisonTab() {
    const summaryEl = document.getElementById('compareSummary');
    const bodyEl = document.getElementById('compareBody');
    if (!summaryEl || !bodyEl) return;

    if (!allRecords || allRecords.length < 2) {
      summaryEl.innerHTML = '<div class="empty-msg">ต้องมีข้อมูลอย่างน้อย 2 งวดเพื่อเปรียบเทียบย้อนหลัง</div>';
      bodyEl.innerHTML = '<tr><td colspan="6" class="empty-msg">ไม่มีข้อมูลเพียงพอ</td></tr>';
      return;
    }

    const limitVal = document.getElementById('compareLimit')?.value || '20';
    const maxCount = limitVal === 'all' ? allRecords.length - 1 : Math.min(parseInt(limitVal, 10), allRecords.length - 1);
    const targetRecords = allRecords.slice(0, maxCount);

    let astroDigitHitDraws = 0;
    let dechSriHitDraws = 0;
    let astroPairHitDraws = 0;
    let astroThreeHitDraws = 0;
    let dzComboHitDraws = 0;

    const thaksaRoles = ['บริวาร', 'อายุ', 'เดช', 'ศรี', 'มูละ', 'อุตสาหะ', 'มนตรี', 'กาลกิณี'];
    const dayNames = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
    const dayStats = Array.from({ length: 7 }, () => ({
      total: 0,
      hits: Object.fromEntries(thaksaRoles.map(r => [r, 0]))
    }));

    const rowsHTML = targetRecords.map(rec => {
      const astro = computeCompareAstroPrediction(rec.drawDateISO);
      const [y, m, d] = rec.drawDateISO.split('-').map(Number);
      const dow = new Date(y, m - 1, d).getDay();
      const thaksa = getThaksaInfo(dow);

      const first1 = rec.firstPrize?.[0] || '';
      const top3 = first1.slice(-3);
      const top2 = first1.slice(-2);
      const bot2 = rec.backTwo?.[0] || '';
      const f3List = rec.frontThree || [];
      const b3List = rec.backThree || [];

      const winDigits = new Set((top2 + bot2).split(''));
      const winTwo = new Set([top2, bot2]);
      const winThreeList = Array.from(new Set([top3, ...f3List, ...b3List].filter(Boolean)));
      const sort3 = s => s.split('').sort().join('');
      const astroDigitSet = new Set(astro.digits);

      const numToRole = {};
      thaksaRoles.forEach(role => {
        numToRole[String(thaksa.map[role].num)] = role;
      });
      const describeDigits = (numStr) => {
        if (!numStr) return '-';
        return numStr.split('').map(ch => `${ch}=${numToRole[ch] || 'นอกทักษา'}`).join(', ');
      };

      dayStats[dow].total++;
      const roleBadges = thaksaRoles.map(role => {
        const numStr = String(thaksa.map[role].num);
        const isHit = winDigits.has(numStr);
        if (isHit) dayStats[dow].hits[role]++;
        return `<span class="${isHit ? 'backtest-hit' : 'backtest-miss'}" style="margin:2px; display:inline-block;">${role}:${numStr}</span>`;
      }).join('');

      const dechHit = winDigits.has(astro.dechNum);
      const sriHit = winDigits.has(astro.sriNum);
      if (dechHit || sriHit) dechSriHitDraws++;

      const astroDHits = astro.digits.filter(d => winDigits.has(d));
      const astroPHits = astro.pairs.filter(p => winTwo.has(p) || winTwo.has(p.split('').reverse().join('')));
      const astroThreeTodHits = (astro.threes || []).filter(t => winThreeList.some(w => sort3(w) === sort3(t)));
      const astroThreeFromDigits = winThreeList.filter(w => w.split('').every(ch => astroDigitSet.has(ch)));
      if (astroDHits.length > 0) astroDigitHitDraws++;
      if (astroPHits.length > 0) astroPairHitDraws++;
      if (astroThreeTodHits.length > 0 || astroThreeFromDigits.length > 0) astroThreeHitDraws++;

      const zObj = getZodiacByDate(m, d);
      const naksatObj = getNaksatByYear(y);
      const nName = naksatObj.short;
      const nNums = naksatObj.nums;

      const dayMainArr = [astro.sriNum, astro.dechNum, String(thaksa.map['มนตรี'].num)];
      const dzDigits = Array.from(new Set([...dayMainArr, ...zObj.nums, ...nNums]));
      const dzDigitSet = new Set(dzDigits);
      const dzRawPairs = [];
      dayMainArr.forEach(dn => {
        zObj.nums.forEach(zn => { if (dn !== zn) dzRawPairs.push(`${dn}${zn}`); });
        nNums.forEach(nn => { if (dn !== nn) dzRawPairs.push(`${dn}${nn}`); });
      });
      const dzPairs = Array.from(new Set(dzRawPairs)).slice(0, 6);
      const dzThrees = Array.from(new Set([`${astro.sriNum}${zObj.nums[0]}${nNums[0]}`, `${thaksa.map['มนตรี'].num}${zObj.nums[1]}${nNums[1]}`]));

      const dzDHits = dzDigits.filter(x => winDigits.has(x));
      const dzPHits = dzPairs.filter(p => winTwo.has(p) || winTwo.has(p.split('').reverse().join('')));
      const dzThreeTodHits = dzThrees.filter(t => winThreeList.some(w => sort3(w) === sort3(t)));
      const dzThreeFromDigits = winThreeList.filter(w => w.split('').every(ch => dzDigitSet.has(ch)));
      if (dzPHits.length > 0 || dzThreeTodHits.length > 0 || dzThreeFromDigits.length > 0) dzComboHitDraws++;

      let verdict = '<span class="backtest-miss">ไม่เข้า</span>';
      if (astroThreeTodHits.length > 0) {
        verdict = '<span class="backtest-hit">เข้า 3 ตัว!</span>';
      } else if (astroPHits.length > 0) {
        verdict = '<span class="backtest-hit">เข้า 2 ตัว!</span>';
      } else if (astroThreeFromDigits.length > 0) {
        verdict = '<span class="backtest-hit">3 ตัวครบหลัก</span>';
      } else if (astroDHits.length > 0) {
        verdict = `<span style="background:#fef3c7; color:#92400e; padding:2px 8px; border-radius:12px; font-size:0.8rem; font-weight:600;">เข้าเลขเด่น ${astroDHits.length} ตัว</span>`;
      }

      const fmtHits = (hits, pairs, todHits, fromDigits) => {
        const dStr = hits.length ? hits.map(d => `<span class="backtest-hit" style="margin-right:4px;">${d}</span>`).join('') : '<span class="backtest-miss">-</span>';
        const pStr = pairs.length ? `<div style="margin-top:3px;">2ตัว: ${pairs.map(p => `<span class="backtest-hit" style="margin-right:4px;">${p}</span>`).join('')}</div>` : '';
        const tParts = [];
        if (todHits.length) tParts.push(`ตรง/โต๊ด: ${todHits.map(t => `<span class="backtest-hit" style="margin-right:4px;">${t}</span>`).join('')}`);
        if (fromDigits.length) tParts.push(`ครบ3หลัก: ${fromDigits.map(t => `<span class="backtest-hit" style="margin-right:4px;">${t}</span>`).join('')}`);
        const tStr = tParts.length ? `<div style="margin-top:3px;">3ตัว: ${tParts.join(' | ')}</div>` : '';
        return `${dStr}${pStr}${tStr}`;
      };

      return `
        <tr>
          <td>
            <div style="font-weight:600;">${rec.displayDate}</div>
            <div style="font-size:0.78rem; color:var(--muted);">วัน${astro.dayName}</div>
            <div style="font-size:0.74rem; color:#6d28d9;">ราศี${zObj.name} | ปี${nName}</div>
          </td>
          <td style="font-size:0.85rem;">
            <div>บน: <b>${top3 || '-'}</b> (<b>${top2 || '-'}</b>)</div>
            <div style="font-size:0.75rem; color:var(--muted); margin-bottom:3px;">${describeDigits(top2)}</div>
            <div>ล่าง: <b style="color:#b91c1c;">${bot2 || '-'}</b></div>
            <div style="font-size:0.75rem; color:var(--muted);">${describeDigits(bot2)}</div>
          </td>
          <td style="font-size:0.8rem; max-width:260px;">${roleBadges}</td>
          <td>${fmtHits(astroDHits, astroPHits, astroThreeTodHits, astroThreeFromDigits)}</td>
          <td>${fmtHits(dzDHits, dzPHits, dzThreeTodHits, dzThreeFromDigits)}</td>
          <td>${verdict}</td>
        </tr>
      `;
    }).join('');

    const total = targetRecords.length;
    const pct = (n) => total > 0 ? ((n / total) * 100).toFixed(1) : '0.0';

    summaryEl.innerHTML = `
      <div style="background:#f8fafc; border:1px solid var(--border); border-radius:12px; padding:12px;">
        <div style="font-size:0.8rem; color:var(--muted);">จำนวนงวดที่ทดสอบ</div>
        <div style="font-size:1.5rem; font-weight:800; color:var(--text);">${total} งวด</div>
      </div>
      <div style="background:#fef3c7; border:1px solid #fde68a; border-radius:12px; padding:12px;">
        <div style="font-size:0.8rem; color:#92400e;">เลขเดช / ศรี ประจำวันเข้า</div>
        <div style="font-size:1.5rem; font-weight:800; color:#b45309;">${pct(dechSriHitDraws)}% <span style="font-size:0.85rem; font-weight:600;">(${dechSriHitDraws}/${total})</span></div>
      </div>
      <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:12px; padding:12px;">
        <div style="font-size:0.8rem; color:#166534;">สูตรเลขศาสตร์ (เลขเด่นเข้า)</div>
        <div style="font-size:1.5rem; font-weight:800; color:#15803d;">${pct(astroDigitHitDraws)}% <span style="font-size:0.85rem; font-weight:600;">(${astroDigitHitDraws}/${total})</span></div>
      </div>
      <div style="background:#fdf2f8; border:1px solid #fbcfe8; border-radius:12px; padding:12px;">
        <div style="font-size:0.8rem; color:#9d174d;">ชุด 2 ตัวเข้าตรง/กลับ</div>
        <div style="font-size:1.5rem; font-weight:800; color:#be185d;">${pct(astroPairHitDraws)}% <span style="font-size:0.85rem; font-weight:600;">(${astroPairHitDraws}/${total})</span></div>
      </div>
      <div style="background:#f5f3ff; border:1px solid #ddd6fe; border-radius:12px; padding:12px;">
        <div style="font-size:0.8rem; color:#5b21b6;">ชุด 3 ตัว (ตรง/โต๊ด/ครบหลัก)</div>
        <div style="font-size:1.5rem; font-weight:800; color:#6d28d9;">${pct(astroThreeHitDraws)}% <span style="font-size:0.85rem; font-weight:600;">(${astroThreeHitDraws}/${total})</span></div>
      </div>
      <div style="background:#ecfeff; border:1px solid #a5f3fc; border-radius:12px; padding:12px;">
        <div style="font-size:0.8rem; color:#0e7490;">วัน × ราศี × ปีนักษัตร (เข้า 2–3 ตัว)</div>
        <div style="font-size:1.5rem; font-weight:800; color:#0891b2;">${pct(dzComboHitDraws)}% <span style="font-size:0.85rem; font-weight:600;">(${dzComboHitDraws}/${total})</span></div>
      </div>
    `;

    bodyEl.innerHTML = rowsHTML;

    const breakdownEl = document.getElementById('thaksaDayBreakdown');
    if (breakdownEl) {
      const dayRows = dayStats.map((st, dow) => {
        if (st.total === 0) return '';
        const maxHit = Math.max(...thaksaRoles.map(r => st.hits[r]));
        const cells = thaksaRoles.map(r => {
          const h = st.hits[r];
          const rate = ((h / st.total) * 100).toFixed(0);
          const isTop = h === maxHit && h > 0;
          return `<td style="text-align:center; ${isTop ? 'background:#dcfce7; color:#166534; font-weight:700;' : ''}">${rate}% <span style="font-size:0.75rem; color:var(--muted);">(${h}/${st.total})</span></td>`;
        }).join('');
        return `<tr><td style="font-weight:600;">วัน${dayNames[dow]} <span style="font-size:0.78rem; color:var(--muted);">(${st.total} งวด)</span></td>${cells}</tr>`;
      }).join('');

      breakdownEl.innerHTML = `
        <h3 style="margin:0 0 8px; font-size:1rem;">📊 สถิติการเข้าของทักษาทั้ง 8 ตำแหน่ง แยกตามวันหวยออก</h3>
        <div style="overflow-x:auto;">
          <table style="font-size:0.84rem;">
            <thead>
              <tr>
                <th>วันหวยออก</th>
                ${thaksaRoles.map(r => `<th style="text-align:center;">${r}</th>`).join('')}
              </tr>
            </thead>
            <tbody>${dayRows || '<tr><td colspan="9" class="empty-msg">ไม่มีข้อมูล</td></tr>'}</tbody>
          </table>
        </div>
      `;
    }
  }
  window.renderComparisonTab = renderComparisonTab;

  // ระบบตรวจสลากหลายใบ (Multi-Ticket)
  function initChecker() {
    const select = document.getElementById('checkDrawSelect');
    if (!select) return;

    if (!allRecords || allRecords.length === 0) {
      select.innerHTML = '<option value="">ยังไม่มีข้อมูลงวดในระบบ</option>';
    } else {
      select.innerHTML = allRecords.map((r, idx) =>
        `<option value="${idx}">${r.displayDate} ${idx === 0 ? '(งวดล่าสุด)' : ''}</option>`
      ).join('');
    }

    const list = document.getElementById('checkerList');
    if (list && list.children.length === 0) {
      addTicketRow();
      addTicketRow();
    }
  }

  window.addTicketRow = function(initialVal = '') {
    const list = document.getElementById('checkerList');
    const row = document.createElement('div');
    row.className = 'checker-row';
    const index = list.children.length + 1;

    row.innerHTML = `
      <span style="font-weight:700; color:#64748b; min-width:55px;">ใบที่ ${index}</span>
      <input type="text" maxlength="6" inputmode="numeric" placeholder="กรอก 6 หลัก"
        value="${initialVal}" oninput="this.value=this.value.replace(/[^0-9]/g,''); checkAllTickets();">
      <div class="checker-res"><span class="lose-badge">รอตรวจสอบ</span></div>
      <button class="btn-danger-sm" onclick="removeTicketRow(this)" title="ลบใบนี้">ลบ</button>
    `;
    list.appendChild(row);
    renumberTicketRows();
  };

  window.removeTicketRow = function(btn) {
    const list = document.getElementById('checkerList');
    if (list.children.length <= 1) {
      btn.parentElement.querySelector('input').value = '';
      checkAllTickets();
      return;
    }
    btn.parentElement.remove();
    renumberTicketRows();
    checkAllTickets();
  };

  window.clearTickets = function() {
    const list = document.getElementById('checkerList');
    list.innerHTML = '';
    addTicketRow();
    document.getElementById('checkerSummary').textContent = '';
  };

  function renumberTicketRows() {
    const rows = document.querySelectorAll('#checkerList .checker-row');
    rows.forEach((row, i) => {
      row.querySelector('span').textContent = `ใบที่ ${i + 1}`;
    });
  }

  window.checkAllTickets = function() {
    const select = document.getElementById('checkDrawSelect');
    const drawIdx = parseInt(select?.value, 10);
    const rows = document.querySelectorAll('#checkerList .checker-row');
    const summaryEl = document.getElementById('checkerSummary');

    if (isNaN(drawIdx) || !allRecords[drawIdx]) {
      rows.forEach(r => r.querySelector('.checker-res').innerHTML = '<span class="lose-badge">ไม่มีข้อมูลรางวัลสำหรับตรวจ</span>');
      return;
    }

    const draw = allRecords[drawIdx];
    const firstPrize = draw.firstPrize?.[0] || '';
    const frontThree = draw.frontThree || [];
    const backThree = draw.backThree || [];
    const backTwo = draw.backTwo?.[0] || '';
    const nearFirst = draw.nearFirst || [];

    let winTicketCount = 0;
    let checkedCount = 0;

    rows.forEach(row => {
      const num = row.querySelector('input').value.trim();
      const resBox = row.querySelector('.checker-res');

      if (!num) {
        resBox.innerHTML = '<span class="lose-badge">กรอกเลขสลาก 6 หลัก</span>';
        return;
      }
      if (num.length < 6) {
        resBox.innerHTML = '<span style="color:#d97706;">กรุณากรอกให้ครบ 6 หลัก</span>';
        return;
      }

      checkedCount++;
      const wins = [];
      const f3 = num.slice(0, 3);
      const b3 = num.slice(3, 6);
      const b2 = num.slice(4, 6);

      if (num === firstPrize) wins.push('รางวัลที่ 1 (6,000,000 บาท)');
      if (nearFirst.includes(num)) wins.push('ข้างเคียงรางวัลที่ 1 (100,000 บาท)');
      frontThree.forEach(p => { if (f3 === p) wins.push(`เลขหน้า 3 ตัว (${p})`); });
      backThree.forEach(p => { if (b3 === p) wins.push(`เลขท้าย 3 ตัว (${p})`); });
      if (b2 === backTwo) wins.push(`เลขท้าย 2 ตัว (${b2})`);

      if (wins.length > 0) {
        winTicketCount++;
        resBox.innerHTML = wins.map(w => `<span class="win-badge">ถูกรางวัล: ${w}</span>`).join('');
      } else {
        resBox.innerHTML = '<span class="lose-badge">ไม่ถูกรางวัลในงวดนี้</span>';
      }
    });

    if (checkedCount > 0) {
      summaryEl.textContent = winTicketCount > 0
        ? `สรุปผลการตรวจ (${draw.displayDate}): ถูกรางวัลทั้งหมด ${winTicketCount} จาก ${checkedCount} ใบ`
        : `สรุปผลการตรวจ (${draw.displayDate}): ยังไม่ถูกรางวัลจากทั้งหมด ${checkedCount} ใบ`;
    } else {
      summaryEl.textContent = '';
    }
  };

  window.switchTab = function(tabId, btn) {
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.getElementById(tabId).classList.add('active');
    if (btn) btn.classList.add('active');
    if (tabId === 'tab-stats') renderComparisonTab();
    if (tabId === 'tab-guide' && typeof renderInlinePosterPreview === 'function') renderInlinePosterPreview();
  };





  function buildGuidanceSummaryPayload() {
    const dateVal = document.getElementById('nextDrawDate')?.value || '';
    const thaiDate = formatThaiDrawDate(dateVal);

    const [y, m, d] = dateVal.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const lunar = getThaiLunarInfo(dt);
    const kalayok = getKalayokStatus(dt);
    const thaksa = getThaksaInfo(dt.getDay());

    const zodiacKey = document.getElementById('userZodiac')?.value || 'aries';
    const zInfo = ZODIAC_DATA[zodiacKey];

    const clashedDigits = (latestStatData.digits || []).filter(
      num => (latestAstroData.digits || []).includes(num) && num !== latestAstroData.kaliNum
    );
    const clashedTwo = [];
    (latestStatData.pairs || []).forEach(sPair => {
      const rev = sPair.split('').reverse().join('');
      if ((latestAstroData.pairs || []).includes(sPair)) clashedTwo.push(sPair);
      else if ((latestAstroData.pairs || []).includes(rev)) clashedTwo.push(`${sPair}/${rev}`);
      else if ((latestZodiacData.pairs || []).includes(sPair) && !sPair.includes(latestAstroData.kaliNum || '')) {
        clashedTwo.push(sPair);
      }
    });
    for (let i = 0; i < clashedDigits.length; i++) {
      for (let j = i + 1; j < clashedDigits.length; j++) {
        clashedTwo.push(`${clashedDigits[i]}${clashedDigits[j]}`);
      }
    }

    return {
      dateVal,
      thaiDate,
      astroMeta: `${lunar.phaseName} ${lunar.thaiMonthLabel} • ${kalayok.status} • ศรี: ${thaksa.map['ศรี'].num} / เลี่ยงกาลกิณี: ${thaksa.map['กาลกิณี'].num}`,
      clashedDigits,
      clashedTwo: Array.from(new Set(clashedTwo)),
      statDigits: latestStatData.digits || [],
      statPairs: latestStatData.pairs || [],
      astroDigits: latestAstroData.digits || [],
      astroPairs: latestAstroData.pairs || [],
      zodiacName: zInfo.name,
      zodiacDigits: latestZodiacData.digits || [],
      zodiacPairs: latestZodiacData.pairs || []
    };
  }

  const WATERMARK_STORAGE_KEY = 'lotto_poster_watermark_name';
  const THEME_STORAGE_KEY = 'lotto_poster_theme';

  // ชุดสี 3 ธีมสำหรับการ์ดแนวตั้ง 9:16
  const POSTER_THEMES = {
    navy: {
      bg: 'radial-gradient(circle at top right, #1d4ed8 0%, #0f172a 58%, #020617 100%)',
      frameBorder: 'rgba(251, 191, 36, 0.55)',
      frameBg: 'rgba(255, 255, 255, 0.03)',
      textMain: '#ffffff',
      pillBg: 'rgba(255, 255, 255, 0.10)',
      pillText: '#e2e8f0',
      dateColor: '#fde68a',
      badgeBg: 'linear-gradient(135deg, #f59e0b, #fbbf24)',
      badgeText: '#000000',
      clashBg: 'linear-gradient(145deg, rgba(245, 158, 11, 0.28), rgba(217, 119, 6, 0.14))',
      clashBorder: '#fbbf24',
      clashLabel: '#fde68a',
      cardBg: 'rgba(255, 255, 255, 0.08)',
      cardBorder: 'rgba(255, 255, 255, 0.18)',
      zodiacBg: 'rgba(139, 92, 246, 0.18)',
      zodiacBorder: 'rgba(196, 181, 253, 0.40)',
      titleStat: '#93c5fd',
      titleAstro: '#fcd34d',
      titleZodiac: '#ddd6fe',
      chipBg: '#ffffff',
      chipText: '#1e3a8a',
      chipGoldBg: 'linear-gradient(135deg, #fde047, #f59e0b)',
      chipGoldText: '#000000',
      footerBorder: 'rgba(255, 255, 255, 0.20)',
      watermarkColor: '#fde68a',
      disclaimerColor: '#94a3b8'
    },
    gold: {
      bg: 'radial-gradient(circle at top, #ffffff 0%, #fef3c7 55%, #fde68a 100%)',
      frameBorder: '#d97706',
      frameBg: 'rgba(255, 255, 255, 0.55)',
      textMain: '#451a03',
      pillBg: 'rgba(217, 119, 6, 0.12)',
      pillText: '#78350f',
      dateColor: '#92400e',
      badgeBg: 'linear-gradient(135deg, #b45309, #d97706)',
      badgeText: '#ffffff',
      clashBg: 'linear-gradient(145deg, #ffffff, #fef9c3)',
      clashBorder: '#d97706',
      clashLabel: '#b45309',
      cardBg: 'rgba(255, 255, 255, 0.85)',
      cardBorder: '#f59e0b',
      zodiacBg: 'rgba(255, 255, 255, 0.85)',
      zodiacBorder: '#d97706',
      titleStat: '#1e40af',
      titleAstro: '#92400e',
      titleZodiac: '#6d28d9',
      chipBg: '#fffbeb',
      chipText: '#78350f',
      chipGoldBg: 'linear-gradient(135deg, #d97706, #b45309)',
      chipGoldText: '#ffffff',
      footerBorder: 'rgba(180, 83, 9, 0.28)',
      watermarkColor: '#92400e',
      disclaimerColor: '#78350f'
    },
    'luxury-black': {
      bg: 'radial-gradient(circle at top, #27272a 0%, #09090b 65%, #000000 100%)',
      frameBorder: 'rgba(251, 191, 36, 0.65)',
      frameBg: 'rgba(255, 255, 255, 0.02)',
      textMain: '#fafafa',
      pillBg: 'rgba(251, 191, 36, 0.12)',
      pillText: '#e4e4e7',
      dateColor: '#fbbf24',
      badgeBg: 'linear-gradient(135deg, #fbbf24, #d97706)',
      badgeText: '#000000',
      clashBg: 'linear-gradient(145deg, rgba(251, 191, 36, 0.22), rgba(180, 83, 9, 0.12))',
      clashBorder: '#fbbf24',
      clashLabel: '#fbbf24',
      cardBg: 'rgba(255, 255, 255, 0.05)',
      cardBorder: 'rgba(251, 191, 36, 0.30)',
      zodiacBg: 'rgba(255, 255, 255, 0.05)',
      zodiacBorder: 'rgba(251, 191, 36, 0.30)',
      titleStat: '#e4e4e7',
      titleAstro: '#fcd34d',
      titleZodiac: '#e9d5ff',
      chipBg: '#18181b',
      chipText: '#fef08a',
      chipGoldBg: 'linear-gradient(135deg, #fde047, #f59e0b)',
      chipGoldText: '#000000',
      footerBorder: 'rgba(251, 191, 36, 0.28)',
      watermarkColor: '#fbbf24',
      disclaimerColor: '#a1a1aa'
    }
  };

  function initPosterSettings() {
    const wmInput = document.getElementById('watermarkInput');
    const themeSelect = document.getElementById('posterThemeSelect');

    const savedWm = localStorage.getItem(WATERMARK_STORAGE_KEY);
    if (wmInput && savedWm) wmInput.value = savedWm;

    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    if (themeSelect && savedTheme && POSTER_THEMES[savedTheme]) {
      themeSelect.value = savedTheme;
    }
  }

  window.savePosterSettings = function() {
    const wmVal = document.getElementById('watermarkInput')?.value || '';
    const themeVal = document.getElementById('posterThemeSelect')?.value || 'navy';
    localStorage.setItem(WATERMARK_STORAGE_KEY, wmVal);
    localStorage.setItem(THEME_STORAGE_KEY, themeVal);
    if (typeof renderInlinePosterPreview === 'function') renderInlinePosterPreview();
  };

  initPosterSettings();

  function applyPosterTheme(themeKey) {
    const t = POSTER_THEMES[themeKey] || POSTER_THEMES.navy;
    const posterEl = document.getElementById('posterExportWrapper');
    if (!posterEl) return;

    posterEl.style.background = t.bg;
    posterEl.style.color = t.textMain;

    const frame = document.getElementById('posterInnerFrame');
    if (frame) {
      frame.style.borderColor = t.frameBorder;
      frame.style.background = t.frameBg;
    }

    const badge = posterEl.querySelector('.poster-badge');
    if (badge) {
      badge.style.background = t.badgeBg;
      badge.style.color = t.badgeText;
    }

    const dateEl = document.getElementById('posterDateText');
    if (dateEl) dateEl.style.color = t.dateColor;

    const metaEl = document.getElementById('posterAstroMeta');
    if (metaEl) {
      metaEl.style.background = t.pillBg;
      metaEl.style.color = t.pillText;
    }

    const clashBox = document.getElementById('posterClashBox');
    if (clashBox) {
      clashBox.style.background = t.clashBg;
      clashBox.style.borderColor = t.clashBorder;
    }
    const clashLabel = document.getElementById('posterClashLabel');
    if (clashLabel) clashLabel.style.color = t.clashLabel;

    ['posterStatCard', 'posterAstroCard'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.style.background = t.cardBg;
        el.style.borderColor = t.cardBorder;
      }
    });

    const zCard = document.getElementById('posterZodiacCard');
    if (zCard) {
      zCard.style.background = t.zodiacBg;
      zCard.style.borderColor = t.zodiacBorder;
    }

    document.getElementById('posterStatTitle').style.color = t.titleStat;
    document.getElementById('posterAstroTitle').style.color = t.titleAstro;
    document.getElementById('posterZodiacTitle').style.color = t.titleZodiac;

    posterEl.querySelectorAll('.poster-chip').forEach(chip => {
      if (chip.classList.contains('gold') || chip.classList.contains('big-hit')) {
        chip.style.background = t.chipGoldBg;
        chip.style.color = t.chipGoldText;
        chip.style.border = 'none';
      } else {
        chip.style.background = t.chipBg;
        chip.style.color = t.chipText;
        chip.style.border = `1px solid ${t.cardBorder}`;
      }
    });

    const footer = document.getElementById('posterFooter');
    if (footer) footer.style.borderTopColor = t.footerBorder;
    document.getElementById('posterWatermarkText').style.color = t.watermarkColor;
    document.getElementById('posterDisclaimerText').style.color = t.disclaimerColor;
  }

  function populatePosterCardDOM() {
    const data = buildGuidanceSummaryPayload();
    const customCredit = document.getElementById('watermarkInput')?.value.trim();
    const selectedTheme = document.getElementById('posterThemeSelect')?.value || 'navy';

    document.getElementById('posterWatermarkText').textContent = customCredit
      ? `จัดทำโดย: ${customCredit}`
      : 'วิเคราะห์ด้วยระบบฐานข้อมูลสถิติและเลขศาสตร์ไทย';

    document.getElementById('posterDateText').textContent = data.thaiDate;
    document.getElementById('posterAstroMeta').textContent = data.astroMeta;

    const clashItems = [
      ...data.clashedDigits.map(d => `<span class="poster-chip big-hit">เด่น ${d}</span>`),
      ...data.clashedTwo.map(p => `<span class="poster-chip">${p}</span>`)
    ];
    document.getElementById('posterClashChips').innerHTML = clashItems.length
      ? clashItems.join('')
      : '<span style="opacity:0.85; font-size:0.9rem;">ดูชุดตัวเลขเด่นแยกตามศาสตร์ด้านล่าง</span>';

    const tf = window.latestTopFocusData || { digits: [], pairs: [], threes: [] };
    document.getElementById('posterStatChips').innerHTML = [
      ...tf.digits.map(d => `<span class="poster-chip gold">เด่น ${d}</span>`),
      ...tf.pairs.map(p => `<span class="poster-chip">${p}</span>`),
      ...tf.threes.map(t => `<span class="poster-chip">${t}</span>`)
    ].join('') || '-';

    document.getElementById('posterAstroChips').innerHTML = [
      ...data.astroDigits.slice(0, 3).map(d => `<span class="poster-chip gold">${d}</span>`),
      ...data.astroPairs.slice(0, 4).map(p => `<span class="poster-chip">${p}</span>`)
    ].join('');

    const zKey = document.getElementById('userZodiac')?.value || 'aries';
    const zSym = ZODIAC_SYMBOLS[zKey] || '♈';
    document.getElementById('posterZodiacTitle').innerHTML = `<span style="font-size:1.3rem; margin-right:6px;">${zSym}</span> พยากรณ์เฉพาะ${data.zodiacName} × วันออกรางวัล`;
    const zDigits = [...(data.zodiacDigits || [])].sort();
    const zPairs = [...(data.zodiacPairs || [])].sort();
    document.getElementById('posterZodiacChips').innerHTML = `
      <div style="display:flex; flex-direction:column; gap:6px; width:100%;">
        <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
          <span style="font-size:0.78rem; opacity:0.85; min-width:52px;">เลขเด่น:</span>
          ${zDigits.map(d => `<span class="poster-chip gold">${d}</span>`).join('')}
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
          <span style="font-size:0.78rem; opacity:0.85; min-width:52px;">ชุด 2 ตัว:</span>
          ${zPairs.map(p => `<span class="poster-chip">${p}</span>`).join('')}
        </div>
      </div>
    `;

    applyPosterTheme(selectedTheme);
    return { data, selectedTheme };
  }

  // เปิด Modal พร้อมย่อสเกลการ์ดให้พอดีกับความกว้างหน้าจอมือถือโดยไม่ล้น
  function renderInlinePosterPreview() {
    const container = document.getElementById('inlinePosterPreview');
    const sourcePoster = document.getElementById('posterExportWrapper');
    const selectEl = document.getElementById('userZodiac');
    if (!container || !sourcePoster || !selectEl || typeof populatePosterCardDOM !== 'function') return;

    const originalZodiac = selectEl.value;
    const keys = Object.keys(ZODIAC_DATA);
    container.innerHTML = '';

    const scaleRatio = 0.56;
    const cardW = 450 * scaleRatio;
    const cardH = 780 * scaleRatio;

    keys.forEach(key => {
      selectEl.value = key;
      renderZodiacGuidance();
      populatePosterCardDOM();

      const clone = sourcePoster.cloneNode(true);
      clone.removeAttribute('id');
      clone.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
      clone.style.display = 'block';
      clone.style.visibility = 'visible';
      clone.style.opacity = '1';
      clone.style.position = 'static';
      clone.style.left = 'auto';
      clone.style.top = 'auto';
      clone.style.zIndex = '1';
      clone.style.margin = '0';
      clone.style.borderRadius = '16px';
      clone.style.transformOrigin = 'top left';
      clone.style.zoom = scaleRatio;

      const wrapper = document.createElement('div');
      wrapper.style.width = `${cardW}px`;
      wrapper.style.borderRadius = '12px';
      wrapper.style.boxShadow = '0 6px 18px rgba(15, 23, 42, 0.12)';
      wrapper.style.margin = '0 auto';
      wrapper.appendChild(clone);

      const cell = document.createElement('div');
      cell.style.display = 'flex';
      cell.style.flexDirection = 'column';
      cell.style.alignItems = 'center';
      cell.style.gap = '8px';
      cell.appendChild(wrapper);

      container.appendChild(cell);
    });

    selectEl.value = originalZodiac;
    renderZodiacGuidance();
  }

  window.openPosterPreviewModal = function() {
    const { selectedTheme } = populatePosterCardDOM();

    const modalThemeSelect = document.getElementById('modalThemeSelect');
    if (modalThemeSelect) modalThemeSelect.value = selectedTheme;

    const sourcePoster = document.getElementById('posterExportWrapper');
    const clone = sourcePoster.cloneNode(true);
    clone.removeAttribute('id');
    clone.style.display = 'block';
    clone.style.visibility = 'visible';
    clone.style.opacity = '1';
    clone.style.position = 'static';
    clone.style.left = 'auto';
    clone.style.top = 'auto';
    clone.style.zIndex = '1';
    clone.style.margin = '0 auto';
    clone.style.borderRadius = '16px';
    clone.style.boxShadow = '0 12px 30px rgba(0,0,0,0.4)';

    // คำนวณสเกลอัตโนมัติถ้านำไปเปิดบนหน้าจอมือถือที่แคบกว่า 450px
    const availableWidth = Math.min(window.innerWidth - 56, 420);
    const scaleRatio = availableWidth < 450 ? (availableWidth / 450) : 0.92;

    const wrapper = document.createElement('div');
    wrapper.style.width = `${450 * scaleRatio}px`;
    wrapper.style.height = `${780 * scaleRatio}px`;
    wrapper.style.overflow = 'hidden';

    clone.style.transformOrigin = 'top left';
    clone.style.transform = `scale(${scaleRatio})`;
    wrapper.appendChild(clone);

    const mount = document.getElementById('posterPreviewMount');
    mount.innerHTML = '';
    mount.appendChild(wrapper);

    document.getElementById('posterPreviewModal').classList.add('open');
  };

  window.closePosterPreviewModal = function() {
    document.getElementById('posterPreviewModal').classList.remove('open');
  };

  window.syncModalThemeChange = function() {
    const modalTheme = document.getElementById('modalThemeSelect').value;
    const mainThemeSelect = document.getElementById('posterThemeSelect');
    if (mainThemeSelect) mainThemeSelect.value = modalTheme;
    savePosterSettings();
    openPosterPreviewModal();
  };

  window.copyGuidanceText = async function() {
    const data = buildGuidanceSummaryPayload();
    const customCredit = document.getElementById('watermarkInput')?.value.trim();

    const lines = [
      `📊 แนวทางสลากกินแบ่งรัฐบาล (${data.thaiDate})`,
      `🌙 ${data.astroMeta}`,
      ``,
      `🔥 เลขชนเด่น (สถิติ × เลขศาสตร์):`,
      `• เลขวิ่งชน: ${data.clashedDigits.length ? data.clashedDigits.join(', ') : '-'}`,
      `• ชุด 2 ตัวชน: ${data.clashedTwo.length ? data.clashedTwo.join(', ') : '-'}`,
      ``,
      `📈 หลักสถิติ: เด่น [${data.statDigits.join(', ')}] | ชุด 2 ตัว: ${data.statPairs.join(', ')}`,
      `🔮 หลักเลขศาสตร์: เด่น [${data.astroDigits.join(', ')}] | ชุด 2 ตัว: ${data.astroPairs.join(', ')}`,
      `♈ ${data.zodiacName}: เด่น [${data.zodiacDigits.join(', ')}] | ชุด 2 ตัว: ${data.zodiacPairs.join(', ')}`
    ];

    if (customCredit) {
      lines.push(``, `📌 จัดทำโดย: ${customCredit}`);
    }

    const text = lines.join('\n');

    try {
      await navigator.clipboard.writeText(text);
      showStatus('คัดลอกข้อความสรุปแนวทางลงคลิปบอร์ดเรียบร้อยแล้ว!');
    } catch (err) {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showStatus('คัดลอกข้อความสรุปแนวทางลงคลิปบอร์ดเรียบร้อยแล้ว!');
    }
  };

  window.exportAllZodiacPosters = async function() {
    const btn = document.getElementById('exportAllZodiacBtn');
    const selectEl = document.getElementById('userZodiac');
    if (!selectEl || typeof html2canvas === 'undefined') {
      alert('ไม่พบตัวเลือกราศีหรือ html2canvas');
      return;
    }

    const originalZodiac = selectEl.value;
    const keys = Object.keys(ZODIAC_DATA);
    const dateVal = document.getElementById('nextDrawDate')?.value || 'lotto';
    const zip = typeof JSZip !== 'undefined' ? new JSZip() : null;

    if (btn) btn.disabled = true;
    try {
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        if (btn) btn.textContent = `⏳ กำลังสร้าง (${i + 1}/${keys.length})...`;
        selectEl.value = key;
        renderZodiacGuidance();
        populatePosterCardDOM();
        await new Promise(r => setTimeout(r, 60));

        const target = document.getElementById('posterExportWrapper');
        const canvas = await html2canvas(target, { scale: 2, useCORS: true, backgroundColor: null });
        const dataUrl = canvas.toDataURL('image/png');

        if (zip) {
          zip.file(`thai-lotto-${key}-${dateVal}.png`, dataUrl.split(',')[1], { base64: true });
        } else {
          const link = document.createElement('a');
          link.download = `thai-lotto-${key}-${dateVal}.png`;
          link.href = dataUrl;
          link.click();
          await new Promise(r => setTimeout(r, 350));
        }
      }

      if (zip) {
        if (btn) btn.textContent = '📦 กำลังบีบอัดไฟล์ ZIP...';
        const blob = await zip.generateAsync({ type: 'blob' });
        const link = document.createElement('a');
        link.download = `thai-lotto-12-zodiacs-${dateVal}.zip`;
        link.href = URL.createObjectURL(blob);
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 5000);
      }
    } finally {
      selectEl.value = originalZodiac;
      renderZodiacGuidance();
      renderInlinePosterPreview();
      if (btn) {
        btn.disabled = false;
        btn.textContent = '📥 บันทึกภาพทุกราศี (12 รูป)';
      }
    }
  };

  window.exportGuidancePoster = async function() {
    if (typeof html2canvas === 'undefined') {
      showStatus('กำลังโหลดไลบรารีสร้างรูปภาพ กรุณาลองใหม่อีกครั้ง', true);
      return;
    }

    const btn = document.getElementById('exportPosterBtn');
    btn.disabled = true;
    btn.textContent = 'กำลังสร้างรูปภาพ...';

    try {
      const { data, selectedTheme } = populatePosterCardDOM();

      const posterEl = document.getElementById('posterExportWrapper');
      const canvas = await html2canvas(posterEl, {
        scale: 2,
        backgroundColor: null,
        useCORS: true
      });

      const link = document.createElement('a');
      link.download = `lotto-guidance-${data.dateVal || 'next'}-${selectedTheme}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();

      closePosterPreviewModal();
      showStatus('บันทึกภาพการ์ดสรุปแนวทาง (PNG) เรียบร้อยแล้ว!');
    } catch (err) {
      showStatus(`สร้างรูปภาพไม่สำเร็จ: ${err.message}`, true);
    } finally {
      btn.disabled = false;
      btn.textContent = 'บันทึกภาพการ์ดสรุปแนวทาง (PNG)';
    }
  };

  loadLotteryData();

renderDrawCountdown();
