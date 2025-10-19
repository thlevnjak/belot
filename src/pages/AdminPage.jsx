import React, { useEffect, useState } from "react";
import {
    db,
    STORE_TEAMS,
    STORE_MATCHES,
    STORE_PARTICIPANTS,
    ensureDatabase,
    listDatabases,
    getActiveDatabaseName,
    setActiveDatabaseName,
    deleteEntireDatabase,
} from "../lib/db.js";
import { Card, Button, Badge } from "../components/UI.jsx";

export default function AdminPage() {
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState("");
    const [dbNameInput, setDbNameInput] = useState("");
    const [availableDbs, setAvailableDbs] = useState([]);
    const [activeDb, setActiveDb] = useState(getActiveDatabaseName());

    async function loadDbs() {
        const list = await listDatabases();
        setAvailableDbs(list);
        setActiveDb(getActiveDatabaseName());
    }
    useEffect(() => { loadDbs(); }, []);

    function note(text) { setMsg(text); setTimeout(() => setMsg(""), 3500); }

    async function runSafely(fn, successText) {
        if (busy) return;
        setBusy(true);
        setMsg("");
        try {
            await fn();
            if (successText) note(successText);
        } catch (e) {
            console.error(e);
            setMsg("Greška: " + (e?.message || String(e)));
        } finally {
            setBusy(false);
        }
    }

    const createDb = () =>
        runSafely(async () => {
            const name = (dbNameInput || "").trim();
            if (!name) { alert("Unesi naziv turnira."); return; }
            await ensureDatabase(name);
            setActiveDatabaseName(name);
            await loadDbs();
            location.reload();
        }, "Turnir kreiran i postavljen kao aktivni.");

    const switchDb = (name) =>
        runSafely(async () => {
            setActiveDatabaseName(name);
            await loadDbs();
            location.reload();
        }, "Aktivni turnir promijenjen.");

    const deleteDb = (name) =>
        runSafely(async () => {
            if (!window.confirm(`Obrisati cijeli turnir "${name}"?`)) return;
            await deleteEntireDatabase(name);
            if (getActiveDatabaseName() === name) {
                const rest = (await listDatabases()).filter(n => n !== name);
                const next = rest[0] || "turnir";
                setActiveDatabaseName(next);
            }
            await loadDbs();
            location.reload();
        }, "Turnir obrisan.");

    const clearParticipantsAndMatches = () =>
        runSafely(async () => {
            if (!confirm("Zaista želite obrisati sve runde?")) return;
            await db.clear(STORE_PARTICIPANTS);
            await db.clear(STORE_MATCHES);
        }, "Runde obrisane.");

    const resetTeams = () =>
        runSafely(async () => {
            if (!confirm("Zaista želite resetirati parove (resetiranje podataka o plaćenom upadu i repasažu)?")) return;
            const teams = await db.getAll(STORE_TEAMS);
            for (const t of teams) {
                await db.put(STORE_TEAMS, {
                    ...t,
                    paidEntry: false,
                    repassageUsed: false,
                    repassagePaid: false,
                    byeCount: 0,
                });
            }
        }, "Parovi su resetirani.");

    const clearTeams = () =>
        runSafely(async () => {
            if (!confirm("Zaista želite obrisati sve parove?")) return;
            await db.clear(STORE_TEAMS);
        }, "Tablica parova obrisana.");

    const nukeActiveDb = () =>
        deleteDb(activeDb);

    const hasAnyDb = availableDbs.length > 0;

    return (
        <div className="max-w-4xl mx-auto p-4 md:p-8 space-y-6">
            <header className="flex items-center justify-between">
                <h1 className="text-2xl md:text-3xl font-bold">Administracija</h1>
                {activeDb && <Badge tone="neutral">Aktivni turnir: {activeDb}</Badge>}
            </header>

            <Card title="Turnir">
                <div className="grid gap-4">
                    <div className="grid sm:grid-cols-3 gap-3 items-end">
                        <label className="sm:col-span-2">
                            <div className="text-sm text-gray-700 mb-1">Naziv novog turnira</div>
                            <input
                                className="w-full border rounded-lg px-3 py-2"
                                placeholder="npr. Belot Zagreb"
                                value={dbNameInput}
                                onChange={(e) => setDbNameInput(e.target.value)}
                            />
                        </label>
                        <Button variant="primary" onClick={createDb} disabled={busy}>Kreiraj i koristi</Button>
                    </div>

                    <div className="border-t pt-4">
                        <div className="text-sm text-gray-700 mb-2">Odaberi turnir</div>
                        {!hasAnyDb ? (
                            <div className="text-gray-600">Još nema turnira. Kreiraj novi iznad.</div>
                        ) : (
                            <div className="flex flex-wrap gap-2 items-center">
                                <select
                                    className="border rounded px-2 py-1"
                                    value={activeDb}
                                    onChange={(e) => switchDb(e.target.value)}
                                    disabled={busy}
                                >
                                    {availableDbs.map(name => (
                                        <option key={name} value={name}>{name}</option>
                                    ))}
                                </select>
                            </div>
                        )}
                    </div>

                    <p className="text-xs text-gray-500">
                        Napomena: promjena aktivnog turnira učitava aplikaciju ispočetka kako bi se sve stranice povezale na novi turnir.
                    </p>
                </div>
            </Card>

            {hasAnyDb && (
                <Card title="Čišćenje podataka" right={<Badge tone="warning">Oprez!</Badge>}>
                    <div className="grid sm:grid-cols-2 gap-3">
                        <Button onClick={clearParticipantsAndMatches} disabled={busy}>Obriši sve runde</Button>
                        <Button onClick={resetTeams} disabled={busy}>Resetiraj parove</Button>
                        <Button onClick={clearTeams} variant="danger" disabled={busy}>Obriši sve parove</Button>
                        <Button variant="danger" onClick={nukeActiveDb} disabled={busy}>Obriši aktivni turnir</Button>
                    </div>
                </Card>
            )}

            {msg && (
                <div className="text-sm bg-blue-50 text-blue-800 border border-blue-200 rounded px-3 py-2">
                    {msg}
                </div>
            )}
        </div>
    );
}
