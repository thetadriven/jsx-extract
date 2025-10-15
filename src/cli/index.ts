#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import { JSXParser } from '../parser/jsx-parser';
import * as fs from 'fs';
import * as path from 'path';

const program = new Command();

program
  .name('jsx-extract')
  .description('AST-aware JSX component extraction tool')
  .version('0.1.0');

// Extract component command
program
  .command('component <file> <componentName>')
  .description('Extract a JSX component to a new file')
  .option('-s, --selector <selector>', 'Conditional selector to find (e.g., showClaudeSetup)')
  .option('-o, --output <path>', 'Output file path for extracted component')
  .action(async (file: string, componentName: string, options: { selector?: string; output?: string }) => {
    try {
      const parser = new JSXParser();

      if (!options.selector) {
        console.error(chalk.red('Error: --selector is required'));
        process.exit(1);
      }

      const result = parser.extractComponentBySelector(file, componentName, options.selector);

      if (!result) {
        console.error(chalk.red(`Could not find component with selector: ${options.selector}`));
        process.exit(1);
      }

      // Write the extracted component to output file
      const outputPath = options.output || `src/components/${componentName}.tsx`;
      const outputDir = path.dirname(outputPath);

      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }

      // Generate the component file content
      const componentContent = `${result.componentCode}\n\nexport default ${componentName};\n`;

      fs.writeFileSync(outputPath, componentContent, 'utf-8');

      console.log(chalk.green(`✓ Extracted component to ${outputPath}`));
      console.log(chalk.blue(`  Lines: ${result.startLine}-${result.endLine}`));
      console.log(chalk.yellow(`\nAdd this import to ${file}:`));
      console.log(chalk.cyan(`  ${result.importStatement}`));
      console.log(chalk.yellow(`\nReplace the extracted code with:`));
      console.log(chalk.cyan(`  ${result.replacementCode}`));

    } catch (error) {
      console.error(chalk.red('Error extracting component:'), error);
      process.exit(1);
    }
  });

// Find matching tag command
program
  .command('find-tag <file>')
  .description('Find the matching closing tag for a JSX element')
  .option('-l, --line <line>', 'Line number where the opening tag starts', parseInt)
  .action(async (file: string, options: { line?: number }) => {
    try {
      const parser = new JSXParser();

      if (!options.line) {
        console.error(chalk.red('Error: --line is required'));
        process.exit(1);
      }

      const result = parser.findMatchingTag(file, options.line);

      if (!result) {
        console.error(chalk.red(`Could not find JSX element at line ${options.line}`));
        process.exit(1);
      }

      console.log(chalk.green(`✓ Found matching tags:`));
      console.log(chalk.blue(`  Opening: line ${result.startLine}`));
      console.log(chalk.blue(`  Closing: line ${result.endLine}`));
      console.log(chalk.yellow(`  Total lines: ${result.endLine - result.startLine + 1}`));

    } catch (error) {
      console.error(chalk.red('Error finding tag:'), error);
      process.exit(1);
    }
  });

// Validate JSX command
program
  .command('validate <file>')
  .description('Validate JSX structure in a file')
  .action(async (file: string) => {
    try {
      const parser = new JSXParser();
      const result = parser.validateJSX(file);

      if (result.valid) {
        console.log(chalk.green(`✓ ${file} has valid JSX structure`));
      } else {
        console.log(chalk.red(`✗ ${file} has JSX errors:`));
        result.errors.forEach(error => {
          console.log(chalk.yellow(`  - ${error}`));
        });
        process.exit(1);
      }

    } catch (error) {
      console.error(chalk.red('Error validating JSX:'), error);
      process.exit(1);
    }
  });

// MCP server command
program
  .command('mcp')
  .description('Start MCP server for Claude Code integration')
  .action(() => {
    // Import and start MCP server
    import('../mcp/server').then(({ startMCPServer }) => {
      startMCPServer();
    });
  });

program.parse();
