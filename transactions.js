// ============================================================================
// VELORA HOTEL - PHÂN HỆ GIAO DỊCH (ĐẶT PHÒNG & THANH TOÁN)
// ============================================================================

let bookingStatusTab = 'ALL';
let bookingSearchQuery = '';
let invoiceSearchQuery = '';
let invoiceTypeFilter = 'ALL';

// -------------------- HÀM TIỆN ÍCH NGHIỆP VỤ --------------------
function calcNightsDiff(inDate, outDate) {
  if (!inDate || !outDate) return 1;
  const d1 = new Date(inDate);
  const d2 = new Date(outDate);
  const diff = Math.round((d2 - d1) / 86400000);
  return diff >= 1 ? diff : 1;
}

function formatFullDateTimeVi(dtStr, fallbackTime = '') {
  if (!dtStr && !fallbackTime) return '-';
  const raw = String(dtStr || '').trim();
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}:\d{2}))?/);
  if (!m) return raw;
  const tm = m[4] || fallbackTime;
  return `${m[3]}/${m[2]}/${m[1]}${tm ? ' ' + tm : ''}`;
}

function formatCheckinTimeDisplay(dt) {
  if (!dt) return '-';
  return String(dt).replace('T', ' ');
}

function generateNextBookingId() {
  let maxNum = 0;
  (state.bookings || []).forEach(b => {
    const m = String(b.id).match(/^DP(\d+)$/i);
    if (m && Number(m[1]) > maxNum) maxNum = Number(m[1]);
  });
  return 'DP' + String(maxNum + 1).padStart(3, '0');
}

function generateNextCustomerId() {
  let maxNum = 0;
  (state.customers || []).forEach(c => {
    const m = String(c.id).match(/^KH(\d+)$/i);
    if (m && Number(m[1]) > maxNum) maxNum = Number(m[1]);
  });
  (state.bookings || []).forEach(b => {
    const m = String(b.customerId || '').match(/^KH(\d+)$/i);
    if (m && Number(m[1]) > maxNum) maxNum = Number(m[1]);
  });
  return 'KH' + String(maxNum + 1).padStart(3, '0');
}

function generateNextInvoiceId() {
  let maxNum = 0;
  (state.invoices || []).forEach(inv => {
    const m = String(inv.id).match(/^HD(\d+)$/i);
    if (m && Number(m[1]) > maxNum) maxNum = Number(m[1]);
  });
  return 'HD' + String(maxNum + 1).padStart(3, '0');
}

function generateNextCheckinId() {
  let maxNum = 0;
  (state.checkins || []).forEach(ci => {
    const m = String(ci.id).match(/^(?:LT|NP)(\d+)$/i);
    if (m && Number(m[1]) > maxNum) maxNum = Number(m[1]);
  });
  return 'LT' + String(maxNum + 1).padStart(3, '0');
}

function getCheckinComputedStatus(ci) {
  if (!ci) return 'Đang lưu trú';
  if (ci.actualCheckOut || ci.status === 'Đã trả phòng' || ci.status === 'Hoàn thành') return 'Đã trả phòng';
  return 'Đang lưu trú';
}

function getBookingComputedStatus(bk) {
  if (!bk) return 'Chưa xác nhận';
  if (bk.cancelled || bk.status === 'Đã hủy') return 'Đã hủy';
  if (bk.checkedOutPaid || bk.status === 'Hoàn thành') return 'Hoàn thành';
  const bkStays = (state.checkins || []).filter(c => c.bookingId === bk.id);
  if (bkStays.some(c => getCheckinComputedStatus(c) === 'Đang lưu trú') || bk.status === 'Đang lưu trú') {
    return 'Đang lưu trú';
  }
  if (bk.depositPaid || bk.status === 'Đã xác nhận' || bk.status === 'Đang xử lý') {
    return 'Đã xác nhận';
  }
  return 'Chưa xác nhận';
}

function renderBookingStatusBadge(status) {
  if (status === 'Đang lưu trú' || status === 'Đang xử lý') return `<span class="badge badge-occupied">${status}</span>`;
  if (status === 'Đã xác nhận') return `<span class="badge badge-pistachio">${status}</span>`;
  if (status === 'Hoàn thành') return `<span class="badge badge-available">${status}</span>`;
  if (status === 'Chưa xác nhận') return `<span class="badge badge-reserved">${status}</span>`;
  if (status === 'Đã hủy') return `<span class="badge badge-maintenance">${status}</span>`;
  return `<span class="badge badge-pistachio">${status}</span>`;
}

