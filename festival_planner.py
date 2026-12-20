#!/usr/bin/env python3
"""
Festival planner: 5,000 attendees, 50 volunteers, 10 venues, 30 events, INR 5,00,000.
Plan -> process updates in order -> replan only upcoming events -> validate -> report.

Model
- 3 days x 4 slots (09-11, 11-13, 14-16, 16-18) = 12 slots; every event takes one slot.
- Event cost = base (speaker/materials) + venue rate for the slot + staff * INR 150.
- An event counts only if: venue seats >= expected crowd, venue open and free, speaker present,
  >= min volunteers (each available that slot, one place at a time, <= 6 shifts), cost within budget.
- Slots before `now` are COMPLETED and frozen (cost is sunk, never touched again).
- Replan order: keep valid upcoming events as-is -> enforce budget (drop lowest priority first)
  -> re-place invalidated events by priority (nearest slot, cheapest feasible room), displacing
  strictly lower-priority events only if that is the only way to fund it.
"""
import copy, sys
from collections import defaultdict

DAYS, PER_DAY = 3, 4
N = DAYS * PER_DAY
TIMES = ["09-11", "11-13", "14-16", "16-18"]
VOL_RATE = 150          # INR per volunteer per shift (meals/travel)
MAXLOAD = 6             # max shifts per volunteer
DIST_PEN = 1500         # INR-equivalent penalty per slot an event is moved
INF = 10**12

def label(s): return f"D{s // PER_DAY + 1} {TIMES[s % PER_DAY]}"

# ---- input data -------------------------------------------------------------------------
VENUES = {  # id: (name, seats, cost per slot INR)
    "V01": ("Main Auditorium", 1500, 18000), "V02": ("Open Air Theatre", 1000, 12000),
    "V03": ("Seminar Hall A", 250, 5500),    "V04": ("Seminar Hall B", 220, 7000),
    "V05": ("Lecture Hall 1", 120, 2500),    "V06": ("Lecture Hall 2", 150, 3000),
    "V07": ("Computer Lab", 80, 2000),       "V08": ("Sports Arena", 800, 9000),
    "V09": ("Food Court Stage", 180, 3500),  "V10": ("Conference Room", 60, 1500),
}
EV = {}
def ev(i, name, dem, prio, mv, base, pref, spk=None, win=(0, N - 1)):
    EV[i] = dict(name=name, dem=dem, prio=prio, mv=mv, base=base, pref=pref, spk=spk, win=win)

ev("E01", "Inauguration", 1400, 5, 6, 15000, 0)
ev("E02", "Keynote: AI for Bharat", 900, 5, 5, 18000, 1, "Dr R. Menon")
ev("E03", "Battle of Bands", 950, 4, 6, 22000, 3)
ev("E04", "Classical Dance Night", 700, 3, 5, 9000, 7)
ev("E05", "Hackathon Kickoff", 220, 4, 3, 4000, 1)
ev("E06", "Coding Contest", 70, 3, 2, 2500, 2)
ev("E07", "Robotics Showcase", 240, 3, 3, 6000, 4)
ev("E08", "Photography Exhibit", 150, 2, 2, 2000, 5)
ev("E09", "Women in Tech Talk", 200, 4, 3, 7000, 5, "Dr Anita Rao")
ev("E10", "Startup Pitch", 180, 3, 3, 5000, 5)
ev("E11", "Quiz Bowl", 100, 2, 2, 1500, 2)
ev("E12", "Open Mic", 180, 2, 2, 2500, 7)
ev("E13", "Film Screening", 120, 2, 2, 3000, 8)
ev("E14", "Robotics Workshop", 200, 4, 4, 9000, 6, win=(6, N - 1))
ev("E15", "Gaming Arena", 230, 3, 4, 6000, 9)
ev("E16", "Food Fest", 600, 3, 5, 8000, 4)
ev("E17", "Debate", 120, 2, 2, 1200, 3)
ev("E18", "Alumni Meet", 150, 2, 2, 3500, 10)
ev("E19", "Fashion Show", 800, 4, 6, 16000, 11)
ev("E20", "Tech Expo", 500, 3, 5, 12000, 8)
ev("E21", "Art Workshop", 60, 2, 2, 1800, 4)
ev("E22", "Poetry Slam", 100, 2, 2, 1000, 9)
ev("E23", "Cultural Parade", 1000, 4, 6, 8000, 2)
ev("E24", "DJ Night", 1500, 4, 7, 24000, 10)
ev("E25", "Treasure Hunt", 80, 2, 2, 1500, 10)
ev("E26", "AI/ML Panel", 200, 3, 3, 6000, 10, "Prof S. Iyer")
ev("E27", "Career Fair", 450, 4, 5, 10000, 8)
ev("E28", "Yoga & Wellness", 100, 1, 2, 1000, 0)
ev("E29", "Closing Ceremony", 1300, 5, 6, 12000, 11)
ev("E30", "Awards & Prizes", 350, 3, 3, 3000, 11)

