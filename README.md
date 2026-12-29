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
| Right-click a folder | Opens the cover chooser. Pick any archive or image inside the folder to use as the folder card’s cover; "Back to automatic" removes it (0.4.5) |
| Breadcrumb | Go back to that location |
| ★ on a folder, archive, or image | Opens a popup of colored stars; the one you click adds it to favorites in that color (10 colors). If it is already a favorite, change the color or remove it. In Favorites, folders come first, and clicking one opens it in All |
| Sort (All tab) | Name, Date modified, Size, Date added, View count, Last viewed, Rating, Random. Everything except Random can be ascending or descending. Folders always come first (by name, following a descending name sort or Random) |
| Star button (Favorites tab) | Filter by ★ color. The clear star shows all. A group is shown if it contains a match |
| Sort (Favorites tab) | Manual, Date added, Name. Date added and Name can be ascending or descending. Except in Manual, folders and groups come first |
| Drag a favorite (Favorites tab) | Drop it on the middle of another card to make a group (like a folder on iOS); drop it on a group to add it. In Manual, drop it on the edge of a card or in a gap to move it there |
| Click a group | Shows its contents on a translucent panel. Click the name to rename it. In Manual you can reorder inside it, and dragging an item outside the panel takes it out of the group |
| Right-click a cover | Show the app's context menu |
| Tabs at the top | Switch between All, Favorites, and History |
| Magnifier button | Open or close the search box (<kbd>Esc</kbd> also closes it) |
| ☰ button | Show or hide the icon rail |
| Click an empty part of a shelf, or <kbd>Esc</kbd> | Clear the selection |

## Favorites

Click the ★ on a folder, archive or image to open a popup of 10 colored stars. The color you click adds it to your favorites. On the Favorites tab, the star button at the top filters them by color.

![The popup for choosing a star color](docs/stars.webp)

Choose "Manual" in the sort menu on the Favorites tab to arrange your favorites by drag and drop. Drop a card on the middle of another card to make a group, shown as a card with four of its items in miniature (like a folder on iOS).

![The Favorites tab with folders, a group and archives with colored stars](docs/favorites.webp)

Click a group to open its contents on a translucent panel. Click the name at the top to rename it; with the Manual order you can also rearrange the items inside. Drag an item outside the panel to take it out of the group.

![A group opened](docs/group.webp)

## Settings

Change these under Settings → Skin → Archive Shelf.

| Setting | What it controls | Default |
|---|---|---|
| Show background image | When off, the background is filled with the color below instead | On |
| Background image | `light_oak` / `antique_oak` / `mahogany` / `dark_walnut` | `light_oak` |
| Background color when the image is off | Black / White / Custom | Black |
| Custom color | The background color for Custom | `#2b2b2b` |
| Color theme | Light: `cream` / `sage` / `snow`, dark: `ember` / `gold` / `forest` | `cream` |
| Columns | How many covers stand on one shelf (6–12) | 6 |
| Item spacing | The gap between covers (20–50) | 20 |
| Show file extensions | Show the extension in names. Long names are shortened before the extension so it always stays visible. Hover a shortened name to see it in full | Off |
| 3D tilt | Tilts the top of each cover slightly back | On |
| Show folder covers automatically | Folders without a chosen cover show the first archive or image inside, in name (path) order. When off, only folders you chose a cover for show one | On |
| Open the right panel (info and tags) when you click a cover | Opens the right panel every time you click a cover | Off |
| History items to keep | How many items the History tab shows (10–500) | 100 |

## Good to know

- Only the shelves you can see are loaded, so large collections stay fast.
- Favorites belong to this skin. They are separate from the app's star rating.
- The favorites sort, the manual order, and groups are saved in your profile and stay as they are the next time you start the app. Favorites that are not in the manual order yet (such as new ones) go at the end. A group cannot contain another group.
- History lists items in the order you last opened them, newest first. The app records an item when you open it in the viewer or in an external app.
- With "Open the right panel (info and tags) when you click a cover" off, the right panel still shows the selected archive when you open it with the button at the right edge.
- When the window is narrow, the gap between covers shrinks first so the number of columns stays the same.

## Source

The source is published as a reference for building skins. Start with `manifest.json`, `skin/layout.html`, and the files in `skin/setup/`.
