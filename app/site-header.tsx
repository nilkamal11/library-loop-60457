type SiteHeaderProps = {
  active: 'events' | 'sources';
  radius?: string;
  example?: boolean;
};

export default function SiteHeader({ active, radius, example = false }: SiteHeaderProps) {
  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="site-header">
        <a className="brand" href={example ? '#events' : '/'} aria-label="Library Loop home">
          <span aria-hidden="true">LL</span><strong>Library Loop</strong>
        </a>
        <nav className="primary-nav" aria-label="Primary">
          <a className={`nav-link ${active === 'events' ? 'active' : ''}`} href={example ? '#events' : '/'} aria-current={active === 'events' ? 'page' : undefined}>Events</a>
          <a className={`nav-link ${active === 'sources' ? 'active' : ''}`} href={example ? '#sources' : '/sources'} aria-current={active === 'sources' ? 'page' : undefined}>{example ? 'Source report' : 'Sources & tech'}</a>
        </nav>
        <div className="location"><span aria-hidden="true">●</span><span className="location-label"><span className="location-near">Near </span>60457</span>{radius ? <b>within {radius} miles</b> : null}</div>
      </header>
    </>
  );
}
