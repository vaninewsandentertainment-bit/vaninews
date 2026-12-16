interface Env {
  DB: D1Database;
  MEDIA: R2Bucket;
  SITE_ORIGIN: string;
  ADMIN_SETUP_KEY: string;
  JWT_SECRET: string;
  PUBLIC_MEDIA_BASE?: string;
}
type Ctx = { request: Request; env: Env; params: Record<string,string> };

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});
const cors = (response: Response, origin: string) => {
  const h = new Headers(response.headers);
  h.set("access-control-allow-origin", origin);
  h.set("access-control-allow-methods", "GET,POST,PUT,DELETE,OPTIONS");
  h.set("access-control-allow-headers", "Content-Type,Authorization,X-Setup-Key");
  h.set("vary", "Origin");
  return new Response(response.body, { status: response.status, headers: h });
};
const b64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const fromB64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")), c => c.charCodeAt(0));
const enc = new TextEncoder();
async function digestPassword(password: string, salt: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name:"PBKDF2", salt:enc.encode(salt), iterations:100000, hash:"SHA-256" }, key, 256);
  return b64(bits);
}
async function sign(payload: object, secret: string) {
  const head = b64(enc.encode(JSON.stringify({alg:"HS256",typ:"JWT"})).buffer);
  const body = b64(enc.encode(JSON.stringify(payload)).buffer);
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), {name:"HMAC",hash:"SHA-256"}, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(`${head}.${body}`));
  return `${head}.${body}.${b64(sig)}`;
}
async function verify(token: string, secret: string) {
  try {
    const [h,p,s] = token.split(".");
    const key = await crypto.subtle.importKey("raw", enc.encode(secret), {name:"HMAC",hash:"SHA-256"}, false, ["verify"]);
    const ok = await crypto.subtle.verify("HMAC", key, fromB64(s), enc.encode(`${h}.${p}`));
    const data = JSON.parse(new TextDecoder().decode(fromB64(p)));
    return ok && data.exp > Date.now()/1000 ? data : null;
  } catch { return null; }
}
function slugify(s: string) {
  return s.toLowerCase().trim().replace(/[^\p{L}\p{N}]+/gu,"-").replace(/^-|-$/g,"") + "-" + crypto.randomUUID().slice(0,6);
}
async function requireAdmin(req: Request, env: Env) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i,"");
  if (!token || !env.JWT_SECRET) return null;
  return await verify(token, env.JWT_SECRET);
}
async function handle(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/,"") || "/";
  if (req.method === "OPTIONS") return new Response(null,{status:204});
  try {
    if (path === "/api/health") return json({ok:true,service:"VANI NEWS API",time:new Date().toISOString()});

    if (path === "/api/admin/setup" && req.method === "POST") {
      if (!env.ADMIN_SETUP_KEY) return json({error:"ADMIN_SETUP_KEY secret is not configured"},500);
      if (req.headers.get("x-setup-key") !== env.ADMIN_SETUP_KEY) return json({error:"Unauthorized"},401);
      const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM admins").first<{n:number}>();
      if ((count?.n || 0) > 0) return json({error:"Admin already exists. Setup is closed."},409);
      const body = await req.json() as any;
      if (!body.username || !body.password || String(body.password).length < 12) return json({error:"Username and password (minimum 12 characters) required"},400);
      const salt = crypto.randomUUID() + crypto.randomUUID();
      const hash = await digestPassword(String(body.password),salt);
      await env.DB.prepare("INSERT INTO admins(id,username,password_hash,salt) VALUES(?,?,?,?)")
        .bind(crypto.randomUUID(),String(body.username).trim(),hash,salt).run();
      return json({ok:true,message:"Admin created. Remove ADMIN_SETUP_KEY after setup."},201);
    }

    if (path === "/api/admin/login" && req.method === "POST") {
      const body = await req.json() as any;
      const admin = await env.DB.prepare("SELECT * FROM admins WHERE username=?").bind(String(body.username || "")).first<any>();
      if (!admin || await digestPassword(String(body.password || ""),admin.salt) !== admin.password_hash) return json({error:"गलत यूजरनेम या पासवर्ड"},401);
      if (!env.JWT_SECRET) return json({error:"JWT_SECRET is not configured"},500);
      const token = await sign({sub:admin.id,username:admin.username,role:admin.role,exp:Math.floor(Date.now()/1000)+60*60*8},env.JWT_SECRET);
      return json({token,user:{username:admin.username,role:admin.role}});
    }

    if (path === "/api/categories" && req.method === "GET") {
      const {results} = await env.DB.prepare("SELECT id,name,slug FROM categories ORDER BY name").all();
      return json(results);
    }

    if (path === "/api/news" && req.method === "GET") {
      const category = url.searchParams.get("category");
      const search = url.searchParams.get("q");
      const limit = Math.min(50,Math.max(1,Number(url.searchParams.get("limit") || 20)));
      let sql = "SELECT id,title,slug,excerpt,category_name,cover_image,author,featured,views,published_at FROM news WHERE status='published'";
      const args: any[] = [];
      if (category) { sql += " AND category_name=?"; args.push(category); }
      if (search) { sql += " AND (title LIKE ? OR excerpt LIKE ?)"; args.push(`%${search}%`,`%${search}%`); }
      sql += " ORDER BY featured DESC, published_at DESC LIMIT ?";
      args.push(limit);
      const {results} = await env.DB.prepare(sql).bind(...args).all();
      return json(results);
    }

    const one = path.match(/^\/api\/news\/([^/]+)$/);
    if (one && req.method === "GET") {
      const item = await env.DB.prepare("SELECT * FROM news WHERE slug=? AND status='published'").bind(one[1]).first<any>();
      if (!item) return json({error:"खबर नहीं मिली"},404);
      const visitor = req.headers.get("cf-connecting-ip") || "anonymous";
      const visitorHash = await crypto.subtle.digest("SHA-256",enc.encode(visitor + new Date().toISOString().slice(0,10)));
      const hash = b64(visitorHash);
      const recent = await env.DB.prepare("SELECT id FROM page_views WHERE news_id=? AND visitor_hash=? AND viewed_at > datetime('now','-30 minutes')").bind(item.id,hash).first();
      if (!recent) {
        await env.DB.prepare("UPDATE news SET views=views+1 WHERE id=?").bind(item.id).run();
        await env.DB.prepare("INSERT INTO page_views(news_id,visitor_hash) VALUES(?,?)").bind(item.id,hash).run();
        item.views += 1;
      }
      return json(item);
    }

    if (path.startsWith("/api/admin/")) {
      const admin = await requireAdmin(req,env);
      if (!admin) return json({error:"लॉगिन की अवधि समाप्त है। दोबारा लॉगिन करें।"},401);

      if (path === "/api/admin/news" && req.method === "GET") {
        const {results} = await env.DB.prepare("SELECT * FROM news ORDER BY created_at DESC LIMIT 200").all();
        return json(results);
      }
      if (path === "/api/admin/news" && req.method === "POST") {
        const b = await req.json() as any;
        if (!b.title || !b.content) return json({error:"शीर्षक और खबर की सामग्री जरूरी है"},400);
        const id = crypto.randomUUID(), slug = slugify(b.title), status = b.status === "published" ? "published" : "draft";
        await env.DB.prepare(`INSERT INTO news(id,title,slug,excerpt,content,category_name,cover_image,author,status,featured,published_at)
          VALUES(?,?,?,?,?,?,?,?,?,?,?)`).bind(id,b.title,slug,b.excerpt || "",b.content,b.category_name || "उत्तराखंड",b.cover_image || "",b.author || admin.username,status,b.featured ? 1 : 0,status === "published" ? new Date().toISOString() : null).run();
        return json({ok:true,id,slug},201);
      }
      const edit = path.match(/^\/api\/admin\/news\/([^/]+)$/);
      if (edit && req.method === "PUT") {
        const b = await req.json() as any;
        await env.DB.prepare(`UPDATE news SET title=?,excerpt=?,content=?,category_name=?,cover_image=?,author=?,status=?,featured=?,published_at=CASE WHEN ?='published' AND published_at IS NULL THEN ? ELSE published_at END,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
          .bind(b.title,b.excerpt || "",b.content,b.category_name || "उत्तराखंड",b.cover_image || "",b.author || admin.username,b.status === "published" ? "published" : "draft",b.featured ? 1 : 0,b.status === "published" ? "published" : "draft",new Date().toISOString(),edit[1]).run();
        return json({ok:true});
      }
      if (edit && req.method === "DELETE") {
        await env.DB.prepare("DELETE FROM news WHERE id=?").bind(edit[1]).run();
        return json({ok:true});
      }
      if (path === "/api/admin/analytics" && req.method === "GET") {
        const totalNews = await env.DB.prepare("SELECT COUNT(*) n FROM news").first<any>();
        const published = await env.DB.prepare("SELECT COUNT(*) n FROM news WHERE status='published'").first<any>();
        const views = await env.DB.prepare("SELECT COALESCE(SUM(views),0) n FROM news").first<any>();
        const today = await env.DB.prepare("SELECT COUNT(*) n FROM page_views WHERE date(viewed_at)=date('now')").first<any>();
        const popular = await env.DB.prepare("SELECT title,slug,views FROM news WHERE status='published' ORDER BY views DESC LIMIT 10").all();
        return json({totalNews:totalNews?.n || 0,published:published?.n || 0,totalViews:views?.n || 0,todayViews:today?.n || 0,popular:popular.results});
      }
      if (path === "/api/admin/upload" && req.method === "POST") {
        const form = await req.formData();
        const file = form.get("file");
        if (!(file instanceof File)) return json({error:"फाइल नहीं मिली"},400);
        if (!file.type.startsWith("image/")) return json({error:"केवल इमेज अपलोड करें"},400);
        if (file.size > 8 * 1024 * 1024) return json({error:"इमेज 8MB से छोटी होनी चाहिए"},400);
        const ext = (file.name.split(".").pop() || "jpg").replace(/[^a-zA-Z0-9]/g,"").slice(0,8);
        const key = `news/${new Date().toISOString().slice(0,10)}/${crypto.randomUUID()}.${ext}`;
        await env.MEDIA.put(key,file.stream(),{httpMetadata:{contentType:file.type}});
        const base = env.PUBLIC_MEDIA_BASE?.replace(/\/$/,"");
        return json({ok:true,key,url:base ? `${base}/${key}` : `/media/${key}`},201);
      }
    }

    if (path.startsWith("/media/") && req.method === "GET") {
      const key = path.slice(7);
      const object = await env.MEDIA.get(key);
      if (!object) return new Response("Not found",{status:404});
      const headers = new Headers();
      object.writeHttpMetadata(headers);
      headers.set("etag",object.httpEtag);
      headers.set("cache-control","public, max-age=31536000, immutable");
      return new Response(object.body,{headers});
    }
    return json({error:"Not found"},404);
  } catch (e) {
    return json({error:"Server error",detail:e instanceof Error ? e.message : "Unknown error"},500);
  }
}
export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const origin = req.headers.get("origin") || env.SITE_ORIGIN || "*";
    const allowed = [env.SITE_ORIGIN,"http://localhost:5173","http://127.0.0.1:5173"].includes(origin) ? origin : env.SITE_ORIGIN;
    return cors(await handle(req,env),allowed || "*");
  }
};
