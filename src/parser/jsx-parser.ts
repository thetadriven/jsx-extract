import Parser from 'tree-sitter';
import TypeScript from 'tree-sitter-typescript';
import * as fs from 'fs';

export interface JSXNode {
  type: string;
  startPosition: { row: number; column: number };
  endPosition: { row: number; column: number };
  text: string;
  children?: JSXNode[];
}

export interface ExtractionResult {
  componentCode: string;
  importStatement: string;
  replacementCode: string;
  startLine: number;
  endLine: number;
}

export class JSXParser {
  private parser: Parser;

  constructor() {
    this.parser = new Parser();
    this.parser.setLanguage(TypeScript.tsx);
  }

  /**
   * Parse a JSX/TSX file and return the syntax tree
   */
  parseFile(filePath: string): Parser.Tree {
    const sourceCode = fs.readFileSync(filePath, 'utf-8');
    return this.parser.parse(sourceCode);
  }

  /**
   * Find matching closing tag for a JSX element at a specific line
   */
  findMatchingTag(filePath: string, startLine: number): { startLine: number; endLine: number } | null {
    const tree = this.parseFile(filePath);
    const sourceCode = fs.readFileSync(filePath, 'utf-8');
    const lines = sourceCode.split('\n');

    // Convert 1-indexed line to 0-indexed
    const targetRow = startLine - 1;

    // Find the JSX element that starts at or contains this line
    const element = this.findJSXElementAtLine(tree.rootNode, targetRow);

    if (!element) {
      return null;
    }

    return {
      startLine: element.startPosition.row + 1,
      endLine: element.endPosition.row + 1
    };
  }

  /**
   * Find a JSX element node at a specific line
   */
  private findJSXElementAtLine(node: Parser.SyntaxNode, targetRow: number): Parser.SyntaxNode | null {
    // Check if this node contains the target line
    if (node.startPosition.row > targetRow || node.endPosition.row < targetRow) {
      return null;
    }

    // If this is a JSX element and contains the target line
    if (this.isJSXElement(node) && node.startPosition.row === targetRow) {
      return node;
    }

    // Recursively search children
    for (const child of node.children) {
      const result = this.findJSXElementAtLine(child, targetRow);
      if (result) {
        return result;
      }
    }

    // If we contain the target line and have JSX element children, return the closest one
    if (this.isJSXElement(node)) {
      return node;
    }

    return null;
  }

  /**
   * Extract a component by finding a conditional block (e.g., {showClaudeSetup && (...)})
   */
  extractComponentBySelector(
    filePath: string,
    componentName: string,
    selector: string
  ): ExtractionResult | null {
    const tree = this.parseFile(filePath);
    const sourceCode = fs.readFileSync(filePath, 'utf-8');

    // Find the conditional expression containing the selector
    const conditionalNode = this.findConditionalBySelector(tree.rootNode, selector, sourceCode);

    if (!conditionalNode) {
      return null;
    }

    // Extract the component code
    const componentCode = sourceCode.substring(
      conditionalNode.startIndex,
      conditionalNode.endIndex
    );

    // Generate import statement
    const importPath = this.generateImportPath(filePath, componentName);
    const importStatement = `import ${componentName} from '${importPath}';`;

    // Generate replacement code
    const replacementCode = `<${componentName} />`;

    return {
      componentCode,
      importStatement,
      replacementCode,
      startLine: conditionalNode.startPosition.row + 1,
      endLine: conditionalNode.endPosition.row + 1
    };
  }

  /**
   * Find a conditional expression containing a specific selector
   */
  private findConditionalBySelector(
    node: Parser.SyntaxNode,
    selector: string,
    sourceCode: string
  ): Parser.SyntaxNode | null {
    // Check if this node's text contains the selector
    const nodeText = sourceCode.substring(node.startIndex, node.endIndex);

    if (node.type === 'jsx_expression' && nodeText.includes(selector)) {
      // Find the parent conditional expression
      let current = node;
      while (current.parent) {
        if (current.type === 'binary_expression' || current.type === 'parenthesized_expression') {
          return current;
        }
        current = current.parent;
      }
      return node;
    }

    // Recursively search children
    for (const child of node.children) {
      const result = this.findConditionalBySelector(child, selector, sourceCode);
      if (result) {
        return result;
      }
    }

    return null;
  }

  /**
   * Validate JSX structure in a file
   */
  validateJSX(filePath: string): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    try {
      const tree = this.parseFile(filePath);

      // Check for syntax errors
      if (tree.rootNode.hasError) {
        this.collectErrors(tree.rootNode, errors);
      }

      // Check for orphaned tags
      const orphanedTags = this.findOrphanedTags(tree.rootNode);
      errors.push(...orphanedTags);

      return {
        valid: errors.length === 0,
        errors
      };
    } catch (error) {
      return {
        valid: false,
        errors: [error instanceof Error ? error.message : 'Unknown parsing error']
      };
    }
  }

  /**
   * Collect syntax errors from the tree
   */
  private collectErrors(node: Parser.SyntaxNode, errors: string[]): void {
    if (node.type === 'ERROR' || node.isMissing) {
      errors.push(
        `Syntax error at line ${node.startPosition.row + 1}:${node.startPosition.column}: ${node.text || 'missing node'}`
      );
    }

    for (const child of node.children) {
      this.collectErrors(child, errors);
    }
  }

  /**
   * Find orphaned JSX tags
   */
  private findOrphanedTags(node: Parser.SyntaxNode): string[] {
    const errors: string[] = [];

    if (this.isJSXElement(node)) {
      const openingTag = node.childForFieldName('openingElement') || node.childForFieldName('opening_element');
      const closingTag = node.childForFieldName('closingElement') || node.childForFieldName('closing_element');

      if (openingTag && !closingTag && !this.isSelfClosing(openingTag)) {
        errors.push(
          `Orphaned opening tag at line ${openingTag.startPosition.row + 1}: ${openingTag.text}`
        );
      }
    }

    for (const child of node.children) {
      errors.push(...this.findOrphanedTags(child));
    }

    return errors;
  }

  /**
   * Check if a node is a JSX element
   */
  private isJSXElement(node: Parser.SyntaxNode): boolean {
    return node.type === 'jsx_element' ||
           node.type === 'jsx_self_closing_element' ||
           node.type === 'jsx_fragment';
  }

  /**
   * Check if a JSX element is self-closing
   */
  private isSelfClosing(node: Parser.SyntaxNode): boolean {
    return node.type === 'jsx_self_closing_element' || node.text?.endsWith('/>') || false;
  }

  /**
   * Generate import path relative to the file being edited
   */
  private generateImportPath(sourceFilePath: string, componentName: string): string {
    // Simplified: assumes component goes in components/ directory
    // TODO: Make this configurable
    const pathParts = sourceFilePath.split('/');
    const depth = pathParts.filter(p => p !== '.' && p !== '..').length;
    const relativePath = '../'.repeat(depth - 2);
    return `${relativePath}components/${componentName}`;
  }
}
