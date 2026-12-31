/**
 * 设置页英文文案；键集必须与 zh 完全一致，缺键或多键在类型检查期报错。
 */
import type { Key } from './zh.ts';

export const en: Record<Key, string> = {
  nav: 'Pet Config',
  intro: 'Manage multiple pets: each pet has its own size and position (changes auto-save and apply instantly).',
  // 卡片标题与卡片级说明；说明统一进问号气泡。
  petCardTitle: 'Pet',
  avatarLabel: 'Avatar',
  avatarHint:
    'The small image shown next to this pet’s messages in the chat panel. Without an upload it falls back to the plugin logo; an upload takes effect immediately and replaces the previous one.',
  avatarUpload: 'Upload avatar',
  avatarChange: 'Change',
  avatarUploading: 'Uploading…',
  avatarUploaded: 'Avatar updated',
  petCardHint:
    'Per-pet settings: show or hide / name / size. Changes auto-save and apply instantly.',
  globalTitle: 'Global switches',
  globalHint:
    'Shared by every pet (a pet pack may override them in its own kind file). These switches auto-save on change; system notifications re-read right after saving, no page refresh needed.',
  cornerHint: 'Which screen corner the pet sticks to (per-monitor work area in desktop mode).',
  marginXHint: 'Horizontal distance from the chosen corner (px); any number.',
  marginYHint: 'Vertical distance from the chosen corner (px); any number.',
  // 「/」命令菜单的行标题（图标由 app.ts 补上）。
  'cmd.pet': 'Pet',
  shortcutCardTitle: 'Shortcuts',
  shortcutCardHint: 'Two groups once expanded: pet shortcuts and global shortcuts.',
  shortcutRowSleep: 'Sleep / wake',
  shortcutGroupPet: 'Pet shortcuts',
  shortcutGroupPetHint:
    'On the web, hovering the pet is enough. In the desktop pet window, click the pet first so it takes keyboard focus.',
  petsLabel: 'Pets',
  add: 'Add pet',
  remove: 'Remove',
  confirmRemove: 'Delete pet "{id}"?',
  confirmTitle: 'Confirm action',
  cancel: 'Cancel',
  ok: 'Got it',
  atLeastOne: 'Keep at least one pet.',
  emptyPets: 'No pets yet — click "Add pet" to create one.',
  sizeLabel: 'Size (width px)',
  sizeHint: 'Drag the slider (160–800px); height is automatic = width × 9/16.',
  sizePercentLabel: 'Max screen width (%)',
  sizePercentHint:
    'How much of the screen width the pet may take: 100 = never wider than one screen (identical to px on wide windows); try 30–40 to make it clearly smaller on a phone without changing the desktop. Computed once on page load; refresh after resizing.',
  nameLabel: 'Name',
  nameHint:
    'Shown on hover and added to AI personas ("your name is X"). Duplicates allowed; empty falls back to the pet id.',
  workStatusEnabled: 'Work status',
  workStatusEnabledHint:
    'When enabled, this pet follows DSH work state: thinking / working / waiting / done / error switch animations and show bubbles (pool in top-level config; listening only, no model calls).',
  fixedEnabled: 'Pin in place',
  fixedEnabledHint:
    'When enabled, the random chain no longer turns this pet or walks it away — only idle and in-place actions play. Right-click picks, API triggers and work-status animations are unaffected.',
  displayLabel: 'Show pet',
  displayHint: 'On = shown in the browser and on the desktop; off = hidden everywhere. No side to pick: the desktop shows the desktop pet, the browser shows the web pet.',
  'display.both': 'Shown',
  'display.none': 'Hidden',
  visibilityOn: 'Pet is currently shown',
  visibilityOff: 'Pet is currently hidden',
  activePetLabel: 'Active character',
  activePetOn: 'This pet is currently shown',
  activePetOff: 'Only one pet shown at a time; this one is not',
  activePetSetBtn: 'Set as active',
  cornerLabel: 'Position',
  'corner.top-left': 'Top-left',
  'corner.top-right': 'Top-right',
  'corner.bottom-left': 'Bottom-left',
  'corner.bottom-right': 'Bottom-right',
  marginX: 'Horizontal offset',
  marginY: 'Vertical offset',
  save: 'Save',
  saveHotkey: 'Ctrl+S / Cmd+S',
  sync: 'Sync',
  resetPosition: 'Reset position',
  resetPositionHint: 'Return the pet to the default bottom-right corner and clear dragged positions',
  confirmSync:
    'Sync? This overwrites the user config with the bundled default config (all fields + comments); current customizations are lost.',
  corruptTitle: 'User config is corrupted — not saved',
  corruptConfirm: 'Save anyway',
  corruptBody:
    'The user config file cannot be parsed (corrupted, not valid JSON/JSONC): {path}. Saving now rebuilds it from the whitelist — everything currently in that file (animations / physics …) will be lost. Cancel = leave the file untouched (fix it and save again); Confirm = save anyway (discard what is in the file).',
  syncHint:
    '"Sync" writes the bundled default config (comments + every advanced field included) to the user config file, overwriting your current customizations; the file is then directly editable. Two caveats: (1) once created, that file is an explicit override layer — later changes to the bundled defaults will not take effect automatically (until you sync again or delete the file); (2) clicking "Save" on this page rewrites the file from a whitelist — field values are kept, comments are dropped.',
  configMeta: 'Advanced (files)',
  configMetaHint:
    'User config may override pets / animation pools / weights — refresh or restart to apply: refresh the page in the browser, or right-click a desktop pet → "Reload config" (rebuilds every desktop pet window). The default config is the complete reference.',
  defaultConfig: 'Default config (read-only, complete reference)',
  userConfig: 'User config (custom overrides)',
  animationDir: 'Animation assets dir (add/customize animations here)',
  logFile: 'Log file (for troubleshooting; safe to clear)',
  logFileNote:
    'The DSH desktop app has no console, so every runtime log of the plugin (startup, desktop pet crashes/restarts, errors and warnings) goes into this single file — attach it when reporting a problem. It is capped at 1 MB; once full, only the latest 512 KB is kept.',
  saved: 'Auto-saved — the pets updated instantly.',
  loadError: 'Failed to load config',
  saveError:
    'Failed to save config. Check the server connection, configuration directory write permissions and server log.',
  saveInvalid: 'Failed to save config: invalid configuration. Check the values and try again.',
  syncError: 'Failed to sync config. Check the server connection and configuration directory write permissions.',
  loading: 'Loading config…',
  retry: 'Retry',
  invalid: 'Check your input: size must be positive; margins can be any number.',
  busy: 'Saving…',
  extraPetsHint:
    "{n} more kind(s) come from files in the pet/ directory (<name>-config.json + <name>-animation/). Switch to them in the Kinds row above; Save writes back to each pack's own config, never into main-config.jsonc.",
  kindLabel: 'Kinds',
  kindMain: 'Built-in',
  lastOfKind:
    '"{entry}" has only this pet left — deleting it would remove the whole kind. Delete the pet pack files to remove it entirely.',
  savePartial:
    'Main pets saved, but {names} could not be written back: check that the pack config is valid and the directory is writable.',
  notifyToggle: 'System notifications',
  notifyToggleHint:
    'OS-level toasts (bottom-right of the desktop) for conversation completion, failures, permission requests, and questions. By default they only appear while this window is unfocused.',
  notifyWhenFocusedToggle: 'Notify while focused',
  notifyWhenFocusedToggleHint:
    'Also toast and speak work-status lines while this page is visible and focused. Off by default — turn it on if you do not want to miss completions and failures while looking at the window.',
  nameTooltipToggle: 'Name on hover',
  nameTooltipToggleHint:
    'Shows the pet name when the pointer hovers over it (replaces the native tooltip). Turning it off leaves only the pet itself: hit area, dragging and the right-click menu are unaffected, and the accessible name (aria-label) is kept. Applies to both the browser and the desktop window.',
  automationSilentToggle: 'Silence scheduled runs',
  automationSilentToggleHint:
    'Runs started by scheduled tasks stay fully silent: no work status, no speech, no system notifications. Messages you send yourself are unaffected. Off by default.',
  clickSoundToggle: 'Click sound',
  clickSoundToggleHint:
    'Plays the built-in click sound (assets/sound/click-duck.wav, volume 0.5) when a pet is clicked; repeated clicks within 100ms play only once, so multiple pets never stack up. Turn it off for silence. Changes auto-save.',
  confineToggle: 'Lock to the current screen',
  confineToggleHint:
    'Multi-monitor: when on, the pet stays inside the screen it is currently on — a thrown pet bounces only inside the screen it was released on (screen seams act as walls, so it never flies to the neighbouring monitor), and autonomous wandering only walks within the screen it is currently on (a step that would cross the seam is simply cancelled). Turn this off to let it cross screens as usual. Desktop only — the browser overlay always stays inside the viewport anyway.',
  trayToggle: 'System tray',
  trayToggleHint:
    'Shows a tray icon (notification area on Windows, menu bar on macOS) once desktop mode is running. It lists every pet in the config and toggles each one between desktop and web/none — including pets that are currently off the desktop and therefore have no window to right-click. With it off, bringing a pet back to the desktop requires opening the browser (the settings page, or right-clicking a web pet there). Windows already folds third-party icons into the "hidden icons" overflow. Desktop mode only.',
  menuTitle: 'Right-click menu',
  menuHint:
     'Top level only: click to hide, click again to add back (appended last); drag the ⠿ handle to reorder. Action pools are unaffected.',
  menuSummary: '{n} shown',
  menuShown: 'Shown',
  menuHidden: 'Hidden',
  menuReset: 'Restore defaults',
  menuGrip: 'Drag to reorder',
  cardReset: 'Restore defaults',
  confirmReset:
    'Restore defaults? The fields on this card go back to the built-in defaults and are saved immediately; your changes on this card will be lost.',
  physicsTitle: 'Physics (drag & throw feel)',
  physicsHint:
    'Global default, shared by every pet (a pet pack may override it in its own kind file); written to the user config on "Save" (never written immediately). Applies instantly in the browser; on the desktop it applies once Save reloads the pet windows.',
  mobileTitle: 'Mobile effects',
  mobileHint:
    'Only meaningful in a phone browser: haptics needs a vibration motor, the two motion switches need tilt / accelerometer sensors, and sensors require HTTPS or localhost.',
  'physics.gravity': 'Gravity',
  'physics.gravityHint': 'px/s² — the higher, the faster it falls; 0 = weightless (flies straight forever)',
  'physics.restitution': 'Bounciness',
  'physics.restitutionHint':
    '0–1, speed kept when bouncing off a wall or the floor (1 = perfectly elastic, 0 = stops dead)',
  'physics.groundFriction': 'Contact friction',
  'physics.groundFrictionHint':
    'per second, damping along any surface hit (wall, floor, ceiling); 0 = frictionless ice everywhere',
  'physics.throwPower': 'Throw power',
  'physics.throwPowerHint':
    '> 0, overall multiplier for spring tracking and release speed (1 = default; higher = tighter tracking, harder throws)',
  physicsCeilingBounce: 'Ceiling bounce',
  physicsCeilingBounceHint:
    'Turn this off to let a throw fly out through the top of the screen (gravity still pulls it back)',
  physicsPetCollision: 'Pet collisions',
  physicsPetCollisionHint: 'A flying pet bounces off the others with momentum conservation (mass ∝ size²)',
  physicsImpactAnim: 'Impact animation',
  physicsImpactAnimHint:
    'On hitting the screen or window edge, or bumping into another pet, plays a random animation from animations.impacts; a new hit never cuts the one still playing',
  physicsDragSpring: 'Spring follow',
  physicsDragSpringHint:
    'On (default): an overdamped spring chases the pointer, so the pet trails slightly and feels soft. Off: rigid real-time follow — the pet sticks to the cursor. Throw strength is unaffected.',
  physicsFlightTilt: 'Flight tilt',
  physicsFlightTiltHint:
    'On (default): the body leans along its velocity in flight and eases back upright once it lands or stops. Off: the body always stays upright. Posture only — the flight path is unchanged.',
  physicsHaptic: 'Collision haptics',
  physicsHapticHint:
    'One buzz per hit (walls, floor, ceiling, other pets). Works in Chrome/Edge; not on iOS or WebView shells like Via. Do Not Disturb blocks it.',
  physicsTilt: 'Tilt gravity',
  physicsTiltHint:
    'Tilt the phone and gravity follows it (magnitude = the gravity value above); with gravity at 0 tilt has no effect. Requires HTTPS/localhost.',
  physicsShake: 'Shake to throw',
  physicsShakeHint:
    'Shake to fling the pet along the shake direction; strength scales with throwPower. Independent of gravity, so it still works at gravity 0. Requires HTTPS/localhost.',
  invalidPhysics: 'Check the physics values: gravity / ground friction ≥ 0, bounciness 0–1, throw power > 0.',
  fontTitle: 'Appearance & font',
  fontHint:
    'The family applies to every place that currently uses the candy font: pet bubble, hover tooltip, chat popup, score popup. The size applies only to the pet bubble and the hover tooltip (chat and score popups keep their own size). Global default, shared by every pet (a pet pack may override it in its own kind file); changes auto-save and apply instantly.',
  fontFamilyLabel: 'Font',
  fontFamilyHint:
    '"Candy (bundled)" ships with the plugin; the others are system fonts. If a font is missing on this machine, it falls back to the next one in the stack (never blank, never an error).',
  fontSizeLabel: 'Font size (px)',
  fontSizeHint:
    'Bubble body text size; the tooltip and the smaller lines inside the bubble scale proportionally. Range 4–200.',
  fontFollowToggle: 'Scale font with pet size',
  fontFollowToggleHint:
    'On (default): the font grows with the pet — at 462 px width it is exactly the size above. Off: the size stays fixed regardless of pet size.',
  invalidFont:
    'Check the font settings: the family must be in the list and the size must be a number between 4 and 200.',
  'font.candy': 'Candy (bundled)',
  'font.yahei': 'Microsoft YaHei / PingFang',
  'font.youyuan': 'YouYuan',
  'font.kaiti': 'KaiTi',
  'font.simsun': 'SimSun',
  'font.comic': 'Comic Sans MS',
  'font.system': 'System default',
  notifyTest: 'Test notification',
  notifyTestOk: 'Test notification sent — check the bottom-right of your desktop.',
  notifyDenyUnsupported: 'System notifications are not supported in this environment (no Notification API).',
  notifyDenyBlocked: 'Notification permission is blocked by the browser.',
  notifyDenyRejected: 'You chose "Block" in the permission prompt.',
  notifyDenyError: 'Failed to request permission',
  notifyGuide:
    'Guide: click the 🔒/ⓘ icon next to the address bar → Site settings → Notifications → set to "Allow", then refresh and retry.',
  storageTitle: 'Uninstall & storage',
  storageHint:
    'Every location this plugin writes to. Deleting cache folders is harmless (they re-download / rebuild); deleting "plugin user data" loses your config and chat memory.',
  'storage.userData':
    'Plugin user data: custom config main-config.jsonc, chat memory memory.json, custom animation assets main-animation/, file pets pet/',
  'storage.electron':
    'Electron runtime used by the desktop pet (large; re-downloaded automatically the next time desktop mode starts)',
  'storage.desktopCache':
    'Desktop pet window cache and primary-monitor scale cache (safe to delete, rebuilt automatically)',
  'storage.electronCache': 'Electron installer download cache (safe to delete, re-downloaded when needed)',
  'storage.package': 'The plugin itself (managed by DSH — remove it with the command below instead of deleting it)',
  storageMissing: ' (not created yet)',
  uninstallTitle: 'How to uninstall',
  uninstallStep1:
    '1. Quit DSH first (the desktop pet exits with it); do not delete these files while the pet is running.',
  uninstallStep2: '2. Remove the plugin itself (run in a terminal; this also drops it from the profile bundle layer):',
  uninstallStep3:
    '3. Delete the locations above as needed: cache folders are harmless; deleting "plugin user data" loses your config and chat memory (back up main-config.jsonc first if you want to keep it).',
  motionTitle: 'Action frequency',
  motionHint:
    'Four boxes: idle / turn / move are editable, and the random action is computed (100 − the other three). Global default, shared by every pet; a pet pack may override it in its own kind file.',
  'motion.idle': 'Idle',
  'motion.turn': 'Turn',
  'motion.move': 'Move',
  'motion.action': 'Random action',
  uninstallCmd: 'dsh plugin --profile {profile} remove dsh-pet',
};
