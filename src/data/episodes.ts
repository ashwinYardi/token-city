import type { EpisodeConfig, EpisodeId } from '../types/game';

export const EPISODE_ORDER: EpisodeId[] = [
  'l0-what-is-an-llm',
  'l0-tokens',
  'l0-embeddings',
  'l0-context-window',
];

export const NEXT_UP_IDS = [
  'l0-sampling',
  'l0-api-surface',
  'l0-cost-latency',
  'l0-hallucination',
];

export const EPISODES: Record<EpisodeId, EpisodeConfig> = {
  'l0-what-is-an-llm': {
    id: 'l0-what-is-an-llm',
    number: 1,
    districtName: 'South Gate Bridge',
    landmarkName: 'Rajan’s Probability Toll Bridge',
    landmarkUnlockedText: 'Rajan’s Golden Toll Bridge & Dice Totem is now lit up on your island!',
    bossName: 'Rajan “Two-Dice”',
    bossRole: 'Ex-Tower Gambler & Bridge Boss',
    accentHex: '#e2542b',
    accentSoft: '#fdebe4',
    worldPos: [0, 0, 17],
    storyHook:
      'Rajan got kicked out of the Black Box Tower for rigging casino odds. Right now his gate robot is stuck screaming “STOP STOP STOP” on loop — and city inspectors arrive in 10 minutes.',
    lessonTitle: 'The Robot That Wouldn’t Shut Up',
    lessonStory:
      'Rajan pulls you behind the toll booth. “People think AI thinks like a human. Nope! It just scores every word in its dictionary and rolls weighted dice one word at a time. Twist my Dice Machine and watch it go from boring loop to total lunatic.”',
    practicalTitle: 'Fix My Bot Before the Inspectors Arrive',
    practicalStory:
      'Rajan tosses you his bot’s 60-line Python brain. Run it with your AI agent in your terminal, compare Temperature 0.2, 1.0, and 1.8, watch Top-P chop off the weird tail, and bring Rajan the exact probability.',
    agentPrompt: `I am playing Episode 1 of Token City (Next-Token Prediction, Softmax, Temperature & Top-P).
1. Download or create \`lab_main.py\` from Token City Episode 1 and run \`python3 lab_main.py\`.
2. Show me the exact softmax probabilities for "crashed" vs "responded" at Temp 0.2, Temp 1.0, and Temp 1.8.
3. Explain in simple English why Top-P (0.90) drops "danced" at Temp 1.8 and why Temp 0.0 gave 1/5 unique outputs while Temp 1.0 gave 5/5.
4. Bonus challenge: help me add a Min-P filter to the sampler and test how it behaves on a flat vs sharp probability distribution.`,
    verifyQuestion:
      'From Step 1 of lab_main.py: at Temp 0.2, what percentage probability does “crashed” get?',
    verifyHint: 'Run lab_main.py (or check the Reference Output below). Look at Temp 0.2 -> crashed:',
    verifyPlaceholder: 'e.g. 80.6%',
    verifyAccepted: ['80.6', '80.6%', '81', '81%'],
    verifyProofLabel: 'Softmax T=0.2 → 80.6% · Top-P 0.90 verified',
    toolName: 'The Randomness Dial',
    toolDesc: 'Live Temperature controller (0.0 → 2.0) that shapes how the bridge generates ahead of you.',
    testTitle: 'Escape the Glitch Bridge',
    testControls: 'A / D or ← / → to move · Space to jump · Q / E (or slider) to twist Temperature',
    testGoal:
      'Cross 18 self-building tiles before the rear collapses! Too cold (<0.3) spawns red LOOP WALLS. Too hot (>1.45) scatters chaotic gaps. Stay in the sweet spot (0.7–1.0) to reach the Emerald Gate!',
    badgeName: 'Probability Die',
    badgeGlyph: '🎲',
    streetTitles: {
      Bronze: 'Bridge Runner',
      Silver: 'Softmax Driver',
      Gold: 'Dice Tamer',
      Prismatic: 'Zero-Loop Legend',
    },
    shareInsight:
      'LLMs don’t plan whole answers — they score every next token and roll weighted dice. Temperature reshapes those odds before every single roll.',
  },

  'l0-tokens': {
    id: 'l0-tokens',
    number: 2,
    districtName: 'West Shipping Docks',
    landmarkName: 'Maya’s BPE Container Harbour',
    landmarkUnlockedText: 'Maya’s Harbour Crane & Compressed Dockyard is now alive with sail boats!',
    bossName: 'Maya “The Chopper”',
    bossRole: 'Underground Docks Smuggler',
    accentHex: '#199a62',
    accentSoft: '#e3f7ec',
    worldPos: [-19, 0, -2],
    storyHook:
      'Tower customs drones charge Maya 3.6× extra tax on Hindi crates — and a rival smuggler just snuck past her scanner using a crate marked “strawberry”.',
    lessonTitle: 'The Strawberry Scam',
    lessonStory:
      'Maya opens her broken scanner. “AI never sees letters! A front-door chopper slices words into common puzzle pieces. ‘strawberry’ becomes [str][aw][berry] — hiding two r’s inside one sealed crate!”',
    practicalTitle: 'Beat the Customs Tax',
    practicalStory:
      'Before tonight’s cargo boat sails, run Maya’s real Byte-Level BPE script with your AI agent. Shrink 42 raw UTF-8 bytes down to tight subword crates and audit the Hindi & Emoji tax.',
    agentPrompt: `I am playing Episode 2 of Token City (Tokens, Byte-Level BPE & Token Fertility).
1. Run \`python3 lab_main.py\` for Token City Episode 2.
2. Verify how 8 BPE merges compress 42 raw UTF-8 bytes down to 14 subword tokens (33.3%).
3. Inspect why 'strawberry' splits into [496, 675, 15717] while ' strawberry' (with a leading space) collapses into a single token [73700], and why Hindi drops from 13 -> 5 tokens (-61.5%) in o200k_base.
4. Bonus challenge: help me add encode() and decode() round-trip verification to this BPE tokenizer and test it on 3 tricky strings.`,
    verifyQuestion:
      'From Step 2 of lab_main.py: after 8 BPE merges, 42 raw UTF-8 bytes shrink down to how many tokens?',
    verifyHint: 'Look at Step 2 output: “After 8 BPE merges: ___ tokens (33.3% of original)”',
    verifyPlaceholder: 'e.g. 14',
    verifyAccepted: ['14', '14 tokens'],
    verifyProofLabel: 'BPE 42→14 tokens · Hindi -61.5% verified',
    toolName: 'The BPE Shrink Ray',
    toolDesc: 'Blasts bloated raw-byte crates into compact merged tokens and cracks open sealed armor.',
    testTitle: 'Raid at the Box Factory',
    testControls: 'WASD / Arrows to move · Space to jump lasers · F or Click to fire BPE Shrink Ray',
    testGoal:
      'Shrink 5 oversized raw crates (42B → 14T) while jumping sweeping lasers, then blast the Strawberry Mech’s [berry] armor to expose and hit its 3 hidden ‘r’ cores!',
    badgeName: 'Chopper Crest',
    badgeGlyph: '✂️',
    streetTitles: {
      Bronze: 'Crate Packer',
      Silver: 'Byte Slicer',
      Gold: 'Strawberry Slayer',
      Prismatic: 'BPE Grandmaster',
    },
    shareInsight:
      'AI reads BPE puzzle chunks, not letters. “strawberry” hides two r’s inside token #15717 (“berry”), and upgrading cl100k → o200k cuts Hindi token cost by 61.5%.',
  },

  'l0-embeddings': {
    id: 'l0-embeddings',
    number: 3,
    districtName: 'East Skyway Pier',
    landmarkName: 'Kabir’s Floating Meaning Constellation',
    landmarkUnlockedText: 'Kabir’s Lantern Chai Pier & Floating Vector Islands now glow over the sea!',
    bossName: 'Kabir “The Ghost”',
    bossRole: 'Blindfolded Street Racer & Chai Master',
    accentHex: '#1274b8',
    accentSoft: '#e2f2fc',
    worldPos: [19, 0, -2],
    storyHook:
      'Thick White Fog kills normal street maps at the East Pier. Kabir races straight through it blindfolded because he maps roads by meaning — until a rival planted an Antonym Trap.',
    lessonTitle: 'Coffee vs. Coffin',
    lessonStory:
      'Over cutting chai, Kabir draws a glowing map in the air. “Raw token IDs are dumb — ‘coffee’ sits next to ‘coffin’. Embeddings turn words into GPS coordinates of meaning! Watch out though: opposites like hot and iced chai still sit dangerously close.”',
    practicalTitle: 'Spot the Fake Road',
    practicalStory:
      'Run Kabir’s vector math lab with your AI agent. Measure the exact cosine angle between masala_chai and filter_coffee, expose the iced_chai Antonym Trap (0.8234), and verify king - man + woman = queen.',
    agentPrompt: `I am playing Episode 3 of Token City (Embeddings, Cosine Similarity & The Antonym Trap).
1. Run \`python3 lab_main.py\` for Token City Episode 3.
2. Check the exact cosine similarity & angle between masala_chai and filter_coffee, and explain why iced_chai scores 0.8234 (the Antonym Trap).
3. Verify king - man + woman = queen (1.0000 in this 4D toy vs ~0.73-0.78 in real Word2Vec/GloVe) and why dot_product(L2_norm) == cosine_similarity.
4. Bonus challenge: help me build a tiny two-stage retriever (vector search + simple keyword/rerank filter) that catches the hot vs iced trap.`,
    verifyQuestion:
      'From Step 1 of lab_main.py: what is the cosine similarity between masala_chai and filter_coffee?',
    verifyHint: 'Look at Step 1 output: cosine(masala_chai, filter_coffee) = _____ (4 decimals)',
    verifyPlaceholder: 'e.g. 0.9858',
    verifyAccepted: ['0.9858', '0.986', '0.99', '0.985850'],
    verifyProofLabel: 'Cosine 0.9858 · Antonym Trap 0.8234 verified',
    toolName: 'The Meaning Radar',
    toolDesc: 'Displays live cosine similarity angles above floating islands and flags Antonym Traps.',
    testTitle: 'Skyway Through the Fog',
    testControls: 'WASD / Arrows to run · Space to leap onto the matching Meaning Island',
    testGoal:
      'Cross 5 floating island puzzles in the fog! Follow your Meaning Radar onto the true semantic match — land on a fake or Antonym Trap island and it shatters beneath you!',
    badgeName: 'Compass Star',
    badgeGlyph: '🧭',
    streetTitles: {
      Bronze: 'Pier Scout',
      Silver: 'Vector Pilot',
      Gold: 'Fog Runner',
      Prismatic: 'Latent Navigator',
    },
    shareInsight:
      'Embeddings turn words into meaning coordinates, where dot product = cosine similarity on L2-normalized vectors. But opposites still score high (hot vs iced = 0.8234) — that’s why real RAG needs rerankers.',
  },

  'l0-context-window': {
    id: 'l0-context-window',
    number: 4,
    districtName: 'North Black Box Plaza',
    landmarkName: 'Meera’s 24-Ring Memory Spire',
    landmarkUnlockedText: 'Meera’s Black Box Spire & 24-Ring KV-Cache Beacon now towers over the Great Sea!',
    bossName: 'Meera “24-Seconds”',
    bossRole: 'Cursed Ex-Tower Hacker',
    accentHex: '#7b47c7',
    accentSoft: '#f1e9fc',
    worldPos: [0, 0, -17],
    storyHook:
      'Meera stole the Black Box elevator code (7492) and escaped — but the Tower cursed her suit to forget anything older than 24 steps. She needs you to beat the curse and slash the Tower’s billing trap.',
    lessonTitle: 'The 24-Step Curse',
    lessonStory:
      'Meera slaps sticky notes onto a glass tray. “AI has zero real memory! Your app silently re-pastes the whole chat onto a fixed tray every turn. Anything older than the budget falls off the back — and anything stuck in the dead middle gets ignored!”',
    practicalTitle: 'Save Code 7492 & Cut the Cost',
    practicalStory:
      'Run Meera’s Context Window & KV-Cache lab with your AI agent. Watch code 7492 fall off the 24-word tray on Turn 5, see O(N²) attention explode to 5 billion pairs, and prove Prefix KV Caching cuts cost by 81.0%.',
    agentPrompt: `I am playing Episode 4 of Token City (Context Window, Lost in the Middle & KV Prefix Caching).
1. Run \`python3 lab_main.py\` for Token City Episode 4.
2. Verify why locker code '7492' is evicted by Turn 5 on the 24-word sliding window, and verify the 10-turn billing drop from 19,000 uncached tokens to 3,610 effective tokens (81.0% cheaper) with Prefix KV Caching.
3. Inspect the O(N^2) attention pair explosion from 1k -> 100k tokens and the Liu et al. (2023) U-curve (93.0% start -> 38.7% middle -> 93.0% end).
4. Bonus challenge: help me write a smart Context Compactor that pins key facts like '7492' instead of blind FIFO eviction.`,
    verifyQuestion:
      'From Step 2 of lab_main.py: Prefix KV Caching makes the 10-turn chat what percentage cheaper?',
    verifyHint: 'Look at Step 2 output: “3,610 eff. tokens (____% cheaper!)”',
    verifyPlaceholder: 'e.g. 81%',
    verifyAccepted: ['81', '81%', '81.0', '81.0%'],
    verifyProofLabel: 'KV-Cache -81.0% · 24-word eviction verified',
    toolName: 'The KV-Cache Thruster',
    toolDesc: 'Locks onto blue Save Pads to freeze prefix costs and blast through the middle fog.',
    testTitle: 'The Vanishing Floor',
    testControls: 'WASD / Arrows to sprint · Space to jump · Grab 7492 & stomp blue KV Save Pads',
    testGoal:
      'Grab code 7492 at Tile 1, outrun the 24-step vanishing floor behind you, survive the Lost-in-the-Middle haze, stomp 3 blue KV-Cache Save Pads, and reach the Tower Elevator!',
    badgeName: '24-Ring Seal',
    badgeGlyph: '⏳',
    streetTitles: {
      Bronze: 'Tray Survivor',
      Silver: 'Cache Sprinter',
      Gold: '24-Second Ghost',
      Prismatic: 'Black Box Breacher',
    },
    shareInsight:
      'LLMs are stateless — every chat turn re-sends your history onto a fixed context tray. Keep static prompts at the start for 81% cheaper KV Prefix Caching, and never bury critical facts in the dead middle.',
  },
};

