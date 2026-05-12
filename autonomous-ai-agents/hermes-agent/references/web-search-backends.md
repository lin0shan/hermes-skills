# Hermes Web Search Backend Configuration

## Available Backends

Hermes supports multiple web search/ extract/ crawl backends. Each requires its own
API key env var. They can be assigned independently to different functions.

| Backend | Env Var | Site | Functions |
|---------|---------|------|-----------|
| Exa | `EXA_API_KEY` | https://exa.ai | search, extract |
| Tavily | `TAVILY_API_KEY` | https://app.tavily.com | search, extract, crawl |
| Parallel | `PARALLEL_API_KEY` | https://parallel.ai | search, extract |
| Firecrawl | `FIRECRAWL_API_KEY` | https://firecrawl.dev | search, extract, crawl |
| Brave (free) | `BRAVE_API_KEY` | https://brave.com/search/api/ | search |
| SearXNG | (self-hosted) | — | search |
| DDGS | (none needed) | — | search |

## Config Keys

```yaml
web:
  backend: ''           # Catch-all: applies to both search + extract
  search_backend: ''    # Override for search only (e.g. "tavily")
  extract_backend: ''   # Override for extract only (e.g. "exa")
```

Priority: `search_backend` > `backend` > auto-detect. Same for `extract_backend`.

## Recommended Pattern: Split Allocation

Use different backends for search and extraction — each API has strengths:

- **Tavily** → search (LLM-optimised, rich snippets, good recall)
- **Exa** → extract (semantic content retrieval, cleaner markdown output)

### Setup Commands

```bash
# 1. Add keys to .env
echo 'TAVILY_API_KEY=your_key' >> ~/.hermes/.env
echo 'EXA_API_KEY=your_key'    >> ~/.hermes/.env

# 2. Set backends
hermes config set web.search_backend tavily
hermes config set web.backend exa          # extract falls back to this

# Verify
hermes config | grep -E "Exa|Tavily"
```

## Pitfall: .env Write Protection

Hermes protects `.env` from direct writes via the `patch`/`write_file` tools.
Use terminal redirect to append keys:
```
echo 'KEY=value' >> "$HOME/.hermes/.env"
```
This requires user approval for the redirect.

## Pitfall: Config Changes Need /reset

New sessions pick up config changes. `/reset` from the current chat, or restart
the gateway if the API key was added while it was running.
