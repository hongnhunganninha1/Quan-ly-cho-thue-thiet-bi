import { useCallback, useMemo, useState } from "react";
import "../catalog/CatalogPage.css";
import "./Rent.css";
import { api } from "../../api/client";
import useApiData from "../../hooks/useApiData";
import Toast from "../../components/common/Toast";
import { PlusIcon, SearchIcon } from "../../components/common/Icons";
import PagerFooter, { PageSizeSelect } from "../../components/common/Pager";
import usePager from "../../hooks/usePager";
import ContractForm from "./ContractForm";
import ContractDetailModal from "./ContractDetailModal";
import ContractTable from "./ContractTable";
import PrintPreview from "../../components/common/PrintPreview";
import { contractDoc } from "../../utils/printDocs";
import { normalizeText } from "../../utils/format";
import { clearUrlModal, getUrlParam, setUrlParams } from "../../utils/routes";

// Nhóm trạng thái hiển thị thành các tab
const CONTRACT_TABS = [
  { key: "ALL", label: "Tất cả", statuses: null },
  { key: "DRAFT", label: "Nháp / bị từ chối", statuses: ["DRAFT", "REJECTED"] },
  { key: "PENDING_APPROVAL", label: "Chờ duyệt", statuses: ["PENDING_APPROVAL"] },
  { key: "APPROVED", label: "Đã duyệt", statuses: ["APPROVED"] },
  { key: "ACTIVE", label: "Đang thuê", statuses: ["ACTIVE"] },
  { key: "COMPLETED", label: "Chờ quyết toán", statuses: ["COMPLETED"] },
  { key: "SETTLED", label: "Đã quyết toán", statuses: ["SETTLED"] },
  { key: "CANCELLED", label: "Đã huỷ", statuses: ["CANCELLED"] },
];

