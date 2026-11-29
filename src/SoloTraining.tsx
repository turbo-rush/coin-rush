import { useEffect, useState } from "react";
import KingdomScene from "./KingdomScene";

type Mode = "menu" | "practice" | "ai";
type Side = { base: number; energy: number; ultimate: number; gold: number; shield: number; shieldUntil: number; shieldReady: number; empReady: number; raidReady: number };
type Session = { mode: Mode; player: Side; enemy: Side; seconds: number; actions: number; damage: number; blocked: number; mined: number; log: string[]; result: "playing" | "win" | "loss" | "draw"; effect: "attack" | "shield" | "magic" | "mine" | null };

const freshSide = (): Side => ({ base: 1000, energy: 100, ultimate: 0, gold: 0, shield: 0, shieldUntil: 0, shieldReady: 0, empReady: 0, raidReady: 0 });
const freshSession = (mode: Mode): Session => ({ mode, player: { ...freshSide(), ultimate: mode === "practice" ? 100 : 0 }, enemy: freshSide(), seconds: 300, actions: 0, damage: 0, blocked: 0, mined: 0, log: ["Training simulation started. No Ranked points are at stake."], result: "playing", effect: null });
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

export default function SoloTraining() {
  const [mode, setMode] = useState<Mode>("menu");
  const [session, setSession] = useState<Session | null>(null);
  const [difficulty, setDifficulty] = useState<"easy" | "normal" | "hard">("normal");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!session || session.result !== "playing") return;
    const timer = window.setInterval(() => {
      setSession((current) => {
        if (!current || current.result !== "playing") return current;
        const next = { ...current, effect: null, player: { ...current.player, energy: clamp(current.player.energy + 2, 0, 100), ultimate: clamp(current.player.ultimate + 0.4, 0, 100) }, enemy: { ...current.enemy, energy: clamp(current.enemy.energy + (difficulty === "hard" ? 5 : difficulty === "normal" ? 4 : 3), 0, 100), ultimate: clamp(current.enemy.ultimate + (difficulty === "hard" ? 0.7 : 0.5), 0, 100) }, log: [...current.log] };
        next.seconds = current.mode === "ai" ? Math.max(0, current.seconds - 1) : current.seconds;
        if (current.mode === "practice") return next;
        const enemy = next.enemy;
        const now = 300 - next.seconds;
        let action = "";
        let damage = 0;
        if (enemy.base < 650 && enemy.energy >= 25 && now >= enemy.shieldReady && difficulty !== "easy") {
          enemy.energy -= 25; enemy.shield = 200; enemy.shieldUntil = now + 12; enemy.shieldReady = now + 30; action = "AI activated Golden Shield";
        } else if (enemy.ultimate >= 100) {
          enemy.ultimate = 0; damage = 350; action = "AI used Ultimate Overdrive";
        } else if (enemy.energy >= 40 && enemy.ultimate >= 20 && now >= enemy.raidReady && difficulty !== "easy") {
          enemy.energy -= 40; enemy.ultimate -= 20; enemy.raidReady = now + 30; damage = 220; action = "AI launched Robot Raid";
        } else if (enemy.energy >= 35 && enemy.ultimate >= 25 && now >= enemy.empReady) {
          enemy.energy -= 35; enemy.ultimate -= 25; enemy.empReady = now + 25; damage = 120; action = "AI used EMP Strike";
        } else if (enemy.energy >= 10) {
          enemy.energy -= 10; enemy.gold += 15; enemy.ultimate = clamp(enemy.ultimate + 5, 0, 100); action = "AI mined +15 gold";
        }
        if (damage > 0) {
          const absorbed = now < next.player.shieldUntil ? Math.min(next.player.shield, damage) : 0;
          next.player.shield -= absorbed;
          next.player.base = Math.max(0, next.player.base - (damage - absorbed));
          next.blocked += absorbed;
          next.log.unshift(`${action} · ${damage - absorbed} damage · ${absorbed} blocked`);
        } else if (action) next.log.unshift(action);
        if (next.seconds === 0 || next.player.base <= 0 || next.enemy.base <= 0) {
          next.result = next.player.base > next.enemy.base ? "win" : next.player.base < next.enemy.base ? "loss" : "draw";
          next.log.unshift("Simulation complete. Review your strategy report.");
        }
        return { ...next, log: next.log.slice(0, 8) };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [session?.mode, session?.result, difficulty]);

  function start(nextMode: Mode) {
    setMode(nextMode);
    setSession(freshSession(nextMode));
    setMessage("");
  }

  function act(action: "mine" | "emp" | "shield" | "raid" | "ultimate") {
    setSession((current) => {
      if (!current || current.result !== "playing") return current;
      const next: Session = { ...current, player: { ...current.player }, enemy: { ...current.enemy }, log: [...current.log], effect: action === "mine" ? "mine" : action === "shield" ? "shield" : action === "emp" || action === "ultimate" ? "magic" : "attack" };
      const p = next.player;
      const now = 300 - next.seconds;
      let damage = 0;
      let label = "";
      if (action === "mine") {
        if (p.energy < 10) { setMessage("Not enough energy. Wait for regeneration."); return current; }
        p.energy -= 10; p.gold += 15; p.ultimate = clamp(p.ultimate + 5, 0, 100); next.mined += 15; label = "You gathered +15 gold";
      } else if (action === "emp") {
        if (p.energy < 35 || p.ultimate < 25 || now < p.empReady) { setMessage("EMP needs 35 energy, 25 Ultimate and its cooldown to be ready."); return current; }
        p.energy -= 35; p.ultimate -= 25; p.empReady = now + 25; damage = 120; label = "You cast an Arcane Bolt";
      } else if (action === "shield") {
        if (p.energy < 25 || now < p.shieldReady) { setMessage("Golden Shield needs 25 energy and its cooldown to be ready."); return current; }
        p.energy -= 25; p.shield = 200; p.shieldUntil = now + 12; p.shieldReady = now + 30; label = "You raised a Royal Ward (200 shield / 12 sec)";
      } else if (action === "raid") {
        if (p.energy < 40 || p.ultimate < 20 || now < p.raidReady) { setMessage("Robot Raid needs 40 energy, 20 Ultimate and its cooldown to be ready."); return current; }
        p.energy -= 40; p.ultimate -= 20; p.raidReady = now + 30; damage = 220; label = "You ordered a Knight Assault";
      } else {
        if (p.ultimate < 100) { setMessage("Ultimate Overdrive requires 100 charge."); return current; }
        p.ultimate = 0; damage = 350; label = "You unleashed Dragonfire";
      }
      if (damage > 0) {
        if (current.mode === "practice") {
          next.enemy.base = Math.max(0, next.enemy.base - damage);
          next.damage += damage;
        } else {
          const absorbed = now < next.enemy.shieldUntil ? Math.min(next.enemy.shield, damage) : 0;
          next.enemy.shield -= absorbed;
          next.enemy.base = Math.max(0, next.enemy.base - (damage - absorbed));
          next.damage += damage - absorbed;
          next.blocked += absorbed;
        }
      }
      next.actions += 1;
      next.log.unshift(`${label}${damage ? ` · ${damage} damage` : ""}`);
      if (next.enemy.base <= 0 && current.mode === "practice") { next.enemy.base = 1000; next.log.unshift("Target destroyed — fresh target deployed."); } else if (next.enemy.base <= 0) next.result = "win";
      setMessage("");
      return { ...next, log: next.log.slice(0, 8) };
    });
  }

  const s = session;
  const time = s ? `${Math.floor(s.seconds / 60).toString().padStart(2, "0")}:${(s.seconds % 60).toString().padStart(2, "0")}` : "05:00";
  const report = s && s.result !== "playing";
  return (
    <section className="ranked-arena solo-arena">
      <KingdomScene variant="training" />
      <span className="section-kicker">SOLO • TRAINING ARENA</span>
      <h2>Train Your Royal Guard.</h2>
      <p>Sharpen your tactics on the royal training grounds or challenge a rival kingdom. Training never changes Ranked results.</p>
      {mode === "menu" && (
        <>
          <div className="solo-mode-card"><strong>🏹 ROYAL TRAINING</strong><p>Practice your royal abilities against a training dummy with no Ranked consequences.</p><button className="ranked-search-button" onClick={() => start("practice")}>ENTER TRAINING GROUNDS</button></div>
          <div className="solo-mode-card"><strong>⚔️ RIVAL KINGDOM</strong><p>A five-minute AI rival that gathers gold, raises wards and launches assaults.</p><label className="solo-difficulty">AI DIFFICULTY <select value={difficulty} onChange={(event) => setDifficulty(event.target.value as typeof difficulty)}><option value="easy">Easy</option><option value="normal">Normal</option><option value="hard">Hard</option></select></label><button className="ranked-search-button" onClick={() => start("ai")}>CHALLENGE THE RIVAL</button></div>
        </>
      )}
      {s && (
        <>
          <div className="ranked-spec-grid">
            <div><span>MODE</span><strong>{s.mode === "ai" ? "AI BATTLE" : "PRACTICE"}</strong></div>
            <div><span>YOUR BASE</span><strong>{s.player.base}</strong></div>
            <div><span>{s.mode === "ai" ? "AI BASE" : "TARGET HP"}</span><strong>{s.enemy.base}</strong></div>
          </div>
          {s.mode === "ai" && <div className="solo-bars"><span>TIME {time}</span><span>AI ENERGY {Math.floor(s.enemy.energy)} · ULT {Math.floor(s.enemy.ultimate)}</span></div>}
          <div className="solo-kingdom-battle">
            <div className="solo-kingdom-status"><span>♜ YOUR KEEP <b>{s.player.base} HP</b></span><span>{s.mode === "ai" ? "♜ RIVAL KEEP" : "🎯 TRAINING TARGET"} <b>{s.enemy.base} HP</b></span></div>
            <KingdomScene variant={s.mode === "ai" ? "battle" : "training"} compact effect={s.effect} />
            <div className="solo-kingdom-status solo-shield-status"><span>{s.player.shield > 0 ? `🛡 ROYAL WARD ${s.player.shield}` : "YOUR ROYAL GUARD"}</span><span>{s.enemy.shield > 0 ? `🛡 ENEMY WARD ${s.enemy.shield}` : (s.mode === "ai" ? "RIVAL ROYAL GUARD" : "PRACTICE DUMMY")}</span></div>
          </div>
          <p>YOUR ENERGY {Math.floor(s.player.energy)}/100 · ULTIMATE {Math.floor(s.player.ultimate)}/100 · GOLD {s.player.gold} · SHIELD {s.player.shield}</p>
          <div className="ranked-battle-actions">
            <button className="ranked-search-button" onClick={() => act("mine")} disabled={s.result !== "playing"}>⛏️ GATHER +15 GOLD</button>
            <button className="ranked-search-button" onClick={() => act("emp")} disabled={s.result !== "playing"}>✨ ARCANE BOLT · 120 DMG</button>
            <button className="ranked-search-button" onClick={() => act("shield")} disabled={s.result !== "playing"}>🛡️ ROYAL WARD</button>
            <button className="ranked-search-button" onClick={() => act("raid")} disabled={s.result !== "playing"}>🐎 KNIGHT ASSAULT · 220 DMG</button>
            <button className="ranked-search-button ranked-ultimate-button" onClick={() => act("ultimate")} disabled={s.result !== "playing"}>🐉 DRAGONFIRE · 350 DMG</button>
          </div>
          {message && <div className="notice-card">{message}</div>}
          <div className="ranked-event-log"><strong>TRAINING LOG</strong>{s.log.map((line, index) => <div className="ranked-event-row" key={index}><span>{line}</span></div>)}</div>
          {report && <div className="solo-report"><strong>STRATEGY REPORT · {s.result.toUpperCase()}</strong><p>Actions: {s.actions} · Damage dealt: {s.damage} · Damage blocked: {s.blocked} · Gold mined: {s.mined}</p><p>{s.damage >= 500 ? "Strong offensive pressure. Keep balancing attacks with energy recovery." : "Try chaining mining with well-timed abilities to build stronger attacks."}</p><button className="ranked-search-button" onClick={() => start(s.mode)}>PLAY AGAIN</button></div>}
          <button className="solo-back-button" onClick={() => { setMode("menu"); setSession(null); setMessage(""); }}>RETURN TO ROYAL GROUNDS</button>
        </>
      )}
      <div className="notice-card">TRAINING ONLY · No RP, Ranked records or season points are changed.</div>
    </section>
  );
}
