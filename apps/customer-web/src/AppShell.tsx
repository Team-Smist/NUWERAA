import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { roles, type Role } from './roleConfig';
type Props = {
  route: { role: Role; page: string };
  details: (typeof roles)[Role];
  page: { slug: string; label: string };
  menuOpen: boolean;
  setMenuOpen: Dispatch<SetStateAction<boolean>>;
  navigate: (role: Role, slug?: string) => void;
  isDashboard: boolean;
  children: ReactNode;
};
export function AppShell({
  route,
  details,
  page,
  menuOpen,
  setMenuOpen,
  navigate,
  isDashboard,
  children,
}: Props) {
  return (
    <div className={'app-shell role-' + route.role}>
      <aside
        className={'sidebar ' + (menuOpen ? 'sidebar-open' : '')}
        aria-label={details.label + ' navigation'}
      >
        <div className="brand">
          <div className="brand-mark">N</div>
          <div>
            <strong>NUWERAA</strong>
            <small>{details.label.toUpperCase()} WORKSPACE</small>
          </div>
        </div>
        <div className="scope-label">
          {route.role === 'admin'
            ? 'Assigned scope · 3 Units'
            : route.role === 'team-leader'
              ? 'ASSIGNED TEAM'
              : route.role === 'member'
                ? 'MY AUTHORIZED SCOPE'
                : 'ORGANIZATION-WIDE SCOPE'}{' '}
          <span>Preview data · not authenticated</span>
        </div>
        <nav className="nav-list">
          {details.navigation.map((item) => (
            <a
              key={item.slug}
              href={'#/preview/' + route.role + '/' + item.slug}
              onClick={() => setMenuOpen(false)}
              aria-current={page.slug === item.slug ? 'page' : undefined}
            >
              {item.label}
            </a>
          ))}
        </nav>
        <div className="sidebar-footer">
          TEAM SMIST · UI IMPLEMENTATION
          <br />
          Sample data only · No live permissions
        </div>
      </aside>
      {menuOpen && (
        <button
          type="button"
          className="mobile-scrim"
          onClick={() => setMenuOpen(false)}
          aria-label="Close navigation"
        />
      )}
      <main className="workspace">
        <header className="topbar">
          <button
            type="button"
            className="menu-toggle"
            onClick={() => setMenuOpen((x) => !x)}
            aria-label="Toggle navigation"
          >
            ☰
          </button>
          <div className="breadcrumbs">
            NUWERAA / {details.label} / {page.label}
          </div>
          <div className="preview-nav">
            <a href="#/welcome">Back to onboarding</a>
            {(Object.keys(roles) as Role[]).map((r) => (
              <a
                key={r}
                className={r === route.role ? 'preview-active' : ''}
                href={'#/preview/' + r + '/0'}
              >
                {roles[r].label}
              </a>
            ))}
          </div>
          <p className="topbar-demo-notice">
            Frontend demonstration · backend integration and verification pending.
          </p>
        </header>
        <div className="main-content">
          <div className="page-heading">
            <div className="page-heading-title">
              <div className="eyebrow">ROLE-SCOPED PREVIEW · MOCK DATA</div>
              <h1>{page.label}</h1>
              <p>{isDashboard ? details.subtitle : null}</p>
            </div>
            <div className="heading-actions">
              {route.page !== 'ai-explanation' &&
                !(route.role === 'admin' && route.page === '14') &&
                !(route.role === 'member' && route.page === '10') && (
                  <button
                    type="button"
                    className="secondary-action ai-entry-action"
                    onClick={() =>
                      navigate(
                        route.role,
                        route.role === 'admin'
                          ? '14'
                          : route.role === 'member'
                            ? '10'
                            : 'ai-explanation',
                      )
                    }
                  >
                    AI Insights
                  </button>
                )}
              {route.role === 'team-leader' && route.page === '6' && (
                <button
                  className="secondary-action"
                  onClick={() => navigate('team-leader', 'transfer-request')}
                >
                  Request Transfer
                </button>
              )}
              {route.role === 'admin' && route.page === '12' && (
                <button
                  className="secondary-action"
                  onClick={() => navigate('admin', 'transfer-review')}
                >
                  Review Transfer
                </button>
              )}
              {route.role === 'member' && route.page === '4' && (
                <button
                  className="secondary-action"
                  onClick={() => navigate('member', 'member-comment')}
                >
                  Add Comment
                </button>
              )}
              {route.role === 'member' && route.page === '1' && (
                <button
                  className="secondary-action"
                  onClick={() => navigate('member', 'member-kpi-context')}
                >
                  Add KPI Context
                </button>
              )}
              {((route.role === 'admin' && route.page === '11') ||
                (route.role === 'super-admin' && route.page === '11')) && (
                <button
                  className="secondary-action"
                  onClick={() => navigate(route.role, 'root-category')}
                >
                  Manage Categories
                </button>
              )}
              {route.role === 'super-admin' && route.page === '4' && (
                <button
                  className="secondary-action"
                  onClick={() => navigate('super-admin', 'kpi-definition')}
                >
                  Define KPI
                </button>
              )}
              {route.role === 'admin' &&
                ['1', '6', '7', '8', '9'].includes(route.page) && (
                  <button
                    className="secondary-action"
                    onClick={() =>
                      navigate(
                        'admin',
                        (
                          {
                            '1': 'scope-detail',
                            '6': 'target-edit',
                            '7': 'source-config',
                            '8': 'mapping-config',
                            '9': 'quality-config',
                          } as Record<string, string>
                        )[route.page],
                      )
                    }
                  >
                    {
                      (
                        {
                          '1': 'Scope details',
                          '6': 'Edit assignment target',
                          '7': 'Configure source',
                          '8': 'Configure mapping',
                          '9': 'Quality rules',
                        } as Record<string, string>
                      )[route.page]
                    }
                  </button>
                )}
              {route.role === 'member' && route.page === '2' && (
                <button
                  className="secondary-action"
                  onClick={() => navigate('member', 'alert-detail')}
                >
                  View alert detail
                </button>
              )}
              {route.role === 'team-leader' && route.page === '4' && (
                <button
                  className="secondary-action"
                  onClick={() => navigate('team-leader', 'alert-detail')}
                >
                  View alert detail
                </button>
              )}
              {route.role === 'team-leader' && route.page === '5' && (
                <button
                  className="secondary-action"
                  onClick={() => navigate('team-leader', 'followup')}
                >
                  Follow-up detail
                </button>
              )}
              {route.role === 'admin' && route.page === '2' && (
                <button
                  className="secondary-action"
                  onClick={() => navigate('admin', 'team-create')}
                >
                  Create Team
                </button>
              )}
              {route.role === 'admin' && route.page === '4' && (
                <button
                  className="secondary-action"
                  onClick={() => navigate('admin', 'user-invite')}
                >
                  Invite User
                </button>
              )}
              {route.role === 'member' && route.page === '1' && (
                <button
                  className="secondary-action"
                  onClick={() => navigate('member', 'kpi-detail')}
                >
                  Open KPI detail
                </button>
              )}
              {route.role === 'member' && route.page === '4' && (
                <button
                  className="secondary-action"
                  onClick={() => navigate('member', 'evidence-upload')}
                >
                  Upload evidence
                </button>
              )}
              {route.role === 'team-leader' && route.page === '3' && (
                <button
                  className="secondary-action"
                  onClick={() => navigate('team-leader', 'activity-create')}
                >
                  Create activity
                </button>
              )}
              {route.role === 'team-leader' && route.page === '5' && (
                <button
                  className="secondary-action"
                  onClick={() => navigate('team-leader', 'investigate')}
                >
                  Open investigation
                </button>
              )}
              {route.role === 'admin' && isDashboard && (
                <button
                  type="button"
                  className="primary-action"
                  onClick={() => navigate('admin', '2')}
                >
                  Manage teams
                </button>
              )}
              <div id="role-page-actions" className="role-page-actions" />
            </div>
          </div>
          {children}
          <p className="demo-note">
            Design implementation preview only. Role switching does not grant access. The
            backend must enforce Role + Scope + Permission, tenant isolation and MFA.
          </p>
        </div>
      </main>
    </div>
  );
}
