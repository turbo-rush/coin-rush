import { useEffect, useMemo, useState } from "react";
import { supabase } from "./lib/supabase";
import RankedArena from "./RankedArena";
import SoloTraining from "./SoloTraining";
import KingdomScene from "./KingdomScene";

type Tab = "empire" | "battle" | "solo" | "ranking" | "social";
type LeaderboardProfile = { id: string; username: string; rating: number; wins: number; losses: number };
type SeasonBoardEntry = { rank: number; player_id: string; username: string; points: number; wins: number; losses: number; matches: number };
type SeasonOverview = { season_id: string; season_number: number; season_name: string; starts_at: string; ends_at: string; own_points: number; own_wins: number; own_losses: number; own_draws: number; own_matches: number; own_rank: number | null; leaderboard: SeasonBoardEntry[] };
type AllianceInfo = { alliance_id: string; alliance_name: string; invite_code: string; member_count: number; member_role: "leader" | "member" };
type BuildingKey = "castleLevel" | "farmLevel" | "barracksLevel" | "wallLevel" | "forgeLevel";
type TroopKey = "swordsmen" | "archers" | "knights";
type Save = {
  coins: number; energy: number; mineLevel: number; tapPower: number;
  robotLevel: number; researchLevel: number; powerLevel: number;
  castleLevel: number; farmLevel: number; barracksLevel: number; wallLevel: number; forgeLevel: number;
  swordsmen: number; archers: number; knights: number;
  territoryLevel: number; dailyMined: number; dailyClaimed: boolean; dailyKey: string; claimedAchievements: string[];
  totalMined: number; lastSeen: number;
};

const SAVE_KEY = "coin-rush-mvp-v1";
const defaults: Save = {
  coins: 250, energy: 100, mineLevel: 1, tapPower: 1,
  robotLevel: 0, researchLevel: 0, powerLevel: 0,
  castleLevel: 1, farmLevel: 1, barracksLevel: 1, wallLevel: 1, forgeLevel: 0,
  swordsmen: 10, archers: 5, knights: 0, territoryLevel: 0, dailyMined: 0, dailyClaimed: false, dailyKey: new Date().toISOString().slice(0, 10), claimedAchievements: [], totalMined: 0, lastSeen: Date.now()
};

const fmt = (value: number) => Math.floor(value).toLocaleString("en-US");
const costFor = (base: number, level: number, growth: number) => Math.floor(base * Math.pow(growth, level));

function readSave(): Save {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaults;
    const parsed = { ...defaults, ...(JSON.parse(raw) as Partial<Save>) };
    const today = new Date().toISOString().slice(0, 10);
    if (parsed.dailyKey !== today) { parsed.dailyKey = today; parsed.dailyMined = 0; parsed.dailyClaimed = false; }
    const awaySeconds = Math.min(8 * 60 * 60, Math.max(0, Math.floor((Date.now() - parsed.lastSeen) / 1000)));
    const offlineRate = parsed.mineLevel * 3 + parsed.robotLevel * 5 + parsed.researchLevel * 2 + parsed.farmLevel * 2 + parsed.territoryLevel * 4;
    return {
      ...parsed,
      coins: parsed.coins + offlineRate * awaySeconds,
      dailyMined: parsed.dailyMined + offlineRate * awaySeconds,
      energy: Math.min(100 + parsed.powerLevel * 20, parsed.energy + awaySeconds * (1 + parsed.powerLevel)),
      lastSeen: Date.now()
    };
  } catch {
    return defaults;
  }
}

