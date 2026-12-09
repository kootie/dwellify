import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowUpRight, Bath, BedDouble, Bookmark, Building2, CalendarDays, Download, Heart, Home, House, LayoutDashboard, LogOut, MapPin, Pencil, Plus, Search, Settings, ShieldCheck, SlidersHorizontal, Trash2, Users, X } from "lucide-react";
import "./styles.css";

const formatKES = (amount) => `KES ${new Intl.NumberFormat("en-KE").format(amount)}`;
const today = () => new Date().toISOString().slice(0, 10);

async function api(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: options.body ? { "Content-Type": "application/json" } : {},
  });
  if (!/^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type") || "")) {
    throw new Error(`The API returned an unexpected response (${response.status}). Check the server deployment.`);
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Something went wrong.");
  return result;
}

function App() {
  const [activeTab, setActiveTab] = useState("Explore");
  const [user, setUser] = useState(null);
  const [properties, setProperties] = useState([]);
  const [myProperties, setMyProperties] = useState([]);
  const [saved, setSaved] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [incoming, setIncoming] = useState([]);
  const [admin, setAdmin] = useState(null);
  const [adminSection, setAdminSection] = useState("Overview");
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({ beds: "Any", maxPrice: "Any" });
  const [showFilters, setShowFilters] = useState(false);
  const [selected, setSelected] = useState(null);
  const [listing, setListing] = useState(null);
  const [auth, setAuth] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installHelp, setInstallHelp] = useState(false);
  const [installed, setInstalled] = useState(() => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true);
  const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  async function refresh(account = user) {
    const publicProperties = await api("/properties");
    setProperties(publicProperties);
    if (account) {
      const [own, favorites, requests, incomingRequests] = await Promise.all([api("/my/properties"), api("/saved"), api("/bookings"), api("/landlord/bookings")]);
      setMyProperties(own); setSaved(favorites); setBookings(requests); setIncoming(incomingRequests);
      if (account.role === "admin") setAdmin(await api("/admin/data"));
      else setAdmin(null);
    } else {
      setMyProperties([]); setSaved([]); setBookings([]); setIncoming([]); setAdmin(null);
    }
  }

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const account = await api("/me");
        if (!active) return;
        setUser(account);
        await refresh(account);
      } catch (problem) { if (active) setError(`Unable to connect to Dwelify: ${problem.message}`); }
      finally { if (active) setLoading(false); }
    }
    load();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const updateOnline = async () => {
      setOnline(navigator.onLine);
      if (navigator.onLine) {
        try {
          const account = await api("/me");
          setUser(account);
          await refresh(account);
          setError("");
        } catch { setError("Unable to reconnect. Please refresh the page."); }
      }
    };
    const beforeInstall = (event) => { event.preventDefault(); setInstallPrompt(event); };
    const onInstalled = () => { setInstalled(true); setInstallPrompt(null); setInstallHelp(false); };
    window.addEventListener("online", updateOnline); window.addEventListener("offline", updateOnline);
    window.addEventListener("beforeinstallprompt", beforeInstall); window.addEventListener("appinstalled", onInstalled);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(console.error);
    return () => {
      window.removeEventListener("online", updateOnline); window.removeEventListener("offline", updateOnline);
      window.removeEventListener("beforeinstallprompt", beforeInstall); window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function action(operation, success) {
    setBusy(true); setError(""); setNotice("");
    try { await operation(); if (success) setNotice(success); }
    catch (problem) { setError(problem.message || "Unable to connect. Please try again."); }
    finally { setBusy(false); }
  }
  function needUser(callback) { if (!user) { setAuth("login"); return; } callback(); }
  function navigate(tab) { if (tab !== "Explore" && !user) { setAuth("login"); return; } setActiveTab(tab); }
  function toggleSaved(id) {
    needUser(() => action(async () => { await api(`/saved/${id}`, { method: saved.includes(id) ? "DELETE" : "PUT" }); await refresh(); }));
  }
  function deleteProperty(item) {
    if (!window.confirm(`Delete ${item.title}? Associated viewing requests will also be deleted.`)) return;
    action(async () => { await api(`/properties/${item.id}`, { method: "DELETE" }); await refresh(); }, "Listing deleted.");
  }
  async function install() {
    if (!installPrompt) { setInstallHelp(!installHelp); return; }
    await installPrompt.prompt(); setInstallPrompt(null);
  }
  const filtered = properties.filter((item) => `${item.title} ${item.location}`.toLowerCase().includes(search.toLowerCase()) && (filters.beds === "Any" || item.beds >= Number(filters.beds)) && (filters.maxPrice === "Any" || item.price <= Number(filters.maxPrice)));
  const nav = [["Explore", Search], ["Saved", Heart], ["Bookings", CalendarDays], ["Listings", House], ...(user?.role === "admin" ? [["Admin", LayoutDashboard]] : [])];
  const initials = user?.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";

  const cards = (items) => <div className="property-grid">{items.map((item) => <article className="property-card" key={item.id}>
    <div className="property-image-wrap"><img src={item.image} alt={item.title} /><span className="property-tag">{item.tag}</span><button className={saved.includes(item.id) ? "save-button saved" : "save-button"} onClick={() => toggleSaved(item.id)} aria-label={saved.includes(item.id) ? `Remove ${item.title} from saved` : `Save ${item.title}`}><Heart size={18} fill={saved.includes(item.id) ? "currentColor" : "none"} /></button></div>
    <div className="property-info"><div className="property-title-row"><div><h3>{item.title}</h3><p><MapPin size={14} /> {item.location}</p></div><button className="open-button" aria-label={`Open ${item.title}`} onClick={() => setSelected(item)}><ArrowUpRight size={18} /></button></div><div className="property-meta"><div><strong>{item.beds}</strong><span> Beds</span></div><div><strong>{item.baths}</strong><span> Baths</span></div><div><strong>{item.area}</strong></div></div><div className="price"><strong>{formatKES(item.price)}</strong><span>{item.period}</span></div></div>
  </article>)}</div>;
  const empty = (title, text, label, onClick) => <section className="empty-state"><Bookmark size={28} /><h2>{title}</h2><p>{text}</p>{label && <button onClick={onClick}>{label}</button>}</section>;

  return <div className="app-shell">
    <aside className="sidebar"><div className="brand"><img src="/logo.png" alt="" /><span>Dwelify</span></div><nav className="main-nav" aria-label="Main navigation">{nav.map(([label, Icon]) => <button key={label} className={activeTab === label ? "nav-item active" : "nav-item"} aria-current={activeTab === label ? "page" : undefined} onClick={() => navigate(label)}><Icon size={19} /><span>{label}</span>{label === "Saved" && saved.length > 0 && <b className="nav-count">{saved.length}</b>}</button>)}</nav><button className="add-property" onClick={() => needUser(() => setListing({}))}><Plus size={18} /> List a property</button><button className="profile-card" onClick={() => user ? action(async () => { await api("/auth/logout", { method: "POST" }); setUser(null); await refresh(null); setActiveTab("Explore"); }, "Signed out.") : setAuth("login")}><div className="avatar">{initials}</div><div><strong>{user?.name || "Guest"}</strong><span>{user ? "Sign out" : "Sign in"}</span></div>{user && <LogOut size={17} />}</button></aside>
    <main><header className="topbar"><button className="mobile-brand" onClick={() => navigate("Explore")}><img src="/logo.png" alt="" /><span>Dwelify</span></button><div className="location-button"><MapPin size={16} /> Nairobi, Kenya</div><div className="top-actions"><button className="avatar top-avatar" aria-label={user ? "Sign out" : "Sign in"} onClick={() => user ? action(async () => { await api("/auth/logout", { method: "POST" }); setUser(null); await refresh(null); setActiveTab("Explore"); }) : setAuth("login")}>{initials}</button></div></header>
      <div className="content"><section className="welcome"><div><p className="eyebrow">{new Intl.DateTimeFormat("en-KE", { weekday: "long", day: "numeric", month: "long" }).format(new Date())}</p><h1>{activeTab === "Explore" ? "Find your next place." : activeTab}</h1></div><div className="welcome-actions">{!installed && <button className="install-button" onClick={install}><Download size={17} /> Install</button>}{activeTab === "Explore" && <button className="filter-button desktop-filter" onClick={() => setShowFilters(!showFilters)}><SlidersHorizontal size={18} /> Filters</button>}</div></section>
        {!online && <div className="app-message" role="status">You are offline. Changes and requests require a connection.</div>}{error && <div className="app-message error-message" role="alert">{error}<button onClick={() => setError("")} aria-label="Dismiss error"><X size={16} /></button></div>}{notice && <div className="app-message" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss message"><X size={16} /></button></div>}
        {installHelp && <aside className="install-help"><button className="install-help-close" onClick={() => setInstallHelp(false)} aria-label="Close install instructions"><X size={17} /></button><strong>Install Dwelify</strong><p>{isIOS ? "In Safari, tap Share, then Add to Home Screen." : "In Chrome, open the menu and choose Install app or Add to Home screen. Installation requires HTTPS."}</p></aside>}
        {loading ? <p>Loading properties...</p> : activeTab === "Explore" ? <><div className="search-row"><label className="search-box"><Search size={19} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by area or property" aria-label="Search by area or property" /></label><button className="filter-button mobile-filter" onClick={() => setShowFilters(!showFilters)} aria-label="Open filters"><SlidersHorizontal size={18} /></button></div><div className="section-heading"><div><h2>Curated homes</h2><p>{filtered.length} {filtered.length === 1 ? "property" : "properties"}</p></div></div>{filtered.length ? cards(filtered) : empty("No homes found", "Try another search or check back later.")}</> : null}
        {activeTab === "Saved" && (properties.some((item) => saved.includes(item.id)) ? cards(properties.filter((item) => saved.includes(item.id))) : empty("No saved homes yet", "Save a property to find it here.", "Browse properties", () => setActiveTab("Explore")))}
        {activeTab === "Bookings" && (bookings.length ? <div className="admin-panel full-panel"><div className="panel-heading"><div><h2>Your viewing requests</h2></div></div>{bookings.map((item) => <div className="managed-row" key={item.id}><div className="booking-id">#{item.id}</div><div className="managed-name"><strong>{item.property}</strong><span>{item.location}</span></div><span>{item.date}</span><span className="status-badge pending">{item.status}</span><button className="small-button" disabled={busy} onClick={() => { if (window.confirm("Cancel this viewing request?")) action(async () => { await api(`/bookings/${item.id}`, { method: "DELETE" }); await refresh(); }, "Viewing request cancelled."); }}>Cancel</button></div>)}</div> : empty("No viewing requests", "Your viewing requests will appear here.", "Explore homes", () => setActiveTab("Explore")))}
        {activeTab === "Listings" && <section className="admin-page"><div className="admin-toolbar"><div><h2>Your properties</h2><p>{myProperties.length} listings</p></div><button className="primary-action" onClick={() => setListing({})}><Plus size={17} /> Add listing</button></div>{myProperties.length ? <div className="admin-panel full-panel">{myProperties.map((item) => <div className="managed-row property-row" key={item.id}><img src={item.image} alt="" /><div className="managed-name"><strong>{item.title}</strong><span>{item.location}</span></div><span className={item.status === "Published" ? "status-badge live" : "status-badge pending"}>{item.status}</span><strong>{formatKES(item.price)}</strong><div className="table-actions"><button onClick={() => setListing(item)} aria-label={`Edit ${item.title}`}><Pencil size={16} /></button><button onClick={() => deleteProperty(item)} aria-label={`Delete ${item.title}`}><Trash2 size={16} /></button></div></div>)}</div> : empty("No listings yet", "Add a property to get started.")}</section>}
        {activeTab === "Listings" && incoming.length > 0 && <div className="admin-panel full-panel"><div className="panel-heading"><h2>Incoming viewing requests</h2></div>{incoming.map((item) => <div className="managed-row" key={item.id}><div className="booking-id">#{item.id}</div><div className="managed-name"><strong>{item.property}</strong><span>{item.guest}</span></div><span>{item.date}</span><span className="status-badge pending">{item.status}</span>{["Confirmed", "Rejected"].map((status) => <button key={status} className="small-button" disabled={busy || item.status === status} onClick={() => action(async () => { await api(`/landlord/bookings/${item.id}`, { method: "PATCH", body: JSON.stringify({ status }) }); await refresh(); }, status === "Confirmed" ? "Viewing confirmed." : "Viewing declined.")}>{status === "Confirmed" ? "Confirm" : "Decline"}</button>)}</div>)}</div>}
        {activeTab === "Admin" && admin && <section className="admin-page"><div className="admin-tabs" role="tablist" aria-label="Admin sections">{[["Overview", LayoutDashboard], ["Properties", Building2], ["Users", Users], ["Bookings", CalendarDays], ["Moderation", ShieldCheck], ["Settings", Settings]].map(([label, Icon]) => <button key={label} role="tab" aria-selected={adminSection === label} className={adminSection === label ? "active" : ""} onClick={() => setAdminSection(label)}><Icon size={16} /> {label}</button>)}</div>
          {adminSection === "Overview" && <div className="metric-grid"><article><div className="metric-icon"><Building2 size={18} /></div><p>Total listings</p><strong>{admin.properties.length}</strong></article><article><div className="metric-icon"><Users size={18} /></div><p>Active users</p><strong>{admin.users.filter((item) => item.status === "Active").length}</strong></article><article><div className="metric-icon"><CalendarDays size={18} /></div><p>Viewing requests</p><strong>{admin.bookings.length}</strong></article><article><div className="metric-icon"><ShieldCheck size={18} /></div><p>Pending reviews</p><strong>{admin.properties.filter((item) => item.status === "Pending").length}</strong></article></div>}
          {(adminSection === "Properties" || adminSection === "Moderation") && <div className="admin-panel full-panel"><div className="panel-heading"><div><h2>{adminSection === "Properties" ? "All properties" : "Moderation queue"}</h2></div></div>{admin.properties.filter((item) => adminSection === "Properties" || item.status === "Pending").map((item) => <div className="managed-row" key={item.id}><img src={item.image} alt="" /><div className="managed-name"><strong>{item.title}</strong><span>{item.location}</span></div><span className="status-badge pending">{item.status}</span><button className="small-button" disabled={busy} onClick={() => action(async () => { await api(`/admin/properties/${item.id}`, { method: "PATCH", body: JSON.stringify({ status: "Published" }) }); await refresh(); }, "Listing published.")}>Approve</button><button className="small-button" disabled={busy} onClick={() => action(async () => { await api(`/admin/properties/${item.id}`, { method: "PATCH", body: JSON.stringify({ status: "Rejected" }) }); await refresh(); }, "Listing rejected.")}>Reject</button></div>)}</div>}
          {adminSection === "Users" && <div className="admin-panel full-panel"><div className="panel-heading"><h2>Users</h2></div>{admin.users.map((item) => <div className="managed-row" key={item.id}><div className="avatar">{item.name.slice(0, 1).toUpperCase()}</div><div className="managed-name"><strong>{item.name}</strong><span>{item.email}</span></div><span className="role-badge">{item.role}</span><span className="status-badge pending">{item.status}</span><button className="small-button" disabled={busy || item.id === user.id} onClick={() => action(async () => { await api(`/admin/users/${item.id}`, { method: "PATCH", body: JSON.stringify({ status: item.status === "Active" ? "Suspended" : "Active" }) }); await refresh(); }, "Account updated.")}>{item.status === "Active" ? "Suspend" : "Activate"}</button></div>)}</div>}
          {adminSection === "Bookings" && <div className="admin-panel full-panel"><div className="panel-heading"><h2>Viewing requests</h2></div>{admin.bookings.map((item) => <div className="managed-row" key={item.id}><div className="booking-id">#{item.id}</div><div className="managed-name"><strong>{item.property}</strong><span>{item.guest}</span></div><span>{item.date}</span><span className="status-badge pending">{item.status}</span><button className="small-button" disabled={busy} onClick={() => action(async () => { await api(`/admin/bookings/${item.id}`, { method: "PATCH", body: JSON.stringify({ status: "Confirmed" }) }); await refresh(); }, "Viewing confirmed.")}>Confirm</button><button className="small-button" disabled={busy} onClick={() => action(async () => { await api(`/admin/bookings/${item.id}`, { method: "PATCH", body: JSON.stringify({ status: "Rejected" }) }); await refresh(); }, "Viewing declined.")}>Decline</button></div>)}</div>}
          {adminSection === "Settings" && <div className="admin-panel settings-panel"><div className="panel-heading"><h2>Site settings</h2></div><label className="toggle-row"><span><strong>Listing approval</strong><small>Require admin approval before publishing</small></span><input type="checkbox" checked={admin.listingApproval} disabled={busy} onChange={(event) => { const listingApproval = event.target.checked; action(async () => { await api("/admin/settings", { method: "PUT", body: JSON.stringify({ listingApproval }) }); await refresh(); }, "Settings saved."); }} /></label></div>}
        </section>}
      </div></main>
    <nav className="bottom-nav" aria-label="Mobile navigation">{nav.map(([label, Icon]) => <button key={label} className={activeTab === label ? "active" : ""} aria-current={activeTab === label ? "page" : undefined} onClick={() => navigate(label)}><Icon size={20} /><span>{label}</span></button>)}</nav>
    {showFilters && <div className="filter-popover" role="dialog" aria-label="Property filters"><div className="popover-heading"><strong>Filters</strong><button onClick={() => setShowFilters(false)} aria-label="Close filters"><X size={18} /></button></div><label>Minimum bedrooms<select value={filters.beds} onChange={(event) => setFilters({ ...filters, beds: event.target.value })}><option>Any</option><option value="2">2+</option><option value="3">3+</option><option value="4">4+</option></select></label><label>Maximum monthly rent<select value={filters.maxPrice} onChange={(event) => setFilters({ ...filters, maxPrice: event.target.value })}><option>Any</option><option value="100000">KES 100,000</option><option value="150000">KES 150,000</option><option value="250000">KES 250,000</option></select></label><button className="primary-action" onClick={() => setShowFilters(false)}>Show {filtered.length} properties</button></div>}
    {selected && <div className="modal-backdrop" onMouseDown={() => setSelected(null)}><section className="property-modal" role="dialog" aria-modal="true" aria-label={selected.title} onMouseDown={(event) => event.stopPropagation()}><button className="modal-close" onClick={() => setSelected(null)} aria-label="Close property details"><X size={19} /></button><img src={selected.image} alt={selected.title} /><div className="modal-content"><p className="eyebrow">{selected.tag}</p><h2>{selected.title}</h2><p className="modal-location"><MapPin size={15} /> {selected.location}</p><div className="modal-specs"><span><BedDouble size={18} /><strong>{selected.beds}</strong> Beds</span><span><Bath size={18} /><strong>{selected.baths}</strong> Baths</span><span><Home size={18} /><strong>{selected.area}</strong></span></div><div className="price"><strong>{formatKES(selected.price)}</strong><span>{selected.period}</span></div><form className="booking-form" onSubmit={(event) => { event.preventDefault(); const date = new FormData(event.currentTarget).get("date"); needUser(() => action(async () => { await api("/bookings", { method: "POST", body: JSON.stringify({ propertyId: selected.id, date }) }); await refresh(); setSelected(null); setActiveTab("Bookings"); }, "Viewing requested.")); }}><label>Viewing date<input name="date" type="date" min={today()} required /></label><button className="primary-action" disabled={busy}>Request viewing</button></form></div></section></div>}
    {listing && <div className="modal-backdrop" onMouseDown={() => setListing(null)}><section className="listing-modal" role="dialog" aria-modal="true" aria-label={listing.id ? "Edit property" : "Add a property"} onMouseDown={(event) => event.stopPropagation()}><div className="popover-heading"><div><p className="eyebrow">{listing.id ? "Your listing" : "New listing"}</p><h2>{listing.id ? "Edit property" : "List a property"}</h2></div><button onClick={() => setListing(null)} aria-label="Close listing form"><X size={18} /></button></div><form onSubmit={(event) => { event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget)); action(async () => { const result = await api(listing.id ? `/properties/${listing.id}` : "/properties", { method: listing.id ? "PUT" : "POST", body: JSON.stringify(values) }); await refresh(); setListing(null); setActiveTab("Listings"); setNotice(result.status === "Pending" ? "Listing submitted for approval." : "Listing saved."); }); }}><label>Property name<input name="title" required maxLength="120" defaultValue={listing.title} /></label><label>Location<input name="location" required maxLength="160" defaultValue={listing.location} placeholder="Kilimani, Nairobi" /></label><label>Image URL<input name="image" type="url" required defaultValue={listing.image} placeholder="https://..." /></label><div className="form-grid"><label>Monthly rent (KES)<input name="price" type="number" required min="1" defaultValue={listing.price} /></label><label>Area (sqm)<input name="area" type="number" required min="1" defaultValue={listing.area ? parseInt(listing.area, 10) : ""} /></label><label>Beds<input name="beds" type="number" required min="0" defaultValue={listing.beds ?? 2} /></label><label>Baths<input name="baths" type="number" required min="0" defaultValue={listing.baths ?? 2} /></label></div><button className="primary-action" disabled={busy}>{listing.id ? "Save changes" : "Submit listing"}</button></form></section></div>}
    {auth && <div className="modal-backdrop" onMouseDown={() => setAuth(null)}><section className="listing-modal" role="dialog" aria-modal="true" aria-label={auth === "login" ? "Sign in" : "Create account"} onMouseDown={(event) => event.stopPropagation()}><div className="popover-heading"><div><p className="eyebrow">Dwelify account</p><h2>{auth === "login" ? "Welcome back" : "Create account"}</h2></div><button onClick={() => setAuth(null)} aria-label="Close"><X size={18} /></button></div><form onSubmit={(event) => { event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget)); action(async () => { const account = await api(`/auth/${auth === "login" ? "login" : "register"}`, { method: "POST", body: JSON.stringify(values) }); setUser(account); await refresh(account); setAuth(null); }, "Signed in."); }}>{auth === "register" && <label>Name<input name="name" autoComplete="name" required maxLength="100" /></label>}<label>Email<input name="email" type="email" autoComplete="email" required /></label><label>Password<input name="password" type="password" autoComplete={auth === "login" ? "current-password" : "new-password"} required minLength="10" /></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="primary-action" disabled={busy}>{auth === "login" ? "Sign in" : "Create account"}</button><button type="button" className="text-button" onClick={() => { setError(""); setAuth(auth === "login" ? "register" : "login"); }}>{auth === "login" ? "Create an account" : "Already have an account? Sign in"}</button></form></section></div>}
  </div>;
}

createRoot(document.getElementById("root")).render(<React.StrictMode><App /></React.StrictMode>);