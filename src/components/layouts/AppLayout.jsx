import { Outlet } from "react-router-dom";
import Sidebar from "./Sidebar";
import "./AppLayout.css";

function AppLayout({ user, mobileMenuOpen, onCloseMobileMenu }) {
  return (
    <div className="ec-app-shell">
      <Sidebar
        user={user}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={onCloseMobileMenu}
      />
      <div className="ec-app-content">
        <Outlet />
      </div>
    </div>
  );
}

export default AppLayout;