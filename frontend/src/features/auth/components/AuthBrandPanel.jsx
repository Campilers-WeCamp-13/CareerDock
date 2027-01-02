const steps = [
  { title: 'Organise', description: 'Keep every opportunity in one place.' },
  { title: 'Track', description: 'Know the current status of each application.' },
  { title: 'Move Forward', description: 'Stay focused on your next career step.' },
]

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
        <p className="auth-brand-eyebrow">One place for your career journey</p>
        <h2>Make every application move you closer.</h2>
        <p className="auth-brand-description">
          Bring your job applications together in one calm, organized workspace.
          Keep track of where you applied, what comes next, and how each
          opportunity is progressing.
        </p>

        <ol className="auth-brand-steps">
          {steps.map(({ title, description }, index) => (
            <li key={title}>
              <span className="auth-brand-step-number" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              <div>
                <strong>{title}</strong>
                <p>{description}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <p className="auth-brand-footer">
        CareerDock · Your career workspace
      </p>
    </aside>
  );
}