// ============================================================
//  LuckySpin - Frontend Script
//  Xử lý: vẽ vòng quay, animation, gọi API, confetti
// ============================================================

// ---- DOM Elements ----
const canvas       = document.getElementById('wheelCanvas');
const ctx          = canvas.getContext('2d');
const spinBtn      = document.getElementById('spinBtn');
const resultModal  = document.getElementById('resultModal');
const closeModal   = document.getElementById('closeModal');

// ---- Trạng thái ----
let allPrizes   = [];   // Tất cả giải (kể cả hết)
let wheelPrizes = [];   // Chỉ những giải còn hàng (hiển thị trên vòng quay)
let rotation    = 0;    // Góc quay hiện tại (radian, tăng dần theo chiều kim đồng hồ)
let isSpinning  = false;
let confettiTimer = null;

// ============================================================
//  TẢI GIẢI THƯỞNG TỪ SERVER
// ============================================================
async function loadPrizes() {
  try {
    const res  = await fetch('/api/prizes');
    allPrizes  = await res.json();
    wheelPrizes = allPrizes.filter(p => p.available);
    drawWheel();
    renderInventory();
  } catch (err) {
    console.error('Lỗi tải giải thưởng:', err);
  }
}

// ============================================================
//  VẼ VÒNG QUAY TRÊN CANVAS
// ============================================================
function drawWheel() {
  // Kích thước canvas (luôn dùng thuộc tính width/height thật, không phải CSS)
  const W  = canvas.width;
  const H  = canvas.height;
  const cx = W / 2;
  const cy = H / 2;
  const R  = Math.min(cx, cy) - 10;   // Bán kính vòng quay

  ctx.clearRect(0, 0, W, H);

  if (wheelPrizes.length === 0) {
    // Không còn giải nào
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.font = 'bold 22px Arial';
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Đã hết giải thưởng! 😔', cx, cy);
    return;
  }

  const N           = wheelPrizes.length;
  const sectorAngle = (2 * Math.PI) / N;

  // ---- Vẽ từng ô giải ----
  wheelPrizes.forEach((prize, i) => {
    const startAngle = rotation + i * sectorAngle - Math.PI / 2;
    const endAngle   = startAngle + sectorAngle;
    const midAngle   = startAngle + sectorAngle / 2;  // Góc giữa ô

    // Màu nền ô
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R, startAngle, endAngle);
    ctx.closePath();
    ctx.fillStyle = prize.color;
    ctx.fill();

    // Viền trắng mỏng giữa các ô
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth   = 2;
    ctx.stroke();

    // ---- Vẽ text (icon + tên) hướng ra ngoài theo bán kính ----
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(midAngle);   // Trục x giờ hướng ra phía giữa ô

    // Bóng chữ để dễ đọc hơn
    ctx.shadowColor  = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur   = 4;
    ctx.textBaseline = 'middle';
    ctx.textAlign    = 'center';

    // Icon (emoji) - ở khoảng 68% bán kính
    ctx.font      = `${N <= 6 ? 26 : 18}px serif`;
    ctx.fillStyle = '#fff';
    ctx.fillText(prize.icon, R * 0.68, 0);

    // Nhãn ngắn - ở khoảng 40% bán kính
    const fontSize = N <= 6 ? 13 : 10;
    ctx.font      = `bold ${fontSize}px Arial, sans-serif`;
    ctx.fillStyle = '#fff';
    ctx.fillText(prize.label, R * 0.38, 0);

    ctx.shadowBlur = 0;
    ctx.restore();
  });

  // ---- Vành ngoài (ring) ----
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, 2 * Math.PI);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth   = 4;
  ctx.stroke();

  // ---- Trung tâm (nút hub) ----
  const hubR = 30;
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, hubR);
  grad.addColorStop(0,   '#ffffff');
  grad.addColorStop(0.6, '#eeeeee');
  grad.addColorStop(1,   '#cccccc');

  ctx.beginPath();
  ctx.arc(cx, cy, hubR, 0, 2 * Math.PI);
  ctx.fillStyle   = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.2)';
  ctx.lineWidth   = 2;
  ctx.stroke();

  // Ngôi sao trung tâm
  ctx.font         = 'bold 22px serif';
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle    = '#e91e8c';
  ctx.fillText('★', cx, cy);
}