export default function App() {
  const [tab, setTab] = useState<Tab>("empire");
  const [save, setSave] = useState<Save>(readSave);
  const [notice, setNotice] = useState("Welcome, Your Majesty. The kingdom kept prospering.");
  const [rushActive, setRushActive] = useState(false);
  const [authStatus, setAuthStatus] = useState<"connecting" | "online" | "offline" | "error">("connecting");
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardProfile[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState("");
  const [seasonOverview, setSeasonOverview] = useState<SeasonOverview | null>(null);
  const [seasonError, setSeasonError] = useState("");
  const [alliance, setAlliance] = useState<AllianceInfo | null>(null);
  const [allianceName, setAllianceName] = useState("");
  const [allianceCode, setAllianceCode] = useState("");
  const [allianceBusy, setAllianceBusy] = useState(false);
  const [allianceError, setAllianceError] = useState("");

  const baseProduction = save.mineLevel * 3 + save.robotLevel * 5 + save.researchLevel * 2 + save.farmLevel * 2 + save.territoryLevel * 4;
  const production = baseProduction * (rushActive ? 2 : 1);
  const energyCap = 100 + save.powerLevel * 20;
  const combatPower = save.mineLevel * 15 + save.robotLevel * 20 + save.researchLevel * 15 + save.powerLevel * 10 + save.castleLevel * 100 + save.barracksLevel * 35 + save.wallLevel * 20 + save.forgeLevel * 40 + save.swordsmen * 4 + save.archers * 5 + save.knights * 12 + save.territoryLevel * 75;
  const territoryCost = Math.floor(1500 * Math.pow(2.15, save.territoryLevel));
  const achievements = [
    { id: "first_hoard", name: "First Royal Hoard", detail: "Gather 100 gold in total", progress: save.totalMined, goal: 100, reward: 250, icon: "🪙" },
    { id: "master_miner", name: "Master of the Mine", detail: "Gather 1,000 gold in total", progress: save.totalMined, goal: 1000, reward: 750, icon: "⛏️" },
    { id: "royal_architect", name: "Royal Architect", detail: "Raise the Crown Keep to level 3", progress: save.castleLevel, goal: 3, reward: 1000, icon: "🏰" },
    { id: "war_commander", name: "War Commander", detail: "Recruit 100 troops", progress: save.swordsmen + save.archers + save.knights, goal: 100, reward: 1200, icon: "⚔️" },
    { id: "frontier_lord", name: "Lord of the Frontier", detail: "Claim your first territory", progress: save.territoryLevel, goal: 1, reward: 500, icon: "🗺️" },
    { id: "wise_ruler", name: "Wise Sovereign", detail: "Raise the Royal Academy to level 3", progress: save.researchLevel, goal: 3, reward: 900, icon: "📜" },
  ];

  const tapReward = save.tapPower * 5 + save.researchLevel;
  const upgrades = [
    { id: "mine", name: "Royal Gold Mine", detail: "Expand the kingdom treasury", icon: "⛏️", level: save.mineLevel, cost: costFor(100, save.mineLevel - 1, 1.55) },
    { id: "drill", name: "Royal Pickaxe", detail: "Improve manual gold extraction", icon: "⚒️", level: save.tapPower, cost: costFor(150, save.tapPower - 1, 1.7) },
    { id: "robots", name: "Mining Guild", detail: "Guild workers gather gold automatically", icon: "🛠️", level: save.robotLevel, cost: costFor(220, save.robotLevel, 1.8) },
    { id: "research", name: "Royal Academy", detail: "Advance the kingdom’s craft and knowledge", icon: "📜", level: save.researchLevel, cost: costFor(350, save.researchLevel, 2) },
    { id: "power", name: "Sun Shrine", detail: "Increase the kingdom’s energy reserves", icon: "☀️", level: save.powerLevel, cost: costFor(180, save.powerLevel, 1.75) },
  ];
  const buildings: { key: BuildingKey; name: string; detail: string; icon: string; level: number; cost: number }[] = [
    { key: "castleLevel", name: "Crown Keep", detail: "The heart of your realm and its command center", icon: "🏰", level: save.castleLevel, cost: costFor(500, save.castleLevel - 1, 1.8) },
    { key: "farmLevel", name: "Royal Farmland", detail: "+2 gold production every second per level", icon: "🌾", level: save.farmLevel, cost: costFor(180, save.farmLevel - 1, 1.65) },
    { key: "barracksLevel", name: "Knight Barracks", detail: "Train and command a stronger royal army", icon: "⚔️", level: save.barracksLevel, cost: costFor(300, save.barracksLevel - 1, 1.75) },
    { key: "wallLevel", name: "Stone Ramparts", detail: "Fortify the kingdom and raise combat power", icon: "🧱", level: save.wallLevel, cost: costFor(240, save.wallLevel - 1, 1.7) },
    { key: "forgeLevel", name: "Royal Forge", detail: "Improve arms and strengthen every regiment", icon: "🔨", level: save.forgeLevel, cost: costFor(420, save.forgeLevel, 1.85) },
  ];
  const army = [
    { key: "swordsmen" as const, name: "Swordsmen", icon: "⚔️", count: save.swordsmen, cost: Math.floor(80 * Math.pow(1.28, Math.floor(save.swordsmen / 5))), power: 4 },
    { key: "archers" as const, name: "Archers", icon: "🏹", count: save.archers, cost: Math.floor(110 * Math.pow(1.28, Math.floor(save.archers / 5))), power: 5 },
    { key: "knights" as const, name: "Knights", icon: "🐎", count: save.knights, cost: Math.floor(260 * Math.pow(1.3, Math.floor(save.knights / 3))), power: 12 },
  ];

  useEffect(() => {
    let cancelled = false;

    async function connectPlayer() {
      if (!supabase) {
        setAuthStatus("offline");
        return;
      }

      try {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;

        let playerId = sessionData.session?.user.id;
        if (!playerId) {
          const { data: signInData, error: signInError } = await supabase.auth.signInAnonymously();
          if (signInError) throw signInError;
          playerId = signInData.user?.id;
        }

        if (!playerId) throw new Error("Supabase did not return a player ID");
        if (!cancelled) {
          setCurrentUserId(playerId);
          setAuthStatus("online");
          setNotice("Player profile connected. Welcome to COIN RUSH!");
        }
      } catch (error) {
        console.error("Supabase player sign-in failed:", error);
        if (!cancelled) {
          setAuthStatus("error");
          setNotice("Online profile unavailable. Your local empire is still playable.");
        }
      }
    }

    void connectPlayer();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (tab !== "ranking" || authStatus !== "online") return;
    const client = supabase;
    if (!client) return;
    let cancelled = false;

    const loadLeaderboard = async (db: NonNullable<typeof supabase>) => {
      setLeaderboardLoading(true);
      setLeaderboardError("");
      const { data, error } = await db
        .from("profiles")
        .select("id, username, rating, wins, losses")
        .order("rating", { ascending: false })
        .order("wins", { ascending: false })
        .limit(20);

      if (cancelled) return;
      if (error) {
        console.error("Leaderboard load failed:", error);
        setLeaderboardError("Could not load the global leaderboard. Please try again.");
      } else {
        setLeaderboard((data ?? []) as LeaderboardProfile[]);
      }
      const { data: seasonData, error: seasonLoadError } = await db.rpc("get_ranked_season_overview");
      if (!cancelled) {
        if (seasonLoadError) { setSeasonError("Season data unavailable. Apply the Ranked Seasons SQL migration in Supabase."); }
        else {
          const seasonRow = Array.isArray(seasonData) ? seasonData[0] : seasonData;
          setSeasonOverview((seasonRow as SeasonOverview | undefined) ?? null);
          setSeasonError("");
        }
        setLeaderboardLoading(false);
      }
    };

    void loadLeaderboard(client);
    return () => { cancelled = true; };
  }, [tab, authStatus]);

  useEffect(() => {
    if (tab !== "social" || authStatus !== "online" || !supabase) return;
    let cancelled = false;
    void supabase.rpc("get_my_alliance").then(({ data, error }) => {
      if (cancelled) return;
      if (error) { setAllianceError(error.message); return; }
      const result = Array.isArray(data) ? data[0] : data;
      setAlliance((result as AllianceInfo | undefined) ?? null);
    });
    return () => { cancelled = true; };
  }, [tab, authStatus]);

  async function runAllianceAction(action: "create" | "join" | "leave") {
    if (!supabase || authStatus !== "online" || allianceBusy) return;
    setAllianceBusy(true);
    setAllianceError("");
    const response = action === "create"
      ? await supabase.rpc("create_alliance", { p_name: allianceName })
      : action === "join"
        ? await supabase.rpc("join_alliance", { p_invite_code: allianceCode })
        : await supabase.rpc("leave_alliance");
    setAllianceBusy(false);
    if (response.error) { setAllianceError(response.error.message); return; }
    if (action === "leave") {
      setAlliance(null);
      setAllianceError("");
      setNotice("You have left your royal alliance.");
    } else {
      const result = Array.isArray(response.data) ? response.data[0] : response.data;
      if (result) setAlliance(result as AllianceInfo);
      setAllianceName("");
      setAllianceCode("");
      setNotice(action === "create" ? "Your royal alliance has been founded!" : "You joined the alliance!");
    }
  }

  async function copyAllianceCode() {
    if (!alliance?.invite_code) return;
    try {
      await navigator.clipboard.writeText(alliance.invite_code);
      setNotice("Alliance invite code copied.");
    } catch {
      setAllianceError("Could not copy the code. Please select it manually.");
    }
  }

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSave((current) => ({
        ...current,
        coins: current.coins + (current.mineLevel * 3 + current.robotLevel * 5 + current.researchLevel * 2 + current.farmLevel * 2 + current.territoryLevel * 4) * (rushActive ? 2 : 1),
        dailyMined: current.dailyMined + (current.mineLevel * 3 + current.robotLevel * 5 + current.researchLevel * 2 + current.farmLevel * 2 + current.territoryLevel * 4) * (rushActive ? 2 : 1),
        energy: Math.min(100 + current.powerLevel * 20, current.energy + 1 + current.powerLevel),
        lastSeen: Date.now(),
      }));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [rushActive]);

  useEffect(() => {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  }, [save]);

  const energyProgress = useMemo(() => Math.max(0, Math.min(100, save.energy / energyCap * 100)), [save.energy, energyCap]);

  function mine() {
    if (save.energy < 2) {
      setNotice("Not enough Rush Energy. The Sun Shrine is restoring your vitality.");
      return;
    }
    setSave((current) => ({
      ...current,
      coins: current.coins + current.tapPower * 5 + current.researchLevel,
      totalMined: current.totalMined + current.tapPower * 5 + current.researchLevel,
      dailyMined: current.dailyMined + current.tapPower * 5 + current.researchLevel,
      energy: Math.max(0, current.energy - 2),
    }));
    setNotice(`+${tapReward} coins mined!`);
  }

  function buyUpgrade(id: string) {
    const item = upgrades.find((upgrade) => upgrade.id === id);
    if (!item || save.coins < item.cost) {
      setNotice("Not enough coins yet. Keep mining!");
      return;
    }
    setSave((current) => ({
      ...current,
      coins: current.coins - item.cost,
      mineLevel: id === "mine" ? current.mineLevel + 1 : current.mineLevel,
      tapPower: id === "drill" ? current.tapPower + 1 : current.tapPower,
      robotLevel: id === "robots" ? current.robotLevel + 1 : current.robotLevel,
      researchLevel: id === "research" ? current.researchLevel + 1 : current.researchLevel,
      powerLevel: id === "power" ? current.powerLevel + 1 : current.powerLevel,
    }));
    setNotice(`${item.name} upgraded to level ${item.level + 1}!`);
  }

  function upgradeBuilding(key: BuildingKey) {
    const item = buildings.find((building) => building.key === key);
    if (!item || save.coins < item.cost) {
      setNotice("The royal treasury cannot afford this construction yet.");
      return;
    }
    setSave((current) => ({ ...current, coins: current.coins - item.cost, [key]: current[key] + 1 }));
    setNotice(`${item.name} upgraded to level ${item.level + 1}!`);
  }

  function recruitTroop(key: TroopKey) {
    const unit = army.find((troop) => troop.key === key);
    if (!unit || save.coins < unit.cost) {
      setNotice("Not enough gold to recruit this regiment.");
      return;
    }
    if (key === "knights" && save.barracksLevel < 2) {
      setNotice("Upgrade the Knight Barracks to level 2 to recruit knights.");
      return;
    }
    setSave((current) => ({ ...current, coins: current.coins - unit.cost, [key]: current[key] + 1 }));
    setNotice(`${unit.name} recruited. Your army grows stronger!`);
  }

  function expandTerritory() {
    if (save.castleLevel < 2) { setNotice("Upgrade the Crown Keep to level 2 before claiming new lands."); return; }
    if (save.coins < territoryCost) { setNotice("Not enough gold to claim this territory."); return; }
    setSave((current) => ({ ...current, coins: current.coins - territoryCost, territoryLevel: current.territoryLevel + 1 }));
    setNotice("New lands claimed! Your realm gains +4 gold per second.");
  }

  function claimDailyReward() {
    if (save.dailyClaimed || save.dailyMined < 1200) return;
    setSave((current) => ({ ...current, coins: current.coins + 500, dailyClaimed: true }));
    setNotice("Daily royal bounty claimed: +500 gold!");
  }


  function claimAchievement(id: string) {
    const item = achievements.find((achievement) => achievement.id === id);
    if (!item || item.progress < item.goal || save.claimedAchievements.includes(id)) return;
    setSave((current) => ({ ...current, coins: current.coins + item.reward, claimedAchievements: [...current.claimedAchievements, id] }));
    setNotice(`Achievement unlocked: ${item.name}! +${fmt(item.reward)} gold.`);
  }

  function activateRush() {
    if (save.energy < 25 || rushActive) {
      setNotice(rushActive ? "Rush Overdrive is already active." : "You need 25 vitality to proclaim a Golden Age.");
      return;
    }
    setSave((current) => ({ ...current, energy: current.energy - 25 }));
    setRushActive(true);
    setNotice("GOLDEN AGE proclaimed — double production for 20 seconds!");
    window.setTimeout(() => setRushActive(false), 20000);
  }

  const tabs: { id: Tab; icon: string; label: string }[] = [
    { id: "empire", icon: "🏰", label: "Kingdom" },
    { id: "battle", icon: "🛡️", label: "War" },
    { id: "solo", icon: "🏹", label: "Training" },
    { id: "ranking", icon: "👑", label: "Lords" },
    { id: "social", icon: "🤝", label: "Alliances" },
  ];

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-lockup"><div className="brand-mark">♛</div><div><p className="eyebrow">CONQUER • BUILD • RULE</p><h1>COIN <span>RUSH</span></h1></div></div>
        <button className="avatar-button" onClick={() => setTab("social")} aria-label="Open profile">👤</button>
      </header>

      <section className="player-strip"><div><span className="online-dot" /> KINGDOM <strong>THE CROWN REALM</strong><small className="connection-status"> · {authStatus === "online" ? "ONLINE PROFILE" : authStatus === "connecting" ? "CONNECTING..." : authStatus === "error" ? "OFFLINE MODE" : "LOCAL MODE"}</small></div><div className="player-pills"><div className="level-pill">KEEP LVL {save.castleLevel}</div><div className="level-pill combat-power-pill">⚔ CP {fmt(combatPower)}</div></div></section>

      <section className="wallet-grid">
        <div className="wallet-card coin-wallet"><span className="wallet-label">ROYAL TREASURY</span><strong>◈ {fmt(save.coins)}</strong><small>+{production} / SEC</small></div>
        <div className="wallet-card energy-wallet"><span className="wallet-label">KINGDOM VITALITY</span><strong>⚡ {fmt(save.energy)}<small className="out-of"> / {energyCap}</small></strong><div className="energy-track"><div className="energy-fill" style={{ width: `${energyProgress}%` }} /></div></div>
      </section>

      {tab === "empire" && <>
        <section className="kingdom-hero"><KingdomScene variant="kingdom" /><div className="kingdom-hero-copy"><span className="section-kicker">YOUR ROYAL DOMAIN</span><h2>The Crown Keep <em>LVL {save.castleLevel}</em></h2><p>Your realm prospers while you are away. Expand the treasury and strengthen your lands.</p></div><div className="production-line"><span>GOLD PRODUCTION</span><strong>+{production} <small>GOLD / SEC</small></strong></div></section>

        <section className="section-heading kingdom-section-heading"><div><span className="section-kicker">BUILD YOUR DOMAIN</span><h2>Royal construction</h2></div><span className="tiny-tag">5 BUILDINGS</span></section>
        <section className="kingdom-building-grid">{buildings.map((building) => <article className="kingdom-building-card" key={building.key}><div className="kingdom-building-top"><span className="kingdom-building-icon">{building.icon}</span><span className="kingdom-building-level">LVL {building.level}</span></div><h3>{building.name}</h3><p>{building.detail}</p><button className="kingdom-build-button" onClick={() => upgradeBuilding(building.key)} disabled={save.coins < building.cost}><span>UPGRADE</span><strong>◈ {fmt(building.cost)}</strong></button></article>)}</section>

        <section className="section-heading kingdom-section-heading"><div><span className="section-kicker">DEFEND THE CROWN</span><h2>Royal army</h2></div><span className="tiny-tag">{save.swordsmen + save.archers + save.knights} TROOPS</span></section>
        <section className="kingdom-army-panel"><div className="kingdom-army-summary"><div><span>ARMY STRENGTH</span><strong>⚔ {fmt(save.swordsmen * 4 + save.archers * 5 + save.knights * 12)}</strong></div><div><span>KINGDOM POWER</span><strong>{fmt(combatPower)}</strong></div><div><span>REGIMENTS</span><strong>{save.swordsmen + save.archers + save.knights}</strong></div></div><div className="kingdom-troop-list">{army.map((unit) => <article className="kingdom-troop-card" key={unit.key}><div className="kingdom-troop-icon">{unit.icon}</div><div className="kingdom-troop-info"><strong>{unit.name}</strong><small>{unit.count} recruited · +{unit.power} CP each</small></div><button className="kingdom-recruit-button" onClick={() => recruitTroop(unit.key)} disabled={save.coins < unit.cost || (unit.key === "knights" && save.barracksLevel < 2)}><span>RECRUIT</span><strong>◈ {fmt(unit.cost)}</strong></button></article>)}</div><p className="kingdom-army-note">Kingdom Power tracks your local buildings and army progression. Secure Ranked Combat Power remains server-controlled; troops are not consumed in battles.</p></section>

        <section className="section-heading kingdom-section-heading"><div><span className="section-kicker">EXPAND YOUR REALM</span><h2>Royal territories</h2></div><span className="tiny-tag">{save.territoryLevel} CLAIMED</span></section>
        <section className="kingdom-territory-panel"><div className="territory-map-art"><span>🏰</span><i>🌲</i><i>🌾</i><i>⛰️</i><i>🏘️</i></div><div className="territory-copy"><strong>{save.territoryLevel === 0 ? "The frontier awaits" : `Realm expanded · ${save.territoryLevel} territories`}</strong><p>Claim new lands to increase passive gold production by +4 per second and strengthen your kingdom.</p><button className="kingdom-build-button" onClick={expandTerritory} disabled={save.coins < territoryCost || save.castleLevel < 2}><span>{save.castleLevel < 2 ? "KEEP LEVEL 2 REQUIRED" : "CLAIM TERRITORY"}</span><strong>◈ {fmt(territoryCost)}</strong></button></div></section>

        <section className="section-heading kingdom-section-heading"><div><span className="section-kicker">ROYAL CONTRACT</span><h2>Daily quest</h2></div><span className="tiny-tag">RESETS DAILY</span></section>
        <section className="kingdom-quest-panel"><div className="quest-seal">📜</div><div className="quest-content"><strong>Fill the royal treasury</strong><p>Gather 1,200 gold today through mining and production.</p><div className="quest-progress"><span style={{width:`${Math.min(100,save.dailyMined / 1200 * 100)}%`}} /></div><small>{fmt(Math.min(1200,save.dailyMined))} / 1,200 GOLD · REWARD: 500 GOLD</small></div><button className="kingdom-claim-button" onClick={claimDailyReward} disabled={save.dailyMined < 1200 || save.dailyClaimed}>{save.dailyClaimed ? "CLAIMED" : "CLAIM"}</button></section>


        <section className="section-heading kingdom-section-heading"><div><span className="section-kicker">LEGACY OF THE CROWN</span><h2>Royal achievements</h2></div><span className="tiny-tag">{save.claimedAchievements.length} / {achievements.length} CLAIMED</span></section>
        <section className="kingdom-achievement-list">{achievements.map((achievement) => { const claimed = save.claimedAchievements.includes(achievement.id); const complete = achievement.progress >= achievement.goal; const percent = Math.min(100, achievement.progress / achievement.goal * 100); return <article className="kingdom-achievement-card" key={achievement.id}><span className="achievement-icon">{achievement.icon}</span><div className="achievement-info"><strong>{achievement.name}</strong><small>{achievement.detail}</small><div className="quest-progress"><span style={{width:`${percent}%`}} /></div><small>{fmt(Math.min(achievement.progress, achievement.goal))} / {fmt(achievement.goal)}</small></div><button className="achievement-claim" onClick={() => claimAchievement(achievement.id)} disabled={!complete || claimed}>{claimed ? "CLAIMED" : complete ? `+${fmt(achievement.reward)}` : "LOCKED"}</button></article>; })}</section>

        <section className="rush-panel"><div><span className="section-kicker">ROYAL DECREE</span><h2>Golden Age</h2><p>{rushActive ? "Golden Age is active! Your treasury earns double gold." : "Spend 25 vitality to double gold production for 20 seconds."}</p></div><button className={rushActive ? "rush-button active-rush" : "rush-button"} onClick={activateRush} disabled={rushActive}>👑 {rushActive ? "ACTIVE" : "PROCLAIM"}</button></section>

        <section className="section-heading"><div><span className="section-kicker">STRENGTHEN THE REALM</span><h2>Develop your kingdom</h2></div><span className="tiny-tag">5 ROYAL WORKS</span></section>
        <section className="upgrade-list">{upgrades.map((item) => <article className="upgrade-card" key={item.id}><div className="upgrade-icon">{item.icon}</div><div className="upgrade-info"><h3>{item.name}</h3><p>{item.detail}</p><span>LEVEL {item.level}</span></div><button className="buy-button" onClick={() => buyUpgrade(item.id)} disabled={save.coins < item.cost}><strong>◈ {fmt(item.cost)}</strong><small>UPGRADE</small></button></article>)}</section>

        <section className="mine-action"><div><span className="section-kicker">ROYAL MINING</span><h2>Gather more gold</h2><p>Order your miners to extract extra gold. Each order uses 2 vitality.</p></div><button className="mine-button" onClick={mine}><span>◈</span><strong>MINE GOLD</strong><small>+{tapReward} COINS</small></button></section>
        <section className="stats-strip"><div><span>TOTAL GOLD GATHERED</span><strong>{fmt(save.totalMined)}</strong></div><div><span>MINING GUILD</span><strong>LVL {save.robotLevel}</strong></div><div><span>ROYAL ACADEMY</span><strong>LVL {save.researchLevel}</strong></div></section>
      </>}

      {tab === "battle" && <RankedArena authStatus={authStatus} />}

      {tab === "solo" && <SoloTraining />}

      {tab === "ranking" && <section className="feature-page"><KingdomScene variant="ranking" compact /><span className="section-kicker">SEASON ZERO</span><h2>Hall of Lords</h2><p>The strongest rulers of the realm, ranked by live server rating.</p>{seasonError && <div className="notice-card">{seasonError}</div>}{seasonOverview && <section className="season-panel"><div className="season-panel-head"><div><span className="section-kicker">LIVE COMPETITION</span><h3>{seasonOverview.season_name}</h3></div><span className="season-live-tag">ACTIVE · 28 DAYS</span></div><p className="season-dates">Ends {new Date(seasonOverview.ends_at).toLocaleDateString()}</p><div className="season-metrics"><div><small>YOUR PLACE</small><strong>{seasonOverview.own_rank ? `#${seasonOverview.own_rank}` : "—"}</strong></div><div><small>SEASON POINTS</small><strong>{seasonOverview.own_points}</strong></div><div><small>W · L · D</small><strong>{seasonOverview.own_wins} · {seasonOverview.own_losses} · {seasonOverview.own_draws}</strong></div></div><div className="season-reward-note">🏆 End-of-season titles: Champion (1st), Vanguard (Top 3), Elite Sovereign (Top 10), Veteran Lord (Top 50).</div>{seasonOverview.leaderboard.length > 0 && <div className="season-mini-board">{seasonOverview.leaderboard.slice(0,5).map((player) => <div key={player.player_id}><span>#{player.rank} {player.username}</span><strong>{player.points} PTS</strong></div>)}</div>}</section>}{leaderboardLoading && <div className="notice-card">Loading global leaderboard...</div>}{leaderboardError && <div className="notice-card">{leaderboardError}</div>}{!leaderboardLoading && !leaderboardError && leaderboard.length > 0 && <><div className="rank-preview"><span>YOUR CURRENT RANK</span><strong>{(() => { const index = leaderboard.findIndex((player) => player.id === currentUserId); return index >= 0 ? `#${index + 1}` : "NOT IN TOP 20"; })()}</strong><small>{leaderboard.find((player) => player.id === currentUserId)?.username ?? "Your profile is outside the top 20"} · Rating {leaderboard.find((player) => player.id === currentUserId)?.rating ?? "—"}</small></div><div className="leaderboard-list">{leaderboard.map((player, index) => <div className={player.id === currentUserId ? "rank-row current-player" : "rank-row"} key={player.id}><span>{String(index + 1).padStart(2, "0")}</span><b>{player.username}{player.id === currentUserId ? " (YOU)" : ""}<small>{player.wins} W · {player.losses} L</small></b><strong>{player.rating.toLocaleString("en-US")} RP</strong></div>)}</div></>}{!leaderboardLoading && !leaderboardError && leaderboard.length === 0 && <div className="notice-card">No player profiles found yet. Your profile will appear here once it is available.</div>}{authStatus !== "online" && <div className="notice-card">Connect to your online profile to view the live leaderboard.</div>}</section>}

      {tab === "social" && <section className="feature-page"><KingdomScene variant="social" compact /><span className="section-kicker">ROYAL DIPLOMACY</span><h2>Royal Alliances</h2><p>Found a house, invite other rulers with a code, or join an existing alliance.</p>
        <div className="ruler-dossier"><div className="dossier-heading"><span>👑</span><div><small>ROYAL IDENTITY</small><strong>Ruler dossier</strong></div><b>{authStatus === "online" ? "CONNECTED" : "LOCAL"}</b></div><div className="dossier-name">The Crown Realm</div><div className="dossier-stats"><div><small>KEEP LEVEL</small><strong>{save.castleLevel}</strong></div><div><small>KINGDOM POWER</small><strong>{fmt(combatPower)}</strong></div><div><small>REALM LANDS</small><strong>{save.territoryLevel}</strong></div><div><small>ROYAL ARMY</small><strong>{fmt(save.swordsmen + save.archers + save.knights)}</strong></div></div><div className="dossier-footer"><span>GOLD GATHERED</span><strong>{fmt(save.totalMined)}</strong><span>ACHIEVEMENTS</span><strong>{save.claimedAchievements.length}/{achievements.length}</strong></div></div>
        {authStatus !== "online" && <div className="notice-card">Connect your online profile to create or join an alliance.</div>}
        {allianceError && <div className="notice-card" role="alert">{allianceError}</div>}
        {alliance ? <div className="alliance-dashboard"><div className="alliance-banner"><span>🛡️</span><div><small>YOUR ROYAL HOUSE</small><strong>{alliance.alliance_name}</strong></div><b>{alliance.member_count} MEMBERS</b></div><div className="alliance-invite"><small>INVITATION CODE</small><strong>{alliance.invite_code}</strong><button className="kingdom-build-button" onClick={() => void copyAllianceCode()}>COPY INVITE CODE</button></div><div className="alliance-role"><span>YOUR ROLE</span><strong>{alliance.member_role.toUpperCase()}</strong></div><button className="alliance-leave-button" onClick={() => void runAllianceAction("leave")} disabled={allianceBusy}>{allianceBusy ? "PLEASE WAIT..." : "LEAVE ALLIANCE"}</button></div>
        : <div className="alliance-entry-grid"><article className="alliance-entry-card"><div className="mode-icon">🏰</div><h3>Found an alliance</h3><p>Become its leader and invite your friends.</p><input value={allianceName} onChange={(event) => setAllianceName(event.target.value)} maxLength={24} placeholder="Alliance name (3–24 chars)" /><button className="ranked-search-button" onClick={() => void runAllianceAction("create")} disabled={allianceBusy || authStatus !== "online" || allianceName.trim().length < 3}>{allianceBusy ? "WORKING..." : "FOUND ALLIANCE"}</button></article><article className="alliance-entry-card"><div className="mode-icon">🤝</div><h3>Join an alliance</h3><p>Enter an invite code from another ruler.</p><input value={allianceCode} onChange={(event) => setAllianceCode(event.target.value.toUpperCase().slice(0,8))} maxLength={8} placeholder="8-character invite code" /><button className="ranked-search-button" onClick={() => void runAllianceAction("join")} disabled={allianceBusy || authStatus !== "online" || allianceCode.trim().length !== 8}>{allianceBusy ? "WORKING..." : "JOIN ALLIANCE"}</button></article></div>}
        <div className="notice-card">Alliance membership and invite codes are stored and validated by Supabase. Each player can belong to one alliance at a time.</div></section>}

      <div className="toast" role="status">{notice}</div>
      <nav className="bottom-nav" aria-label="Main navigation">{tabs.map((item) => <button key={item.id} className={tab === item.id ? "nav-item active" : "nav-item"} onClick={() => setTab(item.id)}><span>{item.icon}</span><small>{item.label}</small></button>)}</nav>
    </main>
  );
}
