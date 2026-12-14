import { useEffect, useMemo, useRef, useState } from "react";
import "../catalog/CatalogPage.css";
import "./Rent.css";
import { api } from "../../api/client";
import useApiData from "../../hooks/useApiData";
import EquipmentThumb from "../../components/common/EquipmentThumb";
import FormModal from "../../components/common/FormModal";
import { CUSTOMER_EMPTY, CUSTOMER_FIELDS } from "../catalog/customerFields";
import { daysInclusive, formatDate, formatMoney, normalizeText, todayISO } from "../../utils/format";
import { dateError } from "../../utils/dateLimits";
import DateInput from "../../components/common/DateInput";
import MoneyInput from "../../components/common/MoneyInput";
import CustomerSearch from "./CustomerSearch";

// Chữ vừa gõ ở ô tìm khách → điền sẵn vào form thêm: toàn chữ số thì là MST / CCCD, còn lại là tên.
// Bỏ mã khách gõ kèm ở đầu (VD "KH09 – Công ty…" → "Công ty…") vì mã do hệ thống tự sinh.
const prefillCustomer = (raw) => {
  const text = (raw || "").replace(/^KH\d+\s*[-–—:]\s*/i, "").trim();
  if (!text) return CUSTOMER_EMPTY;
  return /^[\d-]+$/.test(text) ? { ...CUSTOMER_EMPTY, id_number: text } : { ...CUSTOMER_EMPTY, name: text };
};

// Tính tiền giống backend (utils/calc.js): VAT trên (tiền thuê − chiết khấu + vận chuyển)
function calcTotals(lines, transportFee, discountRate, vatRate) {
  const subtotal = lines.reduce((s, l) => s + l.amount, 0);
  const discount = Math.round((subtotal * discountRate) / 100);
  const vat = Math.round(((subtotal - discount + transportFee) * vatRate) / 100);
  return { subtotal, discount, vat, total: subtotal - discount + transportFee + vat };
}

const num = (v) => (v === "" || v === null || v === undefined ? 0 : Number(v));
// Ô số: bỏ số 0 thừa ở đầu khi gõ ("05" → "5", "0" gõ thêm 8 → "8"; vẫn giữ "0.5")
const noLeadingZero = (v) => String(v).replace(/^0+(?=\d)/, "");
// Bấm vào ô đang là 0 thì chọn sẵn cả ô, gõ số mới sẽ thay luôn số 0
const selectOnFocus = (e) => e.target.select();

