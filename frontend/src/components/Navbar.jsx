import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useShop } from '../context/useShop';
import { useTheme } from '../context/ThemeContext';
import CartIcon from './CartIcon';
import LanguagePicker from './LanguagePicker';
import { TranslateTree } from '../context/LanguageProvider';
import { addMySearchHistory, deleteMySearchHistory, fetchMySearchHistory } from '../services/api';

function Navbar() {
  const { cartCount, user } = useShop();
  const { theme, themeMode, setThemeMode } = useTheme();
  const nextThemeMode = themeMode === 'system' ? 'light' : themeMode === 'light' ? 'dark' : 'system';
  const [query, setQuery] = useState('');
  const [searchHistory, setSearchHistory] = useState({ userId: null, items: [] });
  const [searchFocused, setSearchFocused] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const userId = user?.id;
  const visibleSearchHistory = searchHistory.userId === userId ? searchHistory.items : [];

  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    const refreshHistory = () => fetchMySearchHistory()
      .then((items) => { if (active) setSearchHistory({ userId, items }); })
      .catch(() => { if (active) setSearchHistory({ userId, items: [] }); });
    refreshHistory();
    window.addEventListener('phonekh-search-history-changed', refreshHistory);
    return () => {
      active = false;
      window.removeEventListener('phonekh-search-history-changed', refreshHistory);
    };
  }, [userId]);

  const runSearch = async (event, value = query) => {
    event.preventDefault();
    const keyword = value.trim();
    if (!keyword) return;
    if (user) {
      try {
        const items = await addMySearchHistory(keyword);
        setSearchHistory({ userId, items });
      } catch {
        // Search remains available if history storage fails.
      }
    }
    setSearchFocused(false);
    navigate(`/search?q=${encodeURIComponent(keyword)}`);
  };

  const removeHistory = async (event, id) => {
    event.preventDefault();
    event.stopPropagation();
    try {
      const items = await deleteMySearchHistory(id);
      setSearchHistory({ userId, items });
      window.dispatchEvent(new Event('phonekh-search-history-changed'));
    } catch {
      // Keep the existing list visible if deletion fails.
    }
  };

  return (
    <TranslateTree><>
      <div className="topline">ដឹកជញ្ជូនឥតគិតថ្លៃ សម្រាប់ការកុម្ម៉ង់លើស $300 <span>•</span> សេវាបម្រើ 7 ថ្ងៃក្នុងមួយសប្ដាហ៍</div>
      <header className="site-header">
        <Link className="brand" to="/" aria-label="PHONE KH homepage">
          <span className="brand-mark"><img src="/phonekh-favicon.jpg" alt="" /></span>
          <span>PHONE<span className="brand-accent">KH</span><small>TECH FOR EVERYONE</small></span>
        </Link>
        <nav className="primary-nav" aria-label="Main navigation">
          <NavLink to="/" end className={({ isActive }) => isActive ? 'active' : ''}>ទំព័រដើម</NavLink>
          <NavLink to="/products?category=all" className={() => ['/products', '/phones', '/chargers'].includes(pathname) ? 'active' : ''}>ផលិតផល</NavLink>
          <NavLink to="/about" className={({ isActive }) => isActive ? 'active' : ''}>អំពីយើង</NavLink>
          <NavLink to="/contact" className={({ isActive }) => isActive ? 'active' : ''}>ទំនាក់ទំនង</NavLink>
        </nav>
        <form className="search-box" onSubmit={runSearch}>
          <input
            aria-label="ស្វែងរកផលិតផល"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onFocus={() => {
              setSearchFocused(true);
              if (user) fetchMySearchHistory().then((items) => setSearchHistory({ userId, items })).catch(() => {});
            }}
            onBlur={() => window.setTimeout(() => setSearchFocused(false), 150)}
            placeholder="ស្វែងរក"
          />
          <button className="search-submit" type="submit" aria-label="ស្វែងរក">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d="m15.5 15.5 5 5" />
            </svg>
          </button>
          {(query || (searchFocused && visibleSearchHistory.length > 0)) && (
            <div className="search-suggestions">
              {query && <button type="submit">ស្វែងរក “{query}”</button>}
              {searchFocused && !query && visibleSearchHistory.length > 0 && <div className="search-history-list">
                <small>ប្រវត្តិស្វែងរក</small>
                {visibleSearchHistory.map((item) => <div className="search-history-item" key={item._id}>
                  <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={(event) => runSearch(event, item.query)}>⌕ {item.query}</button>
                  <button type="button" aria-label={`លុប ${item.query}`} onMouseDown={(event) => event.preventDefault()} onClick={(event) => removeHistory(event, item._id)}>×</button>
                </div>)}
              </div>}
            </div>
          )}
        </form>
        <div className="header-actions">
          <LanguagePicker />
          <details className="theme-picker">
            <summary aria-label="កំណត់របៀបបង្ហាញ" title="ចុចដើម្បីប្តូររបៀបបង្ហាញ" onClick={(event) => { event.preventDefault(); setThemeMode(nextThemeMode); }}>
              {themeMode === 'system' ? (
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M8 21h8m-4-4v4" /></svg>
              ) : theme === 'dark' ? (
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20.5 15.5A8.5 8.5 0 0 1 8.5 3.5a8.6 8.6 0 1 0 12 12Z" /></svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></svg>
              )}
            </summary>
            <div className="theme-menu" role="group" aria-label="របៀបបង្ហាញ">
              <button type="button" className={themeMode === 'light' ? 'active' : ''} aria-pressed={themeMode === 'light'} onClick={() => { setThemeMode('light'); document.activeElement?.closest('details')?.removeAttribute('open'); }}>
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></svg>
                <span>ភ្លឺ</span>{themeMode === 'light' && <b aria-hidden="true">✓</b>}
              </button>
              <button type="button" className={themeMode === 'dark' ? 'active' : ''} aria-pressed={themeMode === 'dark'} onClick={() => { setThemeMode('dark'); document.activeElement?.closest('details')?.removeAttribute('open'); }}>
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20.5 15.5A8.5 8.5 0 0 1 8.5 3.5a8.6 8.6 0 1 0 12 12Z" /></svg>
                <span>ងងឹត</span>{themeMode === 'dark' && <b aria-hidden="true">✓</b>}
              </button>
              <button type="button" className={themeMode === 'system' ? 'active' : ''} aria-pressed={themeMode === 'system'} onClick={() => { setThemeMode('system'); document.activeElement?.closest('details')?.removeAttribute('open'); }}>
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M8 21h8m-4-4v4" /></svg>
                <span>តាមប្រព័ន្ធ</span>{themeMode === 'system' && <b aria-hidden="true">✓</b>}
              </button>
            </div>
          </details>
          <Link className={`icon-link account-link ${user ? 'has-account' : ''}`} to={user ? '/account' : '/login'} aria-label={user ? `គណនី ${user.name}` : 'ចូលគណនី'}>
            <span className={`header-action-icon account-avatar-icon ${user?.profileImage ? 'has-profile-image' : ''}`} aria-hidden="true">
              {user?.profileImage
                ? <img src={user.profileImage} alt="" />
                : <svg viewBox="0 0 24 24" fill="none">
                  <path d="M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z" />
                </svg>}
            </span>
            <span className="header-action-copy account-action-copy"><small>គណនី</small><b>{user ? user.name : 'ចូលគណនី'}</b></span>
          </Link>
          <Link className="icon-link cart-link" to="/cart" aria-label={`កន្ត្រក ${cartCount} មុខ`}>
            <span className="header-action-icon" aria-hidden="true">
              <CartIcon />
              {cartCount > 0 && <i>{cartCount}</i>}
            </span>
          </Link>
        </div>
      </header>
    </></TranslateTree>
  );
}

export default Navbar;
