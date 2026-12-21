import { qfloat, qlong, qstr, qsym, qtable, type Env, type QVal } from "./types";

const SYMS = ["AAPL", "MSFT", "NVDA", "AMZN"];
const BASE: Record<string, number> = { AAPL: 189.4, MSFT: 412.2, NVDA: 128.6, AMZN: 186.1 };

function stamp(minute: number, second: number): string {
  const hh = 9 + Math.floor((30 + minute) / 60);
  const mm = (30 + minute) % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `2026.12.21D${pad(hh)}:${pad(mm)}:${pad(second)}.000`;
}

export function seedWorkspace(env: Env) {
  const n = 160;
  const tradeTime: QVal[] = [];
  const tradeSym: QVal[] = [];
  const tradePx: QVal[] = [];
  const tradeSz: QVal[] = [];
  const tradeSide: QVal[] = [];
  const quoteTime: QVal[] = [];
  const quoteSym: QVal[] = [];
  const bid: QVal[] = [];
  const ask: QVal[] = [];
  const bsize: QVal[] = [];
  const asize: QVal[] = [];
  const px = { ...BASE };

  for (let i = 0; i < n; i++) {
    const sym = SYMS[i % SYMS.length];
    const drift = Math.sin(i / 9) * 0.18 + ((i * 17) % 7) * 0.01 - 0.03;
    px[sym] = Math.max(1, px[sym] + drift);
    const minute = Math.floor(i / 4);
    const second = (i * 7) % 60;
    const price = Math.round(px[sym] * 100) / 100;
    tradeTime.push(qstr(stamp(minute, second)));
    tradeSym.push(qsym(sym));
    tradePx.push(qfloat(price));
    tradeSz.push(qlong(50 + ((i * 13) % 400)));
    tradeSide.push(qsym(i % 2 === 0 ? "B" : "S"));

    const spr = 0.02 + (i % 3) * 0.01;
    quoteTime.push(qstr(stamp(minute, second)));
    quoteSym.push(qsym(sym));
    bid.push(qfloat(Math.round((price - spr) * 100) / 100));
    ask.push(qfloat(Math.round((price + spr) * 100) / 100));
    bsize.push(qlong(100 + ((i * 11) % 500)));
    asize.push(qlong(100 + ((i * 19) % 500)));
  }

  env.vars.set(
    "trade",
    qtable(["time", "sym", "price", "size", "side"], [tradeTime, tradeSym, tradePx, tradeSz, tradeSide]),
  );
  env.vars.set(
    "quote",
    qtable(["time", "sym", "bid", "ask", "bsize", "asize"], [quoteTime, quoteSym, bid, ask, bsize, asize]),
  );
  env.vars.set("syms", { k: "list", v: SYMS.map(qsym) });
}
