import { useEffect, useMemo, useState } from "react";

type SymbolItem = { icon: string; name: string; payout: number };
type Machine = {
  id: string;
  name: string;
  subtitle: string;
  theme: string;
  icon: string;
  accent: string;
  symbols: SymbolItem[];
};

const machines: Machine[] = [
  { id: "lucky777", name: "Lucky 777", subtitle: "CLASSIC • 3 REELS", theme: "classic", icon: "🎰", accent: "GOLD EDITION", symbols: [
    { icon: "🍒", name: "Cherry", payout: 3 }, { icon: "🍋", name: "Lemon", payout: 4 }, { icon: "🔔", name: "Bell", payout: 6 }, { icon: "⭐", name: "Star", payout: 10 }, { icon: "7️⃣", name: "Lucky 7", payout: 20 },
  ]},
  { id: "pharaoh", name: "Pharaoh Gold", subtitle: "ANCIENT TREASURES", theme: "pharaoh", icon: "𓂀", accent: "ROYAL TREASURE", symbols: [
    { icon: "𓂀", name: "Eye", payout: 4 }, { icon: "🪲", name: "Scarab", payout: 5 }, { icon: "🏺", name: "Urn", payout: 7 }, { icon: "👑", name: "Crown", payout: 12 }, { icon: "💎", name: "Jewel", payout: 20 },
  ]},
  { id: "diamond", name: "Diamond Rush", subtitle: "GEMS • MULTIPLIERS", theme: "diamond", icon: "💎", accent: "ICE & FIRE", symbols: [
    { icon: "🔷", name: "Sapphire", payout: 4 }, { icon: "🟣", name: "Amethyst", payout: 5 }, { icon: "🟢", name: "Emerald", payout: 7 }, { icon: "💎", name: "Diamond", payout: 12 }, { icon: "👑", name: "Crown", payout: 18 },
  ]},
  { id: "vegas", name: "Vegas Night", subtitle: "NEON • HIGH ROLLER", theme: "vegas", icon: "🌆", accent: "AFTER DARK", symbols: [
    { icon: "🎲", name: "Dice", payout: 3 }, { icon: "🍸", name: "Cocktail", payout: 5 }, { icon: "🎲", name: "Lucky Dice", payout: 7 }, { icon: "💃", name: "Showtime", payout: 10 }, { icon: "🌟", name: "Superstar", payout: 18 },
  ]},
];

const BETS = [10, 25, 50, 100];
const START_COINS = 1000;
const STORAGE_KEY = "lucky-stars-v1";
type Tab = "home" | "games" | "play" | "bonus" | "profile";

function readSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as { coins?: number; spins?: number; lastBonus?: string; wins?: number };
  } catch { return null; }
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
  const [tab, setTab] = useState<Tab>("home");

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
    setTab("play");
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
      const result = Array.from({ length: 3 }, () => machine.symbols[Math.floor(Math.random() * machine.symbols.length)]);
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
      } else setMessage("NO MATCH THIS TIME — TRY ANOTHER SPIN");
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
    setCoins(START_COINS); setSpins(0); setWins(0); setLastBonus(""); setLastWin(0);
    setMessage("WELCOME BACK TO LUCKY STARS");
  };

  const navItems: { id: Tab; icon: string; label: string }[] = [
    { id: "home", icon: "⌂", label: "HOME" },
    { id: "games", icon: "✧", label: "GAMES" },
    { id: "bonus", icon: "🎁", label: "BONUS" },
    { id: "profile", icon: "♙", label: "PROFILE" },
  ];

  return (
    <main className="app-shell">
      <div className="ambient ambient-one" /><div className="ambient ambient-two" />
      <header className="topbar">
        <button className="brand" onClick={() => setTab("home")} aria-label="Lucky Stars home">
          <span className="brand-mark">✦</span><span><b>LUCKY</b><em>STARS</em></span>
        </button>
        <button className="wallet" onClick={() => setTab("profile")} aria-label="Open profile and balance">
          <span className="coin-icon">✦</span><span className="wallet-copy"><small>YOUR BALANCE</small><strong>{coins.toLocaleString("en-US")}</strong></span><span className="coin-label">COINS</span>
        </button>
      </header>

      {tab === "home" && (
        <section className="screen home-screen">
          <div className="welcome-block">
            <div className="eyebrow"><span /> THE PRIVATE GAME ROOM <span /></div>
            <h1>YOUR LUCK.<br /><span>YOUR NIGHT.</span></h1>
            <p>A little sparkle. A lot of fun.</p>
          </div>
          <div className="home-balance">
            <div><small>YOUR GOLDEN WALLET</small><strong>✦ {coins.toLocaleString("en-US")}</strong><span>VIRTUAL COINS</span></div>
            <button onClick={() => setTab("profile")}>MY PROFILE <b>↗</b></button>
          </div>
          <div className="section-title"><div><small>READY WHEN YOU ARE</small><h2>Continue playing</h2></div><button className="text-link" onClick={() => setTab("games")}>ALL GAMES ↗</button></div>
          <button className="featured-game" onClick={() => setTab("play")}>
            <span className="featured-art">🎰</span><span className="featured-info"><small>FEATURED GAME</small><b>Lucky 777</b><em>Classic • 3 reels</em></span><span className="round-arrow">↗</span>
          </button>
          <div className="section-title"><div><small>YOUR DAILY MOMENT</small><h2>A gift for you</h2></div></div>
          <button className="bonus-teaser" onClick={() => setTab("bonus")}><span className="gift-art">🎁</span><span><b>Daily golden bonus</b><small>{canClaim ? "Your +250 coins are waiting." : "Your next gift arrives tomorrow."}</small></span><span className="round-arrow">›</span></button>
          <p className="home-note">VIRTUAL COINS ONLY · NO CASH VALUE · JUST FOR FUN</p>
        </section>
      )}

      {tab === "games" && (
        <section className="screen">
          <div className="page-heading"><small>FIND YOUR FAVORITE</small><h1>The games</h1><p>Choose a world. Make it yours.</p></div>
          <div className="game-list">
            {machines.map((item) => (
              <button key={item.id} className={"game-card " + item.theme} onClick={() => chooseMachine(item.id)}>
                <span className="game-card-art">{item.icon}</span><span className="game-card-info"><small>{item.accent}</small><b>{item.name}</b><em>{item.subtitle}</em></span><span className="round-arrow">↗</span>
              </button>
            ))}
          </div>
          <p className="home-note">All games use virtual coins with no monetary value.</p>
        </section>
      )}

      {tab === "play" && (
        <section className="screen play-screen">
          <button className="back-link" onClick={() => setTab("games")}>← ALL GAMES</button>
          <div className="page-heading compact"><small>NOW PLAYING · {machine.accent}</small><h1>{machine.name}</h1><p>{machine.subtitle}</p></div>
          <div className="machine-switcher" aria-label="Choose another game">
            {machines.map((item) => <button key={item.id} className={selectedId === item.id ? "current" : ""} onClick={() => chooseMachine(item.id)} disabled={spinning}>{item.icon}<span>{item.name}</span></button>)}
          </div>
          <section className={"slot-panel " + machine.theme}>
            <div className="slot-heading"><div><small>GOOD LUCK</small><h2>{machine.name}</h2></div><span className="slot-badge">✦ {machine.accent}</span></div>
            <div className="reel-frame">{reels.map((symbol, index) => <div key={index} className={"reel " + (spinning ? "rolling" : "")}><span>{spinning ? machine.symbols[(index + spins) % machine.symbols.length].icon : symbol}</span></div>)}</div>
            <div className="payline"><span /> LUCKY LINE <span /></div>
            <div className="game-message" aria-live="polite">{message}</div>
            {lastWin > 0 && <div className="win-display">+{lastWin.toLocaleString("en-US")} <small>COINS WON</small></div>}
            <div className="bet-row"><span className="bet-label">BET SIZE</span><div className="bet-options">{BETS.map((value) => <button key={value} className={bet === value ? "chosen" : ""} onClick={() => setBet(value)} disabled={spinning}>{value}</button>)}</div></div>
            <button className="spin-button" onClick={spin} disabled={spinning}><span>{spinning ? "SPINNING…" : "✦  SPIN  ✦"}</span><small>{bet} COINS PER SPIN</small></button>
            <p className="game-note">VIRTUAL COINS ONLY • NO CASH VALUE • JUST FOR FUN</p>
          </section>
          <button className="rules-link" onClick={() => setMessage("3 MATCHES: SYMBOL MULTIPLIER · 2 MATCHES: 2× BET")}>HOW TO WIN ?</button>
        </section>
      )}

      {tab === "bonus" && (
        <section className="screen bonus-screen">
          <div className="page-heading"><small>A LITTLE SOMETHING FOR YOU</small><h1>Daily bonus</h1><p>Good things come to those who play for fun.</p></div>
          <div className="bonus-vault"><div className="vault-glow" /><div className="vault-gift">🎁</div><small>YOUR DAILY GIFT</small><strong>+250</strong><span>VIRTUAL COINS</span><button onClick={claimBonus} disabled={!canClaim}>{canClaim ? "CLAIM YOUR BONUS" : "CLAIMED FOR TODAY"}</button><p>{canClaim ? "Come back tomorrow for another little surprise." : "Your next golden bonus will be ready tomorrow."}</p></div>
          <div className="bonus-info"><span>✦</span><div><b>One gift every day</b><small>Your daily bonus is saved on this device.</small></div></div>
        </section>
      )}

      {tab === "profile" && (
        <section className="screen profile-screen">
          <div className="page-heading"><small>YOUR PERSONAL SPACE</small><h1>My club</h1><p>A little history of your lucky moments.</p></div>
          <div className="profile-card"><div className="profile-crown">♛</div><small>LUCKY STARS MEMBER</small><h2>Gold Member</h2><div className="profile-balance"><span>✦</span><b>{coins.toLocaleString("en-US")}</b><small>COIN BALANCE</small></div></div>
          <div className="stats-grid"><div><small>TOTAL SPINS</small><b>{spins}</b></div><div><small>WINNING ROUNDS</small><b>{wins}</b></div><div><small>WIN RATE</small><b>{spins ? Math.round((wins / spins) * 100) : 0}%</b></div><div><small>DAILY BONUS</small><b>{canClaim ? "READY" : "CLAIMED"}</b></div></div>
          <button className="profile-bonus-link" onClick={() => setTab("bonus")}><span>🎁</span><b>Daily golden bonus</b><em>OPEN ↗</em></button>
          <button className="reset-button" onClick={resetDemo}>RESET DEMO PROGRESS</button>
        </section>
      )}

      <footer className="footer"><div className="footer-brand">✦ LUCKY STARS ✦</div><p>Entertainment arcade. Virtual coins have no monetary value and cannot be purchased, transferred or withdrawn.</p></footer>

      <nav className="bottom-nav" aria-label="Main navigation">
        {navItems.map((item) => <button key={item.id} className={tab === item.id || (tab === "play" && item.id === "games") ? "active" : ""} onClick={() => setTab(item.id)}><span className="nav-icon">{item.icon}</span><small>{item.label}</small></button>)}
      </nav>
    </main>
  );
}

export default App;
