#!/usr/bin/env python3
"""Build site/data/*.json from the xlsx recipe exports + the raw plugins.

The xlsx files are the primary source for names/categories. When the matching
.esp is present in raw/, COBJ records are joined by EditorID to add the output
count, perk gates and skill requirements, and to resolve names the xlsx left as
raw FormIDs.

  python3 tools/build.py
"""
import json
import os
import re
import sys
from collections import Counter

import openpyxl

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "raw")
OUT = os.path.join(ROOT, "site", "data")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import esp  # noqa: E402

STATIONS = {
    "000A5CB3": "Cooking Pot",
    "01CCA000": "Alchemist's Retort",
    "01CCA003": "Campfire",
    "01CCA004": "Butter Churn",
    "030117F7": "Oven",
    "00088105": "Forge",
    "000A5CCE": "Smelter",
    "000ADB78": "Workbench",
    "00088108": "Grindstone",
    "0007866A": "Tanning Rack",
    "000F46CE": "Skyforge",
    "02005756": "Aetherium Forge",
}

# Vanilla perks referenced by HasPerk conditions (names for perks the plugins
# define themselves are read from the plugins).
PERKS = {
    "000CB40D": "Steel Smithing",
    "000CB40E": "Dwarven Smithing",
    "000CB40F": "Elven Smithing",
    "000CB410": "Orcish Smithing",
    "000CB411": "Glass Smithing",
    "000CB412": "Ebony Smithing",
    "000CB413": "Daedric Smithing",
    "000CB414": "Advanced Armors",
    "0005218E": "Arcane Blacksmith",
    "00052190": "Dragon Armor",
}
AV_NAMES = {10: "Smithing", 16: "Alchemy"}

F_HAS_PERK, F_GET_AV, F_TEMPER_ENCHANTED = 448, 14, 659

FORMID_RE = re.compile(r"FormID ([0-9A-F]{8})")
ID_SUFFIX_RE = re.compile(r"\s*\[ID ([0-9A-F]{8})\]$")


def rows(path, sheet):
    wb = openpyxl.load_workbook(path, read_only=True)
    it = wb[sheet].iter_rows(values_only=True)
    head = next(it)
    return [dict(zip(head, r)) for r in it if any(r)]


def sheets(path, skip):
    wb = openpyxl.load_workbook(path, read_only=True)
    return [ws.title for ws in wb.worksheets if ws.title not in skip]


def parse_inputs(s):
    out = []
    for part in (s or "").split(" + "):
        m = re.match(r"(\d+)× (.+)", part.strip())
        if m:
            out.append([m.group(2).strip(), int(m.group(1))])
    return out


def humanize_edid(edid):
    s = re.sub(r"_?(CCO|CCOR|KRY)$", "", edid)
    s = re.sub(r"^(DLC\d(LD)?_?|BYOH|CACO_|CCOR?_)", "", s)
    s = re.sub(r"^(Recipe|Temper|Breakdown)(Weapon|Armor|Jewelry|Misc|Ingot|Arrow)?", "", s)
    s = s.replace("_", " ")
    s = re.sub(r"(?<=[a-z])(?=[A-Z0-9])|(?<=[A-Z])(?=[A-Z][a-z])", " ", s)
    return re.sub(r"\s+", " ", s).strip()


class Names:
    """FormID -> display name, from plugins then the vanilla item map."""

    def __init__(self, plugins):
        self.plugin = {}
        for p in plugins:
            for fid, (_, _, full) in p.names().items():
                if full:
                    self.plugin.setdefault(fid, full)
        vanilla = json.load(open(os.path.join(RAW, "vanilla_map.json")))
        self.vanilla = {k: v for k, v in vanilla.items() if not k.startswith("XX")}
        # DLC items are stored as XX + 6 digits; any of 02/03/04 can match.
        self.dlc = {k[2:]: v for k, v in vanilla.items() if k.startswith("XX")}
        self.learned = {}

    def get(self, fid):
        if not fid:
            return None
        if fid in self.plugin:
            return self.plugin[fid]
        if fid in self.learned:
            return self.learned[fid]
        if fid in self.vanilla:
            return self.vanilla[fid]
        if fid[:2] in ("02", "03", "04") and fid[2:] in self.dlc:
            return self.dlc[fid[2:]]
        return None


