type SiteHeaderProps = {
  active: 'events' | 'sources';
  example?: boolean;
};

export default function SiteHeader({ active, example = false }: SiteHeaderProps) {
  const events = example ? '#events' : '/';
  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="site-header">
        <div className="mast">
          <a className="brand" href={events} aria-label="Library Loop home">
            <svg viewBox="0 0 50 44" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <path d="M3 9c9-1 15 1 22 7 7-6 13-8 22-7v27c-8-1-15 0-22 5-7-5-14-6-22-5Z" fill="#155548"/>
  <path d="M8 4c8 1 13 4 17 9 4-5 9-8 17-9v26c-7 0-13 3-17 7-4-4-10-7-17-7Z" fill="#fff" stroke="#155548" stroke-width="2.4" stroke-linejoin="round"/>
  <path d="M25 13v23" stroke="#155548" stroke-width="2.4"/>
  <path d="M32 6c2-1 4-2 7-2.6V23l-3.5-2.5L32 26Z" fill="#c34628"/>
</svg>
            Library Loop
          </a>
          <span className="area">Family events near 60457</span>
          <nav aria-label="Primary">
            <a href={events} aria-current={active === 'events' ? 'page' : undefined}>Events</a>
            <a href={example ? '#sources' : '/sources'} aria-current={active === 'sources' ? 'page' : undefined}>Sources</a>
          </nav>
        </div>
      </header>
    </>
  );
}
