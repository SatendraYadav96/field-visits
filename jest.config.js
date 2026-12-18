/** @type {import('jest').Config} */
module.exports = {
  projects: [
    {
      displayName: 'logic',
      testEnvironment: 'node',
      // The queue, storage and form logic is plain TypeScript, so it runs on Node
      // with no React Native runtime in the way.
      transform: {
        '^.+\\.[jt]sx?$': [
          'babel-jest',
          { presets: [['@babel/preset-env', { targets: { node: 'current' } }], '@babel/preset-typescript'] },
        ],
      },
      testMatch: ['<rootDir>/__tests__/*.test.ts'],
    },
    {
      displayName: 'screens',
      preset: 'jest-expo',
      testMatch: ['<rootDir>/__tests__/screens/**/*.test.tsx'],
    },
  ],
};
