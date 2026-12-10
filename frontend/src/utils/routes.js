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