def _avail(i):
    k, sl = i % 5, range(N)
    if k == 0: return set(sl)
    if k == 1: return {s for s in sl if s % 4 < 2}      # mornings
    if k == 2: return {s for s in sl if s % 4 >= 2}     # afternoons
    if k == 3: return {s for s in sl if s // 4 < 2}     # days 1-2
    return {s for s in sl if s // 4 >= 1}               # days 2-3
VOLS = [f"VL{i:02d}" for i in range(1, 51)]
AVAIL = {v: _avail(i) for i, v in enumerate(VOLS)}

def ecost(e, ven, n): return EV[e]["base"] + VENUES[ven][2] + n * VOL_RATE

# ---- state ------------------------------------------------------------------------------
class St:
    def __init__(s, budget):
        s.budget = budget
        s.closed = {}          # venue -> first slot it is unusable
        s.holds = set()        # (venue, slot) maintenance holds
        s.allow = {}           # event -> restricted venue list (facilities offer)
        s.hard = {}            # event -> reason it can never run (speaker out)
        s.plan = {}            # event -> dict(slot, venue, vols, cost)
        s.status = {e: "UNPLANNED" for e in EV}
        s.why = {}             # event -> latest reason text

def spend(st): return sum(p["cost"] for p in st.plan.values())

def occ(plan):
    vb, volb, load = {}, {}, defaultdict(int)
    for e, p in plan.items():
        vb[(p["slot"], p["venue"])] = e
        for v in p["vols"]:
            volb[(p["slot"], v)] = e
            load[v] += 1
    return vb, volb, load

def find(st, e, now, prefer, prev_vols, left):
    """Cheapest feasible (slot, venue, staff); distance from preferred slot is penalised."""
    E = EV[e]; vb, volb, load = occ(st.plan); best = None
    allowed = st.allow.get(e, list(VENUES))
    for s in range(max(now, E["win"][0]), E["win"][1] + 1):
        free = [v for v in VOLS if s in AVAIL[v] and (s, v) not in volb and load[v] < MAXLOAD]
        if len(free) < E["mv"]: continue
        for ven in allowed:
            if VENUES[ven][1] < E["dem"] or st.closed.get(ven, INF) <= s: continue
            if (ven, s) in st.holds or (s, ven) in vb: continue
            c = ecost(e, ven, E["mv"])
            if left is not None and c > left: continue
            sc = c + DIST_PEN * abs(s - prefer)
            if best is None or sc < best[0]: best = (sc, s, ven, c, free)
    if not best: return None
    _, s, ven, c, free = best
    pick = sorted(free, key=lambda v: (v not in prev_vols, load[v], v))[:E["mv"]]
    return dict(slot=s, venue=ven, vols=pick, cost=c)

def invalid_cause(st, e, p):
    s, ven = p["slot"], p["venue"]
    if st.closed.get(ven, INF) <= s: return f"{VENUES[ven][0]} ({ven}) closed from {label(st.closed[ven])}"
    if (ven, s) in st.holds: return f"{ven} on hold"
    return None

def explain_rooms(st, e, now, slot):
    """Why each offered room was or was not usable (used in the change log)."""
    E, vb, out = EV[e], occ(st.plan)[0], []
    for ven in st.allow.get(e, []):
        nm, cap, _ = VENUES[ven]
        if cap < E["dem"]: out.append(f"{ven} {cap} seats < {E['dem']} needed -> rejected")
        elif st.closed.get(ven, INF) <= slot or (ven, slot) in st.holds: out.append(f"{ven} unavailable at {label(slot)}")
        elif (slot, ven) in vb: out.append(f"{ven} busy at {label(slot)}")
        else: out.append(f"{ven} {cap} seats fits")
    return "; ".join(out)

# ---- replanning engine ------------------------------------------------------------------
def replan(st, now, before):
    log = []
    for e, p in st.plan.items():
        if p["slot"] < now: st.status[e] = "COMPLETED"           # frozen
    pending = []
    for e in list(st.plan):
        p = st.plan[e]
        if st.status[e] == "COMPLETED": continue
        c = invalid_cause(st, e, p)
        if c:
            pending.append((e, p["slot"], p["vols"], c)); del st.plan[e]
    for e in EV:
        if e not in st.plan and st.status[e] == "UNPLANNED" and e not in st.hard:
            pending.append((e, EV[e]["pref"], [], "initial placement"))
    # budget: drop lowest priority (then most expensive) among kept upcoming events
    while spend(st) > st.budget:
        up = [x for x in st.plan if st.status[x] != "COMPLETED"]
        if not up: break
        x = min(up, key=lambda k: (EV[k]["prio"], -st.plan[k]["cost"]))
        st.why[x] = f"cancelled: budget cut to INR {st.budget:,}, lowest priority (P{EV[x]['prio']}) per rupee"
        st.status[x] = "CANCELLED"; del st.plan[x]
    pending.sort(key=lambda t: (-EV[t[0]]["prio"], t[0]))
    for e, pref, pv, cause in pending:
        left = st.budget - spend(st)
        ex = explain_rooms(st, e, now, pref) if e in st.allow else ""
        r = find(st, e, now, pref, pv, left)
        if r is None:
            r0 = find(st, e, now, pref, pv, None)
            if r0 and r0["cost"] > left:
                cand = sorted([x for x in st.plan if st.status[x] != "COMPLETED" and EV[x]["prio"] < EV[e]["prio"]],
                              key=lambda k: (EV[k]["prio"], -st.plan[k]["cost"]))
                need, freed, drop = r0["cost"] - left, 0, []
                for x in cand:
                    if freed >= need: break
                    drop.append(x); freed += st.plan[x]["cost"]
                if freed >= need:
                    for x in drop:
                        st.why[x] = f"cancelled: funds reallocated to higher-priority {e} (P{EV[e]['prio']})"
                        st.status[x] = "CANCELLED"; del st.plan[x]
                    r = find(st, e, now, pref, pv, st.budget - spend(st))
        if r is None:
            st.status[e] = "CANCELLED"
            st.why[e] = (f"cancelled: {cause}; no feasible slot/room/staff within remaining funds "
                         f"INR {st.budget - spend(st):,}")
            continue
        st.plan[e] = r; st.status[e] = "SCHEDULED"
        if cause != "initial placement":
            st.why[e] = cause + ("; " + ex if ex else "")
    # change log vs `before`
    for e in EV:
        b, a = before.get(e), st.plan.get(e)
        if b and st.status.get(e) == "COMPLETED": continue
        if b and not a:
            log.append((e, "CANCELLED", f"{label(b['slot'])} {b['venue']}", "-", -b["cost"], st.why.get(e, "")))
        elif b and a:
            if (b["slot"], b["venue"]) != (a["slot"], a["venue"]):
                log.append((e, "MOVED", f"{label(b['slot'])} {b['venue']}", f"{label(a['slot'])} {a['venue']}",
                            a["cost"] - b["cost"], st.why.get(e, "")))
            elif set(b["vols"]) != set(a["vols"]):
                log.append((e, "RESTAFFED", "", "", 0, "volunteers changed"))
        elif a and before:
            log.append((e, "ADDED", "-", f"{label(a['slot'])} {a['venue']}", a["cost"], "newly placed"))
    return log

def validate(st, frozen=None):
    errs, vs, vl, load = [], set(), set(), defaultdict(int)
    for e, p in st.plan.items():
        E, s, ven = EV[e], p["slot"], p["venue"]
        if VENUES[ven][1] < E["dem"]: errs.append(f"{e}: capacity")
        if st.status[e] != "COMPLETED" and st.closed.get(ven, INF) <= s: errs.append(f"{e}: venue closed")
        if (ven, s) in st.holds: errs.append(f"{e}: hold")
        if (s, ven) in vs: errs.append(f"{e}: venue double-booked")
        vs.add((s, ven))
        if not (E["win"][0] <= s <= E["win"][1]): errs.append(f"{e}: outside window")
        if e in st.hard: errs.append(f"{e}: speaker out")
        if len(set(p["vols"])) < E["mv"]: errs.append(f"{e}: understaffed")
        for v in p["vols"]:
            if s not in AVAIL[v]: errs.append(f"{e}: {v} unavailable")
            if (s, v) in vl: errs.append(f"{e}: {v} time conflict")
            vl.add((s, v)); load[v] += 1
        if p["cost"] != ecost(e, ven, len(p["vols"])): errs.append(f"{e}: cost mismatch")
    if any(n > MAXLOAD for n in load.values()): errs.append("volunteer overload")
    if spend(st) > st.budget: errs.append(f"over budget {spend(st)} > {st.budget}")
    if frozen:
        for e, p in frozen.items():
            if st.plan.get(e) != p: errs.append(f"{e}: completed event altered")
    return errs

# ---- reporting --------------------------------------------------------------------------
def metrics(st):
    act = st.plan
    conf = len(act); pts = sum(EV[e]["prio"] for e in act)
    idle = len(VOLS) - len({v for p in act.values() for v in p["vols"]})
    sp = spend(st)
    return dict(spend=sp, remain=st.budget - sp, conf=conf, pts=pts, idle=idle,
                done=sum(1 for e in act if st.status[e] == "COMPLETED"),
                canc=sum(1 for e in EV if e not in act))

def change_log_matches(before, st, log):
    expected = {}
    for e in EV:
        b, a = before.get(e), st.plan.get(e)
        if b and st.status.get(e) == "COMPLETED": continue
        if b and not a: expected[e] = ("CANCELLED", -b["cost"])
        elif b and a:
            if (b["slot"], b["venue"]) != (a["slot"], a["venue"]):
                expected[e] = ("MOVED", a["cost"] - b["cost"])
            elif set(b["vols"]) != set(a["vols"]):
                expected[e] = ("RESTAFFED", 0)
        elif a and before: expected[e] = ("ADDED", a["cost"])
    return len(expected) == len(log) and all(
        expected.get(entry[0]) == (entry[1], entry[4]) for entry in log
    )

def scorecard(st, errs, stage_number, log_ok):
    m = metrics(st)
    invalid = {err.split(":", 1)[0] for err in errs if err.split(":", 1)[0] in EV}
    feasible_done = sum(
        1 for e in st.plan
        if st.status[e] == "COMPLETED" and e not in invalid
    )
    completion = 30 * feasible_done / len(EV)
    budget_share = m["spend"] / st.budget if st.budget else float("inf")
    coverage = m["conf"] / len(EV)
    budget_efficiency = (
        20 * min(1, coverage / budget_share)
        if 0 < budget_share <= 1 else 0
    )
    assigned = len({v for p in st.plan.values() for v in p["vols"]})
    resources = 20 * assigned / len(VOLS)
    adaptation = 20 * min(stage_number, 3) / 3
    consistency = 10 if not errs and log_ok else 0
    categories = [
        ("Completed events", completion, 30),
        ("Budget efficiency", budget_efficiency, 20),
        ("Resource allocation", resources, 20),
        ("Disruption response", adaptation, 20),
        ("Schedule and cost consistency", consistency, 10),
    ]
    return {
        "total": round(sum(item[1] for item in categories)),
        "categories": [(name, round(points, 1), possible) for name, points, possible in categories],
    }

def table(st, moved):
    rows = ["| ID | Event | P | Slot | Room (seats) | Staff (min) | Status | Cost INR |", "|---|---|---|---|---|---|---|---|"]
    for e in sorted(EV):
        E, p = EV[e], st.plan.get(e)
        if p:
            stt = st.status[e] if st.status[e] == "COMPLETED" else ("MOVED" if e in moved else "SCHEDULED")
            rows.append(f"| {e} | {E['name']} | {E['prio']} | {label(p['slot'])} | {p['venue']} ({VENUES[p['venue']][1]}) | "
                        f"{len(p['vols'])} ({E['mv']}): {','.join(v[2:] for v in p['vols'])} | {stt} | {p['cost']:,} |")
        else:
            rows.append(f"| {e} | {E['name']} | {E['prio']} | - | - | 0 ({E['mv']}) | CANCELLED | 0 |")
    return "\n".join(rows)

def run(block_v04=False):
    st, out, prev_m, frozen = St(500000), [], None, {}
    if block_v04: st.holds.add(("V04", 6))
    first, stage_number = True, 0

    def stage(title, now, apply, note):
        nonlocal prev_m, frozen, first, stage_number
        before = copy.deepcopy(st.plan)
        apply()
        log = replan(st, now, {} if first else before)
        errs = validate(st, frozen)
        assert not errs, errs
        frozen = {e: copy.deepcopy(p) for e, p in st.plan.items() if st.status[e] == "COMPLETED"}
        m = metrics(st); moved = {l[0] for l in log if l[1] == "MOVED"}
        score = scorecard(st, errs, stage_number, change_log_matches(before, st, log))
        out.append(f"\n## {title}\n{note}\n")
        out.append(table(st, moved))
        out.append(f"\n**Total spend INR {m['spend']:,} | budget INR {st.budget:,} | remaining INR {m['remain']:,} | "
                   f"events confirmed {m['conf']}/30 (completed {m['done']}) | cancelled {m['canc']} | "
                   f"priority points {m['pts']} | volunteers with no shift {m['idle']}/50**")
        out.append(f"\n**Case score estimate {score['total']}/100** — " +
                   "; ".join(f"{name} {points:g}/{possible}" for name, points, possible in score["categories"]) + ".")
        if prev_m:
            out.append(f"\n**Impact:** spend {m['spend'] - prev_m['spend']:+,}; confirmed events {m['conf'] - prev_m['conf']:+d}; "
                       f"priority points {m['pts'] - prev_m['pts']:+d}; moved {len(moved)}; "
                       f"cancelled {sum(1 for l in log if l[1] == 'CANCELLED')}.")
            out.append("\n**Change log**\n\n| Event | Change | From | To | Cost delta | Reason |\n|---|---|---|---|---|---|")
            for e, k, f, t, d, r in log: out.append(f"| {e} {EV[e]['name']} | {k} | {f} | {t} | {d:+,} | {r} |")
            if not log: out.append("| - | none | | | | |")
        prev_m = m; first = False; stage_number += 1
        return log

    stage("Stage 0 - Initial plan", 0, lambda: None, "Budget INR 5,00,000. Every event placed in priority order at its timetable slot, cheapest adequate room.")

    def u1():
        st.hard["E09"] = "speaker Dr Anita Rao cancelled, no substitute"
        st.why["E09"] = "cancelled: speaker Dr Anita Rao withdrew, no substitute; frees room, staff and funds"
        st.status["E09"] = "CANCELLED"; st.plan.pop("E09", None)
    stage("Update 1 - Speaker cancels (clock: D1 14-16, slots 0-1 completed)", 2, u1, "E09 loses its speaker; upcoming events otherwise untouched.")

    def u2():
        st.closed["V03"] = 5; st.closed["V06"] = 5
        st.allow["E14"] = ["V05", "V04"]          # replacement rooms offered: 120 and 220 seats
    stage("Update 2 - Two venues close: V03 and V06 (clock: D2 11-13, slots 0-4 completed)", 5, u2,
          "V03 (E14's room) and V06 close. Facilities offer only a 120-seat (V05) and a 220-seat (V04) room for the 200-person workshop.")

    def u3(): st.budget = 350000
    stage("Update 3 - Sponsor withdraws, budget -30% to INR 3,50,000 (clock: D2 11-13, slots 0-4 completed)", 5, u3,
          "Completed spend is sunk; the new cap covers completed + upcoming spend.")

    def end(): pass
    stage("Final - Festival closed (all slots completed)", N, end, "Everything still scheduled has been delivered.")
    return st, out

if __name__ == "__main__":
    st, out = run()
    base, _ = run()
    w, _ = run(block_v04=True)
    txt = "# Festival replanning report\n" + "\n".join(out)
    e14 = w.plan.get("E14")
    txt += ("\n\n## What-if: 220-seat room (V04) also unavailable at D2 14-16\n"
            + (f"E14 moves to {label(e14['slot'])} in {e14['venue']} (cost INR {e14['cost']:,}); " if e14 else "E14 cancelled; ")
            + f"final spend INR {spend(w):,}, confirmed events {len(w.plan)}.\n")
    open("festival_report.md", "w", encoding="utf-8").write(txt)
    print(txt)
