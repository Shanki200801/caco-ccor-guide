# Hearth & Anvil

A fast, searchable crafting guide for two Skyrim SE mods:

- **CACO**: kryptopyr's *Complete Alchemy & Cooking Overhaul*
- **CCOR**: *Complete Crafting Overhaul Remastered* 2.6.4

Every recipe comes straight from the mods' plugin files, not from wikis.

## What's in it

- **Recipes**: 2,700+ recipes from both mods. Search by output or ingredient, and filter by mod, category or station.
- **Item pages**: for any item, see how it's made and what it's used in. Tap an ingredient chip to jump to it.
- **My perks**: tick your Alchemy and Smithing perks and skill levels. Recipes you can't craft yet get a lock, and you can hide them.
- **Alchemy**: CACO ingredient effects, including the Bruma and Hunterborn patches, with a 3-ingredient potion preview and effect filters.
- **Guide**: how each system works (bombs, waxes, distillation, poultices, blood alchemy, cooking, smelting, breakdown, learning, tempering, replicas). Recipe counts and perk gates are computed from the data.

It's a static site with no framework and no build step at runtime: about 45 KB of gzipped recipe data and one small JS file.

## Data pipeline

```
raw/caco_recipes.xlsx   ─┐
raw/ccor_recipes.xlsx   ─┤
raw/caco.esp  (local)   ─┼─► tools/build.py ─► site/data/recipes.json
raw/ccor.esp  (local)   ─┤                    site/data/alchemy.json
raw/vanilla_map.json    ─┤
raw/caco-ingredients.json┘
```

- The xlsx exports are the base: names, categories and stations.
- `tools/esp.py` is a small TES5/SSE plugin reader. The build joins each COBJ record by EditorID to add **output counts**, **perk gates** (`HasPerk`), **skill requirements** (`GetActorValue`), and FormID-to-name resolution for items the xlsx left unnamed.
- `vanilla_map.json` maps Skyrim.esm and DLC FormIDs to names. It is built from [skyrim_inventory_management](https://github.com/oscaralanpierce/skyrim_inventory_management)'s canonical item lists.
- `caco-ingredients.json` holds ingredient effects from [dhildebr/caco-potion-builder](https://github.com/dhildebr/caco-potion-builder) (LGPL-3.0).

The build drops CCOR's menu-toggle pseudo-recipes, recipes CCOR disables, and exact duplicates. Some items still can't be named because they live in masters the map doesn't cover. Those show as `Unknown item <FormID>`, and in game you can look them up with `help <FormID>`.

The `.esp` files are gitignored. To rebuild with plugin enrichment, copy them in as `raw/caco.esp` and `raw/ccor.esp`, then run:

```sh
pip install openpyxl
python3 tools/build.py
```

## Run locally

```sh
cd site && python3 -m http.server 8000
```

Deploys to GitHub Pages from `site/` on every push to `main`.

## Credits

Built on the idea of [caco-potion-builder](https://github.com/Shanki200801/caco-potion-builder). CACO by kryptopyr, and CCOR by its authors. This guide isn't affiliated with either mod.
