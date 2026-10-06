import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

// Baseline config for JavaScript and TypeScript. Add React plugins here once the app is
// scaffolded (e.g. eslint-plugin-react-hooks).
export default [
  { ignores: ['node_modules/', 'dist/', 'build/', '.next/', 'out/', 'coverage/', 'photos/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.node },
    },
  },
  prettier,
];