def requirements(plugin, rec, names, perk_names):
    """Turn COBJ conditions into short, player-facing requirement strings."""
    conds = rec["conds"]
    temper_enchanted = any(c["func"] == F_TEMPER_ENCHANTED for c in conds)
    perks, alt, skills, notes = [], False, [], []
    for c in conds:
        if c["func"] == F_HAS_PERK and c["op"] == 0 and c["val"] == 1.0:
            fid = plugin.norm(c["p1"])
            name = perk_names.get(fid) or names.get(fid)
            if temper_enchanted and name == "Arcane Blacksmith":
                notes.append("Enchanted items need Arcane Blacksmith")
                continue
            if not name:
                continue
            if name not in perks:
                perks.append(name)
            if c["flags"] & 0x01:
                alt = True
        elif c["func"] == F_GET_AV and c["op"] == 3 and not (c["flags"] & 0x04):
            av = AV_NAMES.get(c["p1"])
            if av:
                skills.append("%s %d" % (av, int(c["val"])))
    req = []
    if perks:
        req.append((" or " if alt and len(perks) > 1 else " + ").join(sorted(perks)))
    req += skills + notes
    return req


# ---------------------------------------------------------------------------
# Categorisation

CACO_SHEET_CATS = {
    "Bombs": "Bombs",
    "Weapon Waxes": "Weapon Waxes",
    "Extracts": "Extracts",
    "Distillation": "Distillation",
    "Poultices": "Poultices & Tonics",
    "Medical and Tonics": "Poultices & Tonics",
    "Bandages": "Bandages",
    "Blood Alchemy": "Blood Alchemy",
    "Ingredient Processing": "Ingredient Processing",
}


def caco_category(sheet, station, edid):
    if sheet in CACO_SHEET_CATS:
        return CACO_SHEET_CATS[sheet]
    if station == "Alchemist's Retort":
        return "Distilled Alcohol"
    if station in ("Tanning Rack",) or "Bonemeal" in edid or "Misc" in edid:
        return "Materials"
    if "Broth" in edid:
        return "Broths & Bases"
    if re.search(r"Stew|Soup|Ragout", edid):
        return "Soups & Stews"
    if re.search(r"Bread|Pie|Cake|Sweetroll|Tart|Dumpling|Pastry|Muffin|Cookie|Flour", edid):
        return "Baking"
    if "Jerky" in edid or "Dried" in edid or "Salted" in edid:
        return "Preserved Food"
    if re.search(r"Cheese|Butter|Churn|Milk|Cream", edid):
        return "Dairy"
    return "Cooking"


def ccor_category(xcat, edid, station, output):
    e = edid
    if station == "Tanning Rack" and "Breakdown" not in e:
        return "Leather & Tanning"
    if "Breakdown" in e:
        return "Breakdown & Recycling"
    if "Temper" in e:
        return "Tempering"
    if "Learn" in e:
        return "Learning by Breakdown"
    if re.search(r"Gem(Rough|Polished)", e):
        return "Gems"
    if re.search(r"BYOHRecipe(Hinge|Nails|Fittings|Lock)|Buckles", e):
        return "Homestead Parts"
    if "Clothes" in e:
        return "Clothing"
    if "Replica" in e:
        return "Artifact Replicas"
    if "Upgrade" in e:
        return "Artifact Upgrades"
    if "Jewelry" in e or re.search(r"\b(Ring|Necklace|Amulet|Circlet)\b", output or ""):
        return "Jewelry"
    if xcat == "Arrows & Bolts" or re.search(r"Arrow|Bolt", e):
        return "Arrows & Bolts"
    if xcat == "Materials & Components" or "Ingot" in e or station == "Smelter":
        return "Smelting & Materials"
    if "Weapon" in e or "Staff" in e or "Crossbow" in e:
        return "Weapons"
    if "Armor" in e or "Shield" in e:
        return "Armor"
    if "Misc" in e or "Lockpick" in e:
        return "Misc Items"
    return "Other"


