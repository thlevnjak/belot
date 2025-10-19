import React, { useEffect, useMemo, useState, useRef } from "react";
import { db, STORE_TEAMS, STORE_MATCHES, STORE_PARTICIPANTS } from "../lib/db.js";
import { Card, Button, Badge } from "../components/UI.jsx";
import { usedPairsFrom, nonRepeatingPairings, chooseByeCandidate } from "../lib/pairing.js";

function parWord(n) {
    const mod10 = n % 10, mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return "par";
    if ([2, 3, 4].includes(mod10) && ![12, 13, 14].includes(mod100)) return "para";
    return "parova";
}

export default function RoundsPage() {
    const [teams, setTeams] = useState([]);
    const [round, setRound] = useState(1);
    const [matches, setMatches] = useState([]);
    const [participants, setParticipants] = useState([]);
    const [repassageChoices, setRepassageChoices] = useState({});
    const [participantRounds, setParticipantRounds] = useState([]);
    const firstLoadRef = useRef(true);
    const [infoMessage, setInfoMessage] = useState("");

    async function refresh() {
        const [t, m] = await Promise.all([
            db.getAll(STORE_TEAMS),
            db.getAll(STORE_MATCHES),
        ]);
        setTeams(t);
        setMatches(m);

        const partsAll = await db.getAll(STORE_PARTICIPANTS);
        const roundsFromParticipants = Array.from(new Set(partsAll.map(p => p.round)));
        setParticipantRounds(roundsFromParticipants);

        const ps = await db.indexAll(STORE_PARTICIPANTS, "by_round", round);
        if (ps.length > 0) setParticipants(ps.map(p => p.teamId));
        else if (round === 1) setParticipants(t.filter(x => x.paidEntry).map(x => x.id));
        else setParticipants([]);
    }

    useEffect(() => { refresh(); }, [round]);

    const matchesThisRound = useMemo(() => matches.filter(m => m.round === round).sort((a, b) => a.tableNumber - b.tableNumber), [matches, round]);
    const teamsById = useMemo(() => Object.fromEntries(teams.map(t => [t.id, t])), [teams]);
    const roundsAvailable = useMemo(() => {
        const s = new Set([
            ...matches.map(m => m.round),
            ...participantRounds
        ]);
        if (s.size === 0) s.add(1);
        if (!s.has(round)) s.add(round);
        return Array.from(s).sort((a, b) => a - b);
    }, [matches, participantRounds, round]);
    const losersThisRound = useMemo(() => {
        const out = [];
        for (const m of matchesThisRound) {
            if (!m.result || m.team1Id === -1 || m.team2Id === -1) continue;
            const a = m.result.t1 ?? 0;
            const b = m.result.t2 ?? 0;
            if (a === b) continue;
            const lose = a > b ? m.team2Id : m.team1Id;
            out.push(lose);
        }
        return out;
    }, [matchesThisRound]);
    const eligibleLosers = useMemo(() => {
        return losersThisRound.filter(id => !teamsById[id]?.repassageUsed);
    }, [losersThisRound, teamsById]);
    const generatedThisRound = useMemo(
        () => matchesThisRound.length > 0,
        [matchesThisRound]
    );

    useEffect(() => {
        if (!firstLoadRef.current) return;

        const haveAnyRounds = matches.length > 0 || participantRounds.length > 0;
        if (!haveAnyRounds) return;

        const all = new Set([
            ...matches.map(m => m.round),
            ...participantRounds,
            1,
        ]);
        const latest = Math.max(...all);

        if (round !== latest) setRound(latest);

        firstLoadRef.current = false;
    }, [matches, participantRounds, round]);

    useEffect(() => {
        const next = { ...repassageChoices };
        let changed = false;
        for (const id of eligibleLosers) {
            if (!next[id]) { next[id] = { used: false, paid: false }; changed = true; }
        }
        for (const id of Object.keys(next)) {
            if (!eligibleLosers.includes(Number(id))) { delete next[id]; changed = true; }
        }
        if (changed) setRepassageChoices(next);
    }, [eligibleLosers]);

    function teamName(id) { if (id === -1) return "SLOBODNI"; return teamsById[id]?.name || `#${id}`; }

    async function generateMatches() {
        if (matches.some(m => m.round === round)) {
            alert("Mečevi za ovu rundu već postoje.");
            return;
        }
        let ids = [...participants];
        if (ids.length === 0) {
            alert("Nema postavljenih parova za ovu rundu. Ako je ovo runda 1, dodaj parove. Inače prvo obradi prethodnu rundu.");
            return;
        }

        let byeTeam = null;
        if (ids.length % 2 === 1) {
            byeTeam = chooseByeCandidate(ids, teamsById);
            ids = ids.filter(x => x !== byeTeam);
        }

        const usedPairs = usedPairsFrom(matches);

        let pairs = nonRepeatingPairings(ids, usedPairs);
        let repeats = 0;

        if (!pairs) {
            const f = (await import("../lib/pairing.js")).pairingsWithFallback(ids, usedPairs);
            pairs = f.pairs;
            repeats = f.repeats;
        }

        if (!pairs || pairs.length === 0) {
            alert("Nije moguće složiti parove. Provjeri sudionike ove runde.");
            return;
        }

        const records = [];
        let table = 1;
        for (const [a, b] of pairs) {
            records.push({ round, tableNumber: table++, team1Id: a, team2Id: b, result: null });
        }
        if (byeTeam != null) {
            records.push({ round, tableNumber: table++, team1Id: byeTeam, team2Id: -1, result: null });
        }

        await db.bulkAdd(STORE_MATCHES, records);

        if (byeTeam != null) {
            const t = teamsById[byeTeam];
            await db.put(STORE_TEAMS, { ...t, byeCount: (t.byeCount || 0) + 1 });
        }

        if (repeats > 0) {
            alert(`[Belot] U ovoj rundi dopušteno ${repeats} ponavljanje parova (nije bilo moguće izbjeći).`);
        }

        refresh();
    }


    const allScored = matchesThisRound.every(m => (m.team1Id === -1 || m.team2Id === -1) || (m.result && m.result.t1 !== m.result.t2));

    async function saveScore(m, t1, t2) {
        if (t1 === t2) { alert("Nema neriješenih – izmijeni rezultat."); return; }
        await db.put(STORE_MATCHES, { ...m, result: { t1, t2 } });
        refresh();
    }

    const canProcess = generatedThisRound && allScored;

    async function processRound() {
        if (!generatedThisRound) { alert("Najprije generiraj mečeve za ovu rundu."); return; }
        if (!allScored) { alert("Unesi rezultate za sve mečeve (bez neriješenih)."); return; }

        const next = new Set();
        const losers = [];

        for (const m of matchesThisRound) {
            if (m.team1Id === -1 || m.team2Id === -1) {
                const adv = m.team1Id === -1 ? m.team2Id : m.team1Id;
                if (adv != null && adv !== -1) next.add(adv);
                continue;
            }
            const a = m.result?.t1 ?? 0;
            const b = m.result?.t2 ?? 0;
            const win = a > b ? m.team1Id : m.team2Id;
            const lose = a > b ? m.team2Id : m.team1Id;
            next.add(win);
            losers.push(lose);
        }

        for (const id of eligibleLosers) {
            const choice = repassageChoices[id];
            if (choice?.used) {
                next.add(id);
                const t = teamsById[id];
                await db.put(STORE_TEAMS, {
                    ...t,
                    repassageUsed: true,
                    repassagePaid: !!choice.paid,
                });
            }
        }

        const records = Array.from(next).map(teamId => ({ round: round + 1, teamId }));
        await db.bulkAdd(STORE_PARTICIPANTS, records);

        if (eligibleLosers.length === 0) {
            setInfoMessage("U ovoj rundi nije bilo parova koje mogu kupiti repasaž.");
        } else {
            setInfoMessage("");
        }

        setRound(round + 1);
    }

    return (
        <div className="max-w-6xl mx-auto p-4 md:p-8 space-y-6">
            <header className="flex items-center justify-between">
                <h1 className="text-2xl md:text-3xl font-bold">Runde i mečevi</h1>
                <div className="flex items-center gap-2">
                    <label className="flex items-center gap-2">Runda:
                        <select
                            className="border rounded px-2 py-1"
                            value={round}
                            onChange={e => setRound(parseInt(e.target.value, 10))}
                        >
                            {roundsAvailable.map(r => (
                                <option key={r} value={r}>{r}</option>
                            ))}
                        </select>
                    </label>
                </div>
            </header>

            <Card title={`Sudionici ove runde (${participants.length} ${parWord(participants.length)})`}>
                {participants.length === 0 ? (
                    <div className="text-gray-600">Nema sudionika za ovu rundu.</div>
                ) : (
                    <div className="flex flex-wrap gap-2">
                        {participants.map(id => <Badge key={id}>{teamName(id)}</Badge>)}
                    </div>
                )}
            </Card>

            <Card title="Mečevi ove runde" right={<Button onClick={generateMatches} disabled={generatedThisRound} title={generatedThisRound ? "Mečevi za ovu rundu već postoje" : ""}>
                Generiraj mečeve
            </Button>}>
                {matchesThisRound.length === 0 ? (
                    <div className="text-gray-600">Još nema mečeva u ovoj rundi.</div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="text-left border-b">
                                    <th className="py-2">Stol</th>
                                    <th>Par 1</th>
                                    <th>Par 2</th>
                                    <th>Rezultat</th>
                                </tr>
                            </thead>
                            <tbody>
                                {matchesThisRound.map(m => <MatchRow key={m.id} m={m} onSave={saveScore} teamName={teamName} />)}
                            </tbody>
                        </table>
                    </div>
                )}
                {allScored && (
                    <div className="mt-4">
                        <div className="grid gap-2">
                            {eligibleLosers.map(id => (
                                <label key={id} className="flex flex-wrap items-center gap-3 border rounded-lg p-2 bg-white">
                                    <span className="font-medium min-w-[10rem]">{teamName(id)}</span>
                                    <span className="flex items-center gap-2">
                                        <input
                                            type="checkbox"
                                            checked={!!repassageChoices[id]?.used}
                                            onChange={e => setRepassageChoices(prev => ({
                                                ...prev,
                                                [id]: { used: e.target.checked, paid: e.target.checked ? !!prev[id]?.paid : false }
                                            }))}
                                        />
                                        <span>Kupuje repasaž</span>
                                    </span>
                                    <span className="flex items-center gap-2">
                                        <input
                                            type="checkbox"
                                            disabled={!repassageChoices[id]?.used}
                                            checked={!!repassageChoices[id]?.paid}
                                            onChange={e => setRepassageChoices(prev => ({
                                                ...prev,
                                                [id]: { ...prev[id], paid: e.target.checked }
                                            }))}
                                        />
                                        <span>Repašaž plaćen</span>
                                    </span>
                                </label>
                            ))}
                        </div>
                    </div>
                )}
                {!generatedThisRound && (
                    <div className="mt-3 text-sm text-gray-600">
                        Za nastavak najprije klikni <span className="font-medium">“Generiraj mečeve”</span>.
                    </div>
                )}
                <div className="mt-4 flex items-center justify-between">
                    <div className="text-sm text-gray-600"></div>
                    <Button variant="primary" onClick={processRound} disabled={!canProcess}>Obradi rundu ➜</Button>
                </div>
            </Card>
        </div >
    );
}

