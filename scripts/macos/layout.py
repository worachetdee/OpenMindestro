"""Place the two install icons on the disk image without scripting or opening Finder."""

import sys
from pathlib import Path

from ds_store import DSStore
from mac_alias import Alias, Bookmark, URL, kBookmarkVolumePath, kBookmarkVolumeURL

volume = Path(sys.argv[1]).resolve()
background = str(volume / ".background" / "Install.tiff")
mount = "/Volumes/OpenMindestro"
alias = Alias.for_file(background)
bookmark = Bookmark.for_file(background)
# Keep file IDs, but never ship the temporary build directory in Finder metadata.
alias.volume.posix_path = mount
bookmark[kBookmarkVolumePath] = mount
bookmark[kBookmarkVolumeURL] = URL("file://" + mount)
layout = volume / ".DS_Store"
with DSStore.open(str(layout), "w+") as store:
    store["."]["vSrn"] = ("long", 1)
    store["."]["icvl"] = ("type", b"icnv")
    store["."]["bwsp"] = {
        "WindowBounds": "{{160, 160}, {560, 280}}",
        "ShowStatusBar": False,
        "ShowPathbar": False,
        "ShowSidebar": False,
        "ShowToolbar": False,
        "ShowTabView": False,
        "ContainerShowSidebar": False,
        "SidebarWidth": 0,
    }
    store["."]["icvp"] = {
        "viewOptionsVersion": 1,
        "backgroundType": 2,
        "backgroundImageAlias": alias.to_bytes(),
        "gridOffsetX": 0.0,
        "gridOffsetY": 0.0,
        "gridSpacing": 100.0,
        "arrangeBy": "none",
        "iconSize": 112.0,
        "textSize": 13.0,
        "scrollPositionX": 0.0,
        "scrollPositionY": 0.0,
        "labelOnBottom": True,
        "showIconPreview": False,
        "showItemInfo": False,
    }
    store["."]["pBBk"] = bookmark
    store["OpenMindestro.app"]["Iloc"] = (137, 124)
    store["Applications"]["Iloc"] = (423, 124)
if str(volume).encode() in layout.read_bytes():
    raise ValueError("Unexpected build path in Finder metadata")
