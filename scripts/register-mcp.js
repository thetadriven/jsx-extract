#!/usr/bin/env node

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

/**
 * Auto-register jsx-extract as an MCP server with Claude Code
 * Runs on postinstall to make the tool immediately available
 */

const SERVER_NAME = 'jsx-extract';
const PACKAGE_NAME = 'jsx-extract-ast';

function log(message) {
  console.log(`[jsx-extract MCP] ${message}`);
}

function getClaudeConfigPath() {
  const homeDir = os.homedir();
  return path.join(homeDir, '.config', 'claude-code', 'mcp_config.json');
}

function isClaudeCodeInstalled() {
  try {
    execSync('claude --version', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function isMCPAlreadyRegistered() {
  const configPath = getClaudeConfigPath();

  if (!fs.existsSync(configPath)) {
    return false;
  }

  try {
    const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    return config.mcpServers && config.mcpServers[SERVER_NAME];
  } catch {
    return false;
  }
}

function registerMCPServer() {
  try {
    log('Registering MCP server with Claude Code...');

    // Use claude mcp add command
    execSync(`claude mcp add ${SERVER_NAME} npx ${PACKAGE_NAME} mcp`, {
      stdio: 'inherit'
    });

    log('✅ Successfully registered jsx-extract MCP server');
    log('   Available tools:');
    log('   - mcp__jsx-extract__find_matching_tag');
    log('   - mcp__jsx-extract__extract_component');
    log('   - mcp__jsx-extract__validate_jsx');

    return true;
  } catch (error) {
    log(`⚠️  Failed to register MCP server: ${error.message}`);
    log('   You can manually register with:');
    log(`   claude mcp add ${SERVER_NAME} npx ${PACKAGE_NAME} mcp`);
    return false;
  }
}

function main() {
  // Skip in CI environments
  if (process.env.CI || process.env.CONTINUOUS_INTEGRATION) {
    log('Skipping MCP registration in CI environment');
    return;
  }

  // Check if Claude Code is installed
  if (!isClaudeCodeInstalled()) {
    log('Claude Code not found - skipping MCP registration');
    log('Install Claude Code from: https://claude.com/claude-code');
    return;
  }

  // Check if already registered
  if (isMCPAlreadyRegistered()) {
    log('MCP server already registered - skipping');
    return;
  }

  // Register the MCP server
  registerMCPServer();
}

main();
