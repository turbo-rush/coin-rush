import { useEffect, useMemo, useState } from "react";

type SymbolItem = { icon: string; name: string; payout: number };
type Machine = {
  id: string;
  name: string;
  subtitle: string;
  theme: string;
  icon: string;
  symbols: SymbolItem[];
  accent: string;
};

const machines: Machine[] = [
  {
    id: "lucky777",
    name: "Lucky 777",
    subtitle: "CLASSIC • 3 REELS",
    theme: "classic",
    icon: "🎰",
    accent: "GOLD EDITION",
    symbols: [
      { icon: "🍒", name: "Cherry", payout: 3 },
      { icon: "🍋", name: "Lemon", payout: 4 },
      { icon: "🔔", name: "Bell", payout: 6 },
      { icon: "⭐", name: "Star", payout: 10 },
      { icon: "7️⃣", name: "Lucky 7", payout: 20 },
    ],
  },
  {
    id: "pharaoh",
    name: "Pharaoh Gold",
    subtitle: "ANCIENT TREASURES",
    theme: "pharaoh",
    icon: "𓂀",
    accent: "ROYAL TREASURE",
    symbols: [
      { icon: "𓂀", name: "Eye", payout: 4 },
      { icon: "🪲", name: "Scarab", payout: 5 },
      { icon: "🏺", name: "Urn", payout: 7 },
      { icon: "👑", name: "Crown", payout: 12 },
      { icon: "💎", name: "Jewel", payout: 20 },
    ],
  },
  {
    id: "diamond",
    name: "Diamond Rush",
    subtitle: "GEMS • MULTIPLIERS",
    theme: "diamond",
    icon: "💎",
    accent: "ICE & FIRE",
    symbols: [
      { icon: "🔷", name: "Sapphire", payout: 4 },
      { icon: "🟣", name: "Amethyst", payout: 5 },
      { icon: "🟢", name: "Emerald", payout: 7 },
      { icon: "💎", name: "Diamond", payout: 12 },
      { icon: "👑", name: "Crown", payout: 18 },
    ],
  },
  {
    id: "vegas",
    name: "Vegas Night",
    subtitle: "NEON • HIGH ROLLER",
    theme: "vegas",
    icon: "🌆",
    accent: "AFTER DARK",
    symbols: [
      { icon: "🎲", name: "Dice", payout: 3 },
      { icon: "🍸", name: "Cocktail", payout: 5 },
      { icon: "🎲", name: "Lucky Dice", payout: 7 },
      { icon: "💃", name: "Showtime", payout: 10 },
      { icon: "🌟", name: "Superstar", payout: 18 },
    ],
  },
];

const BETS = [10, 25, 50, 100];
const START_COINS = 1000;
const STORAGE_KEY = "lucky-stars-v1";

function readSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as { coins?: number; spins?: number; lastBonus?: string; wins?: number };
  } catch {
    return null;
  }
}

