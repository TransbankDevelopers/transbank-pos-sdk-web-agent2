const controlStatements = new Set([
  'IfStatement',
  'ForStatement',
  'ForInStatement',
  'ForOfStatement',
  'WhileStatement',
  'DoWhileStatement',
  'SwitchStatement',
  'TryStatement',
]);

function isMultilineControl(statement) {
  return controlStatements.has(statement.type) && statement.loc.start.line < statement.loc.end.line;
}

function getDeclaration(statement) {
  if (
    statement.type === 'ExportNamedDeclaration' ||
    statement.type === 'ExportDefaultDeclaration'
  ) {
    return statement.declaration;
  }

  return statement;
}

const multilineDeclarationTypes = new Set([
  'ClassDeclaration',
  'TSInterfaceDeclaration',
  'TSEnumDeclaration',
  'TSTypeAliasDeclaration',
  'TSModuleDeclaration',
]);

function containsMultilineFunction(node) {
  if (!node || typeof node !== 'object') return false;

  if (
    ['ArrowFunctionExpression', 'FunctionExpression'].includes(node.type) &&
    node.loc.start.line < node.loc.end.line
  ) {
    return true;
  }

  for (const [key, value] of Object.entries(node)) {
    if (['parent', 'loc', 'range', 'tokens', 'comments'].includes(key)) continue;

    if (Array.isArray(value)) {
      if (
        value.some(
          (child) => child && typeof child.type === 'string' && containsMultilineFunction(child)
        )
      ) {
        return true;
      }
    } else if (value && typeof value.type === 'string' && containsMultilineFunction(value)) {
      return true;
    }
  }

  return false;
}

function isMultilineFunctionStatement(statement) {
  const declaration = getDeclaration(statement);

  if (!declaration) return false;

  if (declaration.type === 'FunctionDeclaration') {
    return Boolean(declaration.body) && declaration.loc.start.line < declaration.loc.end.line;
  }

  if (multilineDeclarationTypes.has(declaration.type)) {
    return declaration.loc.start.line < declaration.loc.end.line;
  }

  return containsMultilineFunction(declaration);
}

function isMultilineBlock(statement) {
  return isMultilineControl(statement) || isMultilineFunctionStatement(statement);
}

function isOverloadImplementationPair(previous, current) {
  const previousDeclaration = getDeclaration(previous);
  const currentDeclaration = getDeclaration(current);
  const functionTypes = ['FunctionDeclaration', 'TSDeclareFunction'];

  return (
    functionTypes.includes(previousDeclaration?.type) &&
    functionTypes.includes(currentDeclaration?.type) &&
    !previousDeclaration.body &&
    currentDeclaration.body &&
    previousDeclaration.id?.name === currentDeclaration.id?.name
  );
}

