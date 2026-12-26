import js from '@eslint/js';
import ts from 'typescript-eslint';

export default ts.config(
  { ignores: ['dist', 'web', 'node_modules', 'art', 'lab', 'public', 'playwright-report', 'test-results'] },
  js.configs.recommended,
  ...ts.configs.strict,
  // в tsconfig включён noUncheckedIndexedAccess, поэтому знак «!» у массивов с известной длиной честный
  { rules: { '@typescript-eslint/no-non-null-assertion': 'off' } },
  { files: ['scripts/**'], languageOptions: { globals: { process: 'readonly', URL: 'readonly', Buffer: 'readonly', console: 'readonly' } } },
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
);