export const HORIZON_ISLANDS = [
  {
    id: 'horizon-l1',
    level: 1,
    name: 'Attention Spire',
    sublabel: 'Level 1 · Inside the Box (9 modules)',
    pos: [-38, 2.5, -26] as [number, number, number],
    accent: '#1274b8',
  },
  {
    id: 'horizon-l2',
    level: 2,
    name: 'Agent Foundry',
    sublabel: 'Level 2 · AI Engineer (9 modules)',
    pos: [38, 3.0, -26] as [number, number, number],
    accent: '#199a62',
  },
  {
    id: 'horizon-l3',
    level: 3,
    name: 'Alignment Lab',
    sublabel: 'Level 3 · Adapter & RLHF/GRPO (9 modules)',
    pos: [-44, 4.0, 12] as [number, number, number],
    accent: '#e59d14',
  },
  {
    id: 'horizon-l4',
    level: 4,
    name: 'Inference Cluster',
    sublabel: 'Level 4 · Production Ops (9 modules)',
    pos: [44, 4.0, 12] as [number, number, number],
    accent: '#7b47c7',
  },
  {
    id: 'horizon-l5',
    level: 5,
    name: 'Pretraining Supercomputer',
    sublabel: 'Level 5 · Train an LLM from Scratch (9 modules)',
    pos: [0, 6.0, -48] as [number, number, number],
    accent: '#e2542b',
  },
  {
    id: 'horizon-frontier',
    level: 6,
    name: 'Frontier Drops ∞',
    sublabel: 'Endless · New AI papers & tools drop forever',
    pos: [0, 9.0, -68] as [number, number, number],
    accent: '#152538',
  },
];

export const AVATAR_ACCENTS = [
  { id: 'coral', label: 'Coral Sail', hex: '#e2542b' },
  { id: 'emerald', label: 'Outset Green', hex: '#199a62' },
  { id: 'cerulean', label: 'Great Sea Blue', hex: '#1274b8' },
  { id: 'gold', label: 'Sun Gold', hex: '#e59d14' },
  { id: 'violet', label: 'Citadel Violet', hex: '#7b47c7' },
];
