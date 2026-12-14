export default function AuthBrandPanel() {
  return (
    <aside className="auth-brand-panel">
      <div className="auth-brand">
        <img
          src="/logo-mark.png"
          alt=""
          className="auth-brand-logo"
        />
        <span>CareerDock</span>
      </div>

      <div className="auth-brand-content">
        <h2>Your career journey starts here.</h2>

        <p>
          Track your applications. Stay organized.
          Land your next opportunity.
        </p>
      </div>

      <p className="auth-brand-footer">
        Build your future, one application at a time.
      </p>
    </aside>
  );
}