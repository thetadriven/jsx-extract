# jsx-extract-ast

AST-aware JSX component extraction tool for large file refactoring.

## Problem

Claude Code's `Edit` tool requires loading entire files into context and uses string matching, which:
- Consumes 30K+ tokens for 1500-line files
- Can't reliably find matching JSX tags
- Causes Vercel build errors from mismatched tags
- Is 100x slower than AST-based extraction

## Solution

`jsx-extract` uses Tree-sitter to parse JSX semantically:
- **Fast**: No context window bloat, processes files in ~100ms
- **Accurate**: Finds matching tags via AST, not line counting
- **Safe**: Validates structure before modifying
- **Integrated**: Works as CLI tool or MCP server for Claude Code

## Installation

```bash
npm install --save-dev jsx-extract-ast
```

## CLI Usage

```bash
# Extract component by conditional selector
npx jsx-extract component src/app/page.tsx "ClaudeSetupBlock" \
  --selector "showClaudeSetup" \
  --output src/components/ClaudeSetupBlock.tsx

# Find matching closing tag
npx jsx-extract find-tag src/app/page.tsx --line 771

# Validate JSX structure
npx jsx-extract validate src/app/page.tsx
```

## MCP Server (Claude Code Integration)

### Register the server:

```bash
claude mcp add jsx-extract npx jsx-extract-ast mcp
```

### Available tools:

- `mcp__jsx-extract__extract_component` - Extract JSX block to new file
- `mcp__jsx-extract__find_matching_tag` - Find closing tag for selection
- `mcp__jsx-extract__validate_jsx` - Verify structure before editing

### Auto-approve in `~/.config/claude-code/settings.json`:

```json
{
  "autoApproveTools": [
    "mcp__jsx-extract__extract_component",
    "mcp__jsx-extract__find_matching_tag",
    "mcp__jsx-extract__validate_jsx"
  ]
}
```

## Example

**Before** (Claude Code Read/Edit approach):
```
Read(setup/page.tsx) // 30K tokens
Edit(...) // Another 30K tokens
Total: 60K tokens, 5+ seconds
```

**After** (jsx-extract):
```
mcp__jsx-extract__extract_component({
  file: "setup/page.tsx",
  componentName: "ClaudeSetupBlock",
  selector: "showClaudeSetup"
})
Total: ~100 tokens, <1 second
```

## How It Works

1. **Parse**: Tree-sitter builds AST of your JSX file
2. **Query**: Find component by semantic selector (e.g., conditional name)
3. **Extract**: Copy entire block from opening to closing tag
4. **Validate**: Ensure no orphaned tags or broken nesting
5. **Replace**: Insert import + component reference in original file

## Versioning

Follows semver:
- `0.x.x` - Pre-release, breaking changes possible
- `1.0.0` - Stable API
- `1.x.x` - New features, backward compatible
- `2.0.0` - Breaking changes

## License

MIT