// Màn Quản lý hợp đồng: danh sách, lập / sửa hợp đồng, xem hồ sơ và xử lý theo trạng thái
// navParam: tab mở sẵn khi đi từ nơi khác tới (VD từ Tổng quan / thông báo nhắc duyệt → "PENDING_APPROVAL")
function ContractPage({ user, navParam }) {
  const { data: rows, error, loading, reload } = useApiData("/contracts", []);
  const [tab, setTab] = useState(CONTRACT_TABS.some((t) => t.key === navParam) ? navParam : "ALL");
  const [keyword, setKeyword] = useState("");
  // Mở bằng link ?mo=lap-hop-dong thì vào thẳng form lập hợp đồng
  // Đi từ Tra cứu lịch trống (?mo=lap-hop-dong&ma=<mã máy>&tu=<ngày>&den=<ngày>) thì chọn sẵn máy và khoảng ngày
  const [mode, setModeState] = useState(() =>
    getUrlParam("mo") === "lap-hop-dong"
      ? { view: "form", preset: { code: getUrlParam("ma"), from: getUrlParam("tu"), to: getUrlParam("den") } }
      : { view: "list" },
  ); // list | form (kèm contract khi sửa)
  const [openId, setOpenId] = useState(null);
  const [preview, setPreview] = useState(null); // bản in hợp đồng đang xem trước
  const [toast, setToast] = useState(null);
  const closeToast = useCallback(() => setToast(null), []);

  // ----- Đường dẫn: ?tab=<tab>, ?mo=lap-hop-dong, ?mo=chi-tiet&ma=<số HĐ>&hd=<thao tác>, ?mo=in-hop-dong&ma=<số HĐ> -----
  const changeTab = (key) => {
    setTab(key);
    setUrlParams({ tab: key === "ALL" ? null : key });
  };
  const setMode = (m) => {
    setModeState(m);
    setUrlParams({ mo: m.view === "form" && !m.contract ? "lap-hop-dong" : null, ma: null, hd: null, tu: null, den: null });
  };
  const contractNo = (cid) => rows.find((r) => r.id === cid)?.contract_no || cid;
  const openDetail = (cid) => {
    setOpenId(cid);
    setUrlParams({ mo: "chi-tiet", ma: contractNo(cid), hd: null });
  };
  const closeDetail = () => {
    setOpenId(null);
    clearUrlModal();
  };
  const openPrint = (cid) => {
    setPreview(() => () => contractDoc(cid));
    setUrlParams({ mo: "in-hop-dong", ma: contractNo(cid) });
  };
  const closePrint = () => {
    setPreview(null);
    clearUrlModal();
  };
  // Link ?mo=chi-tiet / ?mo=in-hop-dong: chờ tải xong danh sách rồi mở đúng hợp đồng (làm một lần)
  const [urlPending, setUrlPending] = useState(() => ["chi-tiet", "in-hop-dong"].includes(getUrlParam("mo")));
  if (urlPending && !loading && rows.length > 0) {
    setUrlPending(false);
    const row = rows.find((r) => r.contract_no === getUrlParam("ma"));
    if (!row) clearUrlModal();
    else if (getUrlParam("mo") === "chi-tiet") setOpenId(row.id);
    else setPreview(() => () => contractDoc(row.id));
  }

  const counts = useMemo(() => {
    const result = {};
    for (const t of CONTRACT_TABS) result[t.key] = t.statuses ? rows.filter((r) => t.statuses.includes(r.status)).length : rows.length;
    return result;
  }, [rows]);

  const filtered = useMemo(() => {
    const statuses = CONTRACT_TABS.find((t) => t.key === tab).statuses;
    const kw = normalizeText(keyword.trim());
    return rows.filter(
      (r) =>
        (!statuses || statuses.includes(r.status)) &&
        (!kw || normalizeText(`${r.contract_no} ${r.customer_name} ${r.delivery_address} ${r.equipment_codes}`).includes(kw))
    );
  }, [rows, tab, keyword]);

  const pager = usePager(filtered, `${tab}|${keyword}`); // đổi tab / từ khoá thì về trang 1

  const changed = (message) => {
    setToast({ type: "success", message });
    reload();
  };

  // Mở form sửa: lấy đủ chi tiết hợp đồng
  const editContract = async (c) => {
    setOpenId(null);
    setUrlParams({ mo: null, ma: null, hd: null });
    try {
      setMode({ view: "form", contract: c.items ? c : await api.get(`/contracts/${c.id}`) });
    } catch (err) {
      setToast({ type: "error", message: err.message });
    }
  };

  if (mode.view === "form") {
    return (
      <>
        <ContractForm
          contract={mode.contract || null}
          preset={mode.contract ? null : mode.preset}
          onCancel={() => setMode({ view: "list" })}
          onSaved={(message) => {
            setMode({ view: "list" });
            changed(message);
          }}
        />
        <Toast toast={toast} onClose={closeToast} />
      </>
    );
  }

  return (
    <div className="catalog">
      <div className="page-heading">
        <div>
          <h1>Hợp đồng thuê</h1>
        </div>
        <button className="btn btn-accent btn-icon" onClick={() => setMode({ view: "form" })}>
          <PlusIcon /> Lập hợp đồng
        </button>
      </div>

      {/* Tab trạng thái nằm ngoài khung danh sách, ngay dưới tiêu đề trang */}
      <div className="status-tabs">
        {CONTRACT_TABS.map((t) => (
          <button
            key={t.key}
            className={`status-tab ${tab === t.key ? "active" : ""}`}
            onClick={() => changeTab(t.key)}
          >
            {t.label}
            <span className="count">{counts[t.key]}</span>
          </button>
        ))}
      </div>

      <section className="catalog-card">
        <div className="toolbar">
          <label className="search-box">
            <SearchIcon />
            <input
              type="search"
              placeholder="Tìm theo số hợp đồng, khách hàng, địa điểm nhận máy, mã máy…"
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value);
              }}
            />
          </label>
          <PageSizeSelect pager={pager} />
        </div>

        {error ? (
          <p className="table-message table-error">{error}</p>
        ) : (
          <ContractTable
            rows={pager.pageRows}
            onOpen={openDetail}
            onPrint={openPrint}
            emptyText={loading ? "Đang tải dữ liệu…" : "Không có hợp đồng nào."}
          />
        )}

        {!error && <PagerFooter pager={pager} />}
      </section>

      {openId && (
        <ContractDetailModal id={openId} user={user} onClose={closeDetail} onChanged={changed} onEdit={editContract} />
      )}
      {preview && <PrintPreview load={preview} onClose={closePrint} />}
      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}

export default ContractPage;