function App() {
  const saved = useMemo(readSaved, []);
  const [coins, setCoins] = useState(saved?.coins ?? START_COINS);
  const [spins, setSpins] = useState(saved?.spins ?? 0);
  const [wins, setWins] = useState(saved?.wins ?? 0);
  const [lastBonus, setLastBonus] = useState(saved?.lastBonus ?? "");
  const [selectedId, setSelectedId] = useState("lucky777");
  const [bet, setBet] = useState(10);
  const [reels, setReels] = useState(["⭐", "7️⃣", "🍒"]);
  const [spinning, setSpinning] = useState(false);
  const [message, setMessage] = useState("YOUR NEXT LUCKY MOMENT STARTS HERE");
  const [lastWin, setLastWin] = useState(0);
  const [tab, setTab] = useState<"casino" | "profile">("casino");

  const machine = machines.find((item) => item.id === selectedId) ?? machines[0];
  const canClaim = lastBonus !== new Date().toDateString();

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ coins, spins, wins, lastBonus }));
  }, [coins, spins, wins, lastBonus]);

  const chooseMachine = (id: string) => {
    if (spinning) return;
    setSelectedId(id);
    setLastWin(0);
    setMessage("GOOD LUCK — LET THE REELS ROLL");
    const next = machines.find((item) => item.id === id);
    if (next) setReels([next.symbols[3].icon, next.symbols[4].icon, next.symbols[0].icon]);
  };

  const spin = () => {
    if (spinning) return;
    if (coins < bet) {
      setMessage("NOT ENOUGH COINS — CLAIM YOUR DAILY BONUS");
      return;
    }
    setSpinning(true);
    setCoins((value) => value - bet);
    setSpins((value) => value + 1);
    setLastWin(0);
    setMessage("THE REELS ARE SPINNING…");

    window.setTimeout(() => {
      const result = Array.from({ length: 3 }, () => {
        const index = Math.floor(Math.random() * machine.symbols.length);
        return machine.symbols[index];
      });
      const nextReels = result.map((item) => item.icon);
      const triple = result.every((item) => item.name === result[0].name);
      const pair = result[0].name === result[1].name || result[1].name === result[2].name || result[0].name === result[2].name;
      const payout = triple ? bet * result[0].payout : pair ? bet * 2 : 0;
      setReels(nextReels);
      setLastWin(payout);
      if (payout > 0) {
        setCoins((value) => value + payout);
        setWins((value) => value + 1);
        setMessage(triple ? "JACKPOT COMBINATION!" : "NICE HIT — YOU GOT A MATCH!");
      } else {
        setMessage("NO MATCH THIS TIME — TRY ANOTHER SPIN");
      }
      setSpinning(false);
    }, 850);
  };

  const claimBonus = () => {
    if (!canClaim) return;
    setCoins((value) => value + 250);
    setLastBonus(new Date().toDateString());
    setMessage("DAILY BONUS CLAIMED — +250 COINS");
  };

  const resetDemo = () => {
    setCoins(START_COINS);
    setSpins(0);
    setWins(0);
    setLastBonus("");
    setLastWin(0);
    setMessage("WELCOME BACK TO LUCKY STARS");
  };

  return (
    <main className="app-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <header className="topbar">
        <button className="brand" onClick={() => setTab("casino")} aria-label="Lucky Stars home">
          <span className="brand-mark">✦</span>
          <span><b>LUCKY</b><em>STARS</em></span>
        </button>
        <div className="wallet">
          <span className="coin-icon">✦</span>
          <span className="wallet-copy"><small>YOUR BALANCE</small><strong>{coins.toLocaleString("en-US")}</strong></span>
          <span className="coin-label">COINS</span>
        </div>
      </header>

      <section className="hero">
        <div className="hero-kicker"><span /> THE PRIVATE GAME ROOM <span /></div>
        <h1>YOUR LUCK.<br /><span>YOUR NIGHT.</span></h1>
        <p>Step into the golden side of fortune.</p>
        <div className="hero-seal"><span>✦</span><small>EST.<br />2026</small></div>
      </section>

      <nav className="main-tabs" aria-label="Main navigation">
        <button className={tab === "casino" ? "active" : ""} onClick={() => setTab("casino")}>✦ CASINO</button>
        <button className={tab === "profile" ? "active" : ""} onClick={() => setTab("profile")}>♛ MY CLUB</button>
      </nav>

      {tab === "casino" ? (
        <>
          <section className="section-heading">
            <div><small>CHOOSE YOUR TABLE</small><h2>Featured slots</h2></div>
            <span className="live-pill"><i /> DEMO MODE</span>
          </section>
          <div className="machine-grid">
            {machines.map((item) => (
              <button key={item.id} className={`machine-card ${item.theme} ${selectedId === item.id ? "selected" : ""}`} onClick={() => chooseMachine(item.id)}>
                <span className="machine-topline">{item.accent}</span>
                <span className="machine-art">{item.icon}</span>
                <span className="machine-name">{item.name}</span>
                <span className="machine-subtitle">{item.subtitle}</span>
                <span className="machine-enter">{selectedId === item.id ? "NOW PLAYING" : "PLAY NOW"} <b>↗</b></span>
              </button>
            ))}
          </div>

          <section className={`slot-panel ${machine.theme}`}>
            <div className="slot-heading">
              <div><small>NOW PLAYING</small><h2>{machine.name}</h2></div>
              <span className="slot-badge">✦ {machine.accent}</span>
            </div>
            <div className="reel-frame">
              <div className="reel-glow" />
              {reels.map((symbol, index) => <div key={index} className={`reel ${spinning ? "rolling" : ""}`}><span>{spinning ? machine.symbols[(index + spins) % machine.symbols.length].icon : symbol}</span></div>)}
            </div>
            <div className="payline"><span /> LUCKY LINE <span /></div>
            <div className="game-message" aria-live="polite">{message}</div>
            {lastWin > 0 && <div className="win-display">+{lastWin.toLocaleString("en-US")} <small>COINS WON</small></div>}
            <div className="bet-row">
              <span className="bet-label">BET SIZE</span>
              <div className="bet-options">
                {BETS.map((value) => <button key={value} className={bet === value ? "chosen" : ""} onClick={() => setBet(value)} disabled={spinning}>{value}</button>)}
              </div>
            </div>
            <button className="spin-button" onClick={spin} disabled={spinning}>
              <span>{spinning ? "SPINNING…" : "✦  SPIN  ✦"}</span>
              <small>{bet} COINS PER SPIN</small>
            </button>
            <p className="game-note">VIRTUAL COINS ONLY • NO CASH VALUE • JUST FOR FUN</p>
          </section>

          <section className="bonus-strip">
            <div className="bonus-icon">🎁</div>
            <div className="bonus-copy"><b>Daily golden bonus</b><small>{canClaim ? "A little fortune, once every day." : "Your next bonus arrives tomorrow."}</small></div>
            <button onClick={claimBonus} disabled={!canClaim}>+250 <span>{canClaim ? "CLAIM" : "CLAIMED"}</span></button>
          </section>
        </>
      ) : (
        <section className="profile-panel">
          <div className="profile-crown">♛</div>
          <small>WELCOME TO THE PRIVATE CLUB</small>
          <h2>Gold Member</h2>
          <p>Your journey through the Lucky Stars club.</p>
          <div className="stats-grid">
            <div><small>COIN BALANCE</small><b>{coins.toLocaleString("en-US")}</b></div>
            <div><small>TOTAL SPINS</small><b>{spins}</b></div>
            <div><small>WINNING ROUNDS</small><b>{wins}</b></div>
            <div><small>WIN RATE</small><b>{spins ? Math.round((wins / spins) * 100) : 0}%</b></div>
          </div>
          <div className="club-perk"><span>✦</span><div><b>Gold lounge access</b><small>More club tiers and achievements coming soon.</small></div></div>
          <button className="reset-button" onClick={resetDemo}>RESET DEMO PROGRESS</button>
        </section>
      )}

      <footer className="footer">
        <div className="footer-brand">✦ LUCKY STARS ✦</div>
        <p>Entertainment arcade. Virtual coins have no monetary value and cannot be purchased, transferred or withdrawn.</p>
        <span>PLAY SMART. ENJOY THE MOMENT.</span>
      </footer>
    </main>
  );
}

export default App;