// ============================================================
//  TÍNH TOÁN GÓC ĐÍCH VÀ CHẠY ANIMATION QUAY
//
//  Logic:
//  - Vòng quay ở góc `rotation` (radian, tăng theo chiều kim đồng hồ)
//  - Mũi tên chỉ cố định ở đỉnh (góc -π/2 trong hệ tọa độ canvas)
//  - Tâm ô thứ i nằm tại góc = rotation + (i + 0.5) * sectorAngle - π/2
//  - Để ô i nằm dưới mũi tên: rotation + (i + 0.5) * sectorAngle - π/2 = -π/2 (mod 2π)
//    → rotation_target = -(i + 0.5) * sectorAngle (mod 2π)
//  - Để quay chiều kim đồng hồ nhiều vòng trước khi dừng, ta thêm numSpins * 2π
// ============================================================
function getTargetRotation(prizeIndex) {
  const N           = wheelPrizes.length;
  const sectorAngle = (2 * Math.PI) / N;
  const numSpins    = 5 + Math.random() * 2;   // 5–7 vòng để tạo cảm giác hồi hộp

  // Góc đích (mod 2π) để ô prizeIndex nằm đúng dưới mũi tên
  // Vì rotation tăng theo chiều dương (clockwise), ta cần:
  const targetMod = ((2 * Math.PI) - (prizeIndex + 0.5) * sectorAngle) % (2 * Math.PI);

  // Chênh lệch từ vị trí hiện tại đến đích (luôn dương, tiến về phía trước)
  const currentMod = ((rotation % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  let   delta      = targetMod - currentMod;
  if (delta <= 0) delta += 2 * Math.PI;   // Đảm bảo luôn tiến tới

  return rotation + numSpins * 2 * Math.PI + delta;
}

function animateSpin(prizeIndex, onComplete) {
  const startRotation = rotation;
  const endRotation   = getTargetRotation(prizeIndex);
  const duration      = 5200;   // ms — thời gian quay
  const startTime     = performance.now();

  // Hàm easing: giảm tốc mượt mà (ease-out quart)
  function easeOut(t) {
    return 1 - Math.pow(1 - t, 4);
  }

  function frame(now) {
    const elapsed  = now - startTime;
    const t        = Math.min(elapsed / duration, 1);
    rotation       = startRotation + (endRotation - startRotation) * easeOut(t);
    drawWheel();

    if (t < 1) {
      requestAnimationFrame(frame);
    } else {
      rotation = endRotation;   // Đảm bảo góc chính xác khi kết thúc
      drawWheel();
      onComplete();
    }
  }

  requestAnimationFrame(frame);
}

// ============================================================
//  XỬ LÝ NÚT QUAY
// ============================================================
spinBtn.addEventListener('click', async () => {
  if (isSpinning) return;

  const name  = document.getElementById('customerName').value.trim();
  const phone = document.getElementById('customerPhone').value.trim();

  // Validate
  if (!name) {
    shake(document.getElementById('customerName'));
    document.getElementById('customerName').focus();
    return;
  }
  if (!phone) {
    shake(document.getElementById('customerPhone'));
    document.getElementById('customerPhone').focus();
    return;
  }
  if (wheelPrizes.length === 0) {
    alert('😔 Đã hết toàn bộ giải thưởng!');
    return;
  }

  // Gọi API quay thưởng
  try {
    isSpinning       = true;
    spinBtn.disabled = true;
    spinBtn.textContent = '⏳ Đang quay...';

    const res  = await fetch('/api/spin', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ name, phone }),
    });
    const data = await res.json();

    if (!res.ok) {
      alert(data.error || 'Có lỗi xảy ra!');
      resetSpinBtn();
      return;
    }

    const { winner } = data;

    // Tìm vị trí ô trúng thưởng trong vòng quay hiện tại
    const prizeIndex = wheelPrizes.findIndex(p => p.id === winner.id);
    const targetIdx  = prizeIndex >= 0 ? prizeIndex : 0;

    // Chạy animation, sau đó hiển thị kết quả
    animateSpin(targetIdx, async () => {
      await loadPrizes();          // Cập nhật số lượng giải còn lại
      showResult(name, winner);    // Hiện popup kết quả
      resetSpinBtn();
      // Xóa form để sẵn sàng cho lượt tiếp theo
      document.getElementById('customerName').value  = '';
      document.getElementById('customerPhone').value = '';
    });

  } catch (err) {
    console.error(err);
    alert('⚠️ Lỗi kết nối máy chủ! Vui lòng thử lại.');
    resetSpinBtn();
  }
});

