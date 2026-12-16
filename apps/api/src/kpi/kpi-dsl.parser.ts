import { Injectable } from '@nestjs/common';

export type TokenType =
  | 'NUMBER'
  | 'IDENTIFIER'
  | 'PLUS'
  | 'MINUS'
  | 'STAR'
  | 'SLASH'
  | 'LPAREN'
  | 'RPAREN'
  | 'EOF';

export interface Token {
  type: TokenType;
  value: string;
  position: number;
}

export type ASTNode =
  | NumberLiteralNode
  | VariableNode
  | AggregateFunctionNode
  | BinaryExpressionNode
  | UnaryExpressionNode;

export interface NumberLiteralNode {
  type: 'NumberLiteral';
  value: number;
}

export interface VariableNode {
  type: 'Variable';
  name: string;
}

export type AggregateFunctionName = 'SUM' | 'AVG' | 'MIN' | 'MAX' | 'COUNT';

export interface AggregateFunctionNode {
  type: 'AggregateFunction';
  functionName: AggregateFunctionName;
  argument: ASTNode;
}

export interface BinaryExpressionNode {
  type: 'BinaryExpression';
  operator: '+' | '-' | '*' | '/';
  left: ASTNode;
  right: ASTNode;
}

export interface UnaryExpressionNode {
  type: 'UnaryExpression';
  operator: '-';
  argument: ASTNode;
}

export class KpiDslError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'KpiDslError';
  }
}

export class KpiDslSyntaxError extends KpiDslError {
  constructor(message: string, public readonly position?: number) {
    super(position !== undefined ? `${message} at position ${position}` : message);
    this.name = 'KpiDslSyntaxError';
  }
}

export class KpiDslValidationError extends KpiDslError {
  constructor(message: string) {
    super(message);
    this.name = 'KpiDslValidationError';
  }
}

export class KpiDivisionByZeroError extends KpiDslError {
  constructor() {
    super('Division by zero encountered during KPI calculation');
    this.name = 'KpiDivisionByZeroError';
  }
}

const ALLOWED_FUNCTIONS: ReadonlySet<string> = new Set(['SUM', 'AVG', 'MIN', 'MAX', 'COUNT']);

const FORBIDDEN_IDENTIFIERS: ReadonlySet<string> = new Set([
  'EVAL',
  'FUNCTION',
  'REQUIRE',
  'IMPORT',
  'PROCESS',
  'GLOBAL',
  'GLOBALTHIS',
  'WINDOW',
  'DOCUMENT',
  'CONSTRUCTOR',
  'PROTOTYPE',
  '__PROTO__',
  'OBJECT',
  'ARRAY',
  'STRING',
  'MATH',
  'EXEC',
  'SPAWN',
  'FETCH',
  'XMLHTTPREQUEST',
  'CONSOLE',
  'SETTIMEOUT',
  'SETINTERVAL',
  'FS',
]);

@Injectable()
export class KpiDslParser {
  /**
   * Tokenizes the raw formula string into a stream of strict tokens.
   */
  public tokenize(formula: string): Token[] {
    if (!formula || typeof formula !== 'string' || formula.trim().length === 0) {
      throw new KpiDslSyntaxError('KPI formula cannot be empty');
    }

    const tokens: Token[] = [];
    let i = 0;
    const len = formula.length;

    while (i < len) {
      const ch = formula[i];

      // Skip whitespace
      if (/\s/.test(ch)) {
        i++;
        continue;
      }

      // Operators and parentheses
      if (ch === '+') {
        tokens.push({ type: 'PLUS', value: '+', position: i });
        i++;
        continue;
      }
      if (ch === '-') {
        tokens.push({ type: 'MINUS', value: '-', position: i });
        i++;
        continue;
      }
      if (ch === '*') {
        tokens.push({ type: 'STAR', value: '*', position: i });
        i++;
        continue;
      }
      if (ch === '/') {
        tokens.push({ type: 'SLASH', value: '/', position: i });
        i++;
        continue;
      }
      if (ch === '(') {
        tokens.push({ type: 'LPAREN', value: '(', position: i });
        i++;
        continue;
      }
      if (ch === ')') {
        tokens.push({ type: 'RPAREN', value: ')', position: i });
        i++;
        continue;
      }

      // Numbers: integer or floating point
      if (/[0-9]/.test(ch) || (ch === '.' && i + 1 < len && /[0-9]/.test(formula[i + 1]))) {
        const start = i;
        let hasDot = ch === '.';
        i++;
        while (i < len) {
          const nextCh = formula[i];
          if (/[0-9]/.test(nextCh)) {
            i++;
          } else if (nextCh === '.' && !hasDot) {
            hasDot = true;
            i++;
          } else {
            break;
          }
        }
        const numStr = formula.slice(start, i);
        tokens.push({ type: 'NUMBER', value: numStr, position: start });
        continue;
      }

      // Identifiers (variable names or function names)
      if (/[a-zA-Z_]/.test(ch)) {
        const start = i;
        i++;
        while (i < len && /[a-zA-Z0-9_]/.test(formula[i])) {
          i++;
        }
        const id = formula.slice(start, i);
        const upperId = id.toUpperCase();

        if (FORBIDDEN_IDENTIFIERS.has(upperId)) {
          throw new KpiDslValidationError(
            `Forbidden identifier "${id}" is not permitted in KPI formulas`
          );
        }

        tokens.push({ type: 'IDENTIFIER', value: id, position: start });
        continue;
      }

      // Unauthorized character
      throw new KpiDslSyntaxError(`Unauthorized token or character "${ch}"`, i);
    }

    tokens.push({ type: 'EOF', value: '', position: len });
    return tokens;
  }