// Form lập / sửa hợp đồng thuê.
// contract: hợp đồng đang sửa (null khi lập mới); onCancel(); onSaved(message)
// preset: { code, from, to } – lập mới từ Tra cứu lịch trống: chọn sẵn máy có mã code và khoảng ngày from–to
function ContractForm({ contract, preset, onCancel, onSaved }) {
  const isEdit = Boolean(contract);
  const isoDate = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : null);
  const presetFrom = isoDate(preset?.from);
  const presetTo = isoDate(preset?.to);
  const [form, setForm] = useState(() => ({
    customer_id: contract ? String(contract.customer_id) : "",
    delivery_address: contract?.delivery_address || "",
    start_date: contract?.start_date?.slice(0, 10) || presetFrom || todayISO(),
    end_date: contract?.end_date?.slice(0, 10) || presetTo || presetFrom || todayISO(),
    pricing_type: contract?.pricing_type || "DAY",
    transport_fee: contract ? String(contract.transport_fee) : "0",
    discount_rate: contract ? String(contract.discount_rate) : "0",
    vat_rate: contract ? String(contract.vat_rate) : "10",
    note: contract?.note || "",
  }));
  // Máy đã chọn: { [equipment_id]: số giờ dự kiến (chỉ dùng khi thuê theo giờ) }
  const [selected, setSelected] = useState(() =>
    Object.fromEntries((contract?.items || []).map((i) => [i.equipment_id, String(i.planned_duration)])),
  );
  const [machines, setMachines] = useState([]);
  const [machineError, setMachineError] = useState("");
  const [keyword, setKeyword] = useState("");
  const [onlyFree, setOnlyFree] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const { data: customers, reload: reloadCustomers } = useApiData("/customers", []);
  const [addingCustomer, setAddingCustomer] = useState(null); // giá trị điền sẵn khi mở form thêm khách mới (null = đang đóng)
  const [customerNotice, setCustomerNotice] = useState("");

  // Khách mới chưa có trong danh mục: thêm ngay tại đây, thêm xong tự chọn vào hợp đồng
  const addCustomer = async (values) => {
    try {
      const r = await api.post("/customers", values);
      reloadCustomers(); // tải lại danh sách để khách mới hiện trong ô chọn
      setForm((f) => ({ ...f, customer_id: String(r.id) }));
      setCustomerNotice(`${r.message} Đã chọn vào hợp đồng.`);
      setAddingCustomer(null);
      return null;
    } catch (err) {
      return err; // kèm err.field để form tô đỏ ô bị trùng
    }
  };

  const datesValid =
    form.start_date &&
    form.end_date &&
    form.end_date >= form.start_date &&
    !dateError(form.start_date) &&
    !dateError(form.end_date);
  const days = datesValid ? daysInclusive(form.start_date, form.end_date) : 0;

  // Tải danh sách máy kèm lịch trống mỗi khi đổi ngày thuê
  useEffect(() => {
    if (!datesValid) return;
    let active = true;
    api
      .get(
        `/equipments/availability?from=${form.start_date}&to=${form.end_date}&excludeContractId=${contract?.id || 0}`,
      )
      .then((rows) => {
        if (!active) return;
        setMachines(rows);
        setMachineError("");
      })
      .catch((err) => active && setMachineError(err.message));
    return () => {
      active = false;
    };
  }, [form.start_date, form.end_date, datesValid, contract?.id]);

  // Chọn sẵn máy được truyền từ Tra cứu lịch trống, sau khi tải xong danh sách máy (làm một lần)
  const presetApplied = useRef(false);
  useEffect(() => {
    if (presetApplied.current || !preset?.code || machines.length === 0) return;
    presetApplied.current = true;
    const m = machines.find((x) => x.code === preset.code);
    if (m) setSelected((prev) => (prev[m.id] !== undefined ? prev : { ...prev, [m.id]: "8" }));
  }, [machines, preset?.code]);

  const set = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const toggle = (m) => {
    setSelected((prev) => {
      const next = { ...prev };
      if (next[m.id] !== undefined) delete next[m.id];
      else next[m.id] = "8";
      return next;
    });
  };

  // Các dòng máy đã chọn kèm đơn giá, số lượng thời gian và thành tiền
  const lines = useMemo(
    () =>
      Object.keys(selected)
        .map((id) => machines.find((m) => m.id === Number(id)))
        .filter(Boolean)
        .map((m) => {
          const unit = form.pricing_type === "DAY" ? m.daily_rate : m.hourly_rate;
          const duration = form.pricing_type === "DAY" ? days : num(selected[m.id]);
          return { ...m, unit, duration, amount: Math.round((unit || 0) * duration) };
        }),
    [selected, machines, form.pricing_type, days],
  );

  const totals = calcTotals(lines, num(form.transport_fee), num(form.discount_rate), num(form.vat_rate));

  const visibleMachines = machines.filter((m) => {
    if (selected[m.id] !== undefined) return true;
    if (onlyFree && m.availability !== "FREE") return false;
    const kw = normalizeText(keyword.trim());
    return !kw || normalizeText(`${m.code} ${m.name} ${m.model} ${m.category_name} ${m.brand_name}`).includes(kw);
  });

  const customer = customers.find((c) => String(c.id) === form.customer_id);

  const save = async (submit) => {
    if (!form.customer_id) return setError("Vui lòng chọn khách hàng.");
    if (!form.delivery_address.trim()) return setError("Vui lòng nhập địa điểm nhận máy.");
    const dateMsg = dateError(form.start_date, "Ngày bắt đầu") || dateError(form.end_date, "Ngày kết thúc");
    if (dateMsg) return setError(dateMsg);
    if (!datesValid) return setError("Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.");
    if (form.start_date < todayISO()) return setError("Ngày bắt đầu không được ở trong quá khứ.");
    if (form.pricing_type === "HOUR" && daysInclusive(form.start_date, form.end_date) > 2)
      return setError("Thuê theo giờ chỉ áp dụng cho thời gian ngắn (trong ngày hoặc tối đa 2 ngày). Thuê dài hơn hãy chọn tính theo ngày.");
    if (lines.length === 0) return setError("Vui lòng chọn ít nhất một thiết bị.");
    const busy = lines.find((l) => l.availability !== "FREE");
    if (busy) return setError(`Máy ${busy.code} không còn trống trong thời gian này, hãy bỏ chọn.`);

    const body = {
      ...form,
      submit,
      items: lines.map((l) => ({ equipment_id: l.id, planned_duration: l.duration })),
    };
    setSaving(true);
    setError("");
    try {
      const r = isEdit ? await api.put(`/contracts/${contract.id}`, body) : await api.post("/contracts", body);
      onSaved(r.message);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <div className="catalog">
      <div className="page-heading">
        <div>
          <h1>{isEdit ? `Sửa hợp đồng ${contract.contract_no}` : "Lập hợp đồng thuê"}</h1>
        </div>
        <button className="btn btn-secondary" onClick={onCancel}>
          ‹ Quay lại danh sách
        </button>
      </div>

      {contract?.status === "REJECTED" && contract.reject_reason && (
        <div className="alert alert-danger">
          <strong>Lý do bị từ chối:</strong> {contract.reject_reason}
        </div>
      )}

      <div className="contract-form">
        <div>
          {/* Khách hàng và địa điểm nhận máy */}
          <section className="panel">
            <header className="panel-header">
              <h2>1. Khách hàng và địa điểm nhận máy</h2>
            </header>
            <div className="panel-body">
              <div className="form-grid">
                <div className="form-field form-field-full">
                  <label htmlFor="cf-customer">
                    Khách hàng <span className="required-mark">*</span>
                  </label>
                  <CustomerSearch
                    id="cf-customer"
                    customers={customers}
                    value={form.customer_id}
                    onChange={(id) => {
                      setForm((prev) => ({ ...prev, customer_id: id }));
                      setCustomerNotice("");
                    }}
                    onAddNew={(text) => setAddingCustomer(prefillCustomer(text))}
                  />
                  {customerNotice && <small className="form-hint text-success">{customerNotice}</small>}
                  {customer && (
                    <small className="form-hint">
                      {customer.customer_type === "COMPANY" ? "MST" : "CCCD"} {customer.id_number} · ĐT {customer.phone}
                      {customer.customer_type === "COMPANY" ? ` · Đại diện: ${customer.representative}` : ""}
                    </small>
                  )}
                </div>
                <div className="form-field form-field-full">
                  <label htmlFor="cf-address">
                    Địa điểm nhận máy <span className="required-mark">*</span>
                  </label>
                  <input
                    id="cf-address"
                    value={form.delivery_address}
                    onChange={set("delivery_address")}
                    maxLength={255}
                    placeholder="Nơi giao máy cho khách, VD: Số 34 Láng Hạ, Phường Láng, TP Hà Nội"
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="cf-start">
                    Ngày bắt đầu <span className="required-mark">*</span>
                  </label>
                  <DateInput
                    id="cf-start"
                    value={form.start_date}
                    min={todayISO()}
                    onChange={(v) => setForm((f) => ({ ...f, start_date: v }))}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="cf-end">
                    Ngày kết thúc <span className="required-mark">*</span>
                  </label>
                  <DateInput
                    id="cf-end"
                    value={form.end_date}
                    min={form.start_date}
                    onChange={(v) => setForm((f) => ({ ...f, end_date: v }))}
                  />
                  <small className="form-hint">
                    {datesValid ? `Thời gian thuê: ${days} ngày` : "Ngày kết thúc phải sau ngày bắt đầu"}
                  </small>
                </div>
                <div className="form-field form-field-full">
                  <label htmlFor="cf-note">Ghi chú</label>
                  <textarea id="cf-note" rows={2} value={form.note} onChange={set("note")} />
                </div>
              </div>
            </div>
          </section>

          {/* Chọn thiết bị */}
          <section className="panel">
            <header className="panel-header">
              <h2>2. Thiết bị thuê ({lines.length})</h2>
              <div className="pricing-toggle" role="group" aria-label="Hình thức tính giá">
                {[
                  ["DAY", "Tính theo ngày"],
                  ["HOUR", "Tính theo giờ"],
                ].map(([v, label]) => (
                  <button
                    key={v}
                    type="button"
                    className={form.pricing_type === v ? "active" : ""}
                    onClick={() => setForm((p) => ({ ...p, pricing_type: v }))}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </header>
            <div className="panel-body">
              {/* Quy ước: mỗi hợp đồng chỉ một cách tính giá cho tất cả máy */}
              <p className="form-hint pricing-rule">
                Mọi máy trong hợp đồng tính chung một cách ({form.pricing_type === "DAY" ? "theo ngày" : "theo giờ"}). Khách vừa thuê
                máy theo ngày vừa thuê máy theo giờ thì lập 2 hợp đồng riêng.{" "}
                {form.pricing_type === "DAY"
                  ? "Theo ngày: mỗi ngày được chạy 8 giờ (1 ca), vượt thì tính phí vượt giờ."
                  : "Theo giờ: chỉ cho thuê ngắn hạn (trong ngày hoặc tối đa 2 ngày), nhập số giờ dự kiến từng máy (tối thiểu 4 giờ); dùng cả ngày thì thuê theo ngày rẻ hơn."}
              </p>
              {lines.length > 0 && (
                <div className="table-wrapper" style={{ marginBottom: 14 }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Máy</th>
                        <th className="align-right">Đơn giá</th>
                        <th className="align-right">{form.pricing_type === "DAY" ? "Số ngày" : "Số giờ dự kiến"}</th>
                        <th className="align-right">Thành tiền</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {lines.map((l) => (
                        <tr key={l.id}>
                          <td>
                            <span className="cell-main">
                              {l.code} – {l.name}
                            </span>
                            {l.availability !== "FREE" && (
                              <span className="danger-text">Không còn trống trong thời gian này</span>
                            )}
                          </td>
                          <td className="align-right">
                            {formatMoney(l.unit)}/{form.pricing_type === "DAY" ? "ngày" : "giờ"}
                          </td>
                          <td className="align-right">
                            {form.pricing_type === "DAY" ? (
                              days
                            ) : (
                              <input
                                className="duration-input"
                                type="number"
                                min="4"
                                step="0.5"
                                value={selected[l.id]}
                                onChange={(e) => setSelected((p) => ({ ...p, [l.id]: noLeadingZero(e.target.value) }))}
                                onFocus={selectOnFocus}
                                aria-label={`Số giờ thuê máy ${l.code}`}
                              />
                            )}
                          </td>
                          <td className="align-right">
                            <strong>{formatMoney(l.amount)}</strong>
                          </td>
                          <td>
                            <button className="text-action danger" onClick={() => toggle(l)}>
                              Bỏ
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="toolbar" style={{ padding: "0 0 10px", border: "none" }}>
                <label className="search-box">
                  <input
                    type="search"
                    placeholder="Tìm máy theo mã, tên, loại…"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                  />
                </label>
                <label className="form-check">
                  <input type="checkbox" checked={onlyFree} onChange={(e) => setOnlyFree(e.target.checked)} />
                  <span>Chỉ hiện máy trống</span>
                </label>
              </div>

              {machineError && <div className="modal-error">{machineError}</div>}
              {!datesValid ? (
                <p className="text-muted">Chọn ngày thuê hợp lệ để xem máy còn trống.</p>
              ) : (
                <div className="picker-list">
                  {visibleMachines.length === 0 && <p className="table-message">Không có máy phù hợp.</p>}
                  {visibleMachines.map((m) => {
                    const checked = selected[m.id] !== undefined;
                    const disabled = !checked && m.availability !== "FREE";
                    return (
                      <label
                        key={m.id}
                        className={`picker-item ${checked ? "selected" : ""} ${disabled ? "disabled" : ""}`}
                      >
                        <input type="checkbox" checked={checked} disabled={disabled} onChange={() => toggle(m)} />
                        <EquipmentThumb src={m.image_url} size={40} />
                        <span>
                          <span className="cell-main">
                            {m.code} – {m.name}
                          </span>
                          <span className="cell-sub">
                            {m.category_name} · {m.brand_name}
                            {m.warehouse_name ? ` · ${m.warehouse_name}` : ""}
                            {m.availability === "BUSY" &&
                              ` · Bận: ${m.conflicts.map((c) => `${c.contract_no} (${formatDate(c.start_date)}–${formatDate(c.end_date)})`).join(", ")}`}
                            {m.availability === "NO_PRICE" && " · Chưa có giá thuê"}
                            {m.availability === "INACTIVE" && " · Ngừng hoạt động"}
                          </span>
                        </span>
                        <span className="picker-price">
                          {m.daily_rate ? (
                            <>
                              <strong>{formatMoney(m.daily_rate)}</strong>/ngày
                              <span className="cell-sub">{formatMoney(m.hourly_rate)}/giờ</span>
                            </>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Tổng tiền */}
        <aside className="panel form-sticky">
          <header className="panel-header">
            <h2>3. Giá trị hợp đồng</h2>
          </header>
          <div className="panel-body">
            <table className="summary-table">
              <tbody>
                <tr>
                  <td>Tiền thuê ({lines.length} máy)</td>
                  <td>{formatMoney(totals.subtotal)}</td>
                </tr>
                <tr>
                  <td>
                    <span className="summary-inline">
                      Chiết khấu
                      <input
                        type="number"
                        min="0"
                        max="50"
                        step="0.5"
                        value={form.discount_rate}
                        onChange={(e) => setForm((p) => ({ ...p, discount_rate: noLeadingZero(e.target.value) }))}
                        onFocus={selectOnFocus}
                        aria-label="Chiết khấu (%)"
                      />
                      %
                    </span>
                  </td>
                  <td>− {formatMoney(totals.discount)}</td>
                </tr>
                <tr>
                  <td>
                    <span className="summary-inline">
                      Vận chuyển
                      <MoneyInput
                        className="wide"
                        value={form.transport_fee}
                        onChange={(v) => setForm((prev) => ({ ...prev, transport_fee: v }))}
                        onFocus={selectOnFocus}
                        aria-label="Phí vận chuyển"
                      />
                    </span>
                  </td>
                  <td>{formatMoney(num(form.transport_fee))}</td>
                </tr>
                <tr>
                  <td>
                    <span className="summary-inline">
                      VAT
                      <input
                        type="number"
                        min="0"
                        max="20"
                        value={form.vat_rate}
                        onChange={(e) => setForm((p) => ({ ...p, vat_rate: noLeadingZero(e.target.value) }))}
                        onFocus={selectOnFocus}
                        aria-label="Thuế VAT (%)"
                      />
                      %
                    </span>
                  </td>
                  <td>{formatMoney(totals.vat)}</td>
                </tr>
                <tr className="total">
                  <td>Tổng cộng</td>
                  <td>{formatMoney(totals.total)}</td>
                </tr>
              </tbody>
            </table>

            {error && (
              <div className="modal-error" style={{ marginTop: 12 }}>
                {error}
              </div>
            )}

            <div className="form-buttons">
              <button className="btn btn-primary" disabled={saving} onClick={() => save(true)}>
                {saving ? "Đang lưu…" : "Lưu và gửi duyệt"}
              </button>
              <button className="btn btn-secondary" disabled={saving} onClick={() => save(false)}>
                Lưu nháp
              </button>
            </div>
            <p className="calc-note">Sau khi được Quản lý duyệt, khách có 3 ngày để đặt cọc trước khi bàn giao máy.</p>
          </div>
        </aside>
      </div>

      {addingCustomer && (
        <FormModal
          title="Thêm khách hàng mới"
          subtitle="Mã khách hàng được tạo tự động. Thêm xong khách được chọn luôn vào hợp đồng."
          fields={CUSTOMER_FIELDS}
          initialValues={addingCustomer}
          submitLabel="Thêm và chọn"
          onSubmit={addCustomer}
          onClose={() => setAddingCustomer(null)}
        />
      )}
    </div>
  );
}

export default ContractForm;
