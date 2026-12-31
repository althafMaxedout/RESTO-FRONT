export default [{
  files: ["src/**/*.{jsx,js}", "test/*.js", "sw-template.js", "vite.config.js"],
  languageOptions: { ecmaVersion: "latest", sourceType: "module", parserOptions: { ecmaFeatures: { jsx: true } } },
  rules: {"no-dupe-keys":"error","no-duplicate-case":"error","no-unreachable":"error","no-constant-condition":"error",
    "no-fallthrough":"error","no-self-assign":"error","valid-typeof":"error","no-unsafe-finally":"error",
    "no-compare-neg-zero":"error","no-cond-assign":"error","no-redeclare":"error","no-unsafe-optional-chaining":"error"},
}];
