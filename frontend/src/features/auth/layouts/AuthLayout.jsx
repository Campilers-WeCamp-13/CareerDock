import { Outlet } from 'react-router-dom';
import AuthBrandPanel from '../components/AuthBrandPanel';
import ThemeSwitch from '../../../shared/layouts/ThemeSwitch';
import '../styles/auth.css';

export default function AuthLayout() {
  return (
    <main className="auth-layout">
      <AuthBrandPanel />

      <section className="auth-content">
        <div className="auth-theme-switch">
          <ThemeSwitch variant="icon" />
        </div>

        <div className="auth-form-container">
          <Outlet />
        </div>
      </section>
    </main>
  );
}