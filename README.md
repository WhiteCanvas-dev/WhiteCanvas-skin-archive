**English** | [日本語](README.ja.md)

# Archive Shelf

A skin that lines up your archives (comics and other archive files) like books on a wooden bookshelf. Move into folders and pick from folders, archives, and images. Keep favorites, and come back to what you read recently.

![Archive covers standing on wooden shelves](docs/screenshot.webp)

## What it does

- "All" works like a file explorer and lists what is directly in the current location: folders first, then archives and images by name. At the top level it lists your sources
- Folders are translucent tall rectangles, archives show their covers, images show their thumbnails, each with its name below
- Go back with the breadcrumb at the top (Sources › source › folder › …). Moving between folders sets the same filter as choosing the folder in the folder tree on the left
- Switches between three tabs at the top: All, Favorites, and History
- The search box finds folders, archives, and images under the current location whose names contain the text (partial match). Other filters such as tags also list the archives and images under it flat
- Opens an archive in the viewer, where you can turn its pages

## Controls

| Input | What happens |
|---|---|
| Click a cover | Select it and pass it to the right panel (information and tags) |
| Double-click a cover | Open it in the viewer (images step through images, archives through archives) |
| Click a folder | Move into that folder |
| Breadcrumb | Go back to that location |
| ★ on a folder, archive, or image | Opens a popup of colored stars; the one you click adds it to favorites in that color (10 colors). If it is already a favorite, change the color or remove it. In Favorites, folders come first, and clicking one opens it in All |
| Sort (All tab) | Name, Date modified, Size, Date added, View count, Last viewed, Rating, Random. Everything except Random can be ascending or descending. Folders always come first (by name, following a descending name sort or Random) |
| Star button (Favorites tab) | Filter by ★ color. The clear star shows all |
| Right-click a cover | Show the app's context menu |
| Tabs at the top | Switch between All, Favorites, and History |
| Magnifier button | Open or close the search box (<kbd>Esc</kbd> also closes it) |
| ☰ button | Show or hide the icon rail |
| Click an empty part of a shelf | Clear the selection |

> The earlier version (which lists only archives, flat, newest added first) is kept as Archive Shelf Classic (skin-archive-classic).

## Settings

Change these under Settings → Skin → Archive Shelf.

| Setting | What it controls | Default |
|---|---|---|
| Background image | `light_oak` / `antique_oak` / `mahogany` / `dark_walnut` | `light_oak` |
| Color theme | Light: `cream` / `sage` / `snow`, dark: `ember` / `gold` / `forest` | `cream` |
| Columns | How many covers stand on one shelf (6–12) | 6 |
| Item spacing | The gap between covers (20–50) | 20 |
| Show file extensions | Show the extension in names. Long names are shortened before the extension so it always stays visible. Hover a shortened name to see it in full | Off |
| 3D tilt | Tilts the top of each cover slightly back | On |
| Open the right panel (info and tags) when you click a cover | Opens the right panel every time you click a cover | Off |
| History items to keep | How many items the History tab shows (10–500) | 100 |

## Good to know

- Only the shelves you can see are loaded, so large collections stay fast.
- Favorites belong to this skin. They are separate from the app's star rating.
- History lists items in the order you last opened them, newest first. The app records an item when you open it in the viewer or in an external app.
- With "Open the right panel (info and tags) when you click a cover" off, the right panel still shows the selected archive when you open it with the button at the right edge.
- When the window is narrow, the gap between covers shrinks first so the number of columns stays the same.

## Source

The source is published as a reference for building skins. Start with `manifest.json`, `skin/layout.html`, and the files in `skin/setup/`.