  /**
   * Parses the KPI formula into an Abstract Syntax Tree (AST).
   */
  public parse(formula: string): ASTNode {
    const tokens = this.tokenize(formula);
    let current = 0;

    function peek(): Token {
      return tokens[current];
    }

    function consume(expectedType?: TokenType): Token {
      const token = tokens[current];
      if (expectedType && token.type !== expectedType) {
        throw new KpiDslSyntaxError(
          `Expected token ${expectedType} but found ${token.type} ("${token.value}")`,
          token.position
        );
      }
      current++;
      return token;
    }

    function parseExpression(): ASTNode {
      return parseAdditive();
    }

    function parseAdditive(): ASTNode {
      let left = parseMultiplicative();

      while (peek().type === 'PLUS' || peek().type === 'MINUS') {
        const opToken = consume();
        const right = parseMultiplicative();
        left = {
          type: 'BinaryExpression',
          operator: opToken.value as '+' | '-',
          left,
          right,
        };
      }

      return left;
    }

    function parseMultiplicative(): ASTNode {
      let left = parseUnary();

      while (peek().type === 'STAR' || peek().type === 'SLASH') {
        const opToken = consume();
        const right = parseUnary();
        left = {
          type: 'BinaryExpression',
          operator: opToken.value as '*' | '/',
          left,
          right,
        };
      }

      return left;
    }

    function parseUnary(): ASTNode {
      if (peek().type === 'MINUS') {
        consume('MINUS');
        const argument = parseUnary();
        return {
          type: 'UnaryExpression',
          operator: '-',
          argument,
        };
      }
      return parsePrimary();
    }

    function parsePrimary(): ASTNode {
      const token = peek();

      if (token.type === 'NUMBER') {
        consume('NUMBER');
        const numValue = Number(token.value);
        if (Number.isNaN(numValue)) {
          throw new KpiDslSyntaxError(`Invalid numeric literal "${token.value}"`, token.position);
        }
        return {
          type: 'NumberLiteral',
          value: numValue,
        };
      }

      if (token.type === 'IDENTIFIER') {
        const idToken = consume('IDENTIFIER');
        const next = peek();

        // If followed by '(', it's a function call
        if (next.type === 'LPAREN') {
          const funcUpper = idToken.value.toUpperCase();
          if (!ALLOWED_FUNCTIONS.has(funcUpper)) {
            throw new KpiDslValidationError(
              `Disallowed or unknown function "${idToken.value}". Allowed aggregate functions are SUM, AVG, MIN, MAX, COUNT`
            );
          }

          consume('LPAREN');
          const argument = parseExpression();
          consume('RPAREN');

          return {
            type: 'AggregateFunction',
            functionName: funcUpper as AggregateFunctionName,
            argument,
          };
        }

        // Otherwise it is a variable reference
        return {
          type: 'Variable',
          name: idToken.value,
        };
      }

      if (token.type === 'LPAREN') {
        consume('LPAREN');
        const expression = parseExpression();
        consume('RPAREN');
        return expression;
      }

      throw new KpiDslSyntaxError(
        `Unexpected token "${token.value}" of type ${token.type}`,
        token.position
      );
    }

    const ast = parseExpression();

    if (peek().type !== 'EOF') {
      const leftover = peek();
      throw new KpiDslSyntaxError(
        `Unexpected trailing token "${leftover.value}"`,
        leftover.position
      );
    }

    return ast;
  }

