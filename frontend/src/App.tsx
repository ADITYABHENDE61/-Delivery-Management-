import { useState, type FormEvent } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api } from './api';
import { useSession } from './store';

function Login() {
  const [email, setEmail] = useState('admin@demo.com');
  const [password, setPassword] = useState('Admin@123');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const setSession = useSession((state) => state.setSession);
  const navigate = useNavigate();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    try { const result = await api.login(email, password); setSession(result.token, result.user); navigate('/'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Sign in failed.'); }
    finally { setBusy(false); }
  }
  return <main className="login-shell">
    <section className="login-story"><Link to="/login" className="brand"><span className="brand-mark">D</span> Dispatch<span>OS</span></Link>
      <div className="story-copy"><span className="eyebrow">DELIVERY OPERATIONS PLATFORM</span><h1>Every order.<br/><em>Under control.</em></h1><p>One clear view for the people who keep a city moving.</p></div>
      <div className="story-foot"><i/> PUNE OPERATIONS · LIVE WORKSPACE</div>
    </section>
    <section className="login-panel"><form className="login-card" onSubmit={submit}>
      <span className="eyebrow">WELCOME BACK</span><h2>Sign in to DispatchOS</h2><p className="muted">Your operations floor is waiting.</p>
      <label>Email address<input autoComplete="username" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required/></label>
      <label>Password<input autoComplete="current-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required/></label>
      {error&&<div role="alert" className="error-banner">{error}</div>}
      <button className="primary wide" disabled={busy}>{busy?'Signing in…':'Sign in'} <span>→</span></button>
      <div className="demo-row"><button type="button" onClick={() => {setEmail('admin@demo.com');setPassword('Admin@123');}}>Admin demo</button><button type="button" onClick={() => {setEmail('rider@demo.com');setPassword('Rider@123');}}>Rider demo</button></div>
      <p className="login-note">Demo accounts are available after the seed script runs.</p>
    </form></section>
  </main>;
}

function Welcome({rider}:{rider:boolean}) { return <section className="welcome-card"><span className="welcome-icon">✦</span><span className="eyebrow">{rider?'RIDER WORKSPACE':'OPERATIONS WORKSPACE'}</span><h1>{rider?'Your route starts here.':'Your delivery network, at a glance.'}</h1><p>The live dashboard and delivery tools are being connected to this secure workspace.</p></section>; }

export default function App() {
  const {token,user,clear}=useSession();
  const location=useLocation(); const navigate=useNavigate();
  const [light,setLight]=useState(false);
  if (!token||!user) return location.pathname==='/login'?<Login/>:<Navigate to="/login" replace/>;
  if (location.pathname==='/login') return <Navigate to="/" replace/>;
  const rider=user.role==='RIDER';
  return <div className={`app-shell ${light?'light':''}`}>
    <aside className="sidebar"><Link to="/" className="brand"><span className="brand-mark">D</span> Dispatch<span>OS</span></Link><span className="side-label">WORKSPACE</span>
      <nav><Link className={location.pathname==='/'?'active':''} to="/">◫ <span>{rider?'My deliveries':'Overview'}</span></Link>{!rider&&<Link className={location.pathname==='/reports'?'active':''} to="/reports">▥ <span>Reports</span></Link>}</nav>
      <div className="sidebar-bottom"><div className="user-badge"><span className="avatar">{user.email[0].toUpperCase()}</span><span><strong>{rider?'Delivery Rider':'Operations Admin'}</strong><small>{user.email}</small></span><button aria-label="Sign out" onClick={() => {clear();navigate('/login');}}>↗</button></div><div className="side-version">DISPATCHOS <span>v1.0</span></div></div>
    </aside>
    <main className="main-area"><header className="topbar"><div className="crumb">Workspace <span>/</span> <b>{rider?'My deliveries':'Live operations'}</b></div><div className="top-actions"><span className="live-pill"><i/> CONNECTED</span><button className="icon-button" aria-label="Toggle light theme" onClick={() => setLight((value)=>!value)}>◐</button></div></header>
      <Routes><Route path="/" element={<div className="page-content"><Welcome rider={rider}/></div>}/><Route path="/reports" element={rider?<Navigate to="/" replace/>:<div className="page-content"><Welcome rider={false}/></div>}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes>
    </main>
  </div>;
}
