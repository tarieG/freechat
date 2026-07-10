import { useState, useEffect, useRef } from "react";

// ═══════════════════════════════════════════════════════════
//  🔧 SUPABASE CONFIG — paste your values from:
//     supabase.com → your project → Settings → API
// ═══════════════════════════════════════════════════════════
const SUPABASE_URL = "https://jbwidlmevmitelbglzhv.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Impid2lkbG1ldm1pdGVsYmdsemh2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM2ODkwNjQsImV4cCI6MjA5OTI2NTA2NH0.3d2xE-8wFyPBidg1H0TzoqjvrOdtM-bkor9SwdsLekU";

// ═══════════════════════════════════════════════════════════
//  SQL to run once in Supabase → SQL Editor:
//
//  create table messages (
//    id uuid default gen_random_uuid() primary key,
//    room text not null,
//    user_id text not null,
//    user_name text not null,
//    user_color text not null,
//    text text not null,
//    ts bigint not null
//  );
//  alter table messages enable row level security;
//  create policy "allow all" on messages for all using (true) with check (true);
//  alter publication supabase_realtime add table messages;
// ═══════════════════════════════════════════════════════════

const isConfigured =
  SUPABASE_URL !== "https://YOUR_PROJECT_ID.supabase.co" &&
  SUPABASE_ANON_KEY !== "YOUR_ANON_KEY_HERE";

// ── Lightweight Supabase client (no npm needed) ──
function createClient(url, key) {
  const headers = {
    "Content-Type": "application/json",
    apikey: key,
    Authorization: `Bearer ${key}`,
  };

  async function from(table) {
    return {
      async select(filter = {}) {
        const params = new URLSearchParams();
        if (filter.room) params.set("room", `eq.${filter.room}`);
        params.set("order", "ts.asc");
        params.set("limit", "200");
        const res = await fetch(`${url}/rest/v1/${table}?${params}`, { headers });
        return res.json();
      },
      async insert(row) {
        const res = await fetch(`${url}/rest/v1/${table}`, {
          method: "POST", headers: { ...headers, Prefer: "return=minimal" },
          body: JSON.stringify(row),
        });
        return res.ok;
      },
    };
  }

  function channel(name) {
    let ws = null;
    let handlers = [];
    return {
      on(event, config, callback) {
        handlers.push({ event, config, callback });
        return this;
      },
      subscribe() {
        const wsUrl = url.replace("https://", "wss://").replace("http://", "ws://");
        ws = new WebSocket(`${wsUrl}/realtime/v1/websocket?apikey=${key}&vsn=1.0.0`);
        ws.onopen = () => {
          ws.send(JSON.stringify({ topic: `realtime:${name}`, event: "phx_join", payload: {
            config: { broadcast: { self: false }, presence: { key: "" },
              postgres_changes: handlers.map(h => ({
                event: h.config?.event || "*",
                schema: h.config?.schema || "public",
                table: h.config?.table,
                filter: h.config?.filter,
              }))
            }
          }, ref: "1" }));
        };
        ws.onmessage = (e) => {
          try {
            const msg = JSON.parse(e.data);
            if (msg.event === "postgres_changes" && msg.payload?.data) {
              const record = msg.payload.data.record;
              handlers.forEach(h => {
                if (h.config?.event === "*" || h.config?.event === msg.payload.data.type) {
                  h.callback({ new: record });
                }
              });
            }
          } catch {}
        };
        ws.onerror = () => {};
        return { unsubscribe: () => ws?.close() };
      },
    };
  }

  return { from, channel };
}

const supabase = isConfigured ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

