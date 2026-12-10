import { useCallback, useEffect, useState } from "react";
import "./MainLayout.css";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";
import Footer from "../components/Footer";
import HomePage from "../pages/HomePage";
import ComingSoonPage from "../pages/ComingSoonPage";
import NoPermissionPage from "../pages/NoPermissionPage";
import CustomerPage from "../pages/catalog/CustomerPage";
import WarehousePage from "../pages/catalog/WarehousePage";
import CategoryPage from "../pages/catalog/CategoryPage";
import BrandPage from "../pages/catalog/BrandPage";
import EmployeePage from "../pages/users/EmployeePage";
import AccountPage from "../pages/users/AccountPage";
import EquipmentPage from "../pages/equipment/EquipmentPage";
import PricePage from "../pages/equipment/PricePage";
import AvailabilityPage from "../pages/equipment/AvailabilityPage";
import ContractPage from "../pages/rent/ContractPage";
import ApprovePage from "../pages/rent/ApprovePage";
import HandoverPage from "../pages/rent/HandoverPage";
import ReturnPage from "../pages/rent/ReturnPage";
import EquipmentStatusReport from "../pages/reports/EquipmentStatusReport";
import RevenueReport from "../pages/reports/RevenueReport";
import UtilizationReport from "../pages/reports/UtilizationReport";
import ContractReport from "../pages/reports/ContractReport";
import DebtReport from "../pages/reports/DebtReport";
import { canOpen, findMenu } from "../data/menu";
import { keyToUrl, urlToKey } from "../utils/routes";

// Khai báo trang nào ứng với mục menu nào.
// Làm xong màn nào thì import vào và thêm một dòng ở đây.
const PAGES = {
  home: HomePage,
  "category-customer": CustomerPage,
  "category-warehouse": WarehousePage,
  "category-type": CategoryPage,
  "category-brand": BrandPage,
  "user-account": AccountPage,
  "user-employee": EmployeePage,
  "equipment-profile": EquipmentPage,
  "equipment-price": PricePage,
  "equipment-schedule": AvailabilityPage,
  "rent-contract": ContractPage,
  "rent-approve": ApprovePage,
  "rent-handover": HandoverPage,
  "rent-return": ReturnPage,
  "report-equipment": EquipmentStatusReport,
  "report-revenue": RevenueReport,
  "report-utilization": UtilizationReport,
  "report-contract": ContractReport,
  "report-debt": DebtReport,
};

// Khung chính sau khi đăng nhập: menu trái + thanh đầu trang + nội dung + bản quyền
function MainLayout({
  user,
  onLogout,
  onChangePassword,
  onUserChange,
  notifications,
  onReadNotification,
  onReadAllNotifications,
}) {
  // Màn hình đang mở lấy từ đường dẫn trên thanh địa chỉ (VD /cho-thue/hop-dong),
  // nên mở bằng link hoặc tải lại trang (F5) vẫn vào đúng màn hình đó.
  const [activeMenu, setActiveMenuState] = useState(() => urlToKey());
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Đổi màn hình thì đổi luôn đường dẫn, để nút Quay lại của trình duyệt dùng được
  const setActiveMenu = useCallback((key) => {
    setActiveMenuState(key);
    const url = keyToUrl(key);
    if (url !== window.location.pathname + window.location.search) window.history.pushState(null, "", url);
  }, []);

  useEffect(() => {
    // Vào bằng "/" hoặc đường dẫn lạ thì sửa lại thành đường dẫn chuẩn của màn hình (VD /tong-quan),
    // giữ nguyên các tham số mở hộp thoại (?mo=…&ma=…)
    const path = keyToUrl(urlToKey().split(":")[0]);
    if (path !== window.location.pathname) window.history.replaceState(null, "", path + window.location.search);
    const onPopState = () => setActiveMenuState(urlToKey());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Mở trang không có quyền (VD: bấm thông báo dẫn tới trang của Quản lý) thì báo không có quyền
  // activeMenu có thể kèm tham số: "rent-contract:PENDING_APPROVAL" → trang rent-contract, mở sẵn tab Chờ duyệt
  const [pageKey, navParam] = activeMenu.split(":");
  const Page = !canOpen(pageKey, user.role) ? NoPermissionPage : PAGES[pageKey] || ComingSoonPage;

  // Tiêu đề tab trình duyệt theo màn hình đang mở, VD "Hợp đồng thuê – Comacpro"
  useEffect(() => {
    const { parent, child } = findMenu(pageKey);
    document.title = `${(child || parent).label} – Comacpro`;
  }, [pageKey]);

  return (
    <div className={`dashboard ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
      <Sidebar
        activeMenu={pageKey}
        onSelect={setActiveMenu}
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed(!sidebarCollapsed)}
        role={user.role}
      />

      <main className="dashboard-main">
        <Header
          user={user}
          onLogout={onLogout}
          onChangePassword={onChangePassword}
          onUserChange={onUserChange}
          onNavigate={setActiveMenu}
          notifications={notifications}
          onReadNotification={onReadNotification}
          onReadAllNotifications={onReadAllNotifications}
        />

        <section className="dashboard-content">
          {/* key: đổi trang thì vẽ lại từ đầu, không giữ trạng thái của trang trước */}
          <Page key={activeMenu} activeMenu={pageKey} navParam={navParam} onNavigate={setActiveMenu} user={user} />
        </section>

        <Footer />
      </main>
    </div>
  );
}

export default MainLayout;
