import { globSync } from 'node:fs';
import { sep } from 'node:path';
import ts from 'typescript';
import { expect, it } from 'vitest';
import { PUBLIC_ENDPOINTS } from '#server/middlewares/auth';

const HTTP_HANDLERS = new Set([
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
  'OPTIONS',
  'fallback'
]);

function callsRequestAccess(node: ts.Node): boolean {
  if (
    ts.isCallExpression(node) &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === 'requestAccess'
  ) {
    return true;
  }
  return ts.forEachChild(node, callsRequestAccess) === true;
}

it('requires requestAccess in every non-public API handler', () => {
  const apiRoot = 'src/routes/api';
  const routeFiles = globSync('**/+server.ts', { cwd: apiRoot }).sort();
  expect(routeFiles.length).toBeGreaterThan(0);

  const program = ts.createProgram(
    routeFiles.map((file) => `${apiRoot}/${file}`),
    {
      noLib: true,
      noResolve: true,
      types: []
    }
  );
  const checker = program.getTypeChecker();
  const missingAccess: string[] = [];

  for (const file of routeFiles) {
    const route = program.getSourceFile(`${apiRoot}/${file}`)!;
    const path = ['/api', ...file.split(sep).slice(0, -1)].join('/');
    const routeSymbol = checker.getSymbolAtLocation(route)!;
    for (const handler of checker.getExportsOfModule(routeSymbol)) {
      const method = handler.getName();
      const endpoint = `${method} ${path}`;
      if (!HTTP_HANDLERS.has(method) || PUBLIC_ENDPOINTS.has(endpoint)) continue;

      const symbol =
        handler.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(handler) : handler;
      if (!symbol.valueDeclaration || !callsRequestAccess(symbol.valueDeclaration)) {
        missingAccess.push(endpoint);
      }
    }
  }

  expect(missingAccess).toEqual([]);
});