function getRoomNameById(roomId) {
  if (!roomId) return '';
  const rm = (state.rooms || []).find(r => r.id === roomId);
  return rm && rm.name ? rm.name : roomId;
}

function getBookingAssignedRoomIds(bk) {
  if (!bk) return [];
  if (Array.isArray(bk.roomIds) && bk.roomIds.length > 0) return bk.roomIds.filter(Boolean);
  return bk.roomId ? [bk.roomId] : [];
}

function getRoomOccupancyMaps(excludeBookingId = null) {
  const openStayByRoom = new Map();
  (state.checkins || []).forEach(ci => {
    if (getCheckinComputedStatus(ci) === 'Đang lưu trú' && ci.roomId) {
      openStayByRoom.set(ci.roomId, ci);
    }
  });
  const reservedByRoom = new Map();
  (state.bookings || []).forEach(bk => {
    if (excludeBookingId && bk.id === excludeBookingId) return;
    if (getBookingComputedStatus(bk) !== 'Đã xác nhận') return;
    getBookingAssignedRoomIds(bk).forEach(rid => {
      if (!reservedByRoom.has(rid)) reservedByRoom.set(rid, bk);
    });
  });
  return { openStayByRoom, reservedByRoom };
}

function isRoomSelectableForHold(room, openStayByRoom, reservedByRoom) {
  if (!room) return false;
  if ((room.businessStatus || 'Đang kinh doanh') !== 'Đang kinh doanh') return false;
  if (openStayByRoom.has(room.id) || reservedByRoom.has(room.id)) return false;
  if (room.status === 'Đang ở' || room.status === 'Đang dọn' || room.status === 'Bảo trì') return false;
  return true;
}

function allocateRoomsForBooking(items, excludeBookingId = null, preferredIds = [], customMaps = null) {
  const { openStayByRoom, reservedByRoom } = customMaps || getRoomOccupancyMaps(excludeBookingId);
  const safeItems = Array.isArray(items) && items.length > 0 ? items : [{ categoryId: 'HP001', qty: 1 }];
  const slots = [];
  const used = new Set();
  const prefPool = Array.isArray(preferredIds) ? preferredIds.filter(Boolean) : [];
  let flatIdx = 0;

  safeItems.forEach(it => {
    const cat = getCategoryById(it.categoryId);
    const count = Math.max(1, Number(it.qty) || 1);
    for (let k = 0; k < count; k++) {
      let pickedId = '';
      const exactPref = prefPool[flatIdx];
      const exactRoom = exactPref ? (state.rooms || []).find(r => r.id === exactPref) : null;
      if (exactRoom && exactRoom.categoryId === it.categoryId && !used.has(exactRoom.id) && isRoomSelectableForHold(exactRoom, openStayByRoom, reservedByRoom)) {
        pickedId = exactRoom.id;
      } else {
        const sameCatPref = prefPool.find(pid => {
          if (used.has(pid)) return false;
          const r = (state.rooms || []).find(rm => rm.id === pid);
          return r && r.categoryId === it.categoryId && isRoomSelectableForHold(r, openStayByRoom, reservedByRoom);
        });
        if (sameCatPref) {
          pickedId = sameCatPref;
        } else {
          const fallback = (state.rooms || []).find(r => r.categoryId === it.categoryId && !used.has(r.id) && isRoomSelectableForHold(r, openStayByRoom, reservedByRoom));
          if (fallback) pickedId = fallback.id;
        }
      }
      if (pickedId) used.add(pickedId);
      slots.push({
        categoryId: it.categoryId,
        categoryName: cat ? cat.name : it.categoryId,
        slotIndex: k + 1,
        slotTotal: count,
        roomId: pickedId
      });
      flatIdx++;
    }
  });
  return slots;
}

