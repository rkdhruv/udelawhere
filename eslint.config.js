import js from '@eslint/js';
import globals from 'globals';
import prettier from 'eslint-config-prettier';

// Baseline config for plain JavaScript. Once the stack is chosen, add the
// framework/TypeScript plugins here (e.g. typescript-eslint, eslint-plugin-react).
export default [
  { ignores: ['node_modules/', 'dist/', 'build/', '.next/', 'out/', 'coverage/', 'photos/'] },
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.node },
    },
  },
  prettier,
];
