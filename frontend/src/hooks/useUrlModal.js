import { useState } from "react";
import { clearUrlModal, getUrlParam, setUrlParams } from "../utils/routes";

// Hộp thoại gắn với đường dẫn:
//  - open(item): mở hộp thoại, ghi ?mo=<slug>&ma=<mã của item> lên URL
//  - close(): đóng hộp thoại, xoá tham số trên URL
//  - Vào trang bằng link có ?mo=<slug>&ma=<mã> thì tự mở lại hộp thoại,
//    ngay khi danh sách items tải xong để tìm đúng bản ghi.
// Tuỳ chọn:
//  items  : danh sách để tìm bản ghi theo mã (không cần nếu hộp thoại không gắn bản ghi)
//  keyOf  : (item) → mã ghi lên URL (VD số hợp đồng, mã khách hàng)
//  toValue: (item) → giá trị lưu trong state (mặc định chính item; VD chỉ lưu id)
//  canOpen: (item) → bản ghi này có được mở hộp thoại không (mở bằng link mà bản ghi không hợp lệ thì bỏ qua)
export default function useUrlModal(slug, { items, keyOf, toValue, canOpen } = {}) {
  const openedByUrl = getUrlParam("mo") === slug;
  // Hộp thoại không gắn bản ghi (VD Đổi mật khẩu): mở bằng link thì mở ngay
  const [value, setValue] = useState(() => (openedByUrl && !keyOf ? (toValue ? toValue(null) : true) : null));
  // Hộp thoại gắn bản ghi: nhớ mã trên link, chờ danh sách tải xong rồi mới mở
  const [waitingKey, setWaitingKey] = useState(() => (openedByUrl && keyOf ? getUrlParam("ma") || "" : null));

  if (waitingKey !== null && items && items.length > 0) {
    const found = items.find((it) => String(keyOf(it)) === waitingKey);
    setWaitingKey(null);
    if (found && (!canOpen || canOpen(found))) setValue(toValue ? toValue(found) : found);
    else clearUrlModal(); // mã không còn tồn tại hoặc không mở được thì bỏ tham số
  }

  const open = (item) => {
    setWaitingKey(null);
    setValue(toValue ? toValue(item) : item ?? true);
    setUrlParams({ mo: slug, ma: keyOf && item ? keyOf(item) : null, muc: null, hd: null });
  };

  const close = () => {
    setValue(null);
    clearUrlModal();
  };

  return [value, open, close];
}
