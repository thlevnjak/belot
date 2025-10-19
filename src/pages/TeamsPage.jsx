import React, { useEffect, useMemo, useRef, useState } from "react";
import { db, STORE_TEAMS } from "../lib/db.js";
import { Badge, Card, Button } from "../components/UI.jsx";

function normalizeName(raw) {
    const collapsed = (raw || "").trim().replace(/\s+/g, " ");
    const folded = collapsed.normalize("NFD").replace(/\p{Diacritic}/gu, "");
    return folded.toLocaleLowerCase("hr-HR");
}

export default function TeamsPage() {
    const [teams, setTeams] = useState([]);
    const [editing, setEditing] = useState(null);
    const [form, setForm] = useState({ name: "", paidEntry: false, repassageUsed: false, repassagePaid: false });
    const [bulkMode, setBulkMode] = useState(false);
    const [bulkText, setBulkText] = useState("");

    async function onBulkSubmit(e) {
        e.preventDefault();

        const rawLines = (bulkText || "")
            .split(/\r?\n/)
            .map(s => s.trim())
            .filter(Boolean);

        if (rawLines.length === 0) {
            alert("Unesi barem jedan naziv para.");
            return;
        }

        const seen = new Set();
        const duplicatesInPaste = [];
        const candidatePairs = [];

        for (const name of rawLines) {
            const name_lc = normalizeName(name);
            if (!name_lc) continue;
            if (seen.has(name_lc)) {
                duplicatesInPaste.push(name);
                continue;
            }
            seen.add(name_lc);
            candidatePairs.push({ name, name_lc });
        }

        const existing = await db.getAll(STORE_TEAMS);
        const existingSet = new Set(
            existing.map(t => t.name_lc || normalizeName(t.name))
        );

        const toInsert = [];
        const duplicatesInDB = [];

        for (const p of candidatePairs) {
            if (existingSet.has(p.name_lc)) {
                duplicatesInDB.push(p.name);
                continue;
            }
            toInsert.push({
                name: p.name,
                name_lc: p.name_lc,
                paidEntry: false,
                repassageUsed: false,
                repassagePaid: false,
                createdAt: Date.now(),
                byeCount: 0,
            });
        }

        if (toInsert.length > 0) {
            await db.bulkAdd(STORE_TEAMS, toInsert);
        }

        const lines = [];
        lines.push(`Dodano: ${toInsert.length}.`);

        const skippedTotal = duplicatesInPaste.length + duplicatesInDB.length;
        lines.push(`Preskočeno ukupno: ${skippedTotal}.`);

        if (duplicatesInPaste.length) {
            const list = duplicatesInPaste.slice(0, 15).join(", ");
            lines.push(`— Duplikati u unosu (${duplicatesInPaste.length}): ${list}${duplicatesInPaste.length > 15 ? ", ..." : ""}`);
        }
        if (duplicatesInDB.length) {
            const list = duplicatesInDB.slice(0, 15).join(", ");
            lines.push(`— Već postoje (${duplicatesInDB.length}): ${list}${duplicatesInDB.length > 15 ? ", ..." : ""}`);
        }

        alert(lines.join("\n"));

        setBulkText("");
        setBulkMode(false);
        await refresh();
    }

    const nameInputRef = useRef(null);

    function startEdit(t) {
        setEditing(t);
        setForm({ name: t.name, paidEntry: t.paidEntry, repassageUsed: t.repassageUsed, repassagePaid: t.repassagePaid });
        setTimeout(() => {
            nameInputRef.current?.focus();
        }, 0);
    }

    async function refresh() {
        const t = await db.getAll(STORE_TEAMS);

        let changed = false;
        for (const team of t) {
            if (typeof team.byeCount !== 'number') { team.byeCount = 0; changed = true; }
            if (!team.name_lc) { team.name_lc = normalizeName(team.name); changed = true; }
        }
        if (changed) {
            for (const team of t) await db.put(STORE_TEAMS, team);
        }

        setTeams(t);
    }
    useEffect(() => { refresh(); }, []);

    function resetForm() { setEditing(null); setForm({ name: "", paidEntry: false, repassageUsed: false, repassagePaid: false }); }

    async function onSubmit(e) {
        e.preventDefault();

        const baseName = form.name.trim();
        if (!baseName) return;

        const name_lc = normalizeName(baseName);

        const existing = await db.indexGet(STORE_TEAMS, "by_name_lc", name_lc);
        if (existing && (!editing || existing.id !== editing.id)) {
            alert(`Par s nazivom "${baseName}" već postoji.`);
            return;
        }

        const base = {
            name: baseName,
            name_lc,
            paidEntry: !!form.paidEntry,
            repassageUsed: !!form.repassageUsed,
            repassagePaid: !!form.repassagePaid,
        };

        if (editing) {
            await db.put(STORE_TEAMS, { ...editing, ...base });
        } else {
            await db.add(STORE_TEAMS, { ...base, createdAt: Date.now(), byeCount: 0 });
        }

        resetForm();
        refresh();
    }

    async function remove(id) { await db.delete(STORE_TEAMS, id); refresh(); }

    async function markAllPaid() {
        const all = await db.getAll(STORE_TEAMS);
        const toUpdate = all.filter(t => !t.paidEntry).map(t => ({ ...t, paidEntry: true }));

        if (toUpdate.length === 0) {
            alert("Svi parovi već imaju označen 'Upad plaćen'.");
            return;
        }

        if (!confirm(`Označiti 'Upad plaćen' za ${toUpdate.length} par(ova)?`)) return;

        for (const rec of toUpdate) {
            await db.put(STORE_TEAMS, rec);
        }

        await refresh();
    }

    return (
        <div className="max-w-5xl mx-auto p-4 md:p-8 space-y-6">
            <header className="flex items-center justify-between">
                <h1 className="text-2xl md:text-3xl font-bold">Parovi</h1>
            </header>

            <Card
                title={editing ? "Uredi par" : "Dodaj par"}
                right={
                    <div className="flex items-center gap-2">
                        <Badge tone="neutral">{teams.length} ukupno</Badge>
                        <Button onClick={() => setBulkMode(b => !b)}>
                            {bulkMode ? "Unos jednog para" : "Unesi više parova odjednom"}
                        </Button>
                    </div>
                }>
                {bulkMode ? (
                    <form onSubmit={onBulkSubmit} className="grid md:grid-cols-3 gap-2">
                        <textarea
                            className="md:col-span-3 border rounded-lg px-3 py-2 min-h-[160px]"
                            placeholder={`Unesi nazive parova, jedan po liniji:\nPar A\nPar B\nPar C`}
                            value={bulkText}
                            onChange={e => setBulkText(e.target.value)}
                        />
                        <div className="flex items-start gap-2">
                            <Button variant="primary" type="submit">Spremi parove</Button>
                            <Button type="button" onClick={() => { setBulkMode(false); setBulkText(""); }}>
                                Odustani
                            </Button>
                        </div>
                        <div className="md:col-span-5 text-sm text-gray-500">
                            Duplikati se automatski preskaču (usporedba po normaliziranom nazivu).
                        </div>
                    </form>
                ) : (
                    <form onSubmit={onSubmit} className="grid grid-cols-2 md:grid-cols-5 gap-3">
                        <input
                            ref={nameInputRef}
                            className="md:col-span-2 border rounded-lg px-3 py-2"
                            placeholder="Naziv para"
                            value={form.name}
                            onChange={e => setForm({ ...form, name: e.target.value })}
                        />
                        <label className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                checked={form.paidEntry}
                                onChange={e => setForm({ ...form, paidEntry: e.target.checked })}
                            /> Plaćen upad
                        </label>
                        <label className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                checked={form.repassageUsed}
                                onChange={e => setForm({ ...form, repassageUsed: e.target.checked })}
                            /> Repašaž iskorišten
                        </label>
                        <label className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                checked={form.repassagePaid}
                                onChange={e => setForm({ ...form, repassagePaid: e.target.checked })}
                            /> Repašaž plaćen
                        </label>
                        <div className="flex items-center gap-2">
                            <Button variant="primary" type="submit">{editing ? "Spremi" : "Dodaj par"}</Button>
                            {editing && <Button onClick={resetForm}>Odustani</Button>}
                        </div>
                    </form>
                )}
            </Card>

            <Card
                title="Popis parova"
                right={
                    <Button onClick={markAllPaid} title="Označi svima 'Upad plaćen'" hidden={teams.length == 0}>
                        Označi svima "Upad plaćen"
                    </Button>
                }>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="text-left border-b">
                                <th>Naziv</th>
                                <th className="text-center">Status</th>
                                <th className="text-center">Akcije</th>
                            </tr>
                        </thead>
                        <tbody>
                            {teams.map((t, i) => (
                                <tr key={t.id} className="border-b last:border-0">
                                    <td className="font-medium">{t.name}</td>
                                    <td className="space-x-2 text-center">
                                        <Badge tone={t.paidEntry ? "success" : "danger"}>{t.paidEntry ? "Upad plaćen" : "Upad nije plaćen"}</Badge>
                                        <Badge tone={t.repassageUsed ? "warning" : "neutral"}>{t.repassageUsed ? "Repašaž iskorišten" : "Repašaž nije iskorišten"}</Badge>
                                        <Badge tone={t.repassagePaid ? "success" : (t.repassageUsed ? "danger" : "neutral")}>{t.repassagePaid ? "Repašaž plaćen" : "Repašaž nije plaćen"}</Badge>
                                    </td>
                                    <td className="text-center space-x-2">
                                        <Button onClick={() => startEdit(t)}>Uredi</Button>
                                        <Button variant="danger" onClick={() => remove(t.id)}>Obriši</Button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Card>
        </div>
    );
}