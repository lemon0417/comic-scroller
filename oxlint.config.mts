import { defineConfig } from "oxlint";

const testFileGlobs = [
  "**/*.test.{js,jsx,ts,tsx}",
  "**/__tests__/**/*.{js,jsx,ts,tsx}",
  "**/__mocks__/**/*.{js,jsx,ts,tsx}",
];

const repositoryInternalMessage =
  "Do not import repository internals from app code. Use a facade or the public schema/models modules instead.";

type RestrictedPath = { name: string; message: string };
type RestrictedPattern = { group: string[]; message: string };

const baseRestrictedImportPaths: RestrictedPath[] = [
  {
    name: "@infra/services/library",
    message:
      "Use a scene-specific facade (`@infra/services/library/reader`, `/popup`, `/background`) instead of the root barrel.",
  },
  // Everything except the scene facades (`reader` / `popup` / `background`)
  // and the public `schema` / `models` modules is repository-internal.
  ...[
    "shared",
    "queries",
    "mutations",
    "compat",
    "signal",
    "db",
    "rows",
    "dumpCodec",
    "sync",
    "syncModel",
    "syncPersistence",
    "syncCodec",
    "byteStreams",
  ].map((module) => ({
    name: `@infra/services/library/${module}`,
    message: repositoryInternalMessage,
  })),
];

function restrictImports({
  paths = [],
  patterns = [],
}: { paths?: RestrictedPath[]; patterns?: RestrictedPattern[] } = {}) {
  return {
    "no-restricted-imports": [
      "error",
      {
        paths: [...baseRestrictedImportPaths, ...paths],
        ...(patterns.length ? { patterns } : {}),
      },
    ],
  } as const;
}

export default defineConfig({
  plugins: ["react", "import", "jsx-a11y", "typescript"],
  categories: { correctness: "off" },
  env: { browser: true, node: true, es2024: true },
  globals: { chrome: "readonly", ga: "readonly" },
  ignorePatterns: [
    "src/sites/*/fixtures/**",
    "**/node_modules/**",
    "dist/**",
    "build/**",
    "coverage/**",
    "scripts/**",
    "server.js",
  ],
  rules: {
    // Import declaration order is owned by oxfmt `sortImports`; this only
    // keeps the names inside `{ … }` sorted, as simple-import-sort did.
    "sort-imports": [
      "error",
      { ignoreDeclarationSort: true, ignoreCase: true },
    ],
    "constructor-super": "error",
    "for-direction": "error",
    "getter-return": "error",
    "no-async-promise-executor": "error",
    "no-case-declarations": "error",
    "no-class-assign": "error",
    "no-compare-neg-zero": "error",
    "no-cond-assign": "error",
    "no-const-assign": "error",
    "no-constant-binary-expression": "error",
    "no-constant-condition": "error",
    "no-control-regex": "error",
    "no-debugger": "error",
    "no-delete-var": "error",
    "no-dupe-class-members": "error",
    "no-dupe-else-if": "error",
    "no-dupe-keys": "error",
    "no-duplicate-case": "error",
    "no-empty": "error",
    "no-empty-character-class": "error",
    "no-empty-pattern": "error",
    "no-empty-static-block": "error",
    "no-eval": "error",
    "no-ex-assign": "error",
    "no-extra-boolean-cast": "error",
    "no-fallthrough": "error",
    "no-func-assign": "error",
    "no-global-assign": "error",
    "no-import-assign": "error",
    "no-invalid-regexp": "error",
    "no-irregular-whitespace": "error",
    "no-implied-eval": "error",
    "no-loss-of-precision": "error",
    "no-misleading-character-class": "error",
    "no-new-func": "error",
    "no-new-native-nonconstructor": "error",
    "no-nonoctal-decimal-escape": "error",
    "no-obj-calls": "error",
    "no-prototype-builtins": "error",
    "no-redeclare": "error",
    "no-regex-spaces": "error",
    "no-self-assign": "error",
    "no-setter-return": "error",
    "no-shadow-restricted-names": "error",
    "no-sparse-arrays": "error",
    "no-this-before-super": "error",
    "no-undef": "error",
    "no-unreachable": "error",
    "no-unsafe-finally": "error",
    "no-unsafe-negation": "error",
    "no-unsafe-optional-chaining": "error",
    "no-unused-labels": "error",
    "no-unused-private-class-members": "error",
    "no-unused-vars": [
      "error",
      {
        argsIgnorePattern: "^_",
        varsIgnorePattern: "^_",
        caughtErrorsIgnorePattern: "^_",
      },
    ],
    "no-useless-backreference": "error",
    "no-useless-catch": "error",
    "no-useless-escape": "off",
    "no-with": "error",
    "require-yield": "error",
    "use-isnan": "error",
    "valid-typeof": "error",
    "react/display-name": "error",
    "react/jsx-key": "error",
    "react/jsx-no-comment-textnodes": "error",
    "react/jsx-no-duplicate-props": "error",
    "react/jsx-no-target-blank": "error",
    "react/jsx-no-undef": "error",
    "react/no-children-prop": "error",
    "react/no-danger-with-children": "error",
    "react/no-direct-mutation-state": "error",
    "react/no-find-dom-node": "error",
    "react/no-is-mounted": "error",
    "react/no-render-return-value": "error",
    "react/no-string-refs": "error",
    "react/no-unescaped-entities": "error",
    "react/no-unknown-property": "error",
    "react/no-unsafe": "off",
    "react/react-in-jsx-scope": "off",
    "react/require-render-return": "error",
    "import/named": "error",
    "import/namespace": "error",
    "import/default": "error",
    "import/export": "error",
    "import/no-named-as-default": "warn",
    "import/no-named-as-default-member": "warn",
    "import/no-duplicates": "warn",
    "jsx-a11y/alt-text": "error",
    "jsx-a11y/anchor-ambiguous-text": "off",
    "jsx-a11y/anchor-has-content": "error",
    "jsx-a11y/anchor-is-valid": "off",
    "jsx-a11y/aria-activedescendant-has-tabindex": "error",
    "jsx-a11y/aria-props": "error",
    "jsx-a11y/aria-proptypes": "error",
    "jsx-a11y/aria-role": "error",
    "jsx-a11y/aria-unsupported-elements": "error",
    "jsx-a11y/autocomplete-valid": "error",
    "jsx-a11y/click-events-have-key-events": "off",
    "jsx-a11y/control-has-associated-label": "off",
    "jsx-a11y/heading-has-content": "error",
    "jsx-a11y/html-has-lang": "error",
    "jsx-a11y/iframe-has-title": "error",
    "jsx-a11y/img-redundant-alt": "error",
    "jsx-a11y/interactive-supports-focus": [
      "error",
      {
        tabbable: [
          "button",
          "checkbox",
          "link",
          "searchbox",
          "spinbutton",
          "switch",
          "textbox",
        ],
      },
    ],
    "jsx-a11y/label-has-associated-control": "error",
    "jsx-a11y/media-has-caption": "error",
    "jsx-a11y/mouse-events-have-key-events": "error",
    "jsx-a11y/no-access-key": "error",
    "jsx-a11y/no-autofocus": "error",
    "jsx-a11y/no-distracting-elements": "error",
    "jsx-a11y/no-interactive-element-to-noninteractive-role": [
      "error",
      {
        tr: ["none", "presentation"],
        canvas: ["img"],
      },
    ],
    "jsx-a11y/no-noninteractive-element-interactions": "off",
    "jsx-a11y/no-noninteractive-element-to-interactive-role": [
      "error",
      {
        ul: [
          "listbox",
          "menu",
          "menubar",
          "radiogroup",
          "tablist",
          "tree",
          "treegrid",
        ],
        ol: [
          "listbox",
          "menu",
          "menubar",
          "radiogroup",
          "tablist",
          "tree",
          "treegrid",
        ],
        li: [
          "menuitem",
          "menuitemradio",
          "menuitemcheckbox",
          "option",
          "row",
          "tab",
          "treeitem",
        ],
        table: ["grid"],
        td: ["gridcell"],
        fieldset: ["radiogroup", "presentation"],
      },
    ],
    "jsx-a11y/no-noninteractive-tabindex": [
      "error",
      {
        tags: [],
        roles: ["tabpanel"],
        allowExpressionValues: true,
      },
    ],
    "jsx-a11y/no-redundant-roles": "error",
    "jsx-a11y/no-static-element-interactions": "off",
    "jsx-a11y/role-has-required-aria-props": "error",
    "jsx-a11y/role-supports-aria-props": "error",
    "jsx-a11y/scope": "error",
    "jsx-a11y/tabindex-no-positive": "error",
    "no-array-constructor": "error",
    "no-unused-expressions": "error",
    "prefer-arrow-callback": "off",
    "arrow-body-style": "off",
    "react/rules-of-hooks": "error",
    "react/exhaustive-deps": "warn",
    "typescript/ban-ts-comment": [
      "error",
      {
        minimumDescriptionLength: 8,
        "ts-check": false,
        "ts-expect-error": "allow-with-description",
        "ts-ignore": true,
        "ts-nocheck": true,
      },
    ],
    "typescript/no-duplicate-enum-values": "error",
    "typescript/no-empty-object-type": "error",
    "typescript/no-explicit-any": [
      "error",
      {
        ignoreRestArgs: true,
      },
    ],
    "typescript/no-extra-non-null-assertion": "error",
    "typescript/no-misused-new": "error",
    "typescript/no-namespace": "error",
    "typescript/no-non-null-asserted-optional-chain": "error",
    "typescript/no-require-imports": "error",
    "typescript/no-this-alias": "error",
    "typescript/no-unnecessary-type-constraint": "error",
    "typescript/no-unsafe-declaration-merging": "error",
    "typescript/no-unsafe-function-type": "error",
    "typescript/no-wrapper-object-types": "error",
    "typescript/prefer-as-const": "error",
    "typescript/prefer-namespace-keyword": "error",
    "typescript/triple-slash-reference": "error",
  },
  overrides: [
    { files: ["**/*.{ts,tsx}"], rules: { "no-undef": "off" } },
    {
      files: ["src/**/*.{js,jsx,ts,tsx}"],
      excludeFiles: ["src/infra/services/library/**/*", ...testFileGlobs],
      rules: restrictImports(),
    },
    {
      files: ["src/domain/**/*.{js,jsx,ts,tsx}"],
      excludeFiles: testFileGlobs,
      rules: restrictImports({
        patterns: [
          {
            group: ["@infra/**"],
            message:
              "Domain modules must not import infra modules. Move shared contracts into @domain/* and let infra depend on them.",
          },
        ],
      }),
    },
    {
      files: ["src/sites/**/*.{js,jsx,ts,tsx}"],
      excludeFiles: testFileGlobs,
      rules: restrictImports({
        patterns: [
          {
            group: ["@epics/**"],
            message:
              "Site modules must stay focused on parsing and metadata. Reader orchestration belongs in @epics/*.",
          },
        ],
      }),
    },
    {
      files: [
        "src/epics/popup/**/*.{js,jsx,ts,tsx}",
        "src/ui/containers/PopupApp/**/*.{js,jsx,ts,tsx}",
        "src/ui/containers/ManageApp/**/*.{js,jsx,ts,tsx}",
      ],
      excludeFiles: testFileGlobs,
      rules: restrictImports({
        paths: [
          {
            name: "@infra/services/library/reader",
            message:
              "Popup and manage code must use `@infra/services/library/popup` instead of the reader facade.",
          },
          {
            name: "@infra/services/library/background",
            message:
              "Popup and manage code must use `@infra/services/library/popup` instead of the background facade.",
          },
        ],
      }),
    },
    {
      files: [
        "src/ui/containers/App/**/*.{js,jsx,ts,tsx}",
        "src/ui/containers/ChapterList/**/*.{js,jsx,ts,tsx}",
        "src/ui/containers/ImageContainer/**/*.{js,jsx,ts,tsx}",
        "src/ui/components/ComicImage/**/*.{js,jsx,ts,tsx}",
        "src/epics/sites/**/*.{js,jsx,ts,tsx}",
        "src/epics/subscribeEpic.ts",
        "src/epics/scrollEpic.ts",
      ],
      excludeFiles: testFileGlobs,
      rules: restrictImports({
        paths: [
          {
            name: "@infra/services/library/popup",
            message:
              "Reader code must use `@infra/services/library/reader` instead of the popup facade.",
          },
          {
            name: "@infra/services/library/background",
            message:
              "Reader code must use `@infra/services/library/reader` instead of the background facade.",
          },
        ],
      }),
    },
    {
      files: ["src/background.ts", "src/infra/services/background.ts"],
      excludeFiles: testFileGlobs,
      rules: {
        // MV3 service worker has no DOM or Web Storage.
        "no-restricted-globals": [
          "error",
          ...["window", "document", "localStorage", "sessionStorage"].map(
            (name) => ({
              name,
              message: `\`${name}\` is unavailable in the MV3 service worker. Use \`self\` / \`chrome.storage\` / IndexedDB instead.`,
            }),
          ),
        ],
        ...restrictImports({
          paths: [
            {
              name: "@infra/services/library/reader",
              message:
                "Background code must use `@infra/services/library/background` instead of the reader facade.",
            },
            {
              name: "@infra/services/library/popup",
              message:
                "Background code must use `@infra/services/library/background` instead of the popup facade.",
            },
          ],
          patterns: [
            {
              group: ["@sites/*/**"],
              message:
                "Background code must reach sites through `@sites/registry` / `@sites/readerRoute`; put site-specific matching in the adapter.",
            },
          ],
        }),
      },
    },
    {
      files: testFileGlobs,
      env: { jest: true },
      rules: {
        "typescript/no-explicit-any": "off",
        "typescript/no-require-imports": "off",
      },
    },
    { files: ["**/*.d.ts"], rules: { "no-unused-vars": "off" } },
  ],
});
