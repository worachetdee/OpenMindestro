// Render the workspace's pixel mark for Finder and the installer without starting a GUI.
import CoreGraphics
import CoreText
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

// Use the app's paper background, typeface and pixel arrow. The two icons
// and their localized filenames belong to Finder, not the background image.
private let width = 560, height = 324

// A still frame in the style of DeepField and pixel.circleCells. The central
// nodes are Finder's actual app and folder. Reserve space for their labels.
private func field(_ ctx: CGContext) {
    ctx.saveGState()
    ctx.translateBy(x: 0, y: CGFloat(height))
    ctx.scaleBy(x: 1, y: -1)
    ctx.setStrokeColor(ink)
    ctx.setFillColor(ink)
    let points: [CGPoint] = [
        CGPoint(x: 170, y: 136), CGPoint(x: 390, y: 136),
        CGPoint(x: 59, y: 80), CGPoint(x: 100, y: 17), CGPoint(x: 36, y: 213),
        CGPoint(x: 249, y: 32), CGPoint(x: 314, y: -27), CGPoint(x: 463, y: 52),
        CGPoint(x: 526, y: 179), CGPoint(x: 502, y: 260), CGPoint(x: 98, y: 302),
        CGPoint(x: -29, y: 141), CGPoint(x: 586, y: 89)
    ]
    let links: [(Int, Int, CGFloat)] = [
        (0, 2, 6), (0, 4, -12), (0, 5, -7), (2, 3, -3), (2, 11, 12), (3, 5, 14),
        (4, 11, 3), (4, 10, -3), (5, 6, 3), (6, 7, 3), (7, 1, 7), (7, 12, -8),
        (1, 8, -9), (8, 9, -2), (8, 12, 6)
    ]
    ctx.setLineWidth(0.8)
    for (a, b, bend) in links {
        let start = points[a], end = points[b]
        ctx.setAlpha(a < 2 || b < 2 ? 0.25 : 0.13)
        ctx.move(to: start)
        ctx.addQuadCurve(to: end, control: CGPoint(x: (start.x + end.x) / 2,
                                                  y: (start.y + end.y) / 2 + bend * 2))
        ctx.strokePath()
    }
    // Reproducible Gaussian clusters at both display scales.
    var seed: UInt32 = 2826
    func random() -> CGFloat {
        seed = seed &* 1664525 &+ 1013904223
        return CGFloat(seed) / 4294967296
    }
    func scatter() -> CGFloat { sqrt(-2 * log(1 - random())) * cos(2 * .pi * random()) }
    for (i, p) in points.enumerated() {
        if i > 1 {
            let radius = [3, 6, 8].contains(i) ? 2 : 3
            ctx.setAlpha([2, 7].contains(i) ? 0.65 : 0.36)
            for x in -radius...radius {
                for y in -radius...radius where x * x + y * y <= radius * radius {
                    ctx.fill(CGRect(x: Int(p.x) + x * 2 - 1, y: Int(p.y) + y * 2 - 1, width: 2, height: 2))
                }
            }
        }
        let spread: CGFloat = i < 2 ? 57 : 15
        for _ in 0..<(i < 2 ? 175 : 36) {
            let x = round(p.x + scatter() * spread), y = round(p.y + scatter() * spread * 0.8)
            let side: CGFloat = random() > 0.84 ? 2 : 1
            if abs(y - 136) < 5 && abs(x - 280) < 68 { continue }
            if y > 183 && y < 236 && (abs(x - 170) < 84 || abs(x - 390) < 84) { continue }
            if (y > 236 && abs(x - 280) < 160) || (abs(y - 136) < 25 && abs(x - 280) < 43) { continue }
            ctx.setAlpha(0.12 + random() * 0.3)
            ctx.fill(CGRect(x: x, y: y, width: side, height: side))
        }
    }
    ctx.setAlpha(0.32)
    for x in stride(from: 220, through: 340, by: 4) where abs(x - 280) > 22 {
        ctx.fill(CGRect(x: x, y: 135, width: 2, height: 2))
    }
    ctx.restoreGState()
}

private func installer(_ ctx: CGContext) {
    ctx.setFillColor(paper)
    ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))

    field(ctx)
    let face = URL(fileURLWithPath: "apps/web/fonts/space-grotesk/space-grotesk-latin.woff2")
    let fonts = CTFontManagerCreateFontDescriptorsFromURL(face as CFURL) as! [CTFontDescriptor]
    let descriptor = CTFontDescriptorCreateCopyWithVariation(fonts[0], 0x77676874 as NSNumber, 520)
    let title = NSAttributedString(string: "Drag OpenMindestro to Applications", attributes: [
        NSAttributedString.Key(kCTFontAttributeName as String): CTFontCreateWithFontDescriptor(descriptor, 16, nil),
        NSAttributedString.Key(kCTForegroundColorAttributeName as String): ink,
        NSAttributedString.Key(kCTKernAttributeName as String): -0.25
    ])
    let line = CTLineCreateWithAttributedString(title)
    let x = (CGFloat(width) - CTLineGetTypographicBounds(line, nil, nil, nil)) / 2
    ctx.textPosition = CGPoint(x: round(x), y: CGFloat(height - 264))
    CTLineDraw(line, ctx)

    // Center the 24-unit arrow on the same row as the two drag targets.
    ctx.translateBy(x: CGFloat(width / 2), y: CGFloat(height - 136))
    ctx.setFillColor(CGColor(red: 110/255, green: 108/255, blue: 99/255, alpha: 1))
    ctx.fill(CGRect(x: -16, y: -2, width: 32, height: 4))
    for step in 1...3 {
        for side in [-1, 1] {
            ctx.fill(CGRect(x: 12 - 4 * step, y: side * 4 * step - 2, width: 4, height: 4))
        }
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
    png("Install" + suffix, width: width, height: height, scale: scale, draw: installer)
}