function syncRoomReservationStates() {
  if (!Array.isArray(state.rooms)) return;
  const { openStayByRoom } = getRoomOccupancyMaps(null);
  const reservedByRoom = new Map();

  (state.bookings || []).forEach(bk => {
    if (getBookingComputedStatus(bk) !== 'Đã xác nhận') return;
    let bkRoomIds = getBookingAssignedRoomIds(bk).filter(rid => !openStayByRoom.has(rid) && !reservedByRoom.has(rid));
    const neededCount = (Array.isArray(bk.items) && bk.items.length > 0)
      ? bk.items.reduce((s, it) => s + Math.max(1, Number(it.qty) || 1), 0)
      : 1;
    if (bkRoomIds.length < neededCount) {
      const items = (Array.isArray(bk.items) && bk.items.length > 0) ? bk.items : [{ categoryId: bk.categoryId || 'HP001', qty: 1 }];
      const allocated = allocateRoomsForBooking(items, bk.id, bkRoomIds, { openStayByRoom, reservedByRoom });
      bkRoomIds = allocated.map(s => s.roomId).filter(Boolean);
      bk.roomIds = bkRoomIds;
      bk.roomId = bkRoomIds[0] || '';
    } else if (!Array.isArray(bk.roomIds) || bk.roomIds.length === 0) {
      bk.roomIds = bkRoomIds;
      bk.roomId = bkRoomIds[0] || '';
    }
    bkRoomIds.forEach(rid => {
      if (!reservedByRoom.has(rid)) reservedByRoom.set(rid, bk);
    });
  });

  state.rooms.forEach(r => {
    if (openStayByRoom.has(r.id)) {
      r.status = 'Đang ở';
      r.currentGuest = openStayByRoom.get(r.id).guestName || r.currentGuest || '';
    } else if (reservedByRoom.has(r.id)) {
      r.status = 'Đã đặt';
      r.currentGuest = reservedByRoom.get(r.id).guestName || '';
    } else if (r.status === 'Đang ở' || r.status === 'Đã đặt') {
      r.status = 'Trống';
      r.currentGuest = '';
    }
  });
}

function getBookingNightlyRate(bk) {
  if (!bk) return 1400000;
  if (Array.isArray(bk.items) && bk.items.length > 0) {
    return bk.items.reduce((sum, it) => sum + ((Number(it.qty) || 1) * (Number(it.unitPrice) || 0)), 0);
  }
  const cat = getCategoryById(bk.categoryId);
  return cat ? cat.price : 1400000;
}

function calcEarlyCheckinDetails(bk, actualCheckInStr) {
  const rate = getBookingNightlyRate(bk);
  if (!bk || !bk.checkIn || !actualCheckInStr) {
    return { fee: 0, label: 'Đúng giờ quy định (14:00)', percent: 0, dailyRate: rate };
  }
  const actual = new Date(actualCheckInStr);
  const stdIn = new Date(`${bk.checkIn}T14:00`);
  const earlySix = new Date(`${bk.checkIn}T06:00`);
  const checkInDateLabel = formatFullDateTimeVi(bk.checkIn);
  if (isNaN(actual.getTime()) || actual >= stdIn) {
    return { fee: 0, label: `Nhận từ 14:00 ngày ${checkInDateLabel} → Đúng giờ quy định (0%)`, percent: 0, dailyRate: rate };
  }
  if (actual < earlySix) {
    return { fee: rate, label: `Nhận trước 06:00 ngày ${checkInDateLabel} → Phụ thu +100% giá phòng/ngày`, percent: 100, dailyRate: rate };
  }
  return { fee: Math.round(rate * 0.5), label: `Nhận 06:00 – trước 14:00 ngày ${checkInDateLabel} → Phụ thu +50% giá phòng/ngày`, percent: 50, dailyRate: rate };
}

function calcLateCheckoutDetails(bk, actualCheckOutStr) {
  const rate = getBookingNightlyRate(bk);
  if (!bk || !bk.checkOut || !actualCheckOutStr) {
    return { fee: 0, label: 'Đúng giờ quy định (12:00)', percent: 0, dailyRate: rate };
  }
  const actual = new Date(actualCheckOutStr);
  const stdOut = new Date(`${bk.checkOut}T12:00`);
  const lateSixPm = new Date(`${bk.checkOut}T18:00`);
  const outDateLabel = formatFullDateTimeVi(bk.checkOut);
  if (isNaN(actual.getTime()) || actual <= stdOut) {
    return {
      fee: 0,
      label: `Trả phòng sớm / đúng hạn (trước 12:00 ngày ${outDateLabel}) → Giữ nguyên toàn bộ số ngày ban đầu, không trừ tiền (0%)`,
      percent: 0,
      dailyRate: rate
    };
  }
  if (actual <= lateSixPm) {
    return { fee: Math.round(rate * 0.5), label: `Trả muộn 12:00 – 18:00 ngày ${outDateLabel} → Phụ thu +50% giá phòng/ngày`, percent: 50, dailyRate: rate };
  }
  const extraDays = Math.max(1, Math.ceil((actual - stdOut) / 86400000));
  return {
    fee: rate * extraDays,
    label: `Trả muộn sau 18:00 ngày ${outDateLabel} → Phụ thu +${extraDays * 100}% giá phòng/ngày`,
    percent: extraDays * 100,
    dailyRate: rate
  };
}