const rule = {
  meta: {
    type: 'layout',
    docs: {
      description: 'Require blank lines around multiline blocks and before returns',
    },
    fixable: 'whitespace',
    schema: [],
    messages: {
      missingBlankLine: 'Agrega una línea en blanco antes de este statement.',
      excessBlankLines: 'Deja una sola línea en blanco entre estos bloques.',
    },
  },
  create(context) {
    const sourceCode = context.sourceCode;
    const comments = sourceCode.getAllComments();

    function findLeadingComments(previous, current) {
      let lowerBound = 0;
      let upperBound = comments.length;

      while (lowerBound < upperBound) {
        const middle = Math.floor((lowerBound + upperBound) / 2);

        if (comments[middle].range[0] < previous.range[1]) {
          lowerBound = middle + 1;
        } else {
          upperBound = middle;
        }
      }

      const leadingComments = [];

      for (let index = lowerBound; index < comments.length; index += 1) {
        const comment = comments[index];

        if (comment.range[0] > current.range[0]) break;

        if (
          comment.range[1] <= current.range[0] &&
          comment.loc.start.line >= previous.loc.end.line
        ) {
          leadingComments.push(comment);
        }
      }

      return leadingComments;
    }

    function checkStatements(statements) {
      for (let index = 1; index < statements.length; index += 1) {
        const previous = statements[index - 1];
        const current = statements[index];

        if (current.loc.start.line === previous.loc.end.line) continue;

        const overloadImplementationPair = isOverloadImplementationPair(previous, current);
        const requiresSeparation =
          !overloadImplementationPair &&
          (isMultilineBlock(previous) ||
            isMultilineBlock(current) ||
            current.type === 'ReturnStatement');

        if (!requiresSeparation) continue;

        const currentLine = current.loc.start.line;
        const linesBetween = sourceCode.lines.slice(previous.loc.end.line, currentLine - 1);
        const blankLineCount = linesBetween.filter((line) => line.trim() === '').length;
        const consecutiveMultilineBlocks = isMultilineBlock(previous) && isMultilineBlock(current);
        const exactSpacingRequired =
          consecutiveMultilineBlocks || current.type === 'ReturnStatement';
        const leadingComments = findLeadingComments(previous, current);

        if (leadingComments.length > 0) {
          const leadingComment = leadingComments[0];
          const lastLeadingComment = leadingComments.at(-1);
          const commentLine = leadingComment.loc.start.line;
          const commentIsInline = commentLine === previous.loc.end.line;
          const blankLinesBeforeComment = sourceCode.lines
            .slice(previous.loc.end.line, commentLine - 1)
            .filter((line) => line.trim() === '').length;
          const blankLinesAfterComment = sourceCode.lines
            .slice(lastLeadingComment.loc.end.line, currentLine - 1)
            .filter((line) => line.trim() === '').length;

          const inlineSpacingNeedsFix = commentIsInline && blankLinesAfterComment !== 1;
          const leadingSpacingNeedsFix = !commentIsInline && blankLinesBeforeComment !== 1;

          if (inlineSpacingNeedsFix || leadingSpacingNeedsFix) {
            context.report({
              node: current,
              messageId: 'missingBlankLine',
              fix(fixer) {
                const fixes = [];

                if (commentIsInline) {
                  const currentLineText = sourceCode.lines[currentLine - 1];
                  const indentation = currentLineText.match(/^\s*/)?.[0] ?? '';

                  fixes.push(
                    fixer.replaceTextRange(
                      [lastLeadingComment.range[1], current.range[0]],
                      `\n\n${indentation}`
                    )
                  );
                } else if (blankLinesBeforeComment !== 1) {
                  const commentLineText = sourceCode.lines[commentLine - 1];
                  const indentation = commentLineText.match(/^\s*/)?.[0] ?? '';

                  fixes.push(
                    fixer.replaceTextRange(
                      [previous.range[1], leadingComment.range[0]],
                      `\n\n${indentation}`
                    )
                  );
                }

                if (
                  !commentIsInline &&
                  blankLinesBeforeComment === 0 &&
                  blankLinesAfterComment > 0
                ) {
                  const currentLineText = sourceCode.lines[currentLine - 1];
                  const indentation = currentLineText.match(/^\s*/)?.[0] ?? '';

                  fixes.push(
                    fixer.replaceTextRange(
                      [lastLeadingComment.range[1], current.range[0]],
                      `\n${indentation}`
                    )
                  );
                }

                return fixes;
              },
            });
          }

          continue;
        }

        if (blankLineCount > 0) {
          if (!exactSpacingRequired || blankLineCount === 1) continue;
        }

        context.report({
          node: current,
          messageId:
            blankLineCount > 1 && exactSpacingRequired ? 'excessBlankLines' : 'missingBlankLine',
          fix(fixer) {
            if (blankLineCount > 1 && exactSpacingRequired) {
              const blankLineNumbers = [];

              for (let line = previous.loc.end.line + 1; line < currentLine; line += 1) {
                if (sourceCode.lines[line - 1].trim() === '') blankLineNumbers.push(line);
              }

              return blankLineNumbers.slice(1).map((line) => {
                const start = sourceCode.getIndexFromLoc({ line, column: 0 });
                const end = sourceCode.getIndexFromLoc({ line: line + 1, column: 0 });

                return fixer.removeRange([start, end]);
              });
            }

            const lineStart = sourceCode.getIndexFromLoc({
              line: currentLine,
              column: 0,
            });

            return fixer.insertTextBeforeRange([lineStart, lineStart], '\n');
          },
        });
      }
    }

    return {
      Program(node) {
        checkStatements(node.body);
      },
      BlockStatement(node) {
        checkStatements(node.body);
      },
      SwitchCase(node) {
        checkStatements(node.consequent);
      },
      StaticBlock(node) {
        checkStatements(node.body);
      },
      TSModuleBlock(node) {
        checkStatements(node.body);
      },
    };
  },
};

module.exports = rule;
