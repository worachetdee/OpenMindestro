// Render the workspace's pixel mark for Finder and the menu bar without starting a GUI.
import CoreGraphics
import Foundation
import ImageIO

let folder = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
let source = try String(contentsOfFile: "apps/web/lib/mapdraw.ts", encoding: .utf8)
let declaration = source.components(separatedBy: "const MARK_RECTS:")[1]
let rects = declaration.components(separatedBy: "= [")[1].components(separatedBy: "];")[0]
let mark = try JSONDecoder().decode([[CGFloat]].self, from: Data("[\(rects)]".utf8))
let ink = CGColor(red: 28/255, green: 27/255, blue: 23/255, alpha: 1)
let paper = CGColor(red: 250/255, green: 249/255, blue: 246/255, alpha: 1)

func png(_ name: String, width: Int, height: Int, scale: Int, draw: (CGContext) -> Void) {
    let ctx = CGContext(data: nil, width: width*scale, height: height*scale,
                        bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!,
                        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.scaleBy(x: CGFloat(scale), y: CGFloat(scale))
    draw(ctx)
    let url = folder.appendingPathComponent(name + ".png")
    let out = CGImageDestinationCreateWithURL(url as CFURL, "public.png" as CFString, 1, nil)!
    let dpi = 72 * scale
    CGImageDestinationAddImage(out, ctx.makeImage()!, [kCGImagePropertyDPIWidth: dpi,
                              kCGImagePropertyDPIHeight: dpi] as CFDictionary)
    precondition(CGImageDestinationFinalize(out))
}

func star(_ ctx: CGContext, cell: CGFloat) {
    ctx.setFillColor(paper)
    for r in mark {
        ctx.fill(CGRect(x: r[0]*cell, y: r[1]*cell, width: r[2]*cell, height: r[3]*cell))
    }
}

for scale in [1, 2] {
    let suffix = scale == 2 ? "@2x" : ""
    for size in [16, 32, 128, 256, 512] {
        png("OpenMindestro.iconset/icon_\(size)x\(size)" + suffix, width: size, height: size, scale: scale) { ctx in
            let unit = CGFloat(size)/1024
            ctx.scaleBy(x: unit, y: unit)
            let tile = CGPath(roundedRect: CGRect(x: 100, y: 100, width: 824, height: 824),
                              cornerWidth: 185, cornerHeight: 185, transform: nil)
            ctx.saveGState()
            ctx.setShadow(offset: CGSize(width: 0, height: -10*unit), blur: 20*unit,
                          color: CGColor(gray: 0, alpha: 0.25))
            ctx.addPath(tile)
            ctx.setFillColor(ink)
            ctx.fillPath()
            ctx.restoreGState()
            ctx.translateBy(x: 512, y: 512)
            star(ctx, cell: size == 16 ? 54 : 46)
        }
    }
    png("StatusTemplate" + suffix, width: 18, height: 18, scale: scale) { ctx in
        ctx.translateBy(x: 9, y: 9)
        star(ctx, cell: 1.25)
    }
    // Leave space for Finder's two real, localized icon labels on either side.
    png("Install" + suffix, width: 560, height: 280, scale: scale) { ctx in
        ctx.setFillColor(paper)
        ctx.fill(CGRect(x: 0, y: 0, width: 560, height: 280))
        ctx.setFillColor(CGColor(red: 110/255, green: 108/255, blue: 99/255, alpha: 1))
        ctx.translateBy(x: 280, y: 156)
        ctx.fill(CGRect(x: -24, y: -3, width: 48, height: 6))
        for i in 1...3 {
            for sign in [-1, 1] {
                ctx.fill(CGRect(x: 18-6*i, y: sign*6*i-3, width: 6, height: 6))
            }
        }
    }
}