function recordCancelFeeInvoiceIfForfeited(bk, cancelDate, feePercent, ruleLabel, feeAmount) {
  if (!bk || !(Number(feeAmount) > 0)) return null;
  if (!Array.isArray(state.invoices)) state.invoices = [];
  const dup = state.invoices.find(inv => inv.bookingId === bk.id && inv.categoryType === 'Phí hủy phòng');
  if (dup) return dup;
  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const dDate = cancelDate || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const categorySummary = [...new Set((bk.items || []).map(it => getCategoryById(it.categoryId)?.name || it.categoryId).filter(Boolean))].join(', ') || '-';
  const inv = {
    id: generateNextInvoiceId(),
    bookingId: bk.id,
    customerId: bk.customerId || '',
    guestName: bk.guestName || 'Khách hàng',
    roomId: '-',
    roomNames: '-',
    categoryName: categorySummary,
    createdDate: dDate,
    createdTime: `${dDate} ${hhmm}`,
    categoryType: 'Phí hủy phòng',
    roomCharge: 0,
    surchargeAmount: Number(feeAmount),
    serviceItems: [{
      name: `Phí hủy đặt phòng (${feePercent}% tiền cọc)`,
      qty: 1,
      price: Number(feeAmount),
      note: ruleLabel || ''
    }],
    serviceChargeTotal: Number(feeAmount),
    totalBeforeDeposit: Number(feeAmount),
    depositPaid: Number(feeAmount),
    finalPayable: 0,
    paymentMethod: 'Khấu trừ tiền cọc',
    status: 'Đã thanh toán'
  };
  state.invoices.unshift(inv);
  return inv;
}

function autoCancelNoShowBookings() {
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  let changed = false;
  (state.bookings || []).forEach(bk => {
    const st = getBookingComputedStatus(bk);
    if (st === 'Hoàn thành' || st === 'Đã hủy' || st === 'Đang lưu trú') return;
    if ((state.checkins || []).some(c => c.bookingId === bk.id)) return;
    if (!bk.checkIn) return;
    const endOfCheckInDay = new Date(`${bk.checkIn}T23:59:59`);
    if (isNaN(endOfCheckInDay.getTime())) return;
    const createdAt = bk.bookingTime ? new Date(String(bk.bookingTime).replace(' ', 'T')) : null;
    if (createdAt && !isNaN(createdAt.getTime()) && createdAt > new Date(`${bk.checkIn}T14:00`)) return;
    if (now > endOfCheckInDay) {
      bk.cancelled = true;
      bk.status = 'Đã hủy';
      bk.autoCancelled = true;
      bk.cancelDate = todayStr;
      bk.roomIds = [];
      bk.roomId = '';
      bk.cancelFee = bk.depositPaid ? (bk.depositAmount || 0) : 0;
      bk.cancelReason = `Quá ngày nhận phòng (${bk.checkIn}) khách không đến`;
      recordCancelFeeInvoiceIfForfeited(bk, todayStr, 100, 'Quá ngày nhận phòng (No-show): Thu 100% tiền cọc', bk.cancelFee);
      recordBookingHistory(bk.id, 'Tự động hủy No-show', st, 'Đã hủy');
      changed = true;
    }
  });
  if (changed) {
    syncRoomReservationStates();
    saveState();
  }
  return changed;
}

// -------------------- DANH MỤC: ĐẶT PHÒNG --------------------
function setBookingStatusTab(tab) {
  bookingStatusTab = tab;
  renderBookings();
}

function renderBookings() {
  autoCancelNoShowBookings();
  const container = document.getElementById('view-bookings');
  if (!container) return;

  const allCount = state.bookings.length;
  const unconfirmedCount = state.bookings.filter(bk => getBookingComputedStatus(bk) === 'Chưa xác nhận').length;
  const confirmedCount = state.bookings.filter(bk => getBookingComputedStatus(bk) === 'Đã xác nhận').length;
  const stayingCount = state.bookings.filter(bk => getBookingComputedStatus(bk) === 'Đang
