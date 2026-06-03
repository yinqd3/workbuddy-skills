# WorkBuddy Skills Collection

A curated collection of [WorkBuddy](https://www.codebuddy.cn/docs/workbuddy/Overview) agent skills — reusable instruction packs that extend an AI assistant with specialized workflows, domain knowledge, and tool integrations.

## Skills Overview

| Skill | Type | Description |
|---|---|---|
| **academic-research** | Pipeline | Full academic research pipeline: deep-research → paper writing → peer review → final polish |
| **frontend-slides** | Tool | Create beautiful HTML presentations from scratch, with 34 design templates |
| **kb-lint** | Utility | Health checks for Obsidian knowledge bases (broken links, orphans, stale status) |
| **mole-mac-tool** | Utility | macOS system maintenance via [Mole CLI](https://github.com/tw93/mole) |
| **pptx-generator** | Tool | Programmatic PowerPoint generation using [PptxGenJS](https://gitbrent.github.io/PptxGenJS/) |
| **superpowers** | Methodology | Engineering methodology pipeline: brainstorming → planning → TDD → review → verification |
| **tool-call-repair** | Library | Validate-then-repair pipeline for LLM tool calling — zero-dependency patches for common schema failures |

## Quick Start

Each skill is a self-contained directory with a `SKILL.md` entry point. To use a skill with WorkBuddy:

1. Copy the skill directory into `~/.workbuddy/skills/`
2. Restart WorkBuddy (or reload skills)
3. The skill is automatically activated based on its trigger phrases

Example:
```bash
cp -r frontend-slides/ ~/.workbuddy/skills/
```

## Skill Details

### academic-research
A 4-skill academic pipeline covering the complete research-to-publication workflow:
- **deep-research** — 13-agent research pipeline with 7 modes (literature review, systematic review, fact-checking, etc.)
- **academic-paper** — 12-agent paper writing pipeline with 10 modes (full paper, outline, revise, abstract, etc.)
- **academic-paper-reviewer** — Multi-perspective peer review simulating 7 independent reviewers
- **academic-pipeline** — End-to-end orchestrator connecting research → writing → review → polish

### frontend-slides
Create beautiful, self-contained HTML presentations with zero dependencies:
- 34 professional design templates (dark/light, editorial, creative, technical)
- Speaker notes support (JSON in script tag)
- Keyboard navigation and auto-scaling
- Export to PDF via Playwright
- Deploy to Vercel with one command

### kb-lint
Obsidian knowledge base health checker. Detects:
- Broken wikilinks
- Orphan pages (zero inbound links)
- Stale status (outdated frontmatter)
- Concept page completeness
- Status consistency across projects

### mole-mac-tool
macOS system maintenance through [Mole CLI](https://github.com/tw93/mole):
- Disk space analysis and cleanup
- App uninstallation (including leftovers)
- System monitoring (CPU, memory, network, temperature)
- Battery health and process management

### pptx-generator
Programmatic PowerPoint creation using PptxGenJS:
- Create presentations from scratch (cover, TOC, content, divider, summary)
- Edit existing PPTX via XML manipulation
- Extract text from PPTX using markitdown
- 5 slide types with design system and common pitfall documentation

### superpowers
Engineering methodology that enforces quality gates at every stage:
- **brainstorming** — Design before code, get approval before implementation
- **test-driven-development** — Write failing tests first, then implementation
- **systematic-debugging** — Root cause analysis before any fix proposal
- **requesting-code-review** — Parallel spec review + quality review
- **verification-before-completion** — Final checklist before marking work done
- And 8 more workflow skills for planning, execution, and delivery

### tool-call-repair
Middleware for LLM tool calling reliability:
- `validate-then-repair` architecture (zero overhead on valid inputs)
- Four common shape repairs (missing fields, type coercion, structure mismatch, extra fields)
- Markdown autolink unwrapping
- Python and TypeScript reference implementations

## Dependencies

Some skills wrap or depend on third-party open-source tools:

| Skill | External Dependency | License |
|---|---|---|
| mole-mac-tool | [Mole CLI](https://github.com/tw93/mole) | MIT |
| pptx-generator | [PptxGenJS](https://gitbrent.github.io/PptxGenJS/) | MIT |
| frontend-slides (export) | [Playwright](https://playwright.dev/) | Apache 2.0 |

## License

MIT License — see [LICENSE](LICENSE) for details.

## Contributing

Skills are WorkBuddy-compatible instruction packs. To contribute:
1. Write your `SKILL.md` with proper frontmatter (name, description, trigger phrases)
2. Include any scripts or reference docs in the same directory
3. Open a PR — keep it focused on one skill per PR

## Author

Created by [@qidongyin](https://github.com/qidongyin)
