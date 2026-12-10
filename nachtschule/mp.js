(() => {
  "use strict";

  /**
   * Nachtschule multiplayer — same approach as Himmelsstürmer / Flieger:
   * WebRTC datachannels peer-to-peer, short room codes via ntfy.sh relay.
   * Host opens the lobby, guests join with a 6-character code; host starts
   * with a shared map seed. Position sync ~20 Hz; Lehrer is host-authoritative.
   */
  const MAXP = 6;
  const RELAY = "https://ntfy.sh/nachtschule-";
  const B32 = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const NOCON =
    "Die Verbindung hat nicht geklappt. Am sichersten funktioniert es, wenn alle Geräte im selben WLAN sind.";
  const STORE_KEY = "nachtschule-mp-name";

  const $ = (id) => document.getElementById(id);
  const mk = (tag, cls, txt) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt !== undefined) e.textContent = txt;
    return e;
  };

  function storeGet(k, d) {
    try {
      const v = localStorage.getItem(k);
      return v == null ? d : v;
    } catch (_) {
      return d;
    }
  }
  function storeSet(k, v) {
    try {
      localStorage.setItem(k, v);
    } catch (_) { /* ignore */ }
  }

  const NET = {
    host: false,
    up: false,
    step: "",
    code: "",
    err: "",
    name: storeGet(STORE_KEY, ""),
    ping: 0,
    st: 0,
    pt: 0,
    idle: 0,
    es: null,
    rgo: null,
    room: "",
    gid: "",
    rok: 0,
    rf: 0,
    last: "",
    seat: 0,
    peers: {},
    nextId: 1,
    roster: [],
    pc: null,
    r: null,
    u: null,
    playing: false,
  };

  const remotes = Object.create(null);
  let hooks = {
    onLobby: null,
    onStart: null,
    onDisconnect: null,
    isPlaying: () => false,
    toast: null,
  };

  function remGet(id) {
    return (
      remotes[id] ||
      (remotes[id] = {
        on: false,
        seen: false,
        x: 0,
        y: 0,
        yaw: 0,
        tx: 0,
        ty: 0,
        tyaw: 0,
        hidden: false,
        flags: 0,
        last: -9,
        name: "Schüler",
      })
    );
  }
  function remClear() {
    for (const k of Object.keys(remotes)) delete remotes[k];
  }

  function b32e(a) {
    let s = "";
    let v = 0;
    let n = 0;
    for (const b of a) {
      v = (v << 8) | b;
      n += 8;
      while (n >= 5) {
        n -= 5;
        s += B32[(v >> n) & 31];
      }
      v &= (1 << n) - 1;
    }
    return n ? s + B32[(v << (5 - n)) & 31] : s;
  }
  function b32d(s) {
    const o = [];
    let v = 0;
    let n = 0;
    for (const c of s) {
      const i = B32.indexOf(c);
      if (i < 0) continue;
      v = (v << 5) | i;
      n += 5;
      if (n >= 8) {
        n -= 8;
        o.push((v >> n) & 255);
      }
      v &= (1 << n) - 1;
    }
    return o;
  }
  function sdpPack(sdp, ans) {
    const g = (r) => (sdp.match(r) || [])[1] || "";
    const o = [16 | ans | (/a=setup:passive/.test(sdp) ? 2 : 0)];
    const cs = [];
    const seen = {};
    const str = (s) => {
      o.push(s.length);
      for (let i = 0; i < s.length; i++) o.push(s.charCodeAt(i) & 255);
    };
    str(g(/a=ice-ufrag:(\S+)/));
    str(g(/a=ice-pwd:(\S+)/));
    const fp = g(/a=fingerprint:sha-256 (\S+)/i)
      .split(":")
      .map((h) => parseInt(h, 16));
    for (let i = 0; i < 32; i++) o.push(fp[i] | 0);
    for (const m of sdp.matchAll(/a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ (host|srflx)/gi)) {
      const k = m[1] + " " + m[2];
      if (!seen[k]) {
        seen[k] = 1;
        cs.push([m[1], +m[2], m[3] === "srflx" ? 4 : 0]);
      }
    }
    cs.sort((a, b) => (a[0].includes(":") ? 1 : 0) - (b[0].includes(":") ? 1 : 0));
    cs.length = Math.min(cs.length, 8);
    o.push(cs.length);
    for (const [a, port, t] of cs) {
      const u =
        /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/i.exec(
          a
        );
      if (/^\d+\.\d+\.\d+\.\d+$/.test(a)) o.push(t, ...a.split(".").map(Number));
      else if (u) {
        const h = u.slice(1).join("");
        o.push(t | 2);
        for (let i = 0; i < 32; i += 2) o.push(parseInt(h.substr(i, 2), 16));
      } else if (a.includes(":") && !a.includes("%")) {
        const h = a.split("::");
        const l = h[0] ? h[0].split(":") : [];
        const r = h[1] ? h[1].split(":") : [];
        o.push(t | 1);
        for (const x of l.concat(Array(8 - l.length - r.length).fill("0"), r)) {
          const n = parseInt(x, 16);
          o.push(n >> 8, n & 255);
        }
      } else {
        o.push(t | 3);
        str(a);
      }
      o.push(port >> 8, port & 255);
    }
    let h = 7;
    for (const b of o) h = (h * 31 + b) & 65535;
    o.push(h >> 8, h & 255);
    return b32e(o);
  }
  function sdpUnpack(code) {
    const dec = (s) => {
      const a = b32d(s);
      const n = a.length - 2;
      if (n < 40 || (a[0] & 240) !== 16) return null;
      let h = 7;
      for (let i = 0; i < n; i++) h = (h * 31 + a[i]) & 65535;
      return h === ((a[n] << 8) | a[n + 1]) ? a : null;
    };
    const runs = (String(code).toUpperCase().match(/[A-Z2-9]+/g) || []).slice(0, 80);
    let a = null;
    for (let i = 0; i < runs.length && !a; i++) {
      for (let j = runs.length; j > i && !a; j--) a = dec(runs.slice(i, j).join(""));
    }
    if (!a) return null;
    let i = 1;
    let L = "";
    const str = () => {
      let s = "";
      for (let n = a[i++]; n > 0; n--) s += String.fromCharCode(a[i++]);
      return s;
    };
    const hx = (n) => {
      const h = a.slice(i, i + n).map((b) => (b + 256).toString(16).slice(1));
      i += n;
      return h;
    };
    const uf = str();
    const pw = str();
    const fp = hx(32).join(":").toUpperCase();
    const nc = a[i++];
    const ans = a[0] & 1;
    for (let c = 0; c < nc; c++) {
      const t = a[i++];
      const k = t & 3;
      let ad;
      if (k === 0) {
        ad = a.slice(i, i + 4).join(".");
        i += 4;
      } else if (k === 3) ad = str();
      else {
        const h = hx(16);
        ad =
          k === 1
            ? [0, 2, 4, 6, 8, 10, 12, 14].map((j) => h[j] + h[j + 1]).join(":")
            : [[0, 4], [4, 6], [6, 8], [8, 10], [10, 16]]
                .map((e) => h.slice(e[0], e[1]).join(""))
                .join("-") + ".local";
      }
      L +=
        "a=candidate:" +
        (c + 1) +
        " 1 udp " +
        ((t & 4 ? 1686052607 : 2122260223) - c) +
        " " +
        ad +
        " " +
        ((a[i] << 8) | a[i + 1]) +
        " typ " +
        (t & 4 ? "srflx raddr 0.0.0.0 rport 0" : "host") +
        "\r\n";
      i += 2;
    }
    return {
      type: ans ? "answer" : "offer",
      sdp:
        "v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\na=group:BUNDLE 0\r\na=msid-semantic: WMS\r\n" +
        "m=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\nc=IN IP4 0.0.0.0\r\n" +
        L +
        "a=ice-ufrag:" +
        uf +
        "\r\na=ice-pwd:" +
        pw +
        "\r\na=ice-options:trickle\r\n" +
        "a=fingerprint:sha-256 " +
        fp +
        "\r\na=setup:" +
        (ans ? (a[0] & 2 ? "passive" : "active") : "actpass") +
        "\r\na=mid:0\r\na=sctp-port:5000\r\na=max-message-size:262144\r\n",
    };
  }

  const peerList = () => Object.values(NET.peers);
  const rosterList = () => {
    if (!NET.host && NET.roster && NET.roster.length) return NET.roster.slice();
    const r = [
      {
        id: 0,
        name: NET.host ? NET.name || "Host" : "Host",
      },
    ];
    for (const p of peerList()) {
      if (p.id > 0) r.push({ id: p.id, name: p.name || "Schüler " + p.id });
    }
    return r.sort((a, b) => a.id - b.id);
  };

  const netSendTo = (peer, o) => {
    if (peer && peer.r && peer.r.readyState === "open") {
      try {
        peer.r.send(JSON.stringify(o));
      } catch (_) { /* ignore */ }
    }
  };
  const netSend = (o) => {
    if (NET.host) {
      for (const p of peerList()) netSendTo(p, o);
      return;
    }
    if (NET.r && NET.r.readyState === "open") {
      try {
        NET.r.send(JSON.stringify(o));
      } catch (_) { /* ignore */ }
    }
  };
  const netHi = () =>
    netSend({ k: "hi", v: 1, n: NET.name || "Schüler", seat: NET.seat | 0 });

  function peerDrop(peer) {
    if (!peer) return;
    try {
      if (peer.pc) peer.pc.close();
    } catch (_) { /* ignore */ }
    if (peer.gid && NET.peers[peer.gid] === peer) delete NET.peers[peer.gid];
    if (peer.id) delete remotes[peer.id];
  }
  function pcDrop() {
    for (const p of peerList()) peerDrop(p);
    NET.peers = {};
    NET.pc = NET.r = NET.u = null;
    NET.up = false;
    NET.seat = 0;
    NET.nextId = 1;
    NET.roster = [];
    NET.playing = false;
    remClear();
  }
  function netClose(msg) {
    const keepRoom = NET.host && NET.step === "r1";
    const wasPlaying = NET.playing;
    pcDrop();
    if (!keepRoom) relayClose();
    if (!keepRoom) {
      NET.step = "";
      NET.code = "";
      NET.room = "";
      NET.gid = "";
    }
    NET.err = msg || "";
    if (wasPlaying && hooks.onDisconnect) hooks.onDisconnect(NET.err);
    buildMp();
  }

  function wirePeer(peer, hostSide) {
    const pc = peer.pc;
    const live = () => NET.peers[peer.gid] === peer || (!hostSide && NET.pc === pc);
    peer.r.onopen = () => {
      if (!live()) return;
      if (hostSide) hostPeerUp(peer);
      else netUpGuest();
    };
    peer.r.onclose = () => {
      if (!live()) return;
      if (hostSide) {
        peerDrop(peer);
        hostBroadcastRoster();
        if (!peerList().length) NET.up = false;
        buildMp();
        if (NET.playing && hooks.toast) hooks.toast("Ein Mitspieler hat die Verbindung verloren");
      } else netClose("Die Verbindung wurde getrennt.");
    };
    peer.r.onmessage = (e) => {
      if (!live()) return;
      NET.idle = 0;
      try {
        netMsg(JSON.parse(e.data), peer);
      } catch (x) {
        console.warn(x);
      }
    };
    peer.u.onmessage = (e) => {
      if (!live()) return;
      NET.idle = 0;
      rpRecv(new Float32Array(e.data), peer);
    };
    return peer;
  }

  function peerMake(hostSide, gid) {
    let pc;
    let r;
    let u;
    try {
      pc = new RTCPeerConnection({
        iceServers: [
          { urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] },
        ],
      });
      r = pc.createDataChannel("r", { negotiated: true, id: 0 });
      u = pc.createDataChannel("u", { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
    } catch (_) {
      return null;
    }
    u.binaryType = "arraybuffer";
    const peer = {
      pc,
      r,
      u,
      gid: gid || "host",
      id: 0,
      name: "Schüler",
      ping: 0,
      idle: 0,
    };
    if (hostSide) NET.peers[peer.gid] = peer;
    else {
      NET.pc = pc;
      NET.r = r;
      NET.u = u;
      NET.peers.host = peer;
    }
    return wirePeer(peer, hostSide);
  }

  function hostPeerUp(peer) {
    if (!peer.id) peer.id = NET.nextId++;
    NET.up = true;
    NET.step = "up";
    NET.err = "";
    NET.idle = 0;
    netSendTo(peer, {
      k: "seat",
      id: peer.id,
      hostName: NET.name || "Host",
    });
    hostBroadcastRoster();
    buildMp();
  }

  function hostBroadcastRoster() {
    const roster = [{ id: 0, name: NET.name || "Host" }].concat(
      peerList()
        .filter((p) => p.id)
        .map((p) => ({ id: p.id, name: p.name || "Schüler " + p.id }))
    );
    NET.roster = roster;
    netSend({ k: "roster", roster });
    for (const p of peerList()) {
      const R = remGet(p.id);
      R.name = p.name;
    }
  }

  function netUpGuest() {
    relayClose();
    NET.up = true;
    NET.step = "up";
    NET.err = "";
    NET.idle = 0;
    netHi();
    buildMp();
  }

  const iceDone = (pc) =>
    new Promise((res) => {
      const t = setTimeout(res, 3000);
      const f = () => {
        if (pc.iceGatheringState === "complete") {
          clearTimeout(t);
          res();
        }
      };
      pc.onicegatheringstatechange = f;
      f();
    });

  const rndCode = (n) => {
    let s = "";
    while (n-- > 0) s += B32[(Math.random() * 32) | 0];
    return s;
  };

  function relayClose() {
    const es = NET.es;
    NET.es = NET.rgo = null;
    if (es) es.close();
  }
  function relayFail() {
    NET.rf = 1;
    netClose(
      "Der Dienst für die kurzen Codes ist gerade nicht erreichbar. Prüfe deine Internetverbindung – oder verbindet euch mit langen Codes."
    );
  }
  function relaySend(o) {
    const es = NET.es;
    fetch(RELAY + NET.room.toLowerCase(), {
      method: "POST",
      body: JSON.stringify(o),
    })
      .then((r) => {
        if (!r.ok) throw 0;
      })
      .catch(() => {
        if (es && es === NET.es) relayFail();
      });
  }
  function relayOpen(on) {
    relayClose();
    const seen = {};
    const room = NET.room.toLowerCase();
    let ok = false;
    const go = () => {
      const es = (NET.es = new EventSource(RELAY + room + "/sse?since=10m"));
      es.onopen = () => {
        if (es === NET.es && !ok) {
          ok = true;
          on(null);
        }
      };
      es.onmessage = (e) => {
        if (es !== NET.es) return;
        try {
          const d = JSON.parse(e.data);
          if (seen[d.id]) return;
          seen[d.id] = 1;
          on(JSON.parse(d.message));
        } catch (_) { /* ignore */ }
      };
      es.onerror = () => {
        if (es === NET.es && es.readyState === 2) {
          if (ok) setTimeout(() => {
            if (es === NET.es) go();
          }, 3000);
          else relayFail();
        }
      };
      return es;
    };
    let first;
    try {
      first = go();
    } catch (_) {
      relayFail();
      return;
    }
    NET.rgo = go;
    setTimeout(() => {
      if (!ok && NET.es === first) relayFail();
    }, 9000);
  }

  function netHostR() {
    netClose();
    NET.host = true;
    NET.rf = 0;
    NET.room = rndCode(6);
    NET.rok = 0;
    NET.step = "r1";
    NET.seat = 0;
    NET.nextId = 1;
    NET.peers = {};
    buildMp();
    relayOpen((m) => {
      if (!m) {
        NET.rok = 1;
        buildMp();
      } else if (m.t === "j" && m.g && !NET.peers[m.g] && !NET.playing) {
        if (peerList().length >= MAXP - 1) {
          relaySend({ t: "full", g: String(m.g) });
          return;
        }
        hostOffer(String(m.g));
      } else if (m.t === "a" && NET.peers[m.g] && NET.peers[m.g].pc) {
        const d = sdpUnpack(m.c);
        if (d && d.type === "answer") {
          NET.peers[m.g].pc.setRemoteDescription(d).catch(() => {});
        }
      }
    });
  }

  async function hostOffer(g) {
    if (NET.peers[g]) return;
    const peer = peerMake(true, g);
    if (!peer) return;
    NET.err = "";
    if (NET.step === "r1") NET.step = "r2";
    buildMp();
    try {
      await peer.pc.setLocalDescription(await peer.pc.createOffer());
      await iceDone(peer.pc);
      if (NET.peers[g] !== peer) return;
      relaySend({ t: "o", g, c: sdpPack(peer.pc.localDescription.sdp, 0) });
      setTimeout(() => {
        if (NET.peers[g] === peer && peer.r.readyState !== "open") {
          peerDrop(peer);
          if (!peerList().length && !NET.up) NET.step = "r1";
          NET.err = NOCON;
          buildMp();
        }
      }, 40000);
    } catch (_) {
      peerDrop(peer);
      NET.err = "Die Verbindung konnte nicht vorbereitet werden.";
      buildMp();
    }
  }

  function netJoinAny(v) {
    const c = String(v)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
    NET.last = String(v);
    if (c.length > 10) return netJoin(v);
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(c)) {
      NET.err = "Der Spiel-Code hat 6 Zeichen. Bitte prüfe ihn noch einmal.";
      buildMp();
      return;
    }
    netClose();
    NET.host = false;
    NET.rf = 0;
    NET.room = c;
    NET.rok = 0;
    NET.step = "r3";
    buildMp();
    const g = (NET.gid = rndCode(4));
    relayOpen((m) => {
      if (!m) {
        NET.rok = 1;
        relaySend({ t: "j", g });
        setTimeout(() => {
          if (NET.gid === g && NET.step === "r3" && !NET.pc) {
            NET.err =
              "Noch keine Antwort. Stimmt der Code? Das Spiel des Gastgebers muss geöffnet sein.";
            buildMp();
          }
        }, 12000);
      } else if (m.t === "o" && m.g === g && !NET.pc && !NET.up) guestAnswer(m.c);
      else if (m.t === "full" && m.g === g) netClose("Dieses Spiel ist voll (max. " + MAXP + ").");
    });
  }

  async function guestAnswer(c) {
    const d = sdpUnpack(c);
    if (!d || d.type !== "offer") return;
    const peer = peerMake(false, "host");
    if (!peer) return;
    NET.err = "";
    buildMp();
    try {
      await peer.pc.setRemoteDescription(d);
      await peer.pc.setLocalDescription(await peer.pc.createAnswer());
      await iceDone(peer.pc);
      if (NET.pc !== peer.pc) return;
      relaySend({ t: "a", g: NET.gid, c: sdpPack(peer.pc.localDescription.sdp, 1) });
      setTimeout(() => {
        if (peer.pc === NET.pc && !NET.up) netClose(NOCON);
      }, 40000);
    } catch (_) {
      netClose(NOCON);
    }
  }

  /* Manual long-code fallback (same as Flieger) */
  async function netHost() {
    netClose();
    NET.host = true;
    const peer = peerMake(true, "solo");
    if (!peer) {
      netClose("Dieser Browser erlaubt hier leider keine Direktverbindung.");
      return;
    }
    NET.step = "h1";
    buildMp();
    try {
      await peer.pc.setLocalDescription(await peer.pc.createOffer());
      await iceDone(peer.pc);
      if (NET.peers.solo === peer) {
        NET.code = sdpPack(peer.pc.localDescription.sdp, 0);
        buildMp();
      }
    } catch (_) {
      netClose("Die Verbindung konnte nicht vorbereitet werden.");
    }
  }
  async function netJoin(code) {
    const d = sdpUnpack(code);
    if (!d || d.type !== "offer") {
      NET.err = "Das ist kein gültiger Einladungs-Code. Bitte den Code vollständig kopieren.";
      buildMp();
      return;
    }
    netClose();
    NET.host = false;
    const peer = peerMake(false, "host");
    if (!peer) {
      netClose("Dieser Browser erlaubt hier leider keine Direktverbindung.");
      return;
    }
    NET.step = "g2";
    buildMp();
    try {
      await peer.pc.setRemoteDescription(d);
      await peer.pc.setLocalDescription(await peer.pc.createAnswer());
      await iceDone(peer.pc);
      if (NET.pc === peer.pc) {
        NET.code = sdpPack(peer.pc.localDescription.sdp, 1);
        buildMp();
      }
    } catch (_) {
      if (NET.pc === peer.pc) {
        netClose("Mit diesem Einladungs-Code klappt es nicht. Bitte lass dir einen neuen schicken.");
      }
    }
  }
  async function netAnswer(code) {
    const d = sdpUnpack(code);
    const pc = NET.pc || (peerList()[0] && peerList()[0].pc);
    if (!pc || !d || d.type !== "answer") {
      NET.err = "Das ist kein gültiger Antwort-Code. Bitte den Code vollständig kopieren.";
      buildMp();
      return;
    }
    try {
      await pc.setRemoteDescription(d);
      if (!NET.up) {
        NET.step = "h3";
        NET.err = "";
        buildMp();
        setTimeout(() => {
          if (!NET.up) netClose(NOCON);
        }, 45000);
      }
    } catch (_) {
      NET.err = "Dieser Antwort-Code passt nicht zur Einladung.";
      buildMp();
    }
  }

  function netMsg(m, from) {
    const k = m.k;
    if (k === "hi") {
      if (from) {
        from.name = String(m.n || "Schüler").slice(0, 16);
        if (NET.host) hostBroadcastRoster();
      }
      buildMp();
    } else if (k === "seat") {
      NET.seat = m.id | 0;
      NET.roster = [{ id: 0, name: m.hostName || "Host" }];
      buildMp();
    } else if (k === "roster") {
      NET.roster = m.roster || [];
      for (const x of NET.roster) {
        if (x.id === NET.seat) continue;
        const R = remGet(x.id);
        R.name = x.name;
      }
      buildMp();
    } else if (k === "p") {
      if (from) netSendTo(from, { k: "q", t: m.t });
      else netSend({ k: "q", t: m.t });
    } else if (k === "q") {
      const ping = Math.round(performance.now() - m.t);
      if (from) from.ping = ping;
      NET.ping = ping;
      const e = $("mpPing");
      if (e) e.textContent = ping + " ms";
    } else if (k === "go") {
      if (!NET.host) mpStart(m.s, m.roster || NET.roster);
    } else if (k === "end") {
      if (NET.playing && hooks.toast) {
        hooks.toast(m.n ? m.n + " hat die Runde beendet." : "Ein Mitspieler hat die Runde beendet.");
      }
    } else if (k === "win") {
      if (NET.playing && hooks.toast) {
        hooks.toast((m.n || "Jemand") + " ist entkommen!");
      }
    } else if (k === "caught") {
      if (NET.playing && hooks.toast) {
        hooks.toast((m.n || "Jemand") + " wurde erwischt.");
      }
    }
  }

  function rpRecv(f, from) {
    if (f.length < 5) return;
    for (const x of f) if (!isFinite(x)) return;
    const id = f[0] | 0;
    if (id === (NET.seat | 0)) return;
    const T = performance.now() / 1e3;
    const R = remGet(id);
    if (from && NET.host) {
      from.id = from.id || id;
      R.name = from.name;
      for (const p of peerList()) {
        if (p !== from && p.u && p.u.readyState === "open") {
          try {
            p.u.send(f.buffer);
          } catch (_) { /* ignore */ }
        }
      }
    }
    R.tx = f[1];
    R.ty = f[2];
    R.tyaw = f[3];
    R.flags = f[4] | 0;
    R.hidden = !!(R.flags & 1);
    if (!R.seen || T - R.last > 1 || Math.hypot(R.tx - R.x, R.ty - R.y) > 8) {
      R.x = R.tx;
      R.y = R.ty;
      R.yaw = R.tyaw;
      R.seen = true;
    }
    R.last = T;

    /* Host Lehrer blob appended by host packets only (indices 5–8) */
    if (f.length >= 9 && id === 0 && !NET.host) {
      NET._teacher = {
        x: f[5],
        y: f[6],
        facing: f[7],
        mode: f[8] | 0,
      };
    }
  }

  function netTick(dt, time, local) {
    if (!NET.up && !(NET.host && peerList().length)) return;
    if (time - NET.pt > 2) {
      NET.pt = time;
      netSend({ k: "p", t: performance.now() });
    }
    if ((NET.idle += Math.min(dt, 1)) > 90) {
      if (!NET.host || !peerList().length) netClose("Die Verbindung wurde getrennt.");
      return;
    }

    for (const id of Object.keys(remotes)) {
      const R = remotes[id];
      const age = performance.now() / 1e3 - R.last;
      const was = R.on;
      R.on = R.seen && age < 3;
      if (was && !R.on && NET.playing && hooks.toast) {
        hooks.toast((R.name || "Mitspieler") + " antwortet gerade nicht");
      }
      if (!R.on) continue;
      const k = 1 - Math.exp(-dt * 12);
      R.x += (R.tx - R.x) * k;
      R.y += (R.ty - R.y) * k;
      let dy = R.tyaw - R.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      R.yaw += dy * k;
    }

    if (!NET.playing || !local) return;
    if (time - NET.st < 0.05) return;
    NET.st = time;

    const flags = (local.hidden ? 1 : 0) | (local.caught ? 2 : 0) | (local.won ? 4 : 0);
    let pkt;
    if (NET.host && local.teacher) {
      const modeMap = { patrol: 0, search: 1, chase: 2 };
      pkt = new Float32Array([
        NET.seat | 0,
        local.x,
        local.y,
        local.yaw,
        flags,
        local.teacher.x,
        local.teacher.y,
        local.teacher.facing,
        modeMap[local.teacher.mode] || 0,
      ]);
    } else {
      pkt = new Float32Array([NET.seat | 0, local.x, local.y, local.yaw, flags]);
    }
    if (NET.host) {
      for (const p of peerList()) {
        if (p.u && p.u.readyState === "open") {
          try {
            p.u.send(pkt.buffer);
          } catch (_) { /* ignore */ }
        }
      }
    } else if (NET.u && NET.u.readyState === "open") {
      try {
        NET.u.send(pkt.buffer);
      } catch (_) { /* ignore */ }
    }
  }

  function mpGo() {
    if (!NET.host) return;
    if (!peerList().length) {
      NET.err = "Warte auf mindestens einen Mitspieler.";
      buildMp();
      return;
    }
    const roster = rosterList();
    // Fresh shared round seed each host "Spiel starten" (guests receive this; never reuse last)
    let s = 0;
    try {
      if (typeof crypto !== "undefined" && crypto.getRandomValues) {
        const buf = new Uint32Array(1);
        crypto.getRandomValues(buf);
        s = buf[0] >>> 0;
      }
    } catch (_) { /* fall through */ }
    if (!s) s = ((Math.random() * 0xffffffff) ^ (Date.now() | 0)) >>> 0;
    netSend({ k: "go", s, roster });
    relayClose();
    mpStart(s, roster);
  }

  function mpStart(s, roster) {
    NET.err = "";
    NET.roster = roster && roster.length ? roster : rosterList();
    NET.playing = true;
    remClear();
    for (const x of NET.roster) {
      if (x.id === (NET.seat | 0)) continue;
      const R = remGet(x.id);
      R.name = x.name;
      R.seen = R.on = false;
    }
    buildMp();
    if (hooks.onStart) {
      hooks.onStart({
        seed: s >>> 0,
        seat: NET.seat | 0,
        host: NET.host,
        roster: NET.roster.slice(),
        room: NET.room,
      });
    }
  }

  function copyText(t, b) {
    const ok = () => {
      if (b) b.textContent = "Kopiert";
    };
    const fb = () => {
      const a = mk("textarea");
      a.value = t;
      a.style.cssText = "position:fixed;top:0;opacity:0;user-select:text;-webkit-user-select:text";
      document.body.append(a);
      a.select();
      a.setSelectionRange(0, t.length);
      let r = false;
      try {
        r = document.execCommand("copy");
      } catch (_) { /* ignore */ }
      a.remove();
      if (r) ok();
      else if (b) b.textContent = "Bitte von Hand kopieren";
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(ok, fb);
    } else fb();
  }

  function syncMpCodeHud() {
    const el = $("mpCodeHud");
    if (!el) return;
    const code = NET.room || "";
    const on = !!(code && NET.playing);
    el.hidden = !on;
    if (on) {
      const v = $("mpCodeVal");
      if (v) v.textContent = code;
    }
  }

  function buildMp() {
    const E = $("mpPane");
    if (!E) return;
    const S = NET.step;
    E.textContent = "";
    const p = (t, c) => {
      const e = mk("p", c || "", t);
      E.append(e);
      return e;
    };
    const lbl = (t) => E.append(mk("div", "mp-lbl", t));
    const row = () => {
      const e = mk("div", "mp-btns");
      E.append(e);
      return e;
    };
    const btn = (to, t, fn, pr) => {
      const b = mk("button", "btn" + (pr ? " btn-primary" : " btn-ghost"), t);
      b.type = "button";
      b.onclick = () => fn(b);
      to.append(b);
      return b;
    };
    const area = (ph, val) => {
      const a = mk("textarea", "mp-area");
      a.rows = val === undefined ? 2 : 3;
      a.placeholder = ph;
      a.spellcheck = false;
      a.autocapitalize = "off";
      a.autocomplete = "off";
      if (val !== undefined) {
        a.value = val;
        a.readOnly = true;
        a.onclick = () => a.select();
      }
      E.append(a);
      return a;
    };
    const share = (r, c) => {
      btn(r, "Kopieren", (b) => copyText(c, b), 1);
      if (navigator.share) {
        btn(r, "Teilen", () => {
          navigator.share({ text: c }).catch(() => {});
        });
      }
    };
    const paste = (r, a) => {
      if (navigator.clipboard && navigator.clipboard.readText) {
        btn(r, "Einfügen", () => {
          navigator.clipboard.readText().then((t) => {
            a.value = t;
          }, () => a.focus());
        });
      }
    };
    const cancel = (r) =>
      btn(r, S === "up" ? "Trennen" : "Abbrechen", () => netClose());

    if (!window.RTCPeerConnection) {
      p("Dieser Browser unterstützt leider keine Direktverbindung zwischen Geräten.");
      syncMpCodeHud();
      if (hooks.onLobby) hooks.onLobby();
      return;
    }

    if (!S) {
      p("Bis zu " + MAXP + " Schüler: Einer erstellt ein Spiel und teilt den 6-Zeichen-Code.");
      lbl("Dein Name");
      const i = mk("input", "mp-input");
      i.type = "text";
      i.maxLength = 16;
      i.placeholder = "Schüler";
      i.value = NET.name;
      i.oninput = () => {
        NET.name = i.value.trim();
        storeSet(STORE_KEY, NET.name);
      };
      E.append(i);
      const r = row();
      btn(r, "Spiel erstellen", netHostR, 1);
      btn(r, "Spiel beitreten", () => {
        NET.step = "g1";
        NET.err = "";
        NET.last = "";
        buildMp();
      });
      if (NET.rf) btn(r, "Mit langen Codes verbinden", netHost);
      p(
        "Am zuverlässigsten im selben WLAN. Der Gastgeber vermittelt; danach läuft alles direkt (wie beim Flieger).",
        "mp-note"
      );
    } else if (S === "r1") {
      if (NET.rok) {
        p("Dein Spiel-Code:");
        E.append(mk("div", "mp-code", NET.room));
        const r = row();
        share(r, NET.room);
        cancel(r);
        p(
          "Weitere können beitreten, bis du startest. Verbunden: " +
            (peerList().length + 1) +
            " / " +
            MAXP +
            ".",
          "mp-note"
        );
      } else {
        p("Spiel wird vorbereitet …");
        cancel(row());
      }
    } else if (S === "r2") {
      if (NET.room) {
        p("Spiel-Code:");
        E.append(mk("div", "mp-code", NET.room));
      }
      p("Mitspieler wird verbunden … (" + (peerList().length + 1) + " / " + MAXP + ")");
      const r = row();
      if (NET.room) share(r, NET.room);
      btn(r, "Weiter warten", () => {
        NET.step = "r1";
        buildMp();
      });
      cancel(r);
    } else if (S === "r3") {
      if (NET.room) {
        p("Spiel-Code:");
        E.append(mk("div", "mp-code", NET.room));
      }
      p(NET.pc ? "Spiel gefunden – Verbindung wird aufgebaut …" : "Suche das Spiel " + NET.room + " …");
      cancel(row());
    } else if (S === "h1") {
      p("1. Schicke diesen Einladungs-Code an deinen Mitspieler:");
      area("", NET.code || "Code wird erstellt …");
      if (NET.code) share(row(), NET.code);
      p("2. Füge hier den Antwort-Code ein:");
      const a = area("Antwort-Code");
      const r = row();
      paste(r, a);
      btn(r, "Verbinden", () => netAnswer(a.value), 1);
      cancel(r);
    } else if (S === "g1") {
      p(
        NET.rf
          ? "Gib den Spiel-Code ein – oder den langen Einladungs-Code:"
          : "Gib den Spiel-Code deines Mitspielers ein:"
      );
      const a = mk("input", "mp-input mp-code-in");
      a.type = "text";
      a.placeholder = "Spiel-Code";
      a.value = NET.last;
      a.spellcheck = false;
      a.autocapitalize = "characters";
      a.autocomplete = "off";
      a.onkeydown = (e) => {
        if (e.key === "Enter") netJoinAny(a.value);
      };
      E.append(a);
      const r = row();
      paste(r, a);
      btn(r, "Weiter", () => netJoinAny(a.value), 1);
      cancel(r);
    } else if (S === "g2") {
      p("Schicke diesen Antwort-Code zurück:");
      area("", NET.code || "Code wird erstellt …");
      const r = row();
      if (NET.code) share(r, NET.code);
      cancel(r);
      p("Die Verbindung steht, sobald der Code eingefügt wurde.", "mp-note");
    } else if (S === "h3") {
      p("Verbindung wird aufgebaut …");
      cancel(row());
    } else {
      const ros = rosterList();
      const pg = mk("span", "", NET.ping + " ms");
      pg.id = "mpPing";
      if (NET.room) {
        p("Spiel-Code — teilen:");
        E.append(mk("div", "mp-code", NET.room));
        share(row(), NET.room);
      }
      const h = p("Lobby · " + ros.length + " / " + MAXP + " · Ping ");
      h.append(pg);
      lbl("Schüler");
      const list = mk("div", "mp-chips");
      E.append(list);
      for (const x of ros) {
        const chip = mk(
          "span",
          "mp-chip" + (x.id === (NET.seat | 0) ? " on" : ""),
          (x.id === 0 ? "★ " : "") + x.name
        );
        list.append(chip);
      }
      if (NET.playing) {
        p("Runde läuft. Neue Mitspieler können erst nach dem Ende beitreten.", "mp-note");
        cancel(row());
      } else if (NET.host) {
        p("Du bist Gastgeber. Starte, wenn alle da sind — gleiche Karte für alle.", "mp-note");
        const r = row();
        btn(r, "Spiel starten", mpGo, 1);
        cancel(r);
      } else {
        p("Warte, bis der Gastgeber startet.", "mp-note");
        cancel(row());
      }
    }
    if (NET.err) p(NET.err, "mp-note" + (NET.up ? "" : " err"));
    syncMpCodeHud();
    if (hooks.onLobby) hooks.onLobby();
  }

  function init(opts) {
    hooks = Object.assign(hooks, opts || {});
    const openBtn = $("mpOpenBtn");
    const closeBtn = $("mpCloseBtn");
    const panel = $("mpPanel");
    const hud = $("mpCodeHud");
    if (openBtn && panel) {
      openBtn.addEventListener("click", () => {
        panel.hidden = false;
        openBtn.setAttribute("aria-expanded", "true");
        buildMp();
      });
    }
    if (closeBtn && panel) {
      closeBtn.addEventListener("click", () => {
        panel.hidden = true;
        if (openBtn) openBtn.setAttribute("aria-expanded", "false");
      });
    }
    if (hud) {
      hud.addEventListener("click", () => {
        if (!NET.room) return;
        copyText(NET.room, null);
        if (hooks.toast) hooks.toast("Code kopiert: " + NET.room);
      });
    }
    buildMp();
  }

  function leavePlay() {
    NET.playing = false;
    buildMp();
  }

  function announce(kind) {
    if (!NET.playing) return;
    netSend({ k: kind, n: NET.name || "Schüler", id: NET.seat | 0 });
  }

  function remotePlayers() {
    return Object.keys(remotes)
      .map((id) => remotes[id])
      .filter((R) => R.on && R.seen);
  }

  function getTeacherSync() {
    return NET._teacher || null;
  }

  window.NachtschuleMP = {
    init,
    buildMp,
    netClose,
    netTick,
    leavePlay,
    announce,
    remotes,
    remotePlayers,
    getTeacherSync,
    isActive: () => !!(NET.up || (NET.host && peerList().length)),
    isHost: () => !!NET.host,
    isPlaying: () => !!NET.playing,
    seat: () => NET.seat | 0,
    room: () => NET.room,
    roster: rosterList,
    MAXP,
  };
})();