function MatchRow({ m, onSave, teamName }) {
    const [t1, setT1] = useState(m.result?.t1 ?? 0);
    const [t2, setT2] = useState(m.result?.t2 ?? 0);
    useEffect(() => { setT1(m.result?.t1 ?? 0); setT2(m.result?.t2 ?? 0); }, [m.id]);
    const isSaved = m.result && m.result.t1 !== m.result.t2;
    return (
        <tr className="border-b last:border-0">
            <td className="py-2 pr-2 text-gray-500">{m.tableNumber}</td>
            <td className="font-medium">{teamName(m.team1Id)}</td>
            <td className="font-medium">{teamName(m.team2Id)}</td>
            <td>
                {(m.team1Id === -1 || m.team2Id === -1) ? (
                    <Badge tone="neutral">SLOBODNI</Badge>
                ) : (
                    <div className="flex items-center gap-2">
                        <input
                            type="number"
                            className="w-20 border rounded px-2 py-1"
                            value={t1}
                            onChange={e => setT1(parseInt(e.target.value || "0", 10))}
                        />
                        <span className="text-gray-500">:</span>
                        <input
                            type="number"
                            className="w-20 border rounded px-2 py-1"
                            value={t2}
                            onChange={e => setT2(parseInt(e.target.value || "0", 10))}
                        />
                        <Button onClick={() => onSave(m, t1, t2)}>Spremi</Button>

                        {isSaved && (
                            <span className="ml-1 text-green-600" title="Rezultat spremljen">✓</span>
                        )}
                    </div>
                )}
            </td>
        </tr>
    );
}