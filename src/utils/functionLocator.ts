export interface FunctionSnippet {
  functionName: string;
  filePath: string;
  code: string;
  startLine: number;
  endLine: number;
  extraction: 'exact' | 'fallback';
}

const BRACE_EXTENSIONS = new Set([
  'c', 'cc', 'cpp', 'cxx', 'h', 'hh', 'hpp', 'hxx',
  'cs', 'go', 'java', 'js', 'jsx', 'm', 'mm', 'php',
  'rs', 'swift', 'ts', 'tsx',
]);

function getExtension(filePath: string): string {
  return filePath.split('.').pop()?.toLowerCase() || '';
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function createPattern(source: string): RegExp {
  return new RegExp(source, 'm');
}

export function parseQualifiedFunctionName(functionName: string): {
  owner: string | null;
  shortName: string;
} {
  const cppSeparator = functionName.lastIndexOf('::');
  const dotSeparator = functionName.lastIndexOf('.');
  const separatorIndex = Math.max(cppSeparator, dotSeparator);
  if (separatorIndex < 0) return { owner: null, shortName: functionName };
  const separatorLength = separatorIndex === cppSeparator ? 2 : 1;
  return {
    owner: functionName.slice(0, separatorIndex),
    shortName: functionName.slice(separatorIndex + separatorLength),
  };
}

export function getDefinitionPatterns(filePath: string, functionName: string): RegExp[] {
  const ext = getExtension(filePath);
  const name = escapeRegExp(functionName);
  const whitespace = '[ \\t]*';

  if (ext === 'py') {
    return [createPattern(`^${whitespace}(?:async\\s+)?def\\s+${name}\\s*\\(`)];
  }

  if (ext === 'rb') {
    return [createPattern(`^${whitespace}def\\s+(?:self\\.)?${name}(?:\\s*\\(|\\b)`)];
  }

  if (ext === 'go') {
    return [
      createPattern(`^${whitespace}func\\s+(?:\\([^\\n)]*\\)\\s*)?${name}\\s*\\(`),
    ];
  }

  if (ext === 'rs') {
    return [
      createPattern(`^${whitespace}(?:pub(?:\\([^\\n)]*\\))?\\s+)?(?:async\\s+)?(?:unsafe\\s+)?fn\\s+${name}\\s*(?:<[^\\n>{}]*>)?\\s*\\(`),
    ];
  }

  if (ext === 'php') {
    return [
      createPattern(`^${whitespace}(?:(?:public|protected|private|static|final|abstract)\\s+)*(?:async\\s+)?function\\s+&?${name}\\s*\\(`),
    ];
  }

  if (['js', 'jsx', 'ts', 'tsx'].includes(ext)) {
    return [
      createPattern(`^${whitespace}(?:export\\s+(?:default\\s+)?)?(?:async\\s+)?function\\s*\\*?\\s*${name}\\s*(?:<[^\\n>{}]*>)?\\s*\\(`),
      createPattern(`^${whitespace}(?:export\\s+)?(?:const|let|var)\\s+${name}\\s*(?::[^=\\n]+)?=\\s*(?:async\\s*)?(?:\\([^\\n)]*\\)|[A-Za-z_$][\\w$]*)[^=\\n]*=>\\s*\\{`),
      createPattern(`^${whitespace}(?:(?:public|protected|private|static|async|get|set|readonly|override|abstract)\\s+)*${name}\\s*(?:<[^\\n>{}]*>)?\\s*\\([^;\\n]*\\)\\s*(?::[^={\\n]+)?\\s*\\{`),
    ];
  }

  if (BRACE_EXTENSIONS.has(ext)) {
    return [
      createPattern(`^${whitespace}(?:(?:public|protected|private|static|final|virtual|inline|constexpr|consteval|constinit|extern|synchronized|native|abstract|override|async|unsafe)\\s+)*(?:[A-Za-z_$~][\\w$:<>,.?*\\[\\]\\s&]*\\s+)?(?:[A-Za-z_$][\\w$]*::)*${name}\\s*\\([^;\\n]*\\)[^;\\n{]*\\{`),
    ];
  }

  return [
    createPattern(`^${whitespace}(?:async\\s+)?function\\s+${name}\\s*\\(`),
    createPattern(`^${whitespace}(?:[A-Za-z_$][\\w$:<>,.?*\\[\\]\\s&]*\\s+)+(?:[A-Za-z_$][\\w$]*::)*${name}\\s*\\([^;\\n]*\\)[^;\\n{]*\\{`),
  ];
}

function lineNumberAt(content: string, offset: number): number {
  return content.slice(0, offset).split('\n').length;
}

function scanBraceEnd(content: string, startOffset: number): number | null {
  const openOffset = content.indexOf('{', startOffset);
  if (openOffset < 0) return null;

  let depth = 0;
  let quote: "'" | '"' | '`' | null = null;
  let escaped = false;
  let lineComment = false;
  let blockComment = false;

  for (let i = openOffset; i < content.length; i += 1) {
    const char = content[i];
    const next = content[i + 1];

    if (lineComment) {
      if (char === '\n') lineComment = false;
      continue;
    }
    if (blockComment) {
      if (char === '*' && next === '/') {
        blockComment = false;
        i += 1;
      }
      continue;
    }
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (char === '\\') {
        escaped = true;
      } else if (char === quote) {
        quote = null;
      }
      continue;
    }

    if (char === '/' && next === '/') {
      lineComment = true;
      i += 1;
      continue;
    }
    if (char === '/' && next === '*') {
      blockComment = true;
      i += 1;
      continue;
    }
    if (char === "'" || char === '"' || char === '`') {
      quote = char;
      continue;
    }
    if (char === '{') depth += 1;
    if (char === '}') {
      depth -= 1;
      if (depth === 0) {
        let end = i + 1;
        while (content[end] === ' ' || content[end] === '\t') end += 1;
        if (content[end] === ';') end += 1;
        return end;
      }
    }
  }

  return null;
}

function getLineOffsets(content: string): number[] {
  const offsets = [0];
  for (let i = 0; i < content.length; i += 1) {
    if (content[i] === '\n') offsets.push(i + 1);
  }
  return offsets;
}

function scanPythonEnd(content: string, startOffset: number): number {
  const offsets = getLineOffsets(content);
  const startLineIndex = lineNumberAt(content, startOffset) - 1;
  const lines = content.split('\n');
  const definitionLine = lines[startLineIndex] || '';
  const baseIndent = definitionLine.match(/^[ \t]*/)?.[0].length || 0;

  for (let i = startLineIndex + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const indent = line.match(/^[ \t]*/)?.[0].length || 0;
    if (indent <= baseIndent) return offsets[i];
  }
  return content.length;
}

function scanRubyEnd(content: string, startOffset: number): number | null {
  const offsets = getLineOffsets(content);
  const lines = content.split('\n');
  const startLineIndex = lineNumberAt(content, startOffset) - 1;
  let depth = 0;

  for (let i = startLineIndex; i < lines.length; i += 1) {
    const code = lines[i].replace(/#.*$/, '').trim();
    if (!code) continue;
    if (/^(?:def|class|module|if|unless|case|begin|for|while|until)\b/.test(code) || /\bdo\s*(?:\|[^|]*\|)?\s*$/.test(code)) {
      depth += 1;
    }
    if (/^end\b/.test(code)) {
      depth -= 1;
      if (depth === 0) {
        return i + 1 < offsets.length ? offsets[i + 1] - 1 : content.length;
      }
    }
  }
  return null;
}

function fallbackEnd(content: string, startOffset: number): number {
  const offsets = getLineOffsets(content);
  const startLineIndex = lineNumberAt(content, startOffset) - 1;
  const endLineIndex = Math.min(offsets.length, startLineIndex + 200);
  return endLineIndex < offsets.length ? offsets[endLineIndex] : content.length;
}

function isCodeOffset(content: string, targetOffset: number): boolean {
  let quote: "'" | '"' | '`' | null = null;
  let escaped = false;
  let lineComment = false;
  let blockComment = false;
  for (let index = 0; index < targetOffset; index += 1) {
    const char = content[index];
    const next = content[index + 1];
    if (lineComment) {
      if (char === '\n') lineComment = false;
      continue;
    }
    if (blockComment) {
      if (char === '*' && next === '/') {
        blockComment = false;
        index += 1;
      }
      continue;
    }
    if (quote) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '/' && next === '/') {
      lineComment = true;
      index += 1;
    } else if (char === '/' && next === '*') {
      blockComment = true;
      index += 1;
    } else if (char === "'" || char === '"' || char === '`') {
      quote = char;
    }
  }
  return !quote && !lineComment && !blockComment;
}

function extractInlineQualifiedMethod(
  content: string,
  filePath: string,
  functionName: string
): FunctionSnippet | null {
  const { owner, shortName } = parseQualifiedFunctionName(functionName);
  if (!owner || !shortName) return null;
  const className = owner.split(/::|\./).pop() || owner;
  const classPattern = new RegExp(
    `\\b(?:class|struct|interface)\\s+${escapeRegExp(className)}\\b[^;{]*\\{`,
    'gm'
  );

  for (const classMatch of content.matchAll(classPattern)) {
    const classStart = classMatch.index;
    if (!isCodeOffset(content, classStart)) continue;
    const classEnd = scanBraceEnd(content, classStart);
    if (classEnd === null) continue;
    const classSource = content.slice(classStart, classEnd);
    const bodyStart = classSource.indexOf('{') + 1;
    const classBody = classSource.slice(bodyStart, -1);
    const inline = extractFunctionSnippet(classBody, filePath, shortName);
    if (!inline) continue;
    const lineOffset = lineNumberAt(content, classStart + bodyStart) - 1;
    return {
      ...inline,
      functionName,
      startLine: inline.startLine + lineOffset,
      endLine: inline.endLine + lineOffset,
    };
  }
  return null;
}

export function extractFunctionSnippet(
  content: string,
  filePath: string,
  functionName: string
): FunctionSnippet | null {
  if (!content || !functionName.trim()) return null;

  const matches = getDefinitionPatterns(filePath, functionName)
    .map((pattern) => pattern.exec(content))
    .filter((match): match is RegExpExecArray => Boolean(match))
    .sort((a, b) => a.index - b.index);
  const match = matches[0];
  if (!match) return extractInlineQualifiedMethod(content, filePath, functionName);

  const ext = getExtension(filePath);
  const startOffset = match.index;
  let endOffset: number | null;

  if (ext === 'py') {
    endOffset = scanPythonEnd(content, startOffset);
  } else if (ext === 'rb') {
    endOffset = scanRubyEnd(content, startOffset);
  } else {
    endOffset = scanBraceEnd(content, startOffset);
  }

  const extraction = endOffset === null ? 'fallback' : 'exact';
  const resolvedEnd = endOffset ?? fallbackEnd(content, startOffset);
  const code = content.slice(startOffset, resolvedEnd);

  return {
    functionName,
    filePath,
    code,
    startLine: lineNumberAt(content, startOffset),
    endLine: lineNumberAt(content, Math.max(startOffset, resolvedEnd - 1)),
    extraction,
  };
}
