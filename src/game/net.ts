import { Peer, type DataConnection } from "peerjs";
import type { MapId, WeaponId } from "./config";

/** everything two players send each other; `m` is the match the message belongs to */
export type GameMsg =
  | { t: "st"; m: number; at: number; x: number; y: number; z: number; yaw: number; eye: number; w: WeaponId | "grenade"; alive: boolean; safe: boolean; air: boolean; time: number; live: boolean }
  | { t: "shot"; m: number; w: WeaponId; ends: number[][] }
  | { t: "hit"; m: number; dmg: number; w: WeaponId | "grenade" | "bomb"; head: boolean }
  | { t: "died"; m: number; w: WeaponId | "grenade" | "bomb"; head: boolean; self: boolean }
  | { t: "nade"; m: number; id: number; p: number[]; d: number[] }
  | { t: "boom"; m: number; id: number; p: number[] }
  | { t: "barrel"; m: number; i: number }
  | { t: "pick"; m: number; i: number }
  | { t: "over"; m: number; host: number; guest: number };
type Msg = GameMsg | { t: "start"; m: number; map: MapId } | { t: "again" } | { t: "bye" } | { t: "ping" };

const PREFIX = "fireline-duel-v1-";
const SILENCE = 12000;
const newCode = () => String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));

export interface RoomEvents {
  /** the room is open and can be joined with this code */
  onCode: (code: string) => void;
  onConnected: () => void;
  /** guest only: the host started a match */
  onStart: (match: number, map: MapId) => void;
  /** host only: the guest asked for another match */
  onAgain: () => void;
  /** the room could not be opened or joined */
  onError: (message: string) => void;
  /** the other player is gone */
  onLost: () => void;
}

/** a two player room: the host opens it under a short code, the guest joins with that code */
export class Room {
  readonly host: boolean;
  onGame: ((m: GameMsg) => void) | null = null;
  connected = false;
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private closed = false;
  private heard = 0;
  private beat = 0;
  private joinTimer = 0;

  constructor(private ev: RoomEvents, joinCode?: string) {
    this.host = joinCode === undefined;
    window.addEventListener("pagehide", this.close);
    if (joinCode === undefined) this.open(5);
    else this.join(joinCode);
  }

  private open(tries: number) {
    const code = newCode();
    const peer = (this.peer = new Peer(PREFIX + code));
    peer.on("open", () => !this.closed && this.ev.onCode(code));
    peer.on("connection", (c) => {
      // a room holds two players
      if (this.closed || this.conn) {
        c.on("open", () => c.close());
        return;
      }
      this.conn = c;
      this.attach(c);
      // a guest that never finishes connecting must not block the room
      setTimeout(() => {
        if (this.conn === c && !this.connected) {
          this.conn = null;
          c.close();
        }
      }, 20000);
    });
    // keep the code valid when the matchmaking server drops us while waiting
    peer.on("disconnected", () => {
      setTimeout(() => !this.closed && !this.connected && !peer.destroyed && peer.disconnected && peer.reconnect(), 1500);
    });
    peer.on("error", (e) => {
      if (this.closed || this.connected) return;
      if (e.type === "unavailable-id" && tries > 0) {
        peer.destroy();
        this.open(tries - 1);
      } else if (peer.destroyed || !peer.open) this.fail("تعذر إنشاء الغرفة. تأكد من الإنترنت وحاول مجدداً.");
    });
  }

  private join(code: string) {
    const peer = (this.peer = new Peer());
    const slow = "تعذر الاتصال بصديقك. تأكد من الإنترنت عندكما وحاولا مجدداً أو جرّبا شبكة أخرى.";
    this.joinTimer = window.setTimeout(() => !this.connected && this.fail(slow), 20000);
    peer.on("open", () => {
      if (this.closed || this.conn) return;
      this.conn = peer.connect(PREFIX + code, { reliable: true, serialization: "json" });
      this.attach(this.conn);
    });
    peer.on("error", (e) => {
      if (this.closed || this.connected) return;
      this.fail(e.type === "peer-unavailable" ? "لا توجد غرفة بهذا الكود. تأكد منه أو اطلب كوداً جديداً." : slow);
    });
  }

  private attach(c: DataConnection) {
    c.on("open", () => {
      if (this.closed || this.conn !== c) return;
      this.connected = true;
      clearTimeout(this.joinTimer);
      this.heard = performance.now();
      this.beat = window.setInterval(() => {
        this.send({ t: "ping" });
        if (performance.now() - this.heard > SILENCE) this.lost();
      }, 1000);
      this.ev.onConnected();
    });
    c.on("data", (d) => {
      if (this.closed || this.conn !== c || !d || typeof d !== "object") return;
      this.heard = performance.now();
      const m = d as Msg;
      if (m.t === "ping") return;
      if (m.t === "bye") this.lost();
      else if (m.t === "start") {
        if (!this.host) this.ev.onStart(m.m, m.map);
      } else if (m.t === "again") {
        if (this.host) this.ev.onAgain();
      } else this.onGame?.(m);
    });
    c.on("close", () => {
      if (this.conn !== c) return;
      if (this.connected) this.lost();
      else if (this.host) this.conn = null;
    });
  }

  send(m: Msg) {
    if (!this.connected || !this.conn?.open) return;
    // positions are worthless when late: skip them while the line is congested
    if (m.t === "st" && (this.conn.dataChannel?.bufferedAmount ?? 0) > 4000) return;
    void this.conn.send(m);
  }

  private fail(message: string) {
    if (this.closed) return;
    this.close();
    this.ev.onError(message);
  }

  private lost() {
    if (this.closed) return;
    this.close();
    this.ev.onLost();
  }

  close = () => {
    if (this.closed) return;
    this.send({ t: "bye" });
    this.closed = true;
    this.connected = false;
    this.onGame = null;
    clearInterval(this.beat);
    clearTimeout(this.joinTimer);
    window.removeEventListener("pagehide", this.close);
    // leave a moment for the goodbye to go out
    const peer = this.peer;
    setTimeout(() => peer?.destroy(), 300);
  };
}
