import summary from 'rollup-plugin-summary';
import terser from '@rollup/plugin-terser';
import resolve from '@rollup/plugin-node-resolve';
import replace from '@rollup/plugin-replace';

const mode = process.env.MODE ?? process.env.NODE_ENV ?? 'production';

const envObject = {
  MODE: mode,
  PROD: mode === 'production',
  DEV: mode !== 'production',
};

const commonPlugins = [
  replace({
    preventAssignment: true,
    delimiters: ['', ''],
    values: {
      'process.env.NODE_ENV': JSON.stringify(mode),
      'import.meta.env': `(${JSON.stringify(envObject)})`,
      'Reflect.decorate': 'undefined',
    },
  }),
  resolve(),
  terser({
    ecma: 2021,
    module: true,
    warnings: true,
    mangle: {
      properties: {
        regex: /^__/,
      },
    },
  }),
  summary({
    showBrotliSize: true,
    showGzippedSize: true,
  }),
];

function onwarn(warning) {
  if (warning.code !== 'THIS_IS_UNDEFINED') {
    console.error(`(!) ${warning.message}`);
  }
}

/* global console */
export default [
  {
    input: 'dist/df-standard-pioneer-auth-wrapper.js',
    output: {
      file: 'dist/df-standard-pioneer-auth-wrapper.bundled.js',
      format: 'esm',
    },
    onwarn,
    plugins: commonPlugins,
  },
];
