// ============================================================
//  LuckySpin - Server
//  Node.js + Express backend
//  Chạy: node server.js
// ============================================================

const express = require('express');
const fs      = require('fs');
const path    = require('path');

const app  = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data', 'results.json');

// ============================================================
//  CẤU HÌNH GIẢI THƯỞNG
//  quantity: -1 = không giới hạn số lượng
//  Chỉnh sửa tên, số lượng, màu tại đây
// ============================================================
const INITIAL_PRIZES = [
  { id: 1, name: 'iPhone 15 Pro',       label: 'iPhone',    icon: '📱', quantity:    1, color: '#FF6B6B' },
  { id: 2, name: 'MacBook Air',          label: 'MacBook',   icon: '💻', quantity:    1, color: '#A855F7' },
  { id: 3, name: 'Voucher Nghỉ Dưỡng',  label: 'Voucher',   icon: '🏖️', quantity:   -1, color: '#06B6D4' },
  { id: 4, name: 'Bút Bi',              label: 'Bút Bi',    icon: '✏️', quantity: 1000, color: '#22C55E' },
  { id: 5, name: 'Ô',                   label: 'Ô',         icon: '☂️', quantity:  500, color: '#F97316' },
  { id: 6, name: 'Bộ Cốc',             label: 'Bộ Cốc',    icon: '☕', quantity:  100, color: '#EC4899' },
];

// Trạng thái giải thưởng trong bộ nhớ (reset khi khởi động lại server)
let prizeState = INITIAL_PRIZES.map(p => ({ ...p }));

// ============================================================
//  KHỞI TẠO
// ============================================================

// Tạo thư mục data nếu chưa có
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir);

// Tạo file kết quả rỗng nếu chưa có
if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, '[]', 'utf8');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ============================================================
//  API: LẤY DANH SÁCH GIẢI THƯỞNG
//  Trả về tất cả giải (kể cả đã hết), kèm trạng thái available
// ============================================================
app.get('/api/prizes', (req, res) => {
  const result = prizeState.map(p => ({
    id:        p.id,
    name:      p.name,
    label:     p.label,
    icon:      p.icon,
    color:     p.color,
    quantity:  p.quantity,
    available: p.quantity !== 0,   // true = còn quà, false = hết
  }));
  res.json(result);
});

// ============================================================
//  API: QUAY THƯỞNG
//  Body: { name: string, phone: string }
//  Trả về: { winner, record }
// ============================================================
app.post('/api/spin', (req, res) => {
  const { name, phone } = req.body;

  // Kiểm tra dữ liệu đầu vào
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Vui lòng nhập tên khách hàng' });
  }
  if (!phone || !phone.trim()) {
    return res.status(400).json({ error: 'Vui lòng nhập số điện thoại' });
  }

  // Lọc các giải còn hàng
  const available = prizeState.filter(p => p.quantity !== 0);
  if (available.length === 0) {
    return res.status(400).json({ error: 'Đã hết toàn bộ giải thưởng!' });
  }

  // Chọn ngẫu nhiên một giải
  const winner = { ...available[Math.floor(Math.random() * available.length)] };

  // Trừ số lượng (bỏ qua nếu không giới hạn)
  const idx = prizeState.findIndex(p => p.id === winner.id);
  if (prizeState[idx].quantity > 0) {
    prizeState[idx].quantity--;
  }

  // Lưu kết quả vào file JSON
  const record = {
    id:    Date.now(),
    name:  name.trim(),
    phone: phone.trim(),
    prize: winner.name,
    icon:  winner.icon,
    time:  new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }),
  };

  const results = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  results.push(record);
  fs.writeFileSync(DATA_FILE, JSON.stringify(results, null, 2), 'utf8');

  res.json({ winner, record });
});

// ============================================================
//  API: LẤY KẾT QUẢ (trang admin)
// ============================================================
app.get('/api/results', (req, res) => {
  const results = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  res.json([...results].reverse()); // Mới nhất lên đầu
});

// ============================================================
//  API: RESET (dùng lại cho sự kiện khác)
//  Xóa toàn bộ kết quả và khôi phục số lượng giải
// ============================================================
app.post('/api/reset', (req, res) => {
  prizeState = INITIAL_PRIZES.map(p => ({ ...p }));
  fs.writeFileSync(DATA_FILE, '[]', 'utf8');
  res.json({ message: 'Đã reset toàn bộ dữ liệu thành công!' });
});

// ============================================================
//  KHỞI ĐỘNG SERVER
// ============================================================
app.listen(PORT, () => {
  console.log(`\n🎡 LuckySpin đang chạy!`);
  console.log(`   Trang chính : http://localhost:${PORT}`);
  console.log(`   Trang admin : http://localhost:${PORT}/admin.html\n`);
});