// ── Colours & helpers ──
const AVATAR_COLORS = [
  "#6C63FF","#FF6584","#43D9AD","#FF9F43","#54A0FF",
  "#EE5A24","#00C4A1","#9980FA","#FDA7DF","#1289A7",
];

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}
function initials(name) {
  return name.trim().split(/\s+/).map(w => w[0]).join("").toUpperCase().slice(0, 2);
}
function formatTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
function formatDate(ts) {
  const d = new Date(ts);
  const today = new Date();
  const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

// ── Avatar ──
function Avatar({ name, color, size = 36, online = false }) {
  return (
    <div style={{ position: "relative", flexShrink: 0 }}>
      <div style={{
        width: size, height: size, borderRadius: "50%", background: color,
        display: "flex", alignItems: "center", justifyContent: "center",
        color: "#fff", fontWeight: 700, fontSize: size * 0.36,
        letterSpacing: "-0.5px", userSelect: "none", fontFamily: "Inter,sans-serif",
      }}>
        {initials(name)}
      </div>
      {online && (
        <div style={{
          position: "absolute", bottom: 1, right: 1,
          width: size * 0.28, height: size * 0.28,
          background: "#43D9AD", borderRadius: "50%",
          border: "2px solid #0F0F1A",
        }} />
      )}
    </div>
  );
}

// ── Typing dots ──
function TypingDots() {
  return (
    <div style={{ display: "flex", gap: 3, alignItems: "center", padding: "2px 0" }}>
      {[0,1,2].map(i => (
        <div key={i} style={{
          width: 5, height: 5, borderRadius: "50%", background: "#6C63FF",
          animation: `tdot 1.2s ease-in-out ${i*0.2}s infinite`,
        }} />
      ))}
      <style>{`@keyframes tdot{0%,80%,100%{transform:translateY(0)}40%{transform:translateY(-5px)}}`}</style>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
//  SETUP SCREEN (shown when Supabase not configured)
// ═══════════════════════════════════════════════════════════
function SetupScreen() {
  const SQL = `create table messages (
  id uuid default gen_random_uuid() primary key,
  room text not null,
  user_id text not null,
  user_name text not null,
  user_color text not null,
  text text not null,
  ts bigint not null
);
alter table messages enable row level security;
create policy "allow all" on messages
  for all using (true) with check (true);
alter publication supabase_realtime add table messages;`;

  const [copied, setCopied] = useState(false);
  function copy(text) {
    navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  }

  const step = (n, title, body) => (
    <div style={{ display: "flex", gap: 16, marginBottom: 28 }}>
      <div style={{
        width: 28, height: 28, borderRadius: "50%", flexShrink: 0,
        background: "linear-gradient(135deg,#6C63FF,#43D9AD)",
        display: "flex", alignItems: "center", justifyContent: "center",
        color: "#fff", fontWeight: 800, fontSize: 13,
      }}>{n}</div>
      <div>
        <div style={{ color: "#fff", fontWeight: 700, fontSize: 14, marginBottom: 6 }}>{title}</div>
        <div style={{ color: "#888", fontSize: 13, lineHeight: 1.7 }}>{body}</div>
      </div>
    </div>
  );

  return (
    <div style={{
      minHeight: "100vh", background: "#0F0F1A", display: "flex",
      alignItems: "center", justifyContent: "center", padding: 24,
      fontFamily: "Inter,sans-serif",
    }}>
      <div style={{ maxWidth: 520, width: "100%" }}>
        <div style={{ textAlign: "center", marginBottom: 40 }}>
          <div style={{
            width: 64, height: 64, borderRadius: 18, margin: "0 auto 16px",
            background: "linear-gradient(135deg,#6C63FF,#43D9AD)",
            display: "flex", alignItems: "center", justifyContent: "center", fontSize: 28,
          }}>💬</div>
          <h1 style={{ color: "#fff", margin: "0 0 8px", fontSize: 26, fontWeight: 800, letterSpacing: "-0.5px" }}>
            FreeChat — Remote Setup
          </h1>
          <p style={{ color: "#666", margin: 0, fontSize: 14 }}>
            Connect a free Supabase backend in 4 steps — then chat from anywhere.
          </p>
        </div>

        <div style={{
          background: "#1A1A2E", borderRadius: 16, padding: 28,
          border: "1px solid rgba(108,99,255,0.15)",
        }}>
          {step(1, "Create a free Supabase account",
            <>Go to <a href="https://supabase.com" target="_blank" rel="noreferrer" style={{ color: "#6C63FF" }}>supabase.com</a> → New Project. Choose any name and region. It takes ~1 min to spin up.</>
          )}
          {step(2, "Run the database setup SQL",
            <div>
              <p style={{ margin: "0 0 10px" }}>In your project, open <strong style={{ color: "#ddd" }}>SQL Editor</strong> and run this:</p>
              <div style={{
                background: "#0F0F1A", borderRadius: 10, padding: 14,
                fontSize: 11, color: "#43D9AD", fontFamily: "monospace",
                lineHeight: 1.6, whiteSpace: "pre", overflowX: "auto",
                border: "1px solid rgba(67,217,173,0.15)",
              }}>{SQL}</div>
              <button onClick={() => copy(SQL)} style={{
                marginTop: 10, background: "rgba(108,99,255,0.15)",
                border: "1px solid rgba(108,99,255,0.3)", color: "#6C63FF",
                borderRadius: 8, padding: "7px 14px", fontSize: 12,
                cursor: "pointer", fontFamily: "inherit", fontWeight: 600,
              }}>{copied ? "✓ Copied!" : "Copy SQL"}</button>
            </div>
          )}
          {step(3, "Get your API keys",
            <>In Supabase go to <strong style={{ color: "#ddd" }}>Settings → API</strong>. Copy the <strong style={{ color: "#ddd" }}>Project URL</strong> and <strong style={{ color: "#ddd" }}>anon public</strong> key.</>
          )}
          {step(4, "Paste keys into this file",
            <div>
              Open <strong style={{ color: "#ddd" }}>FreeChatRemote.jsx</strong> and replace the two placeholders at the top:
              <div style={{
                background: "#0F0F1A", borderRadius: 8, padding: 12, marginTop: 10,
                fontSize: 11, color: "#FDA7DF", fontFamily: "monospace", lineHeight: 1.8,
              }}>
                const SUPABASE_URL = "https://xxxx.supabase.co";<br/>
                const SUPABASE_ANON_KEY = "eyJhbG...";
              </div>
            </div>
          )}
        </div>

        <p style={{ color: "#444", fontSize: 12, textAlign: "center", marginTop: 20 }}>
          Free tier supports ~500 concurrent users · No credit card required
        </p>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
//  JOIN SCREEN
// ═══════════════════════════════════════════════════════════
function JoinScreen({ onJoin }) {
  const [name, setName] = useState("");
  const [room, setRoom] = useState("General");
  const [err, setErr] = useState("");
  const colorRef = useRef(AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)]);

  function handleJoin() {
    const trimName = name.trim();
    const trimRoom = room.trim() || "General";
    if (!trimName) { setErr("Enter your name to continue."); return; }
    if (trimName.length > 24) { setErr("Name must be 24 characters or less."); return; }
    const user = { id: uid(), name: trimName, color: colorRef.current, room: trimRoom };
    sessionStorage.setItem("freechat_user", JSON.stringify(user));
    onJoin(user);
  }

  const inputStyle = {
    display: "block", width: "100%", marginTop: 6, marginBottom: 20,
    background: "#0A0A14", border: "1.5px solid rgba(108,99,255,0.25)",
    borderRadius: 10, padding: "12px 14px", color: "#fff", fontSize: 15,
    outline: "none", boxSizing: "border-box", fontFamily: "inherit",
    transition: "border-color 0.2s",
  };

  return (
    <div style={{
      minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
      background: "#0F0F1A", fontFamily: "Inter,sans-serif",
    }}>
      {/* Ambient glow */}
      <div style={{
        position: "fixed", top: "20%", left: "50%", transform: "translateX(-50%)",
        width: 500, height: 300, borderRadius: "50%", pointerEvents: "none",
        background: "radial-gradient(ellipse, rgba(108,99,255,0.08) 0%, transparent 70%)",
      }} />

      <div style={{
        background: "#1A1A2E", borderRadius: 22, padding: "48px 40px",
        width: 380, boxShadow: "0 32px 80px rgba(0,0,0,0.6)",
        border: "1px solid rgba(108,99,255,0.12)", position: "relative", zIndex: 1,
      }}>
        <div style={{ textAlign: "center", marginBottom: 36 }}>
          <div style={{
            width: 60, height: 60, borderRadius: 18, margin: "0 auto 16px",
            background: "linear-gradient(135deg,#6C63FF,#43D9AD)",
            display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26,
          }}>💬</div>
          <h1 style={{ color: "#fff", margin: "0 0 6px", fontSize: 22, fontWeight: 800, letterSpacing: "-0.5px" }}>
            FreeChat
          </h1>
          <p style={{ color: "#555", margin: 0, fontSize: 13 }}>
            Real-time messaging · No account needed
          </p>
        </div>

        {/* Name input with live avatar preview */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 6 }}>
          <Avatar name={name || "?"} color={colorRef.current} size={36} />
          <label style={{ color: "#888", fontSize: 11, fontWeight: 600, letterSpacing: "0.5px", textTransform: "uppercase" }}>
            Your Name
          </label>
        </div>
        <input
          value={name} onChange={e => { setName(e.target.value); setErr(""); }}
          onKeyDown={e => e.key === "Enter" && handleJoin()}
          placeholder="e.g. Tarie" maxLength={24} autoFocus
          style={inputStyle}
          onFocus={e => e.target.style.borderColor = "#6C63FF"}
          onBlur={e => e.target.style.borderColor = "rgba(108,99,255,0.25)"}
        />

        <label style={{ color: "#888", fontSize: 11, fontWeight: 600, letterSpacing: "0.5px", textTransform: "uppercase" }}>
          Room Name
        </label>
        <input
          value={room} onChange={e => setRoom(e.target.value)}
          onKeyDown={e => e.key === "Enter" && handleJoin()}
          placeholder="General" maxLength={32}
          style={inputStyle}
          onFocus={e => e.target.style.borderColor = "#6C63FF"}
          onBlur={e => e.target.style.borderColor = "rgba(108,99,255,0.25)"}
        />

        {err && <p style={{ color: "#FF6584", fontSize: 13, margin: "-12px 0 16px" }}>{err}</p>}

        <button onClick={handleJoin} style={{
          width: "100%", padding: 14, borderRadius: 12, border: "none",
          background: "linear-gradient(135deg,#6C63FF 0%,#43D9AD 100%)",
          color: "#fff", fontWeight: 700, fontSize: 15, cursor: "pointer",
          fontFamily: "inherit", letterSpacing: "-0.2px",
          boxShadow: "0 8px 24px rgba(108,99,255,0.35)", transition: "opacity 0.2s",
        }}
          onMouseOver={e => e.currentTarget.style.opacity = "0.88"}
          onMouseOut={e => e.currentTarget.style.opacity = "1"}
        >
          Join Room →
        </button>

        <p style={{ color: "#444", fontSize: 11, textAlign: "center", margin: "18px 0 0", lineHeight: 1.6 }}>
          Share the same room name with anyone to chat remotely.<br/>
          Messages are stored on Supabase · 100% free.
        </p>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
//  CHAT SCREEN
// ═══════════════════════════════════════════════════════════
function ChatScreen({ user, onLeave }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState("connecting"); // connecting | connected | error
  const [typingUsers, setTypingUsers] = useState({});
  const [onlineCount, setOnlineCount] = useState(1);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const subRef = useRef(null);
  const typingTimer = useRef(null);
  const typingKey = `freechat_typing_${user.room}`;

  // ── Load initial messages ──
  useEffect(() => {
    async function load() {
      try {
        const db = await supabase.from("messages");
        const data = await db.select({ room: user.room });
        if (Array.isArray(data)) {
          setMessages(data);
          setStatus("connected");
        } else {
          setStatus("error");
        }
      } catch {
        setStatus("error");
      }
    }
    load();
  }, [user.room]);

  // ── Real-time subscription ──
  useEffect(() => {
    const sub = supabase
      .channel(`room:${user.room}`)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "messages",
        filter: `room=eq.${user.room}`,
      }, payload => {
        if (payload.new && payload.new.room === user.room) {
          setMessages(prev => {
            if (prev.find(m => m.id === payload.new.id)) return prev;
            return [...prev, payload.new].sort((a, b) => a.ts - b.ts);
          });
          setStatus("connected");
        }
      })
      .subscribe();
    subRef.current = sub;
    return () => sub.unsubscribe();
  }, [user.room]);

  // ── Typing via localStorage (cross-device polling) ──
  useEffect(() => {
    const poll = setInterval(() => {
      try {
        const raw = localStorage.getItem(typingKey);
        if (!raw) return;
        const all = JSON.parse(raw);
        const now = Date.now();
        const active = {};
        Object.entries(all).forEach(([id, v]) => {
          if (id !== user.id && now - v.ts < 3000) active[id] = v;
        });
        setTypingUsers(active);
      } catch {}
    }, 500);
    return () => clearInterval(poll);
  }, [typingKey, user.id]);

  // ── Track online presence (lightweight) ──
  useEffect(() => {
    const presenceKey = `freechat_presence_${user.room}`;
    function heartbeat() {
      try {
        const raw = localStorage.getItem(presenceKey);
        const all = raw ? JSON.parse(raw) : {};
        all[user.id] = { name: user.name, ts: Date.now() };
        localStorage.setItem(presenceKey, JSON.stringify(all));
        // Count active in last 8s
        const active = Object.values(all).filter(v => Date.now() - v.ts < 8000);
        setOnlineCount(active.length);
      } catch {}
    }
    heartbeat();
    const iv = setInterval(heartbeat, 4000);
    return () => {
      clearInterval(iv);
      try {
        const raw = localStorage.getItem(presenceKey);
        if (raw) {
          const all = JSON.parse(raw);
          delete all[user.id];
          localStorage.setItem(presenceKey, JSON.stringify(all));
        }
      } catch {}
    };
  }, [user.id, user.name, user.room]);

  // ── Scroll to bottom ──
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, typingUsers]);

  // ── Send message ──
  async function sendMessage() {
    const text = input.trim();
    if (!text || status === "error") return;
    const msg = {
      room: user.room, user_id: user.id,
      user_name: user.name, user_color: user.color,
      text, ts: Date.now(),
    };
    setInput("");
    clearTyping();
    inputRef.current?.focus();
    // Optimistic update
    const optimistic = { ...msg, id: `opt-${uid()}` };
    setMessages(prev => [...prev, optimistic]);
    try {
      const db = await supabase.from("messages");
      await db.insert(msg);
    } catch {
      setStatus("error");
    }
  }

  // ── Typing indicator ──
  function setTypingActive(active) {
    try {
      const raw = localStorage.getItem(typingKey);
      const all = raw ? JSON.parse(raw) : {};
      if (active) {
        all[user.id] = { name: user.name, color: user.color, ts: Date.now() };
      } else {
        delete all[user.id];
      }
      localStorage.setItem(typingKey, JSON.stringify(all));
    } catch {}
  }

  function clearTyping() {
    clearTimeout(typingTimer.current);
    setTypingActive(false);
  }

  function handleInputChange(val) {
    setInput(val);
    if (val.trim()) {
      setTypingActive(true);
      clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setTypingActive(false), 2500);
    } else {
      clearTyping();
    }
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => () => clearTyping(), []);

  // ── Group messages with date dividers ──
  function buildGroups(msgs) {
    const result = [];
    let lastDate = null;
    msgs.forEach((msg, i) => {
      const dateStr = formatDate(msg.ts);
      if (dateStr !== lastDate) {
        result.push({ type: "date", label: dateStr, id: `date-${msg.ts}` });
        lastDate = dateStr;
      }
      const prev = msgs[i - 1];
      const sameUser = prev && prev.user_id === msg.user_id && msg.ts - prev.ts < 90000;
      result.push({ type: "msg", ...msg, showHeader: !sameUser });
    });
    return result;
  }

  const groups = buildGroups(messages);
  const typingList = Object.values(typingUsers);

  const statusDot = {
    connecting: "#FF9F43",
    connected: "#43D9AD",
    error: "#FF6584",
  }[status];

  const statusLabel = {
    connecting: "Connecting…",
    connected: "Connected",
    error: "Connection error — check your Supabase config",
  }[status];

  return (
    <div style={{
      height: "100vh", display: "flex", flexDirection: "column",
      background: "#0F0F1A", fontFamily: "Inter,sans-serif", overflow: "hidden",
    }}>
      {/* ── Header ── */}
      <div style={{
        height: 62, display: "flex", alignItems: "center", gap: 14,
        padding: "0 20px", background: "#13132A",
        borderBottom: "1px solid rgba(255,255,255,0.06)", flexShrink: 0,
      }}>
        <div style={{
          width: 38, height: 38, borderRadius: 11, flexShrink: 0,
          background: "linear-gradient(135deg,#6C63FF,#43D9AD)",
          display: "flex", alignItems: "center", justifyContent: "center", fontSize: 17,
        }}>💬</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ color: "#fff", fontWeight: 700, fontSize: 15, letterSpacing: "-0.3px" }}>
            # {user.room}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
            <div style={{ width: 6, height: 6, borderRadius: "50%", background: statusDot, flexShrink: 0 }} />
            <span style={{ color: "#666", fontSize: 11 }}>{statusLabel}</span>
            {status === "connected" && (
              <span style={{ color: "#555", fontSize: 11 }}>· {onlineCount} online</span>
            )}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Avatar name={user.name} color={user.color} size={30} online />
          <button onClick={onLeave} style={{
            background: "rgba(255,101,132,0.1)", border: "1px solid rgba(255,101,132,0.2)",
            color: "#FF6584", borderRadius: 8, padding: "6px 13px", fontSize: 12,
            cursor: "pointer", fontFamily: "inherit", fontWeight: 600,
          }}>Leave</button>
        </div>
      </div>

      {/* ── Error banner ── */}
      {status === "error" && (
        <div style={{
          background: "rgba(255,101,132,0.12)", borderBottom: "1px solid rgba(255,101,132,0.2)",
          padding: "10px 20px", color: "#FF6584", fontSize: 13, display: "flex",
          alignItems: "center", gap: 8, flexShrink: 0,
        }}>
          ⚠ Cannot reach Supabase. Check that your URL and anon key are correct, and that the messages table exists.
        </div>
      )}

      {/* ── Messages ── */}
      <div style={{ flex: 1, overflowY: "auto", padding: "12px 20px 8px", display: "flex", flexDirection: "column" }}>
        {messages.length === 0 && status === "connected" && (
          <div style={{
            flex: 1, display: "flex", flexDirection: "column",
            alignItems: "center", justifyContent: "center", color: "#444", textAlign: "center",
          }}>
            <div style={{ fontSize: 44, marginBottom: 14 }}>🌍</div>
            <div style={{ fontSize: 15, fontWeight: 600, color: "#666" }}>Room is empty</div>
            <div style={{ fontSize: 13, marginTop: 6, color: "#555", maxWidth: 280, lineHeight: 1.6 }}>
              Share room name <strong style={{ color: "#6C63FF" }}>"{user.room}"</strong> with someone remote and start chatting!
            </div>
          </div>
        )}

        {groups.map(item => {
          if (item.type === "date") {
            return (
              <div key={item.id} style={{
                display: "flex", alignItems: "center", gap: 12, margin: "20px 0 8px",
              }}>
                <div style={{ flex: 1, height: 1, background: "rgba(255,255,255,0.05)" }} />
                <span style={{ color: "#444", fontSize: 11, fontWeight: 600, letterSpacing: "0.5px", whiteSpace: "nowrap" }}>
                  {item.label}
                </span>
                <div style={{ flex: 1, height: 1, background: "rgba(255,255,255,0.05)" }} />
              </div>
            );
          }

          const isMe = item.user_id === user.id;
          return (
            <div key={item.id} style={{
              display: "flex", flexDirection: isMe ? "row-reverse" : "row",
              gap: 10, alignItems: "flex-end", marginTop: item.showHeader ? 14 : 2,
            }}>
              <div style={{ width: 34, flexShrink: 0 }}>
                {item.showHeader && !isMe && (
                  <Avatar name={item.user_name} color={item.user_color} size={34} />
                )}
              </div>
              <div style={{
                maxWidth: "70%", display: "flex", flexDirection: "column",
                alignItems: isMe ? "flex-end" : "flex-start",
              }}>
                {item.showHeader && (
                  <div style={{
                    display: "flex", alignItems: "baseline", gap: 7, marginBottom: 5,
                    flexDirection: isMe ? "row-reverse" : "row",
                  }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: isMe ? "#6C63FF" : item.user_color }}>
                      {isMe ? "You" : item.user_name}
                    </span>
                    <span style={{ fontSize: 11, color: "#555" }}>{formatTime(item.ts)}</span>
                  </div>
                )}
                <div style={{
                  background: isMe
                    ? "linear-gradient(135deg,#6C63FF 0%,#5a53e0 100%)"
                    : "#1C1C34",
                  borderRadius: isMe ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
                  padding: "10px 15px", color: "#fff", fontSize: 14, lineHeight: 1.55,
                  wordBreak: "break-word",
                  boxShadow: isMe ? "0 4px 20px rgba(108,99,255,0.28)" : "0 2px 8px rgba(0,0,0,0.3)",
                  opacity: item.id?.startsWith("opt-") ? 0.7 : 1,
                }}>
                  {item.text}
                </div>
              </div>
            </div>
          );
        })}

        {/* Typing indicators */}
        {typingList.map(t => (
          <div key={t.name} style={{
            display: "flex", gap: 10, alignItems: "flex-end", marginTop: 10,
          }}>
            <Avatar name={t.name} color={t.color} size={34} />
            <div style={{
              background: "#1C1C34", borderRadius: "18px 18px 18px 4px",
              padding: "10px 15px", display: "flex", alignItems: "center", gap: 8,
            }}>
              <TypingDots />
              <span style={{ color: "#555", fontSize: 11 }}>{t.name} is typing…</span>
            </div>
          </div>
        ))}

        <div ref={bottomRef} style={{ height: 4 }} />
      </div>

      {/* ── Input bar ── */}
      <div style={{
        padding: "12px 16px 16px", background: "#13132A",
        borderTop: "1px solid rgba(255,255,255,0.06)", flexShrink: 0,
      }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <Avatar name={user.name} color={user.color} size={34} online />
          <div style={{
            flex: 1, display: "flex", background: "#0A0A18",
            borderRadius: 14, border: "1.5px solid rgba(108,99,255,0.2)",
            overflow: "hidden", transition: "border-color 0.2s",
          }}
            onFocusCapture={e => e.currentTarget.style.borderColor = "#6C63FF"}
            onBlurCapture={e => e.currentTarget.style.borderColor = "rgba(108,99,255,0.2)"}
          >
            <input
              ref={inputRef}
              value={input}
              onChange={e => handleInputChange(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
              placeholder={status === "error" ? "Connection error…" : `Message #${user.room}…`}
              disabled={status === "error"}
              style={{
                flex: 1, background: "transparent", border: "none",
                padding: "13px 15px", color: "#fff", fontSize: 14,
                outline: "none", fontFamily: "inherit",
              }}
              autoFocus
            />
            <button onClick={sendMessage} disabled={!input.trim() || status === "error"} style={{
              background: (input.trim() && status !== "error")
                ? "linear-gradient(135deg,#6C63FF,#43D9AD)" : "transparent",
              border: "none", padding: "0 18px", cursor: (input.trim() && status !== "error") ? "pointer" : "default",
              color: (input.trim() && status !== "error") ? "#fff" : "#444",
              fontSize: 16, transition: "all 0.2s", display: "flex", alignItems: "center",
            }}>➤</button>
          </div>
        </div>
        <p style={{ color: "#3a3a55", fontSize: 11, margin: "8px 0 0 44px" }}>
          Enter to send · Messages sync in real-time via Supabase
        </p>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
//  ROOT
// ═══════════════════════════════════════════════════════════
export default function FreeChatRemote() {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem("freechat_user")); } catch { return null; }
  });

  if (!isConfigured) return <SetupScreen />;
  if (!user) return <JoinScreen onJoin={setUser} />;
  return <ChatScreen user={user} onLeave={() => { sessionStorage.removeItem("freechat_user"); setUser(null); }} />;
}
