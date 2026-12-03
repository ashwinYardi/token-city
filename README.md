# Token City 3D

**An endless 3D AI learning game — Living Trophy City × AI Badge Passport × Hands-On Zero-to-Hero LLM Curriculum.**

Play live: **https://ashwinyardi.github.io/token-city/**

---

## How It Works (TAVI Loop + 3-Mission Stories)

Every district in **Token City 3D** is run by a quirky street boss with a real AI problem and **3 missions**:

1. **Mission 1 — Lesson (Learn the Trick):** Plain-English story + live interactive mini-lab + full technical Field Guide (Concreteness Fading, Line-by-Line Code Walkthrough, Production Traps, Jargon Decoder).
2. **Mission 2 — Practical with your Agent (Build It For Real):** One-click copyable Agent Mission prompt + runnable stdlib-only Python `lab_main.py` + live output verification check.
3. **Mission 3 — Playable 3D Test:** Real Three.js skill arena where you feel the AI concept directly in gameplay (`Escape the Glitch Bridge`, `Raid at the Box Factory`, `Skyway Through the Fog`, `The Vanishing Floor`).

Clearing a district upgrades its **3D landmark in your Living City**, rolls a **Badge Rarity** (`Bronze` / `Silver` / `Gold` / `Prismatic`) + Street Title, and opens a **1-click Shareable Achievement Card** (`1200×630` PNG for X, `1080×1920` Story PNG for Instagram).

---

## Endless Zero-to-Hero Curriculum (53+ Modules)

Cross-referenced against Stanford CS336, Karpathy's *Zero to Hero* / `nanoGPT`, Sebastian Raschka's *Build an LLM from Scratch*, Chip Huyen's *AI Engineering*, Hugging Face's *Ultra-Scale Playbook*, and Anthropic Engineering.

- **Level 0 · Ground Floor (8 modules):** 4 Playable Now + 4 Next Up
- **Level 1 · Inside the Box (9 modules):** Attention, Transformer Block, RoPE, Training Loop, Pretraining → SFT → Alignment, KV Cache, Logits, Tokenizer Traps, Multimodal
- **Level 2 · AI Engineer (9 modules):** Prompting, Evals, RAG, Chunking, Reranking, Tool Calling & MCP, Agents, Context Engineering
- **Level 3 · Adapter (9 modules):** Fine-tuning, SFT, LoRA/QLoRA & Merging, Datasets, RLHF, DPO, RLVR & GRPO, Reward Hacking, Distillation
- **Level 4 · Operator (9 modules):** Inference Stack, Batching & PagedAttention, Quantization, Speculative Decoding, Caching, Production Ops, Security
- **Level 5 · Builder (9 modules):** GPU Mental Model, FlashAttention Kernels, 5D Parallelism, Scaling Laws, Pretraining Data, MoE, Test-Time Compute, Mixed Precision & Training Stability, **Capstone: Train an LLM from Scratch**
- **Level ∞ · Frontier Drops:** New districts and badges drop continuously as AI evolves.

---

## Local Development & Running Python Labs

```bash
# Run any of the 4 verified Python labs (Python 3 stdlib, zero installs)
python3 lessons/l0-what-is-an-llm/lab_main.py
python3 lessons/l0-tokens/lab_main.py
python3 lessons/l0-embeddings/lab_main.py
python3 lessons/l0-context-window/lab_main.py

# Run the 3D web app locally
npm install
npm run dev

# Sync curriculum & build production site into docs/
npm run build
```
