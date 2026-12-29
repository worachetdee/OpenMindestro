"""Write and verify the Mac installer's icon view without opening Finder."""

import json
import sys
from pathlib import Path

from ds_store import DSStore
from mac_alias import (
    Alias, Bookmark, URL, kBookmarkPath, kBookmarkVolumeName, kBookmarkVolumePath,
    kBookmarkVolumeURL,
)

volume = Path(sys.argv[1]).resolve()
background = volume / ".background" / "Install.tiff"
layout = volume / ".DS_Store"
# Finder's background alias can resolve by disk name when an older installer
# is still mounted. Give each release a distinct name and check both records.
version = json.loads((Path(__file__).resolve().parents[2] / "package.json").read_text())["version"]
disk = f"OpenMindestro {version}"
mount = f"/Volumes/{disk}"

# Keep these centers aligned with the two foreground nodes in Artwork.swift.
locations = {"OpenMindestro.app": (170, 136), "Applications": (390, 136)}
window = {
    "WindowBounds": "{{160, 160}, {560, 324}}",
    "ShowStatusBar": False,
    "ShowPathbar": False,
    "ShowSidebar": False,
    "ShowToolbar": False,
    "ShowTabView": False,
    "ContainerShowSidebar": False,
    "SidebarWidth": 0,
}
options = {
    "viewOptionsVersion": 1,
    "backgroundType": 2,
    "backgroundColorRed": 250 / 255,
    "backgroundColorGreen": 249 / 255,
    "backgroundColorBlue": 246 / 255,
    "gridOffsetX": 0.0,
    "gridOffsetY": 0.0,
    # Stay below Finder's grid limit so it accepts the whole icon view.
    "gridSpacing": 54.0,
    "arrangeBy": "none",
    "iconSize": 112.0,
    "textSize": 13.0,
    "scrollPositionX": 0.0,
    "scrollPositionY": 0.0,
    "labelOnBottom": True,
    "showIconPreview": False,
    "showItemInfo": False,
}

if sys.argv[2:] == ["--write"]:
    alias = Alias.for_file(str(background))
    bookmark = Bookmark.for_file(str(background))
    # Keep the on-volume file IDs without exposing the temporary build path.
    alias.volume.posix_path = mount
    bookmark[kBookmarkVolumePath] = mount
    bookmark[kBookmarkVolumeURL] = URL(Path(mount).as_uri())
    with DSStore.open(str(layout), "w+") as store:
        store["."]["vSrn"] = ("long", 1)
        store["."]["icvl"] = ("type", b"icnv")
        store["."]["bwsp"] = window
        store["."]["icvp"] = dict(options, backgroundImageAlias=alias.to_bytes())
        store["."]["pBBk"] = bookmark
        for name, center in locations.items():
            store[name]["Iloc"] = center
elif sys.argv[2:] != ["--check"]:
    raise SystemExit("Pass a mounted image and --write or --check")

# Repeat after conversion and signing. An alias to a build-machine folder or
# to another volume would leave Finder with an empty background.
with DSStore.open(str(layout), "r") as store:
    root = store["."]
    assert root["bwsp"] == window and root["icvl"] == (b"type", b"icnv")
    saved = root["icvp"].copy()
    image = Alias.from_bytes(saved.pop("backgroundImageAlias"))
    assert saved == options and 0 < saved["gridSpacing"] < 100
    assert image.volume.name == disk and image.volume.posix_path == mount
    assert image.target.posix_path == "/.background/Install.tiff"
    assert image.target.cnid == background.stat().st_ino
    assert root["pBBk"][kBookmarkPath] == [".background", "Install.tiff"]
    assert root["pBBk"][kBookmarkVolumeName] == disk
    assert root["pBBk"][kBookmarkVolumePath] == mount
    assert root["pBBk"][kBookmarkVolumeURL].relative == Path(mount).as_uri()
    for name, center in locations.items():
        assert store[name]["Iloc"] == center and (volume / name).exists()
if str(volume) != mount and str(volume).encode() in layout.read_bytes():
    raise ValueError("Unexpected build path in Finder metadata")
print("PASS Finder background, icon view and Cosmic Cloud node positions")
