## Two-Layer System

**Built-in** (always loaded, cannot disable):
- Defined in `lib/services/core/markdown/extensions/index.ts` as `builtInExtensions[]`
- Ships with app: `table`, `subtext`, `syntax-highlight`, `image`, `link` (BetterLinks)
- Each entry is `{ extension: Extension, metadata: ExtensionMetadata }`

**Optional** (installed, can enable/disable):
- Live in `extensions/<author>/<name>/` (e.g. `extensions/changerawr/unsplash/`)
- Loaded at runtime via **auto-generated** `lib/services/core/markdown/extensionLoader.ts`
- **DO NOT EDIT `extensionLoader.ts` manually** — it is overwritten by `npm run extensions:generate`

---

## Extension File Anatomy

Required files (per `extension.json → files.required`):
- `index.ts` — exports `metadata` object and `<name>Extension: Extension`
- `toolbar.tsx` — toolbar integration (button → modal/popover component)
- `extension.json` — manifest (name, version, author, settings schema, files list)

Optional:
- `README.md`, `CHANGELOG.md`, `icon.png` (or Lucide icon name in `extension.json`)
- `components/` directory for modals etc.

`Extension` type is from `@changerawr/markdown` → `{ name, parseRules[], renderRules[] }`

Settings schema defined in `extension.json → settings[]`:
```ts
{ key, label, description, type: 'boolean'|'string'|'number'|'select'|'textarea'|'color', defaultValue, options?, required?, placeholder? }
```

---

## Codegen Loop (critical)

`scripts/generate-extension-imports.js`:
1. Scans `extensions/<author>/<name>/extension.json`
2. Reads README, CHANGELOG, icon.png (base64 encodes PNG if no Lucide name)
3. Generates `extensionLoader.ts` with typed async loader functions per extension
4. Each loader: `async function load_<author>_<name>()` — wraps dynamic `import()` in try-catch
5. On failure → pings `http://localhost:3010/extensions/generate-imports` (Extension Builder Service)
6. `discoverExtensions()` runs all loaders via `Promise.all`, merges with `builtInExtensions`
7. `getAvailableExtensions()` returns cached result; `clearExtensionCache()` to force refresh

**After any extension add/remove**: run `npm run extensions:generate` then restart dev server.

---

## DB Models (`prisma/schema/extensions.prisma`)

```prisma
model EditorExtension {
  name          String  @unique   // e.g. 'unsplash'
  version       String
  author        String?
  isBuiltIn     Boolean
  isEnabled     Boolean
  isLinked      Boolean           // true = local symlink dev mode
  sourceType    ExtensionSourceType  // STORE | ...
  sourceUrl     String?           // GitHub URL used to install
  latestVersion String?
  updateAvailable Boolean
  settings      Json?             // encrypted sensitive fields stored here
}

model ExtensionStore {
  name     String @unique         // e.g. 'changerawr-official'
  url      String                 // points to extensions.json listing
  priority Int                    // higher = checked first for updates
  extensions EditorExtension[]
}
```

Default store: `https://github.com/Changerawr/extension-store/raw/refs/heads/main/extensions.json`

---

## Install Flow (GitHub URL)

`POST /api/extensions/install` → `startInstallation(url)` → returns `jobId`
Poll: `GET /api/extensions/install/[jobId]/progress`

`lib/services/extensions/management.service.ts → installExtension()`:
1. Parse GitHub URL → owner/repo/subdir
2. Fetch `extension.json` from `raw.githubusercontent.com`
3. Download full repo as `.zip` (`github.com/owner/repo/archive/refs/heads/main.zip`)
4. Extract only files listed in manifest (`required + optional + directories`)
5. **Rewrite relative imports** in `.ts/.tsx` files:
   `'./components/Foo'` → `'@/extensions/<author>/<name>/components/Foo'`
6. DB `upsert` on `EditorExtension`
7. Calls `restartApplication(jobId)` → runs `npm run extensions:generate`
8. Dev: just reload browser. Prod: `process.kill(process.pid, 'SIGUSR2')`

Job progress stored in `Map<jobId, RestartJobProgress>` + file at `.next/cache/extension-jobs/<jobId>.json` (survives hot-reload)

**Uninstall**: `uninstallExtension(name)` → delete files → DB delete → regenerate imports

**Link (dev symlink)**: `POST /api/extensions/link` with local path → `isLinked: true` in DB

---

## Settings Encryption (`lib/services/extensions/settings-encryption.ts`)

AES-256-GCM, key from `EXTENSION_SETTINGS_KEY` env var (hex, 32 bytes).
Format stored in DB: `salt:iv:authTag:encryptedData` (all hex).

Key functions:
- `encryptSetting(value)` / `decryptSetting(value)`
- `isEncrypted(value)` → checks 4-part hex format
- `encryptSettings(obj, sensitiveFields[])` / `decryptSettings(...)` — for bulk field handling

In `unsplash`, `apiKey` is the sensitive field. Extension settings route at `PATCH /api/extensions/[id]/settings` handles encrypting before save.

---

## Key API Routes

| Route | Purpose |
|-------|---------|
| `GET /api/extensions/list` | All installed extensions |
| `GET /api/extensions/enabled` | Enabled extensions only (for editor) |
| `GET /api/extensions/store` | Fetch available extensions from stores |
| `POST /api/extensions/store` | Add a new store |
| `POST /api/extensions/store/init` | Seed default store |
| `POST /api/extensions/install` | Start install job (returns jobId) |
| `GET /api/extensions/install/[jobId]/progress` | Poll job status |
| `GET/PATCH /api/extensions/[id]/settings` | Read/write extension settings |
| `GET /api/extensions/[id]/icon` | Serve extension icon |
| `GET /api/extensions/metadata/[name]` | Extension metadata |
| `POST /api/extensions/link` | Symlink local dev extension |
| `POST /api/extensions/unlink` | Remove symlink |
| `POST /api/extensions/restart` | Manually trigger regenerate |
| `POST /api/extensions/update-all` | Check + apply updates for all |

Admin UI: `app/dashboard/admin/extensions/page.tsx`

---

## Toolbar System

`lib/services/toolbar/extensionToolbarManager.ts` — coordinates toolbar buttons from extensions.

Extension declares toolbar in `metadata.toolbar: ExtensionToolbar`:
```ts
interface ExtensionToolbar {
  buttons?: ToolbarButton[]      // { id, icon (Lucide name), tooltip, onClick(textarea), shortcut?, group? }
  submenus?: ToolbarSubmenu[]    // { parentId, items[] }
  customUI?: ToolbarCustomUI[]   // { buttonId, type: 'popover'|'modal'|'inline', component }
}
```

Built-in extensions don't use toolbar infra (they're always active via parseRules/renderRules).
Optional extensions use toolbar for insert UI (e.g. Unsplash image browser modal, Geode toolkit modal).

---

## Extension Initialization

`lib/services/extensions/initialization.service.ts`:
- Called from app startup
- `initializeExtensions()` → clears cache, discovers all, builds stats
- `getExtensionStats()` / `getDeploymentInfo()` used by health checks / maintenance page

`lib/services/core/markdown/useCustomExtensions.ts` — React hook for client-side extension loading.