# ---------------------------------------------------------------------------


def load_plugin(fname, prefix):
    path = os.path.join(RAW, fname)
    if not os.path.exists(path):
        print("  (no %s: skipping plugin enrichment)" % fname)
        return None
    return esp.Plugin(path, prefix)


def learn_names(xrows, recs_by_edid, names, input_key, output_key):
    """Positional match of xlsx inputs to CNTO entries teaches FormID -> name."""
    for r in xrows:
        rec = recs_by_edid.get(r["edid"])
        if not rec:
            continue
        xin = parse_inputs(r[input_key])
        if len(xin) == len(rec["items"]):
            for (n, _), (fid, _) in zip(xin, rec["items"]):
                if not n.startswith("FormID"):
                    names.learned.setdefault(fid, n)
        out = r[output_key]
        if rec["out"] and out and not ID_SUFFIX_RE.search(out):
            names.learned.setdefault(rec["out"], out)


def main():
    caco_p = load_plugin("caco.esp", 0x05)
    ccor_p = load_plugin("ccor.esp", 0x07)
    plugins = [p for p in (caco_p, ccor_p) if p]
    names = Names(plugins)

    perk_names = dict(PERKS)
    for p in plugins:
        for fid, (typ, _, full) in p.names().items():
            if typ == "PERK" and full:
                perk_names[fid] = full

    def by_edid(p):
        return {r["edid"]: r for r in p.recipes()} if p else {}

    caco_recs, ccor_recs = by_edid(caco_p), by_edid(ccor_p)

    # --- raw rows ----------------------------------------------------------
    caco_x = []
    for sh in sheets(os.path.join(RAW, "caco_recipes.xlsx"), {"README", "Quick Reference"}):
        for r in rows(os.path.join(RAW, "caco_recipes.xlsx"), sh):
            r["sheet"], r["edid"] = sh, r["Recipe EditorID"]
            caco_x.append(r)
    ccor_x = rows(os.path.join(RAW, "ccor_recipes.xlsx"), "All Recipes")
    for r in ccor_x:
        r["edid"] = r["EditorID"]

    learn_names(caco_x, caco_recs, names, "Ingredients / Inputs", "Output")
    learn_names(ccor_x, ccor_recs, names, "Ingredients / Inputs", "Output")

    recipes, unresolved = [], Counter()

    def resolve_inputs(xstr, rec, plugin):
        xin = parse_inputs(xstr)
        if rec and len(xin) == len(rec["items"]):
            res = []
            for (n, q), (fid, _) in zip(xin, rec["items"]):
                if n.startswith("FormID"):
                    n = names.get(fid) or n
                res.append([n, q])
            xin = res
        for n, _ in xin:
            if n.startswith("FormID"):
                unresolved[n] += 1
        return xin

    def resolve_output(xout, rec):
        m = ID_SUFFIX_RE.search(xout or "")
        if not m:
            return xout
        fid = rec["out"] if rec else m.group(1)
        n = names.get(fid) or names.get(m.group(1))
        return n or humanize_edid(rec["edid"] if rec else ID_SUFFIX_RE.sub("", xout))

    def station_name(xst, rec):
        if rec and rec["station"] in STATIONS:
            return STATIONS[rec["station"]]
        m = re.search(r"([0-9A-F]{8})", xst or "")
        if m and m.group(1) in STATIONS:
            return STATIONS[m.group(1)]
        return xst if xst and not m else "Other Station"

    for r in caco_x:
        rec = caco_recs.get(r["edid"])
        st = station_name(r["Station"], rec)
        recipes.append({
            "mod": "caco",
            "cat": caco_category(r["sheet"], st, r["edid"]),
            "out": resolve_output(r["Output"], rec),
            "n": rec["count"] if rec else 1,
            "st": st,
            "in": resolve_inputs(r["Ingredients / Inputs"], rec, caco_p),
            "req": requirements(caco_p, rec, names, perk_names) if rec else [],
            "id": r["edid"],
        })

    skipped = Counter()
    for r in ccor_x:
        e = r["edid"]
        rec = ccor_recs.get(e)
        if e.startswith("CCO_Menu"):
            skipped["menu toggles"] += 1
            continue
        if rec and rec["station"] == "0702BEA9":  # CraftingDisabledRecipe_CCO
            skipped["disabled by CCOR"] += 1
            continue
        if e.startswith("BYOHHouse") or (rec and rec["station"] == "0300A31C"):
            skipped["house building"] += 1
            continue
        if not r["Ingredients / Inputs"]:
            skipped["no inputs"] += 1
            continue
        st = station_name(r["Crafting Station"], rec)
        out = resolve_output(r["Output"], rec)
        recipes.append({
            "mod": "ccor",
            "cat": ccor_category(r["Category"], e, st, out),
            "out": out,
            "n": rec["count"] if rec else 1,
            "st": st,
            "in": resolve_inputs(r["Ingredients / Inputs"], rec, ccor_p),
            "req": requirements(ccor_p, rec, names, perk_names) if rec else [],
            "id": e,
        })

    # --- drop exact duplicates (same mod/output/inputs/station) -------------
    seen, uniq = set(), []
    for r in recipes:
        key = (r["mod"], r["out"], r["st"], json.dumps(sorted(map(tuple, r["in"]))))
        if key in seen:
            skipped["duplicate"] += 1
            continue
        seen.add(key)
        uniq.append(r)
    recipes = uniq

    # --- compact encoding -------------------------------------------------
    items, stations, cats, reqs = {}, {}, {}, {}

    def idx(table, key):
        if key not in table:
            table[key] = len(table)
        return table[key]

    enc = []
    for r in sorted(recipes, key=lambda r: (r["mod"], r["cat"], r["out"].lower())):
        enc.append([
            0 if r["mod"] == "caco" else 1,
            idx(cats, (r["mod"], r["cat"])),
            idx(items, r["out"]),
            r["n"],
            idx(stations, r["st"]),
            [x for n, q in r["in"] for x in (idx(items, n), q)],
            [idx(reqs, q) for q in r["req"]],
            r["id"],
        ])

    ingredients = json.load(open(os.path.join(RAW, "caco-ingredients.json")))
    alchemy = {
        "effects": sorted(ingredients["effects"]),
        "ingredients": [
            {"name": i["name"], "src": i["modsrc"],
             "fx": [[e["name"], e["magnitude"]] for e in i["effects"]]}
            for i in sorted(ingredients["ingredients"], key=lambda i: i["name"])
        ],
    }

    data = {
        "mods": [
            {"id": "caco", "name": "Complete Alchemy & Cooking Overhaul", "short": "CACO"},
            {"id": "ccor", "name": "Complete Crafting Overhaul Remastered", "short": "CCOR", "version": "2.6.4"},
        ],
        "cats": [list(k) for k in cats],
        "stations": list(stations),
        "items": list(items),
        "reqs": list(reqs),
        "recipes": enc,
    }
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, "recipes.json"), "w") as f:
        json.dump(data, f, separators=(",", ":"), ensure_ascii=False)
    with open(os.path.join(OUT, "alchemy.json"), "w") as f:
        json.dump(alchemy, f, separators=(",", ":"), ensure_ascii=False)

    print("recipes: %d  items: %d  cats: %d" % (len(enc), len(items), len(cats)))
    print("skipped:", dict(skipped))
    print("unresolved input FormIDs: %d refs, %d distinct" % (sum(unresolved.values()), len(unresolved)))
    for k, n in Counter((r["mod"], r["cat"]) for r in recipes).most_common():
        print("  %-5s %-26s %d" % (k[0], k[1], n))


if __name__ == "__main__":
    main()
