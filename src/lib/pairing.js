export function pairKey(a, b) { const x = Math.min(a,b), y = Math.max(a,b); return `${x}-${y}`; }
export function shuffled(arr){ const a=[...arr]; for(let i=a.length-1;i>0;i--){const j=(Math.random()*(i+1))|0; [a[i],a[j]]=[a[j],a[i]];} return a; }

export function usedPairsFrom(matches){
  const used = new Set();
  for (const m of matches) {
    if (m.team1Id == null || m.team2Id == null) continue;
    if (m.team1Id === -1 || m.team2Id === -1) continue;
    used.add(pairKey(m.team1Id, m.team2Id));
  }
  return used;
}

export function nonRepeatingPairings(teamIds, usedPairs){
  const ids = teamIds.length % 2 === 1 ? [...teamIds, -1] : [...teamIds];
  const usedLocal = new Set();
  function backtrack(rem, acc){
    if(rem.length===0) return acc;
    const a = rem[0];
    const rest = rem.slice(1);
    const options = shuffled(rest);
    for (const b of options){
      const isBye = (a===-1 || b===-1);
      const key = isBye ? null : pairKey(a,b);
      if (!isBye && (usedPairs.has(key) || usedLocal.has(key))) continue;
      const res = backtrack(rest.filter(x=>x!==b), [...acc,[a,b]]);
      if (res){ if(key) usedLocal.add(key); return res; }
    }
    return null;
  }
  return backtrack(ids, []);
}

export function chooseByeCandidate(teamIds, teamsById){
  const sorted = [...teamIds].sort((a,b)=> (teamsById[a]?.byeCount||0) - (teamsById[b]?.byeCount||0));
  const min = (teamsById[sorted[0]]?.byeCount||0);
  const bucket = sorted.filter(id => (teamsById[id]?.byeCount||0) === min);
  return bucket[(Math.random()*bucket.length)|0];
}

export function pairingsWithFallback(teamIds, usedPairs) {
    const ids = [...teamIds];
    const strict = nonRepeatingPairings(ids, usedPairs);
    if (strict) return { pairs: strict, repeats: 0 };
    const pool = shuffled(ids);
    const pairs = [];
    let repeats = 0;

    while (pool.length) {
        const a = pool.shift();
        let bIdx = -1;

        for (let i = 0; i < pool.length; i++) {
            const b = pool[i];
            const key = pairKey(a, b);
            if (!usedPairs.has(key)) { bIdx = i; break; }
        }
        if (bIdx === -1) {
            bIdx = 0;
            const key = pairKey(a, pool[0]);
            if (usedPairs.has(key)) repeats++;
        }

        const b = pool.splice(bIdx, 1)[0];
        pairs.push([a, b]);
    }

    return { pairs, repeats };
}
