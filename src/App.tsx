import { useEffect, useState } from "react";
import { Search, Menu, X, Clock3, Eye, ChevronRight, Newspaper, LayoutDashboard, LogOut, Plus, Image as ImageIcon, Trash2, Edit3, TrendingUp } from "lucide-react";

const API = (import.meta as any).env.VITE_API_URL || "";
const categories = ["उत्तराखंड","देश","राजनीति","रोजगार","शिक्षा","व्यापार","खेल","मनोरंजन"];
type News = {id:string;title:string;slug:string;excerpt:string;content?:string;category_name:string;cover_image:string;author:string;views:number;published_at:string;status?:string;featured?:number};
async function request(path:string, options:RequestInit = {}) {
  const res = await fetch(`${API}${path}`,options);
  const data = await res.json().catch(()=>({}));
  if (!res.ok) throw new Error(data.error || "कुछ गड़बड़ हुई");
  return data;
}
function dateText(v:string) { return v ? new Date(v).toLocaleString("hi-IN",{dateStyle:"medium",timeStyle:"short"}) : "अभी-अभी"; }
function Header({onAdmin}:{onAdmin:()=>void}) {
  const [open,setOpen] = useState(false);
  return <><div className="topline"><div className="wrap topline-inner"><span>आम आदमी की आवाज</span><span>{new Date().toLocaleDateString("hi-IN",{dateStyle:"full"})}</span></div></div>
  <header className="header"><div className="wrap head-inner"><a className="brand" href="#"><span className="brand-mark">VANI</span><span className="brand-news">NEWS</span><small>आम आदमी की आवाज</small></a><div className="head-tag">सच के साथ, जनता के पास</div><button className="admin-link" onClick={onAdmin}> <LayoutDashboard size={17}/> Admin Login</button><button className="mobile-menu" onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</button></div>
  <nav className={`nav ${open?"show":""}`}><div className="wrap nav-inner"><a href="#">होम</a>{categories.map(c=><a key={c} href={`#${c}`}>{c}</a>)}<a href="#about">हमारे बारे में</a></div></nav></header></>;
}
function App() {
  const [news,setNews] = useState<News[]>([]);
  const [selected,setSelected] = useState<News|null>(null);
  const [query,setQuery] = useState("");
  const [loading,setLoading] = useState(true);
  const [admin,setAdmin] = useState(false);
  const [token,setToken] = useState(localStorage.getItem("vani_token") || "");
  const [error,setError] = useState("");
  const load = async () => { setLoading(true); try { setNews(await request(`/api/news?limit=40${query?`&q=${encodeURIComponent(query)}`:""}`)); } catch(e:any) { setError(e.message); } finally { setLoading(false); } };
  useEffect(()=>{load();},[]);
  const openStory = async (n:News) => { try { setSelected(await request(`/api/news/${n.slug}`)); window.scrollTo(0,0); } catch(e:any) { setError(e.message); } };
  return <><Header onAdmin={()=>setAdmin(true)}/><main className="wrap">
    <div className="breaking"><b>ब्रेकिंग न्यूज़</b><span>VANI NEWS पर पढ़ें उत्तराखंड और देश की प्रमुख खबरें</span><span className="live-dot">LIVE</span></div>
    {selected ? <article className="story"><button className="back" onClick={()=>setSelected(null)}>← सभी खबरें</button><div className="category">{selected.category_name}</div><h1>{selected.title}</h1><div className="meta">{selected.author}　•　<Clock3 size={14}/> {dateText(selected.published_at)}　•　<Eye size={14}/> {selected.views} व्यूज</div>{selected.cover_image&&<img className="story-cover" src={selected.cover_image} alt={selected.title}/>}<p className="excerpt">{selected.excerpt}</p><div className="story-content">{(selected.content||"").split(/\n+/).map((p,i)=><p key={i}>{p}</p>)}</div></article> :
    <>
      <section className="hero-title"><div><span className="eyebrow">LATEST UPDATES</span><h1>ताज़ा खबरें</h1><p>हर खबर पर नज़र, जनता की आवाज़ बुलंद</p></div><form className="search" onSubmit={e=>{e.preventDefault();load();}}><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="खबर खोजें..."/><button><Search size={18}/></button></form></section>
      <section className="news-grid">{loading?<p>खबरें लोड हो रही हैं...</p>:news.length===0?<div className="empty"><Newspaper size={38}/><h3>अभी कोई खबर प्रकाशित नहीं है</h3><p>Admin Panel से पहली खबर प्रकाशित करें।</p></div>:news.map((n,i)=><article className={`news-card ${i===0?"lead":""}`} key={n.id} onClick={()=>openStory(n)}><div className="thumb">{n.cover_image?<img src={n.cover_image} alt=""/>:<div className="placeholder"><Newspaper size={34}/><b>VANI NEWS</b></div>}{!!n.featured&&<span className="featured">प्रमुख खबर</span>}</div><div className="card-body"><span className="category">{n.category_name}</span><h2>{n.title}</h2><p>{n.excerpt}</p><div className="meta"><span>{dateText(n.published_at)}</span><span><Eye size={14}/> {n.views}</span></div><span className="read-more">पूरी खबर पढ़ें <ChevronRight size={15}/></span></div></article>)}</section>
    </>}
    <section className="newsletter" id="about"><div><span className="eyebrow">VANI NEWS</span><h2>आम आदमी की आवाज</h2><p>उत्तराखंड की संस्कृति, जनसमस्याओं और जनहित की खबरों के लिए आपका अपना मंच।</p></div><div className="newsletter-mark">VANI<br/><b>NEWS</b></div></section>
  </main><footer><div className="wrap footer-inner"><b>VANI NEWS</b><span>© {new Date().getFullYear()} VANI NEWS. सर्वाधिकार सुरक्षित।</span><button onClick={()=>setAdmin(true)}>Admin</button></div></footer>
  {admin&&<AdminModal token={token} setToken={t=>{setToken(t);localStorage.setItem("vani_token",t);}} close={()=>setAdmin(false)} onChanged={load}/>}
  {error&&<div className="toast" onClick={()=>setError("")}>{error}　×</div>}</>;
}
function AdminModal({token,setToken,close,onChanged}:{token:string;setToken:(t:string)=>void;close:()=>void;onChanged:()=>void}) {
  const [user,setUser] = useState(""); const [pass,setPass] = useState("");
  const [rows,setRows] = useState<News[]>([]); const [stats,setStats] = useState<any>(null);
  const [form,setForm] = useState({title:"",excerpt:"",content:"",category_name:"उत्तराखंड",cover_image:"",status:"published",featured:false});
  const [busy,setBusy] = useState(false); const [msg,setMsg] = useState("");
  const auth = {Authorization:`Bearer ${token}`};
  const refresh = async()=>{try{setRows(await request("/api/admin/news",{headers:auth}));setStats(await request("/api/admin/analytics",{headers:auth}));}catch(e:any){setMsg(e.message);}};
  useEffect(()=>{if(token)refresh();},[token]);
  const login = async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);try{const d=await request("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username:user,password:pass})});setToken(d.token);setMsg("लॉगिन सफल");}catch(e:any){setMsg(e.message);}finally{setBusy(false);}};
  const publish = async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);try{await request("/api/admin/news",{method:"POST",headers:{...auth,"Content-Type":"application/json"},body:JSON.stringify(form)});setForm({title:"",excerpt:"",content:"",category_name:"उत्तराखंड",cover_image:"",status:"published",featured:false});setMsg("खबर सेव हो गई");await refresh();onChanged();}catch(e:any){setMsg(e.message);}finally{setBusy(false);}};
  const upload = async(file?:File)=>{if(!file)return;const fd=new FormData();fd.append("file",file);try{const d=await request("/api/admin/upload",{method:"POST",headers:auth,body:fd});setForm(f=>({...f,cover_image:d.url}));setMsg("फोटो अपलोड हो गई");}catch(e:any){setMsg(e.message);}};
  const del = async(id:string)=>{if(!confirm("क्या आप यह खबर हटाना चाहते हैं?"))return;try{await request(`/api/admin/news/${id}`,{method:"DELETE",headers:auth});refresh();onChanged();}catch(e:any){setMsg(e.message);}};
  return <div className="overlay"><div className="admin-panel"><div className="admin-head"><div><span className="eyebrow">VANI NEWS CMS</span><h2>Admin Dashboard</h2></div><button onClick={close}><X/></button></div>
  {!token?<form className="login-form" onSubmit={login}><h3>एडमिन लॉगिन</h3><label>यूजरनेम<input value={user} onChange={e=>setUser(e.target.value)} required/></label><label>पासवर्ड<input type="password" value={pass} onChange={e=>setPass(e.target.value)} required/></label><button className="primary" disabled={busy}>लॉगिन करें</button></form>:
  <><div className="stats">{[["कुल खबरें",stats?.totalNews??"—"],["प्रकाशित",stats?.published??"—"],["कुल Views",stats?.totalViews??"—"],["आज के Views",stats?.todayViews??"—"]].map(([a,b])=><div className="stat" key={a}><span>{a}</span><b>{b}</b></div>)}</div>
  <form className="publish-form" onSubmit={publish}><h3><Plus size={18}/> नई खबर प्रकाशित करें</h3><label>खबर का शीर्षक<input value={form.title} onChange={e=>setForm({...form,title:e.target.value})} required/></label><label>संक्षिप्त विवरण<textarea rows={2} value={form.excerpt} onChange={e=>setForm({...form,excerpt:e.target.value})}/></label><div className="two"><label>कैटेगरी<select value={form.category_name} onChange={e=>setForm({...form,category_name:e.target.value})}>{categories.map(c=><option key={c}>{c}</option>)}</select></label><label>स्थिति<select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}><option value="published">प्रकाशित करें</option><option value="draft">ड्राफ्ट</option></select></label></div><label>खबर की पूरी सामग्री<textarea rows={7} value={form.content} onChange={e=>setForm({...form,content:e.target.value})} required/></label><label className="upload-label"><ImageIcon size={17}/> कवर फोटो अपलोड करें<input type="file" accept="image/*" onChange={e=>upload(e.target.files?.[0])}/></label>{form.cover_image&&<img className="upload-preview" src={form.cover_image}/>}<label className="check"><input type="checkbox" checked={form.featured} onChange={e=>setForm({...form,featured:e.target.checked})}/> प्रमुख खबर बनाएं</label><button className="primary" disabled={busy}>{busy?"सेव हो रहा है...":"खबर सेव करें"}</button></form>
  <div className="manage"><h3><Newspaper size={18}/> खबरें मैनेज करें</h3>{rows.map(r=><div className="manage-row" key={r.id}><div><b>{r.title}</b><small>{r.category_name} · {r.status} · {r.views} views</small></div><button title="Delete" onClick={()=>del(r.id)}><Trash2 size={17}/></button></div>)}</div><button className="logout" onClick={()=>{setToken("");localStorage.removeItem("vani_token");}}> <LogOut size={16}/> Logout</button></>}
  {msg&&<p className="message">{msg}</p>}</div></div>;
}
export default App;
