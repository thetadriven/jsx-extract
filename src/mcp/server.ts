import { JSXParser } from '../parser/jsx-parser';

interface MCPRequest {
  method: string;
  params: any;
}

interface MCPResponse {
  result?: any;
  error?: {
    code: number;
    message: string;
  };
}

/**
 * MCP Server for Claude Code integration
 */
export function startMCPServer(): void {
  const parser = new JSXParser();

  // Listen for JSON-RPC messages on stdin
  let buffer = '';

  process.stdin.on('data', async (chunk) => {
    buffer += chunk.toString();

    // Process complete JSON-RPC messages
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      if (!line.trim()) continue;

      try {
        const request: MCPRequest = JSON.parse(line);
        const response = await handleRequest(request, parser);
        sendResponse(response);
      } catch (error) {
        sendResponse({
          error: {
            code: -32700,
            message: `Parse error: ${error instanceof Error ? error.message : 'Unknown error'}`
          }
        });
      }
    }
  });

  // Send initial ready message
  sendResponse({
    result: {
      name: '@thetadriven/jsx-extract',
      version: '0.1.0',
      tools: [
        {
          name: 'extract_component',
          description: 'Extract a JSX component to a new file using AST-aware parsing',
          inputSchema: {
            type: 'object',
            properties: {
              file: {
                type: 'string',
                description: 'Path to the file containing the component'
              },
              componentName: {
                type: 'string',
                description: 'Name for the extracted component'
              },
              selector: {
                type: 'string',
                description: 'Conditional selector to find (e.g., showClaudeSetup)'
              },
              outputPath: {
                type: 'string',
                description: 'Optional output path for the extracted component'
              }
            },
            required: ['file', 'componentName', 'selector']
          }
        },
        {
          name: 'find_matching_tag',
          description: 'Find the matching closing tag for a JSX element at a specific line',
          inputSchema: {
            type: 'object',
            properties: {
              file: {
                type: 'string',
                description: 'Path to the file'
              },
              line: {
                type: 'number',
                description: 'Line number where the opening tag starts'
              }
            },
            required: ['file', 'line']
          }
        },
        {
          name: 'validate_jsx',
          description: 'Validate JSX structure in a file and report any errors',
          inputSchema: {
            type: 'object',
            properties: {
              file: {
                type: 'string',
                description: 'Path to the file to validate'
              }
            },
            required: ['file']
          }
        }
      ]
    }
  });
}

async function handleRequest(request: MCPRequest, parser: JSXParser): Promise<MCPResponse> {
  try {
    switch (request.method) {
      case 'extract_component': {
        const { file, componentName, selector, outputPath } = request.params;
        const result = parser.extractComponentBySelector(file, componentName, selector);

        if (!result) {
          return {
            error: {
              code: -32602,
              message: `Could not find component with selector: ${selector}`
            }
          };
        }

        return {
          result: {
            componentCode: result.componentCode,
            importStatement: result.importStatement,
            replacementCode: result.replacementCode,
            startLine: result.startLine,
            endLine: result.endLine,
            outputPath: outputPath || `src/components/${componentName}.tsx`
          }
        };
      }

      case 'find_matching_tag': {
        const { file, line } = request.params;
        const result = parser.findMatchingTag(file, line);

        if (!result) {
          return {
            error: {
              code: -32602,
              message: `Could not find JSX element at line ${line}`
            }
          };
        }

        return {
          result: {
            startLine: result.startLine,
            endLine: result.endLine,
            totalLines: result.endLine - result.startLine + 1
          }
        };
      }

      case 'validate_jsx': {
        const { file } = request.params;
        const result = parser.validateJSX(file);

        return {
          result: {
            valid: result.valid,
            errors: result.errors
          }
        };
      }

      default:
        return {
          error: {
            code: -32601,
            message: `Method not found: ${request.method}`
          }
        };
    }
  } catch (error) {
    return {
      error: {
        code: -32603,
        message: `Internal error: ${error instanceof Error ? error.message : 'Unknown error'}`
      }
    };
  }
}

function sendResponse(response: MCPResponse): void {
  process.stdout.write(JSON.stringify(response) + '\n');
}
