/* Guide copy. Recipe counts and perk gates are filled in live from recipes.json;
   `cats` names must match the categories produced by tools/build.py. */
window.GUIDE = [
  {
    id: "caco",
    title: "Alchemy & Cooking",
    sections: [
      {
        id: "caco-perks",
        title: "Alchemy perks",
        intro: "CACO reworks the Alchemy tree. These are the perks that matter for crafting; several gate whole recipe families.",
        perks: [
          ["Alchemist", "Potion strength scales with ranks (3 ranks instead of 5). The first rank unlocks the simplest bombs."],
          ["Naturalist", "Replaces Green Thumb; plants yield more with CACO's harvest amounts."],
          ["Field Alchemist", "Brewing with a portable Mortar & Pestle costs 50% strength; this halves the penalty."],
          ["Anatomist", "Use blood extractors on creatures and a scalpel on dead NPCs to harvest blood and organs."],
          ["Physician", "+15% health regeneration and unlocks poultices and tonics."],
          ["Snakeblood", "Tasting can reveal extra effects, and poison resistance grows the more ingredients you eat."],
          ["Benefactor / Poisoner", "Potions or poisons you brew are 25% stronger."],
          ["Purity", "Strips negative effects from potions and positive ones from poisons. CACO weakens impure brews, so this matters more than in vanilla."],
          ["Concentrated Poisons", "Poisons and waxes last twice as many hits."],
          ["Catalyst", "Master perk: the strongest bombs and the specialty weapon waxes."],
          ["Chymist", "Master perk: distill weak potions into strong ones and refine ingredients into extracts."],
        ],
      },
      {
        id: "caco-stations",
        title: "Stations & tools",
        intro: "Most of CACO's specialty recipes need the <b>Alchemist's Retort</b>. You'll find one at alchemy labs, or buy a portable one from merchants.",
        facts: [
          "<b>Retort</b>: bombs, waxes, distillation, extracts, blood potions, some poultices, and distilled alcohol.",
          "<b>Cooking Pot</b>: most food, broths, poultices, and cleaning bandages with water.",
          "<b>Campfire</b>, <b>Oven</b>, <b>Butter Churn</b>: roasting, baking, and butter/cream.",
          "<b>Crucible</b> turns your single-effect potions into their standard versions so they can go into distillation and wax recipes.",
          "<b>Mortar &amp; Pestle</b>: carrying a better one makes your potions stronger. You can also use one from your inventory to brew anywhere, at reduced strength.",
        ],
      },
      {
        id: "bombs",
        title: "Bombs",
        intro: "Throwable fire, frost and shock bombs that hit an area and keep damaging over time. Each comes in three tiers.",
        cats: ["Bombs"],
        facts: [
          "You can drop bombs as traps and set them off with spells, arrows or other explosions.",
          "Blocking while holding a bomb can set it off. Don't throw it too close to yourself.",
          "Shock bombs can briefly disable Dwarven automatons.",
        ],
      },
      {
        id: "waxes",
        title: "Weapon waxes",
        intro: "Poison coatings that last for many hits. Each hit is weaker than a normal poison, but the coating lasts about ten times longer. Recipes combine a standard poison with a wax base (Beeswax, Troll Tallow, Dreugh Wax…).",
        cats: ["Weapon Waxes"],
        facts: [
          "Concentrated Poisons doubles the hit count.",
          "Use the Crucible to turn your own poisons into standard ones that wax recipes accept.",
        ],
      },
      {
        id: "distill",
        title: "Distillation & extracts",
        intro: "With Chymist, combine two weaker potions into one stronger potion at the Retort, one tier at a time (e.g. Weak → Standard → Potent → Malign → Deadly poisons). Extracts refine common ingredients plus Distilled Alcohol into a concentrated form.",
        cats: ["Distillation", "Extracts", "Distilled Alcohol"],
        facts: [
          "Distilled Alcohol, made from ale, mead or wine at the Retort, is used in extracts, stronger bombs and sterilizing bandages.",
        ],
      },
      {
        id: "medical",
        title: "Poultices & bandages",
        intro: "Healing for characters who don't want to drink potions or cast spells. They only work while you're injured and can't be used in combat.",
        cats: ["Poultices & Tonics", "Bandages"],
        facts: [
          "Make bandages from Linen Wraps at a tanning rack. Clean dirty bandages with water at a cooking pot, or with Distilled Alcohol at a Retort.",
          "Poultices need Physician. You apply them to bandages and wear them.",
        ],
      },
      {
        id: "blood",
        title: "Blood alchemy",
        intro: "Anatomist lets you collect racial blood from NPCs. Three samples of one race make a Potion of Blood, which vampires can drink. Retort recipes turn CACO's blood potions back into the vanilla ones.",
        cats: ["Blood Alchemy"],
      },
      {
        id: "cooking",
        title: "Cooking & food",
        intro: "A full food overhaul. You can butcher almost any animal, and there are over 100 new dishes. Food gives long-lasting buffs, and the same kind of effect doesn't stack.",
        cats: ["Cooking", "Soups & Stews", "Broths & Bases", "Baking", "Dairy", "Preserved Food", "Ingredient Processing", "Materials"],
        gates: false,
        facts: [
          "Soups and stews need water. Fill jugs at wells, or make them for free at a cooking pot.",
          "Broths are a base ingredient for the richer stews. Make a batch first.",
          "Large food splits into portions: a cheese wheel gives wedges and a cut of meat gives steaks.",
          "Cooking is its own skill (shown in the MCM). Food gets stronger every 25 levels.",
          "Alcohol effects stack, but drunkenness gets worse over 6 stages.",
        ],
      },
    ],
  },
  {
    id: "ccor",
    title: "Smithing & Crafting",
    sections: [
      {
        id: "ccor-basics",
        title: "How CCOR works",
        intro: "Complete Crafting Overhaul Remastered brings every craftable item under one set of rules. Recipes are grouped into menus at each station, gated by the matching Smithing perk, and much of the system can be switched on or off in the MCM.",
        facts: [
          "Stations show menu toggles at the top of the list, such as <i>[+] ARMOR CLASS</i> or <i>Filter By: MATERIALS</i>, to cut down long lists. This guide leaves those entries out.",
          "Smithing perks gate recipes by material: Steel → Elven/Advanced → Dwarven/Orcish → Glass/Ebony → Daedric, with Dragon Armor at the top.",
          "Some recipes appear only when you carry a required item. If a recipe is missing in game, check what's in your pack.",
          "Use the ★ button above to tick your perks. The recipe list will then lock the recipes you can't make yet.",
        ],
      },
      {
        id: "smelting",
        title: "Smelting & materials",
        intro: "Smelt ores into ingots at the smelter. Many ingots also have bulk recipes (×5, ×10…) so you don't have to click once per ingot.",
        cats: ["Smelting & Materials", "Gems", "Homestead Parts"],
        facts: [
          "Rough gems can be polished at the forge.",
          "Homestead parts (nails, hinges, locks, fittings) also have bulk recipes at the forge.",
        ],
      },
      {
        id: "leather",
        title: "Leather & tanning",
        intro: "Tan hides into leather and cut leather into strips at the tanning rack. CCOR adds fur plates and dark or light leather variants that later recipes need.",
        cats: ["Leather & Tanning", "Clothing"],
      },
      {
        id: "armor-weapons",
        title: "Weapons & armor",
        intro: "Every vanilla, DLC and faction weapon and armor piece gets a consistent recipe. Many have alternate recipes that swap materials, such as fur plate instead of hides.",
        cats: ["Weapons", "Armor", "Arrows & Bolts"],
      },
      {
        id: "jewelry",
        title: "Jewelry",
        intro: "Rings, necklaces, amulets and circlets, including the divine amulets and armored circlets made from helmets.",
        cats: ["Jewelry"],
      },
      {
        id: "breakdown",
        title: "Breakdown & recycling",
        intro: "Melt metal gear back into ingots at the smelter, or cut leather gear back into strips at the tanning rack. It's a good way to turn loot you won't use into materials.",
        cats: ["Breakdown & Recycling"],
        gates: false,
      },
      {
        id: "learning",
        title: "Learning by breakdown",
        intro: "Some styles, such as Ancient Nordic, Falmer and Dwemer, have to be learned. Break down an example piece at the forge to unlock the technique, and the matching recipes become available.",
        cats: ["Learning by Breakdown"],
      },
      {
        id: "tempering",
        title: "Tempering",
        intro: "Improve gear at the grindstone (weapons) or workbench (armor) with one unit of its main material. Improving an <b>enchanted</b> item needs Arcane Blacksmith.",
        cats: ["Tempering"],
        gates: false,
      },
      {
        id: "replicas",
        title: "Artifact replicas & upgrades",
        intro: "Craft unenchanted replicas of unique artifacts to enchant yourself, or upgrade quest rewards (Nightingale gear, Pale Blade…) to their higher-level versions with Arcane Blacksmith.",
        cats: ["Artifact Replicas", "Artifact Upgrades"],
      },
    ],
  },
];