  /**
   * Extracts distinct variable aliases referenced in the formula.
   */
  public extractVariables(formula: string): string[] {
    const ast = this.parse(formula);
    const variables = new Set<string>();

    function visit(node: ASTNode): void {
      switch (node.type) {
        case 'Variable':
          variables.add(node.name);
          break;
        case 'AggregateFunction':
          visit(node.argument);
          break;
        case 'BinaryExpression':
          visit(node.left);
          visit(node.right);
          break;
        case 'UnaryExpression':
          visit(node.argument);
          break;
        case 'NumberLiteral':
          break;
      }
    }

    visit(ast);
    return Array.from(variables);
  }

  /**
   * Evaluates an AST against variable inputs deterministically.
   * Inputs can provide an array of numbers (e.g. observation series) or a single number per variable.
   */
  public evaluate(
    ast: ASTNode,
    variables: Record<string, number | number[]>
  ): number {
    const evaluateNode = (node: ASTNode): number => {
      switch (node.type) {
        case 'NumberLiteral':
          return node.value;

        case 'Variable': {
          const data = variables[node.name];
          if (data === undefined || data === null) {
            throw new KpiDslValidationError(`Missing data for required variable "${node.name}"`);
          }
          if (Array.isArray(data)) {
            if (data.length === 0) {
              throw new KpiDslValidationError(`Empty observation set for variable "${node.name}"`);
            }
            if (data.length === 1) {
              return data[0];
            }
            throw new KpiDslValidationError(
              `Variable "${node.name}" contains multiple values (${data.length}). An aggregate function (SUM, AVG, MIN, MAX, COUNT) must be specified.`
            );
          }
          return data;
        }

        case 'AggregateFunction': {
          const values = this.extractNumericArray(node.argument, variables);
          return this.computeAggregate(node.functionName, values);
        }

        case 'UnaryExpression': {
          const val = evaluateNode(node.argument);
          return -val;
        }

        case 'BinaryExpression': {
          const leftVal = evaluateNode(node.left);
          const rightVal = evaluateNode(node.right);

          switch (node.operator) {
            case '+':
              return leftVal + rightVal;
            case '-':
              return leftVal - rightVal;
            case '*':
              return leftVal * rightVal;
            case '/':
              if (rightVal === 0) {
                throw new KpiDivisionByZeroError();
              }
              const res = leftVal / rightVal;
              if (!Number.isFinite(res)) {
                throw new KpiDivisionByZeroError();
              }
              return res;
            default:
              throw new KpiDslValidationError(`Unsupported operator ${(node as any).operator}`);
          }
        }
      }
    };

    const finalResult = evaluateNode(ast);
    if (!Number.isFinite(finalResult)) {
      throw new KpiDslValidationError('Formula evaluated to a non-finite number');
    }
    return finalResult;
  }

  /**
   * Resolves arguments of an aggregate function to a numeric array.
   */
  private extractNumericArray(
    argNode: ASTNode,
    variables: Record<string, number | number[]>
  ): number[] {
    if (argNode.type === 'Variable') {
      const data = variables[argNode.name];
      if (data === undefined || data === null) {
        return [];
      }
      return Array.isArray(data) ? data : [data];
    }

    if (argNode.type === 'NumberLiteral') {
      return [argNode.value];
    }

    // If an expression is passed inside aggregate, evaluate it
    const evaluated = this.evaluate(argNode, variables);
    return [evaluated];
  }

  /**
   * Deterministically computes an aggregate function.
   */
  private computeAggregate(
    func: AggregateFunctionName,
    values: number[]
  ): number {
    switch (func) {
      case 'SUM':
        return values.reduce((sum, v) => sum + v, 0);

      case 'COUNT':
        return values.length;

      case 'AVG': {
        if (values.length === 0) {
          throw new KpiDivisionByZeroError();
        }
        const sum = values.reduce((acc, v) => acc + v, 0);
        return sum / values.length;
      }

      case 'MIN': {
        if (values.length === 0) {
          throw new KpiDslValidationError('Cannot compute MIN of empty dataset');
        }
        return Math.min(...values);
      }

      case 'MAX': {
        if (values.length === 0) {
          throw new KpiDslValidationError('Cannot compute MAX of empty dataset');
        }
        return Math.max(...values);
      }

      default:
        throw new KpiDslValidationError(`Unsupported aggregate function "${func}"`);
    }
  }
}
