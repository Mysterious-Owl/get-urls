# Get URLs

Chrome extension that exports tab **titles and URLs** to a file.

## Scopes
- Active tab of every window
- All tabs in current window
- All normal windows
- Incognito windows only
- Everything in this profile (normal + incognito)

## Output
Default file name: `YYYY-MM-DD_HH-mm-ss - <Profile>.<ext>` (editable).
Formats: TXT, Markdown, CSV (Excel-friendly), JSON, HTML bookmarks (importable via chrome://bookmarks → Import).
Saves to Downloads (optionally into a subfolder), or anywhere via the Save As dialog.

## Install
1. chrome://extensions → enable **Developer mode**
2. **Load unpacked** → select this folder
3. For incognito tabs: extension **Details → Allow in Incognito**
4. Shortcut: `Ctrl+Shift+U` opens the popup

## Notes
- Chrome doesn't let extensions read the profile name, so type it once in the popup; it's remembered per profile.
- An extension can only see windows of the profile it's installed in. Install it in each profile you want to export.
