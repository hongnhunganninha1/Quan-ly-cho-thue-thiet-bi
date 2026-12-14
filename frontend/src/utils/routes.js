// Đường dẫn (URL) riêng cho từng màn hình, để mở thẳng một màn hình bằng link,
// tải lại trang (F5) vẫn ở đúng màn hình và dùng được nút Quay lại / Tiến tới của trình duyệt.
// Mã màn hình (key) giống trong data/menu.js; thêm màn hình mới thì thêm một dòng ở đây.

export const ROUTES = {
  home: "/tong-quan",
  "user-employee": "/nguoi-dung/nhan-vien",
  "user-account": "/nguoi-dung/tai-khoan",
  "category-customer": "/danh-muc/khach-hang",
  "category-warehouse": "/danh-muc/bai-may",
  "category-type": "/danh-muc/loai-thiet-bi",
  "category-brand": "/danh-muc/hang-thiet-bi",
  "equipment-profile": "/thiet-bi/danh-sach",
  "equipment-price": "/thiet-bi/gia-thue",
  "equipment-schedule": "/thiet-bi/lich-trong",
  "rent-contract": "/cho-thue/hop-dong",
  "rent-approve": "/cho-thue/duyet-hop-dong",
  "rent-handover": "/cho-thue/ban-giao",
  "rent-return": "/cho-thue/thu-hoi",
  "report-equipment": "/bao-cao/kiem-ke-thiet-bi",
  "report-revenue": "/bao-cao/doanh-thu",
  "report-utilization": "/bao-cao/hieu-suat-thiet-bi",
  "report-contract": "/bao-cao/thong-ke-hop-dong",
  "report-debt": "/bao-cao/cong-no",
};

// Mã màn hình (có thể kèm tham số sau dấu ":", VD "rent-contract:PENDING_APPROVAL")
// → đường dẫn, VD "/cho-thue/hop-dong?tab=PENDING_APPROVAL"
export function keyToUrl(key) {
  const [page, param] = String(key).split(":");
  const path = ROUTES[page] || ROUTES.home;
  return param ? `${path}?tab=${encodeURIComponent(param)}` : path;
}

// Đường dẫn hiện tại của trình duyệt → mã màn hình. Đường dẫn lạ hoặc "/" thì về Tổng quan.
export function urlToKey(location = window.location) {
  const path = location.pathname.replace(/\/+$/, "") || "/";
  const page = Object.keys(ROUTES).find((k) => ROUTES[k] === path) || "home";
  const tab = new URLSearchParams(location.search).get("tab");
  return tab ? `${page}:${tab}` : page;
}

// ----- Tham số trên đường dẫn cho hộp thoại, tab -----
// Ngoài đường dẫn của màn hình, URL còn mang các tham số để mở thẳng một hộp thoại:
//   tab : tab đang chọn của màn hình (VD ?tab=PENDING_APPROVAL)
//   mo  : hộp thoại đang mở (VD ?mo=them-moi, ?mo=chi-tiet)
//   ma  : mã bản ghi của hộp thoại (VD ?ma=HD-2026-0069, ?ma=KH0001)
//   muc : tab bên trong hộp thoại (VD hồ sơ thiết bị ?muc=giay-to)
//   hd  : hộp thoại con mở bên trong hộp thoại (VD ?hd=dat-coc)
// Các tham số này chỉ đổi bằng replaceState (không thêm lịch sử), nên nút Quay lại vẫn về màn hình trước.

export function getUrlParam(name) {
  return new URLSearchParams(window.location.search).get(name);
}

// patch: { ten: giá trị } — giá trị null / "" thì xoá tham số đó
export function setUrlParams(patch) {
  const sp = new URLSearchParams(window.location.search);
  for (const [k, v] of Object.entries(patch)) {
    if (v === null || v === undefined || v === "") sp.delete(k);
    else sp.set(k, String(v));
  }
  const qs = sp.toString();
  const url = window.location.pathname + (qs ? `?${qs}` : "");
  if (url !== window.location.pathname + window.location.search) window.history.replaceState(null, "", url);
}

// Chuyển sang màn hình khác và mở sẵn hộp thoại ở màn đó.
// VD goTo(onNavigate, "rent-contract", { mo: "chi-tiet", ma: "HD-2026-0050" }) → mở chi tiết hợp đồng.
// onNavigate đổi đường dẫn (pushState) trước, sau đó ghi thêm tham số; trang mới đọc tham số khi vẽ lần đầu.
export function goTo(onNavigate, key, params) {
  onNavigate(key);
  setUrlParams(params || {});
}

// Đóng hộp thoại: xoá các tham số của hộp thoại, giữ lại tab của màn hình
export function clearUrlModal() {
  setUrlParams({ mo: null, ma: null, muc: null, hd: null });
}

// Tên trên URL của các thao tác trong menu ba chấm (mã thao tác trong code → chữ tiếng Việt không dấu)
export const ACTION_SLUGS = {
  rentals: "lich-su-thue",
  activate: "mo-lai-giao-dich",
  stop: "ngung-giao-dich",
  reset: "cap-lai-mat-khau",
  lock: "khoa-tai-khoan",
  unlock: "mo-khoa-tai-khoan",
  price: "lich-su-gia",
  view: "xem-ho-so",
  status: "cap-nhat-trang-thai",
};
export const actionSlug = (key) => ACTION_SLUGS[key] || key;