function resetSpinBtn() {
  isSpinning          = false;
  spinBtn.disabled    = false;
  spinBtn.textContent = '🎰 QUAY NGAY!';
}

// Hiệu ứng rung nhẹ khi nhập thiếu thông tin
function shake(el) {
  el.style.transition = 'transform 0.08s';
  let count = 0;
  const interval = setInterval(() => {
    el.style.transform = count % 2 === 0 ? 'translateX(6px)' : 'translateX(-6px)';
    count++;
    if (count > 5) {
      clearInterval(interval);
      el.style.transform = '';
    }
  }, 80);
}

// ============================================================
//  HIỂN THỊ KẾT QUẢ
// ============================================================
function showResult(name, winner) {
  document.getElementById('resultIcon').textContent     = winner.icon;
  document.getElementById('resultCustomer').textContent = name;
  document.getElementById('resultPrize').textContent    = `${winner.icon}  ${winner.name}`;
  resultModal.classList.remove('hidden');
  launchConfetti();
}

closeModal.addEventListener('click', () => {
  resultModal.classList.add('hidden');
  stopConfetti();
});

// ============================================================
//  HIỂN THỊ KHO GIẢI THƯỞNG
// ============================================================
function renderInventory() {
  const container = document.getElementById('prizeInventory');
  container.innerHTML = '';

  allPrizes.forEach(prize => {
    const el  = document.createElement('div');
    el.className = 'prize-item' + (prize.available ? '' : ' exhausted');

    const qty = prize.quantity === -1
      ? '∞'
      : prize.quantity.toLocaleString('vi-VN');

    el.innerHTML = `
      <div class="p-left">
        <div class="p-dot" style="background:${prize.color}"></div>
        <span>${prize.icon} ${prize.name}</span>
      </div>
      <span class="p-qty">${prize.available ? qty : 'Hết'}</span>
    `;
    container.appendChild(el);
  });
}

// ============================================================
//  CONFETTI
// ============================================================
const CONFETTI_COLORS = [
  '#FF6B6B', '#A855F7', '#06B6D4', '#22C55E',
  '#F97316', '#EC4899', '#FBBF24', '#34D399',
];

function launchConfetti() {
  const host = document.getElementById('confetti-container');
  confettiTimer = setInterval(() => {
    for (let i = 0; i < 8; i++) {
      const piece = document.createElement('div');
      piece.className = 'confetti-piece';

      const size     = 7 + Math.random() * 9;
      const isCircle = Math.random() > 0.4;
      const duration = 2.2 + Math.random() * 1.8;

      piece.style.cssText = `
        left:              ${Math.random() * 100}vw;
        width:             ${size}px;
        height:            ${size}px;
        background-color:  ${CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)]};
        border-radius:     ${isCircle ? '50%' : '3px'};
        animation-duration:${duration}s;
        animation-delay:   ${Math.random() * 0.4}s;
      `;

      host.appendChild(piece);
      setTimeout(() => piece.remove(), (duration + 0.6) * 1000);
    }
  }, 130);
}

function stopConfetti() {
  if (confettiTimer) {
    clearInterval(confettiTimer);
    confettiTimer = null;
  }
  document.getElementById('confetti-container').innerHTML = '';
}

// ============================================================
//  KHỞI ĐỘNG
// ============================================================
loadPrizes();